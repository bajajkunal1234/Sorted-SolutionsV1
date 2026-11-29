'use client';

import { useRef } from 'react';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import {
    DEFAULT_TRUSTED_REVIEWS,
    DEFAULT_SERVING_AREAS,
    sanitizeTrustedReviews,
    sanitizeServingAreas
} from '@/lib/v2/homepageSectionsConfig';

export function TrustedInMumbaiSection({ config = null, reviews = null, preview = false }) {
    const trackRef = useRef(null);
    const cfg = sanitizeTrustedReviews(config || DEFAULT_TRUSTED_REVIEWS);

    if (!preview && cfg.enabled === false) return null;

    const list = Array.isArray(reviews) && reviews.length > 0
        ? reviews
        : cfg.reviews;

    if (!list || list.length === 0) return null;

    const scrollByCard = (dir) => {
        if (!trackRef.current) return;
        trackRef.current.scrollBy({ left: dir * 300, behavior: 'smooth' });
    };

    return (
        <section className="v2-trusted-section">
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

                <div style={{ position: 'relative' }}>
                    <div ref={trackRef} className="v2-reviews-track">
                        {list.map((rev, idx) => {
                            const metaLine = [rev.location, rev.dateLabel].filter(Boolean).join(' • ');
                            const isGoogle = /google/i.test(rev.source || 'Google Review');
                            return (
                                <article key={rev.id || idx} className="v2-review-card">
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

    if (!preview && cfg.enabled === false) return null;
    if (!cfg.locations || cfg.locations.length === 0) return null;

    return (
        <section className="v2-serving-section" aria-label={cfg.title}>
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
