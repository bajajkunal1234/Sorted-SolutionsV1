'use client';

import { useState } from 'react';
import {
    Eye,
    HelpCircle,
    Plus,
    Trash2,
    ArrowUp,
    ArrowDown,
    Layout,
    Monitor,
    Smartphone
} from 'lucide-react';
import {
    DEFAULT_HOMEPAGE_FAQS,
    HOMEPAGE_FAQ_LAYOUTS
} from '@/lib/v2/homepageSectionsConfig';
import { HomepageFaqSection } from '@/components/v2/TrustedAndAreasSections';
import HomepageSectionSitelinkCard from './HomepageSectionSitelinkCard';

const FAQ_THEMES = [
    { id: 'light', label: 'Light Clean' },
    { id: 'soft_indigo', label: 'Soft Lavender' },
    { id: 'dark', label: 'Dark Contrast' }
];

export default function EcomV2HomepageFaqsTab({
    homepageFaqs = DEFAULT_HOMEPAGE_FAQS,
    onChange,
    entityLabel = 'Homepage',
    basePath = '/',
    strictOptIn = false,
    descriptionText = ''
}) {
    const [previewDevice, setPreviewDevice] = useState('mobile');
    const isEnabled = strictOptIn ? homepageFaqs.enabled === true : homepageFaqs.enabled !== false;

    const updateField = (field, value) => {
        onChange({ ...homepageFaqs, [field]: value });
    };

    const items = Array.isArray(homepageFaqs.items) ? homepageFaqs.items : [];

    const handleAddFaq = () => {
        const next = [
            ...items,
            {
                id: `faq-${Date.now().toString(36)}`,
                question: 'Do you provide genuine spare parts?',
                answer: 'Yes. We use OEM / manufacturer-grade spare parts with transparent market rates and a 30-day warranty.',
                category: 'Service',
                enabled: true
            }
        ];
        updateField('items', next);
    };

    const handleUpdateItem = (idx, patch) => {
        const next = [...items];
        next[idx] = { ...next[idx], ...patch };
        updateField('items', next);
    };

    const handleMoveItem = (from, to) => {
        if (to < 0 || to >= items.length) return;
        const next = [...items];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        updateField('items', next);
    };

    const handleRemoveItem = (idx) => {
        updateField('items', items.filter((_, i) => i !== idx));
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
                        <span>Live {entityLabel} FAQs Preview</span>
                    </strong>
                    <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                            type="button"
                            onClick={() => setPreviewDevice('mobile')}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '5px 10px',
                                borderRadius: 7,
                                border: previewDevice === 'mobile' ? '1px solid var(--exec-accent-border)' : '1px solid var(--border-primary)',
                                backgroundColor: previewDevice === 'mobile' ? 'var(--exec-accent-bg)' : 'transparent',
                                color: previewDevice === 'mobile' ? 'var(--exec-accent-text)' : 'var(--text-secondary)',
                                fontSize: 11.5,
                                fontWeight: 700,
                                cursor: 'pointer'
                            }}
                        >
                            <Smartphone size={13} /> Mobile
                        </button>
                        <button
                            type="button"
                            onClick={() => setPreviewDevice('desktop')}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '5px 10px',
                                borderRadius: 7,
                                border: previewDevice === 'desktop' ? '1px solid var(--exec-accent-border)' : '1px solid var(--border-primary)',
                                backgroundColor: previewDevice === 'desktop' ? 'var(--exec-accent-bg)' : 'transparent',
                                color: previewDevice === 'desktop' ? 'var(--exec-accent-text)' : 'var(--text-secondary)',
                                fontSize: 11.5,
                                fontWeight: 700,
                                cursor: 'pointer'
                            }}
                        >
                            <Monitor size={13} /> Desktop
                        </button>
                    </div>
                </div>

                <div style={{
                    maxWidth: previewDevice === 'mobile' ? 420 : '100%',
                    margin: '0 auto',
                    borderRadius: 14,
                    overflow: 'hidden',
                    border: '1px solid var(--border-primary)'
                }}>
                    <div className="v2-root" style={{ minHeight: 'auto' }}>
                        <HomepageFaqSection config={homepageFaqs} preview={previewDevice === 'mobile'} />
                    </div>
                </div>
            </div>

            {/* Section Header, Visibility & Google Ads Sitelink */}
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
                        <HelpCircle size={18} color="var(--exec-accent-muted)" />
                        <div>
                            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>
                                {entityLabel} FAQs Section
                            </h3>
                            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                                {descriptionText || `Displayed on the ${entityLabel.toLowerCase()} with FAQPage SEO schema.`}
                            </p>
                        </div>
                    </div>

                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', color: isEnabled ? '#10b981' : '#ef4444' }}>
                        <input
                            type="checkbox"
                            checked={isEnabled}
                            onChange={(e) => updateField('enabled', e.target.checked)}
                            style={{ accentColor: '#10b981', width: 16, height: 16 }}
                        />
                        <span>{isEnabled ? `Visible on ${entityLabel}` : 'Hidden'}</span>
                    </label>
                </div>

                {/* Sitelink & URL Slug */}
                <HomepageSectionSitelinkCard
                    slug={homepageFaqs.slug ?? 'faqs'}
                    title={homepageFaqs.title || 'Common Questions'}
                    fallbackId="faqs"
                    basePath={basePath}
                    onChangeSlug={(nextSlug) => updateField('slug', nextSlug)}
                    subtitle={`Auto-scrolls directly to ${entityLabel} FAQs section`}
                    aliasHint="Also works with ?section=faqs, ?section=faq, or ?section=common-questions."
                />

                {/* Title, Badge, Subtitle */}
                <div className="ecom-v2-form-grid-2col">
                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                            Section Title
                        </label>
                        <input
                            type="text"
                            value={homepageFaqs.title || ''}
                            onChange={(e) => updateField('title', e.target.value)}
                            placeholder="Common Questions"
                            style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13, fontWeight: 600 }}
                        />
                    </div>
                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                            Right Pill Badge (Optional)
                        </label>
                        <input
                            type="text"
                            value={homepageFaqs.badgeText || ''}
                            onChange={(e) => updateField('badgeText', e.target.value)}
                            placeholder="Help & FAQs"
                            style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13 }}
                        />
                    </div>
                </div>

                <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        Subtitle (Optional)
                    </label>
                    <input
                        type="text"
                        value={homepageFaqs.subtitle || ''}
                        onChange={(e) => updateField('subtitle', e.target.value)}
                        placeholder="Quick answers about doorstep inspection, spare parts, warranty & GST billing"
                        style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 12.5 }}
                    />
                </div>

                {/* Layout Options Picker */}
                <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
                        <Layout size={15} color="var(--exec-accent-muted)" />
                        <span>Choose FAQ Layout Style ({HOMEPAGE_FAQ_LAYOUTS.length} options)</span>
                    </label>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
                        {HOMEPAGE_FAQ_LAYOUTS.map((layout) => {
                            const selected = (homepageFaqs.layout || 'classic_accordion') === layout.id;
                            return (
                                <button
                                    key={layout.id}
                                    type="button"
                                    onClick={() => updateField('layout', layout.id)}
                                    style={{
                                        textAlign: 'left',
                                        padding: '11px 13px',
                                        borderRadius: 10,
                                        border: selected ? '1.5px solid var(--exec-accent-border)' : '1px solid var(--border-primary)',
                                        backgroundColor: selected ? 'var(--exec-accent-soft)' : 'var(--bg-primary)',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: 4
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                                        <strong style={{ fontSize: 12.5, color: selected ? 'var(--exec-accent-ink)' : 'var(--text-primary)' }}>
                                            {layout.name}
                                        </strong>
                                        <span style={{
                                            fontSize: 10,
                                            fontWeight: 700,
                                            padding: '2px 7px',
                                            borderRadius: 999,
                                            backgroundColor: selected ? 'var(--exec-accent-bg)' : 'var(--bg-elevated)',
                                            color: selected ? 'var(--exec-accent-text)' : 'var(--text-secondary)'
                                        }}>
                                            {layout.badge}
                                        </span>
                                    </div>
                                    <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                                        {layout.desc}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Theme + Behavior Options */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, paddingTop: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>Theme:</span>
                        {FAQ_THEMES.map(t => {
                            const active = (homepageFaqs.theme || 'light') === t.id;
                            return (
                                <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => updateField('theme', t.id)}
                                    style={{
                                        padding: '5px 11px',
                                        borderRadius: 999,
                                        border: active ? '1px solid var(--exec-accent-border)' : '1px solid var(--border-primary)',
                                        backgroundColor: active ? 'var(--exec-accent-bg)' : 'var(--bg-primary)',
                                        color: active ? 'var(--exec-accent-text)' : 'var(--text-secondary)',
                                        fontSize: 11.5,
                                        fontWeight: 700,
                                        cursor: 'pointer'
                                    }}
                                >
                                    {t.label}
                                </button>
                            );
                        })}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', cursor: 'pointer' }}>
                            <input
                                type="checkbox"
                                checked={homepageFaqs.expandFirst !== false}
                                onChange={(e) => updateField('expandFirst', e.target.checked)}
                                style={{ accentColor: 'var(--exec-accent-muted)', width: 15, height: 15 }}
                            />
                            <span>Expand 1st FAQ by default</span>
                        </label>

                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', cursor: 'pointer' }}>
                            <input
                                type="checkbox"
                                checked={Boolean(homepageFaqs.allowMultiple)}
                                onChange={(e) => updateField('allowMultiple', e.target.checked)}
                                style={{ accentColor: 'var(--exec-accent-muted)', width: 15, height: 15 }}
                            />
                            <span>Allow multiple open</span>
                        </label>

                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', cursor: 'pointer' }}>
                            <input
                                type="checkbox"
                                checked={homepageFaqs.enableSchema !== false}
                                onChange={(e) => updateField('enableSchema', e.target.checked)}
                                style={{ accentColor: '#10b981', width: 15, height: 15 }}
                            />
                            <span>Google FAQPage Schema</span>
                        </label>
                    </div>
                </div>
            </div>

            {/* FAQ Items Manager */}
            <div style={{
                backgroundColor: 'var(--bg-elevated)',
                borderRadius: 14,
                border: '1px solid var(--border-primary)',
                padding: 18,
                display: 'flex',
                flexDirection: 'column',
                gap: 12
            }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                        <strong style={{ fontSize: 14, color: 'var(--text-primary)' }}>
                            FAQ Questions &amp; Answers ({items.length})
                        </strong>
                        <p style={{ margin: '2px 0 0', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                            Create, edit, tag by topic, reorder, or temporarily hide individual FAQs.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleAddFaq}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '7px 14px',
                            borderRadius: 8,
                            border: '1px solid var(--exec-accent-border)',
                            backgroundColor: 'var(--exec-accent-bg)',
                            color: 'var(--exec-accent-text)',
                            fontSize: 12.5,
                            fontWeight: 700,
                            cursor: 'pointer'
                        }}
                    >
                        <Plus size={14} /> Add FAQ
                    </button>
                </div>

                {items.length === 0 ? (
                    <div style={{ padding: 20, textAlign: 'center', borderRadius: 10, border: '1px dashed var(--border-primary)', color: 'var(--text-secondary)', fontSize: 12.5 }}>
                        No FAQs added yet. Click <strong>Add FAQ</strong> above to create your first question.
                    </div>
                ) : (
                    items.map((item, idx) => (
                        <div
                            key={item.id || idx}
                            style={{
                                padding: 13,
                                borderRadius: 10,
                                border: '1px solid var(--border-primary)',
                                backgroundColor: 'var(--bg-primary)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 9,
                                opacity: item.enabled === false ? 0.6 : 1
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                                    <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--exec-accent-ink)', padding: '2px 8px', borderRadius: 999, backgroundColor: 'var(--exec-accent-soft)' }}>
                                        Q{idx + 1}
                                    </span>
                                    <input
                                        type="text"
                                        value={item.category || ''}
                                        onChange={(e) => handleUpdateItem(idx, { category: e.target.value })}
                                        placeholder="Topic (e.g. Pricing)"
                                        style={{ width: 125, padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 11.5 }}
                                    />
                                </div>

                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--text-secondary)', cursor: 'pointer', marginRight: 4 }}>
                                        <input
                                            type="checkbox"
                                            checked={item.enabled !== false}
                                            onChange={(e) => handleUpdateItem(idx, { enabled: e.target.checked })}
                                            style={{ accentColor: '#10b981' }}
                                        />
                                        <span>Show</span>
                                    </label>
                                    <button
                                        type="button"
                                        disabled={idx === 0}
                                        onClick={() => handleMoveItem(idx, idx - 1)}
                                        title="Move up"
                                        style={{ padding: 5, borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', cursor: idx === 0 ? 'not-allowed' : 'pointer', opacity: idx === 0 ? 0.4 : 1 }}
                                    >
                                        <ArrowUp size={12} />
                                    </button>
                                    <button
                                        type="button"
                                        disabled={idx === items.length - 1}
                                        onClick={() => handleMoveItem(idx, idx + 1)}
                                        title="Move down"
                                        style={{ padding: 5, borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', cursor: idx === items.length - 1 ? 'not-allowed' : 'pointer', opacity: idx === items.length - 1 ? 0.4 : 1 }}
                                    >
                                        <ArrowDown size={12} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveItem(idx)}
                                        title="Delete FAQ"
                                        style={{ padding: 5, borderRadius: 6, border: '1px solid #fecaca', backgroundColor: '#fff1f2', color: '#e11d48', cursor: 'pointer' }}
                                    >
                                        <Trash2 size={12} />
                                    </button>
                                </div>
                            </div>

                            <input
                                type="text"
                                value={item.question}
                                onChange={(e) => handleUpdateItem(idx, { question: e.target.value })}
                                placeholder="Enter FAQ question..."
                                style={{ width: '100%', padding: '7px 10px', borderRadius: 7, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12.5, fontWeight: 700 }}
                            />
                            <textarea
                                rows={2}
                                value={item.answer}
                                onChange={(e) => handleUpdateItem(idx, { answer: e.target.value })}
                                placeholder="Enter detailed answer..."
                                style={{ width: '100%', padding: '7px 10px', borderRadius: 7, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12, resize: 'vertical', lineHeight: 1.45 }}
                            />
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}
