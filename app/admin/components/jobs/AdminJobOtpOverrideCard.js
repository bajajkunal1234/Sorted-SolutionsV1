'use client';

import { useState, useEffect, useCallback } from 'react';
import { KeyRound, ShieldAlert, RefreshCw, Copy, CheckCircle2, Clock } from 'lucide-react';

const PURPOSE_OPTIONS = [
    { value: 'start_job', label: 'Start Job Arrival OTP' },
    { value: 'approve_quote', label: 'Repair Estimate Approval OTP' },
    { value: 'approve_addon', label: 'Mid-Job Add-On Approval OTP' },
    { value: 'confirm_visit2', label: 'Visit 2 Schedule Confirmation OTP' },
    { value: 'inspection_close', label: 'Inspection / Visiting Fee Close OTP' },
    { value: 'end_job', label: 'End Job Completion OTP' },
];

export default function AdminJobOtpOverrideCard({ job, onOverrideIssued }) {
    const [purpose, setPurpose] = useState('start_job');
    const [reason, setReason] = useState('');
    const [ttlMinutes, setTtlMinutes] = useState(10);
    const [issuing, setIssuing] = useState(false);
    const [generatedCode, setGeneratedCode] = useState(null);
    const [history, setHistory] = useState([]);
    const [loadingHistory, setLoadingHistory] = useState(false);
    const [copied, setCopied] = useState(false);

    const loadHistory = useCallback(async () => {
        if (!job?.id) return;
        setLoadingHistory(true);
        try {
            const res = await fetch(`/api/admin/jobs/${job.id}/override-otp`, { cache: 'no-store' });
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
                setHistory(json.data);
            }
        } catch {
            // Safe ignore if table not yet migrated
        } finally {
            setLoadingHistory(false);
        }
    }, [job?.id]);

    useEffect(() => {
        loadHistory();
    }, [loadHistory]);

    const handleIssueOverride = async () => {
        if (!reason.trim()) {
            return alert('Enter a short reason after verifying with the customer on phone.');
        }
        setIssuing(true);
        setGeneratedCode(null);
        try {
            const res = await fetch(`/api/admin/jobs/${job.id}/override-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    purpose,
                    reason: reason.trim(),
                    ttlMinutes: Number(ttlMinutes) || 10,
                    issuedBy: 'Admin',
                }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.error || 'Could not issue override code');
            }
            setGeneratedCode(json);
            setReason('');
            await loadHistory();
            if (onOverrideIssued) onOverrideIssued();
        } catch (err) {
            alert(err.message);
        } finally {
            setIssuing(false);
        }
    };

    const handleCopy = () => {
        if (!generatedCode?.code) return;
        navigator.clipboard?.writeText(generatedCode.code);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
    };

    return (
        <div className="card" style={{ padding: 'var(--spacing-md)', border: '1px solid rgba(245,158,11,0.35)', backgroundColor: 'rgba(245,158,11,0.04)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h3 style={{ fontSize: '15px', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 8, color: '#f59e0b' }}>
                    <KeyRound size={17} /> Customer OTP & Time-Bound Admin Override
                </h3>
                <button
                    type="button"
                    onClick={loadHistory}
                    disabled={loadingHistory}
                    className="btn btn-secondary"
                    style={{ padding: '4px 10px', fontSize: 12, display: 'flex', alignItems: 'center', gap: 4 }}
                >
                    <RefreshCw size={12} className={loadingHistory ? 'animate-spin' : ''} /> Refresh
                </button>
            </div>

            <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 12px', lineHeight: 1.45 }}>
                If the customer cannot receive SMS OTP on-site, call the customer to confirm consent and issue a temporary override code for the partner.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 10 }}>
                <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>Gate / Purpose</label>
                    <select className="form-select" value={purpose} onChange={e => setPurpose(e.target.value)} style={{ fontSize: 12 }}>
                        {PURPOSE_OPTIONS.map(o => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                    </select>
                </div>
                <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>Expiry (Minutes)</label>
                    <select className="form-select" value={ttlMinutes} onChange={e => setTtlMinutes(Number(e.target.value))} style={{ fontSize: 12 }}>
                        <option value={5}>5 Minutes</option>
                        <option value={10}>10 Minutes</option>
                        <option value={20}>20 Minutes</option>
                        <option value={30}>30 Minutes</option>
                    </select>
                </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                <input
                    type="text"
                    className="form-input"
                    value={reason}
                    onChange={e => setReason(e.target.value)}
                    placeholder="Phone verification note (e.g. Cx has no signal, verified on landline)"
                    style={{ flex: 1, minWidth: 220, fontSize: 12 }}
                />
                <button
                    type="button"
                    className="btn"
                    disabled={issuing || !reason.trim()}
                    onClick={handleIssueOverride}
                    style={{
                        padding: '8px 14px',
                        fontSize: 12,
                        fontWeight: 700,
                        borderRadius: 'var(--radius-sm)',
                        backgroundColor: reason.trim() ? '#f59e0b' : 'rgba(245,158,11,0.2)',
                        color: reason.trim() ? '#0f172a' : 'var(--text-tertiary)',
                        border: 'none',
                        cursor: issuing || !reason.trim() ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                    }}
                >
                    <ShieldAlert size={14} /> {issuing ? 'Issuing...' : 'Issue Override Code'}
                </button>
            </div>

            {generatedCode && (
                <div style={{ padding: '12px 14px', borderRadius: 10, backgroundColor: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.35)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                    <div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#10b981', textTransform: 'uppercase' }}>
                            Active Override Code ({generatedCode.ttlMinutes} min TTL)
                        </div>
                        <div style={{ fontSize: 24, fontWeight: 900, letterSpacing: 4, color: 'var(--text-primary)', fontFamily: 'monospace', marginTop: 2 }}>
                            {generatedCode.code}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleCopy}
                        className="btn btn-secondary"
                        style={{ padding: '6px 12px', fontSize: 12, display: 'flex', alignItems: 'center', gap: 5 }}
                    >
                        {copied ? <CheckCircle2 size={14} color="#10b981" /> : <Copy size={14} />}
                        {copied ? 'Copied' : 'Copy'}
                    </button>
                </div>
            )}

            {history.length > 0 && (
                <div style={{ borderTop: '1px solid var(--border-primary)', paddingTop: 10 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-tertiary)', marginBottom: 6, textTransform: 'uppercase' }}>
                        Recent Job OTP & Override Log ({history.length})
                    </div>
                    <div style={{ display: 'grid', gap: 6, maxHeight: 160, overflowY: 'auto' }}>
                        {history.slice(0, 8).map(row => {
                            const isVerified = Boolean(row.verified_at);
                            const isExpired = !isVerified && new Date(row.expires_at).getTime() <= Date.now();
                            return (
                                <div key={row.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 8px', borderRadius: 6, backgroundColor: 'var(--bg-secondary)', fontSize: 11.5, gap: 8 }}>
                                    <div>
                                        <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                                            {PURPOSE_OPTIONS.find(p => p.value === row.purpose)?.label || row.purpose}
                                        </span>
                                        {row.is_admin_override && (
                                            <span style={{ marginLeft: 6, padding: '1px 5px', borderRadius: 4, backgroundColor: 'rgba(245,158,11,0.18)', color: '#f59e0b', fontSize: 10, fontWeight: 700 }}>
                                                OVERRIDE
                                            </span>
                                        )}
                                        <div style={{ fontSize: 10.5, color: 'var(--text-tertiary)' }}>
                                            Code: <strong style={{ fontFamily: 'monospace' }}>{row.otp_plain_preview || '••••'}</strong>
                                            {row.override_reason ? ` · ${row.override_reason}` : ''}
                                        </div>
                                    </div>
                                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                        <span style={{
                                            fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 99,
                                            backgroundColor: isVerified ? 'rgba(16,185,129,0.15)' : isExpired ? 'rgba(100,116,139,0.15)' : 'rgba(56,189,248,0.15)',
                                            color: isVerified ? '#10b981' : isExpired ? '#94a3b8' : '#38bdf8',
                                            display: 'inline-flex', alignItems: 'center', gap: 3,
                                        }}>
                                            {!isVerified && !isExpired && <Clock size={10} />}
                                            {isVerified ? 'Verified' : isExpired ? 'Expired' : 'Active'}
                                        </span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
