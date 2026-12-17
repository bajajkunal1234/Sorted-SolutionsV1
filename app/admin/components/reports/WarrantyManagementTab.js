'use client';

import { useState, useEffect, useCallback } from 'react';
import {
    Shield, Save, Loader2, RefreshCw, Plus, Trash2, ArrowRight,
    CheckCircle2, AlertTriangle, Wrench, X, IndianRupee
} from 'lucide-react';

const FAULT_OWNER_LABELS = {
    original_partner_workmanship: 'Partner Workmanship Fault (₹0 / Rework Penalty)',
    original_partner_part: 'Partner Defective Part (₹0 / Rework Penalty)',
    new_unrelated_issue: 'New / Unrelated Issue (Re-Invoicing Allowed w/ Approval)',
    customer_misuse: 'Customer Misuse / External Damage',
    company_dispatch: 'Company Dispatch / Support Fault',
};

/**
 * Admin Warranty Management Console & Callback Fault Attribution Engine.
 * Handles 90-day Repair Warranty vs 0-day Service/Install policy,
 * customizable repeat reasons, linked callback job creation, and Partner A -> Partner B rework transfers.
 */
export default function WarrantyManagementTab() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [busy, setBusy] = useState(false);
    const [banner, setBanner] = useState(null);

    const [warrantySettings, setWarrantySettings] = useState({
        repairWarrantyDays: 90,
        serviceWarrantyDays: 0,
        installWarrantyDays: 0,
        enablePenaltyReworkTransfer: true,
        repeatReasonOptions: [],
    });
    const [claims, setClaims] = useState([]);
    const [recentParentJobs, setRecentParentJobs] = useState([]);
    const [partners, setPartners] = useState([]);

    // New Reason Draft
    const [newReasonCode, setNewReasonCode] = useState('');
    const [newReasonLabel, setNewReasonLabel] = useState('');
    const [newReasonFault, setNewReasonFault] = useState('original_partner_workmanship');

    // Create Callback Modal / Form
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [parentJobId, setParentJobId] = useState('');
    const [cbReasonCode, setCbReasonCode] = useState('workmanship_issue');
    const [cbPartnerId, setCbPartnerId] = useState('');
    const [cbReworkAmount, setCbReworkAmount] = useState('350');
    const [cbDate, setCbDate] = useState('');
    const [cbNotes, setCbNotes] = useState('');

    // Edit Claim Modal
    const [editClaim, setEditClaim] = useState(null);
    const [editRework, setEditRework] = useState('0');
    const [editReason, setEditReason] = useState('');
    const [editPartnerId, setEditPartnerId] = useState('');

    const showBanner = (text, type = 'success') => {
        setBanner({ text, type });
        setTimeout(() => setBanner(null), 4500);
    };

    const loadAll = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/admin/warranty', { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Failed to load warranty data');
            setWarrantySettings(data.warrantySettings || {});
            setClaims(data.claims || []);
            setRecentParentJobs(data.recentParentJobs || []);
            setPartners(data.partners || []);
        } catch (err) {
            showBanner(err.message, 'error');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    const handleSaveSettings = async () => {
        setSaving(true);
        try {
            const res = await fetch('/api/admin/warranty', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'save_warranty_settings', warranty: warrantySettings }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Save failed');
            setWarrantySettings(data.warrantySettings);
            showBanner('Warranty Management settings saved!');
        } catch (err) {
            showBanner(err.message, 'error');
        } finally {
            setSaving(false);
        }
    };

    const addReasonOption = () => {
        const label = newReasonLabel.trim();
        const code = (newReasonCode.trim() || label.toLowerCase().replace(/[^a-z0-9]+/g, '_')).replace(/^_|_$/g, '');
        if (!label || !code) return showBanner('Enter a label for the repeat reason', 'error');
        setWarrantySettings(p => ({
            ...p,
            repeatReasonOptions: [
                ...(p.repeatReasonOptions || []),
                { code, label, faultOwner: newReasonFault, active: true },
            ],
        }));
        setNewReasonCode('');
        setNewReasonLabel('');
    };

    const handleCreateCallback = async (e) => {
        e.preventDefault();
        if (!parentJobId) return showBanner('Select a closed parent job', 'error');
        setBusy(true);
        try {
            const res = await fetch('/api/admin/warranty', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'create_warranty_callback',
                    parentJobId,
                    reasonCode: cbReasonCode,
                    assignedPartnerId: cbPartnerId || null,
                    reworkAmount: Number(cbReworkAmount) || 0,
                    scheduledDate: cbDate || undefined,
                    adminNotes: cbNotes,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Failed to create callback');
            showBanner(`Created Warranty Callback #${data.callbackJob?.job_number}`);
            setShowCreateModal(false);
            setCbNotes('');
            await loadAll();
        } catch (err) {
            showBanner(err.message, 'error');
        } finally {
            setBusy(false);
        }
    };

    const handleUpdateClaim = async (applyPenaltyNow = false) => {
        if (!editClaim) return;
        setBusy(true);
        try {
            const res = await fetch('/api/admin/warranty', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'update_warranty_claim',
                    claimId: editClaim.id,
                    reasonCode: editReason,
                    reworkAmount: Number(editRework) || 0,
                    assignedPartnerId: editPartnerId || null,
                    applyPenaltyNow,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update claim');
            showBanner(data.penaltyExecuted ? 'Claim updated & Rework Penalty transferred!' : 'Warranty claim updated!');
            setEditClaim(null);
            await loadAll();
        } catch (err) {
            showBanner(err.message, 'error');
        } finally {
            setBusy(false);
        }
    };

    const card = {
        backgroundColor: 'var(--bg-elevated)',
        border: '1px solid var(--border-primary)',
        borderRadius: 'var(--radius-lg)',
        padding: 16,
        marginBottom: 14,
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
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
                <div>
                    <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Shield size={19} color="#10b981" /> Warranty Management & Repeat Callbacks
                    </h2>
                    <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        90-day Repair Warranty vs 0-day Service/Install policy, fault attribution reasons, linked callbacks & Partner A → Partner B rework penalty transfers.
                    </p>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" onClick={() => setShowCreateModal(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 9, border: 'none', backgroundColor: '#f59e0b', color: '#111827', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}>
                        <Plus size={14} /> Log Warranty Callback
                    </button>
                    <button type="button" onClick={handleSaveSettings} disabled={saving} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 9, border: 'none', backgroundColor: 'var(--color-primary)', color: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                        {saving ? <Loader2 size={14} className="spin" /> : <Save size={14} />} Save Warranty Settings
                    </button>
                </div>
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

            {/* 1. Warranty Duration Policy */}
            <div style={card}>
                <h3 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 700 }}>Job Category Warranty Periods & Rework Penalty Policy</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
                    <div>
                        <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>1. Repair Jobs Warranty (Days)</label>
                        <input type="number" min={0} style={inputStyle} value={warrantySettings.repairWarrantyDays ?? 90} onChange={e => setWarrantySettings(p => ({ ...p, repairWarrantyDays: Math.max(0, Number(e.target.value) || 0) }))} />
                    </div>
                    <div>
                        <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>2. Service / Maintenance (Days)</label>
                        <input type="number" min={0} style={inputStyle} value={warrantySettings.serviceWarrantyDays ?? 0} onChange={e => setWarrantySettings(p => ({ ...p, serviceWarrantyDays: Math.max(0, Number(e.target.value) || 0) }))} />
                    </div>
                    <div>
                        <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>3. Install / Uninstall (Days)</label>
                        <input type="number" min={0} style={inputStyle} value={warrantySettings.installWarrantyDays ?? 0} onChange={e => setWarrantySettings(p => ({ ...p, installWarrantyDays: Math.max(0, Number(e.target.value) || 0) }))} />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, backgroundColor: 'var(--bg-secondary)', fontSize: 12, width: '100%', cursor: 'pointer' }}>
                            <input type="checkbox" checked={warrantySettings.enablePenaltyReworkTransfer !== false} onChange={e => setWarrantySettings(p => ({ ...p, enablePenaltyReworkTransfer: e.target.checked }))} />
                            <span>Enable Partner A → B Rework Transfer</span>
                        </label>
                    </div>
                </div>
            </div>

            {/* 2. Configurable Repeat Reasons */}
            <div style={card}>
                <h3 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 700 }}>Repeat Job Reason Codes & Fault Attribution</h3>
                <div style={{ display: 'grid', gap: 6, marginBottom: 12 }}>
                    {(warrantySettings.repeatReasonOptions || []).map((r, idx) => (
                        <div key={r.code || idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, backgroundColor: 'var(--bg-secondary)', flexWrap: 'wrap' }}>
                            <div>
                                <div style={{ fontSize: 12.5, fontWeight: 700 }}>{r.label} <span style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 500 }}>({r.code})</span></div>
                                <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{FAULT_OWNER_LABELS[r.faultOwner] || r.faultOwner}</div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setWarrantySettings(p => ({ ...p, repeatReasonOptions: (p.repeatReasonOptions || []).filter((_, i) => i !== idx) }))}
                                style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer' }}
                            >
                                <Trash2 size={14} />
                            </button>
                        </div>
                    ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 2fr auto', gap: 8 }}>
                    <input style={inputStyle} placeholder="New Reason Label (e.g. Flare Nut Gas Leak)" value={newReasonLabel} onChange={e => setNewReasonLabel(e.target.value)} />
                    <select style={inputStyle} value={newReasonFault} onChange={e => setNewReasonFault(e.target.value)}>
                        {Object.entries(FAULT_OWNER_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>{lbl}</option>
                        ))}
                    </select>
                    <button type="button" onClick={addReasonOption} style={{ padding: '7px 12px', borderRadius: 8, border: 'none', backgroundColor: '#10b981', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                        + Add Reason
                    </button>
                </div>
            </div>

            {/* 3. Active Warranty Claims Queue */}
            <div style={card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Warranty Callback Queue & Rework Transfers ({claims.length})</h3>
                    <button type="button" onClick={loadAll} style={{ padding: '5px 10px', borderRadius: 7, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: 11.5, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <RefreshCw size={12} /> Refresh
                    </button>
                </div>

                {loading ? (
                    <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 12.5 }}>Loading warranty claims...</div>
                ) : claims.length === 0 ? (
                    <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 12.5 }}>No warranty callbacks logged yet.</div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid var(--border-primary)', textAlign: 'left', color: 'var(--text-secondary)', fontSize: 11 }}>
                                    <th style={{ padding: '7px 6px' }}>Parent → Callback Job</th>
                                    <th style={{ padding: '7px 6px' }}>Customer & Appliance</th>
                                    <th style={{ padding: '7px 6px' }}>Reason / Fault Owner</th>
                                    <th style={{ padding: '7px 6px' }}>Orig (A) → Assigned (B)</th>
                                    <th style={{ padding: '7px 6px', textAlign: 'right' }}>Rework Transfer</th>
                                    <th style={{ padding: '7px 6px', textAlign: 'right' }}>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {claims.map(c => (
                                    <tr key={c.id} style={{ borderBottom: '1px solid var(--border-primary)' }}>
                                        <td style={{ padding: '8px 6px', fontWeight: 700 }}>
                                            #{c.parentJob?.job_number || '—'} → #{c.callbackJob?.job_number || '—'}
                                            <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', fontWeight: 500 }}>Status: {c.callbackJob?.status || 'open'}</div>
                                        </td>
                                        <td style={{ padding: '8px 6px' }}>
                                            {c.callbackJob?.customer_name || c.parentJob?.customer_name || '—'}
                                            <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>{c.callbackJob?.appliance || c.parentJob?.category}</div>
                                        </td>
                                        <td style={{ padding: '8px 6px' }}>
                                            <div style={{ fontWeight: 700 }}>{c.reason_label || c.reason_code}</div>
                                            <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>{FAULT_OWNER_LABELS[c.fault_owner] || c.fault_owner}</div>
                                        </td>
                                        <td style={{ padding: '8px 6px' }}>
                                            {c.originalPartnerName} → <strong>{c.assignedPartnerName}</strong>
                                        </td>
                                        <td style={{ padding: '8px 6px', textAlign: 'right', fontWeight: 800 }}>
                                            ₹{Number(c.rework_amount || 0).toLocaleString('en-IN')}
                                            <div style={{ fontSize: 10.5, color: c.penalty_applied ? '#34d399' : '#fbbf24' }}>
                                                {c.penalty_applied ? 'Transferred' : 'On Closure / Pending'}
                                            </div>
                                        </td>
                                        <td style={{ padding: '8px 6px', textAlign: 'right' }}>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setEditClaim(c);
                                                    setEditRework(String(c.rework_amount || 0));
                                                    setEditReason(c.reason_code || '');
                                                    setEditPartnerId(c.assigned_partner_id || '');
                                                }}
                                                style={{ padding: '5px 9px', borderRadius: 7, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                                            >
                                                Review / Transfer
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Log Warranty Callback Modal */}
            {showCreateModal && (
                <div onClick={() => setShowCreateModal(false)} style={{ position: 'fixed', inset: 0, zIndex: 9999, backgroundColor: 'rgba(0,0,0,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
                    <form onSubmit={handleCreateCallback} onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, ...card, padding: 20 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>Log Linked Warranty Callback (₹0 Lead Fee)</h3>
                            <button type="button" onClick={() => setShowCreateModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}><X size={18} /></button>
                        </div>
                        <div style={{ display: 'grid', gap: 10 }}>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Closed Original Job *</label>
                                <select style={inputStyle} value={parentJobId} onChange={e => setParentJobId(e.target.value)} required>
                                    <option value="">-- Select Closed Job --</option>
                                    {recentParentJobs.map(j => (
                                        <option key={j.id} value={j.id}>
                                            #{j.job_number} · {j.customer_name} · {j.appliance || j.category} ({j.job_type || 'repair'}) · Partner: {j.technician_name || '—'}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Repeat Reason *</label>
                                <select style={inputStyle} value={cbReasonCode} onChange={e => setCbReasonCode(e.target.value)}>
                                    {(warrantySettings.repeatReasonOptions || []).map(r => (
                                        <option key={r.code} value={r.code}>{r.label} ({r.faultOwner})</option>
                                    ))}
                                </select>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Assign Partner (Blank = Same Partner A)</label>
                                    <select style={inputStyle} value={cbPartnerId} onChange={e => setCbPartnerId(e.target.value)}>
                                        <option value="">Same Original Partner (A)</option>
                                        {partners.map(p => (
                                            <option key={p.id} value={p.id}>{p.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Partner A → B Rework ₹</label>
                                    <input type="number" min={0} style={inputStyle} value={cbReworkAmount} onChange={e => setCbReworkAmount(e.target.value)} />
                                </div>
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Callback Visit Date</label>
                                <input type="date" style={inputStyle} value={cbDate} onChange={e => setCbDate(e.target.value)} />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Admin Notes</label>
                                <input style={inputStyle} value={cbNotes} onChange={e => setCbNotes(e.target.value)} placeholder="Customer reported recurring symptom..." />
                            </div>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
                            <button type="button" onClick={() => setShowCreateModal(false)} style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'transparent', color: 'var(--text-secondary)', fontSize: 12, cursor: 'pointer' }}>Cancel</button>
                            <button type="submit" disabled={busy} style={{ padding: '7px 14px', borderRadius: 8, border: 'none', backgroundColor: '#10b981', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                                {busy ? 'Creating...' : 'Create Warranty Callback'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Review / Apply Rework Penalty Modal */}
            {editClaim && (
                <div onClick={() => setEditClaim(null)} style={{ position: 'fixed', inset: 0, zIndex: 9999, backgroundColor: 'rgba(0,0,0,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
                    <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 440, ...card, padding: 20 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>Review Warranty Claim · #{editClaim.callbackJob?.job_number || ''}</h3>
                            <button type="button" onClick={() => setEditClaim(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}><X size={18} /></button>
                        </div>
                        <div style={{ display: 'grid', gap: 10 }}>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Fault Reason</label>
                                <select style={inputStyle} value={editReason} onChange={e => setEditReason(e.target.value)}>
                                    {(warrantySettings.repeatReasonOptions || []).map(r => (
                                        <option key={r.code} value={r.code}>{r.label}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Assigned Partner (B)</label>
                                <select style={inputStyle} value={editPartnerId} onChange={e => setEditPartnerId(e.target.value)}>
                                    <option value="">-- Select Partner --</option>
                                    {partners.map(p => (
                                        <option key={p.id} value={p.id}>{p.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Confirmed Rework Amount (Partner A → Partner B) ₹</label>
                                <input type="number" min={0} style={inputStyle} value={editRework} onChange={e => setEditRework(e.target.value)} />
                            </div>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
                            <button type="button" disabled={busy} onClick={() => handleUpdateClaim(false)} style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                                Save Only
                            </button>
                            {!editClaim.penalty_applied && (
                                <button type="button" disabled={busy} onClick={() => handleUpdateClaim(true)} style={{ padding: '7px 12px', borderRadius: 8, border: 'none', backgroundColor: '#ef4444', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                                    Save & Transfer Penalty Now
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
