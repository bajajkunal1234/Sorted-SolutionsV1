'use client';

import { useState, useEffect } from 'react';
import { ShieldCheck, Save, Loader2, Plus, Trash2, Info } from 'lucide-react';
import { DEFAULT_PARTNER_SETTINGS } from '@/lib/partnerConfig';

/**
 * Admin AMC & Rental In-House Job Settings Console.
 * Stores the Admin's in-house contract job rate card & zero-lead-fee defaults inside `partner_app_settings.amcRental`.
 * Full AMC/Rental booking dispatch runtime will attach to this configuration in the upcoming phase.
 */
export default function AmcRentalSettingsTab() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [fullSettings, setFullSettings] = useState(DEFAULT_PARTNER_SETTINGS);
    const [banner, setBanner] = useState(null);

    const showBanner = (text, type = 'success') => {
        setBanner({ text, type });
        setTimeout(() => setBanner(null), 4000);
    };

    useEffect(() => {
        (async () => {
            try {
                const res = await fetch('/api/admin/partner-settings', { cache: 'no-store' });
                const data = await res.json();
                if (data.success && data.settings) {
                    setFullSettings(data.settings);
                }
            } finally {
                setLoading(false);
            }
        })();
    }, []);

    const amcCfg = fullSettings.amcRental || DEFAULT_PARTNER_SETTINGS.amcRental;

    const updateAmc = (patch) => {
        setFullSettings(p => ({
            ...p,
            amcRental: { ...(p.amcRental || DEFAULT_PARTNER_SETTINGS.amcRental), ...patch },
        }));
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            const res = await fetch('/api/admin/partner-settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'save_settings', settings: fullSettings }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save settings');
            setFullSettings(data.settings);
            showBanner('AMC & Rental Settings saved!');
        } catch (err) {
            showBanner(err.message, 'error');
        } finally {
            setSaving(false);
        }
    };

    const addMatrixRow = () => {
        updateAmc({
            payoutMatrix: [
                ...(amcCfg.payoutMatrix || []),
                { contractType: 'amc', jobType: 'service', appliance: 'ac', payoutAmount: 350 },
            ],
        });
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
                        <ShieldCheck size={19} color="#06b6d4" /> AMC & Rental In-House Job Settings
                    </h2>
                    <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        Pre-configured policy card for In-House AMC & Rental partner payouts (₹0 lead fee & covered visit rules).
                    </p>
                </div>
                <button type="button" onClick={handleSave} disabled={saving || loading} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 9, border: 'none', backgroundColor: 'var(--color-primary)', color: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                    {saving ? <Loader2 size={14} className="spin" /> : <Save size={14} />} Save AMC / Rental Settings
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

            <div style={{ ...card, backgroundColor: 'rgba(6,182,212,0.06)', borderColor: 'rgba(6,182,212,0.28)', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <Info size={17} color="#22d3ee" style={{ flexShrink: 0, marginTop: 2 }} />
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    <strong>Settings Ready for Phase-2 AMC & Rental Runtime:</strong> Configure fixed partner payouts by contract type, job type, and appliance here. Lead fees remain ₹0 on In-House jobs, and covered customer billing is skipped when enabled.
                </div>
            </div>

            <div style={card}>
                <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 700 }}>In-House Lead & Billing Defaults</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                    <div>
                        <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>In-House AMC / Rental Lead Fee (₹)</label>
                        <input type="number" min={0} style={inputStyle} value={amcCfg.inHouseLeadFee ?? 0} onChange={e => updateAmc({ inHouseLeadFee: Math.max(0, Number(e.target.value) || 0) })} />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, backgroundColor: 'var(--bg-secondary)', fontSize: 12.5, width: '100%', cursor: 'pointer' }}>
                            <input type="checkbox" checked={Boolean(amcCfg.collectFromCustomerOnCovered)} onChange={e => updateAmc({ collectFromCustomerOnCovered: e.target.checked })} />
                            <span>Collect Fee from Customer on Covered Visits (Default: Off / ₹0)</span>
                        </label>
                    </div>
                </div>
            </div>

            <div style={card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Partner Fixed Service Charge Matrix (₹)</h3>
                    <button type="button" onClick={addMatrixRow} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', borderRadius: 7, border: 'none', backgroundColor: '#10b981', color: '#fff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>
                        <Plus size={13} /> Add Rule
                    </button>
                </div>
                <div style={{ display: 'grid', gap: 8 }}>
                    {(amcCfg.payoutMatrix || []).map((row, idx) => (
                        <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr auto', gap: 8, alignItems: 'center' }}>
                            <select
                                style={inputStyle}
                                value={row.contractType}
                                onChange={e => {
                                    const next = [...amcCfg.payoutMatrix];
                                    next[idx] = { ...row, contractType: e.target.value };
                                    updateAmc({ payoutMatrix: next });
                                }}
                            >
                                <option value="amc">AMC</option>
                                <option value="rental">Rental</option>
                            </select>
                            <select
                                style={inputStyle}
                                value={row.jobType}
                                onChange={e => {
                                    const next = [...amcCfg.payoutMatrix];
                                    next[idx] = { ...row, jobType: e.target.value };
                                    updateAmc({ payoutMatrix: next });
                                }}
                            >
                                <option value="service">Service</option>
                                <option value="repair">Repair</option>
                                <option value="install">Install</option>
                                <option value="uninstall">Uninstall</option>
                            </select>
                            <input
                                style={inputStyle}
                                placeholder="Appliance (e.g. ac)"
                                value={row.appliance}
                                onChange={e => {
                                    const next = [...amcCfg.payoutMatrix];
                                    next[idx] = { ...row, appliance: e.target.value };
                                    updateAmc({ payoutMatrix: next });
                                }}
                            />
                            <input
                                type="number"
                                min={0}
                                style={inputStyle}
                                placeholder="Payout ₹"
                                value={row.payoutAmount}
                                onChange={e => {
                                    const next = [...amcCfg.payoutMatrix];
                                    next[idx] = { ...row, payoutAmount: Math.max(0, Number(e.target.value) || 0) };
                                    updateAmc({ payoutMatrix: next });
                                }}
                            />
                            <button
                                type="button"
                                onClick={() => updateAmc({ payoutMatrix: amcCfg.payoutMatrix.filter((_, i) => i !== idx) })}
                                style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer' }}
                            >
                                <Trash2 size={14} />
                            </button>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
