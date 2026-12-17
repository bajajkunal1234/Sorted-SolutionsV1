import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { authenticatePartnerRequest } from '@/lib/partnerAuth';
import { PARTNER_SETTINGS_KEY, mergePartnerSettings } from '@/lib/partnerConfig';
import { issueJobOtp, verifyJobOtp, OTP_PURPOSE_META } from '@/lib/smsOtpService';

export const dynamic = 'force-dynamic';

export async function POST(request, { params }) {
    try {
        const supabase = createServerSupabase();
        const { id: jobId } = await params;
        const body = await request.json();
        const { action, purpose, code, technicianId, payloadSnapshot = {}, expectedSnapshot = null } = body;

        const authResult = await authenticatePartnerRequest(supabase, request, technicianId);
        if (authResult.error) {
            return NextResponse.json({ success: false, error: authResult.error }, { status: authResult.status });
        }
        const { partner } = authResult;

        if (!purpose || !OTP_PURPOSE_META[purpose]) {
            return NextResponse.json({ success: false, error: 'Unsupported OTP purpose' }, { status: 400 });
        }

        const { data: job, error: jobErr } = await supabase
            .from('jobs')
            .select('*, customer:accounts(id, name, mobile, phone)')
            .eq('id', jobId)
            .single();

        if (jobErr || !job) {
            return NextResponse.json({ success: false, error: 'Job not found' }, { status: 404 });
        }

        if (String(job.technician_id) !== String(partner.id)) {
            return NextResponse.json({ success: false, error: 'You are not assigned to this job' }, { status: 403 });
        }

        if (action === 'send') {
            const customerPhone =
                body.phone ||
                job.customer_phone ||
                job.mobile ||
                job.customer?.mobile ||
                job.customer?.phone ||
                '';

            const issued = await issueJobOtp({
                supabase,
                jobId,
                jobNumber: job.job_number || '',
                customerId: job.customer_id || job.account_id || job.customer?.id || null,
                purpose,
                phone: customerPhone,
                payloadSnapshot,
            });

            return NextResponse.json({
                success: true,
                purpose,
                channel: issued.channel,
                smsSent: issued.smsSent,
                smsFallbackReason: issued.smsFallbackReason,
                phoneMasked: customerPhone ? `••••${String(customerPhone).replace(/\D/g, '').slice(-4)}` : 'Customer App',
                expiresAt: issued.expiresAt,
            });
        }

        if (action === 'verify') {
            const verification = await verifyJobOtp({
                supabase,
                jobId,
                purpose,
                code,
                expectedSnapshot,
                technicianId: partner.id,
                technicianName: partner.name,
            });

            if (!verification.valid) {
                return NextResponse.json(
                    { success: false, error: verification.error },
                    { status: verification.status || 400 }
                );
            }

            return NextResponse.json({
                success: true,
                purpose,
                verifiedAt: verification.verifiedAt,
                isAdminOverride: verification.isAdminOverride,
                snapshot: verification.snapshot,
            });
        }

        if (action === 'request_override') {
            const reason = String(body.reason || 'Customer unable to receive SMS on-site').trim();
            await Promise.all([
                supabase.from('app_notifications').insert({
                    recipient_type: 'admin',
                    recipient_id: 'admin',
                    title: `OTP Override Requested · Job #${job.job_number || jobId.slice(0, 6)}`,
                    message: `${partner.name} requested ${OTP_PURPOSE_META[purpose].label} override: ${reason}`,
                    link: `/admin?tab=jobs&jobId=${encodeURIComponent(jobId)}`,
                    is_read: false,
                }),
                supabase.from('job_interactions').insert({
                    job_id: jobId,
                    type: 'otp-override-requested',
                    message: `${partner.name} requested Admin Override for ${OTP_PURPOSE_META[purpose].label}: ${reason}`,
                    user_name: partner.name,
                    metadata: { purpose, reason, technician_id: partner.id },
                }),
            ]).catch(() => {});

            return NextResponse.json({
                success: true,
                message: 'Override request sent to Sorted Admin Desk. Please call Admin to obtain your temporary override code.',
            });
        }

        const { data: settingsRow } = await supabase
            .from('website_settings')
            .select('value')
            .eq('key', PARTNER_SETTINGS_KEY)
            .maybeSingle();
        const settings = mergePartnerSettings(settingsRow?.value || {});

        return NextResponse.json({ success: false, error: 'Unsupported OTP action', gates: settings.pipelineGates }, { status: 400 });
    } catch (error) {
        console.error('[POST /api/partner/jobs/[id]/otp]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
