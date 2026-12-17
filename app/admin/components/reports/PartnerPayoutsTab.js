'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Wallet, RefreshCw, CheckCircle2, AlertTriangle, ArrowUpRight,
    ArrowDownLeft, Calendar, Loader2, IndianRupee, Plus, X, Banknote
} from 'lucide-react';

/**
 * Admin Weekly Partner Settlement & Wallet Top-Up Console.
 * Exclusively operates on Service Partners (`app_access = 'service_partner'`),
 * generating payment vouchers & balanced journal entries without TDS or unconfigured GST ledgers.
 */
export default function PartnerPayoutsTab({ isMobile = false }) {
    const [loading, setLoading] = useState(true);
    const [weekStart, setWeekStart] = useState('');
    const [weekEnd, setWeekEnd] = useState('');
    const [financePolicy, setFinancePolicy] = useState({});
    const [summaries, setSummaries] = useState([]);
    const [batches, setBatches] = useState([]);
    const [bankAccounts, setBankAccounts] = useState([]);
    const [banner, setBanner] = useState(null);

    // Modals
    const [settleModal, setSettleModal] = useState(null); // summary row
    const [payoutAmount, setPayoutAmount] = useState('');
    const [bankAccountId, setBankAccountId] = useState('');
    const [paymentMode, setPaymentMode] = useState('bank_transfer');
    const [paymentReference, setPaymentReference] = useState('');
    const [settleNotes, setSettleNotes] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const [topupModal, setTopupModal] = useState(null); // summary row
    const [topupAmount, setTopupAmount] = useState('');
    const [topupBankId, setTopupBankId] = useState('');
    const [topupRef, setTopupRef] = useState('');
    const [topupNote, setTopupNote] = useState('');

    const showBanner = (text, type = 'success') => {
        setBanner({ text, type });
        setTimeout(() => setBanner(null), 4500);
    };

    const loadData = useCallback(async (customStart, customEnd) => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (customStart) params.set('weekStart', customStart);
            if (customEnd) params.set('weekEnd', customEnd);
            const res = await fetch(`/api/admin/partner-settlements?${params.toString()}`, { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Failed to load partner payouts');
            setWeekStart(data.weekStart || '');
            setWeekEnd(data.weekEnd || '');
            setFinancePolicy(data.financePolicy || {});
            setSummaries(data.summaries || []);
            setBatches(data.batches || []);
            setBankAccounts(data.bankAccounts || []);
            if (!bankAccountId && data.bankAccounts?.length > 0) {
                setBankAccountId(data.bankAccounts[0].id);
                setTopupBankId(data.bankAccounts[0].id);
            }
        } catch (err) {
            showBanner(err.message, 'error');
        } finally {
            setLoading(false);
        }
    }, [bankAccountId]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const partnerNameById = useMemo(
        () => Object.fromEntries(summaries.map(s => [String(s.partner.id), s.partner.name])),
        [summaries]
    );

    const kpis = useMemo(() => {
        return {
            partnerCount: summaries.length,
            totalWithdrawable: summaries.reduce((s, r) => s + (r.withdrawableAmount || 0), 0),
            belowNegativeCount: summaries.filter(r => r.belowNegativeLimit).length,
            totalCashDeducted: summaries.reduce((s, r) => s + (r.cashCollectedDeducted || 0), 0),
        };
    }, [summaries]);

    const openSettle = (row) => {
        setSettleModal(row);
        setPayoutAmount(String(row.withdrawableAmount ?? 0));
        setPaymentMode('bank_transfer');
        setPaymentReference('');
        setSettleNotes(`Weekly settlement (${weekStart} to ${weekEnd}) · ${row.readyJobCount} ready jobs`);
    };

    const handleConfirmSettle = async (e) => {
        e.preventDefault();
        if (!settleModal) return;
        setSubmitting(true);
        try {
            const res = await fetch('/api/admin/partner-settlements', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'settle_weekly_batch',
                    technicianId: settleModal.partner.id,
                    weekStart,
                    weekEnd,
                    payoutAmount: Number(payoutAmount) || 0,
                    bankAccountId: bankAccountId || null,
                    paymentMode,
                    paymentReference,
                    notes: settleNotes,
                    jobCount: settleModal.readyJobCount,
                    grossInvoiceSubtotal: settleModal.grossInvoiceSubtotal,
                    partnerShareEarned: settleModal.partnerShareEarned,
                    cashCollectedDeducted: settleModal.cashCollectedDeducted,
                    leadFeesNet: settleModal.leadFeesNet,
                    warrantyAdjustmentsNet: settleModal.warrantyAdjustmentsNet,
                    inspectionPayoutsNet: settleModal.inspectionPayoutsNet,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Settlement failed');
            showBanner(`Settled batch for ${settleModal.partner.name} (${data.settledJobsCount || 0} jobs)`);
            setSettleModal(null);
            await loadData(weekStart, weekEnd);
        } catch (err) {
            showBanner(err.message, 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const openTopup = (row) => {
        setTopupModal(row);
        setTopupAmount(row.recoveryDue > 0 ? String(row.recoveryDue) : '1000');
        setTopupRef('');
        setTopupNote(row.recoveryDue > 0 ? 'Negative wallet recovery deposit' : 'Wallet recharge');
    };

    const handleConfirmTopup = async (e) => {
        e.preventDefault();
        if (!topupModal) return;
        setSubmitting(true);
        try {
            const res = await fetch('/api/admin/partner-settlements', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'record_wallet_topup',
                    technicianId: topupModal.partner.id,
                    amount: Number(topupAmount) || 0,
                    bankAccountId: topupBankId || null,
                    referenceNumber: topupRef,
                    description: topupNote,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Top-up failed');
            showBanner(`Updated wallet for ${topupModal.partner.name} -> ₹${Number(data.walletBalance || 0).toLocaleString('en-IN')}`);
            setTopupModal(null);
            await loadData(weekStart, weekEnd);
        } catch (err) {
            showBanner(err.message, 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const cardStyle = {
        backgroundColor: 'var(--bg-elevated)',
        border: '1px solid var(--border-primary)',
        borderRadius: 'var(--radius-md)',
        padding: isMobile ? 10 : 14,
    };

    const inputStyle = {
        width: '100%',
        padding: '7px 10px',
        borderRadius: 8,
        border: '1px solid var(--border-primary)',
        backgroundColor: 'var(--bg-secondary)',
        color: 'var(--text-primary)',
        fontSize: 12.5,
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {banner && (
                <div style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    fontSize: 12.5,
                    fontWeight: 600,
                    backgroundColor: banner.type === 'error' ? 'rgba(239,68,68,0.14)' : 'rgba(16,185,129,0.14)',
                    color: banner.type === 'error' ? '#f87171' : '#34d399',
                    border: `1px solid ${banner.type === 'error' ? 'rgba(239,68,68,0.35)' : 'rgba(16,185,129,0.35)'}`,
                }}>
                    {banner.text}
                </div>
            )}

            {/* Policy Header & Cycle Controls */}
            <div style={{ ...cardStyle, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div>
                    <div style={{ fontSize: 14.5, fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 7 }}>
                        <Wallet size={17} color="#10b981" /> Weekly Service Partner Settlements & Wallet Control
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                        Settlement Day: <strong style={{ textTransform: 'capitalize' }}>{financePolicy.weeklySettlementDay || 'tuesday'}</strong>
                        {' · '}Max Negative Exposure Limit: <strong>₹{Number(financePolicy.maxNegativeWalletBalance ?? -1000).toLocaleString('en-IN')}</strong>
                        {' · '}Cash collections are auto-debited from Partner Wallet.
                    </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <Calendar size={13} color="var(--text-secondary)" />
                        <input type="date" value={weekStart} onChange={e => setWeekStart(e.target.value)} style={{ ...inputStyle, width: 'auto', padding: '5px 8px', fontSize: 11.5 }} />
                        <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>to</span>
                        <input type="date" value={weekEnd} onChange={e => setWeekEnd(e.target.value)} style={{ ...inputStyle, width: 'auto', padding: '5px 8px', fontSize: 11.5 }} />
                    </div>
                    <button
                        type="button"
                        onClick={() => loadData(weekStart, weekEnd)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 12px', borderRadius: 8, border: 'none', backgroundColor: 'var(--color-primary)', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                    >
                        {loading ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />} Apply Cycle
                    </button>
                </div>
            </div>

            {/* KPI Strip */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 10 }}>
                <div style={cardStyle}>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Service Partners</div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-primary)' }}>{kpis.partnerCount}</div>
                </div>
                <div style={cardStyle}>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Net Withdrawable Payout</div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: '#34d399' }}>₹{kpis.totalWithdrawable.toLocaleString('en-IN')}</div>
                </div>
                <div style={cardStyle}>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Cash Collected Deducted (Cycle)</div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: '#f59e0b' }}>₹{kpis.totalCashDeducted.toLocaleString('en-IN')}</div>
                </div>
                <div style={cardStyle}>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Blocked Negative Limit Alerts</div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: kpis.belowNegativeCount > 0 ? '#f87171' : 'var(--text-primary)' }}>{kpis.belowNegativeCount}</div>
                </div>
            </div>

            {/* Partner Breakdown Table */}
            <div style={cardStyle}>
                <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 10, color: 'var(--text-primary)' }}>
                    Partner Payout Ledger ({weekStart || '...'} to {weekEnd || '...'})
                </div>
                {loading ? (
                    <div style={{ padding: 30, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 12.5 }}>
                        Loading partner wallet ledgers...
                    </div>
                ) : summaries.length === 0 ? (
                    <div style={{ padding: 30, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 12.5 }}>
                        No Service Partners found under Sundry Creditors &gt; Service Partners yet.
                    </div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid var(--border-primary)', textAlign: 'left', color: 'var(--text-secondary)', fontSize: 11 }}>
                                    <th style={{ padding: '8px 6px' }}>Service Partner</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'right' }}>Wallet Bal</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'right' }}>Share + Insp</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'right' }}>Cash Deducted</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'right' }}>Leads / Warranty</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'right' }}>Ready Jobs</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'right' }}>Payable Above Min</th>
                                    <th style={{ padding: '8px 6px', textAlign: 'right' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {summaries.map(row => (
                                    <tr key={row.partner.id} style={{ borderBottom: '1px solid var(--border-primary)' }}>
                                        <td style={{ padding: '9px 6px' }}>
                                            <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{row.partner.name}</div>
                                            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                                                {row.partner.phone} · {row.tierLabel} · Reserve ₹{row.minWalletRequired}
                                            </div>
                                        </td>
                                        <td style={{ padding: '9px 6px', textAlign: 'right', fontWeight: 800, color: row.belowNegativeLimit ? '#f87171' : row.walletBalance < 0 ? '#fbbf24' : '#34d399' }}>
                                            ₹{row.walletBalance.toLocaleString('en-IN')}
                                            {row.belowNegativeLimit && (
                                                <div style={{ fontSize: 10, color: '#f87171', fontWeight: 700 }}>LIMIT EXCEEDED</div>
                                            )}
                                        </td>
                                        <td style={{ padding: '9px 6px', textAlign: 'right', color: '#34d399' }}>
                                            +₹{(row.partnerShareEarned + row.inspectionPayoutsNet).toLocaleString('en-IN')}
                                        </td>
                                        <td style={{ padding: '9px 6px', textAlign: 'right', color: '#f59e0b' }}>
                                            -₹{row.cashCollectedDeducted.toLocaleString('en-IN')}
                                        </td>
                                        <td style={{ padding: '9px 6px', textAlign: 'right', color: 'var(--text-secondary)' }}>
                                            ₹{(row.leadFeesNet + row.warrantyAdjustmentsNet).toLocaleString('en-IN')}
                                        </td>
                                        <td style={{ padding: '9px 6px', textAlign: 'right', fontWeight: 700 }}>
                                            {row.readyJobCount}
                                        </td>
                                        <td style={{ padding: '9px 6px', textAlign: 'right', fontWeight: 800, color: 'var(--text-primary)' }}>
                                            ₹{row.withdrawableAmount.toLocaleString('en-IN')}
                                        </td>
                                        <td style={{ padding: '9px 6px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                            <button
                                                type="button"
                                                onClick={() => openSettle(row)}
                                                style={{ marginRight: 6, padding: '5px 9px', borderRadius: 7, border: 'none', backgroundColor: '#10b981', color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                                            >
                                                Settle
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openTopup(row)}
                                                style={{ padding: '5px 9px', borderRadius: 7, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                                            >
                                                Top-Up / Adj
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Historical Batches */}
            <div style={cardStyle}>
                <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 10, color: 'var(--text-primary)' }}>
                    Recent Settlement Batches
                </div>
                {batches.length === 0 ? (
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>No settlement batches paid yet.</div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid var(--border-primary)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                                    <th style={{ padding: '7px 6px' }}>Cycle</th>
                                    <th style={{ padding: '7px 6px' }}>Partner</th>
                                    <th style={{ padding: '7px 6px', textAlign: 'right' }}>Jobs</th>
                                    <th style={{ padding: '7px 6px', textAlign: 'right' }}>Share</th>
                                    <th style={{ padding: '7px 6px', textAlign: 'right' }}>Cash Ded.</th>
                                    <th style={{ padding: '7px 6px', textAlign: 'right' }}>Net Paid</th>
                                    <th style={{ padding: '7px 6px' }}>Reference</th>
                                </tr>
                            </thead>
                            <tbody>
                                {batches.map(b => (
                                    <tr key={b.id} style={{ borderBottom: '1px solid var(--border-primary)' }}>
                                        <td style={{ padding: '7px 6px' }}>{b.week_start} → {b.week_end}</td>
                                        <td style={{ padding: '7px 6px', fontWeight: 700 }}>{partnerNameById[String(b.technician_id)] || b.technician_id}</td>
                                        <td style={{ padding: '7px 6px', textAlign: 'right' }}>{b.job_count}</td>
                                        <td style={{ padding: '7px 6px', textAlign: 'right', color: '#34d399' }}>₹{Number(b.partner_share_earned || 0).toLocaleString('en-IN')}</td>
                                        <td style={{ padding: '7px 6px', textAlign: 'right', color: '#f59e0b' }}>₹{Number(b.cash_collected_deducted || 0).toLocaleString('en-IN')}</td>
                                        <td style={{ padding: '7px 6px', textAlign: 'right', fontWeight: 800 }}>₹{Number(b.net_payout_amount || 0).toLocaleString('en-IN')}</td>
                                        <td style={{ padding: '7px 6px', color: 'var(--text-secondary)' }}>{b.payment_reference || '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Settle Batch Modal */}
            {settleModal && (
                <div onClick={() => setSettleModal(null)} style={{ position: 'fixed', inset: 0, zIndex: 9999, backgroundColor: 'rgba(0,0,0,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
                    <form onSubmit={handleConfirmSettle} onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 460, ...cardStyle, padding: 20 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>Settle Weekly Batch · {settleModal.partner.name}</h3>
                            <button type="button" onClick={() => setSettleModal(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}><X size={18} /></button>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 12 }}>
                            Wallet: <strong>₹{settleModal.walletBalance.toLocaleString('en-IN')}</strong> · Ready Jobs: <strong>{settleModal.readyJobCount}</strong> · Bank: {settleModal.partner.bank_name || 'N/A'} {settleModal.partner.bank_account_no ? `(${settleModal.partner.bank_account_no})` : ''}
                        </div>
                        <div style={{ display: 'grid', gap: 10 }}>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Payout Amount (₹) — set 0 to seal reconciled jobs without payout</label>
                                <input type="number" step="0.01" min="0" style={inputStyle} value={payoutAmount} onChange={e => setPayoutAmount(e.target.value)} required />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Bank / Cash Ledger</label>
                                    <select style={inputStyle} value={bankAccountId} onChange={e => setBankAccountId(e.target.value)}>
                                        <option value="">No bank journal</option>
                                        {bankAccounts.map(acc => (
                                            <option key={acc.id} value={acc.id}>{acc.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Mode</label>
                                    <select style={inputStyle} value={paymentMode} onChange={e => setPaymentMode(e.target.value)}>
                                        <option value="bank_transfer">Bank Transfer / IMPS / NEFT</option>
                                        <option value="upi">Company UPI</option>
                                        <option value="cash">Cash Handover</option>
                                    </select>
                                </div>
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>UTR / Payment Reference</label>
                                <input style={inputStyle} value={paymentReference} onChange={e => setPaymentReference(e.target.value)} placeholder="e.g. UTR3349123491" />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Notes</label>
                                <input style={inputStyle} value={settleNotes} onChange={e => setSettleNotes(e.target.value)} />
                            </div>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
                            <button type="button" onClick={() => setSettleModal(null)} style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'transparent', color: 'var(--text-secondary)', fontSize: 12, cursor: 'pointer' }}>Cancel</button>
                            <button type="submit" disabled={submitting} style={{ padding: '7px 14px', borderRadius: 8, border: 'none', backgroundColor: '#10b981', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                                {submitting ? 'Settling...' : 'Confirm Weekly Payout'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Wallet Top-Up / Recovery Modal */}
            {topupModal && (
                <div onClick={() => setTopupModal(null)} style={{ position: 'fixed', inset: 0, zIndex: 9999, backgroundColor: 'rgba(0,0,0,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
                    <form onSubmit={handleConfirmTopup} onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 420, ...cardStyle, padding: 20 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>Wallet Top-Up / Adjustment · {topupModal.partner.name}</h3>
                            <button type="button" onClick={() => setTopupModal(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}><X size={18} /></button>
                        </div>
                        <div style={{ display: 'grid', gap: 10 }}>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Amount (₹) (+ credit / - debit)</label>
                                <input type="number" step="0.01" style={inputStyle} value={topupAmount} onChange={e => setTopupAmount(e.target.value)} required />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Receiving Bank / Cash Ledger (for positive deposits)</label>
                                <select style={inputStyle} value={topupBankId} onChange={e => setTopupBankId(e.target.value)}>
                                    <option value="">Wallet only (no bank journal)</option>
                                    {bankAccounts.map(acc => (
                                        <option key={acc.id} value={acc.id}>{acc.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>UTR / Reference</label>
                                <input style={inputStyle} value={topupRef} onChange={e => setTopupRef(e.target.value)} placeholder="UPI / NEFT Ref" />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Reason / Narration</label>
                                <input style={inputStyle} value={topupNote} onChange={e => setTopupNote(e.target.value)} required />
                            </div>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
                            <button type="button" onClick={() => setTopupModal(null)} style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'transparent', color: 'var(--text-secondary)', fontSize: 12, cursor: 'pointer' }}>Cancel</button>
                            <button type="submit" disabled={submitting} style={{ padding: '7px 14px', borderRadius: 8, border: 'none', backgroundColor: 'var(--color-primary)', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                                {submitting ? 'Updating...' : 'Apply Wallet Entry'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
