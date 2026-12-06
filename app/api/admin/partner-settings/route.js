import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { PARTNER_SETTINGS_KEY, mergePartnerSettings } from '@/lib/partnerConfig';
import { sanitizePartner } from '@/lib/partnerAuth';
import { generateAccountSKU } from '@/lib/generateAccountSKU';
import { logInteractionServer } from '@/lib/log-interaction-server';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const supabase = createServerSupabase();
        if (!supabase) {
            return NextResponse.json({ success: false, error: 'DB unavailable' }, { status: 503 });
        }

        const [settingsRes, techRes, walletTxRes, jobsCountRes] = await Promise.all([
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

        const partners = (techRes.data || []).map(t => ({
            ...sanitizePartner(t),
            jobStats: jobStatsByTech[t.id] || { total: 0, closed: 0, repeats: 0 },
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
                    description: 'Partner App configuration, onboarding settings, and L1/L2/L3 tier rules',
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
            const targetTier = body.partner_tier || partner.partner_tier || 'freelance';
            const tierCfg = settings.tiers[targetTier] || settings.tiers.freelance;
            const freeLeads = Number(body.free_leads_remaining ?? tierCfg.freeLeadsIncluded ?? 5);

            let ledgerId = partner.ledger_id || null;
            if (!ledgerId) {
                try {
                    const sku = await generateAccountSKU('technician', 'technicians');
                    const { data: acct } = await supabase
                        .from('accounts')
                        .insert({
                            name: partner.name,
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
                    console.warn('[admin/partner-settings] Auto-ledger failed:', e.message);
                }
            }

            const { data: updated, error } = await supabase
                .from('technicians')
                .update({
                    onboarding_status: 'approved',
                    onboarding_reviewed_at: new Date().toISOString(),
                    onboarding_review_notes: body.notes || null,
                    partner_tier: targetTier,
                    is_active: true,
                    status: 'active',
                    date_joined: partner.date_joined || new Date().toISOString().split('T')[0],
                    free_leads_remaining: freeLeads,
                    ledger_id: ledgerId,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', technicianId)
                .select('*')
                .single();

            if (error) throw error;

            if (freeLeads > 0) {
                await supabase.from('partner_wallet_transactions').insert({
                    technician_id: technicianId,
                    tx_type: 'free_lead_grant',
                    amount: freeLeads,
                    balance_after: Number(updated.wallet_balance || 0),
                    description: `Partner activated at ${tierCfg.label} with ${freeLeads} free leads`,
                }).catch(() => {});
            }

            await supabase.from('app_notifications').insert({
                recipient_type: 'technician',
                recipient_id: String(technicianId),
                title: `Welcome! Approved as ${tierCfg.label}`,
                message: `Your Sorted Partner account is now live! ${freeLeads > 0 ? `You have ${freeLeads} free leads ready.` : ''}`,
                link: '/partner',
                is_read: false,
            }).catch(() => {});

            logInteractionServer({
                type: 'partner-approved',
                category: 'account',
                performedByName: 'Admin',
                description: `Approved partner ${partner.name} at tier ${targetTier} (${freeLeads} free leads)`,
                metadata: { technician_id: technicianId, partner_tier: targetTier },
                source: 'Admin',
            }).catch(() => {});

            return NextResponse.json({ success: true, partner: sanitizePartner(updated) });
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

            await supabase.from('app_notifications').insert({
                recipient_type: 'technician',
                recipient_id: String(technicianId),
                title: action === 'reject' ? 'Onboarding Application Declined' : 'Action Required on Your Onboarding',
                message: notes,
                link: '/partner',
                is_read: false,
            }).catch(() => {});

            return NextResponse.json({ success: true, partner: sanitizePartner(updated) });
        }

        // 4. Promote / Change Partner Tier
        if (action === 'update_tier') {
            const nextTier = body.partner_tier;
            if (!['freelance', 'hybrid', 'salaried'].includes(nextTier)) {
                return NextResponse.json({ success: false, error: 'Invalid partner_tier' }, { status: 400 });
            }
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
                await supabase.from('partner_wallet_transactions').insert({
                    technician_id: technicianId,
                    tx_type: deltaAmount > 0 ? 'credit_recharge' : 'adjustment',
                    amount: deltaAmount !== 0 ? deltaAmount : deltaFreeLeads,
                    balance_after: nextBalance,
                    description: deltaFreeLeads !== 0 && deltaAmount === 0
                        ? `${reason} (${deltaFreeLeads > 0 ? '+' : ''}${deltaFreeLeads} free leads)`
                        : reason,
                    reference_id: body.reference || null,
                }).catch(() => {});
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
            return NextResponse.json({ success: true, partner: sanitizePartner(updated) });
        }

        return NextResponse.json({ success: false, error: 'Unsupported action' }, { status: 400 });
    } catch (error) {
        console.error('[POST /api/admin/partner-settings]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
