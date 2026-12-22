import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { PARTNER_SETTINGS_KEY, mergePartnerSettings, resolveTierConfig, getISTDateYMD } from '@/lib/partnerConfig';
import { getNextVoucherNumber } from '@/lib/voucherNumberService';
import { appendPartnerWalletTx, createBalancedJournal } from '@/lib/partnerSettlementEngine';
import { safeSupabaseCall } from '@/lib/partnerAuth';

export const dynamic = 'force-dynamic';

const WEEKDAY_INDEX = {
    sunday: 0,
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
};

function computeDefaultWeekRange(settlementDay = 'tuesday') {
    const todayYmd = getISTDateYMD();
    const today = new Date(`${todayYmd}T12:00:00Z`);
    const targetDow = WEEKDAY_INDEX[String(settlementDay || 'tuesday').toLowerCase()] ?? 2;
    const currentDow = today.getUTCDay();
    const diffBack = (currentDow - targetDow + 7) % 7;

    const end = new Date(today);
    end.setUTCDate(end.getUTCDate() - diffBack);
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - 6);

    return {
        weekStart: start.toISOString().slice(0, 10),
        weekEnd: end.toISOString().slice(0, 10),
    };
}

/**
 * GET /api/admin/partner-settlements
 * Aggregates weekly payout breakdown, cash deductions, wallet top-ups, ready-to-settle jobs,
 * and historical partner_settlement_batches exclusively for Service Partners (`app_access = 'service_partner'`).
 */
export async function GET(request) {
    try {
        const supabase = createServerSupabase();
        const { searchParams } = new URL(request.url);

        const { data: settingsRow } = await supabase
            .from('website_settings')
            .select('value')
            .eq('key', PARTNER_SETTINGS_KEY)
            .maybeSingle();

        const settings = mergePartnerSettings(settingsRow?.value || {});
        const defaultRange = computeDefaultWeekRange(settings.finance?.weeklySettlementDay);
        const weekStart = searchParams.get('weekStart') || defaultRange.weekStart;
        const weekEnd = searchParams.get('weekEnd') || defaultRange.weekEnd;
        const startIso = `${weekStart}T00:00:00+05:30`;
        const endIso = `${weekEnd}T23:59:59+05:30`;

        const [partnersRes, walletTxRes, readyJobsRes, batchesRes, bankCashRes] = await Promise.all([
            supabase
                .from('technicians')
                .select('id, name, phone, email, ledger_id, partner_tier, wallet_balance, free_leads_remaining, app_access, is_active, is_blocked, bank_account_no, bank_ifsc, bank_name')
                .eq('app_access', 'service_partner')
                .order('name', { ascending: true }),
            supabase
                .from('partner_wallet_transactions')
                .select('*')
                .gte('created_at', startIso)
                .lte('created_at', endIso)
                .order('created_at', { ascending: false }),
            supabase
                .from('jobs')
                .select('id, job_number, technician_id, status, settlement_status, completed_at, amount, partner_share_amount, customer_name, category')
                .eq('status', 'closed')
                .in('settlement_status', ['ready', 'pending'])
                .order('completed_at', { ascending: false }),
            supabase
                .from('partner_settlement_batches')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(50),
            supabase
                .from('accounts')
                .select('id, name, under, type, bank_name, account_number')
                .or('under.ilike.%bank%,under.ilike.%cash%')
                .order('name', { ascending: true }),
        ]);

        const partners = partnersRes.data || [];
        const txs = walletTxRes.data || [];
        const readyJobs = readyJobsRes.data || [];
        const maxNegative = Number(settings.finance?.maxNegativeWalletBalance ?? -1000);

        const summaries = partners.map(p => {
            const tierCfg = resolveTierConfig(settings, p.partner_tier);
            const minWallet = Number(tierCfg.minWalletBalance || 0);
            const pTxs = txs.filter(t => String(t.technician_id) === String(p.id));
            const pReadyJobs = readyJobs.filter(j => String(j.technician_id) === String(p.id));

            let partnerShareEarned = 0;
            let inspectionPayoutsNet = 0;
            let cashCollectedDeducted = 0;
            let leadFeesNet = 0;
            let warrantyAdjustmentsNet = 0;
            let walletTopupsNet = 0;

            for (const tx of pTxs) {
                const amt = Number(tx.amount) || 0;
                switch (tx.tx_type) {
                    case 'partner_share_credit':
                        partnerShareEarned += amt;
                        break;
                    case 'inspection_payout':
                        inspectionPayoutsNet += amt;
                        break;
                    case 'cash_collection_debit':
                        cashCollectedDeducted += Math.abs(amt);
                        break;
                    case 'lead_fee_debit':
                    case 'lead_fee_refund':
                        leadFeesNet += amt;
                        break;
                    case 'warranty_rework_payout':
                    case 'warranty_rework_penalty':
                        warrantyAdjustmentsNet += amt;
                        break;
                    case 'credit_recharge':
                    case 'adjustment':
                        walletTopupsNet += amt;
                        break;
                    default:
                        break;
                }
            }

            const walletBalance = Number(p.wallet_balance || 0);
            const withdrawableAmount = Math.max(0, Math.round((walletBalance - minWallet) * 100) / 100);
            const grossInvoiceSubtotal = pReadyJobs.reduce((s, j) => s + (Number(j.amount) || 0), 0);

            return {
                partner: p,
                tierLabel: tierCfg.label,
                minWalletRequired: minWallet,
                walletBalance,
                belowNegativeLimit: walletBalance < maxNegative,
                recoveryDue: walletBalance < 0 ? Math.abs(walletBalance) : 0,
                withdrawableAmount,
                readyJobCount: pReadyJobs.length,
                readyJobs: pReadyJobs,
                grossInvoiceSubtotal: Math.round(grossInvoiceSubtotal * 100) / 100,
                partnerShareEarned: Math.round(partnerShareEarned * 100) / 100,
                inspectionPayoutsNet: Math.round(inspectionPayoutsNet * 100) / 100,
                cashCollectedDeducted: Math.round(cashCollectedDeducted * 100) / 100,
                leadFeesNet: Math.round(leadFeesNet * 100) / 100,
                warrantyAdjustmentsNet: Math.round(warrantyAdjustmentsNet * 100) / 100,
                walletTopupsNet: Math.round(walletTopupsNet * 100) / 100,
                periodTxCount: pTxs.length,
            };
        });

        return NextResponse.json({
            success: true,
            weekStart,
            weekEnd,
            financePolicy: settings.finance,
            summaries,
            batches: batchesRes.data || [],
            bankAccounts: bankCashRes.data || [],
        });
    } catch (error) {
        console.error('[GET /api/admin/partner-settlements]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

/**
 * POST /api/admin/partner-settlements
 * Supports:
 * - settle_weekly_batch: Pays partner net payout via Payment Voucher + balanced Journal Entry (no TDS/GST), debits wallet, and seals jobs as 'settled'.
 * - record_wallet_topup: Records partner recharge / negative wallet recovery deposit into wallet + bank journal.
 */
export async function POST(request) {
    try {
        const supabase = createServerSupabase();
        const body = await request.json();
        const { action } = body;

        if (!['settle_weekly_batch', 'record_wallet_topup'].includes(action)) {
            return NextResponse.json({ success: false, error: 'Unsupported action' }, { status: 400 });
        }

        const { technicianId } = body;
        if (!technicianId) {
            return NextResponse.json({ success: false, error: 'technicianId is required' }, { status: 400 });
        }

        const { data: partner, error: pErr } = await supabase
            .from('technicians')
            .select('*')
            .eq('id', technicianId)
            .single();

        if (pErr || !partner) {
            return NextResponse.json({ success: false, error: 'Service partner not found' }, { status: 404 });
        }
        if (partner.app_access !== 'service_partner') {
            return NextResponse.json({ success: false, error: 'Settlements apply only to Service Partners' }, { status: 403 });
        }

        const today = getISTDateYMD();

        if (action === 'record_wallet_topup') {
            const amount = Math.round((Number(body.amount) || 0) * 100) / 100;
            if (amount === 0) {
                return NextResponse.json({ success: false, error: 'Non-zero amount is required' }, { status: 400 });
            }

            const txType = body.txType || (amount > 0 ? 'credit_recharge' : 'adjustment');
            const description = String(body.description || (amount > 0 ? 'Partner wallet top-up / recovery deposit' : 'Admin wallet adjustment')).trim();
            const referenceNumber = body.referenceNumber ? String(body.referenceNumber).trim() : null;
            const bankAccountId = body.bankAccountId || null;

            const walletRes = await appendPartnerWalletTx(supabase, {
                technicianId: partner.id,
                txType,
                amount,
                referenceId: referenceNumber,
                description: referenceNumber ? `${description} (Ref: ${referenceNumber})` : description,
            });

            if (amount > 0 && bankAccountId && partner.ledger_id) {
                await createBalancedJournal(supabase, {
                    date: today,
                    referenceType: 'partner_wallet_topup',
                    referenceId: referenceNumber || String(partner.id),
                    notes: `Partner wallet top-up from ${partner.name}${referenceNumber ? ` · Ref ${referenceNumber}` : ''}`,
                    lines: [
                        { account_id: bankAccountId, debit: amount, credit: 0 },
                        { account_id: partner.ledger_id, debit: 0, credit: amount },
                    ],
                });
            }

            await safeSupabaseCall(supabase.from('app_notifications').insert({
                recipient_type: 'technician',
                recipient_id: String(partner.id),
                title: amount > 0 ? 'Wallet Credited' : 'Wallet Debited',
                message: `₹${Math.abs(amount).toLocaleString('en-IN')} ${amount > 0 ? 'credited to' : 'debited from'} your wallet. Balance: ₹${Number(walletRes?.nextBalance ?? 0).toLocaleString('en-IN')}`,
                link: '/partner?tab=money',
                is_read: false,
            }));

            return NextResponse.json({
                success: true,
                walletBalance: walletRes?.nextBalance,
                tx: walletRes?.txRow,
            });
        }

        // action === 'settle_weekly_batch'
        const payoutAmount = Math.round((Number(body.payoutAmount) || 0) * 100) / 100;
        const weekStart = body.weekStart || today;
        const weekEnd = body.weekEnd || today;
        const paymentMode = body.paymentMode || 'bank_transfer';
        const paymentReference = String(body.paymentReference || '').trim();
        const bankAccountId = body.bankAccountId || null;
        const notes = String(body.notes || `Weekly Partner Settlement (${weekStart} to ${weekEnd})`).trim();

        const { data: readyJobs } = await supabase
            .from('jobs')
            .select('id, amount, partner_share_amount')
            .eq('technician_id', partner.id)
            .eq('status', 'closed')
            .in('settlement_status', ['ready', 'pending']);

        const readyJobList = readyJobs || [];

        let paymentVoucher = null;
        if (payoutAmount > 0) {
            const voucherNumber = (await getNextVoucherNumber('payment')) || `PV-${Date.now().toString().slice(-6)}`;
            const { data: pvRow } = await supabase
                .from('payment_vouchers')
                .insert({
                    payment_number: voucherNumber,
                    reference: paymentReference || `SETTLE-${weekEnd}`,
                    account_id: partner.ledger_id || null,
                    account_name: partner.name,
                    date: today,
                    amount: payoutAmount,
                    payment_mode: paymentMode,
                    reference_number: paymentReference || null,
                    narration: notes,
                })
                .select('*')
                .single();
            paymentVoucher = pvRow;

            if (bankAccountId && partner.ledger_id) {
                await createBalancedJournal(supabase, {
                    date: today,
                    referenceType: 'partner_weekly_settlement',
                    referenceId: pvRow?.id || partner.id,
                    notes: `${notes} · Voucher ${voucherNumber}`,
                    lines: [
                        { account_id: partner.ledger_id, debit: payoutAmount, credit: 0 },
                        { account_id: bankAccountId, debit: 0, credit: payoutAmount },
                    ],
                });
            }

            await appendPartnerWalletTx(supabase, {
                technicianId: partner.id,
                txType: 'payout',
                amount: -payoutAmount,
                referenceId: pvRow?.id || paymentReference || null,
                description: `Weekly settlement paid (${weekStart} to ${weekEnd})${paymentReference ? ` · Ref: ${paymentReference}` : ''}`,
            });
        }

        const { data: batchRow, error: bErr } = await supabase
            .from('partner_settlement_batches')
            .insert({
                technician_id: partner.id,
                week_start: weekStart,
                week_end: weekEnd,
                job_count: Number(body.jobCount ?? readyJobList.length),
                gross_invoice_subtotal: Number(body.grossInvoiceSubtotal ?? readyJobList.reduce((s, j) => s + (Number(j.amount) || 0), 0)),
                partner_share_earned: Number(body.partnerShareEarned || 0),
                cash_collected_deducted: Number(body.cashCollectedDeducted || 0),
                lead_fees_net: Number(body.leadFeesNet || 0),
                warranty_adjustments_net: Number(body.warrantyAdjustmentsNet || 0),
                inspection_payouts_net: Number(body.inspectionPayoutsNet || 0),
                net_payout_amount: payoutAmount,
                payment_voucher_id: paymentVoucher?.id || null,
                payment_reference: paymentReference || paymentVoucher?.payment_number || null,
                status: 'paid',
                notes,
                created_by: body.actor || 'Admin',
            })
            .select('*')
            .single();

        if (bErr) throw bErr;

        if (readyJobList.length > 0) {
            await supabase
                .from('jobs')
                .update({
                    settlement_status: 'settled',
                    settlement_batch_id: batchRow.id,
                })
                .in('id', readyJobList.map(j => j.id));
        }

        await safeSupabaseCall(supabase.from('app_notifications').insert({
            recipient_type: 'technician',
            recipient_id: String(partner.id),
            title: 'Weekly Settlement Processed',
            message: payoutAmount > 0
                ? `₹${payoutAmount.toLocaleString('en-IN')} settled for ${weekStart} – ${weekEnd}${paymentReference ? ` (Ref: ${paymentReference})` : ''}.`
                : `Weekly cycle ${weekStart} – ${weekEnd} reconciled (${readyJobList.length} jobs settled).`,
            link: '/partner?tab=money',
            is_read: false,
        }));

        return NextResponse.json({
            success: true,
            batch: batchRow,
            paymentVoucher,
            settledJobsCount: readyJobList.length,
        });
    } catch (error) {
        console.error('[POST /api/admin/partner-settlements]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
