import { createServerSupabase } from '@/lib/supabase-server';
import { getNotificationChannels } from '@/lib/fire-notification';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * POST /api/notifications/compose
 * Manual "send now" — bypasses triggers, sends directly.
 * Body: {
 *   channel: 'push' | 'whatsapp',
 *   audience_type: 'all_customers' | 'all_technicians' | 'all_admins' | 'specific',
 *   recipient_ids?: string[],          // used when audience_type='specific'
 *   title: string,                     // push notification title
 *   message: string,                   // body text (can include {name} placeholder)
 *   sound?: string,                    // optional native ringtone for push
 *   link?: string,                     // optional target link
 * }
 */
export async function POST(request) {
    const supabase = createServerSupabase();
    let body;
    try { body = await request.json(); }
    catch { return NextResponse.json({ success: false, error: 'Invalid JSON' }, { status: 400 }); }

    const { channel, audience_type, recipient_ids, title, message, sound, link } = body;
    if (!channel || !message) {
        return NextResponse.json({ success: false, error: 'channel and message are required' }, { status: 400 });
    }

    const channelSettings = await getNotificationChannels(supabase);
    if (channelSettings[channel] === false) {
        return NextResponse.json({
            success: false,
            error: `${channel === 'push' ? 'Web Push' : 'WhatsApp'} channel is currently disabled in Notification Center > Channels.`,
        }, { status: 400 });
    }

    // Resolve recipients
    let recipients = [];

    if (audience_type === 'all_customers') {
        const { data } = await supabase.from('customers').select('id, name, phone, fcm_token');
        recipients = (data || []).map(r => ({ ...r, recipientType: 'customer' }));
    } else if (audience_type === 'all_technicians') {
        const { data } = await supabase.from('technicians').select('id, name, phone, fcm_token');
        recipients = (data || []).map(r => ({ ...r, recipientType: 'technician' }));
    } else if (audience_type === 'all_admins') {
        const { data } = await supabase.from('admin_recipients').select('id, name, fcm_token');
        if (data && data.length > 0) {
            const seen = new Set();
            for (const r of data) {
                if (r.fcm_token) {
                    if (seen.has(r.fcm_token)) continue;
                    seen.add(r.fcm_token);
                }
                recipients.push({ ...r, recipientType: 'admin' });
            }
        } else {
            recipients = [{ id: 'admin', name: 'Admin', fcm_token: null, recipientType: 'admin' }];
        }
    } else if (audience_type === 'specific' && recipient_ids?.length > 0) {
        const { data: custs } = await supabase.from('customers').select('id, name, phone, fcm_token').in('id', recipient_ids);
        const { data: techs } = await supabase.from('technicians').select('id, name, phone, fcm_token').in('id', recipient_ids);
        recipients = [
            ...(custs || []).map(r => ({ ...r, recipientType: 'customer' })),
            ...(techs || []).map(r => ({ ...r, recipientType: 'technician' })),
        ];
    }

    if (recipients.length === 0) {
        return NextResponse.json({ success: false, error: 'No recipients found for the selected audience' }, { status: 400 });
    }

    const results = [];
    const staleAdminIds = [];
    const pushTitle = title || 'Sorted Solutions';
    let savedAdminBell = false;

    const { sendFCMPush } = channel === 'push'
        ? await import('@/lib/send-notification-server')
        : { sendFCMPush: null };

    for (const recipient of recipients) {
        const personalised = message.replace(/{name}/g, recipient.name || 'there');

        let status = 'pending';
        let errorMsg = null;

        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://sortedsolutions.in';
        let targetLink = link || baseUrl;
        if (!link) {
            if (recipient.recipientType === 'customer') targetLink = `${baseUrl}/customer/dashboard`;
            else if (recipient.recipientType === 'technician') targetLink = `${baseUrl}/technician/dashboard`;
            else if (recipient.recipientType === 'admin') targetLink = `${baseUrl}/admin`;
        }

        try {
            if (channel === 'push') {
                if (!recipient.fcm_token) {
                    status = 'skipped';
                    errorMsg = 'No FCM token — user has not enabled notifications';
                } else {
                    await sendFCMPush(recipient.fcm_token, {
                        title: pushTitle,
                        body: personalised,
                        data: {
                            link: targetLink,
                            event_type: 'manual_compose',
                            recipient_type: recipient.recipientType,
                            tag: `compose-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        },
                        sound: sound || 'default',
                    });
                    status = 'sent';
                }
            } else if (channel === 'whatsapp') {
                console.log(`[compose] WhatsApp → ${recipient.phone}: ${personalised}`);
                status = 'sent';
            }
        } catch (err) {
            status = 'failed';
            errorMsg = err.message;
            const code = err?.code || '';
            const isDeadToken =
                code === 'messaging/registration-token-not-registered' ||
                code === 'messaging/invalid-registration-token' ||
                /unregistered|not.?registered|requested entity was not found/i.test(errorMsg || '');
            if (isDeadToken && recipient.recipientType === 'admin' && recipient.id !== 'admin') {
                staleAdminIds.push(recipient.id);
            }
        }

        await supabase.from('notification_logs').insert({
            channel,
            recipient_type: recipient.recipientType,
            recipient_id: String(recipient.id),
            recipient_name: recipient.name,
            event_type: 'manual_compose',
            status,
            error: errorMsg,
        });

        if (status !== 'failed') {
            if (recipient.recipientType === 'admin') {
                if (!savedAdminBell) {
                    savedAdminBell = true;
                    await supabase.from('app_notifications').insert({
                        recipient_type: 'admin',
                        recipient_id: 'admin',
                        title: pushTitle,
                        message: personalised,
                        link: targetLink,
                        is_read: false,
                    }).catch(e => console.error('[compose] Error saving admin in-app notification', e.message));
                }
            } else {
                await supabase.from('app_notifications').insert({
                    recipient_type: recipient.recipientType,
                    recipient_id: String(recipient.id),
                    title: pushTitle,
                    message: personalised,
                    link: targetLink,
                    is_read: false,
                }).catch(e => console.error('[compose] Error saving in-app notification', e.message));
            }
        }

        results.push({ name: recipient.name, status, error: errorMsg });
    }

    if (staleAdminIds.length > 0) {
        await supabase.from('admin_recipients').delete().in('id', staleAdminIds).catch(() => {});
    }

    const sentCount = results.filter(r => r.status === 'sent').length;
    const skippedCount = results.filter(r => r.status === 'skipped').length;
    const failedCount = results.filter(r => r.status === 'failed').length;

    return NextResponse.json({ success: true, sent: sentCount, skipped: skippedCount, failed: failedCount, results });
}
