'use client';

import { useEffect, useMemo, useState } from 'react';
import {
    Eye,
    Star,
    MapPin,
    Plus,
    Trash2,
    ArrowLeft as MoveLeft,
    ArrowRight as MoveRight,
    ArrowUp,
    ArrowDown,
    Sparkles,
    RefreshCw,
    Search
} from 'lucide-react';
import {
    MUMBAI_SEO_PRESETS,
    DEFAULT_TRUSTED_REVIEWS,
    DEFAULT_SERVING_AREAS
} from '@/lib/v2/homepageSectionsConfig';
import {
    TrustedInMumbaiSection,
    ServingAcrossMumbaiSection
} from '@/components/v2/TrustedAndAreasSections';
import HomepageSectionSitelinkCard from './HomepageSectionSitelinkCard';

function mapTestimonialRow(r, idx = 0) {
    return {
        id: String(r.id || `db-rev-${idx}`),
        customerName: r.customer_name || 'Customer',
        location: r.location || 'Mumbai',
        dateLabel: r.date
            ? new Date(r.date).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
            : '',
        rating: Math.max(1, Math.min(5, Number(r.rating) || 5)),
        source: r.source === 'Google Reviews' ? 'Google Review' : (r.source || 'Verified Review'),
        reviewText: String(r.review_text || '').trim()
    };
}

function getSpeedLabel(speed) {
    const val = Number(speed) || 4;
    if (val <= 2) return 'Slow';
    if (val <= 5) return 'Medium';
    if (val <= 8) return 'Fast';
    return 'Very Fast';
}

export default function EcomV2HomepageReviewsSeoTab({
    trustedReviews = DEFAULT_TRUSTED_REVIEWS,
    onChangeTrustedReviews,
    servingAreas = DEFAULT_SERVING_AREAS,
    onChangeServingAreas,
    entityLabel = 'Homepage',
    basePath = '/',
    strictOptIn = false
}) {
    const revEnabled = strictOptIn ? trustedReviews.enabled === true : trustedReviews.enabled !== false;
    const areaEnabled = strictOptIn ? servingAreas.enabled === true : servingAreas.enabled !== false;
    const [newLocationInput, setNewLocationInput] = useState('');
    const [visibleTestimonials, setVisibleTestimonials] = useState([]);
    const [loadingTestimonials, setLoadingTestimonials] = useState(false);
    const [testimonialSearch, setTestimonialSearch] = useState('');

    const loadVisibleTestimonials = async () => {
        setLoadingTestimonials(true);
        try {
            const res = await fetch('/api/settings/testimonials?public=true', { cache: 'no-store' });
            const json = await res.json();
            if (json.success && Array.isArray(json.data)) {
                setVisibleTestimonials(json.data.filter(r => r && r.review_text));
            }
        } catch (err) {
            console.error('Failed to fetch visible testimonials:', err);
        } finally {
            setLoadingTestimonials(false);
        }
    };

    useEffect(() => {
        loadVisibleTestimonials();
    }, []);

    const updateRevField = (field, value) => {
        onChangeTrustedReviews({ ...trustedReviews, [field]: value });
    };

    const selectedIds = useMemo(
        () => (Array.isArray(trustedReviews.selectedTestimonialIds) ? trustedReviews.selectedTestimonialIds.map(String) : []),
        [trustedReviews.selectedTestimonialIds]
    );
    const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

    const toggleTestimonialId = (rawId) => {
        const id = String(rawId);
        if (selectedIdSet.has(id)) {
            updateRevField('selectedTestimonialIds', selectedIds.filter(x => x !== id));
        } else {
            updateRevField('selectedTestimonialIds', [...selectedIds, id]);
        }
    };

    const moveSelectedId = (from, to) => {
        if (to < 0 || to >= selectedIds.length) return;
        const next = [...selectedIds];
        const [item] = next.splice(from, 1);
        next.splice(to, 0, item);
        updateRevField('selectedTestimonialIds', next);
    };

    const selectAllVisibleTestimonials = () => {
        updateRevField('selectedTestimonialIds', visibleTestimonials.map(r => String(r.id)));
    };

    const clearSelectedTestimonials = () => {
        updateRevField('selectedTestimonialIds', []);
    };

    const filteredTestimonials = useMemo(() => {
        const q = testimonialSearch.trim().toLowerCase();
        if (!q) return visibleTestimonials;
        return visibleTestimonials.filter(r =>
            String(r.customer_name || '').toLowerCase().includes(q) ||
            String(r.location || '').toLowerCase().includes(q) ||
            String(r.review_text || '').toLowerCase().includes(q) ||
            String(r.source || '').toLowerCase().includes(q)
        );
    }, [visibleTestimonials, testimonialSearch]);

    const selectedTestimonialObjects = useMemo(() => {
        const mapById = new Map(visibleTestimonials.map(r => [String(r.id), r]));
        return selectedIds.map(id => mapById.get(id)).filter(Boolean);
    }, [visibleTestimonials, selectedIds]);

    const previewReviews = useMemo(() => {
        const mode = trustedReviews.sourceMode || 'selected';
        if (mode === 'selected') {
            if (selectedTestimonialObjects.length > 0) {
                return selectedTestimonialObjects.map(mapTestimonialRow);
            }
            if (visibleTestimonials.length > 0) {
                return visibleTestimonials.slice(0, trustedReviews.maxReviews || 8).map(mapTestimonialRow);
            }
        } else if (mode === 'auto' && visibleTestimonials.length > 0) {
            return visibleTestimonials.slice(0, trustedReviews.maxReviews || 8).map(mapTestimonialRow);
        }
        return null;
    }, [trustedReviews.sourceMode, trustedReviews.maxReviews, selectedTestimonialObjects, visibleTestimonials]);

    const handleAddReview = () => {
        const next = [
            ...(trustedReviews.reviews || []),
            {
                id: `rev-${Date.now().toString(36)}`,
                customerName: 'Rohan Sharma',
                location: 'Andheri East',
                dateLabel: 'Nov 2026',
                rating: 5,
                source: 'Google Review',
                reviewText: 'Prompt doorstep arrival and clean work with transparent billing.'
            }
        ];
        updateRevField('reviews', next);
    };

    const handleUpdateReviewItem = (idx, patch) => {
        const next = [...(trustedReviews.reviews || [])];
        next[idx] = { ...next[idx], ...patch };
        updateRevField('reviews', next);
    };

    const handleRemoveReviewItem = (idx) => {
        const next = (trustedReviews.reviews || []).filter((_, i) => i !== idx);
        updateRevField('reviews', next);
    };

    const updateAreaField = (field, value) => {
        onChangeServingAreas({ ...servingAreas, [field]: value });
    };

    const handleAddLocations = (rawText) => {
        const parts = String(rawText || '')
            .split(/[,\n]+/)
            .map(s => s.trim())
            .filter(Boolean);
        if (parts.length === 0) return;

        const existing = [...(servingAreas.locations || [])];
        const lowerSet = new Set(existing.map(l => l.toLowerCase()));
        parts.forEach(p => {
            if (!lowerSet.has(p.toLowerCase())) {
                lowerSet.add(p.toLowerCase());
                existing.push(p);
            }
        });
        updateAreaField('locations', existing);
        setNewLocationInput('');
    };

    const handleAddMumbaiPresets = () => {
        const existing = [...(servingAreas.locations || [])];
        const lowerSet = new Set(existing.map(l => l.toLowerCase()));
        MUMBAI_SEO_PRESETS.forEach(p => {
            if (!lowerSet.has(p.toLowerCase())) {
                lowerSet.add(p.toLowerCase());
                existing.push(p);
            }
        });
        updateAreaField('locations', existing);
    };

    const handleMoveLocation = (from, to) => {
        const list = [...(servingAreas.locations || [])];
        if (to < 0 || to >= list.length) return;
        const [item] = list.splice(from, 1);
        list.splice(to, 0, item);
        updateAreaField('locations', list);
    };

    const handleRemoveLocation = (idx) => {
        updateAreaField(
            'locations',
            (servingAreas.locations || []).filter((_, i) => i !== idx)
        );
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Live Preview */}
            <div style={{
                backgroundColor: 'var(--bg-elevated)',
                borderRadius: 14,
                border: '1px solid var(--border-primary)',
                padding: 16
            }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                    <strong style={{ fontSize: 13.5, color: 'var(--text-primary)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Eye size={15} color="var(--exec-accent-muted)" />
                        <span>Live Storefront Preview (Mobile Width)</span>
                    </strong>
                    <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        Serving locations are non-clickable SEO text tags
                    </span>
                </div>
                <div style={{ maxWidth: 420, margin: '0 auto', borderRadius: 14, overflow: 'hidden', border: '1px solid var(--border-primary)' }}>
                    <div className="v2-root" style={{ minHeight: 'auto' }}>
                        <TrustedInMumbaiSection config={trustedReviews} reviews={previewReviews} preview={true} />
                        <ServingAcrossMumbaiSection config={servingAreas} preview={true} />
                    </div>
                </div>
            </div>

            {/* 1. Trusted in Mumbai (Reviews Carousel) Settings */}
            <div style={{
                backgroundColor: 'var(--bg-elevated)',
                borderRadius: 14,
                border: '1px solid var(--border-primary)',
                padding: 18,
                display: 'flex',
                flexDirection: 'column',
                gap: 14
            }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, paddingBottom: 12, borderBottom: '1px solid var(--border-primary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Star size={17} color="#f59e0b" fill="#f59e0b" />
                        <div>
                            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>
                                Trusted in Mumbai (Reviews Carousel)
                            </h3>
                            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                                Displays verified Google/customer reviews horizontally on the {entityLabel.toLowerCase()}.
                            </p>
                        </div>
                    </div>

                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', color: revEnabled ? '#10b981' : '#ef4444' }}>
                        <input
                            type="checkbox"
                            checked={revEnabled}
                            onChange={(e) => updateRevField('enabled', e.target.checked)}
                            style={{ accentColor: '#10b981', width: 16, height: 16 }}
                        />
                        <span>{revEnabled ? `Visible on ${entityLabel}` : 'Hidden'}</span>
                    </label>
                </div>

                <HomepageSectionSitelinkCard
                    slug={trustedReviews.slug || ''}
                    title={trustedReviews.title || 'Trusted in Mumbai'}
                    fallbackId="reviews"
                    basePath={basePath}
                    onChangeSlug={(nextSlug) => updateRevField('slug', nextSlug)}
                    subtitle={`Auto-scrolls directly to customer reviews on ${entityLabel.toLowerCase()}`}
                    aliasHint="Also works with ?section=reviews."
                />

                <div className="ecom-v2-form-grid-2col">
                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                            Section Title
                        </label>
                        <input
                            type="text"
                            value={trustedReviews.title}
                            onChange={(e) => updateRevField('title', e.target.value)}
                            placeholder="Trusted in Mumbai"
                            style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13, fontWeight: 600 }}
                        />
                    </div>
                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                            Rating Badge Text (Optional)
                        </label>
                        <input
                            type="text"
                            value={trustedReviews.badgeText}
                            onChange={(e) => updateRevField('badgeText', e.target.value)}
                            placeholder="4.8 Google"
                            style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13 }}
                        />
                    </div>
                </div>

                <div className="ecom-v2-form-grid-2col">
                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                            Reviews Data Source
                        </label>
                        <select
                            value={trustedReviews.sourceMode || 'selected'}
                            onChange={(e) => updateRevField('sourceMode', e.target.value)}
                            style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 12.5 }}
                        >
                            <option value="selected">Pick from Visible Customer Testimonials (Ecom V2)</option>
                            <option value="auto">Auto-pull Latest Visible Testimonials (All)</option>
                            <option value="custom">Use Custom Reviews List Below Only</option>
                        </select>
                    </div>
                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                            {trustedReviews.sourceMode === 'selected' ? 'Fallback Max Reviews (if none picked)' : 'Max Reviews Shown'}
                        </label>
                        <select
                            value={trustedReviews.maxReviews || 8}
                            onChange={(e) => updateRevField('maxReviews', Number(e.target.value))}
                            style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 12.5 }}
                        >
                            {[4, 6, 8, 10, 12, 16].map(n => (
                                <option key={n} value={n}>{n} reviews</option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* Auto-Scroll & Speed Controls */}
                <div style={{
                    padding: 14,
                    borderRadius: 12,
                    border: '1px solid var(--border-primary)',
                    backgroundColor: 'var(--bg-primary)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                        <div>
                            <strong style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                                Storefront Auto-Scroll Carousel
                            </strong>
                            <p style={{ margin: '2px 0 0', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                                Smoothly glides reviews horizontally on <code>/v2</code> and pauses automatically when visitors touch or hover.
                            </p>
                        </div>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', color: trustedReviews.autoScroll !== false ? '#10b981' : 'var(--text-secondary)' }}>
                            <input
                                type="checkbox"
                                checked={trustedReviews.autoScroll !== false}
                                onChange={(e) => updateRevField('autoScroll', e.target.checked)}
                                style={{ accentColor: '#10b981', width: 16, height: 16 }}
                            />
                            <span>{trustedReviews.autoScroll !== false ? 'Auto-Scroll On' : 'Auto-Scroll Off'}</span>
                        </label>
                    </div>

                    {trustedReviews.autoScroll !== false && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 6, borderTop: '1px solid var(--border-primary)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
                                    Auto-Scroll Speed: <strong style={{ color: 'var(--exec-accent-ink)' }}>{trustedReviews.autoScrollSpeed || 4} / 10 ({getSpeedLabel(trustedReviews.autoScrollSpeed)})</strong>
                                </span>
                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                    {[
                                        { label: 'Slow', val: 2 },
                                        { label: 'Medium', val: 4 },
                                        { label: 'Fast', val: 7 },
                                        { label: 'Turbo', val: 9 }
                                    ].map(p => (
                                        <button
                                            key={p.val}
                                            type="button"
                                            onClick={() => updateRevField('autoScrollSpeed', p.val)}
                                            style={{
                                                padding: '4px 10px',
                                                borderRadius: 999,
                                                border: (trustedReviews.autoScrollSpeed || 4) === p.val
                                                    ? '1px solid var(--exec-accent-border)'
                                                    : '1px solid var(--border-primary)',
                                                backgroundColor: (trustedReviews.autoScrollSpeed || 4) === p.val
                                                    ? 'var(--exec-accent-bg)'
                                                    : 'var(--bg-elevated)',
                                                color: (trustedReviews.autoScrollSpeed || 4) === p.val
                                                    ? 'var(--exec-accent-text)'
                                                    : 'var(--text-secondary)',
                                                fontSize: 11.5,
                                                fontWeight: 700,
                                                cursor: 'pointer'
                                            }}
                                        >
                                            {p.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <input
                                type="range"
                                min={1}
                                max={10}
                                step={1}
                                value={trustedReviews.autoScrollSpeed || 4}
                                onChange={(e) => updateRevField('autoScrollSpeed', Number(e.target.value))}
                                style={{ width: '100%', accentColor: 'var(--exec-accent-muted)', cursor: 'pointer' }}
                            />
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-secondary)' }}>
                                <span>1 (Gentle Slow)</span>
                                <span>5 (Balanced)</span>
                                <span>10 (Fast)</span>
                            </div>
                        </div>
                    )}
                </div>

                {/* Quick switch banner when in Auto-pull All mode */}
                {trustedReviews.sourceMode === 'auto' && (
                    <div style={{
                        padding: '10px 14px',
                        borderRadius: 10,
                        border: '1px dashed var(--exec-accent-subtle-border)',
                        backgroundColor: 'var(--exec-accent-subtle-bg)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 8
                    }}>
                        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                            Currently auto-showing the latest visible reviews from <strong>Customer Testimonials</strong>.
                        </span>
                        <button
                            type="button"
                            onClick={() => updateRevField('sourceMode', 'selected')}
                            style={{
                                padding: '6px 12px',
                                borderRadius: 8,
                                border: '1px solid var(--exec-accent-border)',
                                backgroundColor: 'var(--exec-accent-bg)',
                                color: 'var(--exec-accent-text)',
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: 'pointer'
                            }}
                        >
                            Select Specific Reviews
                        </button>
                    </div>
                )}

                {/* Picker from Visible Customer Testimonials */}
                {trustedReviews.sourceMode === 'selected' && (
                    <div style={{
                        padding: 14,
                        borderRadius: 12,
                        border: '1px solid var(--exec-accent-subtle-border)',
                        backgroundColor: 'var(--exec-accent-subtle-bg)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 12
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                            <div>
                                <strong style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                                    Visible Customer Testimonials ({selectedIds.length} selected of {visibleTestimonials.length} visible)
                                </strong>
                                <p style={{ margin: '2px 0 0', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                                    Lists reviews toggled visible in <strong>Ecom V2 &rarr; Customer Testimonials</strong>. Checked reviews appear on the storefront in your chosen order.
                                </p>
                            </div>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                <button
                                    type="button"
                                    onClick={loadVisibleTestimonials}
                                    disabled={loadingTestimonials}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 11.5, fontWeight: 600, cursor: 'pointer' }}
                                >
                                    <RefreshCw size={12} className={loadingTestimonials ? 'spin' : ''} /> Refresh
                                </button>
                                {visibleTestimonials.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={selectAllVisibleTestimonials}
                                        style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid var(--exec-accent-subtle-border)', backgroundColor: 'var(--exec-accent-soft)', color: 'var(--exec-accent-ink)', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}
                                    >
                                        Select All
                                    </button>
                                )}
                                {selectedIds.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={clearSelectedTestimonials}
                                        style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)', fontSize: 11.5, fontWeight: 600, cursor: 'pointer' }}
                                    >
                                        Clear
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Selected display order strip */}
                        {selectedTestimonialObjects.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 10, borderRadius: 10, backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-primary)' }}>
                                <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--exec-accent-ink)' }}>
                                    {entityLabel} Display Order ({selectedTestimonialObjects.length})
                                </span>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                    {selectedTestimonialObjects.map((row, idx) => (
                                        <div key={`sel-${row.id}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '6px 10px', borderRadius: 8, backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-primary)' }}>
                                            <div style={{ minWidth: 0, flex: 1 }}>
                                                <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    #{idx + 1} • {row.customer_name} {row.location ? `(${row.location})` : ''} — {'★'.repeat(Math.max(1, Math.min(5, Number(row.rating) || 5)))}
                                                </div>
                                                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    &ldquo;{row.review_text}&rdquo;
                                                </div>
                                            </div>
                                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                                                <button
                                                    type="button"
                                                    disabled={idx === 0}
                                                    onClick={() => moveSelectedId(idx, idx - 1)}
                                                    title="Move up"
                                                    style={{ padding: 4, borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', cursor: idx === 0 ? 'not-allowed' : 'pointer', opacity: idx === 0 ? 0.4 : 1 }}
                                                >
                                                    <ArrowUp size={12} />
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={idx === selectedTestimonialObjects.length - 1}
                                                    onClick={() => moveSelectedId(idx, idx + 1)}
                                                    title="Move down"
                                                    style={{ padding: 4, borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', cursor: idx === selectedTestimonialObjects.length - 1 ? 'not-allowed' : 'pointer', opacity: idx === selectedTestimonialObjects.length - 1 ? 0.4 : 1 }}
                                                >
                                                    <ArrowDown size={12} />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {visibleTestimonials.length > 0 && (
                            <div style={{ position: 'relative' }}>
                                <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                                <input
                                    type="text"
                                    value={testimonialSearch}
                                    onChange={(e) => setTestimonialSearch(e.target.value)}
                                    placeholder="Search visible testimonials by name, locality, or quote..."
                                    style={{ width: '100%', padding: '7px 12px 7px 30px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12.5 }}
                                />
                            </div>
                        )}

                        {loadingTestimonials ? (
                            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', padding: 12, textAlign: 'center' }}>
                                Loading visible customer testimonials...
                            </div>
                        ) : visibleTestimonials.length === 0 ? (
                            <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: 12, borderRadius: 8, border: '1px dashed var(--border-primary)', textAlign: 'center' }}>
                                No testimonials are currently marked <strong>Show on Website</strong> in <strong>Customer Testimonials</strong>. Enable visibility on reviews there, then click Refresh.
                            </div>
                        ) : (
                            <div style={{ maxHeight: 280, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6, paddingRight: 4 }}>
                                {filteredTestimonials.map((row) => {
                                    const checked = selectedIdSet.has(String(row.id));
                                    return (
                                        <label
                                            key={row.id}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'flex-start',
                                                gap: 10,
                                                padding: '9px 11px',
                                                borderRadius: 9,
                                                border: checked ? '1px solid var(--exec-accent-border)' : '1px solid var(--border-primary)',
                                                backgroundColor: checked ? 'var(--exec-accent-soft)' : 'var(--bg-elevated)',
                                                cursor: 'pointer'
                                            }}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() => toggleTestimonialId(row.id)}
                                                style={{ accentColor: 'var(--exec-accent-muted)', width: 16, height: 16, marginTop: 2, flexShrink: 0 }}
                                            />
                                            <div style={{ minWidth: 0, flex: 1 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                                                    <strong style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>
                                                        {row.customer_name || 'Customer'}
                                                        {row.location ? ` • ${row.location}` : ''}
                                                    </strong>
                                                    <span style={{ fontSize: 11, fontWeight: 700, color: '#f59e0b' }}>
                                                        {'★'.repeat(Math.max(1, Math.min(5, Number(row.rating) || 5)))}
                                                        {row.source ? ` (${row.source})` : ''}
                                                    </span>
                                                </div>
                                                <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                                                    &ldquo;{row.review_text}&rdquo;
                                                </p>
                                            </div>
                                        </label>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* Custom / Fallback Reviews List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                        <strong style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                            {trustedReviews.sourceMode === 'custom'
                                ? `Custom Reviews (${(trustedReviews.reviews || []).length})`
                                : `Fallback / Featured Reviews (${(trustedReviews.reviews || []).length})`}
                        </strong>
                        <button
                            type="button"
                            onClick={handleAddReview}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '6px 12px',
                                borderRadius: 8,
                                border: '1px solid var(--exec-accent-subtle-border)',
                                backgroundColor: 'var(--exec-accent-soft)',
                                color: 'var(--exec-accent-ink)',
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: 'pointer'
                            }}
                        >
                            <Plus size={13} /> Add Review
                        </button>
                    </div>

                    {(trustedReviews.reviews || []).map((rev, idx) => (
                        <div key={rev.id || idx} style={{
                            padding: 12,
                            borderRadius: 10,
                            border: '1px solid var(--border-primary)',
                            backgroundColor: 'var(--bg-primary)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 8
                        }}>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8 }}>
                                <input
                                    type="text"
                                    value={rev.customerName}
                                    onChange={(e) => handleUpdateReviewItem(idx, { customerName: e.target.value })}
                                    placeholder="Customer Name"
                                    style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12 }}
                                />
                                <input
                                    type="text"
                                    value={rev.location}
                                    onChange={(e) => handleUpdateReviewItem(idx, { location: e.target.value })}
                                    placeholder="Locality (e.g. Andheri West)"
                                    style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12 }}
                                />
                                <input
                                    type="text"
                                    value={rev.dateLabel}
                                    onChange={(e) => handleUpdateReviewItem(idx, { dateLabel: e.target.value })}
                                    placeholder="Date (e.g. Nov 2026)"
                                    style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12 }}
                                />
                                <input
                                    type="text"
                                    value={rev.source}
                                    onChange={(e) => handleUpdateReviewItem(idx, { source: e.target.value })}
                                    placeholder="Badge (e.g. Google Review)"
                                    style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12 }}
                                />
                            </div>

                            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                                <textarea
                                    rows={2}
                                    value={rev.reviewText}
                                    onChange={(e) => handleUpdateReviewItem(idx, { reviewText: e.target.value })}
                                    placeholder="Customer review quote..."
                                    style={{ flex: 1, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12, resize: 'vertical' }}
                                />
                                <select
                                    value={rev.rating || 5}
                                    onChange={(e) => handleUpdateReviewItem(idx, { rating: Number(e.target.value) })}
                                    style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12 }}
                                >
                                    {[5, 4, 3, 2, 1].map(r => <option key={r} value={r}>{r}★</option>)}
                                </select>
                                <button
                                    type="button"
                                    onClick={() => handleRemoveReviewItem(idx)}
                                    title="Remove review"
                                    style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #fecaca', backgroundColor: '#fff1f2', color: '#e11d48', cursor: 'pointer' }}
                                >
                                    <Trash2 size={13} />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* 2. Serving Across Mumbai (SEO Locations) Settings */}
            <div style={{
                backgroundColor: 'var(--bg-elevated)',
                borderRadius: 14,
                border: '1px solid var(--border-primary)',
                padding: 18,
                display: 'flex',
                flexDirection: 'column',
                gap: 14
            }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, paddingBottom: 12, borderBottom: '1px solid var(--border-primary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <MapPin size={17} color="var(--exec-accent-muted)" />
                        <div>
                            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>
                                Serving Across Mumbai (SEO Locations)
                            </h3>
                            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                                Non-clickable service area pills displayed on the {entityLabel.toLowerCase()} for Google local SEO.
                            </p>
                        </div>
                    </div>

                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', color: areaEnabled ? '#10b981' : '#ef4444' }}>
                        <input
                            type="checkbox"
                            checked={areaEnabled}
                            onChange={(e) => updateAreaField('enabled', e.target.checked)}
                            style={{ accentColor: '#10b981', width: 16, height: 16 }}
                        />
                        <span>{areaEnabled ? `Visible on ${entityLabel}` : 'Hidden'}</span>
                    </label>
                </div>

                <HomepageSectionSitelinkCard
                    slug={servingAreas.slug || ''}
                    title={servingAreas.title || 'Serving Across Mumbai'}
                    fallbackId="locations"
                    basePath={basePath}
                    onChangeSlug={(nextSlug) => updateAreaField('slug', nextSlug)}
                    subtitle={`Auto-scrolls directly to SEO serving locations on ${entityLabel.toLowerCase()}`}
                    aliasHint="Also works with ?section=locations or ?section=seo-locations."
                />

                <div className="ecom-v2-form-grid-2col">
                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                            Section Title
                        </label>
                        <input
                            type="text"
                            value={servingAreas.title}
                            onChange={(e) => updateAreaField('title', e.target.value)}
                            placeholder="Serving Across Mumbai"
                            style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13, fontWeight: 600 }}
                        />
                    </div>
                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                            Right Green Pill Badge (Optional)
                        </label>
                        <input
                            type="text"
                            value={servingAreas.badgeText}
                            onChange={(e) => updateAreaField('badgeText', e.target.value)}
                            placeholder="Same-Day Slots"
                            style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13 }}
                        />
                    </div>
                </div>

                <div className="ecom-v2-form-grid-2col">
                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                            Optional SEO Subtitle
                        </label>
                        <input
                            type="text"
                            value={servingAreas.seoSubtext || ''}
                            onChange={(e) => updateAreaField('seoSubtext', e.target.value)}
                            placeholder="Optional short SEO line (leave empty for clean card)"
                            style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 12.5 }}
                        />
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', paddingTop: 18 }}>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', color: 'var(--text-primary)' }}>
                            <input
                                type="checkbox"
                                checked={servingAreas.highlightFirst !== false}
                                onChange={(e) => updateAreaField('highlightFirst', e.target.checked)}
                                style={{ accentColor: 'var(--exec-accent-muted)', width: 15, height: 15 }}
                            />
                            <span>Highlight first location pill in brand accent</span>
                        </label>
                    </div>
                </div>

                {/* Add Locations Bar */}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input
                        type="text"
                        value={newLocationInput}
                        onChange={(e) => setNewLocationInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddLocations(newLocationInput);
                            }
                        }}
                        placeholder="Add area or paste comma-separated list (e.g. Khar, Dadar, Chembur)"
                        style={{
                            flex: 1,
                            minWidth: 200,
                            padding: '8px 12px',
                            borderRadius: 8,
                            border: '1px solid var(--border-primary)',
                            backgroundColor: 'var(--bg-primary)',
                            color: 'var(--text-primary)',
                            fontSize: 12.5
                        }}
                    />
                    <button
                        type="button"
                        onClick={() => handleAddLocations(newLocationInput)}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '8px 14px',
                            borderRadius: 8,
                            border: '1px solid var(--exec-accent-border)',
                            backgroundColor: 'var(--exec-accent-bg)',
                            color: 'var(--exec-accent-text)',
                            fontSize: 12.5,
                            fontWeight: 700,
                            cursor: 'pointer'
                        }}
                    >
                        <Plus size={14} /> Add Area
                    </button>
                    <button
                        type="button"
                        onClick={handleAddMumbaiPresets}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '8px 12px',
                            borderRadius: 8,
                            border: '1px solid var(--exec-accent-subtle-border)',
                            backgroundColor: 'var(--exec-accent-soft)',
                            color: 'var(--exec-accent-ink)',
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer'
                        }}
                    >
                        <Sparkles size={13} /> + Add Mumbai Presets
                    </button>
                </div>

                {/* Location Pills Chips Editor */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {(servingAreas.locations || []).map((loc, idx) => (
                        <div
                            key={`${loc}-${idx}`}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '5px 8px 5px 12px',
                                borderRadius: 999,
                                border: servingAreas.highlightFirst && idx === 0
                                    ? '1px solid var(--exec-accent-border)'
                                    : '1px solid var(--border-primary)',
                                backgroundColor: servingAreas.highlightFirst && idx === 0
                                    ? 'var(--exec-accent-soft-strong)'
                                    : 'var(--bg-primary)',
                                color: 'var(--text-primary)',
                                fontSize: 12.5,
                                fontWeight: 600
                            }}
                        >
                            <span>{loc}</span>
                            {idx > 0 && (
                                <button
                                    type="button"
                                    title="Move left"
                                    onClick={() => handleMoveLocation(idx, idx - 1)}
                                    style={{ border: 'none', background: 'transparent', color: 'var(--text-secondary)', cursor: 'pointer', padding: 2, display: 'inline-flex' }}
                                >
                                    <MoveLeft size={11} />
                                </button>
                            )}
                            {idx < (servingAreas.locations || []).length - 1 && (
                                <button
                                    type="button"
                                    title="Move right"
                                    onClick={() => handleMoveLocation(idx, idx + 1)}
                                    style={{ border: 'none', background: 'transparent', color: 'var(--text-secondary)', cursor: 'pointer', padding: 2, display: 'inline-flex' }}
                                >
                                    <MoveRight size={11} />
                                </button>
                            )}
                            <button
                                type="button"
                                title="Remove area"
                                onClick={() => handleRemoveLocation(idx)}
                                style={{ border: 'none', background: 'transparent', color: '#ef4444', cursor: 'pointer', padding: 2, display: 'inline-flex' }}
                            >
                                <Trash2 size={11} />
                            </button>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
