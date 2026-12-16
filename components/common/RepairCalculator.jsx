'use client'

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Search, Plus, Minus, X, Package, Wrench, ShoppingCart, FileText, ChevronUp, ChevronDown, AlertTriangle, PenLine, Loader2, RotateCw } from 'lucide-react';
import { inventoryAPI, productLinksAPI, printSettingsAPI } from '@/lib/adminAPI';

// ── Price resolution ─────────────────────────────────────────────────────────
// priceType: 'sale' | 'dealer' | 'mrp' | 'custom'
const getPrice = (b) => {
    if (b.priceType === 'dealer')  return (b.dealer_price  != null && b.dealer_price  > 0) ? b.dealer_price  : (b.sale_price || 0);
    if (b.priceType === 'mrp')    return (b.retail_price   != null && b.retail_price   > 0) ? b.retail_price  : (b.sale_price || 0);
    if (b.priceType === 'custom') return b.customPrice || 0;
    return b.sale_price || 0; // default: sale
};

const fmt = (n) => (n || 0).toLocaleString('en-IN');

const PRICE_OPTS = [
    { key: 'sale',   label: 'Sales',  field: 'sale_price'   },
    { key: 'dealer', label: 'Dealer', field: 'dealer_price'  },
    { key: 'mrp',    label: 'MRP',    field: 'retail_price'  },
    { key: 'custom', label: 'Custom', field: null            },
];

const PricePills = ({ b, setPriceType, setCustomPrice }) => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '5px' }}>
        {PRICE_OPTS.map(opt => {
            const rawVal = opt.field ? b[opt.field] : null;
            const available = opt.key === 'custom' || (rawVal != null && rawVal > 0);
            const isActive  = b.priceType === opt.key;

            return (
                <button
                    key={opt.key}
                    disabled={!available}
                    onClick={() => setPriceType(b.id, opt.key)}
                    title={!available ? `No ${opt.label} price set` : `Use ${opt.label} price${rawVal != null ? ` (₹${fmt(rawVal)})` : ''}`}
                    style={{
                        padding: '2px 8px',
                        borderRadius: '9999px',
                        border: `1px solid ${isActive ? 'var(--color-primary)' : 'var(--border-primary)'}`,
                        fontSize: '10px',
                        fontWeight: 700,
                        cursor: available ? 'pointer' : 'not-allowed',
                        opacity: available ? 1 : 0.3,
                        backgroundColor: isActive ? 'var(--color-primary)' : 'transparent',
                        color: isActive ? '#fff' : 'var(--text-secondary)',
                        transition: 'all 0.12s',
                        whiteSpace: 'nowrap',
                    }}
                >
                    {opt.label}{rawVal != null && rawVal > 0 ? ` ₹${fmt(rawVal)}` : ''}
                </button>
            );
        })}

        {/* Custom price input — shown only when Custom is selected */}
        {b.priceType === 'custom' && (
            <input
                type="number"
                min="0"
                value={b.customPrice || ''}
                onChange={e => setCustomPrice(b.id, parseFloat(e.target.value) || 0)}
                placeholder="Enter ₹"
                onClick={e => e.stopPropagation()}
                style={{
                    width: '80px',
                    padding: '2px 6px',
                    borderRadius: '8px',
                    border: '1px solid var(--color-primary)',
                    backgroundColor: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                    fontSize: '11px',
                    outline: 'none',
                }}
            />
        )}
    </div>
);

export default function RepairCalculator({ job, onCreateQuotation, onCreateInvoice, onApply, onClose, invoiceLabel, prefillItems, loading: parentLoading = false, hideParts = false, onlyParts = false, onHandover }) {
    const [mounted, setMounted] = useState(false);
    const [inventory, setInventory]       = useState([]);
    const [productLinks, setProductLinks] = useState([]);
    const [loading, setLoading]           = useState(true);
    const [fetchError, setFetchError]     = useState(null);
    const [search, setSearch]             = useState('');
    const [filter, setFilter]             = useState(onlyParts ? 'product' : (hideParts ? 'service' : 'all')); // 'all' | 'product' | 'service'
    const [basket, setBasket]             = useState([]); // { ...item, qty, priceType, customPrice }
    const [showTax, setShowTax]           = useState(true);
    const [basketOpen, setBasketOpen]     = useState(false);

    useEffect(() => {
        setMounted(true);
        return () => setMounted(false);
    }, []);

    // Sync filter when hideParts or onlyParts changes
    useEffect(() => {
        if (hideParts) {
            setFilter('service');
        } else if (onlyParts) {
            setFilter('product');
        }
    }, [hideParts, onlyParts]);

    const [showManual, setShowManual]     = useState(false);
    const [manualItem, setManualItem]     = useState({ name: '', rate: '', type: hideParts ? 'service' : 'product' });

    const warrantyWarning =
        job?.product?.warranty?.status === 'in-warranty' ||
        job?.warranty_status === 'in-warranty';

    const loadData = () => {
        setLoading(true);
        setFetchError(null);
        const isPurchase = invoiceLabel && invoiceLabel.toLowerCase().includes('purchase');
        if (isPurchase) {
            setShowTax(false);
        }

        const fetchInventoryWithFallback = async () => {
            try {
                const res = await inventoryAPI.getAll();
                const items = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
                if (items.length > 0) return items;
            } catch (err) {
                console.warn('[RepairCalculator] inventoryAPI.getAll failed, trying direct fetch:', err);
            }
            try {
                const directRes = await fetch('/api/admin/inventory', { cache: 'no-store' });
                if (directRes.ok) {
                    const directData = await directRes.json();
                    return Array.isArray(directData?.data) ? directData.data : [];
                }
            } catch (err) {
                console.error('[RepairCalculator] Direct inventory fetch failed:', err);
            }
            return [];
        };

        Promise.all([
            fetchInventoryWithFallback(),
            productLinksAPI.getAll().catch(() => []),
            printSettingsAPI.get().catch(() => null)
        ])
            .then(([inv, links, printData]) => {
                const items = Array.isArray(inv) ? inv : (Array.isArray(inv?.data) ? inv.data : []);
                const validLinks = Array.isArray(links) ? links : (Array.isArray(links?.data) ? links.data : []);
                setInventory(items);
                setProductLinks(validLinks);
                if (printData && !isPurchase) {
                    setShowTax(printData.quotation_show_gst ?? printData.show_gst ?? true);
                }
                
                // If prefillItems is provided, initialize the basket
                if (prefillItems && prefillItems.length > 0) {
                    const initialBasket = prefillItems.map(p => {
                        const invItem = items.find(item => item.id === p.productId);
                        const isService = p.isCharge || p.type === 'service';
                        
                        return {
                            id: p.productId || p.id || `manual-${Date.now()}-${Math.random()}`,
                            name: p.description,
                            sale_price: invItem ? invItem.sale_price : p.rate,
                            dealer_price: invItem ? invItem.dealer_price : null,
                            retail_price: invItem ? invItem.retail_price : null,
                            tax_rate: p.taxRate ?? (invItem ? invItem.tax_rate : 18),
                            itemType: isService ? 'service' : 'product',
                            type: isService ? 'service' : 'product',
                            qty: p.qty || 1,
                            priceType: invItem && invItem.sale_price === p.rate ? 'sale' : 
                                       invItem && invItem.dealer_price === p.rate ? 'dealer' :
                                       invItem && invItem.retail_price === p.rate ? 'mrp' : 'custom',
                            customPrice: p.rate || 0,
                            isManual: !p.productId,
                            terms_conditions: p.terms_conditions || []
                        };
                    });
                    setBasket(initialBasket);
                }
            })
            .catch(err => {
                console.error('[RepairCalculator] Failed to load calculator data:', err);
                setFetchError(err.message || 'Failed to load inventory.');
            })
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        loadData();
    }, [invoiceLabel, prefillItems]);

    // ── Basket helpers ────────────────────────────────────────────────────────
    const addToBasket = (item) => {
        setBasket(prev => {
            const exists = prev.find(b => b.id === item.id);
            if (exists) return prev.map(b => b.id === item.id ? { ...b, qty: b.qty + 1 } : b);

            const newItem = { ...item, qty: 1, priceType: 'sale', customPrice: item.sale_price || 0 };
            const added = [newItem];

            // Auto-link service if product has one
            const link = productLinks.find(l => l.product_id === item.id && l.auto_add && l.service);
            const alreadyLinked = link && prev.some(b => b.id === link.service.id);
            if (link && !alreadyLinked) {
                added.push({
                    ...link.service,
                    id: link.service.id,
                    name: link.service.name,
                    sale_price: link.service.sale_price || 0,
                    tax_rate: link.service.tax_rate || 18,
                    itemType: 'service',
                    qty: 1,
                    priceType: 'sale',
                    customPrice: link.service.sale_price || 0,
                    autoLinked: true,
                });
            }
            return [...prev, ...added];
        });
    };

    const changeQty = (id, delta) =>
        setBasket(prev =>
            prev.map(b => b.id === id ? { ...b, qty: b.qty + delta } : b)
                .filter(b => b.qty > 0)
        );

    const removeFromBasket = (id) => setBasket(prev => prev.filter(b => b.id !== id));

    // Update price type for a basket item
    const setPriceType = (id, type) =>
        setBasket(prev => prev.map(b => b.id === id ? { ...b, priceType: type } : b));

    // Update custom price for a basket item
    const setCustomPrice = (id, val) =>
        setBasket(prev => prev.map(b => b.id === id ? { ...b, customPrice: val } : b));

    const addManual = () => {
        if (!manualItem.name.trim() || !manualItem.rate) return;
        const rate = parseFloat(manualItem.rate) || 0;
        const id = `manual-${Date.now()}`;
        setBasket(prev => [...prev, {
            id,
            name: manualItem.name,
            sale_price: rate,
            dealer_price: null,
            retail_price: null,
            tax_rate: (invoiceLabel && invoiceLabel.toLowerCase().includes('purchase')) ? 0 : 18,
            itemType: manualItem.type,
            qty: 1,
            priceType: 'sale',
            customPrice: rate,
            isManual: true,
        }]);
        setManualItem({ name: '', rate: '', type: hideParts ? 'service' : 'product' });
        setShowManual(false);
    };

    // ── Totals (use resolved price per item) ──────────────────────────────────
    const subtotal  = basket.reduce((s, b) => s + b.qty * getPrice(b), 0);
    const gst       = showTax ? basket.reduce((s, b) => s + b.qty * getPrice(b) * (b.tax_rate || 18) / 100, 0) : 0;
    const total     = subtotal + gst;
    const itemCount = basket.reduce((s, b) => s + b.qty, 0);

    // ── Filtered item list ────────────────────────────────────────────────────
    const visible = inventory.filter(item => {
        if (!item || typeof item !== 'object') return false;
        const itemName    = String(item.name || '');
        const matchSearch = !search || itemName.toLowerCase().includes(search.toLowerCase());
        const isService   = item.type === 'service' || item.product_type === 'service';
        if (onlyParts && isService) return false;
        const matchFilter = hideParts ? isService : (filter === 'all' || (filter === 'service' ? isService : !isService));
        return matchSearch && matchFilter;
    });

    // ── Actions ───────────────────────────────────────────────────────────────

    const buildItems = () => basket.map(b => ({
        productId:        b.isManual ? null : b.id,
        description:      b.name,
        type:             (b.itemType === 'service' || b.type === 'service' || b.product_type === 'service') ? 'service' : 'product',
        qty:              b.qty,
        rate:             getPrice(b),      // ← uses the user-selected price type
        taxRate:          (invoiceLabel && invoiceLabel.toLowerCase().includes('purchase')) ? 0 : (b.tax_rate || 18),
        terms_conditions: b.terms_conditions || [],  // ← carry item-specific T&C through
    }));

    const handleCreateQuotation = () => onCreateQuotation(buildItems());
    const handleCreateInvoice   = () => onCreateInvoice(buildItems());

    // ── Styles ────────────────────────────────────────────────────────────────
    const pillStyle = (active) => ({
        padding: '6px 14px', border: 'none', borderRadius: '9999px', cursor: 'pointer',
        fontSize: '13px', fontWeight: 600,
        backgroundColor: active ? 'var(--color-primary)' : 'var(--bg-secondary)',
        color: active ? '#fff' : 'var(--text-secondary)', transition: 'all 0.15s',
    });



    // ─────────────────────────────────────────────────────────────────────────
    const content = (
        <div
            className="repair-calculator-modal"
            onClick={e => e.stopPropagation()}
            style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                width: '100%',
                maxWidth: '100vw',
                height: '100dvh',
                maxHeight: '100dvh',
                zIndex: 99999,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                backgroundColor: 'var(--bg-primary)',
                boxSizing: 'border-box'
            }}
        >

            {/* ── TOP BAR ── */}
            <div className="repair-calculator-header" style={{ backgroundColor: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-primary)', padding: 'calc(10px + env(safe-area-inset-top, 0px)) 14px 10px', flexShrink: 0, boxSizing: 'border-box' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                            <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                {onlyParts ? '📦 Handover Spare Parts' : (invoiceLabel && invoiceLabel.toLowerCase().includes('purchase') ? '🛒 Purchase Spare Parts' : '🧮 Job Repair Estimate')}
                            </span>
                            {job?.job_number && (
                                <span style={{ fontSize: '11px', color: 'var(--text-secondary)', backgroundColor: 'var(--bg-secondary)', padding: '2px 8px', borderRadius: '9999px', fontWeight: 600 }}>
                                    #{job.job_number}
                                </span>
                            )}
                        </div>
                        {job && (
                            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', marginTop: '2px' }}>
                                {onlyParts ? (
                                    <span>👤 Technician: {job.name || 'Technician'}</span>
                                ) : (
                                    <>
                                        <span>👤 {job.customerName || job.customer_name || job.customer?.name || 'Walk-in'}</span>
                                        <span style={{ color: 'var(--border-primary)' }}>•</span>
                                        <span>🔧 {job.description || job.product?.type || job.issueCategory || job.category || 'General Repair'}</span>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                    <button 
                        onClick={onClose} 
                        disabled={loading || parentLoading}
                        style={{ background: 'none', border: 'none', cursor: (loading || parentLoading) ? 'not-allowed' : 'pointer', padding: '4px', color: 'var(--text-secondary)', marginTop: '-2px', flexShrink: 0, opacity: (loading || parentLoading) ? 0.5 : 1 }}
                    >
                        <X size={22} />
                    </button>
                </div>

                {/* Search */}
                <div style={{ position: 'relative', marginBottom: '8px' }}>
                    <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)', pointerEvents: 'none' }} />
                    <input
                        className="form-input"
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        placeholder="Search spare parts & services..."
                        style={{ width: '100%', fontSize: '14px', padding: search ? '10px 32px' : '10px 10px 10px 32px', boxSizing: 'border-box' }}
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            aria-label="Clear search"
                            style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                        >
                            <X size={14} />
                        </button>
                    )}
                </div>

                {/* Filter pills */}
                {!hideParts && !onlyParts && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        <button style={pillStyle(filter === 'all')}     onClick={() => setFilter('all')}>All</button>
                        <button style={pillStyle(filter === 'product')} onClick={() => setFilter('product')}><Package size={11} style={{ marginRight: '4px', verticalAlign: 'middle' }} />Parts</button>
                        <button style={pillStyle(filter === 'service')} onClick={() => setFilter('service')}><Wrench  size={11} style={{ marginRight: '4px', verticalAlign: 'middle' }} />Services</button>
                    </div>
                )}
            </div>

            {/* ── WARRANTY BANNER ── */}
            {warrantyWarning && (
                <div style={{ padding: '8px 14px', backgroundColor: '#fef3c7', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#92400e', flexShrink: 0 }}>
                    <AlertTriangle size={13} /><strong>Under Warranty</strong> — verify before charging for parts
                </div>
            )}

            {/* ── ITEM CARDS GRID ── */}
            <div
                className="repair-calculator-body"
                style={{
                    flex: '1 1 0%',
                    minHeight: 0,
                    width: '100%',
                    overflowY: 'auto',
                    overflowX: 'hidden',
                    WebkitOverflowScrolling: 'touch',
                    padding: '12px 10px',
                    paddingBottom: basket.length > 0 ? '20px' : 'calc(24px + env(safe-area-inset-bottom, 16px))',
                    boxSizing: 'border-box'
                }}
            >
                {loading ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '60px 20px', gap: '12px', color: 'var(--text-secondary)' }}>
                        <Loader2 size={32} className="animate-spin" color="var(--color-primary)" />
                        <span style={{ fontSize: '14px', fontWeight: 600 }}>Loading spare parts & services...</span>
                    </div>
                ) : (
                    <>
                        {visible.length === 0 && (
                            <div style={{ textAlign: 'center', padding: '36px 16px', color: 'var(--text-secondary)', fontSize: '14px' }}>
                                <p style={{ margin: 0, fontWeight: 600 }}>
                                    {search
                                        ? `No items found matching "${search}"`
                                        : hideParts
                                            ? 'No services available in inventory.'
                                            : onlyParts
                                                ? 'No spare parts available in inventory.'
                                                : 'No items found in inventory.'
                                    }
                                </p>
                                <p style={{ margin: '6px 0 16px 0', fontSize: '12px', color: 'var(--text-tertiary)' }}>
                                    You can add a custom item or service using Manual Entry below.
                                </p>
                                {fetchError && (
                                    <button
                                        onClick={loadData}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '6px',
                                            padding: '8px 16px',
                                            borderRadius: '8px',
                                            border: '1px solid var(--border-primary)',
                                            background: 'var(--bg-secondary)',
                                            color: 'var(--text-primary)',
                                            fontSize: '13px',
                                            fontWeight: 600,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        <RotateCw size={14} /> Retry Loading
                                    </button>
                                )}
                            </div>
                        )}

                        <div className="repair-calculator-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
                            {visible.map(item => {
                                const isService = item.type === 'service' || item.product_type === 'service';
                                const inBasket  = basket.find(b => b.id === item.id);
                                const qty       = inBasket?.qty || 0;
                                const accent    = isService ? '#8b5cf6' : '#3b82f6';

                                return (
                                    <div
                                        key={item.id}
                                        onClick={() => addToBasket({ ...item, itemType: isService ? 'service' : 'product' })}
                                        style={{
                                            backgroundColor: qty > 0 ? (isService ? 'rgba(139,92,246,0.12)' : 'rgba(59,130,246,0.1)') : 'var(--bg-elevated)',
                                            border: `2px solid ${qty > 0 ? accent : 'var(--border-primary)'}`,
                                            borderRadius: '12px',
                                            padding: '12px',
                                            minWidth: 0,
                                            cursor: 'pointer',
                                            transition: 'all 0.15s',
                                            position: 'relative',
                                            userSelect: 'none',
                                            WebkitTapHighlightColor: 'transparent',
                                        }}
                                    >
                                        {/* Type badge */}
                                        <div style={{ position: 'absolute', top: '8px', right: '8px', color: accent }}>
                                            {isService ? <Wrench size={12} /> : <Package size={12} />}
                                        </div>

                                        {/* Qty badge */}
                                        {qty > 0 && (
                                            <div style={{ position: 'absolute', top: '-8px', left: '-8px', width: '22px', height: '22px', borderRadius: '50%', backgroundColor: accent, color: '#fff', fontSize: '11px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                {qty}
                                            </div>
                                        )}

                                        {/* ── Name only — price intentionally hidden ── */}
                                        <div style={{ fontSize: '13px', fontWeight: 600, lineHeight: '1.3', paddingRight: '16px', overflowWrap: 'anywhere' }}>{item.name}</div>

                                        {/* Qty controls if already in basket */}
                                        {qty > 0 && (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px' }} onClick={e => e.stopPropagation()}>
                                                <button onClick={() => changeQty(item.id, -1)} style={{ width: '26px', height: '26px', borderRadius: '50%', border: 'none', backgroundColor: 'rgba(239,68,68,0.15)', color: '#ef4444', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Minus size={13} /></button>
                                                <span style={{ fontWeight: 700, minWidth: '20px', textAlign: 'center', fontSize: '14px' }}>{qty}</span>
                                                <button onClick={() => changeQty(item.id,  1)} style={{ width: '26px', height: '26px', borderRadius: '50%', border: 'none', backgroundColor: 'rgba(59,130,246,0.15)', color: '#3b82f6', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Plus  size={13} /></button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        {/* Manual Entry */}
                        {!onlyParts && (
                            <div style={{ marginTop: '12px', borderRadius: '12px', border: '1px dashed var(--border-primary)', overflow: 'hidden' }}>
                                <button
                                    onClick={() => setShowManual(p => !p)}
                                    style={{ width: '100%', padding: '12px 14px', backgroundColor: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)', fontSize: '13px', fontWeight: 600 }}
                                >
                                    <PenLine size={14} /> Add Item Not in Inventory
                                    {showManual ? <ChevronUp size={14} style={{ marginLeft: 'auto' }} /> : <ChevronDown size={14} style={{ marginLeft: 'auto' }} />}
                                </button>
                                {showManual && (
                                    <div style={{ padding: '0 12px 12px', display: 'grid', gap: '8px' }}>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '8px' }}>
                                            <input className="form-input" placeholder="Item / Service name" value={manualItem.name} onChange={e => setManualItem(p => ({ ...p, name: e.target.value }))} style={{ fontSize: '14px', padding: '10px', minWidth: 0 }} />
                                            {!hideParts ? (
                                                <select value={manualItem.type} onChange={e => setManualItem(p => ({ ...p, type: e.target.value }))} className="form-input" style={{ fontSize: '13px', padding: '10px', width: 'auto' }}>
                                                    <option value="product">Part</option>
                                                    <option value="service">Service</option>
                                                </select>
                                            ) : (
                                                <div className="form-input" style={{ fontSize: '13px', padding: '10px', width: 'auto', display: 'flex', alignItems: 'center', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-secondary)' }}>Service</div>
                                            )}
                                        </div>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '8px', alignItems: 'center' }}>
                                            <input className="form-input" type="number" placeholder="Price (₹)" value={manualItem.rate} onChange={e => setManualItem(p => ({ ...p, rate: e.target.value }))} style={{ fontSize: '14px', padding: '10px', minWidth: 0 }} />
                                            <button onClick={addManual} style={{ padding: '10px 18px', backgroundColor: 'var(--color-primary)', color: '#fff', border: 'none', borderRadius: 'var(--radius-md)', cursor: 'pointer', fontWeight: 700, fontSize: '14px', whiteSpace: 'nowrap' }}>+ Add</button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* ── STICKY BASKET ── */}
            {basket.length > 0 && (
                <div className="repair-calculator-basket" style={{ flexShrink: 0, width: '100%', zIndex: 1300, backgroundColor: 'var(--bg-elevated)', borderTop: '2px solid var(--border-primary)', boxShadow: '0 -4px 20px rgba(0,0,0,0.2)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', boxSizing: 'border-box' }}>

                    {/* Expanded basket items */}
                    {basketOpen && (
                        <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-primary)', maxHeight: '50vh', overflowY: 'auto' }}>
                            {basket.map(b => (
                                <div key={b.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border-primary)' }}>

                                    {/* Row: name | qty controls | resolved price | remove */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <div style={{ flex: 1, fontSize: '13px', fontWeight: 500, minWidth: 0 }}>
                                            <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.name}</span>
                                            {b.autoLinked && <span style={{ fontSize: '10px', color: '#8b5cf6' }}>auto-linked</span>}
                                        </div>

                                        {/* Qty controls */}
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                                            <button onClick={() => changeQty(b.id, -1)} style={{ width: '24px', height: '24px', borderRadius: '50%', border: 'none', backgroundColor: 'var(--bg-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Minus size={11} /></button>
                                            <span style={{ fontWeight: 700, fontSize: '13px', minWidth: '18px', textAlign: 'center' }}>{b.qty}</span>
                                            <button onClick={() => changeQty(b.id,  1)} style={{ width: '24px', height: '24px', borderRadius: '50%', border: 'none', backgroundColor: 'var(--bg-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Plus  size={11} /></button>
                                        </div>

                                        {/* Resolved line total */}
                                        {!onlyParts && (
                                            <div style={{ fontSize: '13px', fontWeight: 700, minWidth: '64px', textAlign: 'right', flexShrink: 0 }}>
                                                ₹{fmt(b.qty * getPrice(b))}
                                            </div>
                                        )}

                                        <button onClick={() => removeFromBasket(b.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px', color: 'var(--text-tertiary)', flexShrink: 0 }}><X size={14} /></button>
                                    </div>

                                    {/* ── Price-type selector row ── */}
                                    <PricePills b={b} setPriceType={setPriceType} setCustomPrice={setCustomPrice} />
                                </div>
                            ))}

                            {/* Subtotal / GST summary */}
                            {!onlyParts && (
                                <div style={{ paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--text-secondary)' }}>
                                        <span>Subtotal</span><span>₹{fmt(subtotal)}</span>
                                    </div>
                                    {showTax && (
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--text-secondary)' }}>
                                            <span>GST</span><span>₹{fmt(Math.round(gst))}</span>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Basket summary bar */}
                    <div style={{ padding: '10px 12px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                        <button
                            onClick={() => setBasketOpen(p => !p)}
                            style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'none', border: 'none', cursor: 'pointer', flex: '1 1 120px', minWidth: 0, textAlign: 'left', padding: 0 }}
                        >
                            <div style={{ position: 'relative', display: 'inline-flex' }}>
                                <ShoppingCart size={22} color="var(--color-primary)" />
                                <span style={{ position: 'absolute', top: '-6px', right: '-8px', width: '16px', height: '16px', backgroundColor: '#ef4444', color: '#fff', borderRadius: '50%', fontSize: '9px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{itemCount}</span>
                            </div>
                            <div>
                                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1 }}>{basketOpen ? 'Hide items' : `${itemCount} item${itemCount > 1 ? 's' : ''}`}</div>
                                {onlyParts ? (
                                    <div style={{ fontSize: '17px', fontWeight: 800, color: '#f59e0b', lineHeight: 1.2 }}>{itemCount} Part{itemCount > 1 ? 's' : ''}</div>
                                ) : (
                                    <div style={{ fontSize: '17px', fontWeight: 800, color: '#8b5cf6', lineHeight: 1.2 }}>₹{fmt(Math.round(total))}</div>
                                )}
                            </div>
                            <div style={{ marginLeft: 'auto', color: 'var(--text-tertiary)' }}>{basketOpen ? <ChevronDown size={16} /> : <ChevronUp size={16} />}</div>
                        </button>

                        {onCreateQuotation && !onlyParts && (
                            <button 
                                onClick={handleCreateQuotation} 
                                disabled={loading || parentLoading}
                                style={{ padding: '10px 14px', backgroundColor: '#8b5cf6', color: '#fff', border: 'none', borderRadius: '12px', cursor: (loading || parentLoading) ? 'not-allowed' : 'pointer', fontWeight: 700, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, whiteSpace: 'nowrap', opacity: (loading || parentLoading) ? 0.7 : 1 }}
                            >
                                {parentLoading ? 'Saving...' : <><FileText size={15} /> Quotation</>}
                            </button>
                        )}
                        {onCreateInvoice && !onlyParts && (
                            <button 
                                onClick={handleCreateInvoice} 
                                disabled={loading || parentLoading}
                                style={{ padding: '10px 14px', backgroundColor: '#10b981', color: '#fff', border: 'none', borderRadius: '12px', cursor: (loading || parentLoading) ? 'not-allowed' : 'pointer', fontWeight: 700, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, whiteSpace: 'nowrap', opacity: (loading || parentLoading) ? 0.7 : 1 }}
                            >
                                {parentLoading ? 'Creating...' : <><FileText size={15} /> {invoiceLabel || 'Invoice'}</>}
                            </button>
                        )}
                        {onlyParts && onHandover && (
                            <button 
                                onClick={() => onHandover(buildItems())} 
                                disabled={loading || parentLoading}
                                style={{ padding: '10px 14px', backgroundColor: '#f59e0b', color: '#fff', border: 'none', borderRadius: '12px', cursor: (loading || parentLoading) ? 'not-allowed' : 'pointer', fontWeight: 700, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, whiteSpace: 'nowrap', opacity: (loading || parentLoading) ? 0.7 : 1 }}
                            >
                                {parentLoading ? 'Processing...' : <><Package size={15} /> Confirm Handover</>}
                            </button>
                        )}
                        {onApply && (
                            <button 
                                onClick={() => onApply(buildItems())} 
                                disabled={loading || parentLoading}
                                style={{ padding: '10px 14px', backgroundColor: '#10b981', color: '#fff', border: 'none', borderRadius: '12px', cursor: (loading || parentLoading) ? 'not-allowed' : 'pointer', fontWeight: 700, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, whiteSpace: 'nowrap', opacity: (loading || parentLoading) ? 0.7 : 1 }}
                            >
                                <Plus size={15} /> Add to Document
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );

    if (!mounted) return null;
    return createPortal(content, document.body);
}
