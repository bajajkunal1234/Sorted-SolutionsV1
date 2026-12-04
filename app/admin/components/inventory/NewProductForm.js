'use client'

import { useState, useEffect, useRef, useMemo } from 'react';
import { X, Upload, Plus, Trash2, Sparkles, AlertTriangle, Save } from 'lucide-react';
import { generateProductSKU } from '@/lib/utils/inventoryHelpers';
import { inventoryCategoriesAPI, inventoryBrandsAPI } from '@/lib/adminAPI';
import { lookupHSN } from '@/lib/data/hsnData';
import SystemNumberField, { useVoucherPreview } from '@/app/admin/components/common/SystemNumberField';
import { findCategoryForDbName, V2_CATEGORIES, slugifyServiceName } from '@/lib/v2/catalogConfig';
import WebServiceDetailsEditor, { DEFAULT_WEB_DETAILS } from './WebServiceDetailsEditor';
import ServiceWebImageUploader from './ServiceWebImageUploader';
import ServiceSitelinkBox from './ServiceSitelinkBox';


async function uploadImage(file) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('bucket', 'media');
    formData.append('folder', 'inventory');
    const res = await fetch('/api/upload', { method: 'POST', body: formData });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Image upload failed');
    return data.url;
}


function NewProductForm({
    onClose,
    onSave,
    categories = [],
    brands = [],
    termsTemplates = [],
    existingProducts = [],
    onCategoryAdded,   // (categoryObj) => void  — bubbles real DB record to parent
    onBrandAdded,      // (brandObj) => void
}) {
    const [formData, setFormData] = useState({
        name: '',
        type: 'product',
        subtype: 'tech',      // 'tech' | 'web'
        subcategory: '',      // e.g. 'split-ac', 'front-load'
        jobType: '',          // 'install_uninstall' | 'service_maintenance' | 'repair'
        category: '',
        brand: '',
        description: '',
        images: [],

        // Product fields
        unitOfMeasure: 'pcs',
        openingBalance: {
            quantity: 0,
            date: new Date().toISOString().split('T')[0]
        },
        minStockLevel: '',

        // Service fields
        serviceTermsTemplate: '',

        // GST fields — always required
        gstRate: '',
        hsnCode: '',
        hsnDescription: '',

        // Pricing (4 prices)
        purchasePrice: '',
        salePrice: '',
        dealerPrice: '',
        retailPrice: '',

        // T&C Points
        termsConditions: [],

        // Website specific details (for subtype === 'web')
        webDetails: DEFAULT_WEB_DETAILS
    });

    const [imagePreview, setImagePreview] = useState([]);
    const [saving, setSaving] = useState(false);
    const [uploadingImages, setUploadingImages] = useState(false);

    // ── Unsaved Changes & Draft Protection ───────────────────────────────────
    const DRAFT_KEY = 'sorted_new_service_draft_v1';
    const [showDiscardModal, setShowDiscardModal] = useState(false);
    const [draftRestoredNotice, setDraftRestoredNotice] = useState(null);

    // Check if form has user-entered data
    const isFormDirty = () => {
        if (formData.name?.trim()) return true;
        if (formData.category) return true;
        if (formData.subcategory) return true;
        if (formData.jobType) return true;
        if (formData.description?.trim()) return true;
        if (formData.sellingPrice || formData.retailPrice || formData.purchasePrice) return true;
        if (formData.gstRate || formData.hsnCode) return true;
        if (imagePreview.length > 0 || (formData.images && formData.images.length > 0)) return true;
        if (formData.webDetails?.thumbnail_image || formData.webDetails?.hero_image) return true;
        if (formData.termsConditions && formData.termsConditions.length > 0) return true;
        if (formData.subtype === 'web' && formData.webDetails) {
            const wd = formData.webDetails;
            if (wd.feedbacks?.items && wd.feedbacks.items.length > 0) return true;
            if (wd.our_process?.steps?.some(s => s.title?.trim() || s.desc?.trim())) return true;
            if (wd.faqs?.items?.some(f => f.q?.trim() || f.a?.trim())) return true;
            if (wd.whats_included?.items?.length > 0) return true;
        }
        return false;
    };

    // Load draft on mount if exists
    useEffect(() => {
        try {
            const saved = localStorage.getItem(DRAFT_KEY);
            if (saved) {
                const parsed = JSON.parse(saved);
                if (parsed && parsed.formData && (parsed.formData.name || parsed.formData.description || parsed.formData.category)) {
                    setFormData(prev => ({ ...prev, ...parsed.formData }));
                    setDraftRestoredNotice({
                        savedAt: parsed.savedAt ? new Date(parsed.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'earlier'
                    });
                }
            }
        } catch (err) {
            console.warn('Failed to load draft:', err);
        }
    }, []);

    // Auto-save draft when form changes
    useEffect(() => {
        if (isFormDirty()) {
            try {
                localStorage.setItem(DRAFT_KEY, JSON.stringify({
                    formData,
                    savedAt: new Date().toISOString()
                }));
            } catch (e) {}
        }
    }, [formData]);

    // Warn on browser reload / tab close
    useEffect(() => {
        const handleBeforeUnload = (e) => {
            if (isFormDirty()) {
                e.preventDefault();
                e.returnValue = '';
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [formData]);

    const handleAttemptClose = () => {
        if (isFormDirty()) {
            setShowDiscardModal(true);
        } else {
            try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
            onClose();
        }
    };

    const handleDiscardConfirmed = () => {
        try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
        setShowDiscardModal(false);
        onClose();
    };

    const handleSaveDraftAndClose = () => {
        try {
            localStorage.setItem(DRAFT_KEY, JSON.stringify({
                formData,
                savedAt: new Date().toISOString()
            }));
        } catch (e) {}
        setShowDiscardModal(false);
        onClose();
    };

    // HSN auto-fill
    const [hsnAutoFilled, setHsnAutoFilled] = useState(false); // true when desc was set by lookup
    const [hsnLookupStatus, setHsnLookupStatus] = useState(null); // null | 'found' | 'partial' | 'not_found'
    const hsnDebounceRef = useRef(null);

    useEffect(() => {
        // Clear if code is wiped
        if (!formData.hsnCode) {
            setHsnLookupStatus(null);
            if (hsnAutoFilled) {
                setFormData(prev => ({ ...prev, hsnDescription: '' }));
                setHsnAutoFilled(false);
            }
            return;
        }
        // Debounce 400ms
        clearTimeout(hsnDebounceRef.current);
        hsnDebounceRef.current = setTimeout(() => {
            const result = lookupHSN(formData.hsnCode);
            if (result) {
                // Only auto-fill if user hasn't manually typed a description
                if (!formData.hsnDescription || hsnAutoFilled) {
                    setFormData(prev => ({ ...prev, hsnDescription: result.description }));
                    setHsnAutoFilled(true);
                }
                setHsnLookupStatus(result.partial ? 'partial' : 'found');
            } else {
                setHsnLookupStatus('not_found');
            }
        }, 400);
        return () => clearTimeout(hsnDebounceRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [formData.hsnCode]);

    // Auto-generate SKU from type + voucher_settings preview (fallback to local helper)
    const autoSKU = generateProductSKU(formData.type, existingProducts);
    const previewSKU = useVoucherPreview(
        formData.type === 'service' ? 'inventory_service' : 'inventory_product',
        null,
        autoSKU
    );

    const handleImageUpload = (e) => {
        const files = Array.from(e.target.files);
        const newImages = files.map(file => ({
            file,
            preview: URL.createObjectURL(file)
        }));
        setImagePreview([...imagePreview, ...newImages]);
        setFormData({ ...formData, images: [...formData.images, ...files] });
    };

    const removeImage = (index) => {
        const newPreviews = imagePreview.filter((_, i) => i !== index);
        const newImages = formData.images.filter((_, i) => i !== index);
        setImagePreview(newPreviews);
        setFormData({ ...formData, images: newImages });
    };

    // ── Inline add category / brand ──────────────────────────────────────────
    const [addingList, setAddingList] = useState(null); // 'category' | 'brand' | null
    const [newListItem, setNewListItem] = useState('');
    const [addingListError, setAddingListError] = useState('');
    const [localCategories, setLocalCategories] = useState(categories);
    const [localBrands, setLocalBrands] = useState(brands);

    // Sync whenever parent finishes background-fetching categories/brands.
    // useState only reads the initial prop value once, so without this the
    // dropdowns stay empty when the form is opened before the fetch completes.
    useEffect(() => {
        if (Array.isArray(categories)) {
            // Replace any legacy 'Washing Machine Parts' with 'Washing Machine'
            const sanitized = categories.map(c =>
                c.name === 'Washing Machine Parts' ? { ...c, name: 'Washing Machine' } : c
            );
            // Ensure HOB exists
            if (!sanitized.some(c => (c.name || '').toLowerCase() === 'hob')) {
                sanitized.push({ id: '_hob', name: 'HOB' });
            }
            setLocalCategories(sanitized);
        }
    }, [categories]);
    useEffect(() => {
        if (brands.length > 0) setLocalBrands(brands);
    }, [brands]);

    // Derived subcategories for Web subtype
    const [dynamicCategories, setDynamicCategories] = useState([]);

    // Fetch live categories with dynamic subcategories
    useEffect(() => {
        let isMounted = true;
        fetch('/api/v2/dynamic-categories')
            .then(res => res.json())
            .then(data => {
                if (isMounted && data.success && Array.isArray(data.categories)) {
                    setDynamicCategories(data.categories);
                }
            })
            .catch(err => console.error('Failed to load dynamic categories in NewProductForm:', err));
        return () => { isMounted = false; };
    }, []);

    const activeCatalog = dynamicCategories.length > 0 ? dynamicCategories : V2_CATEGORIES;
    const catNeedle = String(formData.category || '').trim().toLowerCase();
    const matchedCategory = activeCatalog.find(cat =>
        (cat.dbCategories || []).some(db => db.toLowerCase() === catNeedle) ||
        cat.name.toLowerCase() === catNeedle ||
        cat.slug === catNeedle
    ) || findCategoryForDbName(formData.category);

    const rawSubcategories = (matchedCategory?.subcategories || []).filter(s => !s.isDeleted && s.enabled !== false);
    // For HOB, strictly show only 'Built-In Hob' as the single subcategory
    const availableSubcategories = (catNeedle === 'hob' || catNeedle === 'built-in hob')
        ? rawSubcategories.filter(s => s.slug === 'built-in-hob' || s.name.toLowerCase().includes('hob'))
        : rawSubcategories;

    // Prioritize the 6 primary Website Booking categories at the top of the dropdown
    const displayCategories = useMemo(() => {
        if (formData.subtype !== 'web') return localCategories;
        const webPriorityNames = ['Air Conditioners', 'Washing Machine', 'Refrigerator', 'Oven', 'Water Purifier', 'HOB', 'Gas Stove'];
        const webPriority = [];
        const others = [];
        localCategories.forEach(cat => {
            if (webPriorityNames.some(w => w.toLowerCase() === (cat.name || '').toLowerCase())) {
                webPriority.push(cat);
            } else {
                others.push(cat);
            }
        });
        webPriority.sort((a, b) => {
            const ai = webPriorityNames.findIndex(w => w.toLowerCase() === (a.name || '').toLowerCase());
            const bi = webPriorityNames.findIndex(w => w.toLowerCase() === (b.name || '').toLowerCase());
            return ai - bi;
        });
        return [...webPriority, ...others];
    }, [localCategories, formData.subtype]);

    const handleAddListItem = async () => {
        const name = newListItem.trim();
        if (!name) return;
        try {
            if (addingList === 'category') {
                const created = await inventoryCategoriesAPI.create({ name });
                // Use the real DB record (has the real id)
                const newCat = created || { id: `_new_${name}`, name };
                setLocalCategories(prev => [...prev, newCat]);
                setFormData(prev => ({ ...prev, category: newCat.name }));
                // Bubble up to parent InventoryTab so future form opens see it
                if (onCategoryAdded) onCategoryAdded(newCat);
            } else {
                const created = await inventoryBrandsAPI.create({ name });
                const newBrand = created || { id: `_new_${name}`, name };
                setLocalBrands(prev => [...prev, newBrand]);
                setFormData(prev => ({ ...prev, brand: newBrand.name }));
                if (onBrandAdded) onBrandAdded(newBrand);
            }
            setNewListItem('');
            setAddingList(null);
            setAddingListError('');
        } catch (err) {
            setAddingListError(err?.message || 'Failed to add — it may already exist.');
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);

        try {
            const isWeb = formData.subtype === 'web';

            // 1. Upload images
            let imageUrls = [];
            if (isWeb) {
                const thumb = formData.webDetails?.thumbnail_image || null;
                const hero = formData.webDetails?.hero_image || null;
                imageUrls = [thumb, hero].filter(Boolean);
            } else if (formData.images.length > 0) {
                setUploadingImages(true);
                imageUrls = await Promise.all(formData.images.map(img => typeof img === 'string' ? img : uploadImage(img)));
                setUploadingImages(false);
            }

            // 2. Build product payload
            // Job Type is strictly required for Web items
            if (isWeb && !formData.jobType) {
                alert('Please select a Job Type (Install / Uninstall, Service / Maintenance, or Repair) for this web service.');
                setSaving(false);
                return;
            }

            const newProduct = {
                name: formData.name,
                sku: '',
                auto_number: true,
                type: formData.type,
                subtype: formData.subtype || 'tech',
                subcategory: (isWeb || formData.type === 'product') ? (formData.subcategory || null) : null,
                category: formData.category,
                brand: isWeb ? null : (formData.brand || null),
                description: formData.description?.trim() || null,
                images: imageUrls,                          // ✅ saved to DB
                unit_of_measure: formData.type === 'service' ? null : formData.unitOfMeasure,
                opening_balance_qty: formData.type === 'service' ? null : (parseFloat(formData.openingBalance.quantity) || 0),
                opening_balance_date: formData.type === 'service' ? null : formData.openingBalance.date,
                current_stock: formData.type === 'service' ? null : (parseFloat(formData.openingBalance.quantity) || 0),
                min_stock_level: formData.type === 'service' ? null : (parseFloat(formData.minStockLevel) || 0), // ✅
                purchase_price: parseFloat(formData.purchasePrice) || 0,
                sale_price: parseFloat(formData.salePrice) || 0,
                dealer_price: parseFloat(formData.dealerPrice) || 0,
                retail_price: parseFloat(formData.retailPrice) || 0,
                gst_applicable: true,                       // always mandatory
                gst_rate: parseFloat(formData.gstRate) || 0,
                hsn_code: formData.hsnCode || null,
                hsn_description: formData.hsnDescription || null,
                service_terms_template: formData.serviceTermsTemplate || null,
                job_type: formData.jobType || null,
                status: 'active',
                terms_conditions: formData.termsConditions,
                web_details: isWeb ? {
                    ...(formData.webDetails || DEFAULT_WEB_DETAILS),
                    slug: formData.webDetails?.slug ? (slugifyServiceName(formData.webDetails.slug) || null) : null,
                    description: formData.description?.trim() || null,
                    thumbnail_image: formData.webDetails?.thumbnail_image || imageUrls[0] || null,
                    hero_image: formData.webDetails?.hero_image || imageUrls[1] || null
                } : null
            };

            if (onSave) {
                const res = await onSave(newProduct);
                if (res?.skipped_duplicate) {
                    alert(`Item "${newProduct.name}" already exists (${res.sku || ''}) and was not added.`);
                    setSaving(false);
                    return;
                }
            }
            try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
            onClose();
        } catch (err) {
            console.error('Create product error:', err);
            alert('Failed to create: ' + (err.message || 'Unknown error'));
        } finally {
            setSaving(false);
            setUploadingImages(false);
        }
    };

    const showStockFields = formData.type === 'product';
    const showServiceFields = formData.type === 'service';
    const isSaving = saving || uploadingImages;
    const saveLabel = uploadingImages ? 'Uploading images...' : saving ? 'Saving...' : `Create ${formData.type === 'product' ? 'Product' : 'Service'}`;

    return (
        <div className="modal-overlay" onClick={handleAttemptClose}>
            <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '800px', maxHeight: '90vh', overflow: 'auto' }}>
                <form onSubmit={handleSubmit}>
                    <div className="modal-header">
                        <h2 className="modal-title">Create New {formData.type === 'product' ? 'Product' : 'Service'}</h2>
                        <button type="button" className="btn-icon" onClick={handleAttemptClose}>
                            <X size={20} />
                        </button>
                    </div>

                    <div className="modal-body">
                        {/* Draft Restored Banner */}
                        {draftRestoredNotice && (
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '10px 14px',
                                borderRadius: 8,
                                backgroundColor: 'rgba(99, 56, 245, 0.12)',
                                border: '1px solid #6338f5',
                                marginBottom: 'var(--spacing-md)',
                                fontSize: 12.5,
                                color: '#c4b5fd'
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span>📋</span>
                                    <span>
                                        Restored your unsaved draft (auto-saved at {draftRestoredNotice.savedAt}).
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
                                        setDraftRestoredNotice(null);
                                    }}
                                    style={{
                                        border: 'none',
                                        background: 'none',
                                        color: '#c4b5fd',
                                        fontSize: 12,
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        textDecoration: 'underline'
                                    }}
                                >
                                    Clear Draft
                                </button>
                            </div>
                        )}

                        {/* ── 1. Images (FIRST) ───────────────────────────── */}
                        <div className="card mb-md">
                            <h3 style={{ marginBottom: 'var(--spacing-md)' }}>
                                {formData.type === 'service' ? 'Service' : 'Product'} Images
                                {formData.subtype === 'web' && (
                                    <span style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--text-tertiary)', marginLeft: 8 }}>
                                        (1:1 Card Thumbnail &amp; 2:1 Modal Hero)
                                    </span>
                                )}
                            </h3>

                            {formData.subtype === 'web' ? (
                                <ServiceWebImageUploader
                                    thumbnailUrl={formData.webDetails?.thumbnail_image || ''}
                                    heroUrl={formData.webDetails?.hero_image || ''}
                                    onThumbnailChange={(url) => setFormData(prev => ({
                                        ...prev,
                                        webDetails: { ...(prev.webDetails || DEFAULT_WEB_DETAILS), thumbnail_image: url }
                                    }))}
                                    onHeroChange={(url) => setFormData(prev => ({
                                        ...prev,
                                        webDetails: { ...(prev.webDetails || DEFAULT_WEB_DETAILS), hero_image: url }
                                    }))}
                                />
                            ) : (
                                <>
                                    <div className="form-group">
                                        <label className="form-label">Upload Images</label>
                                        <label style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 'var(--spacing-sm)',
                                            padding: 'var(--spacing-md)',
                                            border: '2px dashed var(--border-primary)',
                                            borderRadius: 'var(--radius-md)',
                                            cursor: 'pointer',
                                            backgroundColor: 'var(--bg-secondary)',
                                            transition: 'border-color 0.2s'
                                        }}
                                            onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--color-primary)'}
                                            onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border-primary)'}
                                        >
                                            <Upload size={20} style={{ color: 'var(--text-tertiary)' }} />
                                            <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)' }}>
                                                Click to upload or drag &amp; drop images
                                            </span>
                                            <input
                                                type="file"
                                                accept="image/*"
                                                multiple
                                                onChange={handleImageUpload}
                                                style={{ display: 'none' }}
                                            />
                                        </label>
                                    </div>

                                    {imagePreview.length > 0 && (
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: 'var(--spacing-sm)', marginTop: 'var(--spacing-sm)' }}>
                                            {imagePreview.map((img, index) => (
                                                <div key={index} style={{ position: 'relative' }}>
                                                    <img
                                                        src={img.preview}
                                                        alt={`Preview ${index + 1}`}
                                                        style={{
                                                            width: '100%',
                                                            height: '100px',
                                                            objectFit: 'cover',
                                                            borderRadius: 'var(--radius-sm)'
                                                        }}
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => removeImage(index)}
                                                        style={{
                                                            position: 'absolute',
                                                            top: '4px',
                                                            right: '4px',
                                                            padding: '4px',
                                                            backgroundColor: 'var(--color-danger)',
                                                            color: 'white',
                                                            border: 'none',
                                                            borderRadius: 'var(--radius-sm)',
                                                            cursor: 'pointer'
                                                        }}
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        {/* ── 2. Basic Information ─────────────────────────── */}
                        <div className="card mb-md">
                            <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Basic Information</h3>

                            {/* Row 1: Item Type + Item Subtype + Job Type */}
                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                                gap: 'var(--spacing-md)',
                                marginBottom: 'var(--spacing-md)'
                            }}>
                                <div className="form-group" style={{ margin: 0 }}>
                                    <label className="form-label">Item Type *</label>
                                    <select
                                        className="form-select"
                                        value={formData.type}
                                        onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                                        required
                                    >
                                        <option value="product">Product</option>
                                        <option value="service">Service</option>
                                    </select>
                                    <div style={{ marginTop: 'var(--spacing-xs)', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
                                        Product or Service
                                    </div>
                                </div>

                                <div className="form-group" style={{ margin: 0 }}>
                                    <label className="form-label">Item Subtype *</label>
                                    <select
                                        className="form-select"
                                        value={formData.subtype}
                                        onChange={(e) => {
                                            const newSubtype = e.target.value;
                                            setFormData({
                                                ...formData,
                                                subtype: newSubtype,
                                                brand: newSubtype === 'web' ? '' : formData.brand,
                                            });
                                        }}
                                        required
                                    >
                                        <option value="tech">Tech (Field / Internal)</option>
                                        <option value="web">Web (Website Booking)</option>
                                    </select>
                                    <div style={{ marginTop: 'var(--spacing-xs)', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
                                        Bifurcates Web &amp; Tech items
                                    </div>
                                </div>

                                <div className="form-group" style={{ margin: 0 }}>
                                    <label className="form-label">
                                        Job Type {formData.subtype === 'web' ? '*' : ''}
                                    </label>
                                    <select
                                        className="form-select"
                                        value={formData.jobType}
                                        onChange={(e) => setFormData({ ...formData, jobType: e.target.value })}
                                        required={formData.subtype === 'web'}
                                    >
                                        <option value="">— Select job type —</option>
                                        <option value="install_uninstall">Install / Uninstall</option>
                                        <option value="service_maintenance">Service / Maintenance</option>
                                        <option value="repair">Repair</option>
                                    </select>
                                    <div style={{ marginTop: 'var(--spacing-xs)', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
                                        {formData.subtype === 'web' ? 'Mandatory for website services' : 'Used to categorise jobs'}
                                    </div>
                                </div>
                            </div>

                            {/* Row 2: Product/Service Name + SKU Side-by-Side (Option A) */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 160px', gap: 'var(--spacing-md)', alignItems: 'start' }}>
                                <div className="form-group" style={{ margin: 0 }}>
                                    <label className="form-label">{formData.type === 'service' ? 'Service' : 'Product'} Name *</label>
                                    <input
                                        type="text"
                                        className="form-input"
                                        value={formData.name}
                                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        required
                                        placeholder={formData.type === 'service' ? 'e.g., AC Installation Service' : 'e.g., Samsung Split AC 1.5 Ton'}
                                    />
                                </div>

                                <div className="form-group" style={{ margin: 0 }}>
                                    <SystemNumberField
                                        label="SKU"
                                        value={previewSKU}
                                        compact
                                    />
                                </div>
                            </div>

                            {/* Inline add mini-modal */}
                            {addingList && (
                                <div style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.4)' }} onClick={() => { setAddingList(null); setNewListItem(''); setAddingListError(''); }}>
                                    <div style={{ backgroundColor: 'var(--bg-primary)', borderRadius: 'var(--radius-lg)', padding: 'var(--spacing-lg)', width: '360px', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }} onClick={e => e.stopPropagation()}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-md)' }}>
                                            <h4 style={{ margin: 0, fontSize: 'var(--font-size-md)' }}>
                                                Add New {addingList === 'category' ? 'Category' : 'Brand'}
                                            </h4>
                                            <button type="button" className="btn-icon" onClick={() => { setAddingList(null); setNewListItem(''); setAddingListError(''); }}><X size={16} /></button>
                                        </div>
                                        <input
                                            type="text"
                                            className="form-input"
                                            value={newListItem}
                                            onChange={e => { setNewListItem(e.target.value); setAddingListError(''); }}
                                            placeholder={addingList === 'category' ? 'e.g., Air Conditioners' : 'e.g., Samsung'}
                                            autoFocus
                                            onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), handleAddListItem())}
                                            style={{ marginBottom: 'var(--spacing-xs)' }}
                                        />
                                        {addingListError && <div style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)', marginBottom: 'var(--spacing-xs)' }}>{addingListError}</div>}
                                        <div style={{ display: 'flex', gap: 'var(--spacing-sm)', marginTop: 'var(--spacing-sm)' }}>
                                            <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={handleAddListItem}>Add {addingList === 'category' ? 'Category' : 'Brand'}</button>
                                            <button type="button" className="btn btn-secondary" onClick={() => { setAddingList(null); setNewListItem(''); setAddingListError(''); }}>Cancel</button>
                                        </div>
                                    </div>
                                </div>
                            )}

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 'var(--spacing-md)' }}>
                                <div className="form-group">
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                        <label className="form-label" style={{ margin: 0 }}>Category *</label>
                                        <button
                                            type="button"
                                            onClick={() => { setAddingList('category'); setNewListItem(''); setAddingListError(''); }}
                                            style={{ display: 'flex', alignItems: 'center', gap: '3px', fontSize: 'var(--font-size-xs)', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px' }}
                                            title="Add new category"
                                        >
                                            <Plus size={12} /> Add new
                                        </button>
                                    </div>
                                    <select
                                        className="form-select"
                                        value={formData.category}
                                        onChange={(e) => {
                                            const newCat = e.target.value;
                                            const isHob = String(newCat || '').trim().toLowerCase() === 'hob';
                                            setFormData({
                                                ...formData,
                                                category: newCat,
                                                subcategory: isHob ? 'built-in-hob' : ''
                                            });
                                        }}
                                        required
                                    >
                                        <option value="">— Select category —</option>
                                        {displayCategories.map(cat => (
                                            <option key={cat.id} value={cat.name}>{cat.name}</option>
                                        ))}
                                    </select>
                                </div>

                                {(formData.subtype === 'web' || formData.type === 'product') && (
                                    /* ── Subcategory Field (for Web items and Tech Products) ── */
                                    <div className="form-group">
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                            <label className="form-label" style={{ margin: 0 }}>
                                                Subcategory {formData.subtype === 'web' ? '*' : ''}
                                            </label>
                                        </div>
                                        <select
                                            className="form-select"
                                            value={formData.subcategory || ''}
                                            onChange={(e) => setFormData({ ...formData, subcategory: e.target.value })}
                                            required={formData.subtype === 'web'}
                                        >
                                            <option value="">
                                                {!formData.category
                                                    ? '— Select category first —'
                                                    : availableSubcategories.length === 0
                                                    ? '— No subcategories found —'
                                                    : '— Select subcategory —'}
                                            </option>
                                            {availableSubcategories.map(sub => (
                                                <option key={sub.slug} value={sub.slug}>
                                                    {sub.name}
                                                </option>
                                            ))}
                                            {/* Fallback if category has no matched subcategories */}
                                            {availableSubcategories.length === 0 && V2_CATEGORIES.flatMap(c => c.subcategories || []).map(sub => (
                                                <option key={sub.slug} value={sub.slug}>
                                                    {sub.name}
                                                </option>
                                            ))}
                                        </select>
                                        {formData.subtype === 'web' && (
                                            <div style={{ marginTop: 'var(--spacing-xs)', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
                                                Displays under this subcategory on the storefront
                                            </div>
                                        )}
                                    </div>
                                )}

                                {formData.subtype !== 'web' && (
                                    /* ── Brand Field for Tech items (always optional) ── */
                                    <div className="form-group">
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                            <label className="form-label" style={{ margin: 0 }}>
                                                Brand
                                            </label>
                                            <button
                                                type="button"
                                                onClick={() => { setAddingList('brand'); setNewListItem(''); setAddingListError(''); }}
                                                style={{ display: 'flex', alignItems: 'center', gap: '3px', fontSize: 'var(--font-size-xs)', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px' }}
                                                title="Add new brand"
                                            >
                                                <Plus size={12} /> Add new
                                            </button>
                                        </div>
                                        <select
                                            className="form-select"
                                            value={formData.brand}
                                            onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                                        >
                                            <option value="">— Select brand —</option>
                                            {localBrands.map(b => (
                                                <option key={b.id} value={b.name}>{b.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                            </div>

                            <div className="form-group">
                                <label className="form-label">
                                    Description {formData.subtype === 'web' ? '(Visible on Storefront)' : ''}
                                </label>
                                <textarea
                                    className="form-textarea"
                                    value={formData.description}
                                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                    rows={3}
                                    placeholder={formData.type === 'service' ? 'Service description (displayed under price on storefront popup modal)...' : 'Product description...'}
                                />
                                {formData.subtype === 'web' && (
                                    <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '4px', display: 'block' }}>
                                        This description appears prominently under the price in the service details popup modal on the storefront.
                                    </span>
                                )}
                            </div>

                            {formData.subtype === 'web' && (
                                <div style={{ marginBottom: 'var(--spacing-md)' }}>
                                    <ServiceSitelinkBox
                                        service={{
                                            name: formData.name,
                                            category: formData.category,
                                            subcategory: formData.subcategory,
                                            web_details: formData.webDetails,
                                        }}
                                        isEditing={true}
                                        onChangeSlug={(slugVal) => {
                                            setFormData(prev => ({
                                                ...prev,
                                                webDetails: {
                                                    ...(prev.webDetails || DEFAULT_WEB_DETAILS),
                                                    slug: slugVal || null,
                                                },
                                            }));
                                        }}
                                    />
                                </div>
                            )}

                            {/* ── Website Service Specific Details (Subtype: Web) ── */}
                            {formData.subtype === 'web' && (
                                <WebServiceDetailsEditor
                                    value={formData.webDetails}
                                    onChange={(val) => setFormData(prev => ({ ...prev, webDetails: val }))}
                                    serviceName={formData.name}
                                    categoryName={formData.category}
                                />
                            )}
                        </div>

                        {/* ── 3. Unit & Stock — Products Only ─────────────── */}
                        {showStockFields && (
                            <div className="card mb-md">
                                <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Unit &amp; Opening Stock</h3>

                                <div className="form-group">
                                    <label className="form-label">Unit of Measure *</label>
                                    <select
                                        className="form-select"
                                        value={formData.unitOfMeasure}
                                        onChange={(e) => setFormData({ ...formData, unitOfMeasure: e.target.value })}
                                        required
                                    >
                                        <option value="pcs">Pieces (Pcs)</option>
                                        <option value="kg">Kilograms (Kg)</option>
                                        <option value="ltr">Liters (Ltr)</option>
                                        <option value="mtr">Meters (Mtr)</option>
                                        <option value="box">Box</option>
                                        <option value="set">Set</option>
                                        <option value="unit">Unit</option>
                                    </select>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 'var(--spacing-md)' }}>
                                    <div className="form-group">
                                        <label className="form-label">Opening Balance (Qty)</label>
                                        <input
                                            type="number"
                                            className="form-input"
                                            value={formData.openingBalance.quantity}
                                            onChange={(e) => setFormData({
                                                ...formData,
                                                openingBalance: { ...formData.openingBalance, quantity: e.target.value }
                                            })}
                                            min="0"
                                            placeholder="0"
                                        />
                                    </div>

                                    {/* ✅ NEW: Min Stock Level */}
                                    <div className="form-group">
                                        <label className="form-label">Min Stock Level</label>
                                        <input
                                            type="number"
                                            className="form-input"
                                            value={formData.minStockLevel}
                                            onChange={(e) => setFormData({ ...formData, minStockLevel: e.target.value })}
                                            min="0"
                                            placeholder="e.g. 5"
                                        />
                                        <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: '3px' }}>
                                            Alert threshold for low stock
                                        </div>
                                    </div>

                                    <div className="form-group">
                                        <label className="form-label">Opening Balance Date</label>
                                        <input
                                            type="date"
                                            className="form-input"
                                            value={formData.openingBalance.date}
                                            onChange={(e) => setFormData({
                                                ...formData,
                                                openingBalance: { ...formData.openingBalance, date: e.target.value }
                                            })}
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* ── 4. Service Terms — Services Only ─────────────── */}
                        {showServiceFields && (
                            <div className="card mb-md">
                                <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Service Terms &amp; Conditions</h3>

                                <div className="form-group">
                                    <label className="form-label">Terms &amp; Conditions Template</label>
                                    <select
                                        className="form-select"
                                        value={formData.serviceTermsTemplate}
                                        onChange={(e) => setFormData({ ...formData, serviceTermsTemplate: e.target.value })}
                                    >
                                        <option value="">No Template (Add custom terms)</option>
                                        <optgroup label="Invoice Templates">
                                            {termsTemplates.filter(t => t.type === 'invoice').map(template => (
                                                <option key={template.id} value={template.id}>{template.name}</option>
                                            ))}
                                        </optgroup>
                                        <optgroup label="Service Templates">
                                            {termsTemplates.filter(t => t.type === 'service').map(template => (
                                                <option key={template.id} value={template.id}>{template.name}</option>
                                            ))}
                                        </optgroup>
                                    </select>
                                    <div style={{ marginTop: 'var(--spacing-xs)', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
                                        Manage templates in Reports → Print Setup
                                    </div>
                                </div>

                                {formData.serviceTermsTemplate && (
                                    <div style={{ marginTop: 'var(--spacing-sm)', padding: 'var(--spacing-sm)', backgroundColor: 'var(--bg-secondary)', borderRadius: 'var(--radius-sm)', fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)' }}>
                                        ✓ Template assigned: <strong>{termsTemplates.find(t => t.id === formData.serviceTermsTemplate)?.name}</strong>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* ── 5. GST Information — mandatory for all ──────── */}
                        <div className="card mb-md">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: 'var(--spacing-md)' }}>
                                <h3 style={{ margin: 0 }}>GST Information</h3>
                                <span style={{ fontSize: '11px', fontWeight: 600, padding: '2px 8px', backgroundColor: 'rgba(99,102,241,0.1)', color: '#6366f1', borderRadius: '999px' }}>Required</span>
                            </div>

                            {/* Row 1: GST Rate + HSN Code */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--spacing-md)', marginBottom: 'var(--spacing-md)' }}>
                                <div className="form-group">
                                    <label className="form-label">GST Rate (%) *</label>
                                    <select
                                        className="form-select"
                                        value={formData.gstRate}
                                        onChange={(e) => setFormData({ ...formData, gstRate: e.target.value })}
                                        required
                                    >
                                        <option value="">Select Rate</option>
                                        <option value="0">0% (Exempt)</option>
                                        <option value="5">5%</option>
                                        <option value="12">12%</option>
                                        <option value="18">18%</option>
                                        <option value="28">28%</option>
                                    </select>
                                </div>

                                <div className="form-group">
                                    <label className="form-label">HSN / SAC Code *</label>
                                    <input
                                        type="text"
                                        className="form-input"
                                        value={formData.hsnCode}
                                        onChange={(e) => {
                                            setHsnAutoFilled(false);
                                            setFormData({ ...formData, hsnCode: e.target.value });
                                        }}
                                        placeholder={formData.type === 'service' ? 'e.g., 998519' : 'e.g., 8415'}
                                        required
                                        style={{
                                            borderColor: hsnLookupStatus === 'found' ? '#10b981' : undefined,
                                            transition: 'border-color 0.2s'
                                        }}
                                    />
                                    <div style={{ marginTop: '4px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        {hsnLookupStatus === 'found' && (
                                            <span style={{ color: '#10b981', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                                <Sparkles size={10} /> Match found — description auto-filled
                                            </span>
                                        )}
                                        {hsnLookupStatus === 'partial' && (
                                            <span style={{ color: '#f59e0b' }}>Partial match — try the full code</span>
                                        )}
                                        {hsnLookupStatus === 'not_found' && formData.hsnCode && (
                                            <span style={{ color: 'var(--text-tertiary)' }}>Not in lookup — enter description manually</span>
                                        )}
                                        {!hsnLookupStatus && (
                                            <span style={{ color: 'var(--text-tertiary)' }}>
                                                {formData.type === 'service' ? 'SAC code for services' : 'HSN code for goods'}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Row 2: HSN Description — full width */}
                            <div className="form-group">
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                    <label className="form-label" style={{ margin: 0 }}>HSN Description</label>
                                    {hsnAutoFilled && (
                                        <span style={{ fontSize: '10px', fontWeight: 600, color: '#10b981', display: 'flex', alignItems: 'center', gap: '3px', padding: '1px 6px', backgroundColor: 'rgba(16,185,129,0.08)', borderRadius: '999px', border: '1px solid rgba(16,185,129,0.2)' }}>
                                            <Sparkles size={9} /> Auto-filled
                                        </span>
                                    )}
                                </div>
                                <input
                                    type="text"
                                    className="form-input"
                                    value={formData.hsnDescription}
                                    onChange={(e) => {
                                        setHsnAutoFilled(false);
                                        setFormData({ ...formData, hsnDescription: e.target.value });
                                    }}
                                    placeholder="Auto-fills when HSN code is recognised, or type manually"
                                    style={hsnAutoFilled ? { borderColor: 'rgba(16,185,129,0.4)', backgroundColor: 'rgba(16,185,129,0.02)' } : {}}
                                />
                                <div style={{ marginTop: '4px', fontSize: '11px', color: 'var(--text-tertiary)' }}>
                                    Official goods/service description used in GST filings
                                </div>
                            </div>
                        </div>

                        {/* ── 6. Pricing ───────────────────────────────────── */}
                        <div className="card mb-md">
                            <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Pricing</h3>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--spacing-md)' }}>

                                <div className="form-group">
                                    <label className="form-label">Purchase Rate (₹)</label>
                                    <input
                                        type="number"
                                        className="form-input"
                                        value={formData.purchasePrice}
                                        onChange={(e) => setFormData({ ...formData, purchasePrice: e.target.value })}
                                        min="0"
                                        step="0.01"
                                        placeholder="0.00"
                                    />
                                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: '3px' }}>Your cost / purchase cost</div>
                                </div>

                                <div className="form-group">
                                    <label className="form-label">Sale Price (₹) *</label>
                                    <input
                                        type="number"
                                        className="form-input"
                                        value={formData.salePrice}
                                        onChange={(e) => setFormData({ ...formData, salePrice: e.target.value })}
                                        required
                                        min="0"
                                        step="0.01"
                                        placeholder="0.00"
                                    />
                                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: '3px' }}>Standard sale price</div>
                                </div>

                                <div className="form-group">
                                    <label className="form-label">Dealer Price (₹)</label>
                                    <input
                                        type="number"
                                        className="form-input"
                                        value={formData.dealerPrice}
                                        onChange={(e) => setFormData({ ...formData, dealerPrice: e.target.value })}
                                        min="0"
                                        step="0.01"
                                        placeholder="0.00"
                                    />
                                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: '3px' }}>Price for dealers / partners</div>
                                </div>

                                <div className="form-group">
                                    <label className="form-label">Retail Price / MRP (₹)</label>
                                    <input
                                        type="number"
                                        className="form-input"
                                        value={formData.retailPrice}
                                        onChange={(e) => setFormData({ ...formData, retailPrice: e.target.value })}
                                        min="0"
                                        step="0.01"
                                        placeholder="0.00"
                                    />
                                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: '3px' }}>Maximum Retail Price</div>
                                </div>
                            </div>

                            {/* Margin summary */}
                            {formData.purchasePrice && (
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 'var(--spacing-sm)', padding: 'var(--spacing-sm)', backgroundColor: 'var(--bg-secondary)', borderRadius: 'var(--radius-sm)', fontSize: 'var(--font-size-xs)' }}>
                                    {[
                                        { label: 'Sale Margin', price: formData.salePrice },
                                        { label: 'Dealer Margin', price: formData.dealerPrice },
                                        { label: 'Retail Margin', price: formData.retailPrice }
                                    ].map(({ label, price }) => {
                                        const cost = parseFloat(formData.purchasePrice) || 0;
                                        const p = parseFloat(price) || 0;
                                        const margin = p - cost;
                                        const pct = cost > 0 ? ((margin / cost) * 100).toFixed(1) : null;
                                        return price ? (
                                            <div key={label} style={{ textAlign: 'center' }}>
                                                <div style={{ color: 'var(--text-tertiary)' }}>{label}</div>
                                                <div style={{ fontWeight: 600, color: margin >= 0 ? 'var(--color-success)' : 'var(--color-danger)' }}>
                                                    ₹{margin.toFixed(2)} {pct ? `(${pct}%)` : ''}
                                                </div>
                                            </div>
                                        ) : null;
                                    })}
                                </div>
                            )}
                        </div>

                        {/* ── 7. Terms & Conditions ────────────────────────── */}
                        <div className="card mb-md">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-md)' }}>
                                <h3 style={{ margin: 0 }}>Item-Specific Terms & Conditions</h3>
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => setFormData({ ...formData, termsConditions: [...formData.termsConditions, ''] })}
                                    style={{ padding: '4px 10px', fontSize: 'var(--font-size-xs)', display: 'flex', alignItems: 'center', gap: '4px' }}
                                >
                                    <Plus size={14} /> Add Point
                                </button>
                            </div>
                            <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginBottom: 'var(--spacing-md)' }}>
                                Add warranty or usage terms specific to this product/service. These will automatically print on the quotation or invoice when sold.
                            </div>
                            
                            {formData.termsConditions.length === 0 ? (
                                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                                    No specific terms added.
                                </div>
                            ) : (
                                <div style={{ display: 'grid', gap: 'var(--spacing-sm)' }}>
                                    {formData.termsConditions.map((term, index) => (
                                        <div key={index} style={{ display: 'flex', gap: 'var(--spacing-xs)', alignItems: 'center' }}>
                                            <span style={{ minWidth: '20px', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', textAlign: 'right' }}>{index + 1}.</span>
                                            <input
                                                type="text"
                                                value={term}
                                                onChange={(e) => {
                                                    const newTerms = [...formData.termsConditions];
                                                    newTerms[index] = e.target.value;
                                                    setFormData({ ...formData, termsConditions: newTerms });
                                                }}
                                                className="form-input"
                                                style={{ flex: 1, fontSize: 'var(--font-size-xs)', padding: '6px 10px' }}
                                                placeholder="Enter term..."
                                            />
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const newTerms = formData.termsConditions.filter((_, i) => i !== index);
                                                    setFormData({ ...formData, termsConditions: newTerms });
                                                }}
                                                style={{ padding: '4px', border: 'none', background: 'none', color: 'var(--color-danger)', cursor: 'pointer' }}
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                    </div>

                    <div className="modal-footer">
                        <button type="button" className="btn btn-secondary" onClick={handleAttemptClose}>
                            Cancel
                        </button>
                        <button type="submit" className="btn btn-primary" disabled={isSaving}>
                            <Plus size={16} />
                            {saveLabel}
                        </button>
                    </div>
                </form>
            </div>

            {/* ── Unsaved Changes Confirmation Modal ──────────────────────── */}
            {showDiscardModal && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(0, 0, 0, 0.8)',
                        zIndex: 1200,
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
                        maxWidth: 480,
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
                                    Discard Unsaved {formData.type === 'service' ? 'Service' : 'Product'} Details?
                                </h3>
                                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                                    You have unsaved changes in this form. If you discard now, your entered information, uploaded images, and section configurations will be lost.
                                </p>
                            </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 20 }}>
                            {/* 1. Keep Editing (Default / Recommended) */}
                            <button
                                type="button"
                                onClick={() => setShowDiscardModal(false)}
                                style={{
                                    padding: '11px 16px',
                                    borderRadius: 8,
                                    border: '1px solid #6338f5',
                                    backgroundColor: '#6338f5',
                                    color: '#ffffff',
                                    fontSize: 13.5,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    textAlign: 'center'
                                }}
                            >
                                Keep Editing
                            </button>

                            {/* 2. Save as Draft & Exit */}
                            <button
                                type="button"
                                onClick={handleSaveDraftAndClose}
                                style={{
                                    padding: '10px 16px',
                                    borderRadius: 8,
                                    border: '1px solid var(--border-primary)',
                                    backgroundColor: 'var(--bg-secondary)',
                                    color: 'var(--text-primary)',
                                    fontSize: 13,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 6
                                }}
                            >
                                <Save size={15} /> Save as Draft &amp; Exit
                            </button>

                            {/* 3. Discard Changes */}
                            <button
                                type="button"
                                onClick={handleDiscardConfirmed}
                                style={{
                                    padding: '8px 16px',
                                    border: 'none',
                                    background: 'none',
                                    color: '#ef4444',
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    textAlign: 'center',
                                    marginTop: 4
                                }}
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

export default NewProductForm;
