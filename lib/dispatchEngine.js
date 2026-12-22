import { PARTNER_SETTINGS_KEY, mergePartnerSettings, resolveTierConfig, getISTDateYMD } from '@/lib/partnerConfig';
import { appendPartnerWalletTx } from '@/lib/partnerSettlementEngine';
import { safeSupabaseCall } from '@/lib/partnerAuth';

function toRad(deg) {
    return (Number(deg) * Math.PI) / 180;
}

function haversineKm(lat1, lng1, lat2, lng2) {
    if (!lat1 || !lng1 || !lat2 || !lng2) return null;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function extractJobGeo(job = {}) {
    const text = [job.description, job.notes, job.property?.address, job.property?.pincode, job.pincode].filter(Boolean).join(' ');
    const pinMatch = text.match(/\b(\d{6})\b/);
    const pincode = job.property?.pincode || job.pincode || (pinMatch ? pinMatch[1] : null);
    const lat = Number(job.property?.latitude || job.property?.lat || job.latitude || 0) || null;
    const lng = Number(job.property?.longitude || job.property?.lng || job.longitude || 0) || null;
    return { pincode, lat, lng };
}

/**
 * Ranks eligible Service Partners for a job using weighted scoring from `partner_app_settings.smartAssign`.
 * Strictly filters to approved, active, non-blocked Service Partners (`app_access = 'service_partner'`)
 * who are within the configured `maxNegativeWalletBalance` guard.
 */
export async function rankPartnersForJob(supabase, job, settingsOverride = null) {
    let settings = settingsOverride;
    if (!settings) {
        const { data: settingsRow } = await supabase
            .from('website_settings')
            .select('value')
            .eq('key', PARTNER_SETTINGS_KEY)
            .maybeSingle();
        settings = mergePartnerSettings(settingsRow?.value || {});
    }

    const sa = settings.smartAssign || {};
    const weights = sa.weights || { distance: 30, onTime: 25, qualityRating: 25, conversionAndLoad: 20 };
    const excludedIds = new Set((sa.excludedPartnerIds || []).map(String));
    const priorityMap = sa.partnerPriorityOverrides || {};
    const maxNegative = Number(settings.finance?.maxNegativeWalletBalance ?? -1000);
    const targetDate = job?.scheduled_date || getISTDateYMD();

    const [{ data: partners }, { data: availRows }, { data: activeJobs }, { data: priorOffers }] = await Promise.all([
        supabase
            .from('technicians')
            .select('id, name, phone, fcm_token, app_access, onboarding_status, is_active, is_blocked, is_fired, partner_tier, wallet_balance, free_leads_remaining, skills, service_pincodes, excluded_pincodes, base_latitude, base_longitude, coverage_radius_km, rating, jobs_completed, ftfr_score')
            .eq('app_access', 'service_partner')
            .eq('is_active', true)
            .neq('is_blocked', true)
            .neq('is_fired', true),
        supabase
            .from('partner_availability')
            .select('technician_id, status')
            .eq('date', targetDate),
        supabase
            .from('jobs')
            .select('id, technician_id, status')
            .not('technician_id', 'is', null)
            .not('status', 'in', '("closed","completed","cancelled")'),
        supabase
            .from('job_dispatch_offers')
            .select('technician_id, offer_status')
            .eq('job_id', job.id),
    ]);

    const availMap = Object.fromEntries((availRows || []).map(r => [String(r.technician_id), r.status]));
    const activeCountByTech = {};
    for (const aj of activeJobs || []) {
        const key = String(aj.technician_id);
        activeCountByTech[key] = (activeCountByTech[key] || 0) + 1;
    }

    const rejectedOrExpiredIds = new Set(
        (priorOffers || [])
            .filter(o => o.offer_status === 'rejected' || o.offer_status === 'expired')
            .map(o => String(o.technician_id))
    );

    const { pincode: jobPin, lat: jobLat, lng: jobLng } = extractJobGeo(job);
    const jobCat = String(job.appliance || job.category || '').toLowerCase();

    const candidates = [];

    for (const p of partners || []) {
        if ((p.onboarding_status || 'approved') !== 'approved') continue;
        if (excludedIds.has(String(p.id))) continue;
        if (rejectedOrExpiredIds.has(String(p.id))) continue;

        const avail = availMap[String(p.id)];
        if (avail === 'unavailable') continue;

        const walletBal = Number(p.wallet_balance || 0);
        if (walletBal < maxNegative) continue;

        const tierCfg = resolveTierConfig(settings, p.partner_tier);
        const leadFee = Number(tierCfg.leadFee || 0);
        const hasFree = Number(p.free_leads_remaining || 0) > 0;
        if (leadFee > 0 && !hasFree && walletBal < leadFee) continue;

        const exclPins = new Set((p.excluded_pincodes || []).map(String));
        if (jobPin && exclPins.has(String(jobPin))) continue;

        // 1. Distance / Pincode score (0..100)
        const km = haversineKm(jobLat, jobLng, p.base_latitude, p.base_longitude);
        const inclPins = new Set((p.service_pincodes || []).map(String));
        let distanceScore = 45;
        if (km !== null) {
            distanceScore = Math.max(10, Math.round(100 - km * 6));
        } else if (jobPin && inclPins.has(String(jobPin))) {
            distanceScore = 95;
        }

        // 2. On-Time & Tier consistency score (0..100)
        const tierBonus = p.partner_tier === 'salaried' ? 95 : p.partner_tier === 'hybrid' ? 85 : 75;
        const availBonus = avail === 'available' ? 10 : 0;
        const onTimeScore = Math.min(100, tierBonus + availBonus);

        // 3. Quality & Customer Rating score (0..100)
        const rating = Number(p.rating || 4.8);
        const ftfr = Number(p.ftfr_score || 92);
        const qualityScore = Math.round(((Math.min(5, Math.max(1, rating)) / 5) * 60) + (Math.min(100, ftfr) * 0.4));

        // 4. Skill match, active load & experience score (0..100)
        const skills = (p.skills || []).map(s => String(s).toLowerCase());
        const skillMatch = jobCat && skills.length > 0 ? skills.some(s => jobCat.includes(s) || s.includes(jobCat)) : true;
        const activeLoad = activeCountByTech[String(p.id)] || 0;
        const conversionAndLoadScore = Math.max(0, Math.min(100, (skillMatch ? 90 : 40) - activeLoad * 18));

        const totalWeight =
            (Number(weights.distance) || 0) +
            (Number(weights.onTime) || 0) +
            (Number(weights.qualityRating) || 0) +
            (Number(weights.conversionAndLoad) || 0) || 100;

        const weightedScore =
            (distanceScore * (Number(weights.distance) || 0) +
                onTimeScore * (Number(weights.onTime) || 0) +
                qualityScore * (Number(weights.qualityRating) || 0) +
                conversionAndLoadScore * (Number(weights.conversionAndLoad) || 0)) /
            totalWeight;

        const adminPriorityDelta = Number(priorityMap[String(p.id)] || 0);
        const finalScore = Math.round((weightedScore + adminPriorityDelta) * 10) / 10;

        candidates.push({
            partner: p,
            tierLabel: tierCfg.label,
            totalScore: finalScore,
            breakdown: {
                distanceKm: km !== null ? Math.round(km * 10) / 10 : null,
                distanceScore,
                onTimeScore,
                qualityScore,
                conversionAndLoadScore,
                activeLoad,
                adminPriorityDelta,
            },
        });
    }

    candidates.sort((a, b) => b.totalScore - a.totalScore);
    return { candidates, settings };
}

/**
 * Dispatches or cascades a job to the next eligible rank using `auto_assign` or `timed_cascade`.
 */
export async function dispatchJobViaSmartAssign(supabase, jobId, { modeOverride = null, excludeOfferIds = [] } = {}) {
    const { data: job } = await supabase.from('jobs').select('*').eq('id', jobId).single();
    if (!job) throw new Error('Job not found');

    const { candidates, settings } = await rankPartnersForJob(supabase, job);
    const excludeSet = new Set(excludeOfferIds.map(String));
    const filtered = candidates.filter(c => !excludeSet.has(String(c.partner.id)));

    const dispatchMode = modeOverride || settings.smartAssign?.dispatchMode || 'timed_cascade';
    const compactCandidates = filtered.slice(0, 8).map((c, idx) => ({
        rank: idx + 1,
        technician_id: c.partner.id,
        name: c.partner.name,
        total_score: c.totalScore,
        breakdown: c.breakdown,
    }));

    if (filtered.length === 0) {
        // Release to Open Pool
        await supabase
            .from('jobs')
            .update({
                dispatch_mode: 'open_pool',
                offered_to_technician_id: null,
                offer_expires_at: null,
                dispatch_candidates: [],
                is_partner_job: true,
                updated_at: new Date().toISOString(),
            })
            .eq('id', job.id);

        return { mode: 'open_pool', assigned: null, candidates: [] };
    }

    const top = filtered[0];

    if (dispatchMode === 'auto_assign') {
        const tierCfg = resolveTierConfig(settings, top.partner.partner_tier);
        const leadFee = Number(tierCfg.leadFee || 0);
        let newFree = Number(top.partner.free_leads_remaining || 0);
        let newWallet = Number(top.partner.wallet_balance || 0);

        if (leadFee > 0) {
            if (newFree > 0) {
                newFree -= 1;
                await supabase.from('technicians').update({ free_leads_remaining: newFree }).eq('id', top.partner.id);
                await supabase.from('partner_wallet_transactions').insert({
                    technician_id: top.partner.id,
                    tx_type: 'free_lead_grant',
                    amount: 0,
                    balance_after: newWallet,
                    job_id: job.id,
                    description: `Auto-assigned with 1 Free Lead · Job #${job.job_number || ''}`,
                });
            } else {
                const debit = await appendPartnerWalletTx(supabase, {
                    technicianId: top.partner.id,
                    txType: 'lead_fee_debit',
                    amount: -leadFee,
                    jobId: job.id,
                    description: `Auto-assign lead fee debited · Job #${job.job_number || ''}`,
                });
                newWallet = debit?.nextBalance ?? newWallet - leadFee;
            }
        }

        await supabase
            .from('jobs')
            .update({
                technician_id: top.partner.id,
                technician_name: top.partner.name,
                status: 'scheduled',
                is_partner_job: true,
                dispatch_mode: 'auto_assign',
                offered_to_technician_id: null,
                offer_expires_at: null,
                dispatch_candidates: compactCandidates,
                updated_at: new Date().toISOString(),
            })
            .eq('id', job.id);

        await supabase.from('job_dispatch_offers').insert({
            job_id: job.id,
            technician_id: top.partner.id,
            rank_order: 1,
            total_score: top.totalScore,
            score_breakdown: top.breakdown,
            offer_status: 'accepted',
            responded_at: new Date().toISOString(),
        });

        await safeSupabaseCall(supabase.from('app_notifications').insert({
            recipient_type: 'technician',
            recipient_id: String(top.partner.id),
            title: `New Job Auto-Assigned · #${job.job_number || ''}`,
            message: `${job.appliance || job.category || 'Service'} scheduled for ${job.scheduled_date || 'today'} ${job.scheduled_time || ''}.`,
            link: `/partner?tab=new&jobId=${encodeURIComponent(job.id)}`,
            is_read: false,
        }));

        if (top.partner.fcm_token) {
            import('@/lib/send-notification-server')
                .then(({ sendFCMPush }) => sendFCMPush(top.partner.fcm_token, {
                    title: `New Job Auto-Assigned · #${job.job_number || ''}`,
                    body: `${job.appliance || job.category || 'Service'} scheduled for ${job.scheduled_date || 'today'} ${job.scheduled_time || ''}.`,
                    sound: 'milomilo',
                    data: {
                        link: `/partner?tab=new&jobId=${encodeURIComponent(job.id)}`,
                        job_id: String(job.id),
                        jobId: String(job.id),
                        job_number: String(job.job_number || ''),
                        event_type: 'partner_job_assigned',
                    },
                }))
                .catch(() => {});
        }

        return { mode: 'auto_assign', assigned: top, candidates: compactCandidates };
    }

    // Default: timed_cascade exclusive offer
    const timeoutMins = Math.max(1, Number(settings.smartAssign?.offerTimeoutMinutes ?? 5));
    const expiresAt = new Date(Date.now() + timeoutMins * 60 * 1000).toISOString();

    await supabase
        .from('jobs')
        .update({
            is_partner_job: true,
            dispatch_mode: 'timed_cascade',
            offered_to_technician_id: top.partner.id,
            offer_expires_at: expiresAt,
            dispatch_candidates: compactCandidates,
            updated_at: new Date().toISOString(),
        })
        .eq('id', job.id);

    await supabase.from('job_dispatch_offers').insert({
        job_id: job.id,
        technician_id: top.partner.id,
        rank_order: 1,
        total_score: top.totalScore,
        score_breakdown: top.breakdown,
        offer_status: 'offered',
        expires_at: expiresAt,
    });

    await safeSupabaseCall(supabase.from('app_notifications').insert({
        recipient_type: 'technician',
        recipient_id: String(top.partner.id),
        title: `Exclusive Job Offer (${timeoutMins}m) · #${job.job_number || ''}`,
        message: `You ranked #1! Accept within ${timeoutMins} mins before it cascades to the next partner.`,
        link: `/partner?tab=new&jobId=${encodeURIComponent(job.id)}`,
        is_read: false,
    }));

    if (top.partner.fcm_token) {
        import('@/lib/send-notification-server')
            .then(({ sendFCMPush }) => sendFCMPush(top.partner.fcm_token, {
                title: `Exclusive Job Offer (${timeoutMins}m) · #${job.job_number || ''}`,
                body: `${job.appliance || job.category || 'Service'} · Accept within ${timeoutMins} mins before it cascades!`,
                sound: 'alerta_breaking_bad',
                data: {
                    link: `/partner?tab=new&jobId=${encodeURIComponent(job.id)}`,
                    job_id: String(job.id),
                    jobId: String(job.id),
                    job_number: String(job.job_number || ''),
                    event_type: 'partner_exclusive_offer',
                },
            }))
            .catch(() => {});
    }

    return { mode: 'timed_cascade', offeredTo: top, expiresAt, candidates: compactCandidates };
}

/**
 * Expires overdue timed offers on a job and immediately cascades to rank #2/#3 or Open Pool.
 */
export async function advanceCascadeForJob(supabase, jobId, markCurrentAs = 'expired') {
    const { data: job } = await supabase.from('jobs').select('*').eq('id', jobId).single();
    if (!job || job.technician_id) return { skipped: true };

    const prevTechId = job.offered_to_technician_id;
    if (prevTechId) {
        await supabase
            .from('job_dispatch_offers')
            .update({ offer_status: markCurrentAs, responded_at: new Date().toISOString() })
            .eq('job_id', job.id)
            .eq('technician_id', prevTechId)
            .eq('offer_status', 'offered');
    }

    return dispatchJobViaSmartAssign(supabase, job.id, {
        modeOverride: 'timed_cascade',
        excludeOfferIds: prevTechId ? [prevTechId] : [],
    });
}

/**
 * Refunds a partner's lead fee or restores 1 free lead idempotently on Cx cancel / Cx no-show / Admin reassign.
 */
export async function refundPartnerLeadFee(supabase, { job, technicianId = null, reason = 'admin_reassign', actor = 'Admin' }) {
    const targetTechId = technicianId || job?.technician_id;
    if (!job?.id || !targetTechId) return { refunded: false, reason: 'No partner assigned' };

    const { data: txs } = await supabase
        .from('partner_wallet_transactions')
        .select('*')
        .eq('job_id', job.id)
        .eq('technician_id', targetTechId)
        .order('created_at', { ascending: false });

    const list = txs || [];
    const alreadyRefunded = list.some(t => t.tx_type === 'lead_fee_refund');
    if (alreadyRefunded) {
        return { refunded: false, reason: 'Lead fee already refunded for this job' };
    }

    const debitTx = list.find(t => t.tx_type === 'lead_fee_debit' && Number(t.amount) < 0);
    const freeLeadTx = list.find(t => t.tx_type === 'free_lead_grant');

    if (debitTx) {
        const refundAmt = Math.abs(Number(debitTx.amount));
        const res = await appendPartnerWalletTx(supabase, {
            technicianId: targetTechId,
            txType: 'lead_fee_refund',
            amount: refundAmt,
            jobId: job.id,
            description: `Lead fee ₹${refundAmt} refunded (${reason.replace('_', ' ')}) · Job #${job.job_number || ''} by ${actor}`,
        });
        return { refunded: true, type: 'wallet', amount: refundAmt, nextBalance: res?.nextBalance };
    }

    if (freeLeadTx) {
        const { data: tech } = await supabase
            .from('technicians')
            .select('id, free_leads_remaining, wallet_balance')
            .eq('id', targetTechId)
            .single();

        if (tech) {
            const nextFree = Number(tech.free_leads_remaining || 0) + 1;
            await supabase
                .from('technicians')
                .update({ free_leads_remaining: nextFree, updated_at: new Date().toISOString() })
                .eq('id', targetTechId);

            await supabase.from('partner_wallet_transactions').insert({
                technician_id: targetTechId,
                tx_type: 'lead_fee_refund',
                amount: 0,
                balance_after: Number(tech.wallet_balance || 0),
                job_id: job.id,
                description: `1 Free Lead restored (${reason.replace('_', ' ')}) · Job #${job.job_number || ''}`,
            });
            return { refunded: true, type: 'free_lead', nextFree };
        }
    }

    return { refunded: false, reason: 'No lead fee or free lead charge found on this job' };
}
