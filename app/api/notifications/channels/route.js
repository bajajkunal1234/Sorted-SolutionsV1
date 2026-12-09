import { createServerSupabase } from '@/lib/supabase-server';
import { getNotificationChannels } from '@/lib/fire-notification';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
    const supabase = createServerSupabase();
    try {
        const [channels, adminsRes] = await Promise.all([
            getNotificationChannels(supabase),
            supabase.from('admin_recipients').select('id, name, created_at, fcm_token').order('created_at', { ascending: false }),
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

        return NextResponse.json({
            success: true,
            channels,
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
