import { NextResponse } from 'next/server';
import { runRentalReminders, ensureAdminRentalTriggers } from '@/lib/rental-reminders';

export const dynamic = 'force-dynamic';

const VALID_SECRET = 'sorted_solutions_secret_2026';

function isAuthorizedCron(request) {
    const { searchParams } = new URL(request.url);
    const secret = searchParams.get('secret');
    const authHeader = request.headers.get('authorization');
    return (
        secret === VALID_SECRET ||
        authHeader === `Bearer ${VALID_SECRET}` ||
        request.headers.get('x-vercel-cron') === '1'
    );
}

/**
 * GET /api/cron/rental-reminders
 * - With ?preview=1: returns pending rental follow-ups (used by Notification Center UI)
 * - With valid cron secret / x-vercel-cron: runs automated daily reminder push dispatch
 */
export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const preview = searchParams.get('preview') === '1' || searchParams.get('dryRun') === '1';

        if (preview) {
            const data = await runRentalReminders({ dryRun: true, includeAllDue: true });
            return NextResponse.json({ success: true, ...data });
        }

        if (!isAuthorizedCron(request)) {
            return NextResponse.json({ success: false, error: 'Unauthorized cron request' }, { status: 401 });
        }

        await ensureAdminRentalTriggers().catch(err =>
            console.warn('[cron/rental-reminders] ensureAdminRentalTriggers:', err.message)
        );

        const includeAllDue = searchParams.get('all') === '1';
        const data = await runRentalReminders({ dryRun: false, includeAllDue });
        return NextResponse.json({ success: true, ...data });
    } catch (error) {
        console.error('[cron/rental-reminders GET] error:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

/**
 * POST /api/cron/rental-reminders
 * Called manually from Admin Notification Center ("Run Rental Follow-ups Now").
 */
export async function POST(request) {
    try {
        let body = {};
        try { body = await request.json(); } catch {}

        await ensureAdminRentalTriggers().catch(err =>
            console.warn('[cron/rental-reminders] ensureAdminRentalTriggers:', err.message)
        );

        const data = await runRentalReminders({
            dryRun: Boolean(body.dryRun),
            includeAllDue: body.includeAllDue !== false,
            ignoreDailyDedup: Boolean(body.ignoreDailyDedup),
        });
        return NextResponse.json({ success: true, ...data });
    } catch (error) {
        console.error('[cron/rental-reminders POST] error:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
