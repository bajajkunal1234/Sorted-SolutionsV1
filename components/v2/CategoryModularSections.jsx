'use client';

import {
    ShieldCheck,
    Clock,
    Award,
    Receipt,
    Wallet,
    Wrench,
    Star,
    BadgeCheck,
    Sparkles,
    MapPin,
    CheckCircle2,
    Headphones,
    Umbrella,
    Building2,
    History,
    Package,
    Zap,
    FileText
} from 'lucide-react';
import { slugifyHomepageSection } from '@/lib/v2/homepageSectionsConfig';

const ICON_MAP = {
    ShieldCheck,
    shield: ShieldCheck,
    Clock,
    Award,
    Receipt,
    Wallet,
    Wrench,
    Star,
    BadgeCheck,
    Sparkles,
    MapPin,
    Map: MapPin,
    CheckCircle2,
    Headphones,
    headphones: Headphones,
    Umbrella,
    umbrella: Umbrella,
    Building2,
    History,
    Package,
    Zap,
    FileText,
    'file-text': FileText
};

export function renderCategorySectionIcon(iconValue, { size = 18 } = {}) {
    const raw = String(iconValue || '').trim();
    if (!raw) return <ShieldCheck size={size} />;
    const IconComp = ICON_MAP[raw];
    if (IconComp) return <IconComp size={size} />;
    // Render emoji or short symbol safely when synced from Global Why Choose Us
    return (
        <span style={{ fontSize: size, lineHeight: 1 }} aria-hidden="true">
            {raw}
        </span>
    );
}

/**
 * V2 Why Choose Us Section for Category Pages
 * Supports 'cards_grid', 'horizontal_strip', and 'compact_list' layouts
 * and 'light' | 'soft_indigo' | 'dark' storefront themes.
 */
export function V2WhyChooseUsSection({ config, preview = false }) {
    if (!config || (!preview && config.enabled !== true)) return null;

    const visibleItems = (config.items || []).filter(item => item && item.title && (preview || item.enabled !== false));
    if (visibleItems.length === 0) return null;

    const layout = config.layout || 'cards_grid';
    const theme = config.theme || 'light';
    const sectionSlug = slugifyHomepageSection(config.slug || 'why-choose-us') || 'why-choose-us';

    const themeClass =
        theme === 'dark' ? 'theme-dark'
        : theme === 'soft_indigo' ? 'theme-soft-indigo'
        : 'theme-light';

    return (
        <section
            id={preview ? undefined : sectionSlug}
            data-section-slug={sectionSlug}
            data-section-name={config.title || 'Why Choose Us'}
            className={`v2-wcu-section ${themeClass} ${preview ? 'is-preview' : ''}`}
            style={{ scrollMarginTop: 88 }}
        >
            <div className="v2-container">
                <div className="v2-wcu-head">
                    <div>
                        {config.badgeText && (
                            <span className="v2-wcu-eyebrow">
                                <Sparkles size={12} />
                                <span>{config.badgeText}</span>
                            </span>
                        )}
                        <h2>{config.title || 'Why Choose Sorted Solutions'}</h2>
                        {config.subtitle && <p className="v2-wcu-subtitle">{config.subtitle}</p>}
                    </div>
                </div>

                {layout === 'horizontal_strip' && (
                    <div className="v2-wcu-strip">
                        {visibleItems.map((item, idx) => (
                            <article key={item.id || idx} className="v2-wcu-card strip-item">
                                <div className="v2-wcu-card-top">
                                    <span className="v2-wcu-icon-box">
                                        {renderCategorySectionIcon(item.icon, { size: 18 })}
                                    </span>
                                    {item.badge && <span className="v2-wcu-card-badge">{item.badge}</span>}
                                </div>
                                <h3>{item.title}</h3>
                                {item.description && <p>{item.description}</p>}
                            </article>
                        ))}
                    </div>
                )}

                {layout === 'compact_list' && (
                    <div className={`v2-wcu-list ${preview ? 'is-preview' : ''}`}>
                        {visibleItems.map((item, idx) => (
                            <div key={item.id || idx} className="v2-wcu-row">
                                <span className="v2-wcu-icon-box compact">
                                    {renderCategorySectionIcon(item.icon, { size: 16 })}
                                </span>
                                <div className="v2-wcu-row-body">
                                    <div className="v2-wcu-row-head">
                                        <h3>{item.title}</h3>
                                        {item.badge && <span className="v2-wcu-card-badge">{item.badge}</span>}
                                    </div>
                                    {item.description && <p>{item.description}</p>}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {layout !== 'horizontal_strip' && layout !== 'compact_list' && (
                    <div className={`v2-wcu-grid ${preview ? 'is-preview' : ''}`}>
                        {visibleItems.map((item, idx) => (
                            <article key={item.id || idx} className="v2-wcu-card">
                                <div className="v2-wcu-card-top">
                                    <span className="v2-wcu-icon-box">
                                        {renderCategorySectionIcon(item.icon, { size: 18 })}
                                    </span>
                                    {item.badge && <span className="v2-wcu-card-badge">{item.badge}</span>}
                                </div>
                                <h3>{item.title}</h3>
                                {item.description && <p>{item.description}</p>}
                            </article>
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
}

/**
 * V2 Our Process (How It Works) Section for Category Pages
 */
export function V2CategoryProcessSection({ process, preview = false }) {
    if (!process || (!preview && process.showOnCategory !== true)) return null;
    const steps = Array.isArray(process.steps) ? process.steps.filter(s => s && s.title) : [];
    if (steps.length === 0) return null;

    return (
        <section
            id={preview ? undefined : 'our-process'}
            data-section-slug="our-process"
            data-section-name={process.title || 'Our process'}
            className={`v2-proc-section ${preview ? 'is-preview' : ''}`}
            style={{ scrollMarginTop: 88 }}
        >
            <div className="v2-container">
                <div className="v2-proc-head">
                    <div>
                        <span className="v2-wcu-eyebrow">
                            <CheckCircle2 size={12} />
                            <span>Step-by-Step</span>
                        </span>
                        <h2>{process.title || 'Our Process'}</h2>
                        {process.subtitle && <p className="v2-wcu-subtitle">{process.subtitle}</p>}
                    </div>
                </div>

                <div className={`v2-proc-grid ${preview ? 'is-preview' : ''}`}>
                    {steps.map((step, idx) => (
                        <article key={idx} className="v2-proc-step-card">
                            {step.imageUrl && (
                                <div className="v2-proc-media">
                                    <img src={step.imageUrl} alt={step.title} loading="lazy" />
                                </div>
                            )}
                            <div className="v2-proc-body">
                                <div className="v2-proc-num-row">
                                    <span className="v2-proc-num">{String(idx + 1).padStart(2, '0')}</span>
                                    <h3>{step.title}</h3>
                                </div>
                                {step.desc && <p>{step.desc}</p>}
                            </div>
                        </article>
                    ))}
                </div>
            </div>
        </section>
    );
}

/**
 * V2 Sorted Cover Promise Full-Width Section for Category Pages
 */
export function V2CategoryCoverPromiseSection({ coverPromise, preview = false }) {
    if (!coverPromise || (!preview && coverPromise.showOnCategory !== true)) return null;
    const points = Array.isArray(coverPromise.points) ? coverPromise.points.filter(p => p && p.text) : [];
    if (points.length === 0) return null;

    return (
        <section
            id={preview ? undefined : 'sorted-cover-promise'}
            data-section-slug="sorted-cover-promise"
            data-section-name={coverPromise.title || 'Sorted Cover Promise'}
            className={`v2-promise-section ${preview ? 'is-preview' : ''}`}
            style={{ scrollMarginTop: 88 }}
        >
            <div className="v2-container">
                <div className="v2-promise-box">
                    <div className="v2-promise-head">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span className="v2-wcu-icon-box">
                                <ShieldCheck size={18} />
                            </span>
                            <div>
                                {coverPromise.badge && (
                                    <span className="v2-promise-pill">{coverPromise.badge}</span>
                                )}
                                <h2>{coverPromise.title || 'Sorted Cover Promise'}</h2>
                            </div>
                        </div>
                    </div>

                    <div className={`v2-promise-grid ${preview ? 'is-preview' : ''}`}>
                        {points.map((pt, idx) => (
                            <div key={idx} className="v2-promise-point">
                                <span className="v2-promise-point-icon">
                                    {renderCategorySectionIcon(pt.icon || 'shield', { size: 16 })}
                                </span>
                                <span>{pt.text}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
}
