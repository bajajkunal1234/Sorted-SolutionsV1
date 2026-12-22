import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { PARTNER_SETTINGS_KEY, mergePartnerSettings, getISTDateYMD } from '@/lib/partnerConfig';
import { getNextVoucherNumber } from '@/lib/voucherNumberService';
import { appendPartnerWalletTx, createBalancedJournal } from '@/lib/partnerSettlementEngine';
import { safeSupabaseCall } from '@/lib/partnerAuth';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/warranty
 * Returns warranty settings, active warranty callback claims, closed warranty-eligible jobs, and Service Partners.
 */
export async function GET() {
    try {
        const supabase = createServerSupabase();

        const [{ data: settingsRow }, { data: claims }, { data: recentParentJobs }, { data: partners }] = await Promise.all([
            supabase.from('website_settings').select('value').eq('key', PARTNER_SETTINGS_KEY).maybeSingle(),
            supabase.from('warranty_claims').select('*').order('created_at', { ascending: false }).limit(80),
            supabase
                .from('jobs')
                .select('id, job_number, customer_id, customer_name, customer_phone, category, appliance, brand, issue, job_type, warranty_days, warranty_expires_at, completed_at, technician_id, technician_name, amount, property, status, is_partner_job')
                .eq('status', 'closed')
                .order('completed_at', { ascending: false })
                .limit(60),
            supabase
                .from('technicians')
                .select('id, name, phone, app_access, partner_tier, wallet_balance, is_active, is_blocked')
                .eq('app_access', 'service_partner')
                .order('name', { ascending: true }),
        ]);

        const settings = mergePartnerSettings(settingsRow?.value || {});
        const partnerMap = Object.fromEntries((partners || []).map(p => [String(p.id), p]));

        // Enrich claim job references cleanly
        const jobIds = [...new Set((claims || []).flatMap(c => [c.parent_job_id, c.callback_job_id]).filter(Boolean))];
        let jobMap = {};
        if (jobIds.length > 0) {
            const { data: claimJobs } = await supabase
                .from('jobs')
                .select('id, job_number, customer_name, appliance, category, status, amount, completed_at, technician_id, technician_name')
                .in('id', jobIds);
            jobMap = Object.fromEntries((claimJobs || []).map(j => [String(j.id), j]));
        }

        const enrichedClaims = (claims || []).map(c => ({
            ...c,
            parentJob: jobMap[String(c.parent_job_id)] || null,
            callbackJob: jobMap[String(c.callback_job_id)] || null,
            originalPartnerName: partnerMap[String(c.original_partner_id)]?.name || jobMap[String(c.parent_job_id)]?.technician_name || '—',
            assignedPartnerName: partnerMap[String(c.assigned_partner_id)]?.name || jobMap[String(c.callback_job_id)]?.technician_name || 'Unassigned',
        }));

        return NextResponse.json({
            success: true,
            warrantySettings: settings.warranty,
            claims: enrichedClaims,
            recentParentJobs: recentParentJobs || [],
            partners: partners || [],
        });
    } catch (error) {
        console.error('[GET /api/admin/warranty]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

/**
 * POST /api/admin/warranty
 * - save_warranty_settings
 * - create_warranty_callback
 * - update_warranty_claim (incl. Partner A -> Partner B rework penalty execution)
 */
export async function POST(request) {
    try {
        const supabase = createServerSupabase();
        const body = await request.json();
        const { action } = body;

        const { data: settingsRow } = await supabase
            .from('website_settings')
            .select('value')
            .eq('key', PARTNER_SETTINGS_KEY)
            .maybeSingle();
        const settings = mergePartnerSettings(settingsRow?.value || {});

        if (action === 'save_warranty_settings') {
            const nextSettings = mergePartnerSettings({
                ...(settingsRow?.value || {}),
                warranty: {
                    ...settings.warranty,
                    ...(body.warranty || {}),
                },
            });

            await supabase
                .from('website_settings')
                .upsert({ key: PARTNER_SETTINGS_KEY, value: nextSettings, updated_at: new Date().toISOString() }, { onConflict: 'key' });

            return NextResponse.json({ success: true, warrantySettings: nextSettings.warranty });
        }

        if (action === 'create_warranty_callback') {
            const {
                parentJobId,
                reasonCode,
                assignedPartnerId = null,
                reworkAmount = 0,
                scheduledDate,
                scheduledTime = '10:00 AM - 01:00 PM',
                adminNotes = '',
                actor = 'Admin',
            } = body;

            if (!parentJobId || !reasonCode) {
                return NextResponse.json({ success: false, error: 'parentJobId and reasonCode are required' }, { status: 400 });
            }

            const { data: parentJob, error: pjErr } = await supabase.from('jobs').select('*').eq('id', parentJobId).single();
            if (pjErr || !parentJob) {
                return NextResponse.json({ success: false, error: 'Parent job not found' }, { status: 404 });
            }

            const reasonDef = (settings.warranty?.repeatReasonOptions || []).find(r => r.code === reasonCode) || {
                code: reasonCode,
                label: reasonCode,
                faultOwner: 'original_partner_workmanship',
            };

            const targetPartnerId = assignedPartnerId || parentJob.technician_id || null;
            let assignedPartnerName = parentJob.technician_name || null;
            if (targetPartnerId) {
                const { data: pRow } = await supabase.from('technicians').select('name').eq('id', targetPartnerId).maybeSingle();
                if (pRow?.name) assignedPartnerName = pRow.name;
            }

            const jobNumber = (await getNextVoucherNumber('job')) || `WR-${Date.now().toString().slice(-6)}`;
            const visitDate = scheduledDate || getISTDateYMD();

            const { data: callbackJob, error: cjErr } = await supabase
                .from('jobs')
                .insert({
                    job_number: jobNumber,
                    customer_id: parentJob.customer_id,
                    customer_name: parentJob.customer_name,
                    customer_phone: parentJob.customer_phone,
                    category: parentJob.category,
                    subcategory: parentJob.subcategory,
                    appliance: parentJob.appliance,
                    brand: parentJob.brand,
                    issue: `[Warranty Callback] ${reasonDef.label} (Orig #${parentJob.job_number})`,
                    description: `Warranty Callback against #${parentJob.job_number}. Reason: ${reasonDef.label}. ${adminNotes}`.trim(),
                    property: parentJob.property || null,
                    property_id: parentJob.property_id || null,
                    technician_id: targetPartnerId,
                    technician_name: assignedPartnerName,
                    status: targetPartnerId ? 'scheduled' : 'new_job_request',
                    priority: 'high',
                    scheduled_date: visitDate,
                    scheduled_time: scheduledTime,
                    warranty: true,
                    warranty_proof: `Callback against Job #${parentJob.job_number}`,
                    is_partner_job: true,
                    job_type: parentJob.job_type || 'repair',
                    parent_job_id: parentJob.id,
                    repeat_reason: reasonDef.code,
                    fault_owner: reasonDef.faultOwner,
                })
                .select('*')
                .single();

            if (cjErr) throw cjErr;

            const { data: claim, error: clErr } = await supabase
                .from('warranty_claims')
                .insert({
                    parent_job_id: parentJob.id,
                    callback_job_id: callbackJob.id,
                    original_partner_id: parentJob.technician_id || null,
                    assigned_partner_id: targetPartnerId,
                    reason_code: reasonDef.code,
                    reason_label: reasonDef.label,
                    fault_owner: reasonDef.faultOwner,
                    rework_amount: Math.max(0, Number(reworkAmount) || 0),
                    admin_notes: adminNotes || null,
                    reviewed_by: actor,
                })
                .select('*')
                .single();

            if (clErr) throw clErr;

            await safeSupabaseCall(supabase.from('job_interactions').insert([
                {
                    job_id: parentJob.id,
                    type: 'warranty-callback-created',
                    user_name: actor,
                    message: `Warranty callback #${callbackJob.job_number} created (${reasonDef.label})`,
                },
                {
                    job_id: callbackJob.id,
                    type: 'warranty-callback-linked',
                    user_name: actor,
                    message: `Warranty callback linked to #${parentJob.job_number} · Zero lead fee applied`,
                },
            ]));

            if (targetPartnerId) {
                await safeSupabaseCall(supabase.from('app_notifications').insert({
                    recipient_type: 'technician',
                    recipient_id: String(targetPartnerId),
                    title: `Warranty Callback Assigned · #${callbackJob.job_number}`,
                    message: `₹0 Lead Fee · Linked to #${parentJob.job_number} (${reasonDef.label})`,
                    link: '/partner?tab=new',
                    is_read: false,
                }));
            }

            return NextResponse.json({ success: true, callbackJob, claim });
        }

        if (action === 'update_warranty_claim') {
            const { claimId, reasonCode, reworkAmount, assignedPartnerId, adminNotes, applyPenaltyNow = false, actor = 'Admin' } = body;
            if (!claimId) return NextResponse.json({ success: false, error: 'claimId required' }, { status: 400 });

            const { data: claim } = await supabase.from('warranty_claims').select('*').eq('id', claimId).single();
            if (!claim) return NextResponse.json({ success: false, error: 'Claim not found' }, { status: 404 });

            const reasonDef = reasonCode
                ? (settings.warranty?.repeatReasonOptions || []).find(r => r.code === reasonCode)
                : null;

            const updates = {
                updated_at: new Date().toISOString(),
                reviewed_by: actor,
            };
            if (reasonDef) {
                updates.reason_code = reasonDef.code;
                updates.reason_label = reasonDef.label;
                updates.fault_owner = reasonDef.faultOwner;
            }
            if (reworkAmount !== undefined) updates.rework_amount = Math.max(0, Number(reworkAmount) || 0);
            if (assignedPartnerId !== undefined) updates.assigned_partner_id = assignedPartnerId || null;
            if (adminNotes !== undefined) updates.admin_notes = adminNotes;

            const { data: updatedClaim } = await supabase
                .from('warranty_claims')
                .update(updates)
                .eq('id', claim.id)
                .select('*')
                .single();

            // Sync fault reason to callback job
            await supabase
                .from('jobs')
                .update({
                    repeat_reason: updatedClaim.reason_code,
                    fault_owner: updatedClaim.fault_owner,
                    technician_id: updatedClaim.assigned_partner_id,
                })
                .eq('id', updatedClaim.callback_job_id)
                .catch(() => {});

            // Optional instant Partner A -> Partner B penalty transfer
            let penaltyExecuted = false;
            if (
                applyPenaltyNow &&
                !updatedClaim.penalty_applied &&
                ['original_partner_workmanship', 'original_partner_part'].includes(updatedClaim.fault_owner) &&
                updatedClaim.original_partner_id &&
                updatedClaim.assigned_partner_id &&
                String(updatedClaim.original_partner_id) !== String(updatedClaim.assigned_partner_id) &&
                Number(updatedClaim.rework_amount || 0) > 0
            ) {
                const amt = Number(updatedClaim.rework_amount);
                const [{ data: origP }, { data: newP }, { data: cbJob }] = await Promise.all([
                    supabase.from('technicians').select('id, name, ledger_id').eq('id', updatedClaim.original_partner_id).single(),
                    supabase.from('technicians').select('id, name, ledger_id').eq('id', updatedClaim.assigned_partner_id).single(),
                    supabase.from('jobs').select('id, job_number').eq('id', updatedClaim.callback_job_id).single(),
                ]);

                await appendPartnerWalletTx(supabase, {
                    technicianId: updatedClaim.original_partner_id,
                    txType: 'warranty_rework_penalty',
                    amount: -amt,
                    jobId: updatedClaim.callback_job_id,
                    referenceId: updatedClaim.id,
                    description: `Warranty rework penalty transferred to ${newP?.name || 'Partner'} · Callback #${cbJob?.job_number || ''}`,
                });
                await appendPartnerWalletTx(supabase, {
                    technicianId: updatedClaim.assigned_partner_id,
                    txType: 'warranty_rework_payout',
                    amount: amt,
                    jobId: updatedClaim.callback_job_id,
                    referenceId: updatedClaim.id,
                    description: `Warranty rework payout from ${origP?.name || 'Partner'} · Callback #${cbJob?.job_number || ''}`,
                });

                if (origP?.ledger_id && newP?.ledger_id) {
                    await createBalancedJournal(supabase, {
                        date: getISTDateYMD(),
                        referenceType: 'warranty_rework_transfer',
                        referenceId: updatedClaim.id,
                        notes: `Rework penalty (${origP.name} → ${newP.name}) · Callback #${cbJob?.job_number || ''}`,
                        lines: [
                            { account_id: origP.ledger_id, debit: amt, credit: 0 },
                            { account_id: newP.ledger_id, debit: 0, credit: amt },
                        ],
                    });
                }

                await supabase
                    .from('warranty_claims')
                    .update({ penalty_applied: true, penalty_settled_at: new Date().toISOString() })
                    .eq('id', updatedClaim.id);
                penaltyExecuted = true;
            }

            return NextResponse.json({ success: true, claim: updatedClaim, penaltyExecuted });
        }

        return NextResponse.json({ success: false, error: 'Unsupported action' }, { status: 400 });
    } catch (error) {
        console.error('[POST /api/admin/warranty]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
