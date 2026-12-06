import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { createServerSupabase } from '@/lib/supabase-server';
import { logInteractionServer } from '@/lib/log-interaction-server';
import {
    cleanPhone10,
    findTechnicianByPhone,
    generatePartnerToken,
    getClientIp,
    sanitizePartner,
} from '@/lib/partnerAuth';
import { PARTNER_SETTINGS_KEY, mergePartnerSettings } from '@/lib/partnerConfig';

export const dynamic = 'force-dynamic';

export async function GET(request) {
    try {
        const supabase = createServerSupabase();
        const { searchParams } = new URL(request.url);
        const phone = searchParams.get('phone');
        const phone10 = cleanPhone10(phone);

        if (!phone10 || phone10.length < 10) {
            return NextResponse.json({ success: false, error: 'Valid 10-digit phone number required' }, { status: 400 });
        }

        const existing = await findTechnicianByPhone(supabase, phone10);
        if (!existing) {
            return NextResponse.json({ success: true, exists: false });
        }

        return NextResponse.json({
            success: true,
            exists: true,
            isFired: !!existing.is_fired,
            isBlocked: Boolean(existing.is_blocked),
            isActive: existing.is_active === true,
            hasPassword: !!existing.password_hash,
            onboarding_status: existing.onboarding_status || 'approved',
            partner_tier: existing.partner_tier || 'freelance',
            name: existing.name || '',
        });
    } catch (error) {
        console.error('[GET /api/partner/auth]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const supabase = createServerSupabase();
        const body = await request.json();
        const { action } = body;

        // 1. LOGOUT
        if (action === 'logout') {
            const { technicianId } = body;
            if (technicianId) {
                await supabase
                    .from('technicians')
                    .update({ current_session_token: null, updated_at: new Date().toISOString() })
                    .eq('id', technicianId);
            }
            return NextResponse.json({ success: true });
        }

        // Load partner app settings
        const { data: settingsRow } = await supabase
            .from('website_settings')
            .select('value')
            .eq('key', PARTNER_SETTINGS_KEY)
            .maybeSingle();
        const settings = mergePartnerSettings(settingsRow?.value || {});

        // 2. REGISTER OR RESUME PARTNER SELF-ONBOARDING (via OTP or PIN/Password)
        if (action === 'register_or_resume') {
            const phone10 = cleanPhone10(body.phone);
            const fullName = String(body.name || '').trim();
            const password = String(body.password || '').trim();
            const otpVerified = Boolean(body.otpVerified);

            if (!phone10 || phone10.length !== 10) {
                return NextResponse.json({ success: false, error: 'Enter a valid 10-digit mobile number' }, { status: 400 });
            }

            if (settings.onboarding.requireOtpVerification && !otpVerified) {
                return NextResponse.json({ success: false, error: 'Phone OTP verification is required before joining' }, { status: 400 });
            }

            const existing = await findTechnicianByPhone(supabase, phone10);

            if (existing) {
                if (existing.is_fired) {
                    return NextResponse.json({ success: false, error: 'This partner account has been terminated. Please contact Sorted Support.' }, { status: 403 });
                }

                const sessionToken = generatePartnerToken();
                const ip = getClientIp(request);

                const updates = {
                    current_session_token: sessionToken,
                    last_device_ip: ip,
                    updated_at: new Date().toISOString(),
                };
                if (!existing.password_hash && password.length >= 4) {
                    updates.password_hash = await bcrypt.hash(password, 12);
                }
                if (body.firebaseUid && !existing.firebase_uid) {
                    updates.firebase_uid = body.firebaseUid;
                }

                const { data: updated, error: upErr } = await supabase
                    .from('technicians')
                    .update(updates)
                    .eq('id', existing.id)
                    .select('*')
                    .single();

                if (upErr) throw upErr;

                return NextResponse.json({
                    success: true,
                    isNew: false,
                    sessionToken,
                    partner: sanitizePartner(updated),
                    message: 'Resumed your partner account',
                });
            }

            // Create new L1 applicant
            if (!settings.onboarding.allowSelfOnboarding) {
                return NextResponse.json({ success: false, error: 'Self-onboarding is currently paused by Admin' }, { status: 403 });
            }

            if (!fullName) {
                return NextResponse.json({ success: false, error: 'Please enter your full name' }, { status: 400 });
            }

            if (!settings.onboarding.requireOtpVerification && password.length < 4) {
                return NextResponse.json({ success: false, error: 'Create at least a 4-character login PIN or password' }, { status: 400 });
            }

            const startTier = settings.onboarding.defaultStartingTier || 'freelance';
            const tierCfg = settings.tiers[startTier] || settings.tiers.freelance;
            const sessionToken = generatePartnerToken();
            const ip = getClientIp(request);
            const passwordHash = password ? await bcrypt.hash(password, 12) : null;

            const insertPayload = {
                name: fullName,
                phone: `+91${phone10}`,
                username: `p_${phone10}`,
                password_hash: passwordHash,
                firebase_uid: body.firebaseUid || null,
                status: 'onboarding',
                is_active: false,
                partner_tier: startTier,
                onboarding_status: 'draft',
                onboarding_step: 1,
                onboarding_data: {
                    fullName,
                    phone: phone10,
                    joinedAt: new Date().toISOString(),
                    appliedTier: startTier,
                },
                free_leads_remaining: Number(tierCfg?.freeLeadsIncluded ?? 5),
                wallet_balance: 0,
                current_session_token: sessionToken,
                last_device_ip: ip,
            };

            const { data: created, error: createErr } = await supabase
                .from('technicians')
                .insert([insertPayload])
                .select('*')
                .single();

            if (createErr) throw createErr;

            logInteractionServer({
                type: 'partner-onboarding-started',
                category: 'account',
                performedByName: fullName,
                description: `New partner began self-onboarding (${phone10}) at Tier: ${startTier}`,
                metadata: { technician_id: created.id, tier: startTier },
                source: 'Partner App',
            }).catch(() => {});

            return NextResponse.json({
                success: true,
                isNew: true,
                sessionToken,
                partner: sanitizePartner(created),
                message: 'Partner profile created — complete onboarding to start receiving jobs',
            });
        }

        // 3. PASSWORD LOGIN (existing partner or technician)
        if (action === 'login_password') {
            const identifier = String(body.phone || body.identifier || '').trim();
            const password = String(body.password || '');

            if (!identifier || !password) {
                return NextResponse.json({ success: false, error: 'Mobile/username and password are required' }, { status: 400 });
            }

            const phone10 = cleanPhone10(identifier);
            let partner = phone10.length === 10 ? await findTechnicianByPhone(supabase, phone10) : null;

            if (!partner) {
                const { data: byUsername } = await supabase
                    .from('technicians')
                    .select('*')
                    .eq('username', identifier)
                    .maybeSingle();
                partner = byUsername || null;
            }

            if (!partner) {
                return NextResponse.json({ success: false, error: 'No partner account found. Tap "Join & Onboard" to get started.' }, { status: 404 });
            }

            if (partner.is_fired) {
                return NextResponse.json({ success: false, error: 'This account has been deactivated by Sorted Solutions.' }, { status: 403 });
            }

            if (!partner.password_hash) {
                return NextResponse.json({ success: false, error: 'No password set on this account. Please login with Mobile OTP.' }, { status: 400 });
            }

            const isValid = partner.password_hash.startsWith('$2')
                ? await bcrypt.compare(password, partner.password_hash)
                : partner.password_hash === password;

            if (!isValid) {
                return NextResponse.json({ success: false, error: 'Incorrect password' }, { status: 401 });
            }

            if (partner.current_session_token && !body.confirm_logout_other_device) {
                return NextResponse.json({
                    success: false,
                    require_confirmation: true,
                    message: 'You are logged in on another device. Continue here and log out the other device?',
                }, { status: 409 });
            }

            const sessionToken = generatePartnerToken();
            const ip = getClientIp(request);

            const { data: updated, error: upErr } = await supabase
                .from('technicians')
                .update({
                    current_session_token: sessionToken,
                    last_device_ip: ip,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', partner.id)
                .select('*')
                .single();

            if (upErr) throw upErr;

            return NextResponse.json({
                success: true,
                sessionToken,
                partner: sanitizePartner(updated),
            });
        }

        // 4. OTP LOGIN (Firebase OTP verified on client)
        if (action === 'login_otp') {
            const phone10 = cleanPhone10(body.phone);
            if (!phone10 || phone10.length !== 10) {
                return NextResponse.json({ success: false, error: 'Valid 10-digit phone required' }, { status: 400 });
            }

            const partner = await findTechnicianByPhone(supabase, phone10);
            if (!partner) {
                return NextResponse.json({
                    success: false,
                    needsRegistration: true,
                    error: 'No existing partner account found — please enter your name to begin onboarding.',
                }, { status: 404 });
            }

            if (partner.is_fired) {
                return NextResponse.json({ success: false, error: 'This account has been deactivated.' }, { status: 403 });
            }

            if (partner.current_session_token && !body.confirm_logout_other_device) {
                return NextResponse.json({
                    success: false,
                    require_confirmation: true,
                    message: 'Already logged in on another device. Log out other device and continue here?',
                }, { status: 409 });
            }

            const sessionToken = generatePartnerToken();
            const ip = getClientIp(request);

            const { data: updated, error: upErr } = await supabase
                .from('technicians')
                .update({
                    current_session_token: sessionToken,
                    last_device_ip: ip,
                    firebase_uid: body.firebaseUid || partner.firebase_uid || null,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', partner.id)
                .select('*')
                .single();

            if (upErr) throw upErr;

            return NextResponse.json({
                success: true,
                sessionToken,
                partner: sanitizePartner(updated),
            });
        }

        return NextResponse.json({ success: false, error: 'Unsupported action' }, { status: 400 });
    } catch (error) {
        console.error('[POST /api/partner/auth]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
