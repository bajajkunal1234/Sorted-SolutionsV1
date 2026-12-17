import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/quote-approvals
 * Returns all off-catalog quote revisions pending Company approval alongside recently reviewed items.
 */
export async function GET() {
    try {
        const supabase = createServerSupabase();

        const [{ data: pendingRows, error: pErr }, { data: recentRows, error: rErr }] = await Promise.all([
            supabase
                .from('quote_revisions')
                .select('*')
                .eq('company_approval_status', 'pending')
                .order('created_at', { ascending: false })
                .limit(60),
            supabase
                .from('quote_revisions')
                .select('*')
                .in('company_approval_status', ['approved', 'adjusted', 'rejected'])
                .order('company_reviewed_at', { ascending: false })
                .limit(30),
        ]);

        if (pErr) throw pErr;
        if (rErr) throw rErr;

        const allRows = [...(pendingRows || []), ...(recentRows || [])];
        const jobIds = [...new Set(allRows.map(r => r.job_id).filter(Boolean))];

        let jobMap = {};
        if (jobIds.length > 0) {
            const { data: jobs } = await supabase
                .from('jobs')
                .select('id, job_number, customer_name, customer_phone, technician_name, appliance, category, status, scheduled_date')
                .in('id', jobIds);
            jobMap = Object.fromEntries((jobs || []).map(j => [String(j.id), j]));
        }

        const enrich = (list) => (list || []).map(rev => ({
            ...rev,
            job: jobMap[String(rev.job_id)] || null,
        }));

        return NextResponse.json({
            success: true,
            pending: enrich(pendingRows),
            recent: enrich(recentRows),
        });
    } catch (error) {
        console.error('[GET /api/admin/quote-approvals]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
