'use client';

import { useEffect, useState } from 'react';
import {
    Eye,
    ShieldCheck,
    Plus,
    Trash2,
    ArrowUp,
    ArrowDown,
    Layout,
    Monitor,
    Smartphone,
    RotateCcw
} from 'lucide-react';
import {
    DEFAULT_WHY_CHOOSE_US,
    DEFAULT_WHY_CHOOSE_US_ITEMS,
    WHY_CHOOSE_US_LAYOUTS
} from '@/lib/v2/homepageSectionsConfig';
import { V2WhyChooseUsSection, renderCategorySectionIcon } from '@/components/v2/CategoryModularSections';
import HomepageSectionSitelinkCard from './HomepageSectionSitelinkCard';

const WCU_THEMES = [
    { id: 'light', label: 'Light Clean' },
    { id: 'soft_indigo', label: 'Brand Tinted' },
    { id: 'dark', label: 'Dark Contrast' }
];

const WCU_ICON_OPTIONS = [
    { id: 'ShieldCheck', label: 'Verified Shield' },
    { id: 'Clock', label: 'Fast Clock' },
    { id: 'Award', label: 'Warranty Award' },
    { id: 'Receipt', label: 'Upfront Bill' },
    { id: 'Wrench', label: 'Genuine Spares' },
    { id: 'Star', label: 'Top Rating' },
    { id: 'BadgeCheck', label: 'Checkmark Badge' },
    { id: 'MapPin', label: 'Mumbai Local' },
    { id: 'Sparkles', label: 'Clean Service' },
    { id: 'Headphones', label: 'Support' },
    { id: 'Umbrella', label: 'Damage Cover' },
    { id: 'Zap', label: 'Rapid Fix' }
];

export default function EcomV2CategoryWhyChooseUsTab({
    whyChooseUs = DEFAULT_WHY_CHOOSE_US,
    onChange,
    categoryName = 'Category',
    basePath = '/services'
}) {
    const [previewDevice, setPreviewDevice] = useState('mobile');
    const [globalItems, setGlobalItems] = useState(null);

    const cfg = whyChooseUs && typeof whyChooseUs === 'object' ? whyChooseUs : DEFAULT_WHY_CHOOSE_US;
    const isEnabled = cfg.enabled === true;
    const sourceMode = cfg.sourceMode === 'global' ? 'global' : 'custom';
    const items = Array.isArray(cfg.items) ? cfg.items : DEFAULT_WHY_CHOOSE_US_ITEMS;

    useEffect(() => {
        let mounted = true;
        fetch('/api/settings/why-choose-us')
            .then(r => r.json())
            .then(json => {
                if (mounted && json?.success && Array.isArray(json.data) && json.data.length > 0) {
                    setGlobalItems(
                        json.data.map((row, idx) => ({
                            id: String(row.id || `global-wcu-${idx + 1}`),
                            icon: String(row.icon || 'ShieldCheck').trim() || 'ShieldCheck',
                            badge: '',
                            title: String(row.title || '').trim(),
                            description: String(row.description || '').trim(),
                            enabled: row.is_active !== false
                        }))
                    );
                }
            })
            .catch(() => {});
        return () => { mounted = false; };
    }, []);

    const updateField = (field, value) => {
        onChange({ ...cfg, [field]: value });
    };

    const handleAddCard = () => {
        const next = [
            ...items,
            {
                id: `wcu-${Date.now().toString(36)}`,
                icon: 'ShieldCheck',
                badge: 'Sorted Cover',
                title: `Dedicated ${categoryName} Specialists`,
                description: 'Background-verified technicians trained specifically on leading brands.',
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

    const handleResetDefaults = () => {
        updateField('items', DEFAULT_WHY_CHOOSE_US_ITEMS.map(it => ({ ...it })));
    };

    const previewConfig = {
        ...cfg,
        enabled: true,
        items: sourceMode === 'global'
            ? (globalItems && globalItems.length > 0 ? globalItems : DEFAULT_WHY_CHOOSE_US_ITEMS)
            : items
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
                        <span>Live {categoryName} Why Choose Us Preview</span>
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
                        <V2WhyChooseUsSection config={previewConfig} preview={previewDevice === 'mobile'} />
                    </div>
                </div>
            </div>

            {/* Settings Card */}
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
                        <ShieldCheck size={18} color="var(--exec-accent-muted)" />
                        <div>
                            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>
                                Why Choose Us Section
                            </h3>
                            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                                Highlights verified technicians, 30-day warranty, pricing transparency &amp; category trust guarantees.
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
                        <span>{isEnabled ? `Visible on ${categoryName} Page` : 'Hidden'}</span>
                    </label>
                </div>

                <HomepageSectionSitelinkCard
                    slug={cfg.slug ?? 'why-choose-us'}
                    title={cfg.title || 'Why Choose Sorted Solutions'}
                    fallbackId="why-choose-us"
                    basePath={basePath}
                    onChangeSlug={(nextSlug) => updateField('slug', nextSlug)}
                    subtitle={`Auto-scrolls directly to Why Choose Us on ${categoryName} page`}
                    aliasHint="Also works with ?section=why-choose-us."
                />

                {/* Title, Eyebrow, Subtitle */}
                <div className="ecom-v2-form-grid-2col">
                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                            Section Heading
                        </label>
                        <input
                            type="text"
                            value={cfg.title || ''}
                            onChange={(e) => updateField('title', e.target.value)}
                            placeholder="Why Choose Sorted Solutions"
                            style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13, fontWeight: 600 }}
                        />
                    </div>
                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                            Eyebrow Badge (Optional)
                        </label>
                        <input
                            type="text"
                            value={cfg.badgeText || ''}
                            onChange={(e) => updateField('badgeText', e.target.value)}
                            placeholder="The Sorted Advantage"
                            style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 13 }}
                        />
                    </div>
                </div>

                <div className="ecom-v2-form-grid-2col">
                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                            Subtitle (Optional)
                        </label>
                        <input
                            type="text"
                            value={cfg.subtitle || ''}
                            onChange={(e) => updateField('subtitle', e.target.value)}
                            placeholder="Honest diagnosis, verified doorstep technicians & 30-day warranty"
                            style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 12.5 }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                            Feature Cards Source
                        </label>
                        <select
                            value={sourceMode}
                            onChange={(e) => updateField('sourceMode', e.target.value)}
                            style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: 12.5, fontWeight: 600 }}
                        >
                            <option value="custom">Custom Cards for {categoryName} (Recommended)</option>
                            <option value="global">Sync from Global Why Choose Us Settings</option>
                        </select>
                    </div>
                </div>

                {/* Layout Style Picker */}
                <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
                        <Layout size={15} color="var(--exec-accent-muted)" />
                        <span>Choose Layout Style ({WHY_CHOOSE_US_LAYOUTS.length} options)</span>
                    </label>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
                        {WHY_CHOOSE_US_LAYOUTS.map((layout) => {
                            const selected = (cfg.layout || 'cards_grid') === layout.id;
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

                {/* Theme Picker */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', paddingTop: 4 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>Theme:</span>
                    {WCU_THEMES.map(t => {
                        const active = (cfg.theme || 'light') === t.id;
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
            </div>

            {/* Cards Manager */}
            {sourceMode === 'global' ? (
                <div style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderRadius: 14,
                    border: '1px solid var(--border-primary)',
                    padding: 18,
                    fontSize: 12.5,
                    color: 'var(--text-secondary)',
                    lineHeight: 1.55
                }}>
                    Synced with <strong>Global Why Choose Us</strong> settings ({globalItems?.length ? `${globalItems.length} active global items loaded` : 'using default trust highlights until items are added in Website Settings > Why Choose Us'}). Switch back to <strong>Custom Cards for {categoryName}</strong> above anytime to tailor highlights per appliance category.
                </div>
            ) : (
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
                                Highlight Cards ({items.length})
                            </strong>
                            <p style={{ margin: '2px 0 0', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                                Customize badges, icons, titles &amp; order for {categoryName}.
                            </p>
                        </div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <button
                                type="button"
                                onClick={handleResetDefaults}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 5,
                                    padding: '7px 12px',
                                    borderRadius: 8,
                                    border: '1px solid var(--border-primary)',
                                    backgroundColor: 'var(--bg-primary)',
                                    color: 'var(--text-secondary)',
                                    fontSize: 12,
                                    fontWeight: 600,
                                    cursor: 'pointer'
                                }}
                            >
                                <RotateCcw size={13} /> Reset Defaults
                            </button>
                            <button
                                type="button"
                                onClick={handleAddCard}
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
                                <Plus size={14} /> Add Card
                            </button>
                        </div>
                    </div>

                    {items.map((item, idx) => (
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
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                    <span style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 5,
                                        fontSize: 11.5,
                                        fontWeight: 800,
                                        color: 'var(--exec-accent-ink)',
                                        padding: '3px 8px',
                                        borderRadius: 999,
                                        backgroundColor: 'var(--exec-accent-soft)'
                                    }}>
                                        {renderCategorySectionIcon(item.icon, { size: 13 })}
                                        <span>#{idx + 1}</span>
                                    </span>

                                    <select
                                        value={item.icon || 'ShieldCheck'}
                                        onChange={(e) => handleUpdateItem(idx, { icon: e.target.value })}
                                        style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 11.5 }}
                                    >
                                        {WCU_ICON_OPTIONS.map(ic => (
                                            <option key={ic.id} value={ic.id}>{ic.label}</option>
                                        ))}
                                    </select>

                                    <input
                                        type="text"
                                        value={item.badge || ''}
                                        onChange={(e) => handleUpdateItem(idx, { badge: e.target.value })}
                                        placeholder="Badge pill (optional)"
                                        style={{ width: 150, padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 11.5 }}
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
                                        style={{ padding: 5, borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', cursor: idx === 0 ? 'not-allowed' : 'pointer', opacity: idx === 0 ? 0.4 : 1 }}
                                    >
                                        <ArrowUp size={12} />
                                    </button>
                                    <button
                                        type="button"
                                        disabled={idx === items.length - 1}
                                        onClick={() => handleMoveItem(idx, idx + 1)}
                                        style={{ padding: 5, borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', cursor: idx === items.length - 1 ? 'not-allowed' : 'pointer', opacity: idx === items.length - 1 ? 0.4 : 1 }}
                                    >
                                        <ArrowDown size={12} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveItem(idx)}
                                        style={{ padding: 5, borderRadius: 6, border: '1px solid #fecaca', backgroundColor: '#fff1f2', color: '#e11d48', cursor: 'pointer' }}
                                    >
                                        <Trash2 size={12} />
                                    </button>
                                </div>
                            </div>

                            <input
                                type="text"
                                value={item.title || ''}
                                onChange={(e) => handleUpdateItem(idx, { title: e.target.value })}
                                placeholder="Feature title..."
                                style={{ width: '100%', padding: '7px 10px', borderRadius: 7, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 13, fontWeight: 700 }}
                            />
                            <textarea
                                rows={2}
                                value={item.description || ''}
                                onChange={(e) => handleUpdateItem(idx, { description: e.target.value })}
                                placeholder="Short supporting description..."
                                style={{ width: '100%', padding: '7px 10px', borderRadius: 7, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12.5, resize: 'vertical' }}
                            />
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
