import { createServerSupabase } from '@/lib/supabase-server';
import { getNotificationChannels } from '@/lib/fire-notification';
import { SMS_DLT_SETTINGS_KEY, mergeSmsDltSettings } from '@/lib/smsOtpService';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function maskSecret(val = '') {
    const str = String(val || '');
    if (!str) return '';
    if (str.length <= 4) return '••••';
    return `${'•'.repeat(Math.min(12, str.length - 4))}${str.slice(-4)}`;
}

export async function GET() {
    const supabase = createServerSupabase();
    try {
        const [channels, adminsRes, smsRes] = await Promise.all([
            getNotificationChannels(supabase),
            supabase.from('admin_recipients').select('id, name, created_at, fcm_token').order('created_at', { ascending: false }),
            supabase.from('website_settings').select('value').eq('key', SMS_DLT_SETTINGS_KEY).maybeSingle(),
        ]);

        const seen = new Set();
        const uniqueAdmins = [];
        for (const row of adminsRes.data || []) {
            if (row.fcm_token && !seen.has(row.fcm_token)) {
                seen.add(row.fcm_token);
                uniqueAdmins.push({
                    id: row.id,
                    name: row.name || 'Admin',
                    created_at: row.created_at,
                    tokenPreview: `${row.fcm_token.slice(0, 14)}…`,
                });
            }
        }

        const smsCfg = mergeSmsDltSettings(smsRes.data?.value || {});
        const safeSmsDlt = {
            ...smsCfg,
            hasApiKey: Boolean(smsCfg.apiKey),
            apiKey: maskSecret(smsCfg.apiKey),
        };

        return NextResponse.json({
            success: true,
            channels,
            smsDlt: safeSmsDlt,
            adminDeviceCount: uniqueAdmins.length,
            adminDevices: uniqueAdmins,
        });
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

export async function PUT(request) {
    const supabase = createServerSupabase();
    try {
        const body = await request.json();

        if (body.smsDlt) {
            const { data: existingRow } = await supabase
                .from('website_settings')
                .select('value')
                .eq('key', SMS_DLT_SETTINGS_KEY)
                .maybeSingle();

            const existingCfg = mergeSmsDltSettings(existingRow?.value || {});
            const incomingKey = String(body.smsDlt.apiKey || '').trim();
            const isMaskedInput = incomingKey.startsWith('•');

            const nextSmsCfg = mergeSmsDltSettings({
                ...existingCfg,
                ...body.smsDlt,
                apiKey: isMaskedInput ? existingCfg.apiKey : (incomingKey || ''),
            });

            const { error: smsErr } = await supabase
                .from('website_settings')
                .upsert({
                    key: SMS_DLT_SETTINGS_KEY,
                    value: nextSmsCfg,
                    description: 'Indian DLT transactional SMS OTP gateway configuration',
                    updated_at: new Date().toISOString(),
                }, { onConflict: 'key' });

            if (smsErr) throw smsErr;

            return NextResponse.json({
                success: true,
                smsDlt: {
                    ...nextSmsCfg,
                    hasApiKey: Boolean(nextSmsCfg.apiKey),
                    apiKey: maskSecret(nextSmsCfg.apiKey),
                },
            });
        }

        const nextChannels = {
            push: body.push !== false,
            whatsapp: body.whatsapp !== false,
        };

        const { error } = await supabase
            .from('website_settings')
            .upsert({
                key: 'notification_channels',
                value: nextChannels,
                description: 'Global enabled/disabled state for Notification Center channels',
                updated_at: new Date().toISOString(),
            }, { onConflict: 'key' });

        if (error) throw error;
        return NextResponse.json({ success: true, channels: nextChannels });
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

export async function DELETE(request) {
    const supabase = createServerSupabase();
    try {
        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');
        const mode = searchParams.get('mode');

        if (id) {
            const { error } = await supabase
                .from('admin_recipients')
                .delete()
                .eq('id', id);
            if (error) throw error;
            return NextResponse.json({ success: true, deletedId: id });
        }

        if (mode === 'prune_legacy') {
            const days = Math.max(1, parseInt(searchParams.get('days') || '14', 10) || 14);
            const cutoff = new Date(Date.now() - days * 86400 * 1000).toISOString();
            const { data: candidates, error: fetchErr } = await supabase
                .from('admin_recipients')
                .select('id, name, created_at')
                .lt('created_at', cutoff);
            if (fetchErr) throw fetchErr;

            const legacyIds = (candidates || [])
                .filter(r => !r.name || /^(admin|admin-id)$/i.test(String(r.name).trim()))
                .map(r => r.id);

            if (legacyIds.length > 0) {
                const { error: delErr } = await supabase
                    .from('admin_recipients')
                    .delete()
                    .in('id', legacyIds);
                if (delErr) throw delErr;
            }

            return NextResponse.json({ success: true, deletedCount: legacyIds.length });
        }

        return NextResponse.json({ success: false, error: 'id or mode=prune_legacy required' }, { status: 400 });
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
