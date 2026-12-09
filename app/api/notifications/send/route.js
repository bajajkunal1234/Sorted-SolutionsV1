import { NextResponse } from 'next/server';
import { fireNotification } from '@/lib/fire-notification';

export const dynamic = 'force-dynamic';

/**
 * POST /api/notifications/send
 * Body: { event_type, job_id?, job_number?, customer_id?, technician_id?, customer_name?, technician_name?, ... }
 *
 * Delegates directly to fireNotification() so trigger resolution, deduplication,
 * dead token pruning, channel settings, and admin bell storage stay unified.
 */
export async function POST(request) {
    let body;
    try { body = await request.json(); }
    catch { return NextResponse.json({ success: false, error: 'Invalid JSON' }, { status: 400 }); }

    const { event_type, ...context } = body;
    if (!event_type) {
        return NextResponse.json({ success: false, error: 'event_type required' }, { status: 400 });
    }

    const summary = await fireNotification(event_type, context);
    return NextResponse.json({
        success: true,
        sent: summary.sent,
        skipped: summary.skipped,
        failed: summary.failed,
        triggersMatched: summary.triggersMatched,
    });
}
