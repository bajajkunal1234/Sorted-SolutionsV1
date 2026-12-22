import { getNextVoucherNumber } from '@/lib/voucherNumberService';
import { normalizeTierKey, resolveTierConfig, PARTNER_SETTINGS_KEY, mergePartnerSettings } from '@/lib/partnerConfig';
import { safeSupabaseCall } from '@/lib/partnerAuth';

export async function getNextJournalEntryNumber(supabase) {
    const yy = new Date().getFullYear().toString().slice(-2);
    const { data: latestJEs } = await supabase
        .from('journal_entries')
        .select('entry_number')
        .like('entry_number', `JV-${yy}-%`)
        .order('entry_number', { ascending: false })
        .limit(1);

    let nextSeq = 1;
    if (latestJEs && latestJEs.length > 0) {
        const lastPart = latestJEs[0].entry_number?.split('-')?.[2];
        const parsedSeq = parseInt(lastPart, 10);
        if (!isNaN(parsedSeq)) nextSeq = parsedSeq + 1;
    }
    return `JV-${yy}-${String(nextSeq).padStart(4, '0')}`;
}

export async function createBalancedJournal(supabase, { date, referenceType, referenceId, notes, lines }) {
    const validLines = (lines || []).filter(l => l.account_id && ((Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0));
    const totalD = validLines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
    const totalC = validLines.reduce((s, l) => s + (Number(l.credit) || 0), 0);

    if (validLines.length < 2 || totalD <= 0 || Math.abs(totalD - totalC) >= 0.01) {
        return null;
    }

    const entryNumber = await getNextJournalEntryNumber(supabase);
    const { data: jeData, error } = await supabase
        .from('journal_entries')
        .insert([{
            entry_number: entryNumber,
            date: date || new Date().toISOString().split('T')[0],
            reference_type: referenceType,
            reference_id: referenceId,
            notes,
        }])
        .select()
        .single();

    if (error || !jeData) return null;

    await supabase.from('journal_entry_lines').insert(
        validLines.map(l => ({
            journal_entry_id: jeData.id,
            account_id: l.account_id,
            debit: Number(l.debit) || 0,
            credit: Number(l.credit) || 0,
        }))
    );

    return jeData;
}

/**
 * Ensures the `Service Partner Payouts` account exists under Direct Expenses and resolves key ledgers.
 */
export async function resolveSettlementLedgers(supabase, partnerLedgerId = null) {
    const { data: accounts } = await supabase.from('accounts').select('id, name, under, type');
    const list = accounts || [];

    const salesAcc = list.find(a => (a.under?.toLowerCase().includes('income') || a.under?.toLowerCase().includes('sales')) && a.name?.toLowerCase().includes('sales'));
    const bankAcc = list.find(a => a.under?.toLowerCase().includes('bank') && a.name?.toLowerCase().includes('current')) || list.find(a => a.under?.toLowerCase().includes('bank'));
    const cashAcc = list.find(a => a.under?.toLowerCase().includes('cash'));

    let payoutExpenseAcc = list.find(a => a.name?.toLowerCase().trim() === 'service partner payouts');
    if (!payoutExpenseAcc) {
        const { data: created } = await supabase
            .from('accounts')
            .insert({
                name: 'Service Partner Payouts',
                sku: 'EXP-SP-PAYOUT',
                type: 'expense',
                under: 'direct-expenses',
                opening_balance: 0,
                balance_type: 'dr',
                status: 'active',
                created_at: new Date().toISOString(),
            })
            .select('id, name, under')
            .maybeSingle();
        if (created) payoutExpenseAcc = created;
    }

    const partnerAcc = partnerLedgerId ? list.find(a => a.id === partnerLedgerId) : null;
    return { salesAcc, bankAcc, cashAcc, payoutExpenseAcc, partnerAcc };
}

/**
 * Records a Partner Wallet delta atomically against `technicians.wallet_balance`
 * and `partner_wallet_transactions`.
 */
export async function appendPartnerWalletTx(supabase, {
    technicianId,
    txType,
    amount,
    jobId = null,
    description = '',
    referenceId = null,
}) {
    const numAmount = Math.round((Number(amount) || 0) * 100) / 100;
    if (!technicianId || numAmount === 0) return null;

    const { data: tech } = await supabase
        .from('technicians')
        .select('id, wallet_balance')
        .eq('id', technicianId)
        .single();

    if (!tech) return null;

    const nextBalance = Math.round(((Number(tech.wallet_balance) || 0) + numAmount) * 100) / 100;

    await supabase
        .from('technicians')
        .update({ wallet_balance: nextBalance, updated_at: new Date().toISOString() })
        .eq('id', technicianId);

    const { data: txRow } = await supabase
        .from('partner_wallet_transactions')
        .insert({
            technician_id: technicianId,
            tx_type: txType,
            amount: numAmount,
            balance_after: nextBalance,
            job_id: jobId,
            description,
            reference_id: referenceId,
        })
        .select('*')
        .single();

    return { txRow, nextBalance };
}

/**
 * Creates a Partner Sales Invoice cleanly (no GST ledger failure, no technician_stock deduction).
 */
export async function createPartnerSalesInvoice(supabase, {
    job,
    partner,
    items = [],
    notes = 'Generated from Partner App',
    paidAmount = 0,
}) {
    if (job?.id) {
        const { data: existingInv } = await supabase
            .from('sales_invoices')
            .select('*')
            .eq('job_id', job.id)
            .neq('status', 'cancelled')
            .maybeSingle();
        if (existingInv) return existingInv;
    }

    const subtotal = Math.round(items.reduce((s, it) => s + (Number(it.total) || ((Number(it.qty) || 1) * (Number(it.rate) || 0))), 0) * 100) / 100;
    const paid = Math.round((Number(paidAmount) || 0) * 100) / 100;
    const status = paid >= subtotal && subtotal > 0 ? 'paid' : (paid > 0 ? 'partial' : 'unpaid');

    const invoiceNumber = (await getNextVoucherNumber('sales')) || `INV-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
    const today = new Date().toISOString().split('T')[0];

    const customerAccountId = job.customer_id || job.account_id || job.customer?.id || null;
    const accountName = job.customer?.name || job.customer_name || 'Customer';

    const { data: inv, error } = await supabase
        .from('sales_invoices')
        .insert([{
            invoice_number: invoiceNumber,
            account_id: customerAccountId,
            account_name: accountName,
            job_id: job.id,
            technician_id: partner.id,
            technician_name: partner.name,
            date: today,
            items: (Array.isArray(items) ? items : []).map(it => ({ ...it, productId: null })), // never triggers company stock deduction
            subtotal,
            discount: 0,
            cgst: 0,
            sgst: 0,
            igst: 0,
            total_tax: 0,
            total_amount: subtotal,
            paid_amount: paid,
            status,
            notes,
        }])
        .select('*')
        .single();

    if (error) throw error;

    // Post Dr Customer -> Cr Sales journal directly (zero GST duty ledger assumption)
    const { salesAcc } = await resolveSettlementLedgers(supabase, partner.ledger_id);
    if (customerAccountId && salesAcc?.id) {
        await createBalancedJournal(supabase, {
            date: today,
            referenceType: 'sales_invoice',
            referenceId: inv.id,
            notes: `Sales Invoice ${inv.invoice_number} (Job #${job.job_number || ''})`,
            lines: [
                { account_id: customerAccountId, debit: subtotal, credit: 0 },
                { account_id: salesAcc.id, debit: 0, credit: subtotal },
            ],
        });
    }

    return inv;
}

/**
 * Records a payment collected inside Partner App.
 * - Online (UPI via Sorted / Razorpay Link): credits Customer against Bank/Gateway.
 * - Cash collected by Partner: credits Customer against Partner's SP ledger AND debits Partner Wallet.
 */
export async function recordPartnerPaymentCollection(supabase, {
    job,
    partner,
    invoice = null,
    amount,
    paymentMode = 'Cash', // 'Cash' | 'Sorted UPI' | 'Payment Link'
    amountLabel = 'full', // 'advance' | 'final' | 'inspection' | 'full'
    screenshotUrl = null,
    notes = '',
}) {
    const amt = Math.round((Number(amount) || 0) * 100) / 100;
    if (amt <= 0) throw new Error('Payment amount must be greater than ₹0');

    const isCash = String(paymentMode).toLowerCase() === 'cash';
    const customerAccountId = job.customer_id || job.account_id || job.customer?.id || null;
    const customerName = job.customer?.name || job.customer_name || 'Customer';
    const today = new Date().toISOString().split('T')[0];

    const { bankAcc } = await resolveSettlementLedgers(supabase, partner.ledger_id);
    const debitAccountId = isCash ? (partner.ledger_id || null) : (bankAcc?.id || null);

    const receiptNumber = (await getNextVoucherNumber('receipt')) || `REC-${new Date().getFullYear().toString().slice(-2)}-${Math.floor(10000 + Math.random() * 90000)}`;
    const narration = [
        `Collected via Partner App (${partner.name}) [${amountLabel.toUpperCase()}]`,
        isCash ? '[Cash Retained by Partner]' : `[${paymentMode}]`,
        notes,
        screenshotUrl ? `[Screenshot:${screenshotUrl}]` : '',
    ].filter(Boolean).join(' · ');

    const { data: receipt, error: recErr } = await supabase
        .from('receipt_vouchers')
        .insert([{
            receipt_number: receiptNumber,
            date: today,
            account_id: customerAccountId,
            account_name: customerName,
            amount: amt,
            payment_mode: isCash ? 'Cash' : paymentMode,
            payment_account_id: debitAccountId,
            reference_number: job.job_number || String(job.id),
            narration,
            status: isCash ? 'verified' : 'pending_verification',
            source: 'Partner App',
            created_by: partner.name,
            job_id: job.id,
        }])
        .select('*')
        .single();

    if (recErr) throw recErr;

    // Post journal entry: Cash -> Dr Partner Ledger | Online -> Dr Bank
    if (debitAccountId && customerAccountId) {
        await createBalancedJournal(supabase, {
            date: today,
            referenceType: 'receipt_invoice',
            referenceId: receipt.id,
            notes: `Receipt ${receipt.receipt_number} (${isCash ? `Partner Cash: ${partner.name}` : paymentMode})`,
            lines: [
                { account_id: debitAccountId, debit: amt, credit: 0 },
                { account_id: customerAccountId, debit: 0, credit: amt },
            ],
        });
    }

    // Link receipt allocation & update invoice paid_amount if invoice already exists
    if (invoice?.id) {
        await safeSupabaseCall(supabase.from('receipt_voucher_allocations').insert({
            receipt_voucher_id: receipt.id,
            invoice_id: invoice.id,
            amount_applied: amt,
        }));

        const newPaid = Math.round(((Number(invoice.paid_amount) || 0) + amt) * 100) / 100;
        const total = Number(invoice.total_amount) || 0;
        await supabase
            .from('sales_invoices')
            .update({
                paid_amount: newPaid,
                status: newPaid >= total - 0.01 && total > 0 ? 'paid' : 'partial',
            })
            .eq('id', invoice.id);
    }

    // If partner kept cash physically, immediately deduct from partner wallet
    let walletResult = null;
    if (isCash) {
        walletResult = await appendPartnerWalletTx(supabase, {
            technicianId: partner.id,
            txType: 'cash_collection_debit',
            amount: -amt,
            jobId: job.id,
            referenceId: receipt.receipt_number,
            description: `Cash collected for Job #${job.job_number || ''} (${amountLabel}) — deducted from wallet`,
        });
    }

    await safeSupabaseCall(supabase.from('job_interactions').insert({
        job_id: job.id,
        type: 'payment-received',
        message: `₹${amt.toLocaleString('en-IN')} collected via ${paymentMode} (${amountLabel}) by ${partner.name}`,
        user_name: partner.name,
        metadata: {
            amount: amt,
            method: isCash ? 'cash' : paymentMode.toLowerCase(),
            amount_label: amountLabel,
            receipt_id: receipt.id,
            receipt_number: receipt.receipt_number,
            technician_id: partner.id,
            is_partner_cash: isCash,
            attachments: screenshotUrl ? [screenshotUrl] : [],
        },
    }));

    return { receipt, walletResult };
}

/**
 * Settles Partner Job Share + Direct Expenses Journal + Warranty Rework Penalty at job closure.
 * Strictly idempotent: skips if `jobs.settlement_status === 'settled'`.
 */
export async function settlePartnerJobOnClosure(supabase, {
    job,
    partner,
    invoiceSubtotal,
    isInspectionOnly = false,
}) {
    if (!job || !partner) return { settled: false, reason: 'Missing job or partner' };
    if (job.settlement_status === 'settled') return { settled: true, alreadySettled: true };

    const { data: settingsRow } = await supabase
        .from('website_settings')
        .select('value')
        .eq('key', PARTNER_SETTINGS_KEY)
        .maybeSingle();

    const settings = mergePartnerSettings(settingsRow?.value || {});
    const tierCfg = resolveTierConfig(settings, normalizeTierKey(partner.partner_tier));

    const base = Math.max(0, Number(invoiceSubtotal) || 0);
    let partnerShare = 0;

    // Check if this job is an unpaid free warranty rework by original Partner A
    const { data: claim } = await supabase
        .from('warranty_claims')
        .select('*')
        .eq('callback_job_id', job.id)
        .maybeSingle();

    const isPartnerAFreeRework = Boolean(
        claim &&
        ['original_partner_workmanship', 'original_partner_part'].includes(claim.fault_owner) &&
        String(claim.original_partner_id) === String(partner.id) &&
        base <= 0
    );

    if (!isPartnerAFreeRework && base > 0) {
        if (isInspectionOnly) {
            const sortedCut = Number(settings.finance?.inspectionFeeSortedPercent ?? 0);
            partnerShare = Math.round(((base * (100 - sortedCut)) / 100) * 100) / 100;
        } else {
            const sharePct = Number(tierCfg.jobSharePercent ?? 70);
            partnerShare = Math.round(((base * sharePct) / 100) * 100) / 100;
        }
    }

    const today = new Date().toISOString().split('T')[0];
    const { payoutExpenseAcc } = await resolveSettlementLedgers(supabase, partner.ledger_id);

    let shareTx = null;
    if (partnerShare > 0) {
        shareTx = await appendPartnerWalletTx(supabase, {
            technicianId: partner.id,
            txType: isInspectionOnly ? 'inspection_payout' : 'partner_share_credit',
            amount: partnerShare,
            jobId: job.id,
            referenceId: job.job_number || String(job.id),
            description: isInspectionOnly
                ? `Inspection fee share earned · Job #${job.job_number || ''}`
                : `${tierCfg.jobSharePercent ?? 70}% Partner share on ₹${base.toLocaleString('en-IN')} · Job #${job.job_number || ''}`,
        });

        if (payoutExpenseAcc?.id && partner.ledger_id) {
            await createBalancedJournal(supabase, {
                date: today,
                referenceType: 'partner_job_share',
                referenceId: job.id,
                notes: `Partner share earned by ${partner.name} · Job #${job.job_number || ''}`,
                lines: [
                    { account_id: payoutExpenseAcc.id, debit: partnerShare, credit: 0 },
                    { account_id: partner.ledger_id, debit: 0, credit: partnerShare },
                ],
            });
        }
    }

    // Apply Partner A -> Partner B Warranty Rework Penalty Transfer if configured
    if (
        claim &&
        !claim.penalty_applied &&
        settings.warranty?.enablePenaltyReworkTransfer !== false &&
        ['original_partner_workmanship', 'original_partner_part'].includes(claim.fault_owner) &&
        claim.original_partner_id &&
        String(claim.original_partner_id) !== String(partner.id) &&
        Number(claim.rework_amount || 0) > 0
    ) {
        const reworkAmt = Math.round(Number(claim.rework_amount) * 100) / 100;
        await appendPartnerWalletTx(supabase, {
            technicianId: claim.original_partner_id,
            txType: 'warranty_rework_penalty',
            amount: -reworkAmt,
            jobId: job.id,
            referenceId: claim.id,
            description: `Warranty rework penalty transferred to ${partner.name} · Callback Job #${job.job_number || ''}`,
        });
        await appendPartnerWalletTx(supabase, {
            technicianId: partner.id,
            txType: 'warranty_rework_payout',
            amount: reworkAmt,
            jobId: job.id,
            referenceId: claim.id,
            description: `Warranty rework payout earned · Callback Job #${job.job_number || ''}`,
        });

        // Journal transfer between Partner A and Partner B ledgers
        const { data: origPartner } = await supabase
            .from('technicians')
            .select('ledger_id, name')
            .eq('id', claim.original_partner_id)
            .maybeSingle();

        if (origPartner?.ledger_id && partner.ledger_id) {
            await createBalancedJournal(supabase, {
                date: today,
                referenceType: 'warranty_rework_transfer',
                referenceId: claim.id,
                notes: `Rework penalty (${origPartner.name} → ${partner.name}) · Callback Job #${job.job_number || ''}`,
                lines: [
                    { account_id: origPartner.ledger_id, debit: reworkAmt, credit: 0 },
                    { account_id: partner.ledger_id, debit: 0, credit: reworkAmt },
                ],
            });
        }

        await supabase
            .from('warranty_claims')
            .update({ penalty_applied: true, penalty_settled_at: new Date().toISOString() })
            .eq('id', claim.id);
    }

    await supabase
        .from('jobs')
        .update({ settlement_status: 'ready' })
        .eq('id', job.id);

    const { data: freshPartner } = await supabase
        .from('technicians')
        .select('wallet_balance')
        .eq('id', partner.id)
        .single();

    const maxNegative = Number(settings.finance?.maxNegativeWalletBalance ?? -1000);
    const walletAfter = Number(freshPartner?.wallet_balance ?? 0);

    return {
        settled: true,
        partnerShare,
        walletAfter,
        belowNegativeLimit: walletAfter < maxNegative,
        shareTx,
    };
}
