import { createServerSupabase } from '@/lib/supabase-server';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// Fetch recent notifications for a user, or admin overview of all notifications
export async function GET(request) {
    const supabase = createServerSupabase();
    try {
        const { searchParams } = new URL(request.url);
        const recipient_id = searchParams.get('recipient_id');
        const recipient_type = searchParams.get('recipient_type');
        const overview = searchParams.get('overview') === 'true';

        // ── Admin overview mode: returns all recent notifications grouped by type ──
        if (overview) {
            const { data, error } = await supabase
                .from('app_notifications')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(200);

            if (error) {
                if (error.message.includes('relation "app_notifications" does not exist')) {
                    return NextResponse.json({ success: true, data: [], unreadCount: 0, byType: {} });
                }
                throw error;
            }

            // Group by recipient_type
            const byType = {};
            (data || []).forEach(n => {
                if (!byType[n.recipient_type]) byType[n.recipient_type] = [];
                byType[n.recipient_type].push(n);
            });

            const unreadCount = (data || []).filter(n => !n.is_read).length;
            return NextResponse.json({ success: true, data: data || [], unreadCount, byType });
        }

        if (!recipient_id || !recipient_type) {
            return NextResponse.json({ success: false, error: 'recipient_id and recipient_type required' }, { status: 400 });
        }

        let targetIds = [String(recipient_id)];

        // If customer, we must also check their ledger_id because jobs usually attach to the ledger account ID
        if (recipient_type === 'customer') {
            const { data: cx } = await supabase.from('customers').select('ledger_id').eq('id', recipient_id).single();
            if (cx?.ledger_id && cx.ledger_id !== recipient_id) {
                targetIds.push(cx.ledger_id);
            }
        }

        // Fetch up to 50 most recent notifications (+ unread support emails for admin bell)
        const [notifRes, unreadEmailsRes, unreadEmailCountRes] = await Promise.all([
            supabase
                .from('app_notifications')
                .select('*')
                .in('recipient_id', targetIds)
                .eq('recipient_type', recipient_type)
                .order('created_at', { ascending: false })
                .limit(50),
            recipient_type === 'admin'
                ? supabase
                    .from('support_emails')
                    .select('id, sender_name, sender_email, recipient_email, subject, body_text, received_at')
                    .eq('status', 'unread')
                    .order('received_at', { ascending: false })
                    .limit(20)
                : Promise.resolve({ data: [], error: null }),
            recipient_type === 'admin'
                ? supabase
                    .from('support_emails')
                    .select('id', { count: 'exact', head: true })
                    .eq('status', 'unread')
                : Promise.resolve({ count: 0, error: null }),
        ]);

        const { data, error } = notifRes;

        if (error) {
            console.error('[inbox] query error', error.message);
            // If table doesn't exist yet, just return empty gracefully
            if (error.message.includes('relation "app_notifications" does not exist')) {
                 return NextResponse.json({
                     success: true,
                     data: [],
                     unreadCount: 0,
                     unreadEmails: unreadEmailsRes?.data || [],
                     unreadEmailCount: unreadEmailCountRes?.count || 0,
                 });
            }
            throw error;
        }

        const unreadCount = data ? data.filter(n => !n.is_read).length : 0;
        const unreadEmails = (!unreadEmailsRes?.error && Array.isArray(unreadEmailsRes?.data))
            ? unreadEmailsRes.data.map(email => ({
                ...email,
                body_text: email.body_text ? String(email.body_text).slice(0, 200) : '',
            }))
            : [];
        const unreadEmailCount = !unreadEmailCountRes?.error ? (unreadEmailCountRes?.count ?? unreadEmails.length) : unreadEmails.length;

        return NextResponse.json({
            success: true,
            data: data || [],
            unreadCount,
            unreadEmails,
            unreadEmailCount,
        });
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}


// Mark notifications as read
export async function PUT(request) {
    const supabase = createServerSupabase();
    try {
        const body = await request.json();
        const { recipient_id, recipient_type, notification_id, mark_all_read } = body;

        if (!recipient_id || !recipient_type) {
            return NextResponse.json({ success: false, error: 'recipient_id and recipient_type required' }, { status: 400 });
        }

        let targetIds = [String(recipient_id)];
        if (recipient_type === 'customer') {
            const { data: cx } = await supabase.from('customers').select('ledger_id').eq('id', recipient_id).single();
            if (cx?.ledger_id && cx.ledger_id !== recipient_id) {
                targetIds.push(cx.ledger_id);
            }
        }

        let query = supabase
            .from('app_notifications')
            .update({ is_read: true })
            .in('recipient_id', targetIds)
            .eq('recipient_type', recipient_type);
        
        if (!mark_all_read && notification_id) {
            query = query.eq('id', notification_id);
        }

        const { error } = await query;
        if (error) throw error;

        return NextResponse.json({ success: true });
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
