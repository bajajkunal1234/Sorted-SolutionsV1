import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { authenticatePartnerRequest, safeSupabaseCall } from '@/lib/partnerAuth';
import {
    PARTNER_SETTINGS_KEY,
    mergePartnerSettings,
    normalizeTierKey,
    resolveTierConfig,
    haversineKm,
} from '@/lib/partnerConfig';
import { getCategoryBySlug, findCategoryForDbName } from '@/lib/v2/catalogConfig';
import { fetchPartnerRateCardCatalog, compilePartnerQuoteLines, resolveJobInspectionFee } from '@/lib/partnerRateCardService';
import { issueJobOtp, verifyJobOtp, isMatchingAdminOverrideOtp } from '@/lib/smsOtpService';
import { getNextVoucherNumber } from '@/lib/voucherNumberService';
import { createPartnerSalesInvoice, settlePartnerJobOnClosure } from '@/lib/partnerSettlementEngine';
import { fireNotification } from '@/lib/fire-notification';

export const dynamic = 'force-dynamic';

function buildVerifiedPurposeMap(otps = []) {
    const map = {};
    for (const row of otps) {
        if (row.verified_at) map[row.purpose] = row.verified_at;
    }
    return map;
}

export async function GET(request, { params }) {
    try {
        const supabase = createServerSupabase();
        const { id: jobId } = await params;

        const authResult = await authenticatePartnerRequest(supabase, request);
        if (authResult.error) {
            return NextResponse.json({ success: false, error: authResult.error }, { status: authResult.status });
        }
        const { partner } = authResult;

        const { data: job, error: jobErr } = await supabase
            .from('jobs')
            .select(`
                *,
                customer:accounts(*),
                quotations(*),
                sales_invoices(*)
            `)
            .eq('id', jobId)
            .single();

        if (jobErr || !job) {
            return NextResponse.json({ success: false, error: 'Job not found' }, { status: 404 });
        }

        if (String(job.technician_id) !== String(partner.id)) {
            return NextResponse.json({ success: false, error: 'You are not assigned to this job' }, { status: 403 });
        }

        // Load property coordinates cleanly
        let propertyObj = job.property && typeof job.property === 'object' ? { ...job.property } : {};
        if (job.property_id && !String(job.property_id).startsWith('inline')) {
            const { data: dbProp } = await supabase
                .from('properties')
                .select('*')
                .eq('id', job.property_id)
                .maybeSingle();
            if (dbProp) {
                propertyObj = { ...propertyObj, ...dbProp };
            }
        }

        const [
            settingsRes,
            revisionsRes,
            jobIntRes,
            adminIntRes,
            otpsRes,
            receiptsRes,
            claimRes,
        ] = await Promise.all([
            supabase.from('website_settings').select('value').eq('key', PARTNER_SETTINGS_KEY).maybeSingle(),
            supabase.from('quote_revisions').select('*').eq('job_id', jobId).order('version', { ascending: false }),
            supabase.from('job_interactions').select('*').eq('job_id', jobId).order('created_at', { ascending: false }),
            supabase.from('interactions').select('*').eq('job_id', jobId).order('timestamp', { ascending: false }),
            supabase.from('job_otps').select('id, purpose, is_admin_override, expires_at, verified_at, payload_snapshot, created_at').eq('job_id', jobId).order('created_at', { ascending: false }),
            supabase.from('receipt_vouchers').select('*').eq('job_id', jobId).order('created_at', { ascending: false }),
            supabase.from('warranty_claims').select('*').eq('callback_job_id', jobId).maybeSingle(),
        ]);

        const settings = mergePartnerSettings(settingsRes.data?.value || {});
        const tierCfg = resolveTierConfig(settings, normalizeTierKey(partner.partner_tier));

        const interactions = [
            ...(adminIntRes.data || []),
            ...(jobIntRes.data || []).map(ji => ({
                ...ji,
                performed_by_name: ji.user_name || partner.name,
                description: ji.message || '',
                timestamp: ji.created_at,
            })),
        ].sort((a, b) => new Date(b.timestamp || b.created_at || 0) - new Date(a.timestamp || a.created_at || 0));

        return NextResponse.json({
            success: true,
            job: {
                ...job,
                property: propertyObj,
                interactions,
                quote_revisions: revisionsRes.data || [],
                receipts: receiptsRes.data || [],
                warranty_claim: claimRes.data || null,
            },
            verifiedOtps: buildVerifiedPurposeMap(otpsRes.data || []),
            otpAudit: otpsRes.data || [], // NEVER includes otp_plain_preview
            inspectionFee: resolveJobInspectionFee(settings.finance, job.category || job.appliance || ''),
            pipelineGates: settings.pipelineGates,
            finance: settings.finance,
            warrantyConfig: settings.warranty,
            tierCfg,
        });
    } catch (error) {
        console.error('[GET /api/partner/jobs/[id]]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

export async function PUT(request, { params }) {
    try {
        const supabase = createServerSupabase();
        const { id: jobId } = await params;
        const body = await request.json();
        const { action } = body;

        const authResult = await authenticatePartnerRequest(supabase, request, body.technicianId);
        if (authResult.error) {
            return NextResponse.json({ success: false, error: authResult.error }, { status: authResult.status });
        }
        const { partner } = authResult;

        const [{ data: job, error: jobErr }, { data: settingsRow }] = await Promise.all([
            supabase.from('jobs').select('*, customer:accounts(*), quotations(*), sales_invoices(*)').eq('id', jobId).single(),
            supabase.from('website_settings').select('value').eq('key', PARTNER_SETTINGS_KEY).maybeSingle(),
        ]);

        if (jobErr || !job) {
            return NextResponse.json({ success: false, error: 'Job not found' }, { status: 404 });
        }
        if (String(job.technician_id) !== String(partner.id)) {
            return NextResponse.json({ success: false, error: 'You are not assigned to this job' }, { status: 403 });
        }

        const settings = mergePartnerSettings(settingsRow?.value || {});
        const gates = settings.pipelineGates || {};
        const nowIso = new Date().toISOString();

        // 1. Mark On The Way (triggers en-route GPS tracking + locks Cx cancel)
        if (action === 'mark_on_way') {
            const { data: updated } = await supabase
                .from('jobs')
                .update({
                    on_way_at: nowIso,
                    is_partner_job: true,
                    updated_at: nowIso,
                })
                .eq('id', jobId)
                .select('*')
                .single();

            await safeSupabaseCall(supabase.from('job_interactions').insert({
                job_id: jobId,
                type: 'on-way',
                message: `${partner.name} started trip & shared live GPS`,
                user_name: partner.name,
                metadata: { latitude: body.latitude || null, longitude: body.longitude || null, technician_id: partner.id },
            }));

            fireNotification('job_started', {
                job_id: jobId,
                job_number: job.job_number,
                customer_id: job.customer_id,
                customer_name: job.customer?.name || job.customer_name,
                technician_id: partner.id,
                technician_name: partner.name,
            }).catch(() => {});

            return NextResponse.json({ success: true, job: updated });
        }

        // 2. Verify/Save Property GPS Pin
        if (action === 'verify_location') {
            const lat = Number(body.latitude);
            const lng = Number(body.longitude);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
                return NextResponse.json({ success: false, error: 'Valid GPS coordinates required' }, { status: 400 });
            }

            const updatedProp = {
                ...(job.property || {}),
                latitude: lat,
                longitude: lng,
                location_verified_by: partner.name,
                location_verified_at: nowIso,
            };

            await supabase.from('jobs').update({ property: updatedProp, updated_at: nowIso }).eq('id', jobId);
            if (job.property_id && !String(job.property_id).startsWith('inline')) {
                await supabase.from('properties').update({
                    latitude: lat,
                    longitude: lng,
                    location_verified_by: partner.name,
                    location_verified_at: nowIso,
                }).eq('id', job.property_id);
            }

            return NextResponse.json({ success: true, property: updatedProp });
        }

        // 3. Doorstep Arrival (Enforces Geofence + Start OTP + Before Photos)
        if (action === 'mark_arrived') {
            const photos = Array.isArray(body.beforePhotos) ? body.beforePhotos : [];
            if (gates.requireBeforeAfterPhotos && photos.length === 0) {
                return NextResponse.json({ success: false, error: 'Capture at least 1 check-in photo before arriving.' }, { status: 400 });
            }

            // Geofence validation
            let propLat = job.property?.latitude;
            let propLng = job.property?.longitude;
            if ((!propLat || !propLng) && job.property_id && !String(job.property_id).startsWith('inline')) {
                const { data: dbProp } = await supabase.from('properties').select('latitude, longitude').eq('id', job.property_id).maybeSingle();
                propLat = dbProp?.latitude;
                propLng = dbProp?.longitude;
            }

            if (gates.requireGeofenceCheckin && propLat && propLng) {
                const curLat = Number(body.latitude);
                const curLng = Number(body.longitude);
                if (!Number.isFinite(curLat) || !Number.isFinite(curLng)) {
                    return NextResponse.json({ success: false, error: 'GPS location is required for doorstep check-in.' }, { status: 400 });
                }
                const distMeters = Math.round(haversineKm(curLat, curLng, Number(propLat), Number(propLng)) * 1000);
                const maxMeters = Number(gates.maxGeofenceMeters || 300);
                if (distMeters > maxMeters) {
                    const hasAdminOverride = await isMatchingAdminOverrideOtp({
                        supabase,
                        jobId,
                        purpose: 'start_job',
                        code: body.otpCode,
                    });
                    if (!hasAdminOverride) {
                        return NextResponse.json({
                            success: false,
                            error: `You are ${distMeters}m away from customer location (limit ${maxMeters}m). Reach customer doorstep before marking arrived.`,
                        }, { status: 400 });
                    }
                }
            }

            // Start OTP check (either verified inline via `otpCode` or already verified cleanly)
            if (gates.requireStartOtp) {
                if (body.otpCode) {
                    const ver = await verifyJobOtp({
                        supabase,
                        jobId,
                        purpose: 'start_job',
                        code: body.otpCode,
                        technicianId: partner.id,
                        technicianName: partner.name,
                    });
                    if (!ver.valid) {
                        return NextResponse.json({ success: false, error: ver.error }, { status: ver.status || 400 });
                    }
                } else {
                    const { data: prevOtp } = await supabase
                        .from('job_otps')
                        .select('id')
                        .eq('job_id', jobId)
                        .eq('purpose', 'start_job')
                        .not('verified_at', 'is', null)
                        .limit(1);
                    if (!prevOtp || prevOtp.length === 0) {
                        return NextResponse.json({ success: false, error: 'Customer Start-Job OTP verification is required to unlock arrival.' }, { status: 400 });
                    }
                }
            }

            const nextStatus = job.status === 'parts_ordered' ? 'work_in_progress' : 'diagnosing_quoting';
            const { data: updated, error: upErr } = await supabase
                .from('jobs')
                .update({
                    arrived_at: nowIso,
                    is_partner_job: true,
                    status: nextStatus,
                    updated_at: nowIso,
                })
                .eq('id', jobId)
                .select('*')
                .single();

            if (upErr) throw upErr;

            await safeSupabaseCall(supabase.from('job_interactions').insert({
                job_id: jobId,
                type: 'before-photos-uploaded',
                message: `Arrived & uploaded ${photos.length} before photo(s)${body.beforeNote ? ` · Note: ${body.beforeNote}` : ''}`,
                user_name: partner.name,
                metadata: { attachments: photos, note: body.beforeNote || '', technician_id: partner.id },
            }));

            return NextResponse.json({ success: true, job: updated });
        }

        // 4. Submit Rate-Card Quote v1 OR Mid-Job Add-On v2 (with Off-Catalog Company Approval)
        if (action === 'submit_quote') {
            const revisionType = ['initial', 'addon', 'warranty_extra'].includes(body.revisionType) ? body.revisionType : 'initial';
            const catInput = body.categorySlug || job.category || job.appliance || 'ac-repair';
            const catObj = getCategoryBySlug(catInput) || findCategoryForDbName(catInput);
            const categorySlug = catObj?.slug || 'ac-repair';

            const { itemsById } = await fetchPartnerRateCardCatalog(supabase, categorySlug);
            const compiled = compilePartnerQuoteLines({
                itemsById,
                selectedCatalogItems: body.catalogItems || [],
                offCatalogItems: body.offCatalogItems || [],
                categorySlug,
            });

            if (compiled.items.length === 0) {
                return NextResponse.json({ success: false, error: 'Select at least one service/part from the Rate Card or submit an out-of-price-list part.' }, { status: 400 });
            }

            // For Add-Ons (v2), accumulate on top of existing approved Quote v1 items
            const { data: existingRevs } = await supabase
                .from('quote_revisions')
                .select('*')
                .eq('job_id', jobId)
                .order('version', { ascending: false });

            const latestApproved = (existingRevs || []).find(r => r.customer_approval_status === 'approved');
            const nextVersion = ((existingRevs?.[0]?.version) || 0) + 1;

            let finalItems = compiled.items;
            let additionalAmount = compiled.subtotal;
            let finalSubtotal = compiled.subtotal;

            if (revisionType === 'addon' && latestApproved) {
                finalItems = [...(latestApproved.items || []), ...compiled.items];
                finalSubtotal = (Number(latestApproved.subtotal) || 0) + compiled.subtotal;
            }

            const needsCompanyApproval = compiled.hasOffCatalogItems && gates.requireCompanyApprovalOffCatalog !== false;
            const quoteNumber = (await getNextVoucherNumber('quotation')) || `QUO-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
            const today = new Date().toISOString().split('T')[0];

            // Save quotation record
            const { data: savedQuote, error: qErr } = await supabase
                .from('quotations')
                .insert([{
                    quote_number: quoteNumber,
                    account_id: job.customer_id || job.customer?.id || null,
                    account_name: job.customer?.name || job.customer_name || 'Customer',
                    job_id: jobId,
                    technician_id: partner.id,
                    technician_name: partner.name,
                    date: today,
                    valid_until: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
                    items: finalItems,
                    subtotal: finalSubtotal,
                    cgst: 0,
                    sgst: 0,
                    igst: 0,
                    total_tax: 0,
                    total_amount: finalSubtotal,
                    status: needsCompanyApproval ? 'pending_company_approval' : 'sent',
                    notes: `${revisionType === 'addon' ? 'Mid-Job Add-On Quote' : 'Rate-Card Estimate'} (${compiled.hasOffCatalogItems ? 'Includes Off-Catalog Part' : 'Standard Rate Card'} · Inspection Fee Waived on Repair)`,
                }])
                .select('*')
                .single();

            if (qErr) throw qErr;

            const { data: savedRevision, error: revErr } = await supabase
                .from('quote_revisions')
                .insert([{
                    job_id: jobId,
                    quotation_id: savedQuote.id,
                    technician_id: partner.id,
                    version: nextVersion,
                    revision_type: revisionType,
                    items: finalItems,
                    has_off_catalog_items: compiled.hasOffCatalogItems,
                    off_catalog_items: compiled.offCatalogItems,
                    subtotal: finalSubtotal,
                    additional_amount: additionalAmount,
                    inspection_fee_amount: resolveJobInspectionFee(settings.finance, job.category || ''),
                    inspection_fee_waived: true,
                    reason: String(body.reason || '').trim() || null,
                    evidence_photos: Array.isArray(body.evidencePhotos) ? body.evidencePhotos : [],
                    company_approval_status: needsCompanyApproval ? 'pending' : 'not_required',
                    customer_approval_status: 'pending',
                }])
                .select('*')
                .single();

            if (revErr) throw revErr;

            const nextJobStatus = needsCompanyApproval
                ? 'awaiting_company_approval'
                : (revisionType === 'addon' ? 'work_in_progress' : 'quotation_sent');

            await supabase.from('jobs').update({ status: nextJobStatus, updated_at: nowIso }).eq('id', jobId);

            if (needsCompanyApproval) {
                await safeSupabaseCall(supabase.from('app_notifications').insert({
                    recipient_type: 'admin',
                    recipient_id: 'admin',
                    title: `Off-Rate-Card Quote Approval · Job #${job.job_number || ''}`,
                    message: `${partner.name} submitted custom spare part(s) totalling ₹${finalSubtotal.toLocaleString('en-IN')}. Review & approve before Cx OTP sends.`,
                    link: `/admin?tab=jobs&jobId=${encodeURIComponent(jobId)}`,
                    is_read: false,
                }));
            } else {
                const customerPhone = job.customer_phone || job.customer?.mobile || job.customer?.phone || '';
                const otpPurpose = revisionType === 'addon' ? 'approve_addon' : 'approve_quote';
                await issueJobOtp({
                    supabase,
                    jobId,
                    jobNumber: job.job_number || '',
                    customerId: job.customer_id || job.customer?.id || null,
                    purpose: otpPurpose,
                    phone: customerPhone,
                    payloadSnapshot: {
                        revision_id: savedRevision.id,
                        quotation_id: savedQuote.id,
                        quote_number: savedQuote.quote_number,
                        additional_amount: additionalAmount,
                        total_amount: finalSubtotal,
                    },
                }).catch(() => {});
            }

            await safeSupabaseCall(supabase.from('job_interactions').insert({
                job_id: jobId,
                type: revisionType === 'addon' ? 'addon-quote-created' : 'quotation-created',
                message: `Partner created Quote v${nextVersion} (${savedQuote.quote_number}) for ₹${finalSubtotal.toLocaleString('en-IN')}${needsCompanyApproval ? ' — Held for Company Approval' : ' — Sent to Customer for OTP'}`,
                user_name: partner.name,
                metadata: { revision_id: savedRevision.id, quotation_id: savedQuote.id, needs_company_approval: needsCompanyApproval },
            }));

            return NextResponse.json({
                success: true,
                quotation: savedQuote,
                revision: savedRevision,
                needsCompanyApproval,
                nextStatus: nextJobStatus,
            });
        }

        // 5. Verify Quote or Add-On Customer OTP
        if (action === 'verify_quote_otp' || action === 'verify_addon_otp') {
            const revisionId = body.revisionId;
            const purpose = action === 'verify_addon_otp' ? 'approve_addon' : 'approve_quote';

            const { data: rev } = revisionId
                ? await supabase.from('quote_revisions').select('*').eq('id', revisionId).eq('job_id', jobId).single()
                : await supabase.from('quote_revisions').select('*').eq('job_id', jobId).order('version', { ascending: false }).limit(1).maybeSingle();

            if (!rev) {
                return NextResponse.json({ success: false, error: 'Quotation revision not found' }, { status: 404 });
            }
            if (rev.company_approval_status === 'pending') {
                return NextResponse.json({ success: false, error: 'Waiting for Company approval on off-rate-card part before customer confirmation.' }, { status: 400 });
            }
            if (rev.company_approval_status === 'rejected') {
                return NextResponse.json({ success: false, error: 'This quotation was rejected by Company. Create a revised quote.' }, { status: 400 });
            }

            if (gates.requireQuoteOtp) {
                const ver = await verifyJobOtp({
                    supabase,
                    jobId,
                    purpose,
                    code: body.otpCode,
                    expectedSnapshot: { total_amount: Number(rev.subtotal) },
                    technicianId: partner.id,
                    technicianName: partner.name,
                });
                if (!ver.valid) {
                    return NextResponse.json({ success: false, error: ver.error }, { status: ver.status || 400 });
                }
            }

            await supabase
                .from('quote_revisions')
                .update({
                    customer_approval_status: 'approved',
                    customer_approved_at: nowIso,
                    customer_approval_channel: gates.requireQuoteOtp ? 'sms_otp' : 'partner_confirmed',
                })
                .eq('id', rev.id);

            if (rev.quotation_id) {
                await supabase.from('quotations').update({ status: 'approved', updated_at: nowIso }).eq('id', rev.quotation_id);
            }

            const { data: updatedJob } = await supabase
                .from('jobs')
                .update({
                    status: 'work_in_progress',
                    quotation_approved_at: job.quotation_approved_at || nowIso,
                    started_at: job.started_at || nowIso,
                    updated_at: nowIso,
                })
                .eq('id', jobId)
                .select('*')
                .single();

            return NextResponse.json({ success: true, job: updatedJob, approvedRevision: rev });
        }

        // 6. Decline Pending Mid-Job Add-On (cleanly reverts to v1 approved scope)
        if (action === 'decline_addon') {
            const { data: rev } = await supabase
                .from('quote_revisions')
                .select('*')
                .eq('id', body.revisionId)
                .eq('job_id', jobId)
                .single();

            if (rev) {
                await supabase
                    .from('quote_revisions')
                    .update({ customer_approval_status: 'declined' })
                    .eq('id', rev.id);
            }
            return NextResponse.json({ success: true, revertedToApprovedV1: true });
        }

        // 7. Schedule Multi-Visit / Visit 2 (`parts_ordered`) with Customer Confirmation OTP
        if (action === 'request_visit2') {
            const partNote = String(body.repairNote || '').trim();
            const partPhotos = Array.isArray(body.partPhotos) ? body.partPhotos : [];
            const visit2Date = body.visit2Date;
            const visit2Slot = body.visit2Slot;

            if (!partNote || partPhotos.length === 0 || !visit2Date || !visit2Slot) {
                return NextResponse.json({ success: false, error: 'Repair note, part photo(s), and Visit 2 date/slot are required.' }, { status: 400 });
            }

            if (gates.requireVisit2CustomerConfirmation) {
                const ver = await verifyJobOtp({
                    supabase,
                    jobId,
                    purpose: 'confirm_visit2',
                    code: body.otpCode,
                    technicianId: partner.id,
                    technicianName: partner.name,
                });
                if (!ver.valid) {
                    return NextResponse.json({ success: false, error: ver.error }, { status: ver.status || 400 });
                }
            }

            const { data: updatedJob } = await supabase
                .from('jobs')
                .update({
                    status: 'parts_ordered',
                    repair_note_added_at: nowIso,
                    visit2_scheduled_date: visit2Date,
                    visit2_scheduled_slot: visit2Slot,
                    visit2_confirmed_at: nowIso,
                    updated_at: nowIso,
                })
                .eq('id', jobId)
                .select('*')
                .single();

            await safeSupabaseCall(supabase.from('job_interactions').insert({
                job_id: jobId,
                type: 'repair-note-added',
                message: `Parts sourcing scheduled for Visit 2 (${visit2Date} · ${visit2Slot}): ${partNote}`,
                user_name: partner.name,
                metadata: { attachments: partPhotos, visit2_date: visit2Date, visit2_slot: visit2Slot, technician_id: partner.id },
            }));

            return NextResponse.json({ success: true, job: updatedJob });
        }

        // 8. Upload After Photos
        if (action === 'upload_after_photos') {
            const afterPhotos = Array.isArray(body.afterPhotos) ? body.afterPhotos : [];
            if (afterPhotos.length === 0) {
                return NextResponse.json({ success: false, error: 'At least 1 after photo is required.' }, { status: 400 });
            }
            await safeSupabaseCall(supabase.from('job_interactions').insert({
                job_id: jobId,
                type: 'after-photos-uploaded',
                message: `After Photos uploaded${body.afterNote ? ` · ${body.afterNote}` : ''}`,
                user_name: partner.name,
                metadata: { attachments: afterPhotos, note: body.afterNote || '', technician_id: partner.id },
            }));

            return NextResponse.json({ success: true, count: afterPhotos.length });
        }

        // 9. Force Clean Inspection / Visiting Fee Invoice + Reason Code on Denial
        if (action === 'prepare_inspection_invoice') {
            const reason = String(body.reason || '').trim();
            if (!reason) {
                return NextResponse.json({ success: false, error: 'Select a valid denial / inspection reason code.' }, { status: 400 });
            }

            let verifiedOverride = false;
            if (gates.forceInspectionInvoiceOnDenial || body.zeroFeeOverride) {
                const ver = await verifyJobOtp({
                    supabase,
                    jobId,
                    purpose: 'inspection_close',
                    code: body.otpCode,
                    technicianId: partner.id,
                    technicianName: partner.name,
                });
                if (!ver.valid) {
                    return NextResponse.json({ success: false, error: ver.error }, { status: ver.status || 400 });
                }
                verifiedOverride = Boolean(ver.isAdminOverride);
            }

            if (body.zeroFeeOverride && !verifiedOverride) {
                return NextResponse.json({
                    success: false,
                    error: 'Zero-fee inspection closure requires an Admin Override Code verified by Sorted Support.',
                }, { status: 403 });
            }

            const feeAmount = (body.zeroFeeOverride && verifiedOverride)
                ? 0
                : resolveJobInspectionFee(settings.finance, job.category || job.appliance || '');

            await supabase
                .from('jobs')
                .update({
                    inspection_reason: reason,
                    updated_at: nowIso,
                })
                .eq('id', jobId);

            if (feeAmount <= 0) {
                // Zero fee only allowed if Admin Override verified
                const inv = await createPartnerSalesInvoice(supabase, {
                    job,
                    partner,
                    items: [{
                        id: 'inspection-waived',
                        description: `Inspection Visit — Zero Fee (Reason: ${reason})`,
                        qty: 1,
                        rate: 0,
                        total: 0,
                        isCharge: true,
                    }],
                    notes: `Inspection zero-fee closure (${reason})`,
                    paidAmount: 0,
                });
                return NextResponse.json({ success: true, invoice: inv, feeAmount: 0 });
            }

            const inv = await createPartnerSalesInvoice(supabase, {
                job,
                partner,
                items: [{
                    id: 'inspection-fee',
                    description: `Appliance Inspection / Visiting Charge (${reason})`,
                    qty: 1,
                    rate: feeAmount,
                    total: feeAmount,
                    isCharge: true,
                }],
                notes: `Standalone Inspection Invoice · Reason: ${reason}`,
                paidAmount: 0,
            });

            return NextResponse.json({ success: true, invoice: inv, feeAmount });
        }

        // 10. Generate Final Sales Invoice from Latest Approved Quote Revision
        if (action === 'generate_final_invoice') {
            const { data: revisions } = await supabase
                .from('quote_revisions')
                .select('*')
                .eq('job_id', jobId)
                .eq('customer_approval_status', 'approved')
                .order('version', { ascending: false })
                .limit(1);

            const activeRevision = revisions?.[0];
            if (!activeRevision) {
                return NextResponse.json({ success: false, error: 'An OTP-approved customer quotation is required before generating the final invoice.' }, { status: 400 });
            }

            const { data: existingReceipts } = await supabase
                .from('receipt_vouchers')
                .select('amount')
                .eq('job_id', jobId);

            const alreadyPaid = (existingReceipts || []).reduce((s, r) => s + (Number(r.amount) || 0), 0);

            const inv = await createPartnerSalesInvoice(supabase, {
                job,
                partner,
                items: activeRevision.items || [],
                notes: `Final Invoice from Approved Quote v${activeRevision.version}`,
                paidAmount: alreadyPaid,
            });

            return NextResponse.json({ success: true, invoice: inv });
        }

        // 11. Final Close Call (End-OTP Verification + 90-Day Warranty Set + Settlement Hook)
        if (action === 'close_job_final') {
            const isInspectionOnly = Boolean(body.isInspectionOnly);
            if (gates.requireEndOtp) {
                const ver = await verifyJobOtp({
                    supabase,
                    jobId,
                    purpose: 'end_job',
                    code: body.otpCode,
                    technicianId: partner.id,
                    technicianName: partner.name,
                });
                if (!ver.valid) {
                    return NextResponse.json({ success: false, error: ver.error }, { status: ver.status || 400 });
                }
            }

            const { data: invoices } = await supabase
                .from('sales_invoices')
                .select('*')
                .eq('job_id', jobId)
                .neq('status', 'cancelled')
                .order('created_at', { ascending: false })
                .limit(1);

            const finalInvoice = invoices?.[0] || null;
            const totalAmt = Number(finalInvoice?.total_amount || 0);
            const paidAmt = Number(finalInvoice?.paid_amount || 0);

            if (finalInvoice && totalAmt > 0 && paidAmt < totalAmt - 0.01) {
                return NextResponse.json({
                    success: false,
                    error: `Pending payment ₹${(totalAmt - paidAmt).toLocaleString('en-IN')} must be collected before closing the job.`,
                }, { status: 400 });
            }

            // Compute 90-day warranty ONLY for Repair jobs that completed with actual repair (not Inspection Denial, not Service, not Install)
            const resolvedJobType = String(body.jobType || job.job_type || 'repair').toLowerCase();
            let warrantyDays = 0;
            let warrantyExpiresAt = null;
            if (!isInspectionOnly && resolvedJobType === 'repair') {
                warrantyDays = Number(settings.warranty?.repairWarrantyDays ?? 90);
                if (warrantyDays > 0) {
                    warrantyExpiresAt = new Date(Date.now() + warrantyDays * 86400000).toISOString();
                }
            }

            const settlement = await settlePartnerJobOnClosure(supabase, {
                job,
                partner,
                invoiceSubtotal: Number(finalInvoice?.subtotal ?? finalInvoice?.total_amount ?? 0),
                isInspectionOnly,
            });

            const { data: closedJob } = await supabase
                .from('jobs')
                .update({
                    status: 'closed',
                    completed_at: nowIso,
                    job_type: resolvedJobType,
                    warranty_days: warrantyDays,
                    warranty_expires_at: warrantyExpiresAt,
                    amount: totalAmt || job.amount || 0,
                    notes: body.closureNotes || job.notes || null,
                    updated_at: nowIso,
                })
                .eq('id', jobId)
                .select('*')
                .single();

            await safeSupabaseCall(supabase.from('job_interactions').insert({
                job_id: jobId,
                type: 'job-closed',
                message: isInspectionOnly
                    ? `Job closed on Inspection Fee (${job.inspection_reason || 'Denied'})`
                    : `Job completed & closed cleanly${warrantyDays > 0 ? ` · ${warrantyDays}-day Repair Warranty active` : ' · No Warranty'}`,
                user_name: partner.name,
                metadata: {
                    closure_notes: body.closureNotes || '',
                    poc: body.poc || '',
                    feedback_given: body.feedbackGiven || null,
                    warranty_days: warrantyDays,
                    settlement,
                },
            }));

            return NextResponse.json({
                success: true,
                job: closedJob,
                warrantyDays,
                warrantyExpiresAt,
                settlement,
            });
        }

        return NextResponse.json({ success: false, error: `Unsupported action: ${action}` }, { status: 400 });
    } catch (error) {
        console.error('[PUT /api/partner/jobs/[id]]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
