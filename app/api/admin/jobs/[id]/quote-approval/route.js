import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { issueJobOtp } from '@/lib/smsOtpService';
import { safeSupabaseCall } from '@/lib/partnerAuth';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
    try {
        const supabase = createServerSupabase();
        const { id: jobId } = await params;

        const { data: revisions, error } = await supabase
            .from('quote_revisions')
            .select('*')
            .eq('job_id', jobId)
            .order('version', { ascending: false });

        if (error) throw error;
        return NextResponse.json({ success: true, data: revisions || [] });
    } catch (error) {
        console.error('[GET /api/admin/jobs/[id]/quote-approval]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

export async function POST(request, { params }) {
    try {
        const supabase = createServerSupabase();
        const { id: jobId } = await params;
        const body = await request.json();
        const { revisionId, decision, adjustedRates = {}, reviewNotes = '', reviewedBy = 'Admin' } = body;

        if (!revisionId || !['approve', 'reject'].includes(decision)) {
            return NextResponse.json({ success: false, error: 'revisionId and valid decision (approve/reject) required' }, { status: 400 });
        }

        const [{ data: revision, error: revErr }, { data: job, error: jobErr }] = await Promise.all([
            supabase.from('quote_revisions').select('*').eq('id', revisionId).eq('job_id', jobId).single(),
            supabase.from('jobs').select('*, customer:accounts(id, name, mobile, phone)').eq('id', jobId).single(),
        ]);

        if (revErr || !revision) {
            return NextResponse.json({ success: false, error: 'Quote revision not found' }, { status: 404 });
        }
        if (jobErr || !job) {
            return NextResponse.json({ success: false, error: 'Job not found' }, { status: 404 });
        }

        const nowIso = new Date().toISOString();

        if (decision === 'reject') {
            await supabase
                .from('quote_revisions')
                .update({
                    company_approval_status: 'rejected',
                    company_reviewed_by: reviewedBy,
                    company_reviewed_at: nowIso,
                    company_review_notes: reviewNotes || 'Rejected by Admin',
                })
                .eq('id', revisionId);

            if (revision.quotation_id) {
                await supabase.from('quotations').update({ status: 'rejected' }).eq('id', revision.quotation_id);
            }

            const revertStatus = revision.revision_type === 'addon' ? 'work_in_progress' : 'diagnosing_quoting';
            await supabase.from('jobs').update({ status: revertStatus, updated_at: nowIso }).eq('id', jobId);

            if (job.technician_id) {
                await safeSupabaseCall(supabase.from('app_notifications').insert({
                    recipient_type: 'technician',
                    recipient_id: String(job.technician_id),
                    title: `Custom Quote Rejected · Job #${job.job_number || ''}`,
                    message: reviewNotes || 'Admin rejected off-price-list part request. Please revise quote.',
                    link: '/partner',
                    is_read: false,
                }));
            }

            await safeSupabaseCall(supabase.from('job_interactions').insert({
                job_id: jobId,
                type: 'company-quote-rejected',
                message: `Admin rejected custom quotation v${revision.version}${reviewNotes ? `: ${reviewNotes}` : ''}`,
                user_name: reviewedBy,
                metadata: { revision_id: revisionId, version: revision.version },
            }));

            return NextResponse.json({ success: true, status: 'rejected' });
        }

        // Approve (with optional Admin price adjustments on off-catalog items)
        let wasAdjusted = false;
        const updatedItems = (revision.items || []).map(it => {
            if (!it.isOffCatalog) return it;
            const overrideRate = adjustedRates[it.id];
            if (overrideRate !== undefined && overrideRate !== null && Number(overrideRate) > 0 && Number(overrideRate) !== Number(it.rate)) {
                wasAdjusted = true;
                const qty = Math.max(1, Number(it.qty) || 1);
                const newRate = Number(overrideRate);
                return { ...it, rate: newRate, total: qty * newRate };
            }
            return it;
        });

        const newSubtotal = updatedItems.reduce((s, it) => s + (Number(it.total) || 0), 0);
        const approvalStatus = wasAdjusted ? 'adjusted' : 'approved';
        const priceDelta = newSubtotal - (Number(revision.subtotal) || 0);
        const updatedAdditionalAmount = revision.revision_type === 'addon'
            ? Math.max(0, (Number(revision.additional_amount) || 0) + priceDelta)
            : Number(revision.additional_amount || 0);

        await supabase
            .from('quote_revisions')
            .update({
                items: updatedItems,
                subtotal: newSubtotal,
                additional_amount: updatedAdditionalAmount,
                company_approval_status: approvalStatus,
                company_reviewed_by: reviewedBy,
                company_reviewed_at: nowIso,
                company_review_notes: reviewNotes || null,
            })
            .eq('id', revisionId);

        let quoteNumber = '';
        if (revision.quotation_id) {
            const { data: updatedQuote } = await supabase
                .from('quotations')
                .update({
                    items: updatedItems,
                    subtotal: newSubtotal,
                    total_amount: newSubtotal,
                    status: 'sent',
                    updated_at: nowIso,
                })
                .eq('id', revision.quotation_id)
                .select('quote_number')
                .single();
            quoteNumber = updatedQuote?.quote_number || '';
        }

        const nextJobStatus = revision.revision_type === 'addon' ? 'work_in_progress' : 'quotation_sent';
        await supabase.from('jobs').update({ status: nextJobStatus, updated_at: nowIso }).eq('id', jobId);

        // Fire Customer Approval SMS OTP now that Company has approved the price
        const customerPhone = job.customer_phone || job.customer?.mobile || job.customer?.phone || '';
        const otpPurpose = revision.revision_type === 'addon' ? 'approve_addon' : 'approve_quote';
        await issueJobOtp({
            supabase,
            jobId,
            jobNumber: job.job_number || '',
            customerId: job.customer_id || job.customer?.id || null,
            purpose: otpPurpose,
            phone: customerPhone,
            payloadSnapshot: {
                revision_id: revisionId,
                quotation_id: revision.quotation_id,
                quote_number: quoteNumber,
                additional_amount: revision.revision_type === 'addon' ? Number(revision.additional_amount || 0) : newSubtotal,
                total_amount: newSubtotal,
            },
        }).catch(() => {});

        if (job.technician_id) {
            await safeSupabaseCall(supabase.from('app_notifications').insert({
                recipient_type: 'technician',
                recipient_id: String(job.technician_id),
                title: `Custom Quote Approved · Job #${job.job_number || ''}`,
                message: `Approved at ₹${newSubtotal.toLocaleString('en-IN')}. Approval OTP has been sent to customer.`,
                link: '/partner',
                is_read: false,
            }));
        }

        await safeSupabaseCall(supabase.from('job_interactions').insert({
            job_id: jobId,
            type: 'company-quote-approved',
            message: `Company ${approvalStatus} quotation v${revision.version} at ₹${newSubtotal.toLocaleString('en-IN')} and triggered Customer OTP.${reviewNotes ? ` Note: ${reviewNotes}` : ''}`,
            user_name: reviewedBy,
            metadata: { revision_id: revisionId, subtotal: newSubtotal, was_adjusted: wasAdjusted },
        }));

        return NextResponse.json({
            success: true,
            status: approvalStatus,
            subtotal: newSubtotal,
            otpSent: true,
        });
    } catch (error) {
        console.error('[POST /api/admin/jobs/[id]/quote-approval]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
