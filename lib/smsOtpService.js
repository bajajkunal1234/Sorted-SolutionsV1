import crypto from 'crypto';
import { cleanPhone10 } from '@/lib/partnerAuth';

export const SMS_DLT_SETTINGS_KEY = 'sms_dlt_settings';

export const OTP_PURPOSE_META = {
    start_job: {
        label: 'Start Job Arrival OTP',
        defaultTtlMin: 30,
        templateKey: 'start_job',
    },
    approve_quote: {
        label: 'Repair Estimate Approval OTP',
        defaultTtlMin: 60,
        templateKey: 'approve_quote',
    },
    approve_addon: {
        label: 'Mid-Job Add-On Approval OTP',
        defaultTtlMin: 60,
        templateKey: 'approve_addon',
    },
    confirm_visit2: {
        label: 'Visit 2 Schedule Confirmation OTP',
        defaultTtlMin: 1440,
        templateKey: 'confirm_visit2',
    },
    inspection_close: {
        label: 'Inspection / Visiting Fee Closure OTP',
        defaultTtlMin: 60,
        templateKey: 'inspection_close',
    },
    end_job: {
        label: 'Job Completion & Settlement OTP',
        defaultTtlMin: 60,
        templateKey: 'end_job',
    },
};

export const DEFAULT_SMS_DLT_SETTINGS = {
    provider: 'disabled', // 'disabled' | 'msg91' | 'fast2sms'
    apiKey: '',
    senderId: 'SRTSOL',
    entityId: '',
    templates: {
        start_job: '',
        approve_quote: '',
        approve_addon: '',
        confirm_visit2: '',
        inspection_close: '',
        end_job: '',
    },
};

export function mergeSmsDltSettings(raw = {}) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
        provider: ['disabled', 'msg91', 'fast2sms'].includes(src.provider) ? src.provider : 'disabled',
        apiKey: String(src.apiKey || ''),
        senderId: String(src.senderId || 'SRTSOL').trim().slice(0, 12),
        entityId: String(src.entityId || '').trim(),
        templates: {
            ...DEFAULT_SMS_DLT_SETTINGS.templates,
            ...(src.templates || {}),
        },
    };
}

export async function getSmsDltSettings(supabase) {
    try {
        const { data } = await supabase
            .from('website_settings')
            .select('value')
            .eq('key', SMS_DLT_SETTINGS_KEY)
            .maybeSingle();
        return mergeSmsDltSettings(data?.value || {});
    } catch {
        return mergeSmsDltSettings({});
    }
}

export function hashOtp(jobId, purpose, code) {
    const secret = process.env.OTP_HASH_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'sorted-otp-secret';
    return crypto
        .createHmac('sha256', secret)
        .update(`${jobId}:${purpose}:${String(code).trim()}`)
        .digest('hex');
}

export function generateNumericCode(digits = 4) {
    const min = Math.pow(10, digits - 1);
    const max = Math.pow(10, digits);
    return String(crypto.randomInt(min, max));
}

export function buildCustomerOtpMessage({ purpose, otp, jobNumber, snapshot = {} }) {
    const jLabel = jobNumber ? `Job #${jobNumber}` : 'your Sorted service';
    switch (purpose) {
        case 'start_job':
            return `Sorted: Share Start OTP ${otp} ONLY when the partner is at your doorstep for ${jLabel}.`;
        case 'approve_quote':
            return `Sorted: Share Approval OTP ${otp} ONLY if you approve Estimate #${snapshot.quote_number || ''} of Rs.${Number(snapshot.total_amount || 0).toLocaleString('en-IN')} for ${jLabel}.`;
        case 'approve_addon':
            return `Sorted: Share Add-On OTP ${otp} ONLY to approve extra repair +Rs.${Number(snapshot.additional_amount || 0).toLocaleString('en-IN')} (New Total Rs.${Number(snapshot.total_amount || 0).toLocaleString('en-IN')}) for ${jLabel}.`;
        case 'confirm_visit2':
            return `Sorted: Share Visit 2 OTP ${otp} to confirm re-visit on ${snapshot.visit2_date || ''} (${snapshot.visit2_slot || 'scheduled slot'}) for ${jLabel}.`;
        case 'inspection_close':
            return `Sorted: Share OTP ${otp} to close ${jLabel} with Inspection Fee Rs.${Number(snapshot.inspection_fee || 0).toLocaleString('en-IN')} (${snapshot.reason || 'Denied'}).`;
        case 'end_job':
            return `Sorted: Share End OTP ${otp} ONLY after checking appliance & paying Rs.${Number(snapshot.total_amount || 0).toLocaleString('en-IN')} for ${jLabel}.`;
        default:
            return `Sorted verification OTP for ${jLabel}: ${otp}`;
    }
}

export async function dispatchSmsViaGateway({ settings, phone, otp, purpose, message }) {
    const phone10 = cleanPhone10(phone);
    if (!phone10 || phone10.length !== 10) {
        return { sent: false, channel: 'app_fallback', reason: 'Invalid customer 10-digit mobile' };
    }

    if (!settings || settings.provider === 'disabled' || !settings.apiKey) {
        return {
            sent: false,
            channel: 'app_fallback',
            reason: 'DLT SMS gateway not configured yet; OTP published to Customer App & Notifications.',
        };
    }

    const templateId = settings.templates?.[purpose] || '';

    try {
        if (settings.provider === 'msg91') {
            const payload = templateId
                ? {
                    template_id: templateId,
                    sender: settings.senderId || 'SRTSOL',
                    recipients: [{ mobiles: `91${phone10}`, otp, var1: otp, message }],
                }
                : {
                    sender: settings.senderId || 'SRTSOL',
                    route: '4',
                    country: '91',
                    sms: [{ message, to: [phone10] }],
                };
            const url = templateId
                ? 'https://control.msg91.com/api/v5/flow/'
                : 'https://api.msg91.com/api/v2/sendsms';
            const res = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    authkey: settings.apiKey,
                },
                body: JSON.stringify(payload),
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data?.type !== 'error') {
                return { sent: true, channel: 'msg91', providerResponse: data };
            }
            return { sent: false, channel: 'app_fallback', reason: data?.message || `MSG91 HTTP ${res.status}` };
        }

        if (settings.provider === 'fast2sms') {
            const payload = templateId
                ? {
                    route: 'dlt',
                    sender_id: settings.senderId || 'SRTSOL',
                    message: templateId,
                    variables_values: otp,
                    numbers: phone10,
                }
                : {
                    route: 'otp',
                    variables_values: otp,
                    numbers: phone10,
                };
            const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    authorization: settings.apiKey,
                },
                body: JSON.stringify(payload),
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data?.return) {
                return { sent: true, channel: 'fast2sms', providerResponse: data };
            }
            return { sent: false, channel: 'app_fallback', reason: data?.message || `Fast2SMS HTTP ${res.status}` };
        }
    } catch (err) {
        return { sent: false, channel: 'app_fallback', reason: err.message };
    }

    return { sent: false, channel: 'app_fallback', reason: 'Unsupported provider' };
}

export async function issueJobOtp({
    supabase,
    jobId,
    jobNumber = '',
    customerId = null,
    purpose,
    phone = '',
    payloadSnapshot = {},
    ttlMinutes = null,
    isAdminOverride = false,
    issuedByAdmin = null,
    overrideReason = null,
}) {
    const meta = OTP_PURPOSE_META[purpose];
    if (!meta) {
        throw new Error(`Invalid OTP purpose: ${purpose}`);
    }

    const code = generateNumericCode(isAdminOverride ? 6 : 4);
    const otpHash = hashOtp(jobId, purpose, code);
    const ttl = Number(ttlMinutes) || (isAdminOverride ? 10 : meta.defaultTtlMin);
    const expiresAt = new Date(Date.now() + ttl * 60000).toISOString();

    // Expire any prior unverified codes of this exact purpose for this job
    await supabase
        .from('job_otps')
        .update({ expires_at: new Date().toISOString() })
        .eq('job_id', jobId)
        .eq('purpose', purpose)
        .is('verified_at', null);

    let channel = isAdminOverride ? 'admin_override' : 'app_fallback';
    let smsDispatch = { sent: false, channel };
    const message = isAdminOverride
        ? `Admin Override Code issued by ${issuedByAdmin || 'Admin'}: ${code}`
        : buildCustomerOtpMessage({ purpose, otp: code, jobNumber, snapshot: payloadSnapshot });

    if (!isAdminOverride) {
        const dltSettings = await getSmsDltSettings(supabase);
        smsDispatch = await dispatchSmsViaGateway({
            settings: dltSettings,
            phone,
            otp: code,
            purpose,
            message,
        });
        channel = smsDispatch.channel || 'app_fallback';

        // Publish OTP safely to Customer App notification bell as live backup
        if (customerId) {
            try {
                await supabase.from('app_notifications').insert({
                    recipient_type: 'customer',
                    recipient_id: String(customerId),
                    title: `${meta.label}: ${code}`,
                    message,
                    link: `/customer/dashboard?tab=services&jobId=${encodeURIComponent(jobId)}`,
                    is_read: false,
                });
            } catch {}
        }
    }

    const { data: inserted, error } = await supabase
        .from('job_otps')
        .insert({
            job_id: jobId,
            purpose,
            otp_hash: otpHash,
            otp_plain_preview: code,
            phone_sent_to: cleanPhone10(phone) || null,
            channel,
            payload_snapshot: payloadSnapshot || {},
            is_admin_override: Boolean(isAdminOverride),
            issued_by_admin: isAdminOverride ? (issuedByAdmin || 'Admin') : null,
            override_reason: isAdminOverride ? (overrideReason || 'Verified over phone') : null,
            expires_at: expiresAt,
        })
        .select('*')
        .single();

    if (error) throw error;

    return {
        otpRecord: inserted,
        plainCode: isAdminOverride ? code : undefined,
        channel,
        smsSent: smsDispatch.sent,
        smsFallbackReason: smsDispatch.reason || null,
        expiresAt,
    };
}

export async function isMatchingAdminOverrideOtp({ supabase, jobId, purpose, code }) {
    const cleanCode = String(code || '').trim();
    if (!cleanCode) return false;
    const { data: candidates } = await supabase
        .from('job_otps')
        .select('otp_hash, expires_at, attempts, max_attempts')
        .eq('job_id', jobId)
        .eq('purpose', purpose)
        .eq('is_admin_override', true)
        .is('verified_at', null)
        .order('created_at', { ascending: false })
        .limit(5);
    if (!candidates || candidates.length === 0) return false;
    const now = Date.now();
    const incomingHash = hashOtp(jobId, purpose, cleanCode);
    return candidates.some(c =>
        new Date(c.expires_at).getTime() > now &&
        (c.attempts || 0) < (c.max_attempts || 5) &&
        c.otp_hash === incomingHash
    );
}

export async function verifyJobOtp({
    supabase,
    jobId,
    purpose,
    code,
    expectedSnapshot = null,
    technicianId = null,
    technicianName = 'Partner',
}) {
    const cleanCode = String(code || '').trim();
    if (!cleanCode) {
        return { valid: false, status: 400, error: 'Please enter the OTP code.' };
    }

    const { data: candidates, error } = await supabase
        .from('job_otps')
        .select('*')
        .eq('job_id', jobId)
        .eq('purpose', purpose)
        .is('verified_at', null)
        .order('created_at', { ascending: false })
        .limit(3);

    if (error) throw error;
    if (!candidates || candidates.length === 0) {
        return { valid: false, status: 400, error: 'No active OTP found. Please request a fresh OTP.' };
    }

    const now = Date.now();
    const active = candidates.find(c => new Date(c.expires_at).getTime() > now);
    if (!active) {
        return { valid: false, status: 400, error: 'OTP has expired. Please tap Resend OTP or request an Admin Override.' };
    }

    if ((active.attempts || 0) >= (active.max_attempts || 5)) {
        return { valid: false, status: 429, error: 'Maximum OTP attempts exceeded. Please issue a new OTP.' };
    }

    const incomingHash = hashOtp(jobId, purpose, cleanCode);
    const hashMatches = incomingHash === active.otp_hash;

    if (!hashMatches) {
        await supabase
            .from('job_otps')
            .update({ attempts: (active.attempts || 0) + 1 })
            .eq('id', active.id);
        return {
            valid: false,
            status: 400,
            error: `Incorrect OTP. ${Math.max(0, (active.max_attempts || 5) - (active.attempts || 0) - 1)} attempt(s) remaining.`,
        };
    }

    // Snapshot binding check for quote/add-on approvals so amounts cannot be altered post-OTP
    if (!active.is_admin_override && expectedSnapshot && active.payload_snapshot) {
        if (
            expectedSnapshot.total_amount !== undefined &&
            active.payload_snapshot.total_amount !== undefined &&
            Math.abs(Number(expectedSnapshot.total_amount) - Number(active.payload_snapshot.total_amount)) > 1
        ) {
            return {
                valid: false,
                status: 409,
                error: 'Quote amount changed after OTP was sent. Please resend a fresh Approval OTP for the updated amount.',
            };
        }
    }

    const verifiedAt = new Date().toISOString();
    await supabase
        .from('job_otps')
        .update({
            verified_at: verifiedAt,
            verified_by_technician_id: technicianId || null,
        })
        .eq('id', active.id);

    const label = OTP_PURPOSE_META[purpose]?.label || purpose;
    try {
        await supabase.from('job_interactions').insert({
            job_id: jobId,
            type: active.is_admin_override ? 'admin-override-verified' : 'otp-verified',
            message: active.is_admin_override
                ? `${label} bypassed via Admin Override (Issued by ${active.issued_by_admin || 'Admin'}: ${active.override_reason || 'Phone verified'})`
                : `${label} verified cleanly with customer`,
            user_name: technicianName,
            metadata: {
                purpose,
                otp_id: active.id,
                is_admin_override: Boolean(active.is_admin_override),
                issued_by_admin: active.issued_by_admin || null,
                snapshot: active.payload_snapshot || {},
            },
        });
    } catch {}

    return {
        valid: true,
        otpRecord: active,
        isAdminOverride: Boolean(active.is_admin_override),
        verifiedAt,
        snapshot: active.payload_snapshot || {},
    };
}
