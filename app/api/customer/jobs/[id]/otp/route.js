import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { OTP_PURPOSE_META } from '@/lib/smsOtpService';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
    try {
        const supabase = createServerSupabase();
        const { id: jobId } = await params;
        const { searchParams } = new URL(request.url);
        const customerId = searchParams.get('customerId');

        const { data: job } = await supabase
            .from('jobs')
            .select('id, customer_id, account_id')
            .eq('id', jobId)
            .maybeSingle();

        if (!job) {
            return NextResponse.json({ success: false, error: 'Job not found' }, { status: 404 });
        }

        if (customerId) {
            let validCustIds = [job.customer_id, job.account_id].filter(Boolean).map(String);
            if (job.customer_id) {
                const { data: authCusts } = await supabase
                    .from('customers')
                    .select('id, ledger_id')
                    .or(`id.eq.${customerId},ledger_id.eq.${customerId}`);
                if (Array.isArray(authCusts)) {
                    authCusts.forEach(c => {
                        if (c.id) validCustIds.push(String(c.id));
                        if (c.ledger_id) validCustIds.push(String(c.ledger_id));
                    });
                }
            }
            if (!validCustIds.includes(String(customerId))) {
                return NextResponse.json({ success: false, error: 'Unauthorized job access' }, { status: 403 });
            }
        }

        const nowIso = new Date().toISOString();
        const { data: activeOtps, error } = await supabase
            .from('job_otps')
            .select('id, purpose, otp_plain_preview, payload_snapshot, expires_at, created_at')
            .eq('job_id', jobId)
            .eq('is_admin_override', false)
            .is('verified_at', null)
            .gt('expires_at', nowIso)
            .order('created_at', { ascending: false });

        if (error) throw error;

        const formatted = (activeOtps || []).map(row => ({
            id: row.id,
            purpose: row.purpose,
            label: OTP_PURPOSE_META[row.purpose]?.label || row.purpose,
            code: row.otp_plain_preview,
            snapshot: row.payload_snapshot || {},
            expiresAt: row.expires_at,
        }));

        return NextResponse.json({ success: true, otps: formatted });
    } catch (error) {
        console.error('[GET /api/customer/jobs/[id]/otp]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
