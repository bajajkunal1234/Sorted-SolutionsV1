import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { PARTNER_SETTINGS_KEY, mergePartnerSettings } from '@/lib/partnerConfig';
import { safeSupabaseCall } from '@/lib/partnerAuth';
import { issueJobOtp, OTP_PURPOSE_META } from '@/lib/smsOtpService';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
    try {
        const supabase = createServerSupabase();
        const { id: jobId } = await params;

        const { data: rows, error } = await supabase
            .from('job_otps')
            .select('id, purpose, channel, phone_sent_to, is_admin_override, issued_by_admin, override_reason, payload_snapshot, attempts, expires_at, verified_at, created_at, otp_plain_preview')
            .eq('job_id', jobId)
            .order('created_at', { ascending: false })
            .limit(25);

        if (error) throw error;

        return NextResponse.json({ success: true, data: rows || [] });
    } catch (error) {
        console.error('[GET /api/admin/jobs/[id]/override-otp]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

export async function POST(request, { params }) {
    try {
        const supabase = createServerSupabase();
        const { id: jobId } = await params;
        const body = await request.json();
        const { purpose, reason, issuedBy = 'Admin', payloadSnapshot = {} } = body;

        if (!purpose || !OTP_PURPOSE_META[purpose]) {
            return NextResponse.json({ success: false, error: 'Valid OTP purpose is required' }, { status: 400 });
        }
        if (!reason || !String(reason).trim()) {
            return NextResponse.json({ success: false, error: 'Mandatory reason is required to issue an Admin Override Code' }, { status: 400 });
        }

        const [{ data: job }, { data: settingsRow }] = await Promise.all([
            supabase.from('jobs').select('id, job_number, customer_id').eq('id', jobId).single(),
            supabase.from('website_settings').select('value').eq('key', PARTNER_SETTINGS_KEY).maybeSingle(),
        ]);

        if (!job) {
            return NextResponse.json({ success: false, error: 'Job not found' }, { status: 404 });
        }

        const settings = mergePartnerSettings(settingsRow?.value || {});
        const ttlMin = Number(body.ttlMinutes || settings.pipelineGates?.overrideCodeTtlMinutes || 10);

        const issued = await issueJobOtp({
            supabase,
            jobId,
            jobNumber: job.job_number || '',
            customerId: job.customer_id || null,
            purpose,
            payloadSnapshot,
            ttlMinutes: ttlMin,
            isAdminOverride: true,
            issuedByAdmin: String(issuedBy).trim(),
            overrideReason: String(reason).trim(),
        });

        await safeSupabaseCall(supabase.from('job_interactions').insert({
            job_id: jobId,
            type: 'admin-override-issued',
            message: `Admin issued ${ttlMin}-min override code for ${OTP_PURPOSE_META[purpose].label}: ${String(reason).trim()}`,
            user_name: String(issuedBy).trim(),
            metadata: { purpose, ttl_minutes: ttlMin, otp_id: issued.otpRecord.id },
        }));

        return NextResponse.json({
            success: true,
            code: issued.plainCode,
            purpose,
            expiresAt: issued.expiresAt,
            ttlMinutes: ttlMin,
        });
    } catch (error) {
        console.error('[POST /api/admin/jobs/[id]/override-otp]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
