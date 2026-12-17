'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Zap, RefreshCw, Save, Loader2, Users, Sliders, Clock,
    CheckCircle2, AlertCircle, Play, ArrowRight, Ban, Award
} from 'lucide-react';

/**
 * Admin Smart Assign Dispatch Settings & Live Ranker Console.
 * Configures Auto-Assign vs Timed Exclusive Cascade, scoring weights,
 * Service Partner include/exclude & priority boosts, and Lead Fee Refund toggles.
 */
export default function SmartAssignSettings() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [running, setRunning] = useState(false);
    const [banner, setBanner] = useState(null);

    const [smartAssign, setSmartAssign] = useState({
        dispatchMode: 'timed_cascade',
        offerTimeoutMinutes: 5,
        allowPartnerReject: true,
        weights: { distance: 30, onTime: 25, qualityRating: 25, conversionAndLoad: 20 },
        excludedPartnerIds: [],
        partnerPriorityOverrides: {},
        refundLeadOnCxCancel: true,
        refundLeadOnCxNoShow: true,
        refundLeadOnAdminReassign: true,
    });
    const [partners, setPartners] = useState([]);
    const [openJobs, setOpenJobs] = useState([]);
    const [selectedJobId, setSelectedJobId] = useState('');
    const [candidates, setCandidates] = useState([]);
    const [recentOffers, setRecentOffers] = useState([]);

    const showBanner = (text, type = 'success') => {
        setBanner({ text, type });
        setTimeout(() => setBanner(null), 4500);
    };

    const loadAll = useCallback(async (jobId = selectedJobId) => {
        setLoading(true);
        try {
            const url = jobId ? `/api/admin/smart-assign?jobId=${encodeURIComponent(jobId)}` : '/api/admin/smart-assign';
            const res = await fetch(url, { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Failed to load Smart Assign settings');
            setSmartAssign(data.smartAssign || {});
            setPartners(data.partners || []);
            setOpenJobs(data.openJobs || []);
            setCandidates(data.candidatePreview || []);
            setRecentOffers(data.recentOffers || []);
            if (!jobId && data.openJobs?.length > 0) {
                setSelectedJobId(data.openJobs[0].id);
            }
        } catch (err) {
            showBanner(err.message, 'error');
        } finally {
            setLoading(false);
        }
    }, [selectedJobId]);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    const handleSave = async () => {
        setSaving(true);
        try {
            const res = await fetch('/api/admin/smart-assign', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'save_smart_assign_settings', smartAssign }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Save failed');
            setSmartAssign(data.smartAssign);
            showBanner('Smart Assign Dispatch settings saved!');
            await loadAll(selectedJobId);
        } catch (err) {
            showBanner(err.message, 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleDispatchSelected = async (modeOverride = null) => {
        if (!selectedJobId) return showBanner('Select an open job first', 'error');
        setRunning(true);
        try {
            const res = await fetch('/api/admin/smart-assign', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'dispatch_job', jobId: selectedJobId, modeOverride }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Dispatch failed');
            if (data.mode === 'auto_assign' && data.assigned) {
                showBanner(`Auto-assigned to #1 ${data.assigned.partner.name} (Score ${data.assigned.totalScore})`);
            } else if (data.mode === 'timed_cascade' && data.offeredTo) {
                showBanner(`Timed exclusive offer pushed to #1 ${data.offeredTo.partner.name}`);
            } else {
                showBanner('No matched rank — job released to Open Pool.');
            }
            await loadAll(selectedJobId);
        } catch (err) {
            showBanner(err.message, 'error');
        } finally {
            setRunning(false);
        }
    };

    const handleSweepCascades = async () => {
        setRunning(true);
        try {
            const res = await fetch('/api/admin/smart-assign', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'advance_cascades' }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Sweep failed');
            showBanner(`Processed ${data.processedCount || 0} expired cascade offer(s).`);
            await loadAll(selectedJobId);
        } catch (err) {
            showBanner(err.message, 'error');
        } finally {
            setRunning(false);
        }
    };

    const weightsSum = useMemo(() => {
        const w = smartAssign.weights || {};
        return (Number(w.distance) || 0) + (Number(w.onTime) || 0) + (Number(w.qualityRating) || 0) + (Number(w.conversionAndLoad) || 0);
    }, [smartAssign.weights]);

    const excludedSet = useMemo(() => new Set((smartAssign.excludedPartnerIds || []).map(String)), [smartAssign.excludedPartnerIds]);

    const toggleExclude = (partnerId) => {
        const key = String(partnerId);
        const next = excludedSet.has(key)
            ? (smartAssign.excludedPartnerIds || []).filter(id => String(id) !== key)
            : [...(smartAssign.excludedPartnerIds || []), key];
        setSmartAssign(p => ({ ...p, excludedPartnerIds: next }));
    };

    const setPriorityBoost = (partnerId, val) => {
        setSmartAssign(p => ({
            ...p,
            partnerPriorityOverrides: {
                ...(p.partnerPriorityOverrides || {}),
                [String(partnerId)]: Number(val) || 0,
            },
        }));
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
                        <Zap size={19} color="#3b82f6" /> Smart Assign Settings & Dispatch Engine
                    </h2>
                    <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        Configure Auto-Assign vs Timed Exclusive Cascades, weighted ranking, partner include/exclude priority boosts, and automatic lead fee refunds.
                    </p>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" onClick={handleSweepCascades} disabled={running} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 9, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                        <Clock size={14} /> Sweep Expired Offers
                    </button>
                    <button type="button" onClick={handleSave} disabled={saving} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 9, border: 'none', backgroundColor: 'var(--color-primary)', color: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                        {saving ? <Loader2 size={14} className="spin" /> : <Save size={14} />} Save Smart Assign Settings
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

            {/* 1. Dispatch Mode & Lead Refund Policy */}
            <div style={card}>
                <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 700 }}>Dispatch Mode, Cascade Timer & Lead Refund Rules</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12, marginBottom: 12 }}>
                    <div>
                        <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Primary Dispatch Mode</label>
                        <select style={inputStyle} value={smartAssign.dispatchMode || 'timed_cascade'} onChange={e => setSmartAssign(p => ({ ...p, dispatchMode: e.target.value }))}>
                            <option value="timed_cascade">Timed Exclusive Offer Cascade (#1 → #2 → #3 → Open Pool)</option>
                            <option value="auto_assign">Direct Auto-Assign to Rank #1</option>
                        </select>
                    </div>
                    <div>
                        <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>Exclusive Offer Window (minutes)</label>
                        <input type="number" min={1} max={60} style={inputStyle} value={smartAssign.offerTimeoutMinutes ?? 5} onChange={e => setSmartAssign(p => ({ ...p, offerTimeoutMinutes: Math.max(1, Number(e.target.value) || 5) }))} />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, backgroundColor: 'var(--bg-secondary)', fontSize: 12.5, width: '100%', cursor: 'pointer' }}>
                            <input type="checkbox" checked={smartAssign.allowPartnerReject !== false} onChange={e => setSmartAssign(p => ({ ...p, allowPartnerReject: e.target.checked }))} />
                            <span>Allow Partner Reject (Cascade Now)</span>
                        </label>
                    </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                    {[
                        { key: 'refundLeadOnCxCancel', label: 'Auto-Refund Lead Fee on Cx Cancel' },
                        { key: 'refundLeadOnCxNoShow', label: 'Auto-Refund Lead Fee on Cx No-Show' },
                        { key: 'refundLeadOnAdminReassign', label: 'Auto-Refund Lead Fee on Admin Reassign' },
                    ].map(item => (
                        <label key={item.key} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '7px 10px', borderRadius: 8, backgroundColor: 'var(--bg-secondary)', fontSize: 12, cursor: 'pointer' }}>
                            <input type="checkbox" checked={smartAssign[item.key] !== false} onChange={e => setSmartAssign(p => ({ ...p, [item.key]: e.target.checked }))} />
                            <span>{item.label}</span>
                        </label>
                    ))}
                </div>
            </div>

            {/* 2. Scoring Weights */}
            <div style={card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7 }}>
                        <Sliders size={15} color="#f59e0b" /> Parameter Scoring Weights
                    </h3>
                    <span style={{ fontSize: 12, fontWeight: 700, color: weightsSum === 100 ? '#34d399' : '#fbbf24' }}>
                        Sum: {weightsSum}% {weightsSum !== 100 ? '(auto-normalized)' : ''}
                    </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                    {[
                        { key: 'distance', label: 'Nearest / Pincode Match (%)' },
                        { key: 'onTime', label: 'On-Time Arrival & Availability (%)' },
                        { key: 'qualityRating', label: 'Cx Rating & FTFR Score (%)' },
                        { key: 'conversionAndLoad', label: 'Skill Match & Low Active Load (%)' },
                    ].map(w => (
                        <div key={w.key} style={{ padding: 10, borderRadius: 10, backgroundColor: 'var(--bg-secondary)' }}>
                            <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 5 }}>{w.label}</label>
                            <input
                                type="number"
                                min={0}
                                max={100}
                                style={inputStyle}
                                value={smartAssign.weights?.[w.key] ?? 0}
                                onChange={e => setSmartAssign(p => ({
                                    ...p,
                                    weights: { ...(p.weights || {}), [w.key]: Math.max(0, Number(e.target.value) || 0) },
                                }))}
                            />
                        </div>
                    ))}
                </div>
            </div>

            {/* 3. Include / Exclude & Partner Priority Matrix */}
            <div style={card}>
                <h3 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7 }}>
                    <Users size={15} color="#10b981" /> Service Partner Inclusion & Priority Boosts ({partners.length})
                </h3>
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                        <thead>
                            <tr style={{ borderBottom: '1px solid var(--border-primary)', textAlign: 'left', color: 'var(--text-secondary)', fontSize: 11 }}>
                                <th style={{ padding: '7px 6px' }}>Dispatch</th>
                                <th style={{ padding: '7px 6px' }}>Partner</th>
                                <th style={{ padding: '7px 6px' }}>Tier</th>
                                <th style={{ padding: '7px 6px' }}>Wallet</th>
                                <th style={{ padding: '7px 6px' }}>Rating / Done</th>
                                <th style={{ padding: '7px 6px' }}>Priority Boost (+/- pts)</th>
                            </tr>
                        </thead>
                        <tbody>
                            {partners.map(p => {
                                const isExcl = excludedSet.has(String(p.id));
                                return (
                                    <tr key={p.id} style={{ borderBottom: '1px solid var(--border-primary)', opacity: isExcl ? 0.55 : 1 }}>
                                        <td style={{ padding: '7px 6px' }}>
                                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', fontWeight: 700, color: isExcl ? '#f87171' : '#34d399' }}>
                                                <input type="checkbox" checked={!isExcl} onChange={() => toggleExclude(p.id)} />
                                                {isExcl ? 'Excluded' : 'Included'}
                                            </label>
                                        </td>
                                        <td style={{ padding: '7px 6px', fontWeight: 700 }}>{p.name} <span style={{ fontWeight: 400, color: 'var(--text-secondary)' }}>· {p.phone}</span></td>
                                        <td style={{ padding: '7px 6px', textTransform: 'capitalize' }}>{p.partner_tier || 'freelance'}</td>
                                        <td style={{ padding: '7px 6px' }}>₹{Number(p.wallet_balance || 0).toLocaleString('en-IN')}</td>
                                        <td style={{ padding: '7px 6px' }}>{p.rating || 5} ★ · {p.jobs_completed || 0} jobs</td>
                                        <td style={{ padding: '7px 6px', width: 150 }}>
                                            <input
                                                type="number"
                                                min={-50}
                                                max={50}
                                                style={{ ...inputStyle, width: 90, padding: '4px 8px' }}
                                                value={smartAssign.partnerPriorityOverrides?.[String(p.id)] ?? 0}
                                                onChange={e => setPriorityBoost(p.id, e.target.value)}
                                            />
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* 4. Live Rank Preview & Dispatch Runner */}
            <div style={card}>
                <h3 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7 }}>
                    <Play size={15} color="#3b82f6" /> Live Job Rank Simulator & Instant Dispatch
                </h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                    <select
                        style={{ ...inputStyle, flex: 1, minWidth: 260 }}
                        value={selectedJobId}
                        onChange={e => {
                            setSelectedJobId(e.target.value);
                            loadAll(e.target.value);
                        }}
                    >
                        <option value="">-- Select Open / Scheduled Job --</option>
                        {openJobs.map(j => (
                            <option key={j.id} value={j.id}>
                                #{j.job_number} · {j.appliance || j.category} · {j.customer_name} ({j.status}) {j.technician_name ? `-> ${j.technician_name}` : ''}
                            </option>
                        ))}
                    </select>
                    <button type="button" onClick={() => handleDispatchSelected(null)} disabled={running || !selectedJobId} style={{ padding: '8px 14px', borderRadius: 8, border: 'none', backgroundColor: '#10b981', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                        {running ? 'Running...' : 'Dispatch via Active Mode'}
                    </button>
                    <button type="button" onClick={() => handleDispatchSelected('auto_assign')} disabled={running || !selectedJobId} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                        Force Auto-Assign #1
                    </button>
                </div>

                {candidates.length === 0 ? (
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Select a job above to inspect live candidate ranking scores.</div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid var(--border-primary)', textAlign: 'left', color: 'var(--text-secondary)', fontSize: 11 }}>
                                    <th style={{ padding: '6px' }}>Rank</th>
                                    <th style={{ padding: '6px' }}>Partner</th>
                                    <th style={{ padding: '6px', textAlign: 'right' }}>Score</th>
                                    <th style={{ padding: '6px', textAlign: 'right' }}>Dist</th>
                                    <th style={{ padding: '6px', textAlign: 'right' }}>On-Time</th>
                                    <th style={{ padding: '6px', textAlign: 'right' }}>Quality</th>
                                    <th style={{ padding: '6px', textAlign: 'right' }}>Load/Skill</th>
                                    <th style={{ padding: '6px', textAlign: 'right' }}>Boost</th>
                                </tr>
                            </thead>
                            <tbody>
                                {candidates.map((c, idx) => (
                                    <tr key={c.partner.id} style={{ borderBottom: '1px solid var(--border-primary)' }}>
                                        <td style={{ padding: '6px', fontWeight: 800 }}>#{idx + 1}</td>
                                        <td style={{ padding: '6px', fontWeight: 700 }}>{c.partner.name} <span style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>({c.tierLabel})</span></td>
                                        <td style={{ padding: '6px', textAlign: 'right', fontWeight: 800, color: '#34d399' }}>{c.totalScore}</td>
                                        <td style={{ padding: '6px', textAlign: 'right' }}>{c.breakdown.distanceScore}{c.breakdown.distanceKm !== null ? ` (${c.breakdown.distanceKm}km)` : ''}</td>
                                        <td style={{ padding: '6px', textAlign: 'right' }}>{c.breakdown.onTimeScore}</td>
                                        <td style={{ padding: '6px', textAlign: 'right' }}>{c.breakdown.qualityScore}</td>
                                        <td style={{ padding: '6px', textAlign: 'right' }}>{c.breakdown.conversionAndLoadScore} ({c.breakdown.activeLoad} open)</td>
                                        <td style={{ padding: '6px', textAlign: 'right' }}>{c.breakdown.adminPriorityDelta >= 0 ? `+${c.breakdown.adminPriorityDelta}` : c.breakdown.adminPriorityDelta}</td>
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
