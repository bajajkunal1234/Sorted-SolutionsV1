import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { authenticatePartnerRequest } from '@/lib/partnerAuth';
import { PARTNER_SETTINGS_KEY, mergePartnerSettings } from '@/lib/partnerConfig';
import { createPartnerSalesInvoice, recordPartnerPaymentCollection } from '@/lib/partnerSettlementEngine';

export const dynamic = 'force-dynamic';

export async function POST(request, { params }) {
    try {
        const supabase = createServerSupabase();
        const { id: jobId } = await params;
        const body = await request.json();
        const {
            technicianId,
            amount,
            paymentMode = 'Cash',
            amountLabel = 'full', // 'advance' | 'final' | 'inspection' | 'full'
            screenshotUrl = null,
            notes = '',
        } = body;

        const authResult = await authenticatePartnerRequest(supabase, request, technicianId);
        if (authResult.error) {
            return NextResponse.json({ success: false, error: authResult.error }, { status: authResult.status });
        }
        const { partner } = authResult;

        const [{ data: job, error: jobErr }, { data: settingsRow }] = await Promise.all([
            supabase.from('jobs').select('*, customer:accounts(*), sales_invoices(*)').eq('id', jobId).single(),
            supabase.from('website_settings').select('value').eq('key', PARTNER_SETTINGS_KEY).maybeSingle(),
        ]);

        if (jobErr || !job) {
            return NextResponse.json({ success: false, error: 'Job not found' }, { status: 404 });
        }
        if (String(job.technician_id) !== String(partner.id)) {
            return NextResponse.json({ success: false, error: 'You are not assigned to this job' }, { status: 403 });
        }

        const settings = mergePartnerSettings(settingsRow?.value || {});
        const numAmount = Math.round((Number(amount) || 0) * 100) / 100;
        if (numAmount <= 0) {
            return NextResponse.json({ success: false, error: 'Payment amount must be greater than ₹0' }, { status: 400 });
        }

        const { data: existingReceipts } = await supabase
            .from('receipt_vouchers')
            .select('amount')
            .eq('job_id', jobId);
        const alreadyPaid = (existingReceipts || []).reduce((s, r) => s + (Number(r.amount) || 0), 0);

        // Enforce Advance Collection Cap strictly after Customer Quote OTP approval
        if (amountLabel === 'advance') {
            const { data: approvedRev } = await supabase
                .from('quote_revisions')
                .select('id, subtotal, customer_approval_status')
                .eq('job_id', jobId)
                .eq('customer_approval_status', 'approved')
                .order('version', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (!approvedRev) {
                return NextResponse.json({
                    success: false,
                    error: 'Advance payment can only be collected after the Customer approves the Quotation via OTP.',
                }, { status: 400 });
            }

            const capPct = Number(settings.finance?.maxAdvanceCapPercent ?? 50);
            const maxAllowedAdvance = Math.round(((Number(approvedRev.subtotal) || 0) * capPct) / 100 * 100) / 100;
            if (alreadyPaid + numAmount > maxAllowedAdvance + 0.01) {
                return NextResponse.json({
                    success: false,
                    error: `Advance cap exceeded (${capPct}% max = ₹${maxAllowedAdvance.toLocaleString('en-IN')}). Remaining advance limit: ₹${Math.max(0, maxAllowedAdvance - alreadyPaid).toLocaleString('en-IN')}.`,
                }, { status: 400 });
            }

            const res = await recordPartnerPaymentCollection(supabase, {
                job,
                partner,
                invoice: null,
                amount: numAmount,
                paymentMode,
                amountLabel: 'advance',
                screenshotUrl,
                notes,
            });

            return NextResponse.json({
                success: true,
                receipt: res.receipt,
                walletBalance: res.walletResult?.nextBalance ?? partner.wallet_balance,
            });
        }

        // For final / full / inspection payments, ensure Sales Invoice exists from approved quote or inspection
        let activeInvoice = (job.sales_invoices || []).find(inv => inv.status !== 'cancelled') || null;
        if (!activeInvoice) {
            const { data: approvedRev } = await supabase
                .from('quote_revisions')
                .select('*')
                .eq('job_id', jobId)
                .eq('customer_approval_status', 'approved')
                .order('version', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (!approvedRev) {
                return NextResponse.json({
                    success: false,
                    error: 'No approved quotation or inspection invoice found for this payment.',
                }, { status: 400 });
            }

            activeInvoice = await createPartnerSalesInvoice(supabase, {
                job,
                partner,
                items: approvedRev.items || [],
                notes: `Final Invoice from Approved Quote v${approvedRev.version}`,
                paidAmount: alreadyPaid,
            });
        }

        const pendingInvoiceDue = Math.max(0, Math.round(((Number(activeInvoice.total_amount) || 0) - alreadyPaid) * 100) / 100);
        if (pendingInvoiceDue > 0 && numAmount > pendingInvoiceDue + 1) {
            return NextResponse.json({
                success: false,
                error: `Collected amount ₹${numAmount.toLocaleString('en-IN')} exceeds pending invoice due ₹${pendingInvoiceDue.toLocaleString('en-IN')}.`,
            }, { status: 400 });
        }

        const result = await recordPartnerPaymentCollection(supabase, {
            job,
            partner,
            invoice: activeInvoice,
            amount: numAmount,
            paymentMode,
            amountLabel,
            screenshotUrl,
            notes,
        });

        const maxNeg = Number(settings.finance?.maxNegativeWalletBalance ?? -1000);
        const walletBalance = result.walletResult?.nextBalance ?? Number(partner.wallet_balance || 0);

        return NextResponse.json({
            success: true,
            receipt: result.receipt,
            invoice: activeInvoice,
            walletBalance,
            belowNegativeLimit: walletBalance < maxNeg,
        });
    } catch (error) {
        console.error('[POST /api/partner/jobs/[id]/collect-payment]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
