'use client';

import { useState, useEffect } from 'react';
import { Award, RefreshCw, ShieldAlert, TrendingUp, Users, CheckCircle2 } from 'lucide-react';

/**
 * 3-Perspective Service Partner Analytics (Partner × Customer × Company).
 * Tracks Partner earnings/cash, Customer satisfaction/FTFR/on-time arrival,
 * and Company margin, Admin OTP override reliance, callbacks & tier progression.
 */
export default function PartnerAnalyticsPanel() {
    const [loading, setLoading] = useState(true);
    const [rows, setRows] = useState([]);
    const [error, setError] = useState(null);

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch('/api/admin/partner-analytics', { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Failed to load partner analytics');
            setRows(data.scorecard || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    const totals = rows.reduce(
        (acc, r) => ({
            billed: acc.billed + r.partnerPerspective.totalBilled,
            partnerShare: acc.partnerShare + r.partnerPerspective.partnerShareEarned,
            companyMargin: acc.companyMargin + r.companyPerspective.companyGrossMargin,
            overrides: acc.overrides + r.companyPerspective.overrideCount,
            promoReady: acc.promoReady + (r.progression.promotionReady ? 1 : 0),
        }),
        { billed: 0, partnerShare: 0, companyMargin: 0, overrides: 0, promoReady: 0 }
    );

    const card = {
        backgroundColor: 'var(--bg-elevated)',
        border: '1px solid var(--border-primary)',
        borderRadius: 'var(--radius-lg)',
        padding: 16,
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: 'var(--spacing-md)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                    <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Award size={18} color="#0ea5e9" /> 3-Perspective Partner Analytics (Partner × Customer × Company)
                    </h3>
                    <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                        Live Service Partner scorecard measuring earnings/cash mix, customer FTFR & on-time arrival, Admin override reliance, and Flex → Growth → Core promotion readiness.
                    </p>
                </div>
                <button type="button" onClick={load} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: 12, cursor: 'pointer' }}>
                    <RefreshCw size={13} /> Refresh
                </button>
            </div>

            {error && (
                <div style={{ padding: 10, borderRadius: 8, backgroundColor: 'rgba(239,68,68,0.12)', color: '#f87171', fontSize: 12.5 }}>{error}</div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
                <div style={card}>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Service Partners</div>
                    <div style={{ fontSize: 20, fontWeight: 800 }}>{rows.length}</div>
                </div>
                <div style={card}>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Total Partner Billing</div>
                    <div style={{ fontSize: 20, fontWeight: 800 }}>₹{totals.billed.toLocaleString('en-IN')}</div>
                </div>
                <div style={card}>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Partner Share Earned</div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: '#38bdf8' }}>₹{totals.partnerShare.toLocaleString('en-IN')}</div>
                </div>
                <div style={card}>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Company Gross Margin</div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: '#34d399' }}>₹{totals.companyMargin.toLocaleString('en-IN')}</div>
                </div>
                <div style={card}>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>OTP Overrides / Promo Ready</div>
                    <div style={{ fontSize: 20, fontWeight: 800 }}>{totals.overrides} / <span style={{ color: '#34d399' }}>{totals.promoReady}</span></div>
                </div>
            </div>

            <div style={card}>
                {loading ? (
                    <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 12.5 }}>Calculating 3-perspective scorecard...</div>
                ) : rows.length === 0 ? (
                    <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 12.5 }}>No active Service Partners onboarded yet.</div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', minWidth: 960, borderCollapse: 'collapse', fontSize: 12 }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid var(--border-primary)', textAlign: 'left', color: 'var(--text-secondary)', fontSize: 11 }}>
                                    <th style={{ padding: '8px 6px' }}>Partner & Tier</th>
                                    <th style={{ padding: '8px 6px' }}>Partner Perspective (Jobs / Share / Cash)</th>
                                    <th style={{ padding: '8px 6px' }}>Customer Perspective (Rating / FTFR / On-Time)</th>
                                    <th style={{ padding: '8px 6px' }}>Company Perspective (Margin / Overrides / Callbacks)</th>
                                    <th style={{ padding: '8px 6px' }}>Tier Progression</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map(r => (
                                    <tr key={r.partnerId} style={{ borderBottom: '1px solid var(--border-primary)' }}>
                                        <td style={{ padding: '9px 6px' }}>
                                            <div style={{ fontWeight: 700 }}>{r.name}</div>
                                            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{r.tierLabel} · Wallet ₹{r.walletBalance.toLocaleString('en-IN')}</div>
                                        </td>
                                        <td style={{ padding: '9px 6px' }}>
                                            <div><strong>{r.partnerPerspective.closedCount}</strong>/{r.partnerPerspective.totalAssigned} closed · Bill ₹{r.partnerPerspective.totalBilled.toLocaleString('en-IN')}</div>
                                            <div style={{ fontSize: 11, color: '#38bdf8' }}>Share ₹{r.partnerPerspective.partnerShareEarned.toLocaleString('en-IN')} · Cash ₹{r.partnerPerspective.cashCollected.toLocaleString('en-IN')}</div>
                                        </td>
                                        <td style={{ padding: '9px 6px' }}>
                                            <div><strong>{r.customerPerspective.avgRating} ★</strong> ({r.customerPerspective.ratedCount}) · FTFR <strong>{r.customerPerspective.ftfrPercent}%</strong></div>
                                            <div style={{ fontSize: 11, color: r.customerPerspective.onTimePercent >= 85 ? '#34d399' : '#fbbf24' }}>On-Time Check-In: {r.customerPerspective.onTimePercent}%</div>
                                        </td>
                                        <td style={{ padding: '9px 6px' }}>
                                            <div style={{ color: '#34d399', fontWeight: 700 }}>Margin ₹{r.companyPerspective.companyGrossMargin.toLocaleString('en-IN')} · Cash Mix {r.companyPerspective.cashMixPercent}%</div>
                                            <div style={{ fontSize: 11, color: r.companyPerspective.overrideCount > 2 ? '#f87171' : 'var(--text-secondary)' }}>
                                                Overrides: {r.companyPerspective.overrideCount} ({r.companyPerspective.overrideRatePercent}%) · Insp Only: {r.companyPerspective.inspectionOnlyCount} · Faults: {r.companyPerspective.faultCallbacksCount}
                                            </div>
                                        </td>
                                        <td style={{ padding: '9px 6px' }}>
                                            {r.progression.promotionReady ? (
                                                <span style={{ padding: '3px 8px', borderRadius: 6, backgroundColor: 'rgba(16,185,129,0.16)', color: '#34d399', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                                    <CheckCircle2 size={12} /> Ready for {r.progression.nextTierLabel}
                                                </span>
                                            ) : (
                                                <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                                                    Next: {r.progression.nextTierLabel} ({r.progression.reqJobs}+ jobs, {r.progression.reqRating}★, {r.progression.reqFtfr}% FTFR)
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
