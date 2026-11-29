'use client';

import { useState } from 'react';
import {
    Eye,
    Star,
    MapPin,
    Plus,
    Trash2,
    ArrowLeft as MoveLeft,
    ArrowRight as MoveRight,
    Sparkles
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

export default function EcomV2HomepageReviewsSeoTab({
    trustedReviews = DEFAULT_TRUSTED_REVIEWS,
    onChangeTrustedReviews,
    servingAreas = DEFAULT_SERVING_AREAS,
    onChangeServingAreas
}) {
    const [newLocationInput, setNewLocationInput] = useState('');

    const updateRevField = (field, value) => {
        onChangeTrustedReviews({ ...trustedReviews, [field]: value });
    };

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
                        <Eye size={15} color="#6338f5" />
                        <span>Live Storefront Preview (Mobile Width)</span>
                    </strong>
                    <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        Serving locations are non-clickable SEO text tags
                    </span>
                </div>
                <div style={{ maxWidth: 420, margin: '0 auto', borderRadius: 14, overflow: 'hidden', border: '1px solid var(--border-primary)' }}>
                    <div className="v2-root" style={{ minHeight: 'auto' }}>
                        <TrustedInMumbaiSection config={trustedReviews} preview={true} />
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
                                Displays verified Google/customer reviews horizontally near the bottom of <code>/v2</code>.
                            </p>
                        </div>
                    </div>

                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', color: trustedReviews.enabled ? '#10b981' : '#ef4444' }}>
                        <input
                            type="checkbox"
                            checked={trustedReviews.enabled !== false}
                            onChange={(e) => updateRevField('enabled', e.target.checked)}
                            style={{ accentColor: '#10b981', width: 16, height: 16 }}
                        />
                        <span>{trustedReviews.enabled !== false ? 'Visible on /v2' : 'Hidden'}</span>
                    </label>
                </div>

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
                            value={trustedReviews.sourceMode || 'auto'}
                            onChange={(e) => updateRevField('sourceMode', e.target.value)}
                            style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 12.5 }}
                        >
                            <option value="auto">Auto-pull from Website Testimonials (Google + Manual, with fallback)</option>
                            <option value="custom">Use Custom Reviews List Below Only</option>
                        </select>
                    </div>
                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                            Max Reviews Shown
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
                                border: '1px solid rgba(99,56,245,0.4)',
                                backgroundColor: 'rgba(99,56,245,0.08)',
                                color: '#6338f5',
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
                        <MapPin size={17} color="#6338f5" />
                        <div>
                            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>
                                Serving Across Mumbai (SEO Locations)
                            </h3>
                            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                                Non-clickable service area pills displayed on <code>/v2</code> for Google local SEO.
                            </p>
                        </div>
                    </div>

                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', color: servingAreas.enabled ? '#10b981' : '#ef4444' }}>
                        <input
                            type="checkbox"
                            checked={servingAreas.enabled !== false}
                            onChange={(e) => updateAreaField('enabled', e.target.checked)}
                            style={{ accentColor: '#10b981', width: 16, height: 16 }}
                        />
                        <span>{servingAreas.enabled !== false ? 'Visible on /v2' : 'Hidden'}</span>
                    </label>
                </div>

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
                                style={{ accentColor: '#6338f5', width: 15, height: 15 }}
                            />
                            <span>Highlight first location pill in purple</span>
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
                            border: 'none',
                            backgroundColor: '#6338f5',
                            color: '#ffffff',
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
                            border: '1px solid rgba(99,56,245,0.35)',
                            backgroundColor: 'rgba(99,56,245,0.08)',
                            color: '#6338f5',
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
                                    ? '1px solid #6338f5'
                                    : '1px solid var(--border-primary)',
                                backgroundColor: servingAreas.highlightFirst && idx === 0
                                    ? 'rgba(99,56,245,0.14)'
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
