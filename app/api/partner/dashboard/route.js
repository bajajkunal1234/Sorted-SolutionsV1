import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { authenticatePartnerRequest, sanitizePartner, safeSupabaseCall } from '@/lib/partnerAuth';
import {
    PARTNER_SETTINGS_KEY,
    mergePartnerSettings,
    getPartnerAccessState,
    getISTDateYMD,
    normalizeTierKey,
    resolveTierConfig,
} from '@/lib/partnerConfig';
import { normaliseStatus } from '@/lib/jobStatuses';
import { getPincodeForLocality } from '@/lib/data/mumbaiLocalities';
import { logInteractionServer } from '@/lib/log-interaction-server';
import { advanceCascadeForJob } from '@/lib/dispatchEngine';

export const dynamic = 'force-dynamic';

function extractJobPincode(job) {
    if (job?.property?.pincode) return String(job.property.pincode).trim();
    if (job?.property?.locality) {
        const pin = getPincodeForLocality(job.property.locality);
        if (pin) return pin;
    }
    if (typeof job?.notes === 'string') {
        try {
            const parsed = JSON.parse(job.notes);
            const pin = parsed?.customer?.address?.pincode || parsed?.pincode;
            if (pin) return String(pin).trim();
        } catch {}
    }
    return '';
}

export async function GET(request) {
    try {
        const supabase = createServerSupabase();
        const authResult = await authenticatePartnerRequest(supabase, request);
        if (authResult.error) {
            return NextResponse.json({ success: false, error: authResult.error }, { status: authResult.status });
        }

        const { partner } = authResult;
        const access = getPartnerAccessState(partner);
        const isEligibleForJobs = access.eligibleForJobs;
        const todayYMD = getISTDateYMD(0);
        const tomorrowYMD = getISTDateYMD(1);
        const nextWeekYMD = getISTDateYMD(13);

        const [
            settingsRes,
            jobsRes,
            closedJobsRes,
            availRes,
            walletTxRes,
            notifRes,
            invoicesRes,
            handoversRes,
            expensesRes,
            settlementBatchesRes,
        ] = await Promise.all([
            supabase.from('website_settings').select('value').eq('key', PARTNER_SETTINGS_KEY).maybeSingle(),
            isEligibleForJobs
                ? supabase
                    .from('jobs')
                    .select(`
                        *,
                        customer:accounts(id, name, mobile, phone),
                        quotations(id, quote_number, total_amount, status),
                        sales_invoices(id, invoice_number, total_amount, paid_amount, status)
                    `)
                    .eq('technician_id', partner.id)
                    .not('status', 'in', '("closed","completed","cancelled","new_job_request","booking_request","enquiry")')
                    .order('scheduled_date', { ascending: true })
                    .order('created_at', { ascending: false })
                    .limit(500)
                : Promise.resolve({ data: [] }),
            isEligibleForJobs
                ? supabase
                    .from('jobs')
                    .select('id, job_number, customer_name, category, appliance, issue, status, priority, scheduled_date, scheduled_time, property, description, created_at, completed_at, warranty, customer_rating, amount, settlement_status', { count: 'exact' })
                    .eq('technician_id', partner.id)
                    .in('status', ['closed', 'completed'])
                    .order('completed_at', { ascending: false, nullsFirst: false })
                    .order('scheduled_date', { ascending: false })
                    .limit(500)
                : Promise.resolve({ data: [], count: 0 }),
            isEligibleForJobs
                ? supabase
                    .from('partner_availability')
                    .select('*')
                    .eq('technician_id', partner.id)
                    .gte('date', todayYMD)
                    .lte('date', nextWeekYMD)
                : Promise.resolve({ data: [] }),
            supabase
                .from('partner_wallet_transactions')
                .select('*')
                .eq('technician_id', partner.id)
                .order('created_at', { ascending: false })
                .limit(50),
            supabase
                .from('app_notifications')
                .select('id, title, message, link, is_read, created_at')
                .eq('recipient_type', 'technician')
                .eq('recipient_id', String(partner.id))
                .order('created_at', { ascending: false })
                .limit(25),
            isEligibleForJobs
                ? supabase
                    .from('sales_invoices')
                    .select('id, invoice_number, date, total_amount, paid_amount, status, job_id')
                    .eq('technician_id', partner.id)
                    .neq('status', 'cancelled')
                    .order('date', { ascending: false })
                    .limit(50)
                : Promise.resolve({ data: [] }),
            isEligibleForJobs
                ? supabase
                    .from('technician_cash_handovers')
                    .select('*')
                    .eq('technician_id', partner.id)
                    .order('created_at', { ascending: false })
                    .limit(30)
                : Promise.resolve({ data: [] }),
            isEligibleForJobs
                ? supabase
                    .from('expenses')
                    .select('*')
                    .eq('technician_id', partner.id)
                    .order('created_at', { ascending: false })
                    .limit(30)
                : Promise.resolve({ data: [] }),
            supabase
                .from('partner_settlement_batches')
                .select('*')
                .eq('technician_id', partner.id)
                .order('created_at', { ascending: false })
                .limit(12),
        ]);

        const settings = mergePartnerSettings(settingsRes.data?.value || {});
        const tierKey = normalizeTierKey(partner.partner_tier);
        const tierPolicy = resolveTierConfig(settings, tierKey);

        // Open/New job offers pool (ONLY shown to completely onboarded, approved & active partners)
        let newOffers = [];
        if (isEligibleForJobs) {
            const nowIso = new Date().toISOString();
            const { data: openPool } = await supabase
                .from('jobs')
                .select('id, job_number, category, subcategory, appliance, brand, issue, status, priority, scheduled_date, scheduled_time, property, property_id, locality, notes, description, amount, created_at, dispatch_mode, offered_to_technician_id, offer_expires_at, dispatch_candidates')
                .is('technician_id', null)
                .in('status', ['new_job_request', 'booking_request'])
                .order('created_at', { ascending: false })
                .limit(30);

            // Auto-advance any timed cascade offers that have already expired
            const activePool = [];
            for (const j of openPool || []) {
                if (
                    j.dispatch_mode === 'timed_cascade' &&
                    j.offered_to_technician_id &&
                    j.offer_expires_at &&
                    new Date(j.offer_expires_at).getTime() <= Date.now()
                ) {
                    await advanceCascadeForJob(supabase, j.id, 'expired').catch(() => {});
                    const { data: refreshed } = await supabase
                        .from('jobs')
                        .select('id, job_number, category, subcategory, appliance, brand, issue, status, priority, scheduled_date, scheduled_time, property, property_id, locality, notes, description, amount, created_at, dispatch_mode, offered_to_technician_id, offer_expires_at, dispatch_candidates')
                        .eq('id', j.id)
                        .maybeSingle();
                    if (refreshed && !refreshed.technician_id) activePool.push(refreshed);
                } else {
                    activePool.push(j);
                }
            }

            const includedPins = new Set((partner.service_pincodes || []).map(String));
            const excludedPins = new Set((partner.excluded_pincodes || []).map(String));

            newOffers = activePool
                .filter(j => {
                    // Hide jobs currently exclusively offered to a different partner before expiry
                    if (
                        j.dispatch_mode === 'timed_cascade' &&
                        j.offered_to_technician_id &&
                        String(j.offered_to_technician_id) !== String(partner.id) &&
                        j.offer_expires_at &&
                        new Date(j.offer_expires_at).getTime() > Date.now()
                    ) {
                        return false;
                    }
                    return true;
                })
                .map(j => {
                    const pin = extractJobPincode(j);
                    const matchesZone = includedPins.size === 0 ? true : (pin ? includedPins.has(pin) : false);
                    const isExcluded = pin ? excludedPins.has(pin) : false;
                    const exclusiveOffer = String(j.offered_to_technician_id || '') === String(partner.id);
                    const myRank = Array.isArray(j.dispatch_candidates)
                        ? j.dispatch_candidates.find(c => String(c.technician_id) === String(partner.id))?.rank || 1
                        : null;
                    return {
                        ...j,
                        pincode: pin,
                        matchesZone,
                        isExcluded,
                        exclusiveOffer,
                        rankOrder: exclusiveOffer ? myRank || 1 : null,
                        offer_expires_at: exclusiveOffer ? j.offer_expires_at : null,
                        leadFee: partner.free_leads_remaining > 0 ? 0 : Number(tierPolicy.leadFee || 0),
                        usesFreeLead: partner.free_leads_remaining > 0 && Number(tierPolicy.leadFee || 0) > 0,
                        nowIso,
                    };
                })
                .filter(j => !j.isExcluded)
                .sort((a, b) => Number(Boolean(b.exclusiveOffer)) - Number(Boolean(a.exclusiveOffer)));
        }

        const allAssignedJobs = isEligibleForJobs
            ? (jobsRes.data || []).map(j => ({
                ...j,
                canonical_status: normaliseStatus(j.status),
            }))
            : [];

        // Enrich assigned jobs & open offers with saved properties table coordinates when job.property lacks lat/lng
        if (isEligibleForJobs) {
            const combined = [...allAssignedJobs, ...newOffers];
            const missingPropIds = Array.from(new Set(
                combined
                    .filter(j => {
                        const hasCoords = Boolean(
                            j?.property?.latitude || j?.property?.lat || j?.latitude || j?.lat
                        );
                        return !hasCoords && j?.property_id && !String(j.property_id).startsWith('inline');
                    })
                    .map(j => j.property_id)
            ));
            if (missingPropIds.length > 0) {
                const { data: propsRows } = await supabase
                    .from('properties')
                    .select('id, latitude, longitude, pincode, locality, address')
                    .in('id', missingPropIds);
                const propById = Object.fromEntries((propsRows || []).map(p => [String(p.id), p]));
                combined.forEach(j => {
                    const p = j?.property_id ? propById[String(j.property_id)] : null;
                    if (!p) return;
                    if (p.latitude && p.longitude) {
                        j.property = {
                            ...(j.property || {}),
                            latitude: p.latitude,
                            longitude: p.longitude,
                            pincode: j.property?.pincode || p.pincode || null,
                            locality: j.property?.locality || p.locality || null,
                            address: j.property?.address || p.address || null,
                        };
                    }
                    if (!j.pincode && p.pincode) j.pincode = String(p.pincode);
                    if (!j.locality && p.locality) j.locality = p.locality;
                });
            }
        }

        const newScheduledJobs = isEligibleForJobs
            ? allAssignedJobs.filter(j => j.canonical_status === 'scheduled')
            : [];

        const ongoingJobs = isEligibleForJobs
            ? allAssignedJobs.filter(j => !['closed', 'cancelled', 'new_job_request', 'scheduled'].includes(j.canonical_status))
            : [];

        const todayClosedJobs = isEligibleForJobs
            ? (closedJobsRes.data || [])
                .filter(j => String(j.completed_at || '').slice(0, 10) === todayYMD)
                .map(j => ({ ...j, canonical_status: 'closed' }))
            : [];

        const todayJobs = isEligibleForJobs
            ? [
                ...allAssignedJobs.filter(j => {
                    const sched = j.scheduled_date ? String(j.scheduled_date).slice(0, 10) : '';
                    return sched === todayYMD || (!['closed', 'cancelled'].includes(j.canonical_status) && (!sched || sched <= todayYMD));
                }),
                ...todayClosedJobs,
            ]
            : [];

        // Build 2-day + 14-day availability map (only for eligible partners)
        const availMap = {};
        if (isEligibleForJobs) {
            (availRes.data || []).forEach(row => {
                availMap[row.date] = row.status;
            });
        }
        const weeklyOff = String(partner.weekly_off_day || 'Sunday').toLowerCase();
        const getDefaultDayStatus = (ymd) => {
            if (availMap[ymd]) return availMap[ymd];
            const d = new Date(`${ymd}T00:00:00`);
            const weekday = d.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
            return weekday === weeklyOff ? 'unavailable' : 'available';
        };

        const quickAvailability = isEligibleForJobs
            ? [
                { date: todayYMD, status: getDefaultDayStatus(todayYMD) },
                { date: tomorrowYMD, status: getDefaultDayStatus(tomorrowYMD) },
            ]
            : [];

        // Compute Target KPIs
        const closedJobs = isEligibleForJobs ? (closedJobsRes.data || []) : [];
        const closedJobsTotalCount = Number(closedJobsRes?.count ?? closedJobs.length);
        const repeatClosed = closedJobs.filter(j => Boolean(j.warranty)).length;
        const ftfrPercent = closedJobs.length > 0
            ? Math.round(((closedJobs.length - repeatClosed) / closedJobs.length) * 100)
            : 100;

        const ratedJobs = closedJobs.filter(j => Number(j.customer_rating) > 0);
        const avgRating = ratedJobs.length > 0
            ? Number((ratedJobs.reduce((s, j) => s + Number(j.customer_rating), 0) / ratedJobs.length).toFixed(1))
            : Number(partner.rating || 5.0);

        const monthPrefix = todayYMD.slice(0, 7);
        const monthInvoices = (invoicesRes.data || []).filter(inv => String(inv.date || '').startsWith(monthPrefix));
        const monthRevenue = monthInvoices.reduce((s, inv) => s + (Number(inv.total_amount) || 0), 0);
        const jobSharePercent = Number(tierPolicy.jobSharePercent ?? 70);
        const basicSalary = Number(tierPolicy.basicSalary || 0);
        const totalEarningsEstimate = basicSalary + Math.round(monthRevenue * (jobSharePercent / 100));

        // Enrich closedJobs with invoiced amount & partner share (derived from ledger txs or share %)
        const invoiceByJobId = new Map();
        (invoicesRes.data || []).forEach(inv => {
            if (inv?.job_id && !invoiceByJobId.has(String(inv.job_id))) {
                invoiceByJobId.set(String(inv.job_id), inv);
            }
        });
        const shareTxByJobId = new Map();
        (walletTxRes.data || []).forEach(tx => {
            if (tx?.job_id && ['partner_share_credit', 'inspection_payout'].includes(tx.tx_type)) {
                shareTxByJobId.set(String(tx.job_id), Number(tx.amount || 0));
            }
        });
        const enrichedClosedJobs = closedJobs.map(j => {
            const inv = invoiceByJobId.get(String(j.id));
            const billedAmt = Number(j.amount || inv?.total_amount || 0);
            const shareAmt = shareTxByJobId.has(String(j.id))
                ? shareTxByJobId.get(String(j.id))
                : Math.round(((billedAmt * jobSharePercent) / 100) * 100) / 100;
            return {
                ...j,
                amount: billedAmt,
                partner_share_amount: shareAmt,
            };
        });

        const unreadNotifications = (notifRes.data || []).filter(n => !n.is_read).length;

        // Build recent collected payments across all partner jobs (ongoing & closed) so Money tab shows Cash Wallet Impact / Online Settlement details
        const partnerJobMap = new Map();
        [...allAssignedJobs, ...closedJobs].forEach(j => {
            if (j?.id) partnerJobMap.set(String(j.id), j);
        });
        const partnerJobIds = Array.from(partnerJobMap.keys()).slice(0, 200);
        let collectedPayments = [];
        const inspectionSortedCut = Number(settings.finance?.inspectionFeeSortedPercent ?? 0);

        if (isEligibleForJobs && partnerJobIds.length > 0) {
            const [{ data: receiptsData }, { data: paymentInteractions }] = await Promise.all([
                supabase
                    .from('receipt_vouchers')
                    .select('id, receipt_number, date, account_name, amount, payment_mode, reference_number, narration, status, job_id, created_at')
                    .in('job_id', partnerJobIds)
                    .order('created_at', { ascending: false })
                    .limit(50),
                supabase
                    .from('job_interactions')
                    .select('id, job_id, message, metadata, created_at')
                    .in('job_id', partnerJobIds)
                    .eq('type', 'payment-received')
                    .order('created_at', { ascending: false })
                    .limit(60),
            ]);

            const walletTxs = walletTxRes.data || [];
            collectedPayments = (receiptsData || []).map(r => {
                const j = partnerJobMap.get(String(r.job_id));
                const ix = (paymentInteractions || []).find(i =>
                    String(i.metadata?.receipt_id || '') === String(r.id) ||
                    String(i.metadata?.receipt_number || '') === String(r.receipt_number) ||
                    (String(i.job_id) === String(r.job_id) && Math.abs(Number(i.metadata?.amount || 0) - Number(r.amount || 0)) < 0.01)
                );
                const mode = r.payment_mode || (ix?.metadata?.is_partner_cash ? 'Cash' : 'Online');
                const isCash = String(mode).toLowerCase() === 'cash';
                const amt = Number(r.amount || 0);
                const amountLabel = ix?.metadata?.amount_label || 'payment';
                const isInspection = amountLabel === 'inspection';
                const sharePct = isInspection
                    ? Math.max(0, 100 - inspectionSortedCut)
                    : jobSharePercent;
                const estShare = Math.round(((amt * sharePct) / 100) * 100) / 100;
                const cashDebitTx = isCash
                    ? walletTxs.find(tx =>
                        tx.tx_type === 'cash_collection_debit' &&
                        (String(tx.reference_id || '') === String(r.receipt_number) || String(tx.job_id || '') === String(r.job_id))
                    ) || null
                    : null;
                const shareCreditTx = walletTxs.find(tx =>
                    ['partner_share_credit', 'inspection_payout'].includes(tx.tx_type) &&
                    String(tx.job_id || '') === String(r.job_id)
                ) || null;

                return {
                    id: r.id,
                    receipt_number: r.receipt_number,
                    job_id: r.job_id,
                    job_number: j?.job_number || r.reference_number || '',
                    customer_name: j?.customer_name || r.account_name || 'Customer',
                    job_status: j?.canonical_status || j?.status || '',
                    settlement_status: j?.settlement_status || 'pending',
                    amount: amt,
                    payment_mode: mode,
                    is_cash: isCash,
                    amount_label: amountLabel,
                    is_inspection_only: isInspection,
                    share_percent: sharePct,
                    estimated_partner_share: estShare,
                    status: r.status || 'pending_verification',
                    narration: r.narration || '',
                    attachments: Array.isArray(ix?.metadata?.attachments) ? ix.metadata.attachments : [],
                    wallet_debit_tx: cashDebitTx,
                    wallet_share_tx: shareCreditTx,
                    date: r.date,
                    created_at: r.created_at || r.date,
                };
            });
        }

        return NextResponse.json({
            success: true,
            todayYMD,
            partner: sanitizePartner(partner),
            access,
            tierPolicy,
            settings,
            quickAvailability,
            availabilityOverrides: availMap,
            todayJobs,
            newScheduledJobs,
            newOffers,
            ongoingJobs,
            notifications: notifRes.data || [],
            unreadNotifications,
            targetStats: {
                jobsCompletedTotal: closedJobsTotalCount,
                jobsCompletedMonth: closedJobs.filter(j => String(j.completed_at || j.scheduled_date || '').startsWith(monthPrefix)).length,
                hybridGoalJobs: Number(settings.tiers.hybrid?.salaryEligibilityJobs || 50),
                ftfrPercent,
                avgRating,
                ratedCount: ratedJobs.length,
                monthRevenue,
                totalEarningsEstimate,
                basicSalary,
                jobSharePercent,
                onboardingFee: Number(tierPolicy.onboardingFee || 0),
                incentiveCap: Number(tierPolicy.incentiveCap || 0),
                commissionCapPercent: Number(tierPolicy.commissionCapPercent || 0),
            },
            moneySummary: {
                walletBalance: Number(partner.wallet_balance || 0),
                freeLeadsRemaining: Number(partner.free_leads_remaining ?? 0),
                minWalletRequired: Number(tierPolicy.minWalletBalance || 0),
                maxNegativeWalletBalance: Number(settings.finance?.maxNegativeWalletBalance ?? -1000),
                belowNegativeLimit: Number(partner.wallet_balance || 0) < Number(settings.finance?.maxNegativeWalletBalance ?? -1000),
                weeklySettlementDay: settings.finance?.weeklySettlementDay || 'tuesday',
                leadFee: Number(tierPolicy.leadFee || 0),
                basicSalary,
                jobSharePercent,
                onboardingFee: Number(tierPolicy.onboardingFee || 0),
                commissionCapPercent: Number(tierPolicy.commissionCapPercent || 0),
                transactions: walletTxRes.data || [],
                collectedPayments,
                inspectionFeeSortedPercent: inspectionSortedCut,
                recentInvoices: invoicesRes.data || [],
                recentJobsBreakdown: enrichedClosedJobs.slice(0, 12),
                settlementBatches: settlementBatchesRes?.data || [],
                handovers: handoversRes.data || [],
                expenses: expensesRes.data || [],
            },
        });
    } catch (error) {
        console.error('[GET /api/partner/dashboard]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const supabase = createServerSupabase();
        const body = await request.json();
        const authResult = await authenticatePartnerRequest(supabase, request, body.technicianId);
        if (authResult.error) {
            return NextResponse.json({ success: false, error: authResult.error }, { status: authResult.status });
        }

        const { partner } = authResult;
        const { action } = body;
        const access = getPartnerAccessState(partner);

        // Blocked or terminated partners can only mark notifications read
        if ((partner.is_blocked || partner.is_fired) && action !== 'mark_notifications_read') {
            return NextResponse.json({ success: false, error: access.subtitle || access.title }, { status: 403 });
        }

        // Work/job/availability actions require complete onboarding + approval + marked active
        const workActions = ['toggle_availability', 'toggle_emergency_optin', 'accept_offer', 'reject_offer', 'trigger_emergency'];
        if (workActions.includes(action) && !access.eligibleForJobs) {
            return NextResponse.json({ success: false, error: access.title || 'Account not approved & active yet' }, { status: 403 });
        }

        // 1. Toggle daily availability
        if (action === 'toggle_availability') {
            const { date, status } = body;
            if (!date || !['available', 'unavailable', 'emergency_only'].includes(status)) {
                return NextResponse.json({ success: false, error: 'Valid date and availability status required' }, { status: 400 });
            }

            const { data, error } = await supabase
                .from('partner_availability')
                .upsert({
                    technician_id: partner.id,
                    date,
                    status,
                    updated_at: new Date().toISOString(),
                }, { onConflict: 'technician_id,date' })
                .select()
                .single();

            if (error) throw error;
            return NextResponse.json({ success: true, availability: data });
        }

        // 2. Toggle emergency opt-in
        if (action === 'toggle_emergency_optin') {
            const nextVal = Boolean(body.emergency_opt_in);
            await supabase
                .from('technicians')
                .update({ emergency_opt_in: nextVal, updated_at: new Date().toISOString() })
                .eq('id', partner.id);
            return NextResponse.json({ success: true, emergency_opt_in: nextVal });
        }

        // 3. Update Pincode Coverage Map
        if (action === 'update_coverage') {
            const includedPins = Array.isArray(body.service_pincodes)
                ? [...new Set(body.service_pincodes.map(p => String(p).trim()).filter(Boolean))]
                : [];
            const excludedPins = Array.isArray(body.excluded_pincodes)
                ? [...new Set(body.excluded_pincodes.map(p => String(p).trim()).filter(Boolean))]
                : [];

            const nextOnboardingData = {
                ...(partner.onboarding_data || {}),
                included_pincodes: includedPins,
                excluded_pincodes: excludedPins,
                baseLat: body.base_latitude ?? partner.base_latitude,
                baseLng: body.base_longitude ?? partner.base_longitude,
                coverageRadiusKm: body.coverage_radius_km ?? partner.coverage_radius_km,
            };

            const { data: updated, error } = await supabase
                .from('technicians')
                .update({
                    service_pincodes: includedPins,
                    excluded_pincodes: excludedPins,
                    base_latitude: body.base_latitude ?? partner.base_latitude,
                    base_longitude: body.base_longitude ?? partner.base_longitude,
                    coverage_radius_km: body.coverage_radius_km ?? partner.coverage_radius_km,
                    onboarding_data: nextOnboardingData,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', partner.id)
                .select('*')
                .single();

            if (error) throw error;
            return NextResponse.json({ success: true, partner: sanitizePartner(updated) });
        }

        // 4. Accept Offered Job (deducts free lead or wallet lead fee according to tier)
        if (action === 'accept_offer') {
            if (!access.eligibleForJobs) {
                return NextResponse.json({ success: false, error: access.title || 'Complete onboarding approval and activation before accepting jobs' }, { status: 403 });
            }

            const { jobId } = body;
            if (!jobId) {
                return NextResponse.json({ success: false, error: 'jobId required' }, { status: 400 });
            }

            const { data: settingsRow } = await supabase.from('website_settings').select('value').eq('key', PARTNER_SETTINGS_KEY).maybeSingle();
            const settings = mergePartnerSettings(settingsRow?.value || {});
            const tierCfg = resolveTierConfig(settings, partner.partner_tier);
            const leadFee = Number(tierCfg.leadFee || 0);
            const minWallet = Number(tierCfg.minWalletBalance || 0);
            const maxNegative = Number(settings.finance?.maxNegativeWalletBalance ?? -1000);

            let newFreeLeads = Number(partner.free_leads_remaining ?? 0);
            let newWallet = Number(partner.wallet_balance || 0);
            let txType = null;
            let txAmount = 0;

            if (newWallet < maxNegative) {
                return NextResponse.json({
                    success: false,
                    insufficientWallet: true,
                    error: `Wallet balance ₹${newWallet} is below the negative exposure limit (₹${maxNegative}). Recharge or settle to accept jobs.`,
                }, { status: 402 });
            }

            if (leadFee > 0) {
                if (newFreeLeads > 0) {
                    newFreeLeads -= 1;
                    txType = 'free_lead_grant';
                    txAmount = 0;
                } else {
                    if (newWallet < minWallet || newWallet < leadFee) {
                        return NextResponse.json({
                            success: false,
                            insufficientWallet: true,
                            error: `Minimum wallet balance ₹${Math.max(minWallet, leadFee)} required to claim leads.`,
                        }, { status: 402 });
                    }
                    newWallet -= leadFee;
                    txType = 'lead_fee_debit';
                    txAmount = -leadFee;
                }
            }

            // Atomically assign job if still unclaimed
            const { data: claimedJob, error: claimErr } = await supabase
                .from('jobs')
                .update({
                    technician_id: partner.id,
                    technician_name: partner.name,
                    status: 'scheduled',
                    is_partner_job: true,
                    offered_to_technician_id: null,
                    offer_expires_at: null,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', jobId)
                .is('technician_id', null)
                .select('*')
                .maybeSingle();

            if (claimErr) throw claimErr;
            if (!claimedJob) {
                return NextResponse.json({ success: false, error: 'This job was already claimed by another partner' }, { status: 409 });
            }

            await safeSupabaseCall(
                supabase
                    .from('job_dispatch_offers')
                    .update({ offer_status: 'accepted', responded_at: new Date().toISOString() })
                    .eq('job_id', claimedJob.id)
                    .eq('technician_id', partner.id)
                    .eq('offer_status', 'offered')
            );

            await supabase
                .from('technicians')
                .update({
                    free_leads_remaining: newFreeLeads,
                    wallet_balance: newWallet,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', partner.id);

            if (txType) {
                await safeSupabaseCall(supabase.from('partner_wallet_transactions').insert({
                    technician_id: partner.id,
                    tx_type: txType,
                    amount: txAmount,
                    balance_after: newWallet,
                    job_id: claimedJob.id,
                    description: txType === 'free_lead_grant'
                        ? `Free lead #${claimedJob.job_number} claimed (${newFreeLeads} free leads remaining)`
                        : `Lead fee debited for job #${claimedJob.job_number}`,
                }));
            }

            await safeSupabaseCall(supabase.from('job_interactions').insert({
                job_id: claimedJob.id,
                type: 'technician-assigned',
                message: `Accepted by partner ${partner.name} (${tierCfg.label})`,
                user_name: partner.name,
            }));

            return NextResponse.json({
                success: true,
                job: claimedJob,
                free_leads_remaining: newFreeLeads,
                wallet_balance: newWallet,
            });
        }

        // 5. Reject Offered Job (clean metric logging + cascade immediately to next rank if exclusive timed offer)
        if (action === 'reject_offer') {
            const { jobId, reason } = body;
            await logInteractionServer({
                type: 'partner-offer-rejected',
                category: 'job',
                jobId: jobId || null,
                performedByName: partner.name,
                description: `Partner declined job offer${reason ? `: ${reason}` : ''}`,
                metadata: { technician_id: partner.id, reason: reason || null },
                source: 'Partner App',
            }).catch(() => {});

            if (jobId) {
                const { data: offerJob } = await supabase
                    .from('jobs')
                    .select('id, offered_to_technician_id, dispatch_mode, technician_id')
                    .eq('id', jobId)
                    .maybeSingle();
                if (offerJob && !offerJob.technician_id && String(offerJob.offered_to_technician_id || '') === String(partner.id)) {
                    await advanceCascadeForJob(supabase, offerJob.id, 'rejected').catch(() => {});
                }
            }

            return NextResponse.json({ success: true });
        }

        // 6. Trigger Emergency SOS alert
        if (action === 'trigger_emergency') {
            const note = String(body.note || 'Partner pressed Emergency SOS button').trim();
            await Promise.all([
                supabase.from('app_notifications').insert({
                    recipient_type: 'admin',
                    recipient_id: 'admin',
                    title: `EMERGENCY ALERT: ${partner.name}`,
                    message: `${note} (Phone: ${partner.phone || 'N/A'})`,
                    link: '/admin?tab=reports',
                    is_read: false,
                }),
                logInteractionServer({
                    type: 'partner-emergency-sos',
                    category: 'job',
                    performedByName: partner.name,
                    description: note,
                    metadata: { technician_id: partner.id, lat: body.lat || null, lng: body.lng || null },
                    source: 'Partner App',
                }),
            ]).catch(() => {});
            return NextResponse.json({ success: true, message: 'Emergency alert sent to Sorted Admin Desk' });
        }

        // 7. Submit Wallet Top-up Request / Reference
        if (action === 'wallet_topup_request') {
            const amount = Number(body.amount || 0);
            const reference = String(body.reference || '').trim();
            if (amount <= 0) {
                return NextResponse.json({ success: false, error: 'Enter a valid recharge amount' }, { status: 400 });
            }

            await safeSupabaseCall(supabase.from('app_notifications').insert({
                recipient_type: 'admin',
                recipient_id: 'admin',
                title: `Wallet Recharge Request: ₹${amount}`,
                message: `${partner.name} requested ₹${amount} wallet top-up${reference ? ` (Ref: ${reference})` : ''}.`,
                link: '/admin?tab=reports',
                is_read: false,
            }));

            return NextResponse.json({ success: true, message: 'Recharge request submitted for verification' });
        }

        // 8. Mark notifications read
        if (action === 'mark_notifications_read') {
            await supabase
                .from('app_notifications')
                .update({ is_read: true })
                .eq('recipient_type', 'technician')
                .eq('recipient_id', String(partner.id));
            return NextResponse.json({ success: true });
        }

        return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 });
    } catch (error) {
        console.error('[POST /api/partner/dashboard]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
