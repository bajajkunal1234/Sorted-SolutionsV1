'use client';

import { useState, useEffect, useMemo } from 'react';
import dynamic from 'next/dynamic';
import {
    Save, Loader2, CheckCircle2, AlertCircle, UserCheck, Settings,
    Award, Smartphone, Plus, Trash2, Eye, MapPin, ShieldCheck,
    Wallet, ExternalLink, X, Check, RefreshCcw, Ban, Power, History, PauseCircle
} from 'lucide-react';
import { DEFAULT_PARTNER_SETTINGS, DEFAULT_BLOCK_REASONS, CORE_APPLIANCE_OPTIONS } from '@/lib/partnerConfig';

const PincodeCoverageMap = dynamic(() => import('@/components/partner/PincodeCoverageMap'), {
    ssr: false,
    loading: () => <div style={{ height: 260, borderRadius: 12, backgroundColor: 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12.5, color: 'var(--text-tertiary)' }}>Loading Pincode Map...</div>,
});

const SUB_TABS = [
    { id: 'onboarding', label: 'Onboarding Settings', icon: Settings },
    { id: 'applications', label: 'Applications & Partners', icon: UserCheck },
    { id: 'block-reasons', label: 'Block Reasons', icon: Ban },
    { id: 'tiers', label: 'Partner Tiers (L1/L2/L3)', icon: Award },
    { id: 'app-ui', label: 'App & Home Controls', icon: Smartphone },
];

export default function PartnerAppSettings({ initialSubTab }) {
    const [activeTab, setActiveTab] = useState(initialSubTab || 'onboarding');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [settings, setSettings] = useState(DEFAULT_PARTNER_SETTINGS);
    const [partners, setPartners] = useState([]);
    const [statusBanner, setStatusBanner] = useState(null);

    // Onboarding setting helpers state
    const [newToolkitItem, setNewToolkitItem] = useState('');
    const [newLanguage, setNewLanguage] = useState('');

    // Block Reasons builder state
    const [newBlockLabel, setNewBlockLabel] = useState('');
    const [newBlockSeverity, setNewBlockSeverity] = useState('high');
    const [newBlockShowToPartner, setNewBlockShowToPartner] = useState(true);

    // Applications review state
    const [appFilter, setAppFilter] = useState('all'); // 'all' | 'submitted' | 'draft' | 'approved' | 'inactive' | 'blocked' | 'rejected'
    const [selectedPartner, setSelectedPartner] = useState(null);
    const [reviewNotes, setReviewNotes] = useState('');
    const [approveTier, setApproveTier] = useState('freelance');
    const [approveFreeLeads, setApproveFreeLeads] = useState(5);
    const [approveActivateNow, setApproveActivateNow] = useState(true);
    const [walletDelta, setWalletDelta] = useState('');
    const [walletFreeDelta, setWalletFreeDelta] = useState('');
    const [walletReason, setWalletReason] = useState('');
    const [blockToggleOn, setBlockToggleOn] = useState(false);
    const [blockReasonCode, setBlockReasonCode] = useState('');
    const [blockNotes, setBlockNotes] = useState('');
    const [blockShowToPartner, setBlockShowToPartner] = useState(true);
    const [unblockReactivate, setUnblockReactivate] = useState(false);
    const [actionBusy, setActionBusy] = useState(false);

    useEffect(() => {
        if (initialSubTab && SUB_TABS.some(t => t.id === initialSubTab)) {
            setActiveTab(initialSubTab);
        }
    }, [initialSubTab]);

    const loadAll = async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/admin/partner-settings', { cache: 'no-store' });
            const data = await res.json();
            if (data.success) {
                setSettings(data.settings || DEFAULT_PARTNER_SETTINGS);
                setPartners(data.partners || []);
            }
        } catch (err) {
            console.error('[PartnerAppSettings] load error:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAll();
    }, []);

    const showMsg = (text, type = 'success') => {
        setStatusBanner({ text, type });
        setTimeout(() => setStatusBanner(null), 4000);
    };

    const handleSaveSettings = async () => {
        setSaving(true);
        try {
            const res = await fetch('/api/admin/partner-settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'save_settings', settings }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save settings');
            setSettings(data.settings);
            showMsg('Partner App & Onboarding settings saved successfully!');
        } catch (err) {
            showMsg(err.message, 'error');
        } finally {
            setSaving(false);
        }
    };

    const handlePartnerAction = async (action, extra = {}) => {
        if (!selectedPartner) return;
        setActionBusy(true);
        try {
            const res = await fetch('/api/admin/partner-settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action,
                    technicianId: selectedPartner.id,
                    ...extra,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Action failed');

            let updatedHistory = selectedPartner.blockHistory || [];
            if (action === 'block_partner' || action === 'unblock_partner') {
                updatedHistory = [
                    {
                        id: `tmp-${Date.now()}`,
                        action: action === 'block_partner' ? 'block' : 'unblock',
                        reason_code: extra.reason_code || data.partner.blocked_reason_code || selectedPartner.blocked_reason_code,
                        reason_label: extra.reason_label || data.partner.blocked_reason_label || selectedPartner.blocked_reason_label,
                        notes: extra.notes || data.partner.blocked_notes || null,
                        actor: extra.actor || 'Admin',
                        trigger_source: 'manual',
                        created_at: new Date().toISOString(),
                    },
                    ...updatedHistory,
                ];
            }

            const mergedPartner = { ...selectedPartner, ...data.partner, blockHistory: updatedHistory };
            setSelectedPartner(mergedPartner);
            setBlockToggleOn(Boolean(data.partner.is_blocked));
            setPartners(prev => prev.map(p => p.id === data.partner.id ? { ...p, ...data.partner, blockHistory: updatedHistory } : p));
            showMsg(`Updated ${data.partner.name} (${action.replace('_', ' ')})`);
        } catch (err) {
            showMsg(err.message, 'error');
        } finally {
            setActionBusy(false);
        }
    };

    const pendingCount = useMemo(
        () => partners.filter(p => p.onboarding_status === 'submitted' || p.onboarding_status === 'revision_requested').length,
        [partners]
    );

    const blockedCount = useMemo(
        () => partners.filter(p => Boolean(p.is_blocked)).length,
        [partners]
    );

    const activeReasons = useMemo(
        () => (settings.blockReasons || DEFAULT_BLOCK_REASONS).filter(r => r.active !== false),
        [settings.blockReasons]
    );

    const openPartnerDossier = (p) => {
        setSelectedPartner(p);
        setApproveTier(p.partner_tier || 'freelance');
        setApproveFreeLeads(p.free_leads_remaining ?? settings.tiers?.[p.partner_tier || 'freelance']?.freeLeadsIncluded ?? 5);
        setApproveActivateNow(true);
        setReviewNotes(p.onboarding_review_notes || '');
        setBlockToggleOn(Boolean(p.is_blocked));
        setBlockReasonCode(p.blocked_reason_code || activeReasons[0]?.id || 'other');
        setBlockNotes(p.blocked_notes || '');
        setBlockShowToPartner(p.show_block_reason_to_partner !== false);
        setUnblockReactivate(false);
    };

    const filteredPartners = useMemo(() => {
        if (appFilter === 'all') return partners;
        if (appFilter === 'blocked') return partners.filter(p => Boolean(p.is_blocked));
        if (appFilter === 'inactive') return partners.filter(p => !p.is_blocked && (p.onboarding_status || 'approved') === 'approved' && p.is_active !== true);
        if (appFilter === 'submitted') return partners.filter(p => ['submitted', 'revision_requested'].includes(p.onboarding_status));
        if (appFilter === 'rejected') return partners.filter(p => ['rejected', 'revision_requested'].includes(p.onboarding_status));
        if (appFilter === 'approved') return partners.filter(p => !p.is_blocked && (p.onboarding_status || 'approved') === 'approved');
        return partners.filter(p => (p.onboarding_status || 'approved') === appFilter);
    }, [partners, appFilter]);

    const ob = settings.onboarding || DEFAULT_PARTNER_SETTINGS.onboarding;
    const req = ob.requiredFields || {};
    const appCfg = settings.appFeatures || DEFAULT_PARTNER_SETTINGS.appFeatures;
    const blockReasonsList = settings.blockReasons || DEFAULT_BLOCK_REASONS;

    const updateOnboarding = (patch) => setSettings(prev => ({ ...prev, onboarding: { ...prev.onboarding, ...patch } }));
    const updateReqField = (key, val) => setSettings(prev => ({
        ...prev,
        onboarding: {
            ...prev.onboarding,
            requiredFields: { ...prev.onboarding.requiredFields, [key]: val },
        },
    }));
    const updateTier = (tierId, key, val) => setSettings(prev => ({
        ...prev,
        tiers: {
            ...prev.tiers,
            [tierId]: { ...prev.tiers[tierId], [key]: val },
        },
    }));

    const card = {
        backgroundColor: 'var(--bg-elevated)',
        border: '1px solid var(--border-primary)',
        borderRadius: 'var(--radius-lg)',
        padding: 'var(--spacing-lg)',
        marginBottom: 'var(--spacing-md)',
    };

    const inputStyle = {
        width: '100%',
        padding: '8px 11px',
        borderRadius: 8,
        border: '1px solid var(--border-primary)',
        backgroundColor: 'var(--bg-primary)',
        color: 'var(--text-primary)',
        fontSize: 13,
        boxSizing: 'border-box',
    };

    if (loading) {
        return (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-secondary)' }}>
                <Loader2 size={24} className="spin" style={{ marginBottom: 8 }} />
                <div>Loading Partner App Settings...</div>
            </div>
        );
    }

    return (
        <div style={{ padding: 'var(--spacing-lg)', maxWidth: 1180, margin: '0 auto', width: '100%', boxSizing: 'border-box' }}>
            {/* Top Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
                <div>
                    <h2 style={{ margin: 0, fontSize: 'var(--font-size-xl)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Smartphone size={22} color="#f59e0b" /> Partner App & Onboarding Settings
                    </h2>
                    <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
                        Configure self-onboarding on <code>/partner</code>, KYC requirements, skill quizzes, L1/L2/L3 tier rules, and review partner applications.
                    </p>
                </div>

                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <a
                        href="/partner"
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-secondary"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none', fontSize: 12.5 }}
                    >
                        <ExternalLink size={14} /> Open /partner App
                    </a>
                    <button
                        type="button"
                        onClick={handleSaveSettings}
                        disabled={saving}
                        className="btn btn-primary"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                        {saving ? <Loader2 size={15} className="spin" /> : <Save size={15} />}
                        <span>{saving ? 'Saving...' : 'Save Settings'}</span>
                    </button>
                </div>
            </div>

            {statusBanner && (
                <div style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    marginBottom: 14,
                    fontSize: 13,
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    backgroundColor: statusBanner.type === 'error' ? 'rgba(239,68,68,0.12)' : 'rgba(16,185,129,0.12)',
                    border: `1px solid ${statusBanner.type === 'error' ? '#ef4444' : '#10b981'}`,
                    color: statusBanner.type === 'error' ? '#ef4444' : '#10b981',
                }}>
                    {statusBanner.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
                    <span>{statusBanner.text}</span>
                </div>
            )}

            {/* Sub-Tab Selector */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 18, borderBottom: '1px solid var(--border-primary)', paddingBottom: 10 }}>
                {SUB_TABS.map(tab => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id)}
                            style={{
                                padding: '8px 14px',
                                borderRadius: 10,
                                border: '1px solid ' + (active ? 'var(--color-primary)' : 'var(--border-primary)'),
                                backgroundColor: active ? 'var(--color-primary)' : 'var(--bg-elevated)',
                                color: active ? '#ffffff' : 'var(--text-secondary)',
                                fontSize: 13,
                                fontWeight: 600,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 7,
                                cursor: 'pointer',
                            }}
                        >
                            <Icon size={15} />
                            <span>{tab.label}</span>
                            {tab.id === 'applications' && pendingCount > 0 && (
                                <span style={{
                                    padding: '1px 7px',
                                    borderRadius: 999,
                                    backgroundColor: active ? '#ffffff' : '#f59e0b',
                                    color: active ? 'var(--color-primary)' : '#0f172a',
                                    fontSize: 11,
                                    fontWeight: 800,
                                }}>
                                    {pendingCount}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            {/* ═══════════════ TAB 1: ONBOARDING SETTINGS ═══════════════ */}
            {activeTab === 'onboarding' && (
                <div>
                    <div style={card}>
                        <h3 style={{ margin: '0 0 12px', fontSize: 15.5, fontWeight: 700 }}>Self-Onboarding Rules & Welcome Copy</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, marginBottom: 14 }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 10, borderRadius: 8, backgroundColor: 'var(--bg-secondary)', cursor: 'pointer', fontSize: 13 }}>
                                <input type="checkbox" checked={ob.allowSelfOnboarding !== false} onChange={e => updateOnboarding({ allowSelfOnboarding: e.target.checked })} />
                                <span><strong>Allow Self-Onboarding</strong> on <code>/partner</code></span>
                            </label>
                            <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 10, borderRadius: 8, backgroundColor: 'var(--bg-secondary)', cursor: 'pointer', fontSize: 13 }}>
                                <input type="checkbox" checked={ob.requireOtpVerification !== false} onChange={e => updateOnboarding({ requireOtpVerification: e.target.checked })} />
                                <span><strong>Require Mobile OTP</strong> on join</span>
                            </label>
                            <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 10, borderRadius: 8, backgroundColor: 'var(--bg-secondary)', cursor: 'pointer', fontSize: 13 }}>
                                <input type="checkbox" checked={Boolean(ob.autoApproveL1)} onChange={e => updateOnboarding({ autoApproveL1: e.target.checked })} />
                                <span><strong>Auto-Approve L1</strong> if Quiz passes</span>
                            </label>
                            <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 10, borderRadius: 8, backgroundColor: 'var(--bg-secondary)', cursor: 'pointer', fontSize: 13 }}>
                                <input type="checkbox" checked={ob.showOnboardingBannerOnHome !== false} onChange={e => updateOnboarding({ showOnboardingBannerOnHome: e.target.checked })} />
                                <span>Show Onboarding Wizard on <strong>Home Tab</strong></span>
                            </label>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 12 }}>
                            <div>
                                <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Starting Partner Tier</label>
                                <select style={inputStyle} value={ob.defaultStartingTier || 'freelance'} onChange={e => updateOnboarding({ defaultStartingTier: e.target.value })}>
                                    <option value="freelance">Level 1 — Freelancer</option>
                                    <option value="hybrid">Level 2 — Hybrid</option>
                                    <option value="salaried">Level 3 — Salaried</option>
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Minimum Quiz Pass Score (%)</label>
                                <input type="number" min="0" max="100" style={inputStyle} value={ob.minPassScorePercent ?? 60} onChange={e => updateOnboarding({ minPassScorePercent: Number(e.target.value) })} />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Minimum Target Pincodes</label>
                                <input type="number" min="1" max="50" style={inputStyle} value={req.minPincodes ?? 2} onChange={e => updateReqField('minPincodes', Number(e.target.value))} />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Default Radius (km)</label>
                                <input type="number" min="1" max="30" style={inputStyle} value={ob.defaultRadiusKm ?? 6} onChange={e => updateOnboarding({ defaultRadiusKm: Number(e.target.value) })} />
                            </div>
                        </div>

                        <div style={{ display: 'grid', gap: 10 }}>
                            <div>
                                <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Welcome Headline</label>
                                <input style={inputStyle} value={ob.welcomeHeadline || ''} onChange={e => updateOnboarding({ welcomeHeadline: e.target.value })} />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Welcome Subtitle</label>
                                <input style={inputStyle} value={ob.welcomeSubtitle || ''} onChange={e => updateOnboarding({ welcomeSubtitle: e.target.value })} />
                            </div>
                        </div>
                    </div>

                    {/* Wizard Steps + Required Documents Matrix */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
                        <div style={card}>
                            <h3 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 700 }}>Wizard Steps (Enable & Rename)</h3>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {(ob.steps || []).map((st, idx) => (
                                    <div key={st.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                        <input
                                            type="checkbox"
                                            checked={st.enabled !== false}
                                            onChange={e => {
                                                const next = [...ob.steps];
                                                next[idx] = { ...st, enabled: e.target.checked };
                                                updateOnboarding({ steps: next });
                                            }}
                                        />
                                        <span style={{ fontSize: 12, fontWeight: 700, minWidth: 76, color: 'var(--text-tertiary)' }}>{st.id}</span>
                                        <input
                                            style={inputStyle}
                                            value={st.title}
                                            onChange={e => {
                                                const next = [...ob.steps];
                                                next[idx] = { ...st, title: e.target.value };
                                                updateOnboarding({ steps: next });
                                            }}
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div style={card}>
                            <h3 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 700 }}>Mandatory Documents & Fields</h3>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                {[
                                    ['selfie', 'Live Selfie'],
                                    ['aadhaar', 'Aadhaar Card'],
                                    ['pan', 'PAN Card'],
                                    ['drivingLicence', 'Driving Licence'],
                                    ['policeVerification', 'Police Verification'],
                                    ['bankDetails', 'Bank Account + IFSC'],
                                    ['cancelledCheque', 'Cancelled Cheque'],
                                    ['toolkitPhoto', 'Toolkit Photo'],
                                    ['introVideo', '30s Intro Video'],
                                    ['emergencyContact', 'Family Emergency Contact'],
                                    ['pastWorkplace', 'Past Experience'],
                                    ['email', 'Email Address'],
                                ].map(([k, lbl]) => (
                                    <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, cursor: 'pointer', padding: '5px 8px', borderRadius: 6, backgroundColor: 'var(--bg-secondary)' }}>
                                        <input type="checkbox" checked={Boolean(req[k])} onChange={e => updateReqField(k, e.target.checked)} />
                                        <span>{lbl}</span>
                                    </label>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Toolkit & Language Options */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
                        <div style={card}>
                            <h3 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 700 }}>Toolkit Checklist Options</h3>
                            <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                                <input style={inputStyle} value={newToolkitItem} onChange={e => setNewToolkitItem(e.target.value)} placeholder="Add tool (e.g. Anemometer)..." />
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => {
                                        if (!newToolkitItem.trim()) return;
                                        updateOnboarding({ toolkitOptions: [...(ob.toolkitOptions || []), newToolkitItem.trim()] });
                                        setNewToolkitItem('');
                                    }}
                                >
                                    <Plus size={15} />
                                </button>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                {(ob.toolkitOptions || []).map((t, i) => (
                                    <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999, backgroundColor: 'var(--bg-secondary)', fontSize: 12, border: '1px solid var(--border-primary)' }}>
                                        <span>{t}</span>
                                        <button type="button" onClick={() => updateOnboarding({ toolkitOptions: ob.toolkitOptions.filter((_, idx) => idx !== i) })} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 0 }}>
                                            <X size={12} />
                                        </button>
                                    </span>
                                ))}
                            </div>
                        </div>

                        <div style={card}>
                            <h3 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 700 }}>Languages Spoken Options</h3>
                            <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                                <input style={inputStyle} value={newLanguage} onChange={e => setNewLanguage(e.target.value)} placeholder="Add language..." />
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => {
                                        if (!newLanguage.trim()) return;
                                        updateOnboarding({ languageOptions: [...(ob.languageOptions || []), newLanguage.trim()] });
                                        setNewLanguage('');
                                    }}
                                >
                                    <Plus size={15} />
                                </button>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                {(ob.languageOptions || []).map((l, i) => (
                                    <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999, backgroundColor: 'var(--bg-secondary)', fontSize: 12, border: '1px solid var(--border-primary)' }}>
                                        <span>{l}</span>
                                        <button type="button" onClick={() => updateOnboarding({ languageOptions: ob.languageOptions.filter((_, idx) => idx !== i) })} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 0 }}>
                                            <X size={12} />
                                        </button>
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Code of Conduct Clauses */}
                    <div style={card}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                            <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 700 }}>Code of Conduct & Partner Agreement Clauses</h3>
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => updateOnboarding({
                                    agreementClauses: [
                                        ...(ob.agreementClauses || []),
                                        { id: `clause_${Date.now()}`, title: 'New Partner Clause', text: '', required: true },
                                    ],
                                })}
                            >
                                <Plus size={14} /> Add Clause
                            </button>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            {(ob.agreementClauses || []).map((cl, idx) => (
                                <div key={cl.id} style={{ padding: 12, borderRadius: 10, backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-primary)', display: 'grid', gap: 8 }}>
                                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                        <input
                                            style={{ ...inputStyle, fontWeight: 700 }}
                                            value={cl.title}
                                            onChange={e => {
                                                const next = [...ob.agreementClauses];
                                                next[idx] = { ...cl, title: e.target.value };
                                                updateOnboarding({ agreementClauses: next });
                                            }}
                                        />
                                        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, whiteSpace: 'nowrap' }}>
                                            <input
                                                type="checkbox"
                                                checked={cl.required !== false}
                                                onChange={e => {
                                                    const next = [...ob.agreementClauses];
                                                    next[idx] = { ...cl, required: e.target.checked };
                                                    updateOnboarding({ agreementClauses: next });
                                                }}
                                            /> Required
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => updateOnboarding({ agreementClauses: ob.agreementClauses.filter((_, i) => i !== idx) })}
                                            style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                                        >
                                            <Trash2 size={15} />
                                        </button>
                                    </div>
                                    <textarea
                                        style={{ ...inputStyle, minHeight: 54 }}
                                        value={cl.text}
                                        onChange={e => {
                                            const next = [...ob.agreementClauses];
                                            next[idx] = { ...cl, text: e.target.value };
                                            updateOnboarding({ agreementClauses: next });
                                        }}
                                    />
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Screening Quiz Builder */}
                    <div style={card}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 700 }}>Trade & Policy Screening Quiz</h3>
                                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Auto-filtered during onboarding by the partner's selected appliances (+ General policy).</div>
                            </div>
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => updateOnboarding({
                                    quizQuestions: [
                                        ...(ob.quizQuestions || []),
                                        { id: `q_${Date.now()}`, category: 'general', question: 'New question?', options: ['Option A', 'Option B', 'Option C', 'Option D'], correctIndex: 0 },
                                    ],
                                })}
                            >
                                <Plus size={14} /> Add Question
                            </button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                            {(ob.quizQuestions || []).map((q, qIdx) => (
                                <div key={q.id} style={{ padding: 12, borderRadius: 10, backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-primary)', display: 'grid', gap: 8 }}>
                                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                        <select
                                            style={{ ...inputStyle, width: 170 }}
                                            value={q.category || 'general'}
                                            onChange={e => {
                                                const next = [...ob.quizQuestions];
                                                next[qIdx] = { ...q, category: e.target.value };
                                                updateOnboarding({ quizQuestions: next });
                                            }}
                                        >
                                            <option value="general">General Policy</option>
                                            {CORE_APPLIANCE_OPTIONS.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                                        </select>
                                        <input
                                            style={inputStyle}
                                            value={q.question}
                                            onChange={e => {
                                                const next = [...ob.quizQuestions];
                                                next[qIdx] = { ...q, question: e.target.value };
                                                updateOnboarding({ quizQuestions: next });
                                            }}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => updateOnboarding({ quizQuestions: ob.quizQuestions.filter((_, i) => i !== qIdx) })}
                                            style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                                        >
                                            <Trash2 size={15} />
                                        </button>
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                                        {(q.options || []).map((opt, oIdx) => (
                                            <div key={oIdx} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                                <input
                                                    type="radio"
                                                    name={`admin-q-${q.id}`}
                                                    checked={Number(q.correctIndex) === oIdx}
                                                    onChange={() => {
                                                        const next = [...ob.quizQuestions];
                                                        next[qIdx] = { ...q, correctIndex: oIdx };
                                                        updateOnboarding({ quizQuestions: next });
                                                    }}
                                                    title="Mark as correct option"
                                                />
                                                <input
                                                    style={inputStyle}
                                                    value={opt}
                                                    onChange={e => {
                                                        const next = [...ob.quizQuestions];
                                                        const opts = [...q.options];
                                                        opts[oIdx] = e.target.value;
                                                        next[qIdx] = { ...q, options: opts };
                                                        updateOnboarding({ quizQuestions: next });
                                                    }}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* ═══════════════ TAB 2: APPLICATIONS & PARTNER REVIEW QUEUE ═══════════════ */}
            {activeTab === 'applications' && (
                <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {[
                                ['all', `All (${partners.length})`],
                                ['submitted', `Pending Review (${pendingCount})`],
                                ['draft', `In Onboarding (${partners.filter(p => p.onboarding_status === 'draft').length})`],
                                ['approved', `Approved (${partners.filter(p => !p.is_blocked && (p.onboarding_status || 'approved') === 'approved').length})`],
                                ['inactive', `Inactive (${partners.filter(p => !p.is_blocked && (p.onboarding_status || 'approved') === 'approved' && p.is_active !== true).length})`],
                                ['blocked', `Blocked (${blockedCount})`],
                                ['rejected', 'Declined / Revision'],
                            ].map(([id, lbl]) => (
                                <button
                                    key={id}
                                    type="button"
                                    onClick={() => setAppFilter(id)}
                                    className={appFilter === id ? 'btn btn-primary' : 'btn btn-secondary'}
                                    style={{
                                        fontSize: 12,
                                        padding: '6px 12px',
                                        ...(id === 'blocked' && blockedCount > 0 && appFilter !== 'blocked' ? { borderColor: '#ef4444', color: '#ef4444' } : {}),
                                    }}
                                >
                                    {lbl}
                                </button>
                            ))}
                        </div>
                        <button type="button" onClick={loadAll} className="btn btn-secondary" style={{ fontSize: 12 }}>
                            <RefreshCcw size={14} /> Refresh
                        </button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 12 }}>
                        {filteredPartners.map(p => {
                            const st = p.onboarding_status || 'approved';
                            const tier = p.partner_tier || 'freelance';
                            const badgeColor = st === 'approved' ? '#10b981' : st === 'submitted' ? '#3b82f6' : st === 'rejected' ? '#ef4444' : '#f59e0b';
                            return (
                                <div
                                    key={p.id}
                                    style={{
                                        ...card,
                                        marginBottom: 0,
                                        cursor: 'pointer',
                                        borderColor: p.is_blocked ? 'rgba(239, 68, 68, 0.55)' : 'var(--border-primary)',
                                    }}
                                    onClick={() => openPartnerDossier(p)}
                                >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                                        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                                            {p.photo_url ? (
                                                <img src={p.photo_url} alt={p.name} style={{ width: 42, height: 42, borderRadius: '50%', objectFit: 'cover' }} />
                                            ) : (
                                                <div style={{ width: 42, height: 42, borderRadius: '50%', backgroundColor: 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>
                                                    {(p.name || 'P')[0]}
                                                </div>
                                            )}
                                            <div>
                                                <div style={{ fontWeight: 700, fontSize: 14.5 }}>{p.name}</div>
                                                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{p.phone}</div>
                                            </div>
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                                            <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 10.5, fontWeight: 800, backgroundColor: `${badgeColor}20`, color: badgeColor, textTransform: 'uppercase' }}>
                                                {st.replace('_', ' ')}
                                            </span>
                                            {p.is_blocked ? (
                                                <span style={{ padding: '2px 7px', borderRadius: 999, fontSize: 10, fontWeight: 800, backgroundColor: 'rgba(239,68,68,0.16)', color: '#ef4444', textTransform: 'uppercase' }}>
                                                    BLOCKED
                                                </span>
                                            ) : (
                                                <span style={{ padding: '2px 7px', borderRadius: 999, fontSize: 10, fontWeight: 700, backgroundColor: p.is_active === true ? 'rgba(16,185,129,0.12)' : 'rgba(148,163,184,0.18)', color: p.is_active === true ? '#10b981' : '#94a3b8', textTransform: 'uppercase' }}>
                                                    {p.is_active === true ? 'ACTIVE' : 'INACTIVE'}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    {p.is_blocked && p.blocked_reason_label && (
                                        <div style={{ marginTop: 8, padding: '5px 8px', borderRadius: 6, backgroundColor: 'rgba(239,68,68,0.1)', color: '#f87171', fontSize: 11.5, fontWeight: 600 }}>
                                            Blocked: {p.blocked_reason_label}
                                        </div>
                                    )}
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10, fontSize: 11.5, color: 'var(--text-secondary)' }}>
                                        <span>Tier: <strong>{tier.toUpperCase()}</strong></span>
                                        <span>• Pincodes: <strong>{(p.service_pincodes || []).length}</strong></span>
                                        <span>• Wallet: <strong>₹{p.wallet_balance || 0}</strong></span>
                                        <span>• Free Leads: <strong>{p.free_leads_remaining ?? 0}</strong></span>
                                        {p.quiz_score != null && <span>• Quiz: <strong>{p.quiz_score}%</strong></span>}
                                    </div>
                                    <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-tertiary)' }}>
                                        <span>Jobs Closed: {p.jobStats?.closed || 0}</span>
                                        <span style={{ color: 'var(--color-primary)', fontWeight: 700 }}>Inspect / Block / Review →</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* ═══════════════ TAB 2B: EXTENSIBLE PARTNER BLOCK REASONS ═══════════════ */}
            {activeTab === 'block-reasons' && (
                <div>
                    <div style={card}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7 }}>
                                    <Ban size={17} color="#ef4444" /> Partner ID Block Reasons Catalog
                                </h3>
                                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                                    Configure all manual & upcoming automated reasons a Partner ID can be blocked. Click "Save Settings" at top-right after adding/editing reasons.
                                </div>
                            </div>
                        </div>

                        {/* Add New Block Reason Bar */}
                        <div style={{ padding: 12, borderRadius: 10, backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-primary)', marginBottom: 14 }}>
                            <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>+ Add New Block Reason</div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px auto auto', gap: 8, alignItems: 'center' }}>
                                <input
                                    style={inputStyle}
                                    value={newBlockLabel}
                                    onChange={e => setNewBlockLabel(e.target.value)}
                                    placeholder="e.g. Repeated Customer Dress Code Violation"
                                />
                                <select style={inputStyle} value={newBlockSeverity} onChange={e => setNewBlockSeverity(e.target.value)}>
                                    <option value="low">Severity: Low</option>
                                    <option value="medium">Severity: Medium</option>
                                    <option value="high">Severity: High</option>
                                    <option value="critical">Severity: Critical</option>
                                </select>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, whiteSpace: 'nowrap', cursor: 'pointer' }}>
                                    <input type="checkbox" checked={newBlockShowToPartner} onChange={e => setNewBlockShowToPartner(e.target.checked)} />
                                    <span>Show to Partner</span>
                                </label>
                                <button
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={() => {
                                        const label = newBlockLabel.trim();
                                        if (!label) return;
                                        const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 42) || `reason_${Date.now()}`;
                                        const id = blockReasonsList.some(r => r.id === slug) ? `${slug}_${Date.now().toString().slice(-4)}` : slug;
                                        setSettings(prev => ({
                                            ...prev,
                                            blockReasons: [
                                                ...(prev.blockReasons || DEFAULT_BLOCK_REASONS),
                                                { id, label, severity: newBlockSeverity, showToPartner: newBlockShowToPartner, active: true },
                                            ],
                                        }));
                                        setNewBlockLabel('');
                                        showMsg('Added block reason locally — click Save Settings to publish');
                                    }}
                                >
                                    <Plus size={14} /> Add Reason
                                </button>
                            </div>
                        </div>

                        {/* Existing Block Reasons List */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {blockReasonsList.map((reason, idx) => (
                                <div key={reason.id} style={{ display: 'grid', gridTemplateColumns: '1fr 130px auto auto auto', gap: 8, alignItems: 'center', padding: 10, borderRadius: 10, backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-primary)' }}>
                                    <div>
                                        <input
                                            style={{ ...inputStyle, fontWeight: 600 }}
                                            value={reason.label}
                                            onChange={e => {
                                                const next = [...blockReasonsList];
                                                next[idx] = { ...reason, label: e.target.value };
                                                setSettings(prev => ({ ...prev, blockReasons: next }));
                                            }}
                                        />
                                        <div style={{ fontSize: 10.5, color: 'var(--text-tertiary)', fontFamily: 'monospace', marginTop: 2 }}>
                                            code: {reason.id}
                                        </div>
                                    </div>
                                    <select
                                        style={inputStyle}
                                        value={reason.severity || 'medium'}
                                        onChange={e => {
                                            const next = [...blockReasonsList];
                                            next[idx] = { ...reason, severity: e.target.value };
                                            setSettings(prev => ({ ...prev, blockReasons: next }));
                                        }}
                                    >
                                        <option value="low">Low</option>
                                        <option value="medium">Medium</option>
                                        <option value="high">High</option>
                                        <option value="critical">Critical</option>
                                    </select>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, whiteSpace: 'nowrap', cursor: 'pointer' }}>
                                        <input
                                            type="checkbox"
                                            checked={reason.showToPartner !== false}
                                            onChange={e => {
                                                const next = [...blockReasonsList];
                                                next[idx] = { ...reason, showToPartner: e.target.checked };
                                                setSettings(prev => ({ ...prev, blockReasons: next }));
                                            }}
                                        />
                                        <span>Visible</span>
                                    </label>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, whiteSpace: 'nowrap', cursor: 'pointer' }}>
                                        <input
                                            type="checkbox"
                                            checked={reason.active !== false}
                                            onChange={e => {
                                                const next = [...blockReasonsList];
                                                next[idx] = { ...reason, active: e.target.checked };
                                                setSettings(prev => ({ ...prev, blockReasons: next }));
                                            }}
                                        />
                                        <span>Enabled</span>
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setSettings(prev => ({ ...prev, blockReasons: blockReasonsList.filter((_, i) => i !== idx) }))}
                                        style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 4 }}
                                        title="Remove reason"
                                    >
                                        <Trash2 size={15} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* ═══════════════ TAB 3: PARTNER TIERS (L1 / L2 / L3) ═══════════════ */}
            {activeTab === 'tiers' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
                    {['freelance', 'hybrid', 'salaried'].map(tid => {
                        const t = settings.tiers?.[tid] || DEFAULT_PARTNER_SETTINGS.tiers[tid];
                        return (
                            <div key={tid} style={{ ...card, marginBottom: 0, borderTop: `4px solid ${t.badgeColor}` }}>
                                <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 800 }}>
                                    Level {t.level}: {t.label}
                                </h3>
                                <div style={{ display: 'grid', gap: 10, fontSize: 12.5 }}>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                        <div>
                                            <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Lead Fee (₹)</label>
                                            <input type="number" style={inputStyle} value={t.leadFee ?? 0} onChange={e => updateTier(tid, 'leadFee', Number(e.target.value))} />
                                        </div>
                                        <div>
                                            <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Free Leads Grant</label>
                                            <input type="number" style={inputStyle} value={t.freeLeadsIncluded ?? 0} onChange={e => updateTier(tid, 'freeLeadsIncluded', Number(e.target.value))} />
                                        </div>
                                        <div>
                                            <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Min Wallet Balance (₹)</label>
                                            <input type="number" style={inputStyle} value={t.minWalletBalance ?? 0} onChange={e => updateTier(tid, 'minWalletBalance', Number(e.target.value))} />
                                        </div>
                                        <div>
                                            <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Commission Cap (%)</label>
                                            <input type="number" style={inputStyle} value={t.commissionCapPercent ?? 0} onChange={e => updateTier(tid, 'commissionCapPercent', Number(e.target.value))} />
                                        </div>
                                        <div>
                                            <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Basic Salary (₹)</label>
                                            <input type="number" style={inputStyle} value={t.basicSalary ?? ''} placeholder="Fixed payroll" onChange={e => updateTier(tid, 'basicSalary', e.target.value === '' ? null : Number(e.target.value))} />
                                        </div>
                                        <div>
                                            <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Salary Unlock (Jobs)</label>
                                            <input type="number" style={inputStyle} value={t.salaryEligibilityJobs ?? 0} onChange={e => updateTier(tid, 'salaryEligibilityJobs', Number(e.target.value))} />
                                        </div>
                                        <div>
                                            <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Max Incentive Cap (₹)</label>
                                            <input type="number" style={inputStyle} value={t.incentiveCap ?? 0} onChange={e => updateTier(tid, 'incentiveCap', Number(e.target.value))} />
                                        </div>
                                        <div>
                                            <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Promo Gate (Jobs)</label>
                                            <input type="number" style={inputStyle} value={t.minJobsToPromote ?? 0} onChange={e => updateTier(tid, 'minJobsToPromote', Number(e.target.value))} />
                                        </div>
                                    </div>

                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                        <div>
                                            <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>T-Shirt Rule</label>
                                            <select style={inputStyle} value={t.tshirtPolicy} onChange={e => updateTier(tid, 'tshirtPolicy', e.target.value)}>
                                                <option value="optional">Optional</option>
                                                <option value="compulsory">Compulsory</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Locations Control</label>
                                            <select style={inputStyle} value={t.locationsControl} onChange={e => updateTier(tid, 'locationsControl', e.target.value)}>
                                                <option value="technician">Decided by Partner</option>
                                                <option value="company">Decided by Company</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Toolkit Source</label>
                                            <select style={inputStyle} value={t.toolkitPolicy} onChange={e => updateTier(tid, 'toolkitPolicy', e.target.value)}>
                                                <option value="own">Own Toolkit</option>
                                                <option value="company">Company Provided</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Spare Parts</label>
                                            <select style={inputStyle} value={t.sparePartsPolicy} onChange={e => updateTier(tid, 'sparePartsPolicy', e.target.value)}>
                                                <option value="technician">Partner Sources</option>
                                                <option value="company">Company Provides</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div>
                                        <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Working Hours Rule</label>
                                        <input style={inputStyle} value={t.workingHours || ''} onChange={e => updateTier(tid, 'workingHours', e.target.value)} />
                                    </div>

                                    <div style={{ display: 'flex', gap: 14 }}>
                                        <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                                            <input type="checkbox" checked={Boolean(t.insuranceCovered)} onChange={e => updateTier(tid, 'insuranceCovered', e.target.checked)} />
                                            <span>Insurance Covered</span>
                                        </label>
                                        <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                                            <input type="checkbox" checked={t.travelPaidBy === 'company'} onChange={e => updateTier(tid, 'travelPaidBy', e.target.checked ? 'company' : 'technician')} />
                                            <span>Travel Paid by Company</span>
                                        </label>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* ═══════════════ TAB 4: PARTNER APP UI & CONTROLS ═══════════════ */}
            {activeTab === 'app-ui' && (
                <div style={card}>
                    <h3 style={{ margin: '0 0 12px', fontSize: 15.5, fontWeight: 700 }}>Partner App Shell, Tabs & Emergency Config</h3>
                    <div style={{ display: 'grid', gap: 12 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                            <div>
                                <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Emergency SOS Phone</label>
                                <input style={inputStyle} value={appCfg.emergencyPhone || ''} onChange={e => setSettings(p => ({ ...p, appFeatures: { ...p.appFeatures, emergencyPhone: e.target.value } }))} />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Help Desk WhatsApp</label>
                                <input style={inputStyle} value={appCfg.helpWhatsapp || ''} onChange={e => setSettings(p => ({ ...p, appFeatures: { ...p.appFeatures, helpWhatsapp: e.target.value } }))} />
                            </div>
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Homepage Announcement Banner</label>
                            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                                <input style={inputStyle} value={appCfg.homeAnnouncement || ''} onChange={e => setSettings(p => ({ ...p, appFeatures: { ...p.appFeatures, homeAnnouncement: e.target.value } }))} />
                                <label style={{ display: 'flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap', fontSize: 12.5 }}>
                                    <input type="checkbox" checked={appCfg.bannerActive !== false} onChange={e => setSettings(p => ({ ...p, appFeatures: { ...p.appFeatures, bannerActive: e.target.checked } }))} /> Show
                                </label>
                            </div>
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>Enabled Bottom Navigation Tabs & Header Widgets</label>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                                {['home', 'new', 'ongoing', 'target', 'money'].map(tId => (
                                    <label key={tId} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 8, backgroundColor: 'var(--bg-secondary)', fontSize: 12.5, textTransform: 'capitalize', cursor: 'pointer' }}>
                                        <input
                                            type="checkbox"
                                            checked={appCfg.enabledTabs?.[tId] !== false}
                                            onChange={e => setSettings(p => ({
                                                ...p,
                                                appFeatures: {
                                                    ...p.appFeatures,
                                                    enabledTabs: { ...p.appFeatures.enabledTabs, [tId]: e.target.checked },
                                                },
                                            }))}
                                        />
                                        <span>Tab: {tId}</span>
                                    </label>
                                ))}
                                <label style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 8, backgroundColor: 'var(--bg-secondary)', fontSize: 12.5, cursor: 'pointer' }}>
                                    <input type="checkbox" checked={appCfg.showCoinsBadge !== false} onChange={e => setSettings(p => ({ ...p, appFeatures: { ...p.appFeatures, showCoinsBadge: e.target.checked } }))} />
                                    <span>Credits/Coins Badge</span>
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 8, backgroundColor: 'var(--bg-secondary)', fontSize: 12.5, cursor: 'pointer' }}>
                                    <input type="checkbox" checked={appCfg.showEmergencyButton !== false} onChange={e => setSettings(p => ({ ...p, appFeatures: { ...p.appFeatures, showEmergencyButton: e.target.checked } }))} />
                                    <span>Emergency Button</span>
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 8, backgroundColor: 'var(--bg-secondary)', fontSize: 12.5, cursor: 'pointer' }}>
                                    <input type="checkbox" checked={appCfg.showHelpPill !== false} onChange={e => setSettings(p => ({ ...p, appFeatures: { ...p.appFeatures, showHelpPill: e.target.checked } }))} />
                                    <span>Floating Help Pill</span>
                                </label>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ═══════════════ PARTNER APPLICATION DOSSIER MODAL ═══════════════ */}
            {selectedPartner && (
                <div onClick={() => setSelectedPartner(null)} style={{ position: 'fixed', inset: 0, zIndex: 9999, backgroundColor: 'rgba(0,0,0,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
                    <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 860, maxHeight: '92vh', overflowY: 'auto', backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-primary)', borderRadius: 16, padding: 20 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                                {selectedPartner.photo_url && (
                                    <img src={selectedPartner.photo_url} alt={selectedPartner.name} style={{ width: 52, height: 52, borderRadius: '50%', objectFit: 'cover' }} />
                                )}
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>{selectedPartner.name}</h3>
                                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                                        {selectedPartner.phone} · Onboarding: <strong>{selectedPartner.onboarding_status || 'approved'}</strong> · Tier: <strong>{selectedPartner.partner_tier || 'freelance'}</strong>
                                    </div>
                                </div>
                            </div>
                            <button type="button" onClick={() => setSelectedPartner(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}><X size={20} /></button>
                        </div>

                        {/* ── ACTIVE STATUS & PARTNER ID BLOCK TOGGLE PANEL ── */}
                        <div style={{
                            ...card,
                            borderColor: selectedPartner.is_blocked ? 'rgba(239, 68, 68, 0.5)' : 'var(--border-primary)',
                            backgroundColor: selectedPartner.is_blocked ? 'rgba(239, 68, 68, 0.05)' : 'var(--bg-elevated)',
                        }}>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, alignItems: 'start' }}>
                                {/* Active / Dispatch Eligibility Toggle */}
                                <div style={{ padding: 12, borderRadius: 10, backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-primary)' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                        <span style={{ fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                                            <Power size={15} color={selectedPartner.is_active ? '#10b981' : '#94a3b8'} />
                                            Dispatch Status (Active)
                                        </span>
                                        <label className="switch-container">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(selectedPartner.is_active)}
                                                disabled={
                                                    actionBusy ||
                                                    Boolean(selectedPartner.is_blocked) ||
                                                    Boolean(selectedPartner.is_fired) ||
                                                    (selectedPartner.onboarding_status || 'approved') !== 'approved'
                                                }
                                                onChange={(e) => handlePartnerAction('set_active', { is_active: e.target.checked })}
                                            />
                                            <span className="switch-slider"></span>
                                        </label>
                                    </div>
                                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                                        {selectedPartner.is_blocked ? (
                                            <span style={{ color: '#ef4444' }}>Blocked Partner IDs cannot be marked Active until unblocked.</span>
                                        ) : (selectedPartner.onboarding_status || 'approved') !== 'approved' ? (
                                            <span style={{ color: '#f59e0b' }}>Locked until onboarding is completed and approved below.</span>
                                        ) : selectedPartner.is_active ? (
                                            <span style={{ color: '#10b981', fontWeight: 600 }}>Active — partner sees jobs & availability on /partner.</span>
                                        ) : (
                                            <span>Inactive — partner sees standby screen with zero jobs until activated.</span>
                                        )}
                                    </div>
                                </div>

                                {/* Block Partner ID Toggle */}
                                <div style={{
                                    padding: 12,
                                    borderRadius: 10,
                                    backgroundColor: selectedPartner.is_blocked || blockToggleOn ? 'rgba(239, 68, 68, 0.08)' : 'var(--bg-secondary)',
                                    border: `1px solid ${selectedPartner.is_blocked || blockToggleOn ? 'rgba(239, 68, 68, 0.4)' : 'var(--border-primary)'}`,
                                }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                        <span style={{ fontWeight: 700, fontSize: 13, color: selectedPartner.is_blocked || blockToggleOn ? '#ef4444' : 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                                            <Ban size={15} color="#ef4444" />
                                            Block Partner ID
                                        </span>
                                        <label className="switch-container">
                                            <input
                                                type="checkbox"
                                                checked={blockToggleOn}
                                                disabled={actionBusy}
                                                onChange={(e) => setBlockToggleOn(e.target.checked)}
                                            />
                                            <span
                                                className="switch-slider"
                                                style={{ backgroundColor: blockToggleOn ? '#ef4444' : undefined }}
                                            ></span>
                                        </label>
                                    </div>
                                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                                        {selectedPartner.is_blocked ? (
                                            <span style={{ color: '#ef4444', fontWeight: 600 }}>
                                                BLOCKED: {selectedPartner.blocked_reason_label || 'Blocked by Admin'}
                                                {selectedPartner.blocked_at ? ` · ${new Date(selectedPartner.blocked_at).toLocaleDateString('en-IN')}` : ''}
                                            </span>
                                        ) : blockToggleOn ? (
                                            <span style={{ color: '#ef4444' }}>Select a block reason below and confirm to suspend this Partner ID.</span>
                                        ) : (
                                            <span>Toggle ON to suspend Partner ID with a tracked reason.</span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Block Form (when toggled ON or currently blocked and editing) */}
                            {blockToggleOn && (
                                <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border-primary)', display: 'grid', gap: 10 }}>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                                        <div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                                <label style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 600 }}>Block Reason *</label>
                                                <button
                                                    type="button"
                                                    onClick={() => { setSelectedPartner(null); setActiveTab('block-reasons'); }}
                                                    style={{ background: 'none', border: 'none', padding: 0, color: 'var(--color-primary)', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                                                >
                                                    + Manage Reasons
                                                </button>
                                            </div>
                                            <select
                                                style={inputStyle}
                                                value={blockReasonCode}
                                                onChange={(e) => {
                                                    const code = e.target.value;
                                                    setBlockReasonCode(code);
                                                    const found = blockReasonsList.find(r => r.id === code);
                                                    if (found) setBlockShowToPartner(found.showToPartner !== false);
                                                }}
                                            >
                                                {activeReasons.map(r => (
                                                    <option key={r.id} value={r.id}>
                                                        [{String(r.severity || 'medium').toUpperCase()}] {r.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 600, marginBottom: 4 }}>
                                                Incident / Block Notes
                                            </label>
                                            <input
                                                style={inputStyle}
                                                value={blockNotes}
                                                onChange={e => setBlockNotes(e.target.value)}
                                                placeholder="Job #, evidence, or admin explanation..."
                                            />
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                                        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                                            <input
                                                type="checkbox"
                                                checked={blockShowToPartner}
                                                onChange={e => setBlockShowToPartner(e.target.checked)}
                                            />
                                            <span>Show block reason & note to partner inside <code>/partner</code></span>
                                        </label>
                                        <button
                                            type="button"
                                            disabled={actionBusy}
                                            onClick={() => {
                                                const reasonObj = blockReasonsList.find(r => r.id === blockReasonCode);
                                                handlePartnerAction('block_partner', {
                                                    reason_code: blockReasonCode || 'other',
                                                    reason_label: reasonObj?.label || blockReasonCode || 'Policy Violation',
                                                    notes: blockNotes,
                                                    show_to_partner: blockShowToPartner,
                                                });
                                            }}
                                            className="btn"
                                            style={{ backgroundColor: '#dc2626', color: '#ffffff', border: 'none', fontWeight: 700, fontSize: 12.5, padding: '8px 16px' }}
                                        >
                                            {selectedPartner.is_blocked ? 'Update Block Reason / Notes' : 'Confirm Block Partner ID'}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Unblock Confirmation Panel (when currently blocked and admin flips toggle OFF) */}
                            {selectedPartner.is_blocked && !blockToggleOn && (
                                <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border-primary)', display: 'grid', gap: 10 }}>
                                    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                                        <input
                                            style={{ ...inputStyle, flex: 1, minWidth: 220 }}
                                            value={blockNotes}
                                            onChange={e => setBlockNotes(e.target.value)}
                                            placeholder="Reason / note for unblocking this Partner ID..."
                                        />
                                        {(selectedPartner.onboarding_status || 'approved') === 'approved' && (
                                            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                                                <input
                                                    type="checkbox"
                                                    checked={unblockReactivate}
                                                    onChange={e => setUnblockReactivate(e.target.checked)}
                                                />
                                                <span>Also mark Active immediately</span>
                                            </label>
                                        )}
                                        <button
                                            type="button"
                                            disabled={actionBusy}
                                            onClick={() => handlePartnerAction('unblock_partner', { notes: blockNotes, reactivate: unblockReactivate })}
                                            className="btn btn-success"
                                            style={{ fontWeight: 700, fontSize: 12.5, padding: '8px 16px' }}
                                        >
                                            Confirm Unblock Partner ID
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Block Audit History */}
                            {(selectedPartner.blockHistory || []).length > 0 && (
                                <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px dashed var(--border-primary)' }}>
                                    <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
                                        <History size={13} /> Block & Activation Audit Log
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 130, overflowY: 'auto' }}>
                                        {selectedPartner.blockHistory.map(ev => (
                                            <div key={ev.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 11.5, padding: '5px 8px', borderRadius: 6, backgroundColor: 'var(--bg-secondary)' }}>
                                                <span>
                                                    <strong style={{ color: ev.action === 'block' ? '#ef4444' : '#10b981', textTransform: 'uppercase' }}>{ev.action}</strong>
                                                    {ev.reason_label ? ` · ${ev.reason_label}` : ''}
                                                    {ev.notes ? ` — ${ev.notes}` : ''}
                                                </span>
                                                <span style={{ color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }}>
                                                    {ev.created_at ? new Date(ev.created_at).toLocaleString('en-IN') : ''}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, marginBottom: 14 }}>
                            <div style={{ ...card, marginBottom: 0 }}>
                                <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>Capabilities & Background</div>
                                <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                                    <div>
                                        Experience: <strong>
                                            {selectedPartner.onboarding_data?.experienceType === 'fresher'
                                                ? 'Fresher (0 yrs)'
                                                : `${selectedPartner.years_experience ?? 0} yrs`}
                                        </strong>
                                    </div>
                                    <div>
                                        Work History:{' '}
                                        {Array.isArray(selectedPartner.onboarding_data?.workHistory) && selectedPartner.onboarding_data.workHistory.length > 0 ? (
                                            <ul style={{ margin: '3px 0 4px 16px', padding: 0 }}>
                                                {selectedPartner.onboarding_data.workHistory.map((w, i) => (
                                                    <li key={i}>
                                                        <strong>{w.company}</strong> — {w.years} yr{Number(w.years) === 1 ? '' : 's'}
                                                    </li>
                                                ))}
                                            </ul>
                                        ) : (
                                            <strong>{selectedPartner.onboarding_data?.pastWorkplace || '—'}</strong>
                                        )}
                                    </div>
                                    <div>Vehicle: <strong>{selectedPartner.onboarding_data?.vehicleType || '—'}</strong></div>
                                    <div>Toolkit: <strong>{(selectedPartner.onboarding_data?.toolkitItems || []).join(', ') || '—'}</strong></div>
                                    <div>Quiz Score: <strong>{selectedPartner.quiz_score ?? 'N/A'}%</strong></div>
                                    <div>Helper / Bench: <strong>{selectedPartner.onboarding_data?.hasHelper ? 'Helper Yes' : 'No Helper'} / {selectedPartner.onboarding_data?.hasRepairBench ? 'Bench Yes' : 'No Bench'}</strong></div>
                                </div>
                            </div>

                            <div style={{ ...card, marginBottom: 0 }}>
                                <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>KYC, Docs & Bank</div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                    {[
                                        ['Aadhaar', selectedPartner.aadhaar_url],
                                        ['PAN', selectedPartner.pan_url],
                                        ['Licence', selectedPartner.driving_licence_url],
                                        ['Toolkit Photo', selectedPartner.onboarding_data?.toolkitPhotoUrl],
                                        ['Intro Video', selectedPartner.onboarding_data?.introVideoUrl],
                                        ['Bank Cheque', selectedPartner.bank_details?.chequeUrl],
                                    ].filter(([, url]) => !!url).map(([lbl, url]) => (
                                        <a key={lbl} href={url} target="_blank" rel="noreferrer" className="btn btn-secondary" style={{ fontSize: 11.5, padding: '4px 9px', textDecoration: 'none' }}>
                                            View {lbl} ↗
                                        </a>
                                    ))}
                                </div>
                                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                    Bank A/c: <strong>{selectedPartner.bank_details?.accountNumber || '—'}</strong> ({selectedPartner.bank_details?.ifsc || '—'})
                                </div>
                            </div>
                        </div>

                        {/* Interactive Map showing Partner's Google Ads Style Pincode Selection */}
                        <div style={card}>
                            <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                                <MapPin size={15} color="#3b82f6" /> Partner Pincode Coverage (Admin Can Edit Live)
                            </div>
                            <PincodeCoverageMap
                                includedPincodes={selectedPartner.service_pincodes || []}
                                excludedPincodes={selectedPartner.excluded_pincodes || []}
                                baseLat={selectedPartner.base_latitude}
                                baseLng={selectedPartner.base_longitude}
                                radiusKm={selectedPartner.coverage_radius_km || 6}
                                darkTheme={true}
                                height="250px"
                                onChange={(patch) => {
                                    handlePartnerAction('update_coverage', {
                                        service_pincodes: patch.included_pincodes,
                                        excluded_pincodes: patch.excluded_pincodes,
                                    });
                                }}
                            />
                        </div>

                        {/* Approval, Tier Promotion & Wallet Controls */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
                            <div style={{ ...card, marginBottom: 0 }}>
                                <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>Review & Tier Activation</div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                                    <div>
                                        <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Partner Tier</label>
                                        <select style={inputStyle} value={approveTier} onChange={e => setApproveTier(e.target.value)}>
                                            <option value="freelance">L1 Freelance</option>
                                            <option value="hybrid">L2 Hybrid</option>
                                            <option value="salaried">L3 Salaried</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Free Leads</label>
                                        <input type="number" style={inputStyle} value={approveFreeLeads} onChange={e => setApproveFreeLeads(Number(e.target.value))} />
                                    </div>
                                </div>
                                <input
                                    style={{ ...inputStyle, marginBottom: 8 }}
                                    value={reviewNotes}
                                    onChange={e => setReviewNotes(e.target.value)}
                                    placeholder="Admin review note / revision instructions..."
                                />
                                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, marginBottom: 10, cursor: 'pointer', color: 'var(--text-secondary)' }}>
                                    <input
                                        type="checkbox"
                                        checked={approveActivateNow}
                                        onChange={e => setApproveActivateNow(e.target.checked)}
                                    />
                                    <span>Mark Partner ID <strong>Active</strong> immediately upon Approve</span>
                                </label>
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                    <button
                                        type="button"
                                        disabled={actionBusy || Boolean(selectedPartner.is_blocked)}
                                        onClick={() => handlePartnerAction('approve', {
                                            partner_tier: approveTier,
                                            free_leads_remaining: approveFreeLeads,
                                            notes: reviewNotes,
                                            activate_immediately: approveActivateNow,
                                        })}
                                        className="btn btn-success"
                                        style={{ flex: 1, fontSize: 12.5 }}
                                    >
                                        {approveActivateNow ? 'Approve & Activate' : 'Approve Onboarding Only'}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={actionBusy}
                                        onClick={() => handlePartnerAction('request_revision', { notes: reviewNotes })}
                                        className="btn btn-secondary"
                                        style={{ fontSize: 12.5, color: '#f59e0b' }}
                                    >
                                        Request Revision
                                    </button>
                                    <button
                                        type="button"
                                        disabled={actionBusy}
                                        onClick={() => handlePartnerAction('reject', { notes: reviewNotes })}
                                        className="btn btn-secondary"
                                        style={{ fontSize: 12.5, color: '#ef4444' }}
                                    >
                                        Reject
                                    </button>
                                </div>
                            </div>

                            <div style={{ ...card, marginBottom: 0 }}>
                                <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>Wallet & Free Lead Adjustment</div>
                                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>
                                    Current Wallet: <strong>₹{selectedPartner.wallet_balance || 0}</strong> · Free Leads: <strong>{selectedPartner.free_leads_remaining ?? 0}</strong>
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                                    <input type="number" style={inputStyle} value={walletDelta} onChange={e => setWalletDelta(e.target.value)} placeholder="+/- Wallet ₹" />
                                    <input type="number" style={inputStyle} value={walletFreeDelta} onChange={e => setWalletFreeDelta(e.target.value)} placeholder="+/- Free Leads" />
                                </div>
                                <input style={{ ...inputStyle, marginBottom: 10 }} value={walletReason} onChange={e => setWalletReason(e.target.value)} placeholder="Reason / UTR reference" />
                                <button
                                    type="button"
                                    disabled={actionBusy}
                                    onClick={() => handlePartnerAction('adjust_wallet', {
                                        amount: Number(walletDelta || 0),
                                        free_leads_delta: Number(walletFreeDelta || 0),
                                        description: walletReason || 'Admin wallet adjustment',
                                    })}
                                    className="btn btn-primary"
                                    style={{ width: '100%', fontSize: 12.5 }}
                                >
                                    Apply Wallet / Credits Update
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
