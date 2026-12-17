import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { PARTNER_SETTINGS_KEY, mergePartnerSettings, normalizeTierKey, resolveTierConfig } from '@/lib/partnerConfig';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/partner-analytics
 * Computes 3-Perspective Analytics (Partner × Customer × Company) for Service Partners
 * (`app_access = 'service_partner'`), including Flex -> Growth -> Core tier promotion readiness.
 */
export async function GET() {
    try {
        const supabase = createServerSupabase();

        const [
            { data: settingsRow },
            { data: partners },
            { data: partnerJobs },
            { data: otps },
            { data: claims },
            { data: walletTxs },
        ] = await Promise.all([
            supabase.from('website_settings').select('value').eq('key', PARTNER_SETTINGS_KEY).maybeSingle(),
            supabase
                .from('technicians')
                .select('id, name, phone, app_access, partner_tier, wallet_balance, free_leads_remaining, rating, jobs_completed, ftfr_score, is_active, is_blocked')
                .eq('app_access', 'service_partner')
                .order('name', { ascending: true }),
            supabase
                .from('jobs')
                .select('id, job_number, technician_id, status, amount, partner_share_amount, payment_mode_collected, inspection_reason, warranty, parent_job_id, customer_rating, arrived_at, on_way_at, scheduled_date, completed_at, job_type')
                .not('technician_id', 'is', null)
                .order('created_at', { ascending: false })
                .limit(1500),
            supabase
                .from('job_otps')
                .select('id, job_id, purpose, is_admin_override, verified_at')
                .not('verified_at', 'is', null),
            supabase
                .from('warranty_claims')
                .select('id, original_partner_id, assigned_partner_id, fault_owner, rework_amount, penalty_applied'),
            supabase
                .from('partner_wallet_transactions')
                .select('technician_id, tx_type, amount'),
        ]);

        const settings = mergePartnerSettings(settingsRow?.value || {});
        const jobs = partnerJobs || [];
        const otpRows = otps || [];
        const claimRows = claims || [];
        const txs = walletTxs || [];

        const otpsByJob = {};
        for (const o of otpRows) {
            const k = String(o.job_id);
            if (!otpsByJob[k]) otpsByJob[k] = [];
            otpsByJob[k].push(o);
        }

        const scorecard = (partners || []).map(p => {
            const pid = String(p.id);
            const pJobs = jobs.filter(j => String(j.technician_id) === pid);
            const closedJobs = pJobs.filter(j => j.status === 'closed' || j.status === 'completed');
            const pTxs = txs.filter(t => String(t.technician_id) === pid);

            const totalBilled = closedJobs.reduce((s, j) => s + (Number(j.amount) || 0), 0);
            const partnerShareEarned = pTxs
                .filter(t => t.tx_type === 'partner_share_credit' || t.tx_type === 'inspection_payout')
                .reduce((s, t) => s + (Number(t.amount) || 0), 0);
            const cashCollected = pTxs
                .filter(t => t.tx_type === 'cash_collection_debit')
                .reduce((s, t) => s + Math.abs(Number(t.amount) || 0), 0);
            const companyGrossMargin = Math.max(0, totalBilled - partnerShareEarned);

            // Customer Perspective
            const rated = closedJobs.filter(j => Number(j.customer_rating) > 0);
            const avgRating = rated.length > 0
                ? Number((rated.reduce((s, j) => s + Number(j.customer_rating), 0) / rated.length).toFixed(2))
                : Number(p.rating || 5.0);

            const repeatCallbacksFault = claimRows.filter(
                c => String(c.original_partner_id) === pid && ['original_partner_workmanship', 'original_partner_part'].includes(c.fault_owner)
            );
            const ftfrPercent = closedJobs.length > 0
                ? Math.max(0, Math.round(((closedJobs.length - repeatCallbacksFault.length) / closedJobs.length) * 100))
                : 100;

            const arrivedJobs = pJobs.filter(j => Boolean(j.arrived_at));
            const onTimeCount = arrivedJobs.filter(j => !j.scheduled_date || String(j.arrived_at).slice(0, 10) <= String(j.scheduled_date)).length;
            const onTimePercent = arrivedJobs.length > 0 ? Math.round((onTimeCount / arrivedJobs.length) * 100) : 100;

            // Company Perspective (Overrides, Denied Conversions, Cash %, Rework Penalty)
            let overrideCount = 0;
            let totalVerifiedOtps = 0;
            for (const j of pJobs) {
                const jOtps = otpsByJob[String(j.id)] || [];
                totalVerifiedOtps += jOtps.length;
                overrideCount += jOtps.filter(o => o.is_admin_override).length;
            }
            const overrideRatePercent = totalVerifiedOtps > 0 ? Math.round((overrideCount / totalVerifiedOtps) * 100) : 0;
            const inspectionOnlyCount = closedJobs.filter(j => Boolean(j.inspection_reason)).length;
            const cashMixPercent = totalBilled > 0 ? Math.min(100, Math.round((cashCollected / totalBilled) * 100)) : 0;
            const penaltyTotal = claimRows
                .filter(c => String(c.original_partner_id) === pid && c.penalty_applied)
                .reduce((s, c) => s + (Number(c.rework_amount) || 0), 0);

            // Tier Promotion Readiness
            const currentTier = normalizeTierKey(p.partner_tier);
            const nextTierKey = currentTier === 'freelance' ? 'hybrid' : currentTier === 'hybrid' ? 'salaried' : null;
            const nextTierCfg = nextTierKey ? resolveTierConfig(settings, nextTierKey) : null;
            const totalClosedCount = Math.max(closedJobs.length, Number(p.jobs_completed || 0));
            const promotionReady = Boolean(
                nextTierCfg &&
                totalClosedCount >= Number(nextTierCfg.minJobsToPromote || 0) &&
                avgRating >= Number(nextTierCfg.minRatingToPromote || 0) &&
                ftfrPercent >= Number(nextTierCfg.minFtfrToPromote || 0)
            );

            return {
                partnerId: p.id,
                name: p.name,
                phone: p.phone,
                tier: currentTier,
                tierLabel: resolveTierConfig(settings, currentTier).label,
                walletBalance: Number(p.wallet_balance || 0),
                partnerPerspective: {
                    totalAssigned: pJobs.length,
                    closedCount: closedJobs.length,
                    totalBilled: Math.round(totalBilled),
                    partnerShareEarned: Math.round(partnerShareEarned),
                    cashCollected: Math.round(cashCollected),
                },
                customerPerspective: {
                    avgRating,
                    ratedCount: rated.length,
                    ftfrPercent,
                    onTimePercent,
                },
                companyPerspective: {
                    companyGrossMargin: Math.round(companyGrossMargin),
                    overrideCount,
                    overrideRatePercent,
                    inspectionOnlyCount,
                    cashMixPercent,
                    faultCallbacksCount: repeatCallbacksFault.length,
                    penaltyTotal: Math.round(penaltyTotal),
                },
                progression: {
                    nextTierLabel: nextTierCfg?.label || 'Top Tier (Core)',
                    promotionReady,
                    reqJobs: nextTierCfg?.minJobsToPromote || 0,
                    reqRating: nextTierCfg?.minRatingToPromote || 0,
                    reqFtfr: nextTierCfg?.minFtfrToPromote || 0,
                },
            };
        });

        return NextResponse.json({ success: true, scorecard });
    } catch (error) {
        console.error('[GET /api/admin/partner-analytics]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
