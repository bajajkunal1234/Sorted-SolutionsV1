/**
 * GET /api/notifications/test
 * Diagnostic: dumps triggers and recent app_notifications
 *
 * POST /api/notifications/test
 * Sends a live test push notification to registered admin_recipients (and optionally a specific token),
 * pruning dead tokens automatically and reporting exact sent/failed counts.
 */
import { createServerSupabase } from '@/lib/supabase-server';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
    const supabase = createServerSupabase();
    const results = {};

    const { data: allNotifs } = await supabase
        .from('app_notifications')
        .select('id, recipient_type, recipient_id, title, is_read, created_at')
        .order('created_at', { ascending: false })
        .limit(10);
    results.allRecentNotifications = allNotifs;

    const { data: triggers } = await supabase
        .from('notification_triggers')
        .select('id, event_type, channel, audience, is_active, template_id, notification_templates(name)')
        .in('event_type', ['job_completed', 'job_started', 'rent_due_reminder', 'rental_contract_expiring', 'rental_contract_ended']);
    results.triggers = triggers;

    return NextResponse.json(results);
}

export async function POST(request) {
    const supabase = createServerSupabase();
    try {
        let body = {};
        try { body = await request.json(); } catch {}

        const { token: singleToken, title, message, sound } = body;
        const pushTitle = title || 'Test Alert — Sorted Admin';
        const pushBody = message || 'Push notifications are working on your Web & Admin APK devices!';
        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://sortedsolutions.in';
        const link = `${baseUrl}/admin?tab=reports&section=rentals`;

        const { sendFCMPush } = await import('@/lib/send-notification-server');

        let targets = [];
        if (singleToken) {
            targets = [{ id: 'single', name: 'This Device', fcm_token: singleToken }];
        } else {
            const { data: admins, error } = await supabase
                .from('admin_recipients')
                .select('id, name, fcm_token');
            if (error) throw error;

            const seen = new Set();
            for (const a of admins || []) {
                if (a.fcm_token && !seen.has(a.fcm_token)) {
                    seen.add(a.fcm_token);
                    targets.push(a);
                }
            }
        }

        if (targets.length === 0) {
            return NextResponse.json({
                success: false,
                error: 'No registered admin device tokens found. Allow notifications on Admin Web or Admin APK first.',
            }, { status: 400 });
        }

        let sent = 0;
        let failed = 0;
        const staleAdminIds = [];
        const details = [];

        await Promise.all(targets.map(async (t) => {
            try {
                await sendFCMPush(t.fcm_token, {
                    title: pushTitle,
                    body: pushBody,
                    data: {
                        link,
                        event_type: 'admin_test_push',
                        recipient_type: 'admin',
                        tag: `test-${Date.now()}-${t.id}`,
                    },
                    sound: sound || 'default',
                });
                sent++;
                details.push({ id: t.id, name: t.name, status: 'sent' });
            } catch (err) {
                failed++;
                const msg = err?.message || 'Push failed';
                const code = err?.code || '';
                const isDeadToken =
                    code === 'messaging/registration-token-not-registered' ||
                    code === 'messaging/invalid-registration-token' ||
                    /unregistered|not.?registered|requested entity was not found/i.test(msg);
                if (isDeadToken && t.id !== 'single') {
                    staleAdminIds.push(t.id);
                }
                details.push({ id: t.id, name: t.name, status: 'failed', error: msg });
            }
        }));

        if (staleAdminIds.length > 0) {
            await supabase.from('admin_recipients').delete().in('id', staleAdminIds).catch(() => {});
        }

        // Also record one in-app bell notification so the admin sees it in Inbox
        await supabase.from('app_notifications').insert({
            recipient_type: 'admin',
            recipient_id: 'admin',
            title: pushTitle,
            message: pushBody,
            link,
            is_read: false,
        }).catch(() => {});

        return NextResponse.json({
            success: true,
            totalTargets: targets.length,
            sent,
            failed,
            prunedStale: staleAdminIds.length,
            details,
        });
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
