'use client';

import { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, RefreshCw, Loader2, ExternalLink } from 'lucide-react';
import JobDetailModal from '../JobDetailModal';

/**
 * Centralized Admin Company Quote Approvals Queue.
 * Aggregates every partner quotation / add-on held in `awaiting_company_approval`
 * across all jobs so dispatchers can approve, adjust custom prices, or reject in one view.
 */
export default function QuoteApprovalsQueueTab() {
    const [loading, setLoading] = useState(true);
    const [pending, setPending] = useState([]);
    const [recent, setRecent] = useState([]);
    const [adjustedRatesByRev, setAdjustedRatesByRev] = useState({});
    const [reviewNotesByRev, setReviewNotesByRev] = useState({});
    const [busyId, setBusyId] = useState(null);
    const [banner, setBanner] = useState(null);
    const [viewingJobId, setViewingJobId] = useState(null);
    const [viewingJobObj, setViewingJobObj] = useState(null);

    const showBanner = (text, type = 'success') => {
        setBanner({ text, type });
        setTimeout(() => setBanner(null), 4500);
    };

    const loadQueue = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/admin/quote-approvals', { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Failed to load approvals queue');
            setPending(data.pending || []);
            setRecent(data.recent || []);
        } catch (err) {
            showBanner(err.message, 'error');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadQueue();
    }, [loadQueue]);

    const handleDecision = async (rev, decision) => {
        setBusyId(rev.id);
        try {
            const res = await fetch(`/api/admin/jobs/${rev.job_id}/quote-approval`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    revisionId: rev.id,
                    decision,
                    adjustedRates: adjustedRatesByRev[rev.id] || {},
                    reviewNotes: reviewNotesByRev[rev.id] || '',
                    reviewedBy: 'Admin Queue',
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Approval action failed');
            showBanner(
                decision === 'approve'
                    ? `Approved #${rev.job?.job_number || ''} at ₹${Number(data.subtotal || 0).toLocaleString('en-IN')} — Customer OTP sent!`
                    : `Rejected #${rev.job?.job_number || ''} — partner notified to revise.`
            );
            await loadQueue();
        } catch (err) {
            showBanner(err.message, 'error');
        } finally {
            setBusyId(null);
        }
    };

    const openJobModal = async (jobId) => {
        if (!jobId) return;
        setViewingJobId(jobId);
        try {
            const res = await fetch(`/api/admin/jobs?id=${encodeURIComponent(jobId)}`, { cache: 'no-store' });
            const data = await res.json();
            const matched = Array.isArray(data.jobs) ? data.jobs.find(j => String(j.id) === String(jobId)) : (data.job || data);
            if (matched?.id) setViewingJobObj(matched);
        } catch {}
    };

    const card = {
        backgroundColor: 'var(--bg-elevated)',
        border: '1px solid var(--border-primary)',
        borderRadius: 'var(--radius-lg)',
        padding: 16,
        marginBottom: 14,
    };

    const inputStyle = {
        padding: '6px 9px',
        borderRadius: 7,
        border: '1px solid var(--border-primary)',
        backgroundColor: 'var(--bg-secondary)',
        color: 'var(--text-primary)',
        fontSize: 12,
    };

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
                <div>
                    <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <ShieldCheck size={19} color="#f59e0b" /> Off-Rate-Card Company Quote Approvals ({pending.length})
                    </h2>
                    <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        Partner quotes with unlisted or higher-cost spare parts stay paused in `awaiting_company_approval` until approved here. Approving immediately sends Customer Quote/Add-On OTP.
                    </p>
                </div>
                <button type="button" onClick={loadQueue} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                    {loading ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />} Refresh Queue
                </button>
            </div>

            {banner && (
                <div style={{
                    padding: '10px 14px', borderRadius: 10, marginBottom: 12, fontSize: 12.5, fontWeight: 600,
                    backgroundColor: banner.type === 'error' ? 'rgba(239,68,68,0.14)' : 'rgba(16,185,129,0.14)',
                    color: banner.type === 'error' ? '#f87171' : '#34d399',
                    border: `1px solid ${banner.type === 'error' ? 'rgba(239,68,68,0.35)' : 'rgba(16,185,129,0.35)'}`,
                }}>
                    {banner.text}
                </div>
            )}

            {loading ? (
                <div style={{ ...card, textAlign: 'center', padding: 32, color: 'var(--text-secondary)', fontSize: 12.5 }}>
                    Loading pending custom part approvals...
                </div>
            ) : pending.length === 0 ? (
                <div style={{ ...card, textAlign: 'center', padding: 32, color: 'var(--text-secondary)', fontSize: 13 }}>
                    All caught up — zero partner quotations waiting for Company approval right now.
                </div>
            ) : (
                <div style={{ display: 'grid', gap: 12, marginBottom: 18 }}>
                    {pending.map(rev => {
                        const offCatalogItems = (rev.items || []).filter(i => i.isOffCatalog);
                        const ratesForRev = adjustedRatesByRev[rev.id] || {};
                        const isBusy = busyId === rev.id;
                        return (
                            <div key={rev.id} style={{ ...card, marginBottom: 0, borderColor: 'rgba(245,158,11,0.45)' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                                    <div>
                                        <div style={{ fontSize: 14.5, fontWeight: 800, color: 'var(--text-primary)' }}>
                                            Job #{rev.job?.job_number || rev.job_id?.slice(0, 8)} · {rev.job?.customer_name || 'Customer'} ({rev.job?.appliance || rev.job?.category || 'Appliance'})
                                        </div>
                                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                                            Partner: <strong>{rev.job?.technician_name || '—'}</strong> · Quote v{rev.version} ({rev.revision_type === 'addon' ? 'Mid-Job Add-On' : 'Initial'}) · Quoted Subtotal: <strong>₹{Number(rev.subtotal || 0).toLocaleString('en-IN')}</strong>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => openJobModal(rev.job_id)}
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '5px 9px', borderRadius: 7, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: 11.5, cursor: 'pointer' }}
                                    >
                                        <ExternalLink size={12} /> Open Job
                                    </button>
                                </div>

                                {/* All Line Items with editable rate for off-catalog */}
                                <div style={{ display: 'grid', gap: 6, marginBottom: 10 }}>
                                    {(rev.items || []).map(it => (
                                        <div key={it.id || it.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '7px 10px', borderRadius: 8, backgroundColor: it.isOffCatalog ? 'rgba(245,158,11,0.1)' : 'var(--bg-secondary)', border: it.isOffCatalog ? '1px solid rgba(245,158,11,0.3)' : 'none' }}>
                                            <div>
                                                <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                                                    {it.name} × {it.qty || 1}
                                                    {it.isOffCatalog && <span style={{ marginLeft: 6, fontSize: 10.5, padding: '1px 6px', borderRadius: 5, backgroundColor: '#f59e0b', color: '#111827', fontWeight: 800 }}>OFF-CATALOG</span>}
                                                </div>
                                                {it.reason && <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Reason: {it.reason}</div>}
                                            </div>
                                            {it.isOffCatalog ? (
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                                    <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Approve Rate ₹</span>
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        style={{ ...inputStyle, width: 92 }}
                                                        value={ratesForRev[it.id] ?? it.rate}
                                                        onChange={e => setAdjustedRatesByRev(p => ({
                                                            ...p,
                                                            [rev.id]: { ...(p[rev.id] || {}), [it.id]: e.target.value },
                                                        }))}
                                                    />
                                                </div>
                                            ) : (
                                                <span style={{ fontSize: 12.5, fontWeight: 700 }}>₹{Number(it.total || it.rate || 0).toLocaleString('en-IN')}</span>
                                            )}
                                        </div>
                                    ))}
                                </div>

                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                                    <input
                                        style={{ ...inputStyle, flex: 1, minWidth: 200 }}
                                        placeholder="Optional reviewer note / price reason..."
                                        value={reviewNotesByRev[rev.id] || ''}
                                        onChange={e => setReviewNotesByRev(p => ({ ...p, [rev.id]: e.target.value }))}
                                    />
                                    <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleDecision(rev, 'reject')}
                                        style={{ padding: '7px 12px', borderRadius: 8, border: 'none', backgroundColor: '#ef4444', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                                    >
                                        <XCircle size={13} /> Reject
                                    </button>
                                    <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleDecision(rev, 'approve')}
                                        style={{ padding: '7px 14px', borderRadius: 8, border: 'none', backgroundColor: '#10b981', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                                    >
                                        <CheckCircle2 size={13} /> {offCatalogItems.some(i => ratesForRev[i.id] && Number(ratesForRev[i.id]) !== Number(i.rate)) ? 'Approve w/ Adjusted Rate & Send OTP' : 'Approve & Send Cx OTP'}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Recently Reviewed History */}
            {recent.length > 0 && (
                <div style={card}>
                    <h3 style={{ margin: '0 0 10px', fontSize: 14.5, fontWeight: 700 }}>Recently Reviewed Custom Quotes</h3>
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid var(--border-primary)', textAlign: 'left', color: 'var(--text-secondary)', fontSize: 11 }}>
                                    <th style={{ padding: '6px' }}>Job</th>
                                    <th style={{ padding: '6px' }}>Partner</th>
                                    <th style={{ padding: '6px' }}>Version</th>
                                    <th style={{ padding: '6px', textAlign: 'right' }}>Final Subtotal</th>
                                    <th style={{ padding: '6px' }}>Decision</th>
                                    <th style={{ padding: '6px' }}>Notes</th>
                                </tr>
                            </thead>
                            <tbody>
                                {recent.map(r => (
                                    <tr key={r.id} style={{ borderBottom: '1px solid var(--border-primary)' }}>
                                        <td style={{ padding: '6px', fontWeight: 700 }}>#{r.job?.job_number || '—'} · {r.job?.customer_name || ''}</td>
                                        <td style={{ padding: '6px' }}>{r.job?.technician_name || '—'}</td>
                                        <td style={{ padding: '6px' }}>v{r.version}</td>
                                        <td style={{ padding: '6px', textAlign: 'right', fontWeight: 700 }}>₹{Number(r.subtotal || 0).toLocaleString('en-IN')}</td>
                                        <td style={{ padding: '6px', fontWeight: 700, color: r.company_approval_status === 'rejected' ? '#f87171' : '#34d399', textTransform: 'capitalize' }}>{r.company_approval_status}</td>
                                        <td style={{ padding: '6px', color: 'var(--text-secondary)' }}>{r.company_review_notes || '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {viewingJobId && viewingJobObj && (
                <JobDetailModal
                    job={viewingJobObj}
                    onClose={() => { setViewingJobId(null); setViewingJobObj(null); }}
                    onUpdate={() => { setViewingJobId(null); setViewingJobObj(null); loadQueue(); }}
                />
            )}
        </div>
    );
}
