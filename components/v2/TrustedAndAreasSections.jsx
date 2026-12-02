'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronDown, HelpCircle, Star } from 'lucide-react';
import {
    DEFAULT_TRUSTED_REVIEWS,
    DEFAULT_SERVING_AREAS,
    DEFAULT_HOMEPAGE_FAQS,
    sanitizeTrustedReviews,
    sanitizeServingAreas,
    sanitizeHomepageFaqs,
    resolveSectionSlug
} from '@/lib/v2/homepageSectionsConfig';

export function TrustedInMumbaiSection({ config = null, reviews = null, preview = false }) {
    const trackRef = useRef(null);
    const pauseUntilRef = useRef(0);
    const isHoveringRef = useRef(false);
    const isTouchingRef = useRef(false);
    const cfg = sanitizeTrustedReviews(config || DEFAULT_TRUSTED_REVIEWS);
    const sectionSlug = resolveSectionSlug({ id: 'reviews', slug: cfg.slug, title: cfg.title }, 0);

    const list = Array.isArray(reviews) && reviews.length > 0
        ? reviews
        : cfg.reviews;

    const shouldAutoScroll = Boolean(cfg.autoScroll !== false && list && list.length > 1);
    const renderedList = shouldAutoScroll ? [...list, ...list] : (list || []);

    useEffect(() => {
        if (!shouldAutoScroll) return;
        const el = trackRef.current;
        if (!el) return;

        let rafId = 0;
        let lastTime = performance.now();
        let floatPos = el.scrollLeft;
        const speedLevel = Math.max(1, Math.min(10, Number(cfg.autoScrollSpeed) || 4));
        const pxPerSec = 10 + (speedLevel * 9); // 19 px/s (slowest) to 100 px/s (fastest)

        const tick = (now) => {
            const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
            lastTime = now;

            const isPaused = isHoveringRef.current || isTouchingRef.current || now < pauseUntilRef.current;
            if (!isPaused && el.scrollWidth > el.clientWidth + 4) {
                // Sync floatPos if user manually scrolled since last frame
                if (Math.abs(el.scrollLeft - floatPos) > 3) {
                    floatPos = el.scrollLeft;
                }
                floatPos += pxPerSec * dt;
                const halfWidth = el.scrollWidth / 2;
                if (halfWidth > 0 && floatPos >= halfWidth) {
                    floatPos -= halfWidth;
                }
                el.scrollLeft = floatPos;
            } else {
                floatPos = el.scrollLeft;
            }

            rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(rafId);
    }, [shouldAutoScroll, cfg.autoScrollSpeed, list?.length]);

    if (!preview && cfg.enabled === false) return null;
    if (!list || list.length === 0) return null;

    const scrollByCard = (dir) => {
        if (!trackRef.current) return;
        pauseUntilRef.current = performance.now() + 3500;
        trackRef.current.scrollBy({ left: dir * 300, behavior: 'smooth' });
    };

    return (
        <section
            id={preview ? undefined : sectionSlug}
            data-section-slug={sectionSlug}
            className="v2-trusted-section"
            style={{ scrollMarginTop: 88 }}
        >
            <div className="v2-container">
                <div className="v2-trusted-head">
                    <h2>{cfg.title}</h2>
                    {cfg.badgeText && (
                        <span className="v2-trusted-rating-pill">
                            <Star size={13} fill="#f59e0b" color="#f59e0b" />
                            <span>{cfg.badgeText}</span>
                        </span>
                    )}
                </div>

                <div
                    style={{ position: 'relative' }}
                    onMouseEnter={() => { isHoveringRef.current = true; }}
                    onMouseLeave={() => { isHoveringRef.current = false; }}
                >
                    <div
                        ref={trackRef}
                        className={`v2-reviews-track ${shouldAutoScroll ? 'is-auto-scrolling' : ''}`}
                        onTouchStart={() => { isTouchingRef.current = true; }}
                        onTouchEnd={() => {
                            isTouchingRef.current = false;
                            pauseUntilRef.current = performance.now() + 3000;
                        }}
                        onPointerDown={() => {
                            pauseUntilRef.current = performance.now() + 3000;
                        }}
                    >
                        {renderedList.map((rev, idx) => {
                            const metaLine = [rev.location, rev.dateLabel].filter(Boolean).join(' • ');
                            const isGoogle = /google/i.test(rev.source || 'Google Review');
                            const isDuplicate = shouldAutoScroll && idx >= list.length;
                            return (
                                <article
                                    key={`${rev.id || idx}-${idx}`}
                                    className="v2-review-card"
                                    aria-hidden={isDuplicate ? 'true' : undefined}
                                >
                                    <div className="v2-review-top">
                                        <div style={{ minWidth: 0 }}>
                                            <strong className="v2-review-name">{rev.customerName}</strong>
                                            {metaLine && (
                                                <span className="v2-review-meta">{metaLine}</span>
                                            )}
                                        </div>
                                        {rev.source && (
                                            <span className="v2-review-source-pill">
                                                {isGoogle ? <strong>G</strong> : null}
                                                <span>{rev.source}</span>
                                            </span>
                                        )}
                                    </div>

                                    <div className="v2-review-stars" aria-label={`${rev.rating} out of 5 stars`}>
                                        {Array.from({ length: 5 }).map((_, sIdx) => (
                                            <Star
                                                key={sIdx}
                                                size={13}
                                                fill={sIdx < (rev.rating || 5) ? '#f59e0b' : 'none'}
                                                color={sIdx < (rev.rating || 5) ? '#f59e0b' : '#cbd5e1'}
                                            />
                                        ))}
                                    </div>

                                    <p className="v2-review-quote">
                                        &ldquo;{rev.reviewText}&rdquo;
                                    </p>
                                </article>
                            );
                        })}
                    </div>

                    {list.length > 2 && (
                        <>
                            <button
                                type="button"
                                onClick={() => scrollByCard(-1)}
                                aria-label="Scroll reviews left"
                                className="v2-hs-nav-arrow left"
                            >
                                <ChevronLeft size={16} />
                            </button>
                            <button
                                type="button"
                                onClick={() => scrollByCard(1)}
                                aria-label="Scroll reviews right"
                                className="v2-hs-nav-arrow right"
                            >
                                <ChevronRight size={16} />
                            </button>
                        </>
                    )}
                </div>
            </div>
        </section>
    );
}

export function ServingAcrossMumbaiSection({ config = null, preview = false }) {
    const cfg = sanitizeServingAreas(config || DEFAULT_SERVING_AREAS);
    const sectionSlug = resolveSectionSlug({ id: 'locations', slug: cfg.slug, title: cfg.title }, 0);

    if (!preview && cfg.enabled === false) return null;
    if (!cfg.locations || cfg.locations.length === 0) return null;

    return (
        <section
            id={preview ? undefined : sectionSlug}
            data-section-slug={sectionSlug}
            className="v2-serving-section"
            aria-label={cfg.title}
            style={{ scrollMarginTop: 88 }}
        >
            <div className="v2-container">
                <div className="v2-serving-card">
                    <div className="v2-serving-head">
                        <h2>{cfg.title}</h2>
                        {cfg.badgeText && (
                            <span className="v2-serving-badge">{cfg.badgeText}</span>
                        )}
                    </div>

                    {cfg.seoSubtext && (
                        <p className="v2-serving-subtext">{cfg.seoSubtext}</p>
                    )}

                    <div className="v2-serving-pills">
                        {cfg.locations.map((loc, idx) => (
                            <span
                                key={`${loc}-${idx}`}
                                className={`v2-serving-pill ${cfg.highlightFirst && idx === 0 ? 'featured' : ''}`}
                            >
                                {loc}
                            </span>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
}

export function HomepageFaqSection({ config = null, preview = false }) {
    const cfg = sanitizeHomepageFaqs(config || DEFAULT_HOMEPAGE_FAQS);
    const sectionSlug = resolveSectionSlug({ id: 'faqs', slug: cfg.slug, title: cfg.title }, 0);

    const visibleItems = useMemo(
        () => (cfg.items || []).filter(item => item && (preview || item.enabled !== false)),
        [cfg.items, preview]
    );

    const categories = useMemo(() => {
        const seen = new Set();
        const cats = [];
        visibleItems.forEach(item => {
            const c = String(item.category || 'General').trim() || 'General';
            if (!seen.has(c.toLowerCase())) {
                seen.add(c.toLowerCase());
                cats.push(c);
            }
        });
        return cats;
    }, [visibleItems]);

    const [activeCategory, setActiveCategory] = useState('all');
    const [openIds, setOpenIds] = useState(() => {
        if (cfg.expandFirst && visibleItems[0]?.id) {
            return [visibleItems[0].id];
        }
        return [];
    });

    // Keep first item open cleanly if expandFirst toggles on
    useEffect(() => {
        if (cfg.expandFirst && visibleItems[0]?.id) {
            setOpenIds(prev => (prev.length === 0 ? [visibleItems[0].id] : prev));
        } else if (!cfg.expandFirst) {
            setOpenIds([]);
        }
    }, [cfg.expandFirst, visibleItems[0]?.id]);

    const filteredItems = useMemo(() => {
        if (cfg.layout !== 'category_tabs' || activeCategory === 'all') {
            return visibleItems;
        }
        return visibleItems.filter(
            item => (item.category || 'General').toLowerCase() === activeCategory.toLowerCase()
        );
    }, [cfg.layout, activeCategory, visibleItems]);

    if (!preview && cfg.enabled === false) return null;
    if (visibleItems.length === 0) return null;

    const toggleItem = (id) => {
        setOpenIds(prev => {
            const isOpen = prev.includes(id);
            if (isOpen) return prev.filter(x => x !== id);
            return cfg.allowMultiple ? [...prev, id] : [id];
        });
    };

    const isDark = cfg.theme === 'dark';
    const isSoftIndigo = cfg.theme === 'soft_indigo';

    const faqSchema = !preview && cfg.enableSchema !== false ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: visibleItems.map(item => ({
            '@type': 'Question',
            name: item.question,
            acceptedAnswer: {
                '@type': 'Answer',
                text: item.answer
            }
        }))
    } : null;

    const renderFaqItem = (item, idx, variantClass) => {
        const isOpen = openIds.includes(item.id);
        return (
            <div
                key={item.id || idx}
                className={`v2-faq-item ${variantClass} ${isOpen ? 'is-open' : ''} ${isDark ? 'is-dark' : ''}`}
            >
                <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleItem(item.id)}
                    className="v2-faq-q-btn"
                >
                    <span className="v2-faq-q-left">
                        {cfg.layout === 'compact_cards' && (
                            <span className="v2-faq-q-num">Q{idx + 1}</span>
                        )}
                        <span className="v2-faq-q-text">{item.question}</span>
                    </span>
                    <ChevronDown
                        size={17}
                        className={`v2-faq-chevron ${isOpen ? 'rotated' : ''}`}
                    />
                </button>
                {isOpen && (
                    <div className="v2-faq-a-body">
                        <p>{item.answer}</p>
                    </div>
                )}
            </div>
        );
    };

    return (
        <section
            id={preview ? undefined : sectionSlug}
            data-section-slug={sectionSlug}
            className={`v2-faq-section ${isDark ? 'theme-dark' : isSoftIndigo ? 'theme-soft-indigo' : 'theme-light'}`}
            aria-label={cfg.title}
            style={{ scrollMarginTop: 88 }}
        >
            {faqSchema && (
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
                />
            )}

            <div className="v2-container">
                <div className={`v2-faq-shell ${cfg.layout === 'classic_accordion' || cfg.layout === 'category_tabs' ? 'is-boxed' : 'is-grid-wrap'}`}>
                    <div className="v2-faq-head">
                        <div>
                            <h2>{cfg.title}</h2>
                            {cfg.subtitle && (
                                <p className="v2-faq-subtitle">{cfg.subtitle}</p>
                            )}
                        </div>
                        {cfg.badgeText && (
                            <span className="v2-faq-badge">
                                <HelpCircle size={13} />
                                <span>{cfg.badgeText}</span>
                            </span>
                        )}
                    </div>

                    {cfg.layout === 'category_tabs' && categories.length > 1 && (
                        <div className="v2-faq-tabs" role="tablist" aria-label="FAQ Topics">
                            <button
                                type="button"
                                role="tab"
                                aria-selected={activeCategory === 'all'}
                                onClick={() => setActiveCategory('all')}
                                className={`v2-faq-tab-pill ${activeCategory === 'all' ? 'active' : ''}`}
                            >
                                All ({visibleItems.length})
                            </button>
                            {categories.map(cat => (
                                <button
                                    key={cat}
                                    type="button"
                                    role="tab"
                                    aria-selected={activeCategory.toLowerCase() === cat.toLowerCase()}
                                    onClick={() => setActiveCategory(cat)}
                                    className={`v2-faq-tab-pill ${activeCategory.toLowerCase() === cat.toLowerCase() ? 'active' : ''}`}
                                >
                                    {cat}
                                </button>
                            ))}
                        </div>
                    )}

                    {cfg.layout === 'two_column_grid' && (
                        <div className={`v2-faq-grid-2col ${preview ? 'is-preview' : ''}`}>
                            {visibleItems.map((item, idx) => renderFaqItem(item, idx, 'variant-card'))}
                        </div>
                    )}

                    {cfg.layout === 'compact_cards' && (
                        <div className="v2-faq-stack">
                            {visibleItems.map((item, idx) => renderFaqItem(item, idx, 'variant-compact'))}
                        </div>
                    )}

                    {(cfg.layout === 'classic_accordion' || cfg.layout === 'category_tabs') && (
                        <div className="v2-faq-list">
                            {filteredItems.map((item, idx) => renderFaqItem(item, idx, 'variant-classic'))}
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}
