import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { logInteractionServer } from '@/lib/log-interaction-server';
import {
    cleanPhone10,
    findTechnicianByPhone,
    generatePartnerToken,
    getClientIp,
    getPartnerStaticOtpConfig,
    sanitizePartner,
    verifyPartnerStaticOtpCode,
} from '@/lib/partnerAuth';
import { PARTNER_SETTINGS_KEY, mergePartnerSettings } from '@/lib/partnerConfig';
import { fireNotification } from '@/lib/fire-notification';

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

        if ('app_access' in existing && existing.app_access !== 'service_partner') {
            return NextResponse.json({
                success: true,
                exists: true,
                isInhouseTechnician: true,
                blockPartnerLogin: true,
                error: 'This number belongs to a Company Technician account. Please use the Technician App (/login).',
                name: existing.name || '',
            });
        }

        const staticCfg = await getPartnerStaticOtpConfig(supabase, phone10);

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
            usesStaticOtp: Boolean(staticCfg),
            otpLength: Number(staticCfg?.otpLength || 4),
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
                const { data: techRow } = await supabase
                    .from('technicians')
                    .select('id, phone')
                    .eq('id', technicianId)
                    .maybeSingle();
                const staticCfg = techRow?.phone ? await getPartnerStaticOtpConfig(supabase, techRow.phone) : null;
                if (!staticCfg?.allowMultiSession) {
                    await supabase
                        .from('technicians')
                        .update({ current_session_token: null, updated_at: new Date().toISOString() })
                        .eq('id', technicianId);
                }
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

        // 2. REGISTER OR RESUME PARTNER SELF-ONBOARDING (OTP Verified Only)
        if (action === 'register_or_resume') {
            const phone10 = cleanPhone10(body.phone);
            const fullName = String(body.name || '').trim();
            const otpVerified = Boolean(body.otpVerified);

            if (!phone10 || phone10.length !== 10) {
                return NextResponse.json({ success: false, error: 'Enter a valid 10-digit mobile number' }, { status: 400 });
            }

            if (!otpVerified) {
                return NextResponse.json({ success: false, error: 'Mobile OTP verification is required to continue' }, { status: 400 });
            }

            const existing = await findTechnicianByPhone(supabase, phone10);

            if (existing) {
                if ('app_access' in existing && existing.app_access !== 'service_partner') {
                    return NextResponse.json({
                        success: false,
                        error: 'This mobile number is registered under Technicians. Please log in to the Technician App (/login).'
                    }, { status: 403 });
                }
                if (existing.is_fired) {
                    return NextResponse.json({ success: false, error: 'This partner account has been terminated. Please contact Sorted Support.' }, { status: 403 });
                }

                const staticCfg = await getPartnerStaticOtpConfig(supabase, phone10);
                if (staticCfg && !verifyPartnerStaticOtpCode(phone10, body.staticOtpCode, staticCfg)) {
                    return NextResponse.json({
                        success: false,
                        error: 'Invalid login OTP. Please enter your Partner Login OTP.',
                    }, { status: 401 });
                }

                const sessionToken = (staticCfg?.allowMultiSession && existing.current_session_token)
                    ? existing.current_session_token
                    : generatePartnerToken();
                const ip = getClientIp(request);

                const updates = {
                    current_session_token: sessionToken,
                    last_device_ip: ip,
                    updated_at: new Date().toISOString(),
                };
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

            const startTier = settings.onboarding.defaultStartingTier || 'freelance';
            const tierCfg = settings.tiers[startTier] || settings.tiers.freelance;
            const sessionToken = generatePartnerToken();
            const ip = getClientIp(request);

            const insertPayload = {
                name: fullName,
                phone: `+91${phone10}`,
                username: `p_${phone10}`,
                password_hash: null,
                firebase_uid: body.firebaseUid || null,
                app_access: 'service_partner',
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
                free_leads_remaining: Number(tierCfg?.freeLeadsIncluded ?? 4),
                wallet_balance: 0,
                current_session_token: sessionToken,
                last_device_ip: ip,
            };

            let created = null;
            let createErr = null;
            ({ data: created, error: createErr } = await supabase
                .from('technicians')
                .insert([insertPayload])
                .select('*')
                .single());

            // Pre-migration safety fallback if app_access column hasn't been migrated yet
            if (createErr && String(createErr.message || '').includes('app_access')) {
                const { app_access: _omit, ...fallbackPayload } = insertPayload;
                ({ data: created, error: createErr } = await supabase
                    .from('technicians')
                    .insert([fallbackPayload])
                    .select('*')
                    .single());
            }

            if (createErr) throw createErr;

            logInteractionServer({
                type: 'partner-onboarding-started',
                category: 'account',
                performedByName: fullName,
                description: `New partner began self-onboarding (${phone10}) at Tier: ${startTier}`,
                metadata: { technician_id: created.id, tier: startTier },
                source: 'Partner App',
            }).catch(() => {});

            await fireNotification('partner_onboarding_started', {
                technician_id: String(created.id),
                partner_name: fullName,
                technician_name: fullName,
                partner_phone: `+91${phone10}`,
                customer_phone: `+91${phone10}`,
                tier: startTier,
                link: '/admin?tab=reports&section=partner-app&subTab=applications',
                tag: `partner-start-${created.id}`,
                fallback_message: `${fullName} (+91${phone10}) started Partner Onboarding (Tier: ${startTier}).`,
            }).catch(err => console.error('[partner/auth] fireNotification error:', err.message));

            return NextResponse.json({
                success: true,
                isNew: true,
                sessionToken,
                partner: sanitizePartner(created),
                message: 'Partner profile created — complete onboarding to start receiving jobs',
            });
        }

        // 3. PASSWORD LOGIN REMOVED (OTP ONLY)
        if (action === 'login_password') {
            return NextResponse.json(
                { success: false, error: 'Password login has been removed. Please log in with Mobile OTP.' },
                { status: 400 }
            );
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

            if ('app_access' in partner && partner.app_access !== 'service_partner') {
                return NextResponse.json({
                    success: false,
                    error: 'This mobile belongs to an in-house Technician (Sundry Creditors > Technicians). Please use the Technician App at /login.',
                }, { status: 403 });
            }

            if (partner.is_fired) {
                return NextResponse.json({ success: false, error: 'This account has been deactivated.' }, { status: 403 });
            }

            const staticCfg = await getPartnerStaticOtpConfig(supabase, phone10);
            if (staticCfg) {
                if (!verifyPartnerStaticOtpCode(phone10, body.staticOtpCode, staticCfg)) {
                    return NextResponse.json({
                        success: false,
                        error: 'Invalid Partner Login OTP. Please check and try again.',
                    }, { status: 401 });
                }
            }

            if (!staticCfg?.allowMultiSession && partner.current_session_token && !body.confirm_logout_other_device) {
                return NextResponse.json({
                    success: false,
                    require_confirmation: true,
                    message: 'Already logged in on another device. Log out other device and continue here?',
                }, { status: 409 });
            }

            const sessionToken = (staticCfg?.allowMultiSession && partner.current_session_token)
                ? partner.current_session_token
                : generatePartnerToken();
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
