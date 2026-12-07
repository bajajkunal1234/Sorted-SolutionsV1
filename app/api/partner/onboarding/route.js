import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { authenticatePartnerRequest, sanitizePartner, safeSupabaseCall } from '@/lib/partnerAuth';
import { PARTNER_SETTINGS_KEY, mergePartnerSettings } from '@/lib/partnerConfig';
import { logInteractionServer } from '@/lib/log-interaction-server';
import { generateAccountSKU } from '@/lib/generateAccountSKU';

export const dynamic = 'force-dynamic';

export async function GET(request) {
    try {
        const supabase = createServerSupabase();
        const authResult = await authenticatePartnerRequest(supabase, request);
        if (authResult.error) {
            return NextResponse.json({ success: false, error: authResult.error }, { status: authResult.status });
        }

        const { data: settingsRow } = await supabase
            .from('website_settings')
            .select('value')
            .eq('key', PARTNER_SETTINGS_KEY)
            .maybeSingle();

        return NextResponse.json({
            success: true,
            partner: sanitizePartner(authResult.partner),
            settings: mergePartnerSettings(settingsRow?.value || {}),
        });
    } catch (error) {
        console.error('[GET /api/partner/onboarding]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

export async function PUT(request) {
    try {
        const supabase = createServerSupabase();
        const body = await request.json();
        const authResult = await authenticatePartnerRequest(supabase, request, body.technicianId);
        if (authResult.error) {
            return NextResponse.json({ success: false, error: authResult.error }, { status: authResult.status });
        }

        const { partner } = authResult;
        if (partner.is_blocked || partner.is_fired) {
            return NextResponse.json(
                { success: false, error: 'Your Partner ID is currently blocked. Onboarding changes are disabled.' },
                { status: 403 }
            );
        }
        const action = body.action || 'save_draft'; // 'save_draft' | 'submit'
        const incomingData = body.onboarding_data && typeof body.onboarding_data === 'object' ? body.onboarding_data : {};
        const mergedOnboardingData = {
            ...(partner.onboarding_data && typeof partner.onboarding_data === 'object' ? partner.onboarding_data : {}),
            ...incomingData,
            lastUpdatedAt: new Date().toISOString(),
        };

        // Load admin partner settings for auto-approve / quiz rules
        const { data: settingsRow } = await supabase
            .from('website_settings')
            .select('value')
            .eq('key', PARTNER_SETTINGS_KEY)
            .maybeSingle();
        const settings = mergePartnerSettings(settingsRow?.value || {});

        // Derive normalized technician fields from wizard payload
        const derivedSkills = Array.isArray(mergedOnboardingData.appliances)
            ? mergedOnboardingData.appliances.map(a => a.name || a.id).filter(Boolean)
            : (partner.skills || []);

        const derivedSpecializations = [];
        if (Array.isArray(mergedOnboardingData.appliances)) {
            mergedOnboardingData.appliances.forEach(app => {
                (app.brands || []).forEach(b => derivedSpecializations.push(`${app.name || app.id}: ${b}`));
            });
        }

        const includedPins = Array.isArray(mergedOnboardingData.included_pincodes)
            ? [...new Set(mergedOnboardingData.included_pincodes.map(p => String(p).trim()).filter(Boolean))]
            : (partner.service_pincodes || []);

        const excludedPins = Array.isArray(mergedOnboardingData.excluded_pincodes)
            ? [...new Set(mergedOnboardingData.excluded_pincodes.map(p => String(p).trim()).filter(Boolean))]
            : (partner.excluded_pincodes || []);

        const derivedWorkHistory = mergedOnboardingData.experienceType === 'fresher'
            ? []
            : (Array.isArray(mergedOnboardingData.workHistory) ? mergedOnboardingData.workHistory : []);
        const derivedYearsExperience = mergedOnboardingData.experienceType === 'fresher'
            ? 0
            : derivedWorkHistory.length > 0
            ? Number(derivedWorkHistory.reduce((sum, item) => sum + (Number(item?.years) || 0), 0).toFixed(1))
            : (mergedOnboardingData.yearsExperience !== undefined && mergedOnboardingData.yearsExperience !== ''
                ? Number(mergedOnboardingData.yearsExperience)
                : partner.years_experience);

        const updatePayload = {
            onboarding_data: mergedOnboardingData,
            onboarding_step: Number(body.step || partner.onboarding_step || 1),
            name: String(mergedOnboardingData.fullName || partner.name || '').trim() || partner.name,
            email: mergedOnboardingData.email !== undefined ? (mergedOnboardingData.email || null) : partner.email,
            photo_url: mergedOnboardingData.selfieUrl || partner.photo_url || null,
            years_experience: derivedYearsExperience,
            bio: mergedOnboardingData.bio !== undefined ? mergedOnboardingData.bio : partner.bio,
            skills: derivedSkills.length > 0 ? derivedSkills : partner.skills,
            specializations: derivedSpecializations.length > 0 ? derivedSpecializations : partner.specializations,
            weekly_off_day: mergedOnboardingData.weeklyOffDay || partner.weekly_off_day || 'Sunday',
            aadhaar_url: mergedOnboardingData.aadhaarFrontUrl || mergedOnboardingData.aadhaarUrl || partner.aadhaar_url || null,
            pan_url: mergedOnboardingData.panUrl || partner.pan_url || null,
            driving_licence_url: mergedOnboardingData.drivingLicenceUrl || partner.driving_licence_url || null,
            service_pincodes: includedPins,
            excluded_pincodes: excludedPins,
            base_latitude: mergedOnboardingData.baseLat ? Number(mergedOnboardingData.baseLat) : partner.base_latitude,
            base_longitude: mergedOnboardingData.baseLng ? Number(mergedOnboardingData.baseLng) : partner.base_longitude,
            coverage_radius_km: mergedOnboardingData.coverageRadiusKm ? Number(mergedOnboardingData.coverageRadiusKm) : (partner.coverage_radius_km || 6),
            emergency_opt_in: mergedOnboardingData.emergencyOptIn !== undefined ? Boolean(mergedOnboardingData.emergencyOptIn) : Boolean(partner.emergency_opt_in),
            bank_details: mergedOnboardingData.bankDetails || partner.bank_details || {},
            quiz_score: mergedOnboardingData.quizScore !== undefined && mergedOnboardingData.quizScore !== null
                ? Number(mergedOnboardingData.quizScore)
                : partner.quiz_score,
            updated_at: new Date().toISOString(),
        };

        if (action === 'submit') {
            const quizScore = Number(updatePayload.quiz_score ?? 0);
            const passThreshold = Number(settings.onboarding.minPassScorePercent ?? 60);
            const canAutoApprove = settings.onboarding.autoApproveL1 && quizScore >= passThreshold;

            updatePayload.onboarding_submitted_at = new Date().toISOString();
            updatePayload.onboarding_review_notes = null;

            if (canAutoApprove) {
                const startTier = partner.partner_tier || settings.onboarding.defaultStartingTier || 'freelance';
                const tierCfg = settings.tiers[startTier] || settings.tiers.freelance;
                const freeLeads = Number(tierCfg?.freeLeadsIncluded ?? 5);

                // Ensure ledger account exists
                let ledgerId = partner.ledger_id || null;
                if (!ledgerId) {
                    try {
                        const sku = await generateAccountSKU('technician', 'technicians');
                        const { data: acct } = await supabase
                            .from('accounts')
                            .insert({
                                name: updatePayload.name,
                                sku,
                                mobile: (partner.phone || '').replace(/\D/g, '').slice(-10),
                                type: 'technician',
                                under: 'current-liabilities',
                                opening_balance: 0,
                                balance_type: 'cr',
                                status: 'active',
                                created_at: new Date().toISOString(),
                            })
                            .select('id')
                            .single();
                        if (acct?.id) ledgerId = acct.id;
                    } catch (e) {
                        console.warn('[partner/onboarding] Auto-ledger creation skipped:', e.message);
                    }
                }

                updatePayload.onboarding_status = 'approved';
                updatePayload.onboarding_reviewed_at = new Date().toISOString();
                updatePayload.is_active = true;
                updatePayload.status = 'active';
                updatePayload.date_joined = partner.date_joined || new Date().toISOString().split('T')[0];
                updatePayload.free_leads_remaining = freeLeads;
                if (ledgerId) updatePayload.ledger_id = ledgerId;

                if (freeLeads > 0) {
                    await safeSupabaseCall(supabase.from('partner_wallet_transactions').insert({
                        technician_id: partner.id,
                        tx_type: 'free_lead_grant',
                        amount: freeLeads,
                        balance_after: Number(partner.wallet_balance || 0),
                        description: `Auto-approved L1 Freelancer welcome grant (${freeLeads} free leads)`,
                    }));
                }
            } else {
                updatePayload.onboarding_status = 'submitted';
                updatePayload.status = 'pending_approval';
            }

            // Notify Admin inside app_notifications
            await safeSupabaseCall(supabase.from('app_notifications').insert({
                recipient_type: 'admin',
                recipient_id: 'admin',
                title: canAutoApprove ? 'New Partner Auto-Activated (L1)' : 'New Partner Onboarding Submitted',
                message: `${updatePayload.name} submitted partner onboarding (${includedPins.length} pincodes, Quiz: ${updatePayload.quiz_score ?? 0}%).`,
                link: '/admin?tab=reports',
                is_read: false,
            }));

            logInteractionServer({
                type: 'partner-onboarding-submitted',
                category: 'account',
                performedByName: updatePayload.name,
                description: `Partner submitted self-onboarding (${includedPins.length} pincodes, quiz ${updatePayload.quiz_score ?? 0}%)`,
                metadata: { technician_id: partner.id, status: updatePayload.onboarding_status },
                source: 'Partner App',
            }).catch(() => {});
        }

        const { data: saved, error: saveErr } = await supabase
            .from('technicians')
            .update(updatePayload)
            .eq('id', partner.id)
            .select('*')
            .single();

        if (saveErr) throw saveErr;

        return NextResponse.json({
            success: true,
            partner: sanitizePartner(saved),
            autoApproved: updatePayload.onboarding_status === 'approved',
        });
    } catch (error) {
        console.error('[PUT /api/partner/onboarding]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
