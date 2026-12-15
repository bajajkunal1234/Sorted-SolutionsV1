'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, User } from 'lucide-react';
import { useV2Cart } from './CartContext';
import { normalizeStorefrontHref } from '@/lib/v2/catalogConfig';

function normalizeSlide(s = {}, idx = 0) {
    const clamp = (val, fallback) => {
        const n = Number(val);
        return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fallback;
    };
    return {
        id: s.id || `slide-${idx + 1}`,
        mediaType: ['image', 'gif', 'video'].includes(s.mediaType) ? s.mediaType : 'image',
        mediaUrl: String(s.mediaUrl || '').trim(),
        desktopMediaType: ['image', 'gif', 'video'].includes(s.desktopMediaType) ? s.desktopMediaType : 'image',
        desktopMediaUrl: String(s.desktopMediaUrl || '').trim(),
        ctaText: String(s.ctaText ?? '').trim(),
        ctaLink: normalizeStorefrontHref(s.ctaLink, '/services'),
        slideClickable: s.slideClickable !== false,
        profilePos: {
            x: clamp(s.profilePos?.x, 98),
            y: clamp(s.profilePos?.y, 46),
            visible: s.profilePos?.visible !== false
        },
        ctaPos: {
            x: clamp(s.ctaPos?.x, 6),
            y: clamp(s.ctaPos?.y, 88),
            visible: s.ctaPos?.visible !== false
        },
        active: s.active !== false
    };
}

const FALLBACK_SLIDES = [
    normalizeSlide({
        id: 'slide-1',
        mediaType: 'image',
        mediaUrl: '/images/banners/banner_speed_90_mins.png',
        ctaText: '',
        ctaLink: '/services/ac-repair',
        profilePos: { x: 98, y: 46, visible: true },
        ctaPos: { x: 6, y: 88 },
        active: true
    }, 0),
    normalizeSlide({
        id: 'slide-2',
        mediaType: 'image',
        mediaUrl: '/images/banners/banner_30_day_warranty.png',
        ctaText: '',
        ctaLink: '/services/washing-machine-repair',
        profilePos: { x: 98, y: 46, visible: true },
        ctaPos: { x: 6, y: 88 },
        active: true
    }, 1),
    normalizeSlide({
        id: 'slide-3',
        mediaType: 'image',
        mediaUrl: '/images/banners/banner_pan_mumbai.png',
        ctaText: '',
        ctaLink: '/services/water-purifier-repair',
        profilePos: { x: 98, y: 46, visible: true },
        ctaPos: { x: 6, y: 88 },
        active: true
    }, 2)
];

export default function HeroCarousel({ initialSlides = null, floatingHeader = null }) {
    const router = useRouter();
    const { customerSession } = useV2Cart();

    const normalizedInitial = Array.isArray(initialSlides) && initialSlides.length > 0
        ? initialSlides.filter(s => s && s.active !== false).map((s, idx) => normalizeSlide(s, idx))
        : [];

    const [slides, setSlides] = useState(
        normalizedInitial.length > 0 ? normalizedInitial : FALLBACK_SLIDES
    );
    const [autoSlideSeconds, setAutoSlideSeconds] = useState(7);
    const [enableVideoAdvance, setEnableVideoAdvance] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isPaused, setIsPaused] = useState(false);

    const videoRef = useRef(null);
    const touchStartX = useRef(0);
    const touchEndX = useRef(0);
    const didSwipeRef = useRef(false);

    // Fetch live config from server
    useEffect(() => {
        let isMounted = true;
        fetch('/api/v2/hero-config')
            .then(res => res.json())
            .then(json => {
                if (isMounted && json.success && json.data?.slides?.length > 0) {
                    const activeOnly = json.data.slides
                        .filter(s => s && s.active !== false)
                        .map((s, idx) => normalizeSlide(s, idx));
                    if (activeOnly.length > 0) {
                        setSlides(activeOnly);
                    }
                    if (json.data.autoSlideSeconds) {
                        setAutoSlideSeconds(json.data.autoSlideSeconds);
                    }
                    if (typeof json.data.enableVideoAdvance === 'boolean') {
                        setEnableVideoAdvance(json.data.enableVideoAdvance);
                    }
                }
            })
            .catch(err => {
                console.warn('Using fallback hero slides:', err.message);
            });
        return () => {
            isMounted = false;
        };
    }, []);

    const activeSlides = slides.filter(s => s.active !== false);
    const total = activeSlides.length;
    const safeIndex = total > 0 ? currentIndex % total : 0;
    const currentSlide = activeSlides[safeIndex] || activeSlides[0] || FALLBACK_SLIDES[0];

    const nextSlide = useCallback(() => {
        if (total <= 1) return;
        setCurrentIndex(prev => (prev + 1) % total);
    }, [total]);

    const prevSlide = useCallback(() => {
        if (total <= 1) return;
        setCurrentIndex(prev => (prev - 1 + total) % total);
    }, [total]);

    // Timer-based auto advance
    useEffect(() => {
        if (total <= 1 || isPaused) return;

        if (currentSlide.mediaType === 'video' && enableVideoAdvance) {
            const safetyTimer = setTimeout(() => {
                nextSlide();
            }, 16000);
            return () => clearTimeout(safetyTimer);
        }

        const timer = setTimeout(() => {
            nextSlide();
        }, autoSlideSeconds * 1000);

        return () => clearTimeout(timer);
    }, [safeIndex, total, isPaused, currentSlide.mediaType, enableVideoAdvance, autoSlideSeconds, nextSlide]);

    // Touch swipe handlers
    const handleTouchStart = (e) => {
        touchStartX.current = e.touches[0].clientX;
        touchEndX.current = e.touches[0].clientX;
        didSwipeRef.current = false;
    };

    const handleTouchMove = (e) => {
        touchEndX.current = e.touches[0].clientX;
        if (Math.abs(touchStartX.current - touchEndX.current) > 12) {
            didSwipeRef.current = true;
        }
    };

    const handleTouchEnd = () => {
        const delta = touchStartX.current - touchEndX.current;
        if (Math.abs(delta) > 40) {
            didSwipeRef.current = true;
            if (delta > 0) {
                nextSlide();
            } else {
                prevSlide();
            }
        }
    };

    const pointerStartX = useRef(null);

    const handlePointerDown = (e) => {
        if (e.pointerType === 'touch') return;
        pointerStartX.current = e.clientX;
    };

    const handlePointerUp = (e) => {
        if (e.pointerType === 'touch' || pointerStartX.current === null) return;
        const delta = pointerStartX.current - e.clientX;
        pointerStartX.current = null;
        if (Math.abs(delta) > 45) {
            didSwipeRef.current = true;
            if (delta > 0) nextSlide();
            else prevSlide();
        }
    };

    const isSlideClickable = currentSlide.slideClickable !== false && Boolean(currentSlide.ctaLink);

    const handleSlideClick = () => {
        if (didSwipeRef.current) {
            didSwipeRef.current = false;
            return;
        }
        if (isSlideClickable) {
            import('@/lib/v2/clickFeedback').then((m) => m.startNavigationFeedback?.(currentSlide.ctaLabel || '', currentSlide.ctaLink)).catch(() => {});
            router.push(currentSlide.ctaLink);
        }
    };

    const profilePos = currentSlide.profilePos || { x: 98, y: 46, visible: true };
    const ctaPos = currentSlide.ctaPos || { x: 6, y: 88, visible: true };

    return (
        <div
            className="v2-hero-carousel-wrap"
            style={{ touchAction: 'pan-y', userSelect: 'none' }}
            onTouchStart={(e) => {
                setIsPaused(true);
                handleTouchStart(e);
            }}
            onTouchMove={handleTouchMove}
            onTouchEnd={() => {
                setIsPaused(false);
                handleTouchEnd();
            }}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
        >
            {/* Full-Bleed Changing Slide Media Layer (clipped inside stage so search dropdown is never clipped) */}
            <div
                className="v2-hero-media-stage"
                onClick={isSlideClickable ? handleSlideClick : undefined}
                role={isSlideClickable ? 'button' : undefined}
                tabIndex={isSlideClickable ? 0 : undefined}
                onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && isSlideClickable) {
                        e.preventDefault();
                        import('@/lib/v2/clickFeedback').then((m) => m.startNavigationFeedback?.(currentSlide.ctaLabel || '', currentSlide.ctaLink)).catch(() => {});
                        router.push(currentSlide.ctaLink);
                    }
                }}
                style={{ cursor: isSlideClickable ? 'pointer' : 'default' }}
            >
                {/* Preload & crossfade all image/GIF slides for instant 0ms slide switching */}
                {activeSlides.map((slide, idx) => {
                    const isActive = idx === safeIndex;
                    const hasDesktopOverride = Boolean(slide.desktopMediaUrl);
                    const desktopType = slide.desktopMediaType || 'image';

                    return (
                        <div
                            key={slide.id || slide.mediaUrl || idx}
                            style={{
                                position: 'absolute',
                                inset: 0,
                                opacity: isActive ? 1 : 0,
                                zIndex: isActive ? 1 : 0,
                                transition: 'opacity 0.35s ease',
                                pointerEvents: 'none'
                            }}
                        >
                            {/* Mobile / Default Image or GIF */}
                            {slide.mediaType !== 'video' && (
                                <img
                                    src={slide.mediaUrl || '/images/banners/banner_speed_90_mins.png'}
                                    alt="Featured offer"
                                    loading="eager"
                                    decoding="async"
                                    className={`v2-hero-media-el v2-img-shimmer ${hasDesktopOverride ? 'v2-hero-mobile-only' : ''}`}
                                    style={{
                                        position: 'absolute',
                                        inset: 0,
                                        pointerEvents: 'none'
                                    }}
                                />
                            )}

                            {/* Desktop Image or GIF override (when configured) */}
                            {hasDesktopOverride && desktopType !== 'video' && (
                                <img
                                    src={slide.desktopMediaUrl}
                                    alt="Featured offer"
                                    loading="eager"
                                    decoding="async"
                                    className="v2-hero-media-el v2-img-shimmer v2-hero-desktop-only"
                                    style={{
                                        position: 'absolute',
                                        inset: 0,
                                        pointerEvents: 'none'
                                    }}
                                />
                            )}
                        </div>
                    );
                })}

                {currentSlide.mediaType === 'video' && currentSlide.mediaUrl && (
                    <video
                        ref={videoRef}
                        key={`mob-${currentSlide.mediaUrl}`}
                        src={currentSlide.mediaUrl}
                        autoPlay
                        muted
                        playsInline
                        preload="auto"
                        loop={!enableVideoAdvance}
                        onEnded={enableVideoAdvance ? nextSlide : undefined}
                        className={`v2-hero-media-el ${currentSlide.desktopMediaUrl ? 'v2-hero-mobile-only' : ''}`}
                        style={{ position: 'absolute', inset: 0, zIndex: 2 }}
                    />
                )}

                {currentSlide.desktopMediaUrl && (currentSlide.desktopMediaType || 'image') === 'video' && (
                    <video
                        key={`desk-${currentSlide.desktopMediaUrl}`}
                        src={currentSlide.desktopMediaUrl}
                        autoPlay
                        muted
                        playsInline
                        preload="auto"
                        loop={!enableVideoAdvance}
                        onEnded={enableVideoAdvance ? nextSlide : undefined}
                        className="v2-hero-media-el v2-hero-desktop-only"
                        style={{ position: 'absolute', inset: 0, zIndex: 2 }}
                    />
                )}

                {/* Subtle top scrim for floating Logo & Location legibility on mobile */}
                <div className="v2-hero-top-scrim" aria-hidden="true" />
            </div>

            {/* Fixed Floating Top Header (Logo, Location, Search Bar on Mobile) */}
            {floatingHeader && (
                <div className="v2-hero-floating-top">
                    {floatingHeader}
                </div>
            )}

            {/* Per-Slide Manually Positioned Overlay Controls (Profile Button & Optional CTA Button) */}
            <div className="v2-hero-overlay-bounds">
                {profilePos.visible !== false && (
                    <Link
                        href="/customer"
                        aria-label={customerSession?.name ? `Account (${customerSession.name})` : 'Account & Profile'}
                        className="v2-hero-profile-btn"
                        suppressHydrationWarning
                        style={{
                            left: `${profilePos.x}%`,
                            top: `${profilePos.y}%`,
                            transform: `translate(-${profilePos.x}%, -${profilePos.y}%)`
                        }}
                    >
                        <User size={19} strokeWidth={2.1} />
                        {customerSession?.name && <span className="v2-hero-profile-dot" aria-hidden="true" />}
                    </Link>
                )}

                {ctaPos.visible !== false && Boolean(currentSlide.ctaText) && (
                    <Link
                        href={currentSlide.ctaLink || '/services'}
                        className="v2-hero-cta-pill"
                        style={{
                            left: `${ctaPos.x}%`,
                            top: `${ctaPos.y}%`,
                            transform: `translate(-${ctaPos.x}%, -${ctaPos.y}%)`
                        }}
                    >
                        <span>{currentSlide.ctaText}</span>
                        <ArrowRight size={13} />
                    </Link>
                )}
            </div>

            {/* Bottom-right Dash Pagination Indicator */}
            {total > 1 && (
                <div className="v2-hero-dots">
                    {activeSlides.map((slide, idx) => {
                        const isActive = idx === safeIndex;
                        return (
                            <button
                                key={slide.id || idx}
                                type="button"
                                onClick={() => setCurrentIndex(idx)}
                                aria-label={`Go to slide ${idx + 1}`}
                                className="v2-hero-dot-btn"
                            >
                                <span
                                    style={{
                                        display: 'inline-block',
                                        height: 3.5,
                                        width: isActive ? 22 : 7,
                                        borderRadius: 2,
                                        backgroundColor: isActive ? '#ffffff' : 'rgba(255,255,255,0.48)',
                                        boxShadow: '0 1px 3px rgba(0,0,0,0.35)',
                                        transition: 'all 0.25s ease'
                                    }}
                                />
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
