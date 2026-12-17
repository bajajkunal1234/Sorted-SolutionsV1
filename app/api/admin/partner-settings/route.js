import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { PARTNER_SETTINGS_KEY, mergePartnerSettings, normalizeTierKey, resolveTierConfig } from '@/lib/partnerConfig';
import { sanitizePartner, safeSupabaseCall } from '@/lib/partnerAuth';
import { generateAccountSKU } from '@/lib/generateAccountSKU';
import { logInteractionServer } from '@/lib/log-interaction-server';
import { findServicePartnerGroupId } from '@/lib/accountRoleResolver';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const supabase = createServerSupabase();
        if (!supabase) {
            return NextResponse.json({ success: false, error: 'DB unavailable' }, { status: 503 });
        }

        const [settingsRes, techRes, walletTxRes, jobsCountRes, blockEventsRes] = await Promise.all([
            supabase
                .from('website_settings')
                .select('value, updated_at')
                .eq('key', PARTNER_SETTINGS_KEY)
                .maybeSingle(),
            supabase
                .from('technicians')
                .select('*')
                .order('created_at', { ascending: false }),
            supabase
                .from('partner_wallet_transactions')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(100),
            supabase
                .from('jobs')
                .select('technician_id, status, warranty, customer_rating')
                .not('technician_id', 'is', null),
            supabase
                .from('partner_block_events')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(200),
        ]);

        const settings = mergePartnerSettings(settingsRes.data?.value || {});

        const jobStatsByTech = {};
        (jobsCountRes.data || []).forEach(j => {
            const tid = j.technician_id;
            if (!tid) return;
            if (!jobStatsByTech[tid]) jobStatsByTech[tid] = { total: 0, closed: 0, repeats: 0 };
            jobStatsByTech[tid].total += 1;
            if (j.status === 'closed' || j.status === 'completed') {
                jobStatsByTech[tid].closed += 1;
                if (j.warranty) jobStatsByTech[tid].repeats += 1;
            }
        });

        const blockHistoryByTech = {};
        (blockEventsRes.data || []).forEach(ev => {
            if (!ev.technician_id) return;
            if (!blockHistoryByTech[ev.technician_id]) blockHistoryByTech[ev.technician_id] = [];
            blockHistoryByTech[ev.technician_id].push(ev);
        });

        const partners = (techRes.data || [])
            .filter(t => {
                if ('app_access' in t) {
                    return t.app_access === 'service_partner' || (t.onboarding_status && t.onboarding_status !== 'approved');
                }
                return true;
            })
            .map(t => ({
            ...sanitizePartner(t, { includeAdminFields: true }),
            jobStats: jobStatsByTech[t.id] || { total: 0, closed: 0, repeats: 0 },
            blockHistory: blockHistoryByTech[t.id] || [],
        }));

        return NextResponse.json({
            success: true,
            settings,
            partners,
            walletTransactions: walletTxRes.data || [],
            updatedAt: settingsRes.data?.updated_at || null,
        });
    } catch (error) {
        console.error('[GET /api/admin/partner-settings]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const supabase = createServerSupabase();
        const body = await request.json();
        const { action = 'save_settings' } = body;

        // 1. Save Partner App / Onboarding / Tiers settings
        if (action === 'save_settings') {
            const merged = mergePartnerSettings(body.settings || {});
            const { data, error } = await supabase
                .from('website_settings')
                .upsert({
                    key: PARTNER_SETTINGS_KEY,
                    value: merged,
                    description: 'Partner App configuration, onboarding settings, and Flex / Growth / Core tier rules',
                    updated_at: new Date().toISOString(),
                }, { onConflict: 'key' })
                .select()
                .single();

            if (error) throw error;
            return NextResponse.json({ success: true, settings: mergePartnerSettings(data?.value) });
        }

        const { technicianId } = body;
        if (!technicianId) {
            return NextResponse.json({ success: false, error: 'technicianId required' }, { status: 400 });
        }

        const { data: partner, error: fetchErr } = await supabase
            .from('technicians')
            .select('*')
            .eq('id', technicianId)
            .single();

        if (fetchErr || !partner) {
            return NextResponse.json({ success: false, error: 'Partner not found' }, { status: 404 });
        }

        const { data: settingsRow } = await supabase
            .from('website_settings')
            .select('value')
            .eq('key', PARTNER_SETTINGS_KEY)
            .maybeSingle();
        const settings = mergePartnerSettings(settingsRow?.value || {});

        // 2. Approve Partner Application (creates T### ledger if needed & credits free leads)
        if (action === 'approve') {
            if (partner.is_blocked) {
                return NextResponse.json({ success: false, error: 'Unblock partner ID before approving' }, { status: 400 });
            }
            const targetTier = normalizeTierKey(body.partner_tier || partner.partner_tier);
            const tierCfg = resolveTierConfig(settings, targetTier);
            const freeLeads = Number(body.free_leads_remaining ?? tierCfg.freeLeadsIncluded ?? 4);
            const activateNow = body.activate_immediately !== false;

            let ledgerId = partner.ledger_id || null;
            if (!ledgerId) {
                try {
                    const spGroup = await findServicePartnerGroupId(supabase);
                    const sku = await generateAccountSKU('service_partner', spGroup.id);
                    const { data: acct } = await supabase
                        .from('accounts')
                        .insert({
                            name: partner.name,
                            sku,
                            mobile: (partner.phone || '').replace(/\D/g, '').slice(-10),
                            type: 'service_partner',
                            under: spGroup.id,
                            opening_balance: 0,
                            balance_type: 'cr',
                            status: 'active',
                            created_at: new Date().toISOString(),
                        })
                        .select('id')
                        .single();
                    if (acct?.id) ledgerId = acct.id;
                } catch (e) {
                    console.warn('[admin/partner-settings] Auto-ledger failed:', e.message);
                }
            }

            const approveUpdate = {
                onboarding_status: 'approved',
                onboarding_reviewed_at: new Date().toISOString(),
                onboarding_review_notes: body.notes || null,
                partner_tier: targetTier,
                is_active: activateNow,
                status: activateNow ? 'active' : 'inactive',
                date_joined: partner.date_joined || new Date().toISOString().split('T')[0],
                free_leads_remaining: freeLeads,
                ledger_id: ledgerId,
                app_access: 'service_partner',
                updated_at: new Date().toISOString(),
            };
            let { data: updated, error } = await supabase
                .from('technicians')
                .update(approveUpdate)
                .eq('id', technicianId)
                .select('*')
                .single();

            if (error && String(error.message || '').includes('app_access')) {
                const { app_access: _omit, ...fallbackUpdate } = approveUpdate;
                ({ data: updated, error } = await supabase
                    .from('technicians')
                    .update(fallbackUpdate)
                    .eq('id', technicianId)
                    .select('*')
                    .single());
            }

            if (error) throw error;

            if (freeLeads > 0) {
                await safeSupabaseCall(supabase.from('partner_wallet_transactions').insert({
                    technician_id: technicianId,
                    tx_type: 'free_lead_grant',
                    amount: freeLeads,
                    balance_after: Number(updated.wallet_balance || 0),
                    description: `Partner approved at ${tierCfg.label} with ${freeLeads} free leads`,
                }));
            }

            await safeSupabaseCall(supabase.from('app_notifications').insert({
                recipient_type: 'technician',
                recipient_id: String(technicianId),
                title: activateNow ? `Welcome! Approved & Activated (${tierCfg.label})` : `Onboarding Approved (${tierCfg.label})`,
                message: activateNow
                    ? `Your Sorted Partner account is now live! ${freeLeads > 0 ? `You have ${freeLeads} free leads ready.` : ''}`
                    : 'Your onboarding is approved. Admin will mark your Partner ID Active when dispatch starts.',
                link: '/partner',
                is_read: false,
            }));

            logInteractionServer({
                type: 'partner-approved',
                category: 'account',
                performedByName: 'Admin',
                description: `Approved partner ${partner.name} at tier ${targetTier} (${freeLeads} free leads, active=${activateNow})`,
                metadata: { technician_id: technicianId, partner_tier: targetTier, is_active: activateNow },
                source: 'Admin',
            }).catch(() => {});

            return NextResponse.json({ success: true, partner: sanitizePartner(updated, { includeAdminFields: true }) });
        }

        // 3. Request Revision / Reject
        if (action === 'request_revision' || action === 'reject') {
            const nextStatus = action === 'reject' ? 'rejected' : 'revision_requested';
            const notes = String(body.notes || '').trim() || (action === 'reject' ? 'Application did not meet onboarding criteria.' : 'Please update your details and re-submit.');

            const { data: updated, error } = await supabase
                .from('technicians')
                .update({
                    onboarding_status: nextStatus,
                    onboarding_reviewed_at: new Date().toISOString(),
                    onboarding_review_notes: notes,
                    is_active: false,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', technicianId)
                .select('*')
                .single();

            if (error) throw error;

            await safeSupabaseCall(supabase.from('app_notifications').insert({
                recipient_type: 'technician',
                recipient_id: String(technicianId),
                title: action === 'reject' ? 'Onboarding Application Declined' : 'Action Required on Your Onboarding',
                message: notes,
                link: '/partner',
                is_read: false,
            }));

            return NextResponse.json({ success: true, partner: sanitizePartner(updated) });
        }

        // 4. Promote / Change Partner Tier
        if (action === 'update_tier') {
            const rawTier = String(body.partner_tier || '').trim().toLowerCase();
            if (!['freelance', 'hybrid', 'salaried', 'flex', 'growth', 'core'].includes(rawTier)) {
                return NextResponse.json({ success: false, error: 'Invalid partner_tier' }, { status: 400 });
            }
            const nextTier = normalizeTierKey(rawTier);
            const { data: updated, error } = await supabase
                .from('technicians')
                .update({ partner_tier: nextTier, updated_at: new Date().toISOString() })
                .eq('id', technicianId)
                .select('*')
                .single();
            if (error) throw error;
            return NextResponse.json({ success: true, partner: sanitizePartner(updated) });
        }

        // 5. Adjust Wallet / Free Leads
        if (action === 'adjust_wallet') {
            const deltaAmount = Number(body.amount || 0);
            const deltaFreeLeads = Number(body.free_leads_delta || 0);
            const reason = String(body.description || 'Admin wallet adjustment').trim();

            const nextBalance = Number(partner.wallet_balance || 0) + deltaAmount;
            const nextFreeLeads = Math.max(0, Number(partner.free_leads_remaining ?? 0) + deltaFreeLeads);

            const { data: updated, error } = await supabase
                .from('technicians')
                .update({
                    wallet_balance: nextBalance,
                    free_leads_remaining: nextFreeLeads,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', technicianId)
                .select('*')
                .single();
            if (error) throw error;

            if (deltaAmount !== 0 || deltaFreeLeads !== 0) {
                await safeSupabaseCall(supabase.from('partner_wallet_transactions').insert({
                    technician_id: technicianId,
                    tx_type: deltaAmount > 0 ? 'credit_recharge' : 'adjustment',
                    amount: deltaAmount !== 0 ? deltaAmount : deltaFreeLeads,
                    balance_after: nextBalance,
                    description: deltaFreeLeads !== 0 && deltaAmount === 0
                        ? `${reason} (${deltaFreeLeads > 0 ? '+' : ''}${deltaFreeLeads} free leads)`
                        : reason,
                    reference_id: body.reference || null,
                }));
            }

            return NextResponse.json({ success: true, partner: sanitizePartner(updated) });
        }

        // 6. Admin override of service pincodes
        if (action === 'update_coverage') {
            const included = Array.isArray(body.service_pincodes) ? body.service_pincodes : [];
            const excluded = Array.isArray(body.excluded_pincodes) ? body.excluded_pincodes : [];
            const { data: updated, error } = await supabase
                .from('technicians')
                .update({
                    service_pincodes: included,
                    excluded_pincodes: excluded,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', technicianId)
                .select('*')
                .single();
            if (error) throw error;
            return NextResponse.json({ success: true, partner: sanitizePartner(updated, { includeAdminFields: true }) });
        }

        // 7. Toggle Active / Inactive state
        if (action === 'set_active') {
            const nextActive = Boolean(body.is_active);
            if (nextActive) {
                if (partner.is_blocked) {
                    return NextResponse.json({ success: false, error: 'Cannot activate a blocked Partner ID. Unblock first.' }, { status: 400 });
                }
                if (partner.is_fired) {
                    return NextResponse.json({ success: false, error: 'Cannot activate a terminated technician.' }, { status: 400 });
                }
                if ((partner.onboarding_status || 'approved') !== 'approved') {
                    return NextResponse.json({ success: false, error: 'Partner must finish onboarding and be approved before marking Active.' }, { status: 400 });
                }
            }

            const { data: updated, error } = await supabase
                .from('technicians')
                .update({
                    is_active: nextActive,
                    status: nextActive ? 'active' : 'inactive',
                    updated_at: new Date().toISOString(),
                })
                .eq('id', technicianId)
                .select('*')
                .single();
            if (error) throw error;

            await safeSupabaseCall(supabase.from('app_notifications').insert({
                recipient_type: 'technician',
                recipient_id: String(technicianId),
                title: nextActive ? 'Partner ID Marked Active' : 'Partner ID Marked Inactive',
                message: nextActive
                    ? 'Your Partner ID is now active! Open the Partner app to view jobs and availability.'
                    : 'Admin marked your Partner ID inactive. Jobs and offers are temporarily paused.',
                link: '/partner',
                is_read: false,
            }));

            logInteractionServer({
                type: nextActive ? 'partner-activated' : 'partner-deactivated',
                category: 'account',
                performedByName: 'Admin',
                description: `Admin marked partner ${partner.name} ${nextActive ? 'Active' : 'Inactive'}`,
                metadata: { technician_id: technicianId, is_active: nextActive },
                source: 'Admin',
            }).catch(() => {});

            return NextResponse.json({ success: true, partner: sanitizePartner(updated, { includeAdminFields: true }) });
        }

        // 8. Block Partner ID with structured reason & audit history
        if (action === 'block_partner') {
            const reasonCode = String(body.reason_code || '').trim();
            const matchedReason = (settings.blockReasons || []).find(r => r.id === reasonCode);
            const reasonLabel = String(body.reason_label || matchedReason?.label || '').trim();
            const notes = String(body.notes || '').trim();
            const showToPartner = body.show_to_partner !== undefined
                ? Boolean(body.show_to_partner)
                : (matchedReason ? matchedReason.showToPartner !== false : true);
            const actor = String(body.actor || 'Admin').trim() || 'Admin';

            if (!reasonCode && !reasonLabel) {
                return NextResponse.json({ success: false, error: 'Please select a block reason before blocking this Partner ID.' }, { status: 400 });
            }

            const blockedAt = new Date().toISOString();
            const { data: updated, error } = await supabase
                .from('technicians')
                .update({
                    is_blocked: true,
                    is_active: false,
                    status: 'blocked',
                    blocked_reason_code: reasonCode || 'custom',
                    blocked_reason_label: reasonLabel || reasonCode,
                    blocked_notes: notes || null,
                    blocked_at: blockedAt,
                    blocked_by: actor,
                    show_block_reason_to_partner: showToPartner,
                    updated_at: blockedAt,
                })
                .eq('id', technicianId)
                .select('*')
                .single();
            if (error) throw error;

            await safeSupabaseCall(supabase.from('partner_block_events').insert({
                technician_id: technicianId,
                action: 'block',
                reason_code: reasonCode || 'custom',
                reason_label: reasonLabel || reasonCode,
                notes: notes || null,
                actor,
                trigger_source: body.trigger_source === 'auto_rule' ? 'auto_rule' : 'manual',
            }));

            await safeSupabaseCall(supabase.from('app_notifications').insert({
                recipient_type: 'technician',
                recipient_id: String(technicianId),
                title: 'Partner ID Blocked',
                message: showToPartner
                    ? `Reason: ${reasonLabel || reasonCode}${notes ? ` — ${notes}` : ''}`
                    : 'Your Partner ID has been blocked by Operations. Please contact Sorted Support.',
                link: '/partner',
                is_read: false,
            }));

            logInteractionServer({
                type: 'partner-blocked',
                category: 'account',
                performedByName: actor,
                description: `Blocked partner ${partner.name}: ${reasonLabel || reasonCode}${notes ? ` (${notes})` : ''}`,
                metadata: { technician_id: technicianId, reason_code: reasonCode, reason_label: reasonLabel },
                source: 'Admin',
            }).catch(() => {});

            return NextResponse.json({ success: true, partner: sanitizePartner(updated, { includeAdminFields: true }) });
        }

        // 9. Unblock Partner ID (with optional reactivation if approved)
        if (action === 'unblock_partner') {
            const notes = String(body.notes || '').trim();
            const actor = String(body.actor || 'Admin').trim() || 'Admin';
            const canReactivate = Boolean(body.reactivate) && (partner.onboarding_status || 'approved') === 'approved' && !partner.is_fired;

            const { data: updated, error } = await supabase
                .from('technicians')
                .update({
                    is_blocked: false,
                    is_active: canReactivate,
                    status: (partner.onboarding_status || 'approved') === 'approved'
                        ? (canReactivate ? 'active' : 'inactive')
                        : partner.onboarding_status,
                    blocked_reason_code: null,
                    blocked_reason_label: null,
                    blocked_notes: null,
                    blocked_at: null,
                    blocked_by: null,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', technicianId)
                .select('*')
                .single();
            if (error) throw error;

            await safeSupabaseCall(supabase.from('partner_block_events').insert({
                technician_id: technicianId,
                action: 'unblock',
                reason_code: partner.blocked_reason_code || null,
                reason_label: partner.blocked_reason_label || null,
                notes: notes || 'Partner ID unblocked by Admin',
                actor,
                trigger_source: 'manual',
            }));

            await safeSupabaseCall(supabase.from('app_notifications').insert({
                recipient_type: 'technician',
                recipient_id: String(technicianId),
                title: canReactivate ? 'Partner ID Unblocked & Activated' : 'Partner ID Unblocked',
                message: canReactivate
                    ? 'Your Sorted Partner ID block has been lifted and your account is active again.'
                    : 'Your Partner ID block has been lifted. Wait for Admin activation if not yet active.',
                link: '/partner',
                is_read: false,
            }));

            logInteractionServer({
                type: 'partner-unblocked',
                category: 'account',
                performedByName: actor,
                description: `Unblocked partner ${partner.name}${notes ? ` (${notes})` : ''}`,
                metadata: { technician_id: technicianId, reactivated: canReactivate },
                source: 'Admin',
            }).catch(() => {});

            return NextResponse.json({ success: true, partner: sanitizePartner(updated, { includeAdminFields: true }) });
        }

        return NextResponse.json({ success: false, error: 'Unsupported action' }, { status: 400 });
    } catch (error) {
        console.error('[POST /api/admin/partner-settings]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
