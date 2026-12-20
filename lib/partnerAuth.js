import crypto from 'crypto';

export function getClientIp(request) {
    const xff = request.headers.get('x-forwarded-for');
    if (xff) return xff.split(',')[0].trim();
    const realIp = request.headers.get('x-real-ip');
    if (realIp) return realIp;
    return '127.0.0.1';
}

export function generatePartnerToken() {
    try {
        return crypto.randomUUID();
    } catch {
        return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
}

export function cleanPhone10(raw = '') {
    const digits = String(raw || '').replace(/\D/g, '');
    return digits.length >= 10 ? digits.slice(-10) : digits;
}

export async function findTechnicianByPhone(supabase, phone10) {
    if (!phone10 || phone10.length < 10) return null;
    const loosePattern = '%' + phone10.split('').join('%') + '%';
    const { data: candidates, error } = await supabase
        .from('technicians')
        .select('*')
        .ilike('phone', loosePattern)
        .limit(20);

    if (error || !candidates) return null;
    return candidates.find(t => t.phone && cleanPhone10(t.phone) === phone10) || null;
}

/**
 * Validates partner session (`x-session-token` + `technicianId`).
 * Allows draft/submitted/revision_requested partners through for onboarding APIs,
 * and checks `is_fired` to block terminated techs.
 */
export async function authenticatePartnerRequest(supabase, request, explicitTechId = null) {
    const sessionToken = request.headers.get('x-session-token');
    const url = new URL(request.url);
    const technicianId = explicitTechId || url.searchParams.get('technicianId');

    if (!technicianId || !sessionToken) {
        return { error: 'Missing partner credentials', status: 401 };
    }

    const { data: partner, error } = await supabase
        .from('technicians')
        .select('*')
        .eq('id', technicianId)
        .maybeSingle();

    if (error || !partner) {
        return { error: 'Partner account not found', status: 404 };
    }

    if (partner.is_fired) {
        return { error: 'This partner account has been terminated', status: 403 };
    }

    if ('app_access' in partner && partner.app_access !== 'service_partner') {
        return { error: 'This account belongs to Technicians (Sundry Creditors > Technicians). Please use the Technician App.', status: 403 };
    }

    if (!partner.current_session_token || partner.current_session_token !== sessionToken) {
        return { error: 'Session expired or logged in on another device', status: 401 };
    }

    return { partner };
}

export const PARTNER_STATIC_OTP_KEY = 'partner_static_login_otps';

export function hashPartnerStaticOtp(phone10, code) {
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.OTP_HASH_SECRET || 'sorted-partner-static-otp';
    return crypto
        .createHmac('sha256', secret)
        .update(`${cleanPhone10(phone10)}:${String(code || '').trim()}`)
        .digest('hex');
}

export async function getPartnerStaticOtpConfig(supabase, phone10) {
    const clean10 = cleanPhone10(phone10);
    if (!supabase || !clean10 || clean10.length !== 10) return null;
    try {
        const { data } = await supabase
            .from('website_settings')
            .select('value')
            .eq('key', PARTNER_STATIC_OTP_KEY)
            .maybeSingle();
        const entry = data?.value?.entries?.[clean10] || data?.value?.[clean10] || null;
        if (!entry || !entry.enabled || !entry.codeHash) return null;
        return entry;
    } catch {
        return null;
    }
}

export function verifyPartnerStaticOtpCode(phone10, code, config) {
    if (!config?.enabled || !config?.codeHash) return false;
    const candidate = String(code || '').trim();
    if (!candidate) return false;
    const expected = Buffer.from(String(config.codeHash), 'hex');
    const actual = Buffer.from(hashPartnerStaticOtp(phone10, candidate), 'hex');
    if (expected.length === 0 || expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
}

export async function safeSupabaseCall(builder) {
    try {
        return await builder;
    } catch {
        return null;
    }
}

export function sanitizePartner(partner, { includeAdminFields = false } = {}) {
    if (!partner) return null;
    const { password_hash, current_session_token, ...safe } = partner;
    const showBlockReason = safe.show_block_reason_to_partner !== false;
    return {
        ...safe,
        is_active: safe.is_active === true,
        is_blocked: Boolean(safe.is_blocked),
        show_block_reason_to_partner: showBlockReason,
        blocked_reason_code: includeAdminFields || showBlockReason ? (safe.blocked_reason_code || null) : null,
        blocked_reason_label: includeAdminFields || showBlockReason ? (safe.blocked_reason_label || null) : null,
        blocked_notes: includeAdminFields || showBlockReason ? (safe.blocked_notes || null) : null,
        blocked_by: includeAdminFields ? (safe.blocked_by || null) : undefined,
        partner_tier: safe.partner_tier || 'freelance',
        onboarding_status: safe.onboarding_status || 'approved',
        service_pincodes: Array.isArray(safe.service_pincodes) ? safe.service_pincodes : [],
        excluded_pincodes: Array.isArray(safe.excluded_pincodes) ? safe.excluded_pincodes : [],
        onboarding_data: safe.onboarding_data && typeof safe.onboarding_data === 'object' ? safe.onboarding_data : {},
        bank_details: safe.bank_details && typeof safe.bank_details === 'object' ? safe.bank_details : {},
        wallet_balance: Number(safe.wallet_balance || 0),
        free_leads_remaining: Number(safe.free_leads_remaining ?? 0),
    };
}
