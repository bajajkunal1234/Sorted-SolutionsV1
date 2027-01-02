import { createServerSupabase } from '@/lib/supabase-server';
import { NextResponse } from 'next/server';
import { JOB_DETAIL_SELECT, UUID_REGEX, enrichJobsWithProperties } from '@/lib/jobsEnricher';

export const dynamic = 'force-dynamic';

// GET /api/admin/jobs/[id] - Fetch a single job with full details (by UUID or job_number)
export async function GET(request, { params }) {
    const supabase = createServerSupabase();
    try {
        const { id } = await params;
        const target = String(id || '').trim();
        if (!target) {
            return NextResponse.json({ success: false, error: 'Job ID is required' }, { status: 400 });
        }

        let query = supabase
            .from('jobs')
            .select(JOB_DETAIL_SELECT);

        if (UUID_REGEX.test(target)) {
            query = query.eq('id', target);
        } else {
            query = query.ilike('job_number', target);
        }

        const { data, error } = await query.maybeSingle();
        if (error) throw error;

        if (!data) {
            return NextResponse.json({ success: false, error: 'Job not found' }, { status: 404 });
        }

        const [enriched] = await enrichJobsWithProperties(supabase, [data], { stripCustomerProperties: false });

        return NextResponse.json({ success: true, data: enriched });
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
