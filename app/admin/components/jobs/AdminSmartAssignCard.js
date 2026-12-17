'use client';

import { useState } from 'react';
import { Zap, RotateCcw, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

/**
 * Compact Smart Assign & Lead Fee Refund action panel inside Admin JobDetailModal.
 * Lets dispatchers auto-assign/timed-cascade unassigned jobs or unassign & refund lead fee cleanly.
 */
export default function AdminSmartAssignCard({ job, onUpdated }) {
    const [busy, setBusy] = useState(false);
    const [refundReason, setRefundReason] = useState('admin_reassign');
    const [msg, setMsg] = useState(null);

    if (!job?.id) return null;

    const runAction = async (payload) => {
        setBusy(true);
        setMsg(null);
        try {
            const res = await fetch('/api/admin/smart-assign', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...payload, jobId: job.id }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Dispatch action failed');

            let text = 'Updated dispatch state.';
            if (data.mode === 'auto_assign' && data.assigned) {
                text = `Auto-assigned to #1 ${data.assigned.partner.name} (Score ${data.assigned.totalScore})`;
            } else if (data.mode === 'timed_cascade' && data.offeredTo) {
                text = `Exclusive offer sent to #1 ${data.offeredTo.partner.name}`;
            } else if (data.refundResult) {
                text = data.refundResult.refunded
                    ? `Unassigned + Lead Fee refunded (${data.refundResult.amount ? `₹${data.refundResult.amount}` : '1 Free Lead'})`
                    : `Unassigned (${data.refundResult.reason || 'no lead fee charge found'})`;
            }
            setMsg({ ok: true, text });
            if (onUpdated) onUpdated();
        } catch (err) {
            setMsg({ ok: false, text: err.message });
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="card" style={{ padding: 'var(--spacing-md)', border: '1px solid rgba(59,130,246,0.28)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Zap size={15} color="#3b82f6" /> Smart Dispatch & Lead Refund
                </h4>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                    {job.dispatch_mode ? `Mode: ${job.dispatch_mode}` : 'Manual'}
                </span>
            </div>

            {msg && (
                <div style={{
                    marginBottom: 8, padding: '6px 10px', borderRadius: 6, fontSize: 11.5, fontWeight: 600,
                    backgroundColor: msg.ok ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
                    color: msg.ok ? '#34d399' : '#f87171',
                    display: 'flex', alignItems: 'center', gap: 6,
                }}>
                    {msg.ok ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                    <span>{msg.text}</span>
                </div>
            )}

            {!job.technician_id ? (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                        type="button"
                        disabled={busy}
                        onClick={() => runAction({ action: 'dispatch_job' })}
                        style={{ flex: 1, padding: '7px 10px', borderRadius: 7, border: 'none', backgroundColor: '#2563eb', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                    >
                        {busy ? <Loader2 size={13} className="spin" /> : <Zap size={13} />} Push Smart Assign Offer
                    </button>
                    <button
                        type="button"
                        disabled={busy}
                        onClick={() => runAction({ action: 'dispatch_job', modeOverride: 'auto_assign' })}
                        style={{ padding: '7px 10px', borderRadius: 7, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                    >
                        Direct Auto-Assign #1
                    </button>
                </div>
            ) : (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <select
                        value={refundReason}
                        onChange={e => setRefundReason(e.target.value)}
                        style={{ flex: 1, minWidth: 160, padding: '6px 8px', borderRadius: 7, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: 12 }}
                    >
                        <option value="admin_reassign">Admin Reassign + Refund Lead</option>
                        <option value="cx_cancel">Customer Cancelled + Refund Lead</option>
                        <option value="cx_noshow">Customer No-Show + Refund Lead</option>
                    </select>
                    <button
                        type="button"
                        disabled={busy}
                        onClick={() => runAction({ action: 'reassign_and_refund', refundPreviousPartner: true, reason: refundReason })}
                        style={{ padding: '7px 11px', borderRadius: 7, border: 'none', backgroundColor: '#f59e0b', color: '#111827', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    >
                        <RotateCcw size={13} /> Unassign & Refund Lead
                    </button>
                </div>
            )}
        </div>
    );
}
