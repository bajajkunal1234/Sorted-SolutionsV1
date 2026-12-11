'use client';

import { useState, useEffect } from 'react';
import {
    Palette,
    ArrowLeft,
    Check,
    RotateCcw,
    Sparkles,
    Eye,
    RefreshCw,
    Phone,
    Plus,
    Wrench,
    MapPin,
    Mail,
    HelpCircle,
    CheckCircle2,
    AlertCircle,
    Home,
    Grid,
    ShoppingBag,
    User,
    ShieldCheck,
} from 'lucide-react';
import {
    DEFAULT_THEME_CONFIG,
    THEME_PRESETS,
    buildThemeCssVars,
    derivePaletteFromPrimary,
    sanitizeThemeConfig,
} from '@/lib/v2/themeConfig';

const TOKEN_GROUPS = [
    {
        title: 'Buttons, Links & Hover States',
        subtitle: 'Controls primary buttons, + ADD controls, links, footer icons, focus rings & active pills',
        fields: [
            { key: 'brand', label: 'Primary Accent Color', hint: 'Main buttons, active badges, icons & focus outline' },
            { key: 'brandDark', label: 'Hover / Pressed Shade', hint: 'Button hover, active borders & strong link color' },
            { key: 'brandEnd', label: 'CTA Gradient End', hint: 'Call CTA, Technician CTA & Confirm OTP button blend' },
        ],
    },
    {
        title: 'Header, Hero & Account Banner',
        subtitle: 'Controls dark top banner, sticky scrolled mobile header & Sorted Care Account header card',
        fields: [
            { key: 'heroTop', label: 'Hero Gradient Top', hint: 'Header & sticky bar dark tint' },
            { key: 'heroMid', label: 'Hero Gradient Middle', hint: 'Hero & Care Account card mid-stop' },
            { key: 'heroBottom', label: 'Hero Gradient Bottom', hint: 'Hero & Care Account card bottom blend' },
        ],
    },
    {
        title: 'Pills, Soft Highlights & Borders',
        subtitle: 'Controls Help & FAQs badge, active card backgrounds, dashed selection borders & checkboxes',
        fields: [
            { key: 'tint', label: 'Soft Pill / Badge Fill', hint: 'Subtle tinted backgrounds & badge fills' },
            { key: 'tintBorder', label: 'Tint Border & Outline', hint: 'Pill borders, dashed boxes & card rings' },
        ],
    },
    {
        title: 'Image Loading Shimmer & Surfaces',
        subtitle: 'Controls animated image skeleton while photos load, plus card canvas & text ink',
        fields: [
            { key: 'shimmerBase', label: 'Image Loader Base', hint: 'Base color while service thumbnails load' },
            { key: 'shimmerHighlight', label: 'Image Shimmer Highlight', hint: 'Animated loading sweep highlight' },
            { key: 'surface', label: 'Card Surface', hint: 'Service cards, header bar, modals & dock' },
            { key: 'softBg', label: 'Page Background Canvas', hint: 'Outer page & section subtle background' },
            { key: 'ink', label: 'Primary Heading Ink', hint: 'Main titles, prices & high-contrast labels' },
            { key: 'muted', label: 'Secondary Text Ink', hint: 'Descriptions, captions & subtle metadata' },
        ],
    },
];

export default function EcomV2ThemeSettings({ onBack }) {
    const [theme, setTheme] = useState(DEFAULT_THEME_CONFIG);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [statusMsg, setStatusMsg] = useState(null);
    const [previewTab, setPreviewTab] = useState('storefront'); // 'storefront' | 'portal' | 'states'
    const [hoverDemo, setHoverDemo] = useState(false);

    useEffect(() => {
        let cancelled = false;
        fetch('/api/v2/theme-config', { cache: 'no-store' })
            .then((res) => res.json())
            .then((json) => {
                if (!cancelled && json?.success && json?.data) {
                    setTheme(sanitizeThemeConfig(json.data));
                }
            })
            .catch(() => {})
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const handleSelectPreset = (preset) => {
        setTheme((prev) =>
            sanitizeThemeConfig({
                ...prev,
                presetId: preset.id,
                ...preset.colors,
            })
        );
        setStatusMsg({ type: 'info', text: `Applied "${preset.name}" preset — click Save Changes to publish live.` });
    };

    const handleAutoGenerateFromPrimary = () => {
        const derived = derivePaletteFromPrimary(theme.brand);
        setTheme((prev) =>
            sanitizeThemeConfig({
                ...prev,
                ...derived,
            })
        );
        setStatusMsg({ type: 'info', text: 'Auto-generated cohesive hover, tint, hero & shimmer shades from primary color.' });
    };

    const handleTokenChange = (key, value) => {
        setTheme((prev) => ({
            ...prev,
            presetId: 'custom',
            [key]: value,
        }));
    };

    const handleResetDefault = () => {
        setTheme({ ...DEFAULT_THEME_CONFIG });
        setStatusMsg({ type: 'info', text: 'Reset to default Royal Violet theme — click Save Changes to publish.' });
    };

    const handleSave = async () => {
        setSaving(true);
        setStatusMsg(null);
        try {
            const res = await fetch('/api/v2/theme-config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ theme }),
            });
            const json = await res.json();
            if (!res.ok || !json?.success) {
                throw new Error(json?.error || 'Failed to save theme settings');
            }
            const saved = sanitizeThemeConfig(json.data);
            setTheme(saved);
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('v2-theme-updated', { detail: saved }));
            }
            setStatusMsg({ type: 'success', text: 'Theme published! All website & customer portal pages now use these colors.' });
        } catch (err) {
            setStatusMsg({ type: 'error', text: err?.message || 'Error saving theme configuration' });
        } finally {
            setSaving(false);
        }
    };

    const previewVars = buildThemeCssVars(theme);

    return (
        <div style={{ paddingBottom: 'var(--spacing-2xl)' }}>
            {/* Top Toolbar */}
            <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                marginBottom: '20px',
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <button
                        type="button"
                        onClick={onBack}
                        className="btn btn-secondary"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                        <ArrowLeft size={16} /> Back
                    </button>
                    <div>
                        <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Palette size={20} style={{ color: theme.brand }} />
                            Website Theme &amp; Color Scheme
                        </h3>
                        <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                            Global theme across homepage, category/location pages, popups, image loaders &amp; logged-in customer portal
                        </p>
                    </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
                    <button
                        type="button"
                        onClick={handleResetDefault}
                        className="btn btn-secondary"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                        <RotateCcw size={15} /> Reset Default
                    </button>
                    <a
                        href="/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', textDecoration: 'none' }}
                    >
                        <Eye size={15} /> Preview Live
                    </a>
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={saving || loading}
                        className="btn btn-primary"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minWidth: '140px', justifyContent: 'center' }}
                    >
                        {saving ? <RefreshCw size={15} className="spin" /> : <Check size={15} />}
                        {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                </div>
            </div>

            {statusMsg && (
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '12px 16px',
                    borderRadius: '10px',
                    marginBottom: '18px',
                    fontSize: '0.88rem',
                    fontWeight: 500,
                    background:
                        statusMsg.type === 'success'
                            ? 'rgba(16, 185, 129, 0.14)'
                            : statusMsg.type === 'error'
                                ? 'rgba(239, 68, 68, 0.14)'
                                : 'var(--exec-accent-subtle-bg)',
                    border: `1px solid ${
                        statusMsg.type === 'success'
                            ? 'rgba(16, 185, 129, 0.4)'
                            : statusMsg.type === 'error'
                                ? 'rgba(239, 68, 68, 0.4)'
                                : 'var(--exec-accent-subtle-border)'
                    }`,
                    color: 'var(--text-primary)',
                }}>
                    {statusMsg.type === 'success' ? <CheckCircle2 size={18} style={{ color: '#10b981' }} /> : <AlertCircle size={18} style={{ color: statusMsg.type === 'error' ? '#ef4444' : 'var(--exec-accent-muted)' }} />}
                    <span>{statusMsg.text}</span>
                </div>
            )}

            {loading ? (
                <div className="card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                    Loading current website theme settings...
                </div>
            ) : (
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(320px, 1.15fr) minmax(320px, 0.85fr)',
                    gap: '20px',
                    alignItems: 'start',
                }}>
                    {/* Left Column: Presets + Color Pickers */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                        {/* Curated Presets */}
                        <div className="card" style={{ padding: '18px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', gap: '8px', flexWrap: 'wrap' }}>
                                <div>
                                    <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>Curated Brand Presets</h4>
                                    <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                        One-click harmonious palettes, or customize any token below
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleAutoGenerateFromPrimary}
                                    className="btn btn-secondary"
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', padding: '6px 11px' }}
                                >
                                    <Sparkles size={14} /> Auto-Derive from Primary
                                </button>
                            </div>

                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))',
                                gap: '10px',
                            }}>
                                {THEME_PRESETS.map((preset) => {
                                    const isActive = theme.presetId === preset.id;
                                    return (
                                        <button
                                            key={preset.id}
                                            type="button"
                                            onClick={() => handleSelectPreset(preset)}
                                            style={{
                                                textAlign: 'left',
                                                padding: '12px',
                                                borderRadius: '10px',
                                                border: isActive ? `2px solid ${preset.colors.brand}` : '1px solid var(--border-primary)',
                                                background: isActive ? 'var(--exec-accent-soft)' : 'var(--bg-secondary)',
                                                cursor: 'pointer',
                                                color: 'var(--text-primary)',
                                                transition: 'all 0.16s ease',
                                            }}
                                        >
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                                                <div style={{ display: 'flex', gap: '5px' }}>
                                                    <span style={{ width: 16, height: 16, borderRadius: '50%', background: preset.colors.brand, border: '1px solid rgba(255,255,255,0.25)' }} />
                                                    <span style={{ width: 16, height: 16, borderRadius: '50%', background: preset.colors.heroTop, border: '1px solid rgba(255,255,255,0.25)' }} />
                                                    <span style={{ width: 16, height: 16, borderRadius: '50%', background: preset.colors.tint, border: '1px solid rgba(255,255,255,0.25)' }} />
                                                </div>
                                                {isActive && <CheckCircle2 size={15} style={{ color: preset.colors.brand }} />}
                                            </div>
                                            <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>{preset.name}</div>
                                            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '2px', lineHeight: 1.35 }}>
                                                {preset.tagline}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Individual Color Token Pickers */}
                        {TOKEN_GROUPS.map((group) => (
                            <div key={group.title} className="card" style={{ padding: '18px' }}>
                                <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 700 }}>{group.title}</h4>
                                <p style={{ margin: '2px 0 14px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                    {group.subtitle}
                                </p>

                                <div style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                                    gap: '12px',
                                }}>
                                    {group.fields.map((field) => (
                                        <div
                                            key={field.key}
                                            style={{
                                                padding: '10px 12px',
                                                borderRadius: '10px',
                                                border: '1px solid var(--border-primary)',
                                                background: 'var(--bg-secondary)',
                                            }}
                                        >
                                            <div style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: '6px' }}>
                                                {field.label}
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                <input
                                                    type="color"
                                                    value={theme[field.key] || '#6338f5'}
                                                    onChange={(e) => handleTokenChange(field.key, e.target.value)}
                                                    style={{
                                                        width: '36px',
                                                        height: '32px',
                                                        border: '1px solid var(--border-primary)',
                                                        borderRadius: '6px',
                                                        padding: 0,
                                                        background: 'transparent',
                                                        cursor: 'pointer',
                                                    }}
                                                />
                                                <input
                                                    type="text"
                                                    value={theme[field.key] || ''}
                                                    onChange={(e) => handleTokenChange(field.key, e.target.value)}
                                                    maxLength={7}
                                                    style={{
                                                        flex: 1,
                                                        minWidth: 0,
                                                        padding: '6px 9px',
                                                        borderRadius: '6px',
                                                        border: '1px solid var(--border-primary)',
                                                        background: 'var(--bg-primary)',
                                                        color: 'var(--text-primary)',
                                                        fontFamily: 'monospace',
                                                        fontSize: '0.82rem',
                                                    }}
                                                />
                                            </div>
                                            <div style={{ fontSize: '0.71rem', color: 'var(--text-tertiary)', marginTop: '5px', lineHeight: 1.3 }}>
                                                {field.hint}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Right Column: Sticky Live Preview across Storefront, Customer Portal & Hover/Loader States */}
                    <div className="card" style={{ padding: '16px', position: 'sticky', top: '16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
                            <div style={{ fontSize: '0.9rem', fontWeight: 700 }}>Live Multi-Screen Preview</div>
                            <div style={{ display: 'flex', gap: '6px' }}>
                                {[
                                    { id: 'storefront', label: 'Storefront' },
                                    { id: 'portal', label: 'Customer Portal' },
                                    { id: 'states', label: 'Hover & Load' },
                                ].map((t) => (
                                    <button
                                        key={t.id}
                                        type="button"
                                        onClick={() => setPreviewTab(t.id)}
                                        style={{
                                            padding: '5px 10px',
                                            borderRadius: '8px',
                                            fontSize: '0.75rem',
                                            fontWeight: 600,
                                            border: previewTab === t.id ? `1px solid ${theme.brand}` : '1px solid var(--border-primary)',
                                            background: previewTab === t.id ? theme.brand : 'var(--bg-secondary)',
                                            color: previewTab === t.id ? '#fff' : 'var(--text-secondary)',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        {t.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Simulated Website Canvas */}
                        <div
                            style={{
                                ...previewVars,
                                background: 'var(--v2-soft)',
                                color: 'var(--v2-ink)',
                                borderRadius: '18px',
                                overflow: 'hidden',
                                border: '1px solid var(--border-primary)',
                                fontFamily: 'var(--v2-font, Outfit, sans-serif)',
                            }}
                        >
                            {/* Top Simulated Header */}
                            <div style={{
                                background: 'var(--v2-surface)',
                                padding: '10px 14px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                borderBottom: '1px solid #e6e8ef',
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span style={{ fontWeight: 800, letterSpacing: '0.06em', fontSize: '0.9rem' }}>SORTED</span>
                                    <span style={{ fontSize: '0.72rem', color: 'var(--v2-muted)' }}>Goregaon East ▾</span>
                                </div>
                                <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    padding: '6px 12px',
                                    borderRadius: '999px',
                                    background: 'linear-gradient(135deg, var(--v2-brand) 0%, var(--v2-brand-end) 100%)',
                                    color: '#fff',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                }}>
                                    <Phone size={12} /> Call
                                </span>
                            </div>

                            {previewTab === 'storefront' && (
                                <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                    {/* Hero Dark Strip */}
                                    <div style={{
                                        borderRadius: '14px',
                                        padding: '14px',
                                        background: 'linear-gradient(135deg, var(--v2-hero-top) 0%, var(--v2-hero-mid) 55%, var(--v2-hero-bottom) 100%)',
                                        color: '#fff',
                                    }}>
                                        <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.08em', opacity: 0.85, fontWeight: 700 }}>
                                            DOORSTEP APPLIANCE CARE
                                        </div>
                                        <div style={{ fontSize: '1rem', fontWeight: 800, margin: '4px 0 8px' }}>
                                            Expert Technicians in 60 Mins
                                        </div>
                                        <span style={{
                                            display: 'inline-block',
                                            padding: '5px 10px',
                                            borderRadius: '999px',
                                            background: 'var(--v2-brand)',
                                            fontSize: '0.72rem',
                                            fontWeight: 700,
                                        }}>
                                            Explore Services →
                                        </span>
                                    </div>

                                    {/* Service Card + Pill Badge */}
                                    <div style={{
                                        background: 'var(--v2-surface)',
                                        borderRadius: '12px',
                                        padding: '10px',
                                        border: '1px solid #e6e8ef',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '10px',
                                    }}>
                                        <div>
                                            <span style={{
                                                display: 'inline-block',
                                                fontSize: '0.62rem',
                                                fontWeight: 700,
                                                padding: '2px 7px',
                                                borderRadius: '6px',
                                                background: 'var(--v2-brand-tint)',
                                                color: 'var(--v2-brand)',
                                                border: '1px solid var(--v2-brand-border)',
                                                marginBottom: '4px',
                                            }}>
                                                FULL RO SERVICING
                                            </span>
                                            <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>Foam-Jet AC Service</div>
                                            <div style={{ fontSize: '0.72rem', color: 'var(--v2-muted)' }}>₹599 · 90-Day Warranty</div>
                                        </div>
                                        <button
                                            type="button"
                                            style={{
                                                padding: '6px 14px',
                                                borderRadius: '8px',
                                                border: 'none',
                                                background: 'var(--v2-brand)',
                                                color: '#fff',
                                                fontWeight: 700,
                                                fontSize: '0.76rem',
                                                cursor: 'pointer',
                                            }}
                                        >
                                            + ADD
                                        </button>
                                    </div>

                                    {/* Serving Area Pills & Help Badge */}
                                    <div style={{
                                        background: 'var(--v2-surface)',
                                        borderRadius: '12px',
                                        padding: '10px',
                                        border: '1px solid #e6e8ef',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '8px',
                                    }}>
                                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                            <span style={{
                                                padding: '4px 10px',
                                                borderRadius: '999px',
                                                background: 'var(--v2-brand)',
                                                color: '#fff',
                                                fontSize: '0.72rem',
                                                fontWeight: 700,
                                            }}>
                                                Goregaon
                                            </span>
                                            <span style={{
                                                padding: '4px 10px',
                                                borderRadius: '999px',
                                                background: '#f1f5f9',
                                                color: 'var(--v2-ink)',
                                                fontSize: '0.72rem',
                                            }}>
                                                Andheri
                                            </span>
                                        </div>
                                        <span style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            padding: '4px 9px',
                                            borderRadius: '999px',
                                            background: 'var(--v2-brand-tint)',
                                            color: 'var(--v2-brand)',
                                            border: '1px solid var(--v2-brand-border)',
                                            fontSize: '0.7rem',
                                            fontWeight: 700,
                                        }}>
                                            <HelpCircle size={11} /> Help &amp; FAQs
                                        </span>
                                    </div>

                                    {/* Footer Preview */}
                                    <div style={{
                                        background: 'var(--v2-surface)',
                                        borderRadius: '12px',
                                        padding: '12px',
                                        border: '1px solid #e6e8ef',
                                    }}>
                                        <div style={{ fontWeight: 800, fontSize: '0.88rem' }}>Sorted Solutions</div>
                                        <div style={{ color: 'var(--v2-brand)', fontSize: '0.75rem', fontWeight: 600, marginBottom: '8px' }}>
                                            A unit of Perfect Trading Company
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.72rem', color: 'var(--v2-muted)' }}>
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                                    <MapPin size={12} style={{ color: 'var(--v2-brand)' }} /> Goregaon East, Mumbai
                                                </span>
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                                    <Mail size={12} style={{ color: 'var(--v2-brand)' }} /> support@sortedsolutions.in
                                                </span>
                                            </div>
                                            <span style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '5px',
                                                padding: '7px 12px',
                                                borderRadius: '10px',
                                                background: 'linear-gradient(135deg, var(--v2-brand) 0%, var(--v2-brand-end) 100%)',
                                                color: '#fff',
                                                fontSize: '0.74rem',
                                                fontWeight: 700,
                                            }}>
                                                <Wrench size={12} /> Are You A Technician?
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {previewTab === 'portal' && (
                                <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                    {/* Logged-in Care Account Header Card */}
                                    <div style={{
                                        borderRadius: '14px',
                                        padding: '14px',
                                        background: 'linear-gradient(135deg, var(--v2-hero-top) 0%, var(--v2-hero-mid) 55%, var(--v2-brand) 100%)',
                                        color: '#fff',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '10px',
                                    }}>
                                        <div>
                                            <div style={{ fontSize: '0.68rem', color: '#fbbf24', fontWeight: 700 }}>Sorted Care Account</div>
                                            <div style={{ fontSize: '0.98rem', fontWeight: 800 }}>Hi, Rahul Sharma</div>
                                            <div style={{ fontSize: '0.72rem', opacity: 0.85 }}>+91 98200 12345</div>
                                        </div>
                                        <span style={{
                                            padding: '6px 11px',
                                            borderRadius: '9px',
                                            background: '#fff',
                                            color: '#0f172a',
                                            fontSize: '0.74rem',
                                            fontWeight: 700,
                                        }}>
                                            + Book Service
                                        </span>
                                    </div>

                                    {/* OTP Gate Card Preview */}
                                    <div style={{
                                        background: 'var(--v2-surface)',
                                        borderRadius: '12px',
                                        padding: '12px',
                                        border: '1px solid #e6e8ef',
                                    }}>
                                        <span style={{
                                            display: 'inline-block',
                                            padding: '3px 8px',
                                            borderRadius: '999px',
                                            background: 'var(--v2-brand-tint)',
                                            color: 'var(--v2-brand)',
                                            fontSize: '0.65rem',
                                            fontWeight: 800,
                                            marginBottom: '6px',
                                        }}>
                                            SORTED CUSTOMER APP
                                        </span>
                                        <div style={{ fontSize: '0.88rem', fontWeight: 800, marginBottom: '8px' }}>Sign in with Mobile OTP</div>
                                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                            <div style={{
                                                flex: 1,
                                                padding: '8px 10px',
                                                borderRadius: '8px',
                                                border: '1.5px solid var(--v2-brand)',
                                                fontSize: '0.78rem',
                                                background: 'var(--v2-brand-tint)',
                                            }}>
                                                +91 98200 12345
                                            </div>
                                            <span style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                padding: '8px 12px',
                                                borderRadius: '8px',
                                                background: 'linear-gradient(135deg, var(--v2-brand) 0%, var(--v2-brand-end) 100%)',
                                                color: '#fff',
                                                fontSize: '0.75rem',
                                                fontWeight: 700,
                                            }}>
                                                <ShieldCheck size={13} /> Confirm
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {previewTab === 'states' && (
                                <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                    {/* Interactive Hover / Click Toggle */}
                                    <div style={{
                                        background: 'var(--v2-surface)',
                                        borderRadius: '12px',
                                        padding: '12px',
                                        border: '1px solid #e6e8ef',
                                    }}>
                                        <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '8px' }}>
                                            Button Hover &amp; Focus Ring Simulation
                                        </div>
                                        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                                            <button
                                                type="button"
                                                onMouseEnter={() => setHoverDemo(true)}
                                                onMouseLeave={() => setHoverDemo(false)}
                                                onClick={() => setHoverDemo((v) => !v)}
                                                style={{
                                                    padding: '8px 16px',
                                                    borderRadius: '10px',
                                                    border: 'none',
                                                    background: hoverDemo ? 'var(--v2-brand-dark)' : 'var(--v2-brand)',
                                                    boxShadow: hoverDemo ? '0 0 0 4px rgba(var(--v2-brand-rgb), 0.24)' : 'none',
                                                    color: '#fff',
                                                    fontSize: '0.78rem',
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                    transition: 'all 0.18s ease',
                                                }}
                                            >
                                                {hoverDemo ? 'Hovered / Focused!' : 'Hover or Click Me'}
                                            </button>

                                            <div style={{
                                                padding: '7px 12px',
                                                borderRadius: '9px',
                                                border: '1.5px solid var(--v2-brand)',
                                                background: 'var(--v2-brand-tint)',
                                                color: 'var(--v2-brand-dark)',
                                                fontSize: '0.76rem',
                                                fontWeight: 700,
                                            }}>
                                                Selected Card State ✓
                                            </div>
                                        </div>
                                    </div>

                                    {/* Image Shimmer Loader + Spinner Preview */}
                                    <div style={{
                                        background: 'var(--v2-surface)',
                                        borderRadius: '12px',
                                        padding: '12px',
                                        border: '1px solid #e6e8ef',
                                    }}>
                                        <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '8px' }}>
                                            Image Loading Shimmer &amp; Spinner
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                            <div
                                                className="v2-img-shimmer"
                                                style={{
                                                    width: '72px',
                                                    height: '72px',
                                                    borderRadius: '12px',
                                                    border: '1px solid var(--v2-brand-border)',
                                                    flexShrink: 0,
                                                }}
                                            />
                                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '7px' }}>
                                                <div className="v2-img-shimmer" style={{ height: '14px', borderRadius: '6px', width: '80%' }} />
                                                <div className="v2-img-shimmer" style={{ height: '11px', borderRadius: '6px', width: '55%' }} />
                                            </div>
                                            <div style={{
                                                width: '28px',
                                                height: '28px',
                                                borderRadius: '50%',
                                                border: '3px solid var(--v2-brand-border)',
                                                borderTopColor: 'var(--v2-brand)',
                                                animation: 'spin 0.8s linear infinite',
                                            }} />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Bottom Dock Simulation */}
                            <div style={{
                                background: 'var(--v2-surface)',
                                borderTop: '1px solid #e6e8ef',
                                padding: '8px 12px',
                                display: 'grid',
                                gridTemplateColumns: 'repeat(4, 1fr)',
                                textAlign: 'center',
                                fontSize: '0.68rem',
                            }}>
                                <div style={{ color: 'var(--v2-brand)', fontWeight: 700, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                                    <Home size={14} /> Sorted
                                </div>
                                <div style={{ color: 'var(--v2-muted)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                                    <Grid size={14} /> Services
                                </div>
                                <div style={{ color: 'var(--v2-muted)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                                    <ShoppingBag size={14} /> Cart
                                </div>
                                <div style={{ color: 'var(--v2-muted)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                                    <User size={14} /> Account
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
