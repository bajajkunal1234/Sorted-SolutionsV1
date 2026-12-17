'use client';

import { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, Loader2, RefreshCw, AlertTriangle } from 'lucide-react';

export default function AdminQuoteApprovalCard({ job, onReviewed }) {
    const [revisions, setRevisions] = useState([]);
    const [loading, setLoading] = useState(false);
    const [actingId, setActingId] = useState(null);
    const [adjustedRates, setAdjustedRates] = useState({});
    const [reviewNotes, setReviewNotes] = useState({});

    const loadRevisions = useCallback(async () => {
        if (!job?.id) return;
        setLoading(true);
        try {
            const res = await fetch(`/api/admin/jobs/${job.id}/quote-approval`, { cache: 'no-store' });
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
                setRevisions(json.data);
            }
        } catch {
            // Table may not exist pre-migration
        } finally {
            setLoading(false);
        }
    }, [job?.id]);

    useEffect(() => {
        loadRevisions();
    }, [loadRevisions]);

    const pendingRevisions = revisions.filter(r => r.company_approval_status === 'pending');
    if (loading && revisions.length === 0) return null;
    if (pendingRevisions.length === 0 && revisions.length === 0) return null;

    const handleDecision = async (revision, decision) => {
        setActingId(revision.id);
        try {
            const res = await fetch(`/api/admin/jobs/${job.id}/quote-approval`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    revisionId: revision.id,
                    decision,
                    adjustedRates: adjustedRates[revision.id] || {},
                    reviewNotes: reviewNotes[revision.id] || '',
                    reviewedBy: 'Admin',
                }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) throw new Error(json.error || 'Action failed');
            await loadRevisions();
            if (onReviewed) onReviewed();
        } catch (err) {
            alert(err.message);
        } finally {
            setActingId(null);
        }
    };

    return (
        <div className="card" style={{ padding: 'var(--spacing-md)', border: pendingRevisions.length > 0 ? '1.5px solid rgba(245,158,11,0.5)' : '1px solid var(--border-primary)', backgroundColor: pendingRevisions.length > 0 ? 'rgba(245,158,11,0.06)' : undefined }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h3 style={{ fontSize: '15px', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 8, color: pendingRevisions.length > 0 ? '#f59e0b' : 'var(--text-primary)' }}>
                    {pendingRevisions.length > 0 ? <AlertTriangle size={17} /> : <ShieldCheck size={17} color="#10b981" />}
                    Partner Off-Price-List Quote Approvals ({pendingRevisions.length} Pending)
                </h3>
                <button type="button" onClick={loadRevisions} className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: 12 }}>
                    <RefreshCw size={12} />
                </button>
            </div>

            {pendingRevisions.map(rev => (
                <div key={rev.id} style={{ padding: 12, borderRadius: 10, border: '1px solid rgba(245,158,11,0.35)', backgroundColor: 'var(--bg-secondary)', marginBottom: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: '#f59e0b' }}>
                            Quote v{rev.version} ({rev.revision_type === 'addon' ? 'Mid-Job Add-On' : 'Initial Estimate'})
                        </span>
                        <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--text-primary)' }}>
                            Proposed Total: ₹{Number(rev.subtotal || 0).toLocaleString('en-IN')}
                        </span>
                    </div>

                    {rev.reason && (
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>
                            <strong>Partner Note:</strong> {rev.reason}
                        </div>
                    )}

                    <div style={{ display: 'grid', gap: 6, marginBottom: 10 }}>
                        {(rev.items || []).filter(i => i.isOffCatalog).map(item => (
                            <div key={item.id} style={{ padding: '8px 10px', borderRadius: 8, backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                                <div style={{ flex: 1, minWidth: 180 }}>
                                    <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                                        {item.description} × {item.qty}
                                    </div>
                                    {(item.spec || item.reason) && (
                                        <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                                            {[item.spec, item.reason].filter(Boolean).join(' · ')}
                                        </div>
                                    )}
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Approve Rate (₹):</span>
                                    <input
                                        type="number"
                                        className="form-input"
                                        style={{ width: 95, padding: '4px 8px', fontSize: 12 }}
                                        value={adjustedRates[rev.id]?.[item.id] ?? item.rate}
                                        onChange={e => setAdjustedRates(prev => ({
                                            ...prev,
                                            [rev.id]: { ...(prev[rev.id] || {}), [item.id]: e.target.value },
                                        }))}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>

                    <input
                        type="text"
                        className="form-input"
                        placeholder="Optional approval/rejection note for Partner..."
                        style={{ width: '100%', fontSize: 12, marginBottom: 10 }}
                        value={reviewNotes[rev.id] || ''}
                        onChange={e => setReviewNotes(prev => ({ ...prev, [rev.id]: e.target.value }))}
                    />

                    <div style={{ display: 'flex', gap: 8 }}>
                        <button
                            type="button"
                            disabled={actingId === rev.id}
                            onClick={() => handleDecision(rev, 'approve')}
                            className="btn"
                            style={{ flex: 2, padding: '9px 12px', fontSize: 12.5, fontWeight: 700, borderRadius: 8, backgroundColor: '#10b981', color: '#fff', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                        >
                            {actingId === rev.id ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                            Approve &amp; Send Cx OTP
                        </button>
                        <button
                            type="button"
                            disabled={actingId === rev.id}
                            onClick={() => handleDecision(rev, 'reject')}
                            className="btn"
                            style={{ flex: 1, padding: '9px 12px', fontSize: 12.5, fontWeight: 700, borderRadius: 8, backgroundColor: 'rgba(239,68,68,0.12)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.35)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                        >
                            <XCircle size={14} /> Reject
                        </button>
                    </div>
                </div>
            ))}

            {revisions.length > 0 && pendingRevisions.length === 0 && (
                <div style={{ display: 'grid', gap: 6 }}>
                    {revisions.slice(0, 4).map(r => (
                        <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '6px 8px', borderRadius: 6, backgroundColor: 'var(--bg-secondary)' }}>
                            <span>
                                <strong>v{r.version}</strong> ({r.revision_type}) · ₹{Number(r.subtotal || 0).toLocaleString('en-IN')}
                            </span>
                            <span style={{ color: r.customer_approval_status === 'approved' ? '#10b981' : '#94a3b8', fontWeight: 600 }}>
                                Co: {r.company_approval_status} · Cx: {r.customer_approval_status}
                            </span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
