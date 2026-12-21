'use client';

import { useState, useEffect, useMemo } from 'react';
import { Search, Plus, Minus, X, Wrench, Package, AlertTriangle, Loader2, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { apiCall, getCachedJson } from '@/lib/offlineSync';

export default function PartnerRateCardCalculator({
    jobCategory = 'ac',
    technicianId,
    sessionToken,
    mode = 'initial', // 'initial' | 'addon'
    existingApprovedTotal = 0,
    onSubmitQuote,
    onClose,
    submitting = false,
}) {
    const [categories, setCategories] = useState([]);
    const [selectedCatSlug, setSelectedCatSlug] = useState('ac-repair');
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [groupFilter, setGroupFilter] = useState('all');

    // Catalog basket: map id -> { ...item, qty }
    const [catalogBasket, setCatalogBasket] = useState([]);
    // Out-of-rate-card parts requiring Admin approval
    const [offCatalogItems, setOffCatalogItems] = useState([]);
    const [showOffForm, setShowOffForm] = useState(false);
    const [offDraft, setOffDraft] = useState({ name: '', spec: '', qty: 1, proposedRate: '', reason: '' });
    const [quoteNote, setQuoteNote] = useState('');

    useEffect(() => {
        if (typeof window === 'undefined' || !onClose) return undefined;
        const handler = () => onClose();
        window.__partnerBackHandlers = [...(window.__partnerBackHandlers || []), handler];
        return () => {
            window.__partnerBackHandlers = (window.__partnerBackHandlers || []).filter(h => h !== handler);
        };
    }, [onClose]);

    useEffect(() => {
        const applyRateCardJson = (json) => {
            if (!json?.success || !Array.isArray(json.categories)) return;
            setCategories(json.categories);
            const low = String(jobCategory || '').toLowerCase();
            const match = json.categories.find(c =>
                (low.includes('ac') && c.slug === 'ac-repair') ||
                (low.includes('wash') && c.slug === 'washing-machine-repair') ||
                ((low.includes('fridge') || low.includes('refrigerator')) && c.slug === 'refrigerator-repair') ||
                ((low.includes('oven') || low.includes('micro')) && c.slug === 'oven-repair') ||
                ((low.includes('water') || low.includes('ro')) && c.slug === 'water-purifier-repair') ||
                ((low.includes('hob') || low.includes('chimney')) && c.slug === 'hob-repair')
            );
            if (match) setSelectedCatSlug(match.slug);
            else if (json.categories[0]) setSelectedCatSlug(json.categories[0].slug);
        };

        const load = async () => {
            const url = `/api/partner/rate-card?technicianId=${encodeURIComponent(technicianId || '')}`;
            const cached = getCachedJson(url);
            if (cached?.success && Array.isArray(cached.categories)) {
                applyRateCardJson(cached);
                setLoading(false);
            } else {
                setLoading(true);
            }
            try {
                const dataRes = await apiCall(url, {
                    headers: { 'x-session-token': sessionToken || '' },
                });
                const json = await dataRes.json();
                applyRateCardJson(json);
            } catch (e) {
                console.error('[PartnerRateCardCalculator]', e);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [technicianId, sessionToken, jobCategory]);

    const currentCat = useMemo(
        () => categories.find(c => c.slug === selectedCatSlug) || categories[0] || { items: [], labourCap: 1000 },
        [categories, selectedCatSlug]
    );

    const groups = useMemo(() => {
        const set = new Set(['all']);
        (currentCat.items || []).forEach(it => set.add(it.group || 'Standard'));
        return Array.from(set);
    }, [currentCat]);

    const filteredItems = useMemo(() => {
        const q = search.trim().toLowerCase();
        return (currentCat.items || []).filter(it => {
            if (groupFilter !== 'all' && (it.group || 'Standard') !== groupFilter) return false;
            if (!q) return true;
            return (it.name || '').toLowerCase().includes(q) || (it.group || '').toLowerCase().includes(q);
        });
    }, [currentCat, search, groupFilter]);

    const toggleCatalogItem = (item, delta) => {
        setCatalogBasket(prev => {
            const idx = prev.findIndex(b => b.id === item.id);
            if (idx === -1 && delta > 0) return [...prev, { ...item, qty: 1 }];
            if (idx === -1) return prev;
            const nextQty = prev[idx].qty + delta;
            if (nextQty <= 0) return prev.filter(b => b.id !== item.id);
            const copy = [...prev];
            copy[idx] = { ...copy[idx], qty: nextQty };
            return copy;
        });
    };

    const handleAddOffCatalog = () => {
        const name = offDraft.name.trim();
        const rate = Number(offDraft.proposedRate);
        if (!name || !Number.isFinite(rate) || rate <= 0) {
            return alert('Enter valid part name and price > ₹0.');
        }
        setOffCatalogItems(prev => [
            ...prev,
            {
                id: `off-${Date.now()}`,
                name,
                spec: offDraft.spec.trim(),
                qty: Math.max(1, Number(offDraft.qty) || 1),
                proposedRate: rate,
                reason: offDraft.reason.trim() || 'Not listed / price variance on website rate card',
            },
        ]);
        setOffDraft({ name: '', spec: '', qty: 1, proposedRate: '', reason: '' });
        setShowOffForm(false);
    };

    const totals = useMemo(() => {
        let partsTotal = 0;
        let separateLabour = 0;
        for (const it of catalogBasket) {
            partsTotal += (Number(it.price) || 0) * it.qty;
            separateLabour += (Number(it.labour) || 0) * it.qty;
        }
        const labourCap = Number(currentCat?.labourCap ?? 1000);
        const cappedLabour = Math.min(separateLabour, labourCap);
        const offTotal = offCatalogItems.reduce((s, it) => s + Number(it.proposedRate) * it.qty, 0);
        const quoteTotal = partsTotal + cappedLabour + offTotal;
        return {
            partsTotal,
            cappedLabour,
            offTotal,
            quoteTotal,
            combinedWithExisting: existingApprovedTotal + quoteTotal,
        };
    }, [catalogBasket, offCatalogItems, currentCat, existingApprovedTotal]);

    return (
        <div style={{ position: 'fixed', inset: 0, zIndex: 4000, backgroundColor: '#f8fafc', display: 'flex', flexDirection: 'column', color: '#0f172a' }}>
            {/* Top Bar */}
            <div style={{ backgroundColor: '#ffffff', borderBottom: '1px solid #e2e8f0', padding: '14px 16px', paddingTop: 'calc(14px + env(safe-area-inset-top))', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
                        {mode === 'addon' ? 'Add Mid-Job Scope (v2 Add-On)' : 'Website Rate-Card Estimate'}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>
                        {mode === 'addon'
                            ? `Approved v1: ₹${existingApprovedTotal.toLocaleString('en-IN')} · New items add cleanly`
                            : 'Locked company rates · Inspection fee auto-waived upon repair approval'}
                    </div>
                </div>
                <button type="button" onClick={onClose} style={{ border: '1px solid #cbd5e1', background: '#fff', borderRadius: 10, padding: 8, cursor: 'pointer', color: '#334155' }}>
                    <X size={18} />
                </button>
            </div>

            {/* Category Tabs & Search */}
            <div style={{ backgroundColor: '#ffffff', padding: '10px 14px', borderBottom: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', gap: 6, overflowX: 'auto', marginBottom: 8 }}>
                    {categories.map(c => (
                        <button
                            key={c.slug}
                            type="button"
                            onClick={() => { setSelectedCatSlug(c.slug); setGroupFilter('all'); }}
                            style={{
                                padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', cursor: 'pointer',
                                border: selectedCatSlug === c.slug ? '1px solid #0f172a' : '1px solid #cbd5e1',
                                backgroundColor: selectedCatSlug === c.slug ? '#0f172a' : '#f8fafc',
                                color: selectedCatSlug === c.slug ? '#ffffff' : '#334155',
                            }}
                        >
                            {c.name}
                        </button>
                    ))}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                    <div style={{ flex: 1, position: 'relative' }}>
                        <Search size={15} color="#64748b" style={{ position: 'absolute', left: 10, top: 10 }} />
                        <input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Search parts or services in rate card..."
                            style={{ width: '100%', padding: '8px 10px 8px 32px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, boxSizing: 'border-box' }}
                        />
                    </div>
                    <select
                        value={groupFilter}
                        onChange={e => setGroupFilter(e.target.value)}
                        style={{ maxWidth: 145, padding: '8px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 12, backgroundColor: '#fff' }}
                    >
                        {groups.map(g => <option key={g} value={g}>{g === 'all' ? 'All Groups' : g}</option>)}
                    </select>
                </div>
            </div>

            {/* Catalog List + Out-of-Price-List Option */}
            <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {currentCat?.labourNote && (
                    <div style={{ padding: '8px 12px', borderRadius: 10, backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', fontSize: 11.5, color: '#1e40af', fontWeight: 600 }}>
                        {currentCat.labourNote}
                    </div>
                )}

                {loading ? (
                    <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
                        <Loader2 size={24} className="animate-spin" /> Loading Website Rate Card...
                    </div>
                ) : (
                    <>
                        {filteredItems.map(item => {
                            const inCart = catalogBasket.find(b => b.id === item.id);
                            return (
                                <div key={item.id} style={{ backgroundColor: '#ffffff', border: inCart ? '1.5px solid #0f172a' : '1px solid #e2e8f0', borderRadius: 12, padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                                            {item.itemType === 'service' ? <Wrench size={13} color="#0284c7" /> : <Package size={13} color="#475569" />}
                                            <span>{item.name}</span>
                                        </div>
                                        <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                                            {item.group} · <strong style={{ color: '#0f172a' }}>₹{Number(item.price).toLocaleString('en-IN')}</strong>
                                            {Number(item.labour) > 0 ? ` (+₹${item.labour} labour)` : ''}
                                        </div>
                                    </div>
                                    {inCart ? (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                            <button type="button" onClick={() => toggleCatalogItem(item, -1)} style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                <Minus size={14} />
                                            </button>
                                            <span style={{ fontSize: 13, fontWeight: 800 }}>{inCart.qty}</span>
                                            <button type="button" onClick={() => toggleCatalogItem(item, 1)} style={{ width: 28, height: 28, borderRadius: 8, border: 'none', background: '#0f172a', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                <Plus size={14} />
                                            </button>
                                        </div>
                                    ) : (
                                        <button type="button" onClick={() => toggleCatalogItem(item, 1)} style={{ padding: '7px 14px', borderRadius: 8, border: '1px solid #0f172a', backgroundColor: '#ffffff', color: '#0f172a', fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}>
                                            + Add
                                        </button>
                                    )}
                                </div>
                            );
                        })}

                        {/* Out-of-Price-List Request Section */}
                        <div style={{ marginTop: 8, padding: 14, borderRadius: 14, border: '1.5px dashed #f59e0b', backgroundColor: '#fffbeb' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                <div>
                                    <div style={{ fontSize: 13, fontWeight: 800, color: '#92400e', display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <ShieldAlert size={16} /> Need Part Outside Rate Card / Higher Cost?
                                    </div>
                                    <div style={{ fontSize: 11.5, color: '#b45309' }}>
                                        Requires Sorted Company approval before Customer OTP can be sent.
                                    </div>
                                </div>
                                {!showOffForm && (
                                    <button type="button" onClick={() => setShowOffForm(true)} style={{ padding: '7px 12px', borderRadius: 8, border: 'none', backgroundColor: '#b45309', color: '#fff', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
                                        + Request Part
                                    </button>
                                )}
                            </div>

                            {offCatalogItems.map(oc => (
                                <div key={oc.id} style={{ marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: '#ffffff', border: '1px solid #fde68a', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div>
                                        <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>{oc.name} × {oc.qty} · ₹{(oc.proposedRate * oc.qty).toLocaleString('en-IN')}</div>
                                        <div style={{ fontSize: 11, color: '#64748b' }}>{[oc.spec, oc.reason].filter(Boolean).join(' · ')}</div>
                                    </div>
                                    <button type="button" onClick={() => setOffCatalogItems(prev => prev.filter(x => x.id !== oc.id))} style={{ border: 'none', background: 'none', color: '#dc2626', cursor: 'pointer' }}>
                                        <X size={16} />
                                    </button>
                                </div>
                            ))}

                            {showOffForm && (
                                <div style={{ marginTop: 10, display: 'grid', gap: 8 }}>
                                    <input type="text" placeholder="Exact Part Name & Model *" value={offDraft.name} onChange={e => setOffDraft(p => ({ ...p, name: e.target.value }))} style={{ padding: 9, borderRadius: 8, border: '1px solid #fcd34d', fontSize: 13 }} />
                                    <div style={{ display: 'flex', gap: 8 }}>
                                        <input type="number" min="1" placeholder="Qty" value={offDraft.qty} onChange={e => setOffDraft(p => ({ ...p, qty: e.target.value }))} style={{ width: 70, padding: 9, borderRadius: 8, border: '1px solid #fcd34d', fontSize: 13 }} />
                                        <input type="number" placeholder="Proposed Customer Rate (₹) *" value={offDraft.proposedRate} onChange={e => setOffDraft(p => ({ ...p, proposedRate: e.target.value }))} style={{ flex: 1, padding: 9, borderRadius: 8, border: '1px solid #fcd34d', fontSize: 13 }} />
                                    </div>
                                    <input type="text" placeholder="Reason why outside price list (e.g. OEM Daikin Inverter Fan Motor)" value={offDraft.reason} onChange={e => setOffDraft(p => ({ ...p, reason: e.target.value }))} style={{ padding: 9, borderRadius: 8, border: '1px solid #fcd34d', fontSize: 13 }} />
                                    <div style={{ display: 'flex', gap: 8 }}>
                                        <button type="button" onClick={() => setShowOffForm(false)} style={{ flex: 1, padding: 9, borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', fontWeight: 700, fontSize: 12 }}>Cancel</button>
                                        <button type="button" onClick={handleAddOffCatalog} style={{ flex: 2, padding: 9, borderRadius: 8, border: 'none', background: '#0f172a', color: '#fff', fontWeight: 700, fontSize: 12 }}>Add to Approval Request</button>
                                    </div>
                                </div>
                            )}
                        </div>

                        {mode === 'addon' && (
                            <input
                                type="text"
                                placeholder="Reason for mid-job scope addition (e.g. Gas leak detected on flare nut)"
                                value={quoteNote}
                                onChange={e => setQuoteNote(e.target.value)}
                                style={{ padding: 11, borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, backgroundColor: '#fff' }}
                            />
                        )}
                    </>
                )}
            </div>

            {/* Bottom Summary Bar */}
            <div style={{ backgroundColor: '#ffffff', borderTop: '1px solid #e2e8f0', padding: '12px 16px', paddingBottom: 'calc(14px + env(safe-area-inset-bottom))' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: '#64748b', marginBottom: 4 }}>
                    <span>
                        {catalogBasket.length} rate-card item(s){offCatalogItems.length > 0 ? ` + ${offCatalogItems.length} custom approval item(s)` : ''}
                        {totals.cappedLabour > 0 ? ` · ₹${totals.cappedLabour} capped labour` : ''}
                    </span>
                    <span style={{ fontWeight: 800, color: '#0f172a', fontSize: 15 }}>
                        {mode === 'addon' ? `+₹${totals.quoteTotal.toLocaleString('en-IN')} (Total ₹${totals.combinedWithExisting.toLocaleString('en-IN')})` : `₹${totals.quoteTotal.toLocaleString('en-IN')}`}
                    </span>
                </div>

                {offCatalogItems.length > 0 && (
                    <div style={{ fontSize: 11.5, color: '#b45309', fontWeight: 700, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 5 }}>
                        <AlertTriangle size={13} /> Quote will pause in Awaiting Company Approval until Admin reviews custom rate.
                    </div>
                )}

                <button
                    type="button"
                    disabled={submitting || (catalogBasket.length === 0 && offCatalogItems.length === 0)}
                    onClick={() => onSubmitQuote({
                        categorySlug: currentCat.slug || selectedCatSlug,
                        catalogItems: catalogBasket.map(b => ({ id: b.id, name: b.name, qty: b.qty })),
                        offCatalogItems,
                        reason: quoteNote,
                    })}
                    style={{
                        width: '100%', padding: '13px', borderRadius: 12, border: 'none',
                        backgroundColor: (catalogBasket.length === 0 && offCatalogItems.length === 0) ? '#cbd5e1' : '#0f172a',
                        color: '#ffffff', fontWeight: 800, fontSize: 14, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    }}
                >
                    {submitting ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                    {offCatalogItems.length > 0
                        ? 'Submit for Company Price Approval'
                        : mode === 'addon'
                        ? 'Send Add-On Estimate & Trigger Cx OTP'
                        : 'Send Estimate & Trigger Cx Approval OTP'}
                </button>
            </div>
        </div>
    );
}
