import crypto from 'crypto';
import Razorpay from 'razorpay';
import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { authenticatePartnerRequest, safeSupabaseCall } from '@/lib/partnerAuth';
import { getISTDateYMD } from '@/lib/partnerConfig';
import { appendPartnerWalletTx, createBalancedJournal } from '@/lib/partnerSettlementEngine';

export const dynamic = 'force-dynamic';

/**
 * POST /api/partner/wallet/topup
 * Instant self-serve Partner Wallet Recharge via Razorpay:
 * - `create_order`: creates a Razorpay order bound to the authenticated Service Partner
 * - `verify_topup`: verifies HMAC signature, credits partner wallet idempotently, and posts journal entry
 */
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

        const keyId = process.env.RAZORPAY_KEY_ID;
        const keySecret = process.env.RAZORPAY_KEY_SECRET;
        if (!keyId || !keySecret) {
            return NextResponse.json({ success: false, error: 'Razorpay credentials not configured on server' }, { status: 500 });
        }

        if (action === 'create_order') {
            const amount = Math.round((Number(body.amount) || 0) * 100) / 100;
            if (amount < 10 || amount > 100000) {
                return NextResponse.json({ success: false, error: 'Enter a recharge amount between ₹10 and ₹1,00,000' }, { status: 400 });
            }

            const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
            const receipt = `pw_${String(partner.id).slice(0, 8)}_${Date.now().toString().slice(-6)}`;
            const order = await razorpay.orders.create({
                amount: Math.round(amount * 100),
                currency: 'INR',
                receipt,
                notes: {
                    type: 'partner_wallet_topup',
                    technician_id: String(partner.id),
                    partner_name: partner.name || '',
                },
            });

            return NextResponse.json({
                success: true,
                order,
                keyId,
            });
        }

        if (action === 'verify_topup') {
            const { razorpay_order_id, razorpay_payment_id, razorpay_signature, amount } = body;
            if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
                return NextResponse.json({ success: false, error: 'Missing Razorpay verification payload' }, { status: 400 });
            }

            const expectedSig = crypto
                .createHmac('sha256', keySecret)
                .update(`${razorpay_order_id}|${razorpay_payment_id}`)
                .digest('hex');

            if (expectedSig !== razorpay_signature) {
                return NextResponse.json({ success: false, error: 'Razorpay signature mismatch' }, { status: 400 });
            }

            const creditAmt = Math.round((Number(amount) || 0) * 100) / 100;
            if (creditAmt <= 0) {
                return NextResponse.json({ success: false, error: 'Invalid top-up amount' }, { status: 400 });
            }

            // Idempotency guard against duplicate verify calls
            const { data: existingTx } = await supabase
                .from('partner_wallet_transactions')
                .select('id, balance_after')
                .eq('technician_id', partner.id)
                .eq('tx_type', 'credit_recharge')
                .eq('reference_id', razorpay_payment_id)
                .maybeSingle();

            if (existingTx) {
                return NextResponse.json({
                    success: true,
                    alreadyProcessed: true,
                    walletBalance: Number(existingTx.balance_after ?? partner.wallet_balance ?? 0),
                });
            }

            const walletRes = await appendPartnerWalletTx(supabase, {
                technicianId: partner.id,
                txType: 'credit_recharge',
                amount: creditAmt,
                referenceId: razorpay_payment_id,
                description: `Instant Razorpay Wallet Top-Up (${razorpay_payment_id})`,
            });

            // Balanced accounting entry against Razorpay/Bank Clearing -> Partner Ledger
            if (partner.ledger_id) {
                const { data: accounts } = await supabase.from('accounts').select('id, name, under');
                const clearingAcc =
                    (accounts || []).find(a => a.name?.toLowerCase().includes('razorpay')) ||
                    (accounts || []).find(a => a.under?.toLowerCase().includes('bank'));

                if (clearingAcc?.id) {
                    await createBalancedJournal(supabase, {
                        date: getISTDateYMD(),
                        referenceType: 'partner_razorpay_topup',
                        referenceId: razorpay_payment_id,
                        notes: `Razorpay wallet recharge by ${partner.name} · ${razorpay_payment_id}`,
                        lines: [
                            { account_id: clearingAcc.id, debit: creditAmt, credit: 0 },
                            { account_id: partner.ledger_id, debit: 0, credit: creditAmt },
                        ],
                    });
                }
            }

            await safeSupabaseCall(supabase.from('app_notifications').insert({
                recipient_type: 'technician',
                recipient_id: String(partner.id),
                title: 'Wallet Recharged Instantly',
                message: `₹${creditAmt.toLocaleString('en-IN')} credited via Razorpay. Balance: ₹${Number(walletRes?.nextBalance ?? 0).toLocaleString('en-IN')}.`,
                link: '/partner?tab=money',
                is_read: false,
            }));

            return NextResponse.json({
                success: true,
                walletBalance: walletRes?.nextBalance,
                tx: walletRes?.txRow,
            });
        }

        return NextResponse.json({ success: false, error: 'Unsupported action' }, { status: 400 });
    } catch (error) {
        console.error('[POST /api/partner/wallet/topup]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
