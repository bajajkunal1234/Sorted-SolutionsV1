import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { PARTNER_SETTINGS_KEY, mergePartnerSettings } from '@/lib/partnerConfig';
import { safeSupabaseCall } from '@/lib/partnerAuth';
import {
    rankPartnersForJob,
    dispatchJobViaSmartAssign,
    advanceCascadeForJob,
    refundPartnerLeadFee,
} from '@/lib/dispatchEngine';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/smart-assign
 * Returns Smart Assign configuration, eligible Service Partners with priority overrides,
 * optional live score ranking preview for `?jobId=`, and recent dispatch offer logs.
 */
export async function GET(request) {
    try {
        const supabase = createServerSupabase();
        const { searchParams } = new URL(request.url);
        const jobId = searchParams.get('jobId');

        const [{ data: settingsRow }, { data: partners }, { data: openJobs }, { data: recentOffers }] = await Promise.all([
            supabase.from('website_settings').select('value').eq('key', PARTNER_SETTINGS_KEY).maybeSingle(),
            supabase
                .from('technicians')
                .select('id, name, phone, app_access, onboarding_status, is_active, is_blocked, partner_tier, wallet_balance, rating, jobs_completed, service_pincodes')
                .eq('app_access', 'service_partner')
                .order('name', { ascending: true }),
            supabase
                .from('jobs')
                .select('id, job_number, category, appliance, issue, customer_name, scheduled_date, scheduled_time, status, technician_id, technician_name, dispatch_mode, offered_to_technician_id, offer_expires_at, is_partner_job')
                .in('status', ['new_job_request', 'booking_request', 'scheduled'])
                .order('created_at', { ascending: false })
                .limit(30),
            supabase
                .from('job_dispatch_offers')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(40),
        ]);

        const settings = mergePartnerSettings(settingsRow?.value || {});
        let candidatePreview = [];
        let previewJob = null;

        if (jobId) {
            const { data: jobRow } = await supabase.from('jobs').select('*').eq('id', jobId).single();
            if (jobRow) {
                previewJob = jobRow;
                const ranked = await rankPartnersForJob(supabase, jobRow, settings);
                candidatePreview = ranked.candidates;
            }
        }

        return NextResponse.json({
            success: true,
            smartAssign: settings.smartAssign,
            finance: settings.finance,
            partners: partners || [],
            openJobs: openJobs || [],
            recentOffers: recentOffers || [],
            previewJob,
            candidatePreview,
        });
    } catch (error) {
        console.error('[GET /api/admin/smart-assign]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

/**
 * POST /api/admin/smart-assign
 * Executes Smart Assign dispatch, cascade expiration, lead fee refunds on reassignment/cancel,
 * and Smart Assign settings updates.
 */
export async function POST(request) {
    try {
        const supabase = createServerSupabase();
        const body = await request.json();
        const { action } = body;

        if (action === 'save_smart_assign_settings') {
            const { data: row } = await supabase.from('website_settings').select('value').eq('key', PARTNER_SETTINGS_KEY).maybeSingle();
            const merged = mergePartnerSettings({
                ...(row?.value || {}),
                smartAssign: {
                    ...((row?.value || {}).smartAssign || {}),
                    ...(body.smartAssign || {}),
                },
            });

            await supabase
                .from('website_settings')
                .upsert({ key: PARTNER_SETTINGS_KEY, value: merged, updated_at: new Date().toISOString() }, { onConflict: 'key' });

            return NextResponse.json({ success: true, smartAssign: merged.smartAssign });
        }

        if (action === 'dispatch_job') {
            const { jobId, modeOverride } = body;
            if (!jobId) return NextResponse.json({ success: false, error: 'jobId required' }, { status: 400 });
            const result = await dispatchJobViaSmartAssign(supabase, jobId, { modeOverride });
            return NextResponse.json({ success: true, ...result });
        }

        if (action === 'advance_cascades') {
            const nowIso = new Date().toISOString();
            const { data: expiredJobs } = await supabase
                .from('jobs')
                .select('id')
                .is('technician_id', null)
                .eq('dispatch_mode', 'timed_cascade')
                .lt('offer_expires_at', nowIso)
                .limit(25);

            const results = [];
            for (const j of expiredJobs || []) {
                const res = await advanceCascadeForJob(supabase, j.id, 'expired');
                results.push({ jobId: j.id, ...res });
            }
            return NextResponse.json({ success: true, processedCount: results.length, results });
        }

        if (action === 'reassign_and_refund') {
            const { jobId, refundPreviousPartner = true, reason = 'admin_reassign', newTechnicianId = null, actor = 'Admin' } = body;
            if (!jobId) return NextResponse.json({ success: false, error: 'jobId required' }, { status: 400 });

            const { data: job } = await supabase.from('jobs').select('*').eq('id', jobId).single();
            if (!job) return NextResponse.json({ success: false, error: 'Job not found' }, { status: 404 });

            const { data: settingsRow } = await supabase.from('website_settings').select('value').eq('key', PARTNER_SETTINGS_KEY).maybeSingle();
            const settings = mergePartnerSettings(settingsRow?.value || {});
            const sa = settings.smartAssign || {};

            const shouldRefund =
                refundPreviousPartner &&
                job.technician_id &&
                ((reason === 'cx_cancel' && sa.refundLeadOnCxCancel !== false) ||
                    (reason === 'cx_noshow' && sa.refundLeadOnCxNoShow !== false) ||
                    (reason === 'admin_reassign' && sa.refundLeadOnAdminReassign !== false));

            let refundResult = null;
            if (shouldRefund) {
                refundResult = await refundPartnerLeadFee(supabase, {
                    job,
                    technicianId: job.technician_id,
                    reason,
                    actor,
                });
            }

            const prevTechId = job.technician_id;

            await supabase
                .from('jobs')
                .update({
                    technician_id: null,
                    technician_name: null,
                    offered_to_technician_id: null,
                    offer_expires_at: null,
                    status: reason === 'cx_cancel' || reason === 'cx_noshow' ? 'cancelled' : 'new_job_request',
                    updated_at: new Date().toISOString(),
                })
                .eq('id', job.id);

            await safeSupabaseCall(supabase.from('job_interactions').insert({
                job_id: job.id,
                type: 'partner-reassigned',
                user_name: actor,
                message: `Job unassigned (${reason})${refundResult?.refunded ? ` · Lead fee refunded` : ''}`,
            }));

            let dispatchResult = null;
            if (reason !== 'cx_cancel' && reason !== 'cx_noshow') {
                if (newTechnicianId) {
                    const { data: newTech } = await supabase.from('technicians').select('id, name').eq('id', newTechnicianId).single();
                    if (newTech) {
                        await supabase
                            .from('jobs')
                            .update({
                                technician_id: newTech.id,
                                technician_name: newTech.name,
                                status: 'scheduled',
                                is_partner_job: true,
                                dispatch_mode: 'admin_manual',
                                updated_at: new Date().toISOString(),
                            })
                            .eq('id', job.id);
                        dispatchResult = { mode: 'admin_manual', assignedTo: newTech.name };
                    }
                } else {
                    dispatchResult = await dispatchJobViaSmartAssign(supabase, job.id, {
                        excludeOfferIds: prevTechId ? [prevTechId] : [],
                    });
                }
            }

            return NextResponse.json({
                success: true,
                refundResult,
                dispatchResult,
            });
        }

        return NextResponse.json({ success: false, error: 'Unsupported action' }, { status: 400 });
    } catch (error) {
        console.error('[POST /api/admin/smart-assign]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
