import { useState, useEffect } from 'react';
import { X, Package, BarChart2, MessageSquare, Edit2, Save, Trash2, RefreshCcw, Plus, Paperclip, TrendingUp, TrendingDown, ShoppingCart, FileText, ArrowUpCircle, ArrowDownCircle, Sliders, AlertTriangle } from 'lucide-react';
import { formatCurrency } from '@/lib/utils/accountingHelpers';
import { getStockStatus, getStockStatusLabel, getStockStatusColor, formatStock } from '@/lib/utils/inventoryHelpers';
import { inventoryLogsAPI, inventoryMovementAPI, inventoryCategoriesAPI, inventoryBrandsAPI } from '@/lib/adminAPI';
import { findCategoryForDbName, V2_CATEGORIES, slugifyServiceName } from '@/lib/v2/catalogConfig';
import WebServiceDetailsEditor from './inventory/WebServiceDetailsEditor';
import ServiceWebImageUploader from './inventory/ServiceWebImageUploader';
import ServiceSitelinkBox from './inventory/ServiceSitelinkBox';

function ProductDetailModal({ product, onClose, onUpdate, onDelete, categories = [], brands = [] }) {
    const [activeTab, setActiveTab] = useState('details');
    const [isEditing, setIsEditing] = useState(false);
    const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
    const [logs, setLogs] = useState([]);
    const [loadingLogs, setLoadingLogs] = useState(false);
    const [movement, setMovement] = useState([]);

    const handleAttemptClose = () => {
        if (isEditing) {
            setShowDiscardConfirm(true);
        } else {
            onClose();
        }
    };
    const [loadingMovement, setLoadingMovement] = useState(false);
    const [newNote, setNewNote] = useState('');
    const [noteFiles, setNoteFiles] = useState([]);
    const [submittingNote, setSubmittingNote] = useState(false);

    // ── Stock Adjustment ──────────────────────────────────────────────────────
    const [showAdjustment, setShowAdjustment] = useState(false);
    const [adjustmentType, setAdjustmentType] = useState('add'); // 'add' | 'remove'
    const [adjustmentQty, setAdjustmentQty] = useState('');
    const [adjustmentNote, setAdjustmentNote] = useState('');
    const [savingAdjustment, setSavingAdjustment] = useState(false);

    const [editedProduct, setEditedProduct] = useState(() => {
        const initialImages = Array.isArray(product.images) ? product.images.filter(Boolean) : [];
        const initialWebDetails = product.web_details ? {
            ...product.web_details,
            thumbnail_image: product.web_details.thumbnail_image || initialImages[0] || null,
            hero_image: product.web_details.hero_image || initialImages[1] || null
        } : (initialImages.length > 0 ? {
            thumbnail_image: initialImages[0] || null,
            hero_image: initialImages[1] || null
        } : null);

        return {
            ...product,
            description: product.description || product.web_details?.description || '',
            sale_price: parseFloat(product.sale_price) || 0,
            purchase_price: parseFloat(product.purchase_price) || 0,
            current_stock: parseFloat(product.current_stock) || 0,
            min_stock_level: parseInt(product.min_stock_level) || 0,
            terms_conditions: Array.isArray(product.terms_conditions) ? product.terms_conditions : [],
            job_type: product.job_type || '',
            web_details: initialWebDetails
        };
    });

    // Inline add category / brand
    const [addingList, setAddingList] = useState(null);
    const [newListItem, setNewListItem] = useState('');
    const [addingListError, setAddingListError] = useState('');
    const [localCategories, setLocalCategories] = useState(categories);
    const [localBrands, setLocalBrands] = useState(brands);

    useEffect(() => {
        if (Array.isArray(categories)) {
            const sanitized = categories.map(c =>
                c.name === 'Washing Machine Parts' ? { ...c, name: 'Washing Machine' } : c
            );
            if (!sanitized.some(c => (c.name || '').toLowerCase() === 'hob')) {
                sanitized.push({ id: '_hob', name: 'HOB' });
            }
            setLocalCategories(sanitized);
        }
    }, [categories]);

    const handleAddListItem = async () => {
        const name = newListItem.trim();
        if (!name) return;
        try {
            if (addingList === 'category') {
                await inventoryCategoriesAPI.create({ name });
                setLocalCategories(prev => [...prev, { id: `_new_${name}`, name }]);
                setEditedProduct(prev => ({ ...prev, category: name }));
            } else {
                await inventoryBrandsAPI.create({ name });
                setLocalBrands(prev => [...prev, { id: `_new_${name}`, name }]);
                setEditedProduct(prev => ({ ...prev, brand: name }));
            }
            setNewListItem('');
            setAddingList(null);
            setAddingListError('');
        } catch (err) {
            setAddingListError(err?.message || 'Failed to add — it may already exist.');
        }
    };

    // Fetch logs when interactions tab is active
    useEffect(() => {
        if (activeTab === 'interactions' && product.id) {
            const fetchLogs = async () => {
                try {
                    setLoadingLogs(true);
                    const logData = await inventoryLogsAPI.getByInventoryId(product.id);
                    setLogs(logData || []);
                } catch (err) {
                    console.error('Failed to fetch inventory logs:', err);
                } finally {
                    setLoadingLogs(false);
                }
            };
            fetchLogs();
        }
    }, [activeTab, product.id]);

    // Fetch movement data when analysis tab is active
    useEffect(() => {
        if (activeTab === 'analysis' && product.id) {
            const fetchMovement = async () => {
                try {
                    setLoadingMovement(true);
                    const movementData = await inventoryMovementAPI.getByInventoryId(product.id);
                    setMovement(movementData || []);
                } catch (err) {
                    console.error('Failed to fetch movement data:', err);
                } finally {
                    setLoadingMovement(false);
                }
            };
            fetchMovement();
        }
    }, [activeTab, product.id]);

    const tabs = [
        { id: 'details', label: 'Master Details', icon: Package },
        { id: 'interactions', label: 'Interactions', icon: MessageSquare },
        { id: 'analysis', label: 'Analysis', icon: BarChart2 },
    ];

    const stockStatus = getStockStatus(product.current_stock, product.min_stock_level, product.type === 'service');
    const statusColor = getStockStatusColor(stockStatus);
    const statusLabel = getStockStatusLabel(stockStatus);
    const categoryName = categories.find(c => c.name === product.category)?.name || product.category;

    const handleSave = () => {
        if ((editedProduct.subtype || 'tech') === 'web' && !editedProduct.job_type) {
            alert('Please select a Job Type (Install / Uninstall, Service / Maintenance, or Repair) for this web service/product.');
            return;
        }
        const cleanedSlug = editedProduct.web_details?.slug
            ? slugifyServiceName(editedProduct.web_details.slug) || null
            : null;
        const updated = {
            ...editedProduct,
            description: editedProduct.description?.trim() || null,
            web_details: (editedProduct.web_details || cleanedSlug) ? {
                ...(editedProduct.web_details || {}),
                slug: cleanedSlug,
                description: editedProduct.description?.trim() || null
            } : null
        };
        onUpdate(updated);
        setIsEditing(false);
    };

    const handleStockAdjustment = async () => {
        const qty = parseFloat(adjustmentQty);
        if (!qty || qty <= 0) return;
        setSavingAdjustment(true);
        try {
            const delta = adjustmentType === 'add' ? qty : -qty;
            const newStock = Math.max(0, (product.current_stock || 0) + delta);
            await onUpdate({ ...product, current_stock: newStock });
            // Log the adjustment
            await inventoryLogsAPI.create({
                inventory_id: product.id,
                type: 'adjustment',
                quantity_changed: delta,
                previous_quantity: product.current_stock || 0,
                new_quantity: newStock,
                reference_type: 'manual',
                notes: adjustmentNote.trim() || `Stock ${adjustmentType === 'add' ? 'added' : 'removed'}: ${qty} ${product.unit_of_measure || 'pcs'}`
            });
            setShowAdjustment(false);
            setAdjustmentQty('');
            setAdjustmentNote('');
        } catch (err) {
            console.error('Stock adjustment failed:', err);
            alert('Failed to adjust stock');
        } finally {
            setSavingAdjustment(false);
        }
    };

    // ── Interaction helpers ────────────────────────────────────────────────────

    const getInteractionIcon = (type) => {
        switch (type) {
            case 'sale': return ShoppingCart;
            case 'purchase': return ShoppingCart;
            case 'edit': return Edit2;
            case 'initial': return Package;
            case 'adjustment': return RefreshCcw;
            default: return FileText;
        }
    };

    const getInteractionColor = (type) => {
        switch (type) {
            case 'sale': return '#10b981';
            case 'purchase': return '#6366f1';
            case 'edit': return '#f59e0b';
            case 'initial': return '#3b82f6';
            case 'adjustment': return '#8b5cf6';
            default: return 'var(--text-secondary)';
        }
    };

    const getInteractionLabel = (log) => {
        switch (log.type) {
            case 'edit': return 'Product details edited';
            case 'initial': return `Opening stock set: ${log.new_quantity} ${product.unit_of_measure || 'pcs'}`;
            case 'adjustment': return log.notes || 'Stock adjusted';
            case 'sale': return `Used in sales invoice`;
            case 'purchase': return `Added via purchase invoice`;
            default: return log.notes || log.type;
        }
    };

    const handleAddNote = async () => {
        if (!newNote.trim()) return;
        setSubmittingNote(true);
        try {
            await inventoryLogsAPI.create({
                inventory_id: product.id,
                type: 'note',
                quantity_changed: 0,
                previous_quantity: product.current_stock || 0,
                new_quantity: product.current_stock || 0,
                reference_type: 'manual',
                notes: newNote.trim()
            });
            // Refresh logs
            const logData = await inventoryLogsAPI.getByInventoryId(product.id);
            setLogs(logData || []);
            setNewNote('');
            setNoteFiles([]);
        } catch (err) {
            console.error('Failed to add note:', err);
        } finally {
            setSubmittingNote(false);
        }
    };

    // ── Analysis calculations ──────────────────────────────────────────────────

    const salesMovement = movement.filter(m => m.type === 'sale');
    const purchaseMovement = movement.filter(m => m.type === 'purchase');

    const totalSalesQty = salesMovement.reduce((sum, m) => sum + (m.qty || 0), 0);
    const totalPurchaseQty = purchaseMovement.reduce((sum, m) => sum + (m.qty || 0), 0);
    const openingQty = parseFloat(product.opening_balance_qty) || 0;
    const calculatedClosing = openingQty + totalPurchaseQty - totalSalesQty;

    const avgSalePrice = salesMovement.length > 0
        ? salesMovement.reduce((sum, m) => sum + (m.unit_price || 0), 0) / salesMovement.length
        : null;
    const avgPurchasePrice = purchaseMovement.length > 0
        ? purchaseMovement.reduce((sum, m) => sum + (m.unit_price || 0), 0) / purchaseMovement.length
        : null;

    const matchedCategory = findCategoryForDbName(editedProduct.category);
    const catNeedle = String(editedProduct.category || '').toLowerCase().trim();
    const rawSubcategories = (matchedCategory?.subcategories || []).filter(s => !s.isDeleted && s.enabled !== false);
    const availableSubcategories = (catNeedle === 'hob' || catNeedle === 'built-in hob')
        ? rawSubcategories.filter(s => s.slug === 'built-in-hob' || s.name.toLowerCase().includes('hob'))
        : rawSubcategories;

    return (
        <div className="modal-overlay" onClick={handleAttemptClose}>
            <div className="modal-container" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '900px', maxHeight: '90vh' }}>
                {/* Header */}
                <div className="modal-header" style={{ borderBottom: '2px solid var(--border-primary)' }}>
                    <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-sm)' }}>
                            <h2 className="modal-title" style={{ margin: 0 }}>{product.name}</h2>
                            <span style={{
                                padding: '2px 8px',
                                borderRadius: 'var(--radius-sm)',
                                fontSize: 'var(--font-size-xs)',
                                backgroundColor: `${statusColor}20`,
                                color: statusColor,
                                fontWeight: 500,
                                textTransform: 'capitalize'
                            }}>
                                {statusLabel}
                            </span>
                        </div>
                        <div style={{ display: 'flex', gap: 'var(--spacing-md)', marginTop: '4px', fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)' }}>
                            <span style={{ fontFamily: 'monospace' }}>{product.sku}</span>
                            <span>•</span>
                            <span>{categoryName}</span>
                            <span>•</span>
                            <span style={{ textTransform: 'capitalize' }}>{product.type}</span>
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: 'var(--spacing-sm)' }}>
                        {activeTab === 'details' && (
                            <button
                                className="btn btn-secondary"
                                onClick={() => isEditing ? handleSave() : setIsEditing(true)}
                                style={{ fontSize: 'var(--font-size-sm)' }}
                            >
                                {isEditing ? <><Save size={16} /> Save</> : <><Edit2 size={16} /> Edit</>}
                            </button>
                        )}
                        <button
                            className="btn btn-secondary"
                            style={{ color: '#ef4444', borderColor: '#ef4444' }}
                            onClick={onDelete}
                        >
                            <Trash2 size={16} />
                        </button>
                        <button className="btn-icon" onClick={handleAttemptClose} style={{ backgroundColor: 'var(--bg-tertiary)' }}>
                            <X size={20} />
                        </button>
                    </div>
                </div>

                {/* Tabs */}
                <div className="modal-tabs" style={{ borderBottom: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)' }}>
                    {tabs.map(tab => {
                        const Icon = tab.icon;
                        return (
                            <button
                                key={tab.id}
                                className={`modal-tab ${activeTab === tab.id ? 'active' : ''}`}
                                onClick={() => setActiveTab(tab.id)}
                                style={{ padding: 'var(--spacing-sm) var(--spacing-md)', fontSize: 'var(--font-size-sm)' }}
                            >
                                <Icon size={16} />
                                {tab.label}
                            </button>
                        );
                    })}
                </div>

                {/* Content */}
                <div className="modal-content" style={{ padding: 'var(--spacing-lg)', maxHeight: '60vh', overflowY: 'auto' }}>

                    {/* ══ MASTER DETAILS TAB ══════════════════════════════════ */}
                    {activeTab === 'details' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-lg)' }}>
                            {/* Add category/brand mini-modal */}
                            {addingList && (
                                <div style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.4)' }} onClick={() => { setAddingList(null); setNewListItem(''); setAddingListError(''); }}>
                                    <div style={{ backgroundColor: 'var(--bg-primary)', borderRadius: 'var(--radius-lg)', padding: 'var(--spacing-lg)', width: '360px', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }} onClick={e => e.stopPropagation()}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-md)' }}>
                                            <h4 style={{ margin: 0, fontSize: 'var(--font-size-md)' }}>Add New {addingList === 'category' ? 'Category' : 'Brand'}</h4>
                                            <button type="button" className="btn-icon" onClick={() => { setAddingList(null); setNewListItem(''); setAddingListError(''); }}><X size={16} /></button>
                                        </div>
                                        <input type="text" className="form-input" value={newListItem} onChange={e => { setNewListItem(e.target.value); setAddingListError(''); }} placeholder={addingList === 'category' ? 'e.g., Air Conditioners' : 'e.g., Samsung'} autoFocus onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), handleAddListItem())} style={{ marginBottom: 'var(--spacing-xs)' }} />
                                        {addingListError && <div style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)', marginBottom: 'var(--spacing-xs)' }}>{addingListError}</div>}
                                        <div style={{ display: 'flex', gap: 'var(--spacing-sm)', marginTop: 'var(--spacing-sm)' }}>
                                            <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={handleAddListItem}>Add {addingList === 'category' ? 'Category' : 'Brand'}</button>
                                            <button type="button" className="btn btn-secondary" onClick={() => { setAddingList(null); setNewListItem(''); setAddingListError(''); }}>Cancel</button>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* ── Service Images: 1:1 Thumbnail & 2:1 Hero ── */}
                            {((editedProduct.subtype || 'tech') === 'web' || product.subtype === 'web') && (
                                <div style={{ padding: 'var(--spacing-md)', backgroundColor: 'var(--bg-elevated)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                                    <h3 style={{ fontSize: 'var(--font-size-md)', fontWeight: 600, marginBottom: 'var(--spacing-xs)', color: 'var(--text-primary)' }}>
                                        Service Images (Website Storefront)
                                    </h3>
                                    <p style={{ margin: '0 0 var(--spacing-md) 0', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
                                        Upload 1:1 thumbnail for service cards and 2:1 hero for the opened service modal.
                                    </p>
                                    <ServiceWebImageUploader
                                        thumbnailUrl={editedProduct.web_details?.thumbnail_image || editedProduct.images?.[0] || ''}
                                        heroUrl={editedProduct.web_details?.hero_image || editedProduct.images?.[1] || ''}
                                        disabled={!isEditing}
                                        onThumbnailChange={(url) => {
                                            const currentHero = editedProduct.web_details?.hero_image || editedProduct.images?.[1] || null;
                                            const nextWeb = { ...(editedProduct.web_details || {}), thumbnail_image: url, hero_image: currentHero };
                                            const nextImages = [url, currentHero].filter(Boolean);
                                            setEditedProduct(prev => ({
                                                ...prev,
                                                web_details: nextWeb,
                                                images: nextImages
                                            }));
                                        }}
                                        onHeroChange={(url) => {
                                            const currentThumb = editedProduct.web_details?.thumbnail_image || editedProduct.images?.[0] || null;
                                            const nextWeb = { ...(editedProduct.web_details || {}), hero_image: url, thumbnail_image: currentThumb };
                                            const nextImages = [currentThumb, url].filter(Boolean);
                                            setEditedProduct(prev => ({
                                                ...prev,
                                                web_details: nextWeb,
                                                images: nextImages
                                            }));
                                        }}
                                    />
                                </div>
                            )}

                            {/* Basic Information */}
                            <div>
                                <h3 style={{ fontSize: 'var(--font-size-md)', fontWeight: 600, marginBottom: 'var(--spacing-md)', color: 'var(--text-primary)' }}>
                                    Basic Information
                                </h3>
                                <div className="form-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                                    <div className="form-group">
                                        <label className="form-label">Product Name *</label>
                                        <input
                                            type="text"
                                            className="form-input"
                                            value={editedProduct.name}
                                            onChange={(e) => setEditedProduct({ ...editedProduct, name: e.target.value })}
                                            disabled={!isEditing}
                                            style={{ backgroundColor: isEditing ? 'var(--bg-primary)' : 'var(--bg-tertiary)' }}
                                        />
                                    </div>

                                    <div className="form-group">
                                        <label className="form-label">SKU Code</label>
                                        <input
                                            type="text"
                                            className="form-input"
                                            value={editedProduct.sku}
                                            disabled
                                            style={{ backgroundColor: 'var(--bg-tertiary)', fontFamily: 'monospace' }}
                                        />
                                    </div>

                                    <div className="form-group">
                                        <label className="form-label">Type</label>
                                        <select className="form-select" value={editedProduct.type} disabled style={{ backgroundColor: 'var(--bg-tertiary)' }}>
                                            <option value="product">Product</option>
                                            <option value="service">Service</option>
                                        </select>
                                    </div>

                                    <div className="form-group">
                                        <label className="form-label">Subtype</label>
                                        <select
                                            className="form-select"
                                            value={editedProduct.subtype || 'tech'}
                                            onChange={(e) => setEditedProduct({ ...editedProduct, subtype: e.target.value })}
                                            disabled={!isEditing}
                                            style={{ backgroundColor: isEditing ? 'var(--bg-primary)' : 'var(--bg-tertiary)' }}
                                        >
                                            <option value="tech">Tech (Field / Internal)</option>
                                            <option value="web">Web (Website Booking)</option>
                                        </select>
                                    </div>

                                    <div className="form-group">
                                        <label className="form-label">
                                            Job Type {(editedProduct.subtype || 'tech') === 'web' ? '*' : ''}
                                        </label>
                                        <select
                                            className="form-select"
                                            value={editedProduct.job_type || ''}
                                            onChange={(e) => setEditedProduct({ ...editedProduct, job_type: e.target.value })}
                                            disabled={!isEditing}
                                            style={{ backgroundColor: isEditing ? 'var(--bg-primary)' : 'var(--bg-tertiary)' }}
                                        >
                                            <option value="">— Select job type —</option>
                                            <option value="install_uninstall">Install / Uninstall</option>
                                            <option value="service_maintenance">Service / Maintenance</option>
                                            <option value="repair">Repair</option>
                                        </select>
                                    </div>

                                    <div className="form-group">
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                            <label className="form-label" style={{ margin: 0 }}>Category *</label>
                                            {isEditing && <button type="button" onClick={() => { setAddingList('category'); setNewListItem(''); setAddingListError(''); }} style={{ display: 'flex', alignItems: 'center', gap: '3px', fontSize: 'var(--font-size-xs)', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px' }}><Plus size={12} /> Add new</button>}
                                        </div>
                                        <select
                                            className="form-select"
                                            value={editedProduct.category}
                                            onChange={(e) => {
                                                const newCat = e.target.value;
                                                const isHob = String(newCat || '').trim().toLowerCase() === 'hob';
                                                setEditedProduct({
                                                    ...editedProduct,
                                                    category: newCat,
                                                    subcategory: isHob ? 'built-in-hob' : (editedProduct.category !== newCat ? '' : editedProduct.subcategory)
                                                });
                                            }}
                                            disabled={!isEditing}
                                            style={{ backgroundColor: isEditing ? 'var(--bg-primary)' : 'var(--bg-tertiary)' }}
                                        >
                                            <option value="">Select Category</option>
                                            {localCategories.map(cat => (
                                                <option key={cat.id} value={cat.name}>{cat.name}</option>
                                            ))}
                                        </select>
                                    </div>

                                    {((editedProduct.subtype || 'tech') === 'web' || editedProduct.type === 'product') && (
                                        <div className="form-group">
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                                <label className="form-label" style={{ margin: 0 }}>Subcategory</label>
                                            </div>
                                            <select
                                                className="form-select"
                                                value={editedProduct.subcategory || ''}
                                                onChange={(e) => setEditedProduct({ ...editedProduct, subcategory: e.target.value })}
                                                disabled={!isEditing}
                                                style={{ backgroundColor: isEditing ? 'var(--bg-primary)' : 'var(--bg-tertiary)' }}
                                            >
                                                <option value="">
                                                    {!editedProduct.category
                                                        ? '— Select category first —'
                                                        : availableSubcategories.length === 0
                                                        ? '— No subcategories found —'
                                                        : '— Select subcategory —'}
                                                </option>
                                                {availableSubcategories.map(sub => (
                                                    <option key={sub.slug} value={sub.slug}>{sub.name}</option>
                                                ))}
                                                {availableSubcategories.length === 0 && V2_CATEGORIES.flatMap(c => c.subcategories || []).map(sub => (
                                                    <option key={sub.slug} value={sub.slug}>{sub.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                    )}

                                    {(editedProduct.subtype || 'tech') !== 'web' && (
                                        <div className="form-group">
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                                <label className="form-label" style={{ margin: 0 }}>Brand</label>
                                                {isEditing && <button type="button" onClick={() => { setAddingList('brand'); setNewListItem(''); setAddingListError(''); }} style={{ display: 'flex', alignItems: 'center', gap: '3px', fontSize: 'var(--font-size-xs)', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px' }}><Plus size={12} /> Add new</button>}
                                            </div>
                                            <select
                                                className="form-select"
                                                value={editedProduct.brand || ''}
                                                onChange={(e) => setEditedProduct({ ...editedProduct, brand: e.target.value })}
                                                disabled={!isEditing}
                                                style={{ backgroundColor: isEditing ? 'var(--bg-primary)' : 'var(--bg-tertiary)' }}
                                            >
                                                <option value="">— Select brand —</option>
                                                {localBrands.map(b => (
                                                    <option key={b.id} value={b.name}>{b.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                    )}

                                    <div className="form-group">
                                        <label className="form-label">Unit of Measure</label>
                                        <input
                                            type="text"
                                            className="form-input"
                                            value={editedProduct.unit_of_measure || ''}
                                            onChange={(e) => setEditedProduct({ ...editedProduct, unit_of_measure: e.target.value })}
                                            disabled={!isEditing || product.type === 'service'}
                                            style={{ backgroundColor: isEditing ? 'var(--bg-primary)' : 'var(--bg-tertiary)' }}
                                        />
                                    </div>

                                    <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                                        <label className="form-label">
                                            Description {(editedProduct.subtype || 'tech') === 'web' ? '(Visible on Storefront)' : ''}
                                        </label>
                                        <textarea
                                            className="form-textarea"
                                            value={editedProduct.description || ''}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                setEditedProduct(prev => ({
                                                    ...prev,
                                                    description: val,
                                                    web_details: prev.web_details ? { ...prev.web_details, description: val } : prev.web_details
                                                }));
                                            }}
                                            disabled={!isEditing}
                                            rows={3}
                                            placeholder={editedProduct.type === 'service' ? 'Service description (displayed under price on storefront popup modal)...' : 'Product description...'}
                                            style={{
                                                backgroundColor: isEditing ? 'var(--bg-primary)' : 'var(--bg-tertiary)',
                                                width: '100%',
                                                resize: 'vertical'
                                            }}
                                        />
                                        {(editedProduct.subtype || 'tech') === 'web' && (
                                            <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '4px', display: 'block' }}>
                                                This description appears prominently under the price in the service details popup modal on the storefront.
                                            </span>
                                        )}
                                    </div>

                                    {((editedProduct.subtype || 'tech') === 'web' || product.subtype === 'web') && (
                                        <ServiceSitelinkBox
                                            service={editedProduct}
                                            isEditing={isEditing}
                                            onChangeSlug={(slugVal) => {
                                                setEditedProduct(prev => ({
                                                    ...prev,
                                                    web_details: {
                                                        ...(prev.web_details || {}),
                                                        slug: slugVal || null,
                                                    },
                                                }));
                                            }}
                                        />
                                    )}
                                </div>
                            </div>

                            {/* Pricing Information */}
                            <div style={{ padding: 'var(--spacing-md)', backgroundColor: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                                <h3 style={{ fontSize: 'var(--font-size-md)', fontWeight: 600, marginBottom: 'var(--spacing-md)', color: 'var(--text-primary)' }}>
                                    Pricing
                                </h3>
                                <div className="form-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                                    <div className="form-group">
                                        <label className="form-label">Purchase Rate (₹)</label>
                                        <input
                                            type="number"
                                            className="form-input"
                                            value={editedProduct.purchase_price ?? ''}
                                            onChange={(e) => setEditedProduct({ ...editedProduct, purchase_price: parseFloat(e.target.value) || 0 })}
                                            disabled={!isEditing}
                                            placeholder="0.00"
                                            style={{ backgroundColor: isEditing ? 'var(--bg-primary)' : 'var(--bg-elevated)' }}
                                        />
                                        <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: '3px' }}>Your cost / purchase cost</div>
                                    </div>

                                    <div className="form-group">
                                        <label className="form-label">Sale Price (₹) *</label>
                                        <input
                                            type="number"
                                            className="form-input"
                                            value={editedProduct.sale_price ?? ''}
                                            onChange={(e) => setEditedProduct({ ...editedProduct, sale_price: parseFloat(e.target.value) || 0 })}
                                            disabled={!isEditing}
                                            style={{ backgroundColor: isEditing ? 'var(--bg-primary)' : 'var(--bg-elevated)' }}
                                        />
                                        <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: '3px' }}>Standard sale price</div>
                                    </div>

                                    <div className="form-group">
                                        <label className="form-label">Dealer Price (₹)</label>
                                        <input
                                            type="number"
                                            className="form-input"
                                            value={editedProduct.dealer_price ?? ''}
                                            onChange={(e) => setEditedProduct({ ...editedProduct, dealer_price: parseFloat(e.target.value) || 0 })}
                                            disabled={!isEditing}
                                            placeholder="0.00"
                                            style={{ backgroundColor: isEditing ? 'var(--bg-primary)' : 'var(--bg-elevated)' }}
                                        />
                                        <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: '3px' }}>Price for dealers / partners</div>
                                    </div>

                                    <div className="form-group">
                                        <label className="form-label">Retail Price / MRP (₹)</label>
                                        <input
                                            type="number"
                                            className="form-input"
                                            value={editedProduct.retail_price ?? ''}
                                            onChange={(e) => setEditedProduct({ ...editedProduct, retail_price: parseFloat(e.target.value) || 0 })}
                                            disabled={!isEditing}
                                            placeholder="0.00"
                                            style={{ backgroundColor: isEditing ? 'var(--bg-primary)' : 'var(--bg-elevated)' }}
                                        />
                                        <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: '3px' }}>Maximum Retail Price</div>
                                    </div>
                                </div>

                                {/* Margin summary */}
                                <div style={{ marginTop: 'var(--spacing-md)', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 'var(--spacing-sm)' }}>
                                    {[
                                        { label: 'Sale Margin', price: editedProduct.sale_price },
                                        { label: 'Dealer Margin', price: editedProduct.dealer_price },
                                        { label: 'Retail Margin', price: editedProduct.retail_price }
                                    ].map(({ label, price }) => {
                                        const cost = parseFloat(editedProduct.purchase_price) || 0;
                                        const p = parseFloat(price) || 0;
                                        const margin = p - cost;
                                        const pct = cost > 0 ? ((margin / cost) * 100).toFixed(1) : null;
                                        return (
                                            <div key={label} style={{ padding: 'var(--spacing-sm)', backgroundColor: 'var(--bg-elevated)', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                                                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>{label}</div>
                                                <div style={{ fontWeight: 600, color: p > 0 ? (margin >= 0 ? 'var(--color-success)' : 'var(--color-danger)') : 'var(--text-tertiary)' }}>
                                                    {p > 0 ? `₹${margin.toFixed(2)}${pct ? ` (${pct}%)` : ''}` : '—'}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>


                            {/* GST Details */}
                            {product.gst_applicable && (
                                <div style={{ padding: 'var(--spacing-md)', backgroundColor: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                                    <h3 style={{ fontSize: 'var(--font-size-md)', fontWeight: 600, marginBottom: 'var(--spacing-md)', color: 'var(--text-primary)' }}>
                                        GST Details
                                    </h3>
                                    <div className="form-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                                        <div className="form-group">
                                            <label className="form-label">GST Rate</label>
                                            <input type="text" className="form-input" value={`${product.gst_rate || 0}%`} disabled style={{ backgroundColor: 'var(--bg-elevated)' }} />
                                        </div>
                                        <div className="form-group">
                                            <label className="form-label">HSN/SAC Code</label>
                                            <input type="text" className="form-input" value={product.hsn_code || product.sac_code || ''} disabled style={{ backgroundColor: 'var(--bg-elevated)', fontFamily: 'monospace' }} />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* ── Item-Specific Terms & Conditions ─────────── */}
                            <div style={{ padding: 'var(--spacing-md)', backgroundColor: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-md)' }}>
                                    <div>
                                        <h3 style={{ fontSize: 'var(--font-size-md)', fontWeight: 600, margin: 0, color: 'var(--text-primary)' }}>
                                            Item-Specific Terms & Conditions
                                        </h3>
                                        <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                                            These terms print automatically when this item is quoted or sold.
                                        </div>
                                    </div>
                                    {isEditing && (
                                        <button
                                            type="button"
                                            className="btn btn-secondary"
                                            onClick={() => setEditedProduct({ ...editedProduct, terms_conditions: [...(editedProduct.terms_conditions || []), ''] })}
                                            style={{ padding: '4px 10px', fontSize: 'var(--font-size-xs)', display: 'flex', alignItems: 'center', gap: '4px' }}
                                        >
                                            <Plus size={14} /> Add Point
                                        </button>
                                    )}
                                </div>
                                
                                {(!editedProduct.terms_conditions || editedProduct.terms_conditions.length === 0) ? (
                                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                                        No specific terms added.
                                    </div>
                                ) : (
                                    <div style={{ display: 'grid', gap: 'var(--spacing-sm)' }}>
                                        {editedProduct.terms_conditions.map((term, index) => (
                                            <div key={index} style={{ display: 'flex', gap: 'var(--spacing-xs)', alignItems: 'center' }}>
                                                <span style={{ minWidth: '20px', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', textAlign: 'right' }}>{index + 1}.</span>
                                                <input
                                                    type="text"
                                                    value={term}
                                                    onChange={(e) => {
                                                        const newTerms = [...editedProduct.terms_conditions];
                                                        newTerms[index] = e.target.value;
                                                        setEditedProduct({ ...editedProduct, terms_conditions: newTerms });
                                                    }}
                                                    disabled={!isEditing}
                                                    className="form-input"
                                                    style={{ flex: 1, fontSize: 'var(--font-size-xs)', padding: '6px 10px', backgroundColor: isEditing ? 'var(--bg-primary)' : 'var(--bg-elevated)' }}
                                                    placeholder="Enter term..."
                                                />
                                                {isEditing && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const newTerms = editedProduct.terms_conditions.filter((_, i) => i !== index);
                                                            setEditedProduct({ ...editedProduct, terms_conditions: newTerms });
                                                        }}
                                                        style={{ padding: '4px', border: 'none', background: 'none', color: 'var(--color-danger)', cursor: 'pointer' }}
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* ── Website Service Specific Details (Subtype: Web) ── */}
                            {((editedProduct.subtype || 'tech') === 'web' || product.subtype === 'web') && (
                                <WebServiceDetailsEditor
                                    value={editedProduct.web_details}
                                    onChange={(val) => setEditedProduct(prev => ({ ...prev, web_details: val }))}
                                    disabled={!isEditing}
                                    serviceName={editedProduct.name}
                                    categoryName={editedProduct.category}
                                />
                            )}

                            {/* ── Stock Adjustment — Products Only ─────────── */}
                            {product.type === 'product' && (
                                <div style={{ padding: 'var(--spacing-md)', backgroundColor: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: showAdjustment ? 'var(--spacing-md)' : 0 }}>
                                        <div>
                                            <h3 style={{ fontSize: 'var(--font-size-md)', fontWeight: 600, margin: 0, color: 'var(--text-primary)' }}>
                                                Stock Adjustment
                                            </h3>
                                            <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                                                Current: <strong style={{ color: 'var(--text-primary)' }}>{product.current_stock || 0} {product.unit_of_measure || 'pcs'}</strong>
                                            </div>
                                        </div>
                                        <button
                                            className={`btn ${showAdjustment ? 'btn-secondary' : 'btn-primary'}`}
                                            style={{ fontSize: 'var(--font-size-sm)', padding: '6px 14px' }}
                                            onClick={() => { setShowAdjustment(v => !v); setAdjustmentQty(''); setAdjustmentNote(''); }}
                                        >
                                            <Sliders size={14} />
                                            {showAdjustment ? 'Cancel' : 'Adjust Stock'}
                                        </button>
                                    </div>

                                    {showAdjustment && (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-sm)' }}>
                                            {/* Add / Remove toggle */}
                                            <div style={{ display: 'flex', gap: 'var(--spacing-sm)' }}>
                                                <button
                                                    type="button"
                                                    onClick={() => setAdjustmentType('add')}
                                                    style={{
                                                        flex: 1, padding: '8px', borderRadius: 'var(--radius-sm)', cursor: 'pointer',
                                                        border: `2px solid ${adjustmentType === 'add' ? '#10b981' : 'var(--border-primary)'}`,
                                                        backgroundColor: adjustmentType === 'add' ? '#10b98118' : 'var(--bg-elevated)',
                                                        color: adjustmentType === 'add' ? '#10b981' : 'var(--text-secondary)',
                                                        fontWeight: 600, fontSize: 'var(--font-size-sm)',
                                                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                                                    }}
                                                >
                                                    <ArrowUpCircle size={16} /> Add Stock
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setAdjustmentType('remove')}
                                                    style={{
                                                        flex: 1, padding: '8px', borderRadius: 'var(--radius-sm)', cursor: 'pointer',
                                                        border: `2px solid ${adjustmentType === 'remove' ? '#ef4444' : 'var(--border-primary)'}`,
                                                        backgroundColor: adjustmentType === 'remove' ? '#ef444418' : 'var(--bg-elevated)',
                                                        color: adjustmentType === 'remove' ? '#ef4444' : 'var(--text-secondary)',
                                                        fontWeight: 600, fontSize: 'var(--font-size-sm)',
                                                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                                                    }}
                                                >
                                                    <ArrowDownCircle size={16} /> Remove Stock
                                                </button>
                                            </div>

                                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 'var(--spacing-sm)' }}>
                                                <div>
                                                    <label className="form-label" style={{ fontSize: 'var(--font-size-xs)' }}>
                                                        Quantity ({product.unit_of_measure || 'pcs'})
                                                    </label>
                                                    <input
                                                        type="number"
                                                        className="form-input"
                                                        value={adjustmentQty}
                                                        onChange={e => setAdjustmentQty(e.target.value)}
                                                        min="0.01"
                                                        step="1"
                                                        placeholder="0"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="form-label" style={{ fontSize: 'var(--font-size-xs)' }}>Reason / Note</label>
                                                    <input
                                                        type="text"
                                                        className="form-input"
                                                        value={adjustmentNote}
                                                        onChange={e => setAdjustmentNote(e.target.value)}
                                                        placeholder="e.g. Received new stock, Damaged goods..."
                                                    />
                                                </div>
                                            </div>

                                            {/* Preview */}
                                            {adjustmentQty > 0 && (
                                                <div style={{ padding: 'var(--spacing-sm)', backgroundColor: 'var(--bg-elevated)', borderRadius: 'var(--radius-sm)', fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                    <span>{product.current_stock || 0}</span>
                                                    <span style={{ color: adjustmentType === 'add' ? '#10b981' : '#ef4444', fontWeight: 700 }}>
                                                        {adjustmentType === 'add' ? `+${adjustmentQty}` : `−${adjustmentQty}`}
                                                    </span>
                                                    <span>→</span>
                                                    <strong style={{ color: 'var(--text-primary)' }}>
                                                        {Math.max(0, (product.current_stock || 0) + (adjustmentType === 'add' ? parseFloat(adjustmentQty) : -parseFloat(adjustmentQty)))} {product.unit_of_measure || 'pcs'}
                                                    </strong>
                                                </div>
                                            )}

                                            <button
                                                className="btn btn-primary"
                                                onClick={handleStockAdjustment}
                                                disabled={!adjustmentQty || parseFloat(adjustmentQty) <= 0 || savingAdjustment}
                                                style={{ fontSize: 'var(--font-size-sm)' }}
                                            >
                                                {savingAdjustment ? 'Saving...' : `Confirm ${adjustmentType === 'add' ? 'Add' : 'Remove'} Stock`}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}


                    {/* ══ INTERACTIONS TAB ════════════════════════════════════ */}
                    {activeTab === 'interactions' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-md)' }}>

                            {/* Add Note Section */}
                            <div style={{ backgroundColor: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', padding: 'var(--spacing-md)' }}>
                                <h4 style={{ margin: '0 0 var(--spacing-sm)', fontSize: 'var(--font-size-sm)', fontWeight: 600 }}>Add Note</h4>
                                <textarea
                                    className="form-textarea"
                                    rows={3}
                                    value={newNote}
                                    onChange={(e) => setNewNote(e.target.value)}
                                    placeholder="Add a note about this product (e.g. changed supplier, price negotiated)..."
                                    style={{ marginBottom: 'var(--spacing-sm)', resize: 'vertical' }}
                                />
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                                        <Paperclip size={14} />
                                        Attach file
                                        <input
                                            type="file"
                                            multiple
                                            accept="image/*,application/pdf"
                                            style={{ display: 'none' }}
                                            onChange={(e) => setNoteFiles(Array.from(e.target.files))}
                                        />
                                        {noteFiles.length > 0 && <span style={{ color: 'var(--color-primary)' }}>({noteFiles.length} file{noteFiles.length > 1 ? 's' : ''})</span>}
                                    </label>
                                    <button
                                        className="btn btn-primary"
                                        onClick={handleAddNote}
                                        disabled={!newNote.trim() || submittingNote}
                                        style={{ fontSize: 'var(--font-size-sm)', padding: '6px 14px' }}
                                    >
                                        <Plus size={14} />
                                        {submittingNote ? 'Saving...' : 'Add Note'}
                                    </button>
                                </div>
                            </div>

                            {/* Interaction Timeline */}
                            {loadingLogs ? (
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--spacing-xl)', color: 'var(--text-secondary)' }}>
                                    <RefreshCcw size={16} style={{ marginRight: '8px', animation: 'spin 1s linear infinite' }} />
                                    Loading interactions...
                                </div>
                            ) : logs.length === 0 ? (
                                <div style={{ padding: 'var(--spacing-xl)', textAlign: 'center', color: 'var(--text-tertiary)', border: '2px dashed var(--border-primary)', borderRadius: 'var(--radius-md)' }}>
                                    <MessageSquare size={36} style={{ margin: '0 auto var(--spacing-sm)', opacity: 0.4 }} />
                                    <p style={{ fontWeight: 500 }}>No interactions yet</p>
                                    <p style={{ fontSize: 'var(--font-size-sm)' }}>Interactions will appear here as this product is used in invoices or edited.</p>
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                                    {logs.map((log, idx) => {
                                        const Icon = getInteractionIcon(log.type);
                                        const color = getInteractionColor(log.type);
                                        const isLast = idx === logs.length - 1;
                                        return (
                                            <div key={log.id} style={{ display: 'flex', gap: 'var(--spacing-md)', position: 'relative' }}>
                                                {/* Timeline line */}
                                                {!isLast && (
                                                    <div style={{ position: 'absolute', left: '16px', top: '36px', bottom: 0, width: '2px', backgroundColor: 'var(--border-primary)' }} />
                                                )}
                                                {/* Icon */}
                                                <div style={{ width: '34px', height: '34px', borderRadius: '50%', backgroundColor: `${color}18`, border: `2px solid ${color}40`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, zIndex: 1 }}>
                                                    <Icon size={14} style={{ color }} />
                                                </div>
                                                {/* Content */}
                                                <div style={{ flex: 1, paddingBottom: 'var(--spacing-md)' }}>
                                                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--spacing-sm)', marginBottom: '2px' }}>
                                                        <span style={{ fontSize: 'var(--font-size-sm)', fontWeight: 500, color: 'var(--text-primary)' }}>
                                                            {getInteractionLabel(log)}
                                                        </span>
                                                        <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 500, letterSpacing: '0.04em', backgroundColor: `${color}14`, padding: '1px 6px', borderRadius: '4px' }}>
                                                            {log.type}
                                                        </span>
                                                    </div>
                                                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
                                                        {new Date(log.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                                                        {' · '}
                                                        {new Date(log.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ══ ANALYSIS TAB ════════════════════════════════════════ */}
                    {activeTab === 'analysis' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-lg)' }}>
                            {/* Summary Cards */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 'var(--spacing-md)' }}>
                                {/* Current Sale Price */}
                                <div style={{ padding: 'var(--spacing-md)', backgroundColor: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <TrendingUp size={12} /> Current Sale Price
                                    </div>
                                    <div style={{ fontSize: 'var(--font-size-xl)', fontWeight: 700, color: '#10b981' }}>
                                        {formatCurrency(product.sale_price)}
                                    </div>
                                    {avgSalePrice !== null && (
                                        <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                                            Avg sold: {formatCurrency(avgSalePrice)}
                                        </div>
                                    )}
                                </div>

                                {/* Current Purchase Price */}
                                <div style={{ padding: 'var(--spacing-md)', backgroundColor: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <TrendingDown size={12} /> Current Purchase Price
                                    </div>
                                    <div style={{ fontSize: 'var(--font-size-xl)', fontWeight: 700, color: '#6366f1' }}>
                                        {formatCurrency(product.purchase_price)}
                                    </div>
                                    {avgPurchasePrice !== null && (
                                        <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                                            Avg purchased: {formatCurrency(avgPurchasePrice)}
                                        </div>
                                    )}
                                </div>

                                {/* Stock Now */}
                                {product.type === 'product' && (
                                    <div style={{ padding: 'var(--spacing-md)', backgroundColor: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                                        <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            <Package size={12} /> Current Stock
                                        </div>
                                        <div style={{ fontSize: 'var(--font-size-xl)', fontWeight: 700, color: statusColor }}>
                                            {formatStock(product.current_stock, product.unit_of_measure)}
                                        </div>
                                        <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                                            Value: {formatCurrency((product.current_stock || 0) * (product.purchase_price || 0))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Stock Equation — Products Only */}
                            {product.type === 'product' && (
                                <div style={{ padding: 'var(--spacing-md)', backgroundColor: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                                    <h4 style={{ margin: '0 0 var(--spacing-md)', fontSize: 'var(--font-size-sm)', fontWeight: 600 }}>Stock Calculation</h4>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 'var(--spacing-sm)', textAlign: 'center' }}>
                                        {[
                                            { label: 'Opening Stock', value: openingQty, color: 'var(--text-primary)' },
                                            { label: '+ Purchased', value: totalPurchaseQty, color: '#6366f1' },
                                            { label: '− Sold', value: totalSalesQty, color: '#ef4444' },
                                            { label: '= Closing Stock', value: calculatedClosing, color: '#10b981' }
                                        ].map((item, i) => (
                                            <div key={i} style={{ padding: 'var(--spacing-sm)', backgroundColor: 'var(--bg-elevated)', borderRadius: 'var(--radius-sm)' }}>
                                                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginBottom: '4px' }}>{item.label}</div>
                                                <div style={{ fontSize: 'var(--font-size-lg)', fontWeight: 700, color: item.color }}>
                                                    {item.value} <span style={{ fontSize: 'var(--font-size-xs)', fontWeight: 400 }}>{product.unit_of_measure || 'pcs'}</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Movement Table */}
                            <div style={{ backgroundColor: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', overflow: 'hidden' }}>
                                <div style={{ padding: 'var(--spacing-md)', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <h4 style={{ margin: 0, fontSize: 'var(--font-size-sm)', fontWeight: 600 }}>Movement Analysis</h4>
                                    {loadingMovement && <RefreshCcw size={14} style={{ animation: 'spin 1s linear infinite' }} />}
                                </div>

                                {!loadingMovement && movement.length > 0 ? (
                                    <div style={{ overflowX: 'auto' }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--font-size-xs)' }}>
                                            <thead style={{ backgroundColor: 'var(--bg-tertiary)' }}>
                                                <tr>
                                                    <th style={{ padding: '10px 12px', textAlign: 'left', fontWeight: 600, whiteSpace: 'nowrap' }}>Date</th>
                                                    <th style={{ padding: '10px 12px', textAlign: 'left', fontWeight: 600 }}>Voucher</th>
                                                    <th style={{ padding: '10px 12px', textAlign: 'center', fontWeight: 600 }}>Type</th>
                                                    <th style={{ padding: '10px 12px', textAlign: 'left', fontWeight: 600 }}>Party</th>
                                                    <th style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600 }}>Qty</th>
                                                    <th style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600 }}>Unit Price</th>
                                                    <th style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600 }}>Total</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {movement.map((entry, i) => {
                                                    const isSale = entry.type === 'sale';
                                                    return (
                                                        <tr key={i} style={{ borderBottom: '1px solid var(--border-primary)' }}>
                                                            <td style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>
                                                                {new Date(entry.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                                                            </td>
                                                            <td style={{ padding: '10px 12px', fontFamily: 'monospace', color: 'var(--color-primary)' }}>
                                                                {entry.voucher_number}
                                                            </td>
                                                            <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                                                                <span style={{
                                                                    padding: '2px 8px',
                                                                    borderRadius: 'var(--radius-sm)',
                                                                    fontSize: '10px',
                                                                    fontWeight: 600,
                                                                    backgroundColor: isSale ? '#10b98118' : '#6366f118',
                                                                    color: isSale ? '#10b981' : '#6366f1'
                                                                }}>
                                                                    {isSale ? 'SALE' : 'PURCHASE'}
                                                                </span>
                                                            </td>
                                                            <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>{entry.party}</td>
                                                            <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600, color: isSale ? '#ef4444' : '#10b981' }}>
                                                                {isSale ? '−' : '+'}{entry.qty} {product.unit_of_measure || 'pcs'}
                                                            </td>
                                                            <td style={{ padding: '10px 12px', textAlign: 'right' }}>{formatCurrency(entry.unit_price)}</td>
                                                            <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600 }}>{formatCurrency(entry.qty * entry.unit_price)}</td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                            {/* Summary row */}
                                            <tfoot style={{ backgroundColor: 'var(--bg-elevated)', borderTop: '2px solid var(--border-primary)' }}>
                                                <tr>
                                                    <td colSpan={4} style={{ padding: '10px 12px', fontWeight: 600 }}>Total</td>
                                                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600 }}>
                                                        <span style={{ color: '#10b981' }}>+{totalPurchaseQty}</span>
                                                        {' / '}
                                                        <span style={{ color: '#ef4444' }}>−{totalSalesQty}</span>
                                                    </td>
                                                    <td style={{ padding: '10px 12px' }} />
                                                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600 }}>
                                                        {formatCurrency(movement.reduce((sum, m) => sum + (m.qty * m.unit_price), 0))}
                                                    </td>
                                                </tr>
                                            </tfoot>
                                        </table>
                                    </div>
                                ) : !loadingMovement ? (
                                    <div style={{ padding: 'var(--spacing-xl)', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                                        <BarChart2 size={36} style={{ margin: '0 auto var(--spacing-sm)', opacity: 0.4 }} />
                                        <p style={{ fontWeight: 500 }}>No movement data yet</p>
                                        <p style={{ fontSize: 'var(--font-size-sm)' }}>Movement will appear here as this product is used in sales and purchase invoices.</p>
                                    </div>
                                ) : null}
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="modal-footer" style={{ borderTop: '2px solid var(--border-primary)', padding: 'var(--spacing-md) var(--spacing-lg)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                        <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
                            Last updated: {product.updated_at ? new Date(product.updated_at).toLocaleDateString('en-GB') : 'N/A'}
                        </div>
                        <div style={{ display: 'flex', gap: 'var(--spacing-sm)' }}>
                            <button className="btn btn-secondary" onClick={handleAttemptClose}>
                                Close
                            </button>
                            {isEditing && (
                                <button className="btn btn-primary" onClick={handleSave}>
                                    <Save size={16} />
                                    Save Changes
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Unsaved Changes Discard Confirmation Dialog */}
            {showDiscardConfirm && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(0, 0, 0, 0.8)',
                        zIndex: 1300,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 20
                    }}
                    onClick={(e) => e.stopPropagation()}
                >
                    <div style={{
                        backgroundColor: 'var(--bg-elevated)',
                        border: '1px solid var(--border-primary)',
                        borderRadius: 14,
                        padding: 24,
                        maxWidth: 440,
                        width: '100%',
                        boxShadow: '0 24px 60px rgba(0, 0, 0, 0.6)'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 16 }}>
                            <div style={{
                                width: 44,
                                height: 44,
                                borderRadius: 10,
                                backgroundColor: 'rgba(234, 179, 8, 0.15)',
                                color: '#eab308',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                            }}>
                                <AlertTriangle size={24} />
                            </div>
                            <div>
                                <h3 style={{ margin: '0 0 6px 0', fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>
                                    Discard Unsaved Edits?
                                </h3>
                                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                                    You are currently editing this {product.type || 'item'}. Any unsaved modifications will be discarded.
                                </p>
                            </div>
                        </div>

                        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
                            <button
                                type="button"
                                onClick={() => setShowDiscardConfirm(false)}
                                className="btn btn-primary"
                                style={{ padding: '8px 16px', fontWeight: 700 }}
                            >
                                Keep Editing
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowDiscardConfirm(false);
                                    setIsEditing(false);
                                    onClose();
                                }}
                                className="btn btn-secondary"
                                style={{ color: '#ef4444', borderColor: '#ef4444', padding: '8px 14px' }}
                            >
                                Discard Changes
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default ProductDetailModal;
