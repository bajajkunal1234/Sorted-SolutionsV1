'use client';

import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
    ArrowLeft,
    ArrowRight,
    PhoneCall,
    ShieldCheck,
    Clock,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Wrench,
    Sparkles,
    MapPin,
    Star,
    Umbrella,
    FileText,
    Headphones,
    Share2,
    Plus,
    Minus,
    Check
} from 'lucide-react';
import { useV2Cart } from './CartContext';
import { ALL_SERVICES_PAGE_SLUG, formatINR, slugifyServiceName } from '@/lib/v2/catalogConfig';
import CartSummaryBody from './CartSummaryBody';
import SlidingThumbnail from './SlidingThumbnail';
import WebServiceModal from './WebServiceModal';
import HeroTopHeaderBar from './HeroTopHeaderBar';
import CallAssistStrip from './CallAssistStrip';
import QuickCallbackStrip from './QuickCallbackStrip';
import HomepageSections, { HomepageSectionDeepLinkHandler } from './HomepageSections';
import { resolveSubcategoryFromUtm } from '@/lib/v2/utmIntent';
import {
    TrustedInMumbaiSection,
    ServingAcrossMumbaiSection,
    HomepageFaqSection
} from './TrustedAndAreasSections';
import {
    V2WhyChooseUsSection,
    V2CategoryProcessSection,
    V2CategoryCoverPromiseSection
} from './CategoryModularSections';
import { sanitizeCategoryBlockOrder } from '@/lib/v2/homepageSectionsConfig';

function findServiceByToken(list = [], token = '') {
    const raw = String(token || '').trim();
    if (!raw) return null;
    const norm = raw.toLowerCase();
    return (
        list.find(s => String(s.slug || '').toLowerCase() === norm) ||
        list.find(s => String(s.id) === raw) ||
        list.find(s => String(s.sku || '').toLowerCase() === norm) ||
        list.find(s => slugifyServiceName(s.name) === norm) ||
        null
    );
}

function scrollElementIntoViewWithOffset(el, headerOffset) {
    if (!el || typeof window === 'undefined') return;

    // 1. Check any intermediate scrollable container (excluding html)
    let node = el.parentElement;
    while (node && node !== document.documentElement) {
        const style = window.getComputedStyle(node);
        const overflowY = style.overflowY;
        const canScrollY = (overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 2;
        if (canScrollY) {
            const nodeTop = node === document.body ? 0 : node.getBoundingClientRect().top;
            const targetTop = Math.max(0, node.scrollTop + (el.getBoundingClientRect().top - nodeTop) - headerOffset);
            node.scrollTo({ top: targetTop, behavior: 'smooth' });
            return;
        }
        node = node.parentElement;
    }

    // 2. Fallback to root scrolling element / window
    const docEl = document.scrollingElement || document.documentElement;
    if (docEl && docEl.scrollHeight > docEl.clientHeight + 2) {
        const currentTop = window.scrollY || docEl.scrollTop || 0;
        const targetTop = Math.max(0, currentTop + el.getBoundingClientRect().top - headerOffset);
        window.scrollTo({ top: targetTop, behavior: 'smooth' });
        return;
    }

    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function getSubSlugFromPath(currentPath, catSlug) {
    if (!currentPath || !catSlug) return null;
    const prefix = `/services/${catSlug}/`;
    if (!currentPath.startsWith(prefix)) return null;
    const rest = currentPath.slice(prefix.length).split('/')[0];
    if (!rest || rest === 'rate-card') return null;
    return rest;
}

function parseHashState() {
    if (typeof window === 'undefined') return new URLSearchParams();
    const raw = (window.location.hash || '').replace(/^#/, '');
    if (!raw || !raw.includes('=')) return new URLSearchParams();
    return new URLSearchParams(raw);
}

function resolveInitialSubcategory({ categorySlug, typeParam, routeSubSlug, initialType, serviceParam, utmCampaign, utmTerm, utmContent, services, activeSubcategories }) {
    if (typeParam === '__all__') {
        return null;
    }
    if (typeParam) {
        const norm = typeParam.toLowerCase();
        const found = activeSubcategories.find(s => String(s.slug || '').toLowerCase() === norm);
        if (found) return found.slug;
    }
    const effectiveRouteType = routeSubSlug || initialType;
    if (effectiveRouteType) {
        const norm = String(effectiveRouteType).toLowerCase();
        const found = activeSubcategories.find(s => String(s.slug || '').toLowerCase() === norm);
        return found ? found.slug : effectiveRouteType;
    }
    if (serviceParam) {
        const matchedSvc = findServiceByToken(services, serviceParam);
        if (matchedSvc?.subcategory) {
            const subClean = String(matchedSvc.subcategory).toLowerCase().replace(/[^a-z0-9]/g, '');
            const foundSub = activeSubcategories.find(s =>
                s.slug === matchedSvc.subcategory ||
                String(s.slug || '').toLowerCase().replace(/[^a-z0-9]/g, '') === subClean ||
                String(s.name || '').toLowerCase().replace(/[^a-z0-9]/g, '') === subClean
            );
            if (foundSub) return foundSub.slug;
        }
    }
    const utmSubSlug = resolveSubcategoryFromUtm({
        utmCampaign,
        utmTerm,
        utmContent,
        categorySlug,
        activeSubcategories,
    });
    if (utmSubSlug) {
        return utmSubSlug;
    }
    if (categorySlug && categorySlug !== ALL_SERVICES_PAGE_SLUG && Array.isArray(activeSubcategories) && activeSubcategories.length > 0) {
        return activeSubcategories[0].slug;
    }
    return null;
}

export default function CategoryStorefront({
    category = null,
    subcategories = [],
    services = [],
    categoryCounts = {},
    highlightId = null,
    initialQuery = '',
    initialType = null,
    pageConfig = null,
    initialConfig = null,
    initialLogos = null,
    callAssist = null,
    locationContext = null,
    filterCategories = null
}) {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { location, setLocationModalOpen, setCartOpen, getItemQty, addItem, incrementItem, decrementItem, totals, items: cartItems, brandLogos } = useV2Cart();

    const effectiveLogos = brandLogos || initialLogos;
    const resolvedConfig = pageConfig || initialConfig || {};

    // Active subcategories list
    const [categoryParamState, setCategoryParamState] = useState(() => searchParams?.get('category') || null);

    const activeFilterCategory = useMemo(() => {
        if (!Array.isArray(filterCategories) || filterCategories.length === 0) return null;
        if (category && category.slug !== ALL_SERVICES_PAGE_SLUG) return null;
        if (!categoryParamState) return null;
        const norm = categoryParamState.toLowerCase();
        return filterCategories.find(c => String(c.slug || '').toLowerCase() === norm) || null;
    }, [filterCategories, category, categoryParamState]);

    const activeSubcategories = useMemo(() => {
        if (Array.isArray(subcategories) && subcategories.length > 0) {
            return subcategories.filter(s => !s.isDeleted);
        }
        if (Array.isArray(category?.subcategories) && category.subcategories.length > 0) {
            return category.subcategories.filter(s => !s.isDeleted);
        }
        if (Array.isArray(activeFilterCategory?.subcategories) && activeFilterCategory.subcategories.length > 0) {
            return activeFilterCategory.subcategories.filter(s => !s.isDeleted && s.enabled !== false);
        }
        return [];
    }, [subcategories, category, activeFilterCategory]);

    // Config sections (from admin or defaults)
    const hero = resolvedConfig?.hero || {};
    const servicesSection = resolvedConfig?.servicesSection || {};
    const applianceTypeSection = resolvedConfig?.applianceType || {};
    const desktopStickyPromise = resolvedConfig?.desktopStickyPromise || {};

    const hasApplianceTypes = applianceTypeSection.enabled !== false && activeSubcategories.length > 0;

    // Client-first URL state so selecting appliance types, opening modals, and filtering
    // happens in 0ms without waiting on a force-dynamic Next.js RSC server round-trip
    const [selectedSubcategory, setSelectedSubcategory] = useState(() =>
        resolveInitialSubcategory({
            categorySlug: category?.slug,
            typeParam: searchParams?.get('type') || null,
            routeSubSlug: getSubSlugFromPath(pathname, category?.slug),
            initialType,
            serviceParam: searchParams?.get('service') || null,
            utmCampaign: searchParams?.get('utm_campaign') || null,
            utmTerm: searchParams?.get('utm_term') || null,
            utmContent: searchParams?.get('utm_content') || null,
            services,
            activeSubcategories
        })
    );
    const [urlServiceParam, setUrlServiceParam] = useState(() => searchParams?.get('service') || null);
    const [urlHashServiceParam, setUrlHashServiceParam] = useState(null);
    const [dismissedQueryService, setDismissedQueryService] = useState(null);
    const [effectiveHighlightId, setEffectiveHighlightId] = useState(() => searchParams?.get('highlight') || highlightId || null);

    const servicesSectionRef = useRef(null);
    const pendingScrollToServicesRef = useRef(false);
    const [scrollRequestTick, setScrollRequestTick] = useState(0);
    const [justSelectedPulse, setJustSelectedPulse] = useState(false);

    // Sync state from browser location on external navigation or Back/Forward popstate
    const syncStateFromLocation = useCallback(() => {
        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        const hashParams = parseHashState();
        const currentPath = window.location.pathname;
        const typeParam = hashParams.has('type') ? hashParams.get('type') : params.get('type');
        const hashSvcParam = hashParams.get('service');
        const querySvcParam = params.get('service');
        const svcParam = hashSvcParam || querySvcParam;
        const catParam = hashParams.has('category') ? (hashParams.get('category') || null) : params.get('category');
        const hlParam = hashParams.get('highlight') || params.get('highlight') || highlightId || null;

        setCategoryParamState(catParam);
        setUrlHashServiceParam(hashSvcParam);
        setUrlServiceParam(svcParam);
        setEffectiveHighlightId(hlParam);
        setSelectedSubcategory(
            resolveInitialSubcategory({
                categorySlug: category?.slug,
                typeParam,
                routeSubSlug: getSubSlugFromPath(currentPath, category?.slug),
                initialType: getSubSlugFromPath(currentPath, category?.slug) ? initialType : null,
                serviceParam: svcParam,
                utmCampaign: params.get('utm_campaign') || null,
                utmTerm: params.get('utm_term') || null,
                utmContent: params.get('utm_content') || null,
                services,
                activeSubcategories
            })
        );
    }, [category?.slug, highlightId, initialType, services, activeSubcategories]);

    useEffect(() => {
        syncStateFromLocation();
    }, [pathname, searchParams, syncStateFromLocation]);

    useEffect(() => {
        window.addEventListener('popstate', syncStateFromLocation);
        window.addEventListener('hashchange', syncStateFromLocation);
        return () => {
            window.removeEventListener('popstate', syncStateFromLocation);
            window.removeEventListener('hashchange', syncStateFromLocation);
        };
    }, [syncStateFromLocation]);

    // Scroll to "Select a Service" smoothly AFTER React commits the filtered service cards
    useEffect(() => {
        if (!pendingScrollToServicesRef.current || !selectedSubcategory) return;
        pendingScrollToServicesRef.current = false;

        let pulseTimer = null;
        const rafId = requestAnimationFrame(() => {
            const el = servicesSectionRef.current || document.getElementById('v2-services-section');
            if (el) {
                const isDesktop = window.innerWidth >= 768;
                const headerOffset = isDesktop ? 84 : 68;
                scrollElementIntoViewWithOffset(el, headerOffset);
            }
            setJustSelectedPulse(true);
            pulseTimer = setTimeout(() => setJustSelectedPulse(false), 750);
        });

        return () => {
            cancelAnimationFrame(rafId);
            if (pulseTimer) clearTimeout(pulseTimer);
        };
    }, [selectedSubcategory, scrollRequestTick]);

    // Update UI state in location.hash while keeping pathname & query (?gclid, ?utm_*, ?service) untouched,
    // so Clarity never resets/drops recording mid-scroll on replaceState/pushState.
    const updateUrl = useCallback((updates, method = 'replace') => {
        if (typeof window === 'undefined') return;
        const hashParams = parseHashState();
        Object.entries(updates || {}).forEach(([key, value]) => {
            if (value === null || value === undefined || value === '') {
                hashParams.delete(key);
            } else {
                hashParams.set(key, String(value));
            }
        });
        const hashStr = hashParams.toString();
        const base = `${window.location.pathname}${window.location.search}`;
        const targetUrl = hashStr ? `${base}#${hashStr}` : base;
        if (method === 'push') {
            window.history.pushState(null, '', targetUrl);
        } else {
            window.history.replaceState(null, '', targetUrl);
        }
    }, []);

    const handleSelectSubcategory = useCallback((nextSlug, { scrollToServices = false } = {}) => {
        const normalizedNext = nextSlug || null;
        if (scrollToServices && normalizedNext) {
            pendingScrollToServicesRef.current = true;
            setScrollRequestTick(t => t + 1);
        }
        setSelectedSubcategory(normalizedNext);
        setUrlHashServiceParam(null);
        setUrlServiceParam(null);
        setDismissedQueryService(null);
        setEffectiveHighlightId(null);

        const currentPath = typeof window !== 'undefined' ? window.location.pathname : pathname;
        const hasRouteSub = Boolean(getSubSlugFromPath(currentPath, category?.slug) || initialType);
        updateUrl({
            type: normalizedNext || (hasRouteSub ? '__all__' : null),
            service: null,
            highlight: null
        }, 'replace');
    }, [category?.slug, initialType, pathname, updateUrl]);

    // Filter services based on selected category filter & appliance type
    const categoryFilteredServices = useMemo(() => {
        if (!activeFilterCategory) return services;
        const targetSlug = String(activeFilterCategory.slug || '').toLowerCase();
        return services.filter(s => String(s.categorySlug || '').toLowerCase() === targetSlug);
    }, [services, activeFilterCategory]);

    const displayedServices = useMemo(() => {
        if (!selectedSubcategory) {
            return categoryFilteredServices;
        }

        const targetClean = selectedSubcategory.toLowerCase().replace(/[^a-z0-9]/g, '');
        const targetWords = selectedSubcategory.toLowerCase().replace(/-/g, ' ');
        const subObj = activeSubcategories.find(s => s.slug === selectedSubcategory);
        const subNameClean = (subObj?.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const subNameWords = (subObj?.name || '').toLowerCase();
        const subIdClean = (subObj?.id || '').toLowerCase().replace(/[^a-z0-9]/g, '');

        const matched = categoryFilteredServices.filter(s => {
            if (category?.slug === ALL_SERVICES_PAGE_SLUG) {
                const catSlugClean = (s.categorySlug || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                const catNameClean = (s.categoryName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                if (catSlugClean && (catSlugClean === targetClean || (subNameClean && catSlugClean === subNameClean))) return true;
                if (catNameClean && (catNameClean === targetClean || (subNameClean && catNameClean === subNameClean))) return true;
            }

            const subClean = (s.subcategory || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            const subRaw = (s.subcategory || '').toLowerCase();

            if (subClean) {
                if (subClean === targetClean) return true;
                if (subNameClean && subClean === subNameClean) return true;
                if (subIdClean && subClean === subIdClean) return true;
                if (subRaw === selectedSubcategory.toLowerCase()) return true;
                return false;
            }

            // Fallback for services without an explicit subcategory tag
            const nameLower = (s.name || '').toLowerCase();
            const descLower = (s.description || '').toLowerCase();
            if (nameLower.includes(targetWords) || (subNameWords && nameLower.includes(subNameWords))) return true;
            if (descLower.includes(targetWords) || (subNameWords && descLower.includes(subNameWords))) return true;

            return false;
        });

        return matched;
    }, [categoryFilteredServices, selectedSubcategory, hasApplianceTypes, activeSubcategories]);

    const lowestDisplayedPrice = useMemo(() => {
        const list = displayedServices.length > 0 ? displayedServices : categoryFilteredServices;
        let min = Infinity;
        for (const s of list) {
            const p = Number(s?.price || s?.sale_price || s?.selling_price || 0);
            if (p > 0 && p < min) min = p;
        }
        return Number.isFinite(min) ? min : 199;
    }, [displayedServices, categoryFilteredServices]);

    const selectedSubcategoryObj = useMemo(
        () => activeSubcategories.find(s => s.slug === selectedSubcategory) || null,
        [activeSubcategories, selectedSubcategory]
    );

    const [desktopAddedToast, setDesktopAddedToast] = useState(null);
    const desktopToastTimerRef = useRef(null);

    useEffect(() => {
        return () => {
            if (desktopToastTimerRef.current) clearTimeout(desktopToastTimerRef.current);
        };
    }, []);

    // ── Multi-Slide Hero Carousel (Auto-scroll with Story Progress Bars) ──
    const heroSlides = useMemo(() => {
        if (Array.isArray(hero.slides) && hero.slides.length > 0) {
            const activeOnly = hero.slides.filter(s => s && s.mediaUrl && s.active !== false);
            if (activeOnly.length > 0) return activeOnly;
        }
        if (hero.mediaUrl) {
            return [{
                id: 'slide-1',
                mediaType: hero.mediaType || 'image',
                mediaUrl: hero.mediaUrl,
                title: hero.title || ''
            }];
        }
        return [
            {
                id: 'slide-1',
                mediaType: 'image',
                mediaUrl: category?.banner || '/images/banners/banner_speed_90_mins.png',
                title: '90-Min Arrival'
            }
        ];
    }, [hero.slides, hero.mediaUrl, hero.mediaType, category]);

    const [currentHeroIdx, setCurrentHeroIdx] = useState(0);
    const [isHeroPaused, setIsHeroPaused] = useState(false);
    const heroTouchStartX = useRef(0);
    const heroTouchEndX = useRef(0);
    const heroPointerStartX = useRef(null);
    const heroVideoRef = useRef(null);

    const autoSlideSeconds = Number(hero.autoSlideSeconds) || 5;
    const enableVideoAdvance = hero.enableVideoAdvance !== false;
    const totalHeroSlides = heroSlides.length;
    const safeHeroIdx = totalHeroSlides > 0 ? currentHeroIdx % totalHeroSlides : 0;
    const activeHeroSlide = heroSlides[safeHeroIdx] || heroSlides[0] || {};

    const nextHeroSlide = useCallback(() => {
        if (totalHeroSlides <= 1) return;
        setCurrentHeroIdx(prev => (prev + 1) % totalHeroSlides);
    }, [totalHeroSlides]);

    const prevHeroSlide = useCallback(() => {
        if (totalHeroSlides <= 1) return;
        setCurrentHeroIdx(prev => (prev - 1 + totalHeroSlides) % totalHeroSlides);
    }, [totalHeroSlides]);

    // Timer-based auto advance
    useEffect(() => {
        if (totalHeroSlides <= 1 || isHeroPaused) return;

        if (activeHeroSlide.mediaType === 'video' && enableVideoAdvance) {
            const safety = setTimeout(() => {
                nextHeroSlide();
            }, 18000);
            return () => clearTimeout(safety);
        }

        const timer = setTimeout(() => {
            nextHeroSlide();
        }, autoSlideSeconds * 1000);

        return () => clearTimeout(timer);
    }, [safeHeroIdx, totalHeroSlides, autoSlideSeconds, isHeroPaused, activeHeroSlide.mediaType, enableVideoAdvance, nextHeroSlide]);

    const handleHeroTouchStart = (e) => {
        heroTouchStartX.current = e.touches[0].clientX;
        setIsHeroPaused(true);
    };

    const handleHeroTouchEnd = (e) => {
        heroTouchEndX.current = e.changedTouches[0].clientX;
        setIsHeroPaused(false);
        const diff = heroTouchStartX.current - heroTouchEndX.current;
        if (diff > 40) {
            nextHeroSlide();
        } else if (diff < -40) {
            prevHeroSlide();
        }
    };

    const handleHeroPointerDown = (e) => {
        if (e.pointerType === 'touch') return;
        heroPointerStartX.current = e.clientX;
    };

    const handleHeroPointerUp = (e) => {
        if (e.pointerType === 'touch' || heroPointerStartX.current === null) return;
        const diff = heroPointerStartX.current - e.clientX;
        heroPointerStartX.current = null;
        if (diff > 45) {
            nextHeroSlide();
        } else if (diff < -45) {
            prevHeroSlide();
        }
    };

    // ── Horizontal Services Carousel Scrolling ──
    const servicesScrollRef = useRef(null);
    const [canScrollLeft, setCanScrollLeft] = useState(false);
    const [canScrollRight, setCanScrollRight] = useState(true);

    const updateScrollButtons = () => {
        const el = servicesScrollRef.current;
        if (!el) return;
        setCanScrollLeft(el.scrollLeft > 10);
        setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 10);
    };

    useEffect(() => {
        const el = servicesScrollRef.current;
        if (!el) return;
        updateScrollButtons();
        el.addEventListener('scroll', updateScrollButtons, { passive: true });
        window.addEventListener('resize', updateScrollButtons);
        return () => {
            el.removeEventListener('scroll', updateScrollButtons);
            window.removeEventListener('resize', updateScrollButtons);
        };
    }, [displayedServices]);

    const scrollServices = (direction) => {
        const el = servicesScrollRef.current;
        if (!el) return;
        const amount = direction === 'left' ? -260 : 260;
        el.scrollBy({ left: amount, behavior: 'smooth' });
    };

    // ── Horizontal Appliance Types Carousel Scrolling ──
    const applianceScrollRef = useRef(null);
    const [canScrollApplianceLeft, setCanScrollApplianceLeft] = useState(false);
    const [canScrollApplianceRight, setCanScrollApplianceRight] = useState(false);

    const updateApplianceScrollButtons = () => {
        const el = applianceScrollRef.current;
        if (!el) return;
        setCanScrollApplianceLeft(el.scrollLeft > 10);
        setCanScrollApplianceRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 10);
    };

    useEffect(() => {
        const el = applianceScrollRef.current;
        if (!el) return;
        updateApplianceScrollButtons();
        el.addEventListener('scroll', updateApplianceScrollButtons, { passive: true });
        window.addEventListener('resize', updateApplianceScrollButtons);
        return () => {
            el.removeEventListener('scroll', updateApplianceScrollButtons);
            window.removeEventListener('resize', updateApplianceScrollButtons);
        };
    }, [activeSubcategories]);

    const scrollAppliance = (direction) => {
        const el = applianceScrollRef.current;
        if (!el) return;
        const amount = direction === 'left' ? -260 : 260;
        el.scrollBy({ left: amount, behavior: 'smooth' });
    };

    // Modal state derived from URL (?service=<slug> or #service=<slug>) so deep-links & sitelinks auto-open
    const activeServiceToken = urlHashServiceParam || (urlServiceParam && urlServiceParam !== dismissedQueryService ? urlServiceParam : null);
    const selectedServiceModal = useMemo(() => {
        if (!activeServiceToken) return null;
        return (
            findServiceByToken(displayedServices, activeServiceToken) ||
            findServiceByToken(services, activeServiceToken) ||
            null
        );
    }, [activeServiceToken, displayedServices, services]);

    const handleOpenServiceModal = useCallback((service) => {
        if (!service) return;
        const token = service.slug || slugifyServiceName(service.name) || String(service.id);
        setDismissedQueryService(null);
        setUrlHashServiceParam(token);
        setUrlServiceParam(token);
        setEffectiveHighlightId(null);
        updateUrl({ service: token, highlight: null }, 'push');
    }, [updateUrl]);

    const handleCloseServiceModal = useCallback(() => {
        const querySvc = typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search).get('service')
            : null;
        if (querySvc) {
            setDismissedQueryService(querySvc);
        }
        setUrlHashServiceParam(null);
        setUrlServiceParam(null);
        setEffectiveHighlightId(null);
        updateUrl({ service: null, highlight: null }, 'replace');
    }, [updateUrl]);

    const formatPrice = (price) => formatINR(price);

    return (
        <div style={{ backgroundColor: '#ffffff', minHeight: '100vh', paddingBottom: 80 }}>
            <div className="v2-cat-page-shell">
                {/* ══════════════ 1. TOP MEDIA & HERO BANNER (SPANS CENTER+RIGHT ON DESKTOP) ══════════════ */}
                {hero.enabled !== false && (
                    <section
                        className="v2-cat-hero-section"
                        data-section-name="Category Hero Banner"
                        style={{ position: 'relative', width: '100%', overflow: 'hidden', backgroundColor: '#000000', touchAction: 'pan-y', userSelect: 'none' }}
                        onTouchStart={handleHeroTouchStart}
                        onTouchEnd={handleHeroTouchEnd}
                        onPointerDown={handleHeroPointerDown}
                        onPointerUp={handleHeroPointerUp}
                    >
                        <div
                            className="v2-cat-hero-stage"
                            style={{
                                position: 'relative',
                                width: '100%',
                                height: 'clamp(260px, 42vw, 420px)',
                                maxHeight: 460,
                                overflow: 'hidden'
                            }}
                        >
                            {/* Preload & crossfade all image/GIF slides for instant 0ms switching */}
                            {heroSlides.map((slide, idx) => {
                                const isActive = idx === safeHeroIdx;
                                const hasDeskOverride = Boolean(slide.desktopMediaUrl);
                                const deskType = slide.desktopMediaType || 'image';

                                return (
                                    <div
                                        key={slide.id || idx}
                                        style={{
                                            position: 'absolute',
                                            inset: 0,
                                            opacity: isActive ? 1 : 0,
                                            zIndex: isActive ? 1 : 0,
                                            transition: 'opacity 0.35s ease',
                                            pointerEvents: 'none'
                                        }}
                                    >
                                        {slide.mediaType === 'video' ? (
                                            isActive && (
                                                <video
                                                    ref={heroVideoRef}
                                                    key={`cat-mob-v-${slide.mediaUrl}`}
                                                    src={slide.mediaUrl}
                                                    autoPlay
                                                    muted
                                                    playsInline
                                                    loop={!enableVideoAdvance}
                                                    onEnded={enableVideoAdvance ? nextHeroSlide : undefined}
                                                    className={hasDeskOverride ? 'v2-hero-mobile-only' : undefined}
                                                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                                />
                                            )
                                        ) : (
                                            <img
                                                src={slide.mediaUrl}
                                                alt={slide.title || hero.title || category?.name || 'Category'}
                                                loading="eager"
                                                decoding="async"
                                                draggable={false}
                                                className={hasDeskOverride ? 'v2-hero-mobile-only' : undefined}
                                                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                                onError={(e) => {
                                                    e.currentTarget.src = category?.banner || '/images/banners/banner_speed_90_mins.png';
                                                }}
                                            />
                                        )}

                                        {hasDeskOverride && (
                                            deskType === 'video' ? (
                                                isActive && (
                                                    <video
                                                        key={`cat-desk-v-${slide.desktopMediaUrl}`}
                                                        src={slide.desktopMediaUrl}
                                                        autoPlay
                                                        muted
                                                        playsInline
                                                        loop={!enableVideoAdvance}
                                                        onEnded={enableVideoAdvance ? nextHeroSlide : undefined}
                                                        className="v2-hero-desktop-only"
                                                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                                    />
                                                )
                                            ) : (
                                                <img
                                                    src={slide.desktopMediaUrl}
                                                    alt={slide.title || hero.title || category?.name || 'Category'}
                                                    loading="eager"
                                                    decoding="async"
                                                    draggable={false}
                                                    className="v2-hero-desktop-only"
                                                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                                    onError={(e) => {
                                                        e.currentTarget.src = slide.mediaUrl || category?.banner || '/images/banners/banner_speed_90_mins.png';
                                                    }}
                                                />
                                            )
                                        )}
                                    </div>
                                );
                            })}

                        {/* Top Gradient for Header Controls Visibility */}
                        <div
                            style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                right: 0,
                                height: 110,
                                background: 'linear-gradient(to bottom, rgba(0,0,0,0.65) 0%, rgba(0,0,0,0.2) 65%, rgba(0,0,0,0) 100%)',
                                zIndex: 5,
                                pointerEvents: 'none'
                            }}
                        />

                        {/* Desktop Floating Back Arrow inside hero stage (mobile uses frozen MobileTopHeader) */}
                        <div className="v2-cat-floating-top">
                            <HeroTopHeaderBar
                                initialLogos={initialLogos}
                                showBackButton={true}
                                backHref={locationContext?.slug ? `/location/${locationContext.slug}` : '/'}
                                backTitle={locationContext?.name ? `Back to ${locationContext.name}` : 'Back to Home'}
                            />
                        </div>

                        {/* Story Progress Bars (Bottom of Slide) */}
                        {totalHeroSlides > 1 ? (
                            <div style={{
                                position: 'absolute',
                                bottom: 12,
                                left: 16,
                                right: 16,
                                display: 'flex',
                                gap: 6,
                                zIndex: 10
                            }}>
                                {heroSlides.map((slide, idx) => {
                                    const isPassed = idx < safeHeroIdx;
                                    const isCurrent = idx === safeHeroIdx;
                                    return (
                                        <button
                                            key={slide.id || idx}
                                            type="button"
                                            onClick={() => setCurrentHeroIdx(idx)}
                                            style={{
                                                flex: 1,
                                                height: 3,
                                                borderRadius: 99,
                                                backgroundColor: 'rgba(255, 255, 255, 0.35)',
                                                overflow: 'hidden',
                                                border: 'none',
                                                padding: 0,
                                                cursor: 'pointer',
                                                position: 'relative'
                                            }}
                                            aria-label={`Go to slide ${idx + 1}`}
                                        >
                                            <div
                                                key={`cat-slide-${safeHeroIdx}-${idx}`}
                                                style={{
                                                    width: isPassed ? '100%' : isCurrent ? '100%' : '0%',
                                                    height: '100%',
                                                    backgroundColor: '#ffffff',
                                                    borderRadius: 99,
                                                    animation: isCurrent && !isHeroPaused ? `v2StoryProgressFill ${autoSlideSeconds}s linear forwards` : undefined
                                                }}
                                            />
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            <div style={{
                                position: 'absolute',
                                bottom: 12,
                                left: 16,
                                right: 16,
                                height: 3,
                                backgroundColor: 'rgba(255,255,255,0.3)',
                                borderRadius: 99,
                                zIndex: 10
                            }}>
                                <div style={{ width: '65%', height: '100%', backgroundColor: '#ffffff', borderRadius: 99 }} />
                            </div>
                        )}
                    </div>
                </section>
            )}

            {/* ══════════════ LEFT COLUMN ON DESKTOP: TITLE + COVER + APPLIANCE TYPES ══════════════ */}
            <div className="v2-cat-left-col">
                <div className="v2-cat-mobile-pad">
                    {/* Title, Rating & Rate Card Pill */}
                    <section style={{ marginBottom: 18 }}>
                        <div>
                            {locationContext?.name && (
                                <div style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 5,
                                    padding: '4px 10px',
                                    borderRadius: 999,
                                    backgroundColor: 'var(--v2-brand-tint)',
                                    border: '1px solid var(--v2-brand-border)',
                                    color: 'var(--v2-brand)',
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    marginBottom: 8
                                }}>
                                    <MapPin size={12} />
                                    <span>Serving {locationContext.name}, Mumbai</span>
                                </div>
                            )}

                            <h1 style={{
                                fontSize: 'clamp(22px, 5vw, 26px)',
                                fontWeight: 800,
                                color: '#0f172a',
                                margin: '0 0 6px 0',
                                letterSpacing: '-0.02em',
                                lineHeight: 1.2
                            }}>
                                {(() => {
                                    const baseTitle = hero.title || `${activeFilterCategory?.name || category?.name || 'Appliance'} Service & Repair`;
                                    if (locationContext?.name && !baseTitle.toLowerCase().includes(locationContext.name.toLowerCase())) {
                                        return `${baseTitle} in ${locationContext.name}`;
                                    }
                                    return baseTitle;
                                })()}
                            </h1>

                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                fontSize: 14,
                                color: '#475569',
                                marginBottom: 14
                            }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontWeight: 700, color: '#0f172a' }}>
                                    ★ {hero.rating || '4.86'}
                                </span>
                                <span style={{ textDecoration: 'underline dotted', color: '#64748b' }}>
                                    ({hero.reviewsCount || '85K'} reviews)
                                </span>
                            </div>

                            {/* Rate Card / Cover Banner Pill (Clickable -> Rate Card Page) */}
                            {(() => {
                                const rateCardSlug = activeFilterCategory?.slug || category?.slug || 'ac-repair';
                                const rateCardEnabled = pageConfig?.rateCardMeta?.enabled !== false;
                                if (!rateCardEnabled) {
                                    return (
                                        <div
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                width: '100%',
                                                padding: '12px 16px',
                                                borderRadius: 12,
                                                backgroundColor: '#f8fafc',
                                                border: '1px solid #e2e8f0',
                                                textAlign: 'left'
                                            }}
                                        >
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                <span style={{
                                                    fontSize: 11,
                                                    fontWeight: 800,
                                                    color: '#0d9488',
                                                    textTransform: 'lowercase',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: 3
                                                }}>
                                                    ✓ {hero.rateCardBadge || 'sorted cover'}
                                                </span>
                                                <span style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>
                                                    {hero.rateCardText || 'Standard rate card'}
                                                </span>
                                            </div>
                                        </div>
                                    );
                                }
                                return (
                                    <Link
                                        href={`/services/${rateCardSlug}/rate-card`}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            width: '100%',
                                            padding: '12px 16px',
                                            borderRadius: 12,
                                            backgroundColor: '#f8fafc',
                                            border: '1px solid #e2e8f0',
                                            textAlign: 'left',
                                            textDecoration: 'none',
                                            cursor: 'pointer',
                                            transition: 'background-color 0.15s ease, border-color 0.15s ease'
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                            <span style={{
                                                fontSize: 11,
                                                fontWeight: 800,
                                                color: '#0d9488',
                                                textTransform: 'lowercase',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: 3
                                            }}>
                                                ✓ {hero.rateCardBadge || 'sorted cover'}
                                            </span>
                                            <span style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>
                                                {hero.rateCardText || 'Standard rate card'}
                                            </span>
                                        </div>
                                        <ChevronRight size={16} color="#64748b" />
                                    </Link>
                                );
                            })()}

                            {/* Mobile Above-the-Fold Quick Action Bar */}
                            <div className="v2-cat-mobile-quick-cta">
                                <button
                                    type="button"
                                    className="v2-cat-quick-book-btn"
                                    onClick={() => {
                                        const el = servicesSectionRef.current || document.getElementById('v2-services-section');
                                        if (el) {
                                            scrollElementIntoViewWithOffset(el, 68);
                                            setJustSelectedPulse(true);
                                            setTimeout(() => setJustSelectedPulse(false), 750);
                                        }
                                    }}
                                >
                                    <span>Book Visit ₹{lowestDisplayedPrice}</span>
                                    <ArrowRight size={14} />
                                </button>
                                <button
                                    type="button"
                                    className="v2-cat-quick-callback-btn"
                                    onClick={() => {
                                        const cbEl = document.getElementById('v2-quick-callback');
                                        if (cbEl) {
                                            scrollElementIntoViewWithOffset(cbEl, 68);
                                            setTimeout(() => {
                                                document.getElementById('v2-quick-callback-phone')?.focus();
                                            }, 350);
                                        }
                                    }}
                                >
                                    <PhoneCall size={13} />
                                    <span>Free Callback</span>
                                </button>
                            </div>
                        </div>
                    </section>

                    <div className="v2-cat-mobile-divider" style={{ height: 1, backgroundColor: '#f1f5f9', margin: '18px 0' }} />

                    {/* ══════════════ 2. SELECT YOUR APPLIANCE TYPE SECTION ══════════════ */}
                    {applianceTypeSection.enabled !== false && activeSubcategories.length > 0 && (
                        <section className="v2-cat-appliance-card" style={{ marginBottom: 24 }}>
                            <div style={{ marginBottom: 12 }}>
                                <h2 style={{ fontSize: 17, fontWeight: 800, color: '#0f172a', margin: '0 0 3px 0' }}>
                                    {applianceTypeSection.title || 'Select your appliance type'}
                                </h2>
                                <p className="v2-cat-appliance-subtitle" style={{ fontSize: 13, color: '#64748b', margin: 0 }}>
                                    {applianceTypeSection.subtitle || `Choose your ${category?.name || 'appliance'} model for specialized repair and pricing`}
                                </p>
                            </div>

                            <div style={{ position: 'relative' }}>
                                {/* Scroll Left Button (Mobile / Narrow) */}
                                {canScrollApplianceLeft && (
                                    <button
                                        type="button"
                                        onClick={() => scrollAppliance('left')}
                                        className="v2-cat-desktop-hide-arrow"
                                        style={{
                                            position: 'absolute',
                                            left: -14,
                                            top: '50%',
                                            transform: 'translateY(-50%)',
                                            width: 32,
                                            height: 32,
                                            borderRadius: '50%',
                                            backgroundColor: '#ffffff',
                                            boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                                            border: '1px solid #e2e8f0',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            cursor: 'pointer',
                                            zIndex: 10,
                                            color: '#0f172a'
                                        }}
                                        aria-label="Scroll appliance types left"
                                    >
                                        <ChevronLeft size={18} />
                                    </button>
                                )}

                                    {/* Horizontal Scrolling Track */}
                                    <div
                                        ref={applianceScrollRef}
                                        style={{
                                            display: 'flex',
                                            gap: 12,
                                            overflowX: 'auto',
                                            scrollSnapType: 'x mandatory',
                                            paddingBottom: 8,
                                            paddingTop: 4,
                                            paddingLeft: 2,
                                            paddingRight: 2,
                                            scrollbarWidth: 'none',
                                            msOverflowStyle: 'none',
                                            WebkitOverflowScrolling: 'touch'
                                        }}
                                        className="v2-appliance-types-track"
                                    >
                                        {activeSubcategories.map(sub => {
                                            const isSelected = selectedSubcategory === sub.slug;
                                            const subSlides = Array.isArray(sub.thumbnailSlides) && sub.thumbnailSlides.length > 0
                                                ? sub.thumbnailSlides
                                                : null;
                                            const subIcon = sub.icon || sub.thumbnailUrl || category?.icon || '/images/services/ac_3d.png';

                                            return (
                                                <button
                                                    key={sub.slug}
                                                    type="button"
                                                    onClick={() => {
                                                        handleSelectSubcategory(sub.slug, { scrollToServices: true });
                                                    }}
                                                    className="v2-appliance-type-card"
                                                    style={{
                                                        flex: '0 0 160px',
                                                        width: 160,
                                                        minWidth: 160,
                                                        flexShrink: 0,
                                                        scrollSnapAlign: 'start',
                                                        display: 'flex',
                                                        flexDirection: 'column',
                                                        alignItems: 'center',
                                                        justifyContent: 'space-between',
                                                        textAlign: 'center',
                                                        padding: '16px 12px',
                                                        backgroundColor: isSelected ? 'var(--v2-brand-tint)' : 'var(--v2-surface)',
                                                        borderRadius: 14,
                                                        border: isSelected ? '2px solid var(--v2-brand)' : '1px solid #e2e8f0',
                                                        color: 'inherit',
                                                        boxShadow: isSelected ? '0 4px 14px rgba(var(--v2-brand-rgb), 0.18)' : '0 2px 8px rgba(0,0,0,0.03)',
                                                        transition: 'all 0.18s ease',
                                                        cursor: 'pointer',
                                                        fontFamily: 'inherit',
                                                        position: 'relative'
                                                    }}
                                                >
                                                    {isSelected && (
                                                        <span style={{
                                                            position: 'absolute',
                                                            top: 8,
                                                            right: 8,
                                                            backgroundColor: 'var(--v2-brand)',
                                                            color: '#ffffff',
                                                            borderRadius: '50%',
                                                            width: 18,
                                                            height: 18,
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            fontSize: 10,
                                                            fontWeight: 900,
                                                            zIndex: 10
                                                        }}>
                                                            ✓
                                                        </span>
                                                    )}
                                                    <div className="v2-cat-appliance-thumb" style={{
                                                        width: '100%',
                                                        height: 110,
                                                        borderRadius: 10,
                                                        backgroundColor: 'transparent',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        marginBottom: 10,
                                                        overflow: 'hidden',
                                                        position: 'relative'
                                                    }}>
                                                        {subSlides ? (
                                                            <SlidingThumbnail
                                                                slides={subSlides}
                                                                fallbackUrl={subIcon}
                                                                alt={sub.name}
                                                                interval={3500}
                                                                width="100%"
                                                                height="100%"
                                                                aspectRatio="auto"
                                                                objectFit="cover"
                                                            />
                                                        ) : (
                                                            <img
                                                                src={subIcon}
                                                                alt={sub.name}
                                                                style={{
                                                                    width: '100%',
                                                                    height: '100%',
                                                                    objectFit: (subIcon && (subIcon.startsWith('http') || subIcon.includes('supabase.co'))) ? 'cover' : 'contain'
                                                                }}
                                                                onError={(e) => { e.currentTarget.src = category?.icon || '/images/services/ac_3d.png'; }}
                                                            />
                                                        )}
                                                    </div>

                                                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '100%', marginBottom: 6 }}>
                                                        <span style={{
                                                            fontSize: 13,
                                                            fontWeight: 700,
                                                            color: isSelected ? 'var(--v2-brand)' : 'var(--v2-ink)',
                                                            lineHeight: 1.25,
                                                            marginBottom: 4,
                                                            display: '-webkit-box',
                                                            WebkitLineClamp: 2,
                                                            WebkitBoxOrient: 'vertical',
                                                            overflow: 'hidden'
                                                        }}>
                                                            {sub.name}
                                                        </span>

                                                        {sub.shortDesc && (
                                                            <span className="v2-cat-appliance-desc" style={{
                                                                fontSize: 11,
                                                                color: '#64748b',
                                                                lineHeight: 1.3,
                                                                display: '-webkit-box',
                                                                WebkitLineClamp: 2,
                                                                WebkitBoxOrient: 'vertical',
                                                                overflow: 'hidden'
                                                            }}>
                                                                {sub.shortDesc}
                                                            </span>
                                                        )}
                                                    </div>

                                                    <span className="v2-cat-appliance-select" style={{
                                                        marginTop: 'auto',
                                                        fontSize: 11,
                                                        fontWeight: 700,
                                                        color: 'var(--v2-brand)',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 3
                                                    }}>
                                                        {isSelected ? 'Selected' : 'Select'} <ChevronRight size={12} />
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {/* Scroll Right Button */}
                                    {canScrollApplianceRight && (
                                        <button
                                            type="button"
                                            onClick={() => scrollAppliance('right')}
                                            className="v2-cat-desktop-hide-arrow"
                                            style={{
                                                position: 'absolute',
                                                right: -14,
                                                top: '50%',
                                                transform: 'translateY(-50%)',
                                                width: 32,
                                                height: 32,
                                                borderRadius: '50%',
                                                backgroundColor: '#ffffff',
                                                boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                                                border: '1px solid #e2e8f0',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                cursor: 'pointer',
                                                zIndex: 10,
                                                color: '#0f172a'
                                            }}
                                            aria-label="Scroll appliance types right"
                                        >
                                            <ChevronRight size={18} />
                                        </button>
                                    )}
                                    </div>
                                </section>
                            )}
                </div>
            </div>

            {/* ══════════════ CENTER COLUMN ON DESKTOP: SERVICES CAROUSEL / GRID ══════════════ */}
            <div className="v2-cat-center-col">
                <div className="v2-cat-mobile-pad">
                    <div className="v2-cat-mobile-divider" style={{ height: 1, backgroundColor: '#f1f5f9', margin: '18px 0' }} />

                    {/* Optional Category Filter Strip (used on /services hub & /booking) */}
                    {(!category || category?.slug === ALL_SERVICES_PAGE_SLUG) && Array.isArray(filterCategories) && filterCategories.length > 0 && (
                        <div style={{ marginBottom: 16 }}>
                            <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                Filter by Appliance
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCategoryParamState(null);
                                        setSelectedSubcategory(null);
                                        setUrlHashServiceParam(null);
                                        setUrlServiceParam(null);
                                        setDismissedQueryService(null);
                                        setEffectiveHighlightId(null);
                                        updateUrl({ category: null, type: null, service: null, highlight: null }, 'replace');
                                    }}
                                    style={{
                                        padding: '7px 14px',
                                        borderRadius: 999,
                                        border: !activeFilterCategory ? '1.5px solid var(--v2-brand)' : '1px solid #e2e8f0',
                                        backgroundColor: !activeFilterCategory ? 'var(--v2-brand-tint)' : 'var(--v2-surface)',
                                        color: !activeFilterCategory ? 'var(--v2-brand)' : '#334155',
                                        fontSize: 12.5,
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                    }}
                                >
                                    All Appliances
                                </button>
                                {filterCategories.map(cat => {
                                    const active = activeFilterCategory?.slug === cat.slug;
                                    return (
                                        <button
                                            key={cat.slug}
                                            type="button"
                                            onClick={() => {
                                                setCategoryParamState(cat.slug);
                                                setSelectedSubcategory(null);
                                                setUrlHashServiceParam(null);
                                                setUrlServiceParam(null);
                                                setDismissedQueryService(null);
                                                setEffectiveHighlightId(null);
                                                updateUrl({ category: cat.slug, type: null, service: null, highlight: null }, 'replace');
                                            }}
                                            style={{
                                                padding: '7px 14px',
                                                borderRadius: 999,
                                                border: active ? '1.5px solid var(--v2-brand)' : '1px solid #e2e8f0',
                                                backgroundColor: active ? 'var(--v2-brand-tint)' : 'var(--v2-surface)',
                                                color: active ? 'var(--v2-brand)' : '#334155',
                                                fontSize: 12.5,
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            {cat.shortLabel || cat.name}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* ══════════════ 3. HORIZONTAL SCROLLING SERVICES CAROUSEL / DESKTOP GRID ══════════════ */}
                    {servicesSection.enabled !== false && (
                            <section
                                id="v2-services-section"
                                ref={servicesSectionRef}
                                className={justSelectedPulse ? 'v2-services-pulse' : undefined}
                                style={{ marginBottom: 28, scrollMarginTop: 84, borderRadius: 14, transition: 'box-shadow 0.25s ease' }}
                            >
                                <div style={{ marginBottom: 12 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                                        <div>
                                            <h2 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: '0 0 2px 0' }}>
                                                {servicesSection.title || 'Select a Service'}
                                            </h2>
                                            {servicesSection.subtitle && (
                                                <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>
                                                    {servicesSection.subtitle}
                                                </p>
                                            )}
                                        </div>

                                        {selectedSubcategory && (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                                <span style={{
                                                    fontSize: 12,
                                                    fontWeight: 700,
                                                    color: 'var(--v2-brand)',
                                                    backgroundColor: 'var(--v2-brand-tint)',
                                                    padding: '4px 10px',
                                                    borderRadius: 8,
                                                    border: '1px solid var(--v2-brand-border-strong)',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: 4
                                                }}>
                                                    ✓ {activeSubcategories.find(s => s.slug === selectedSubcategory)?.name || selectedSubcategory}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleSelectSubcategory(null)}
                                                    style={{
                                                        fontSize: 11.5,
                                                        fontWeight: 600,
                                                        color: '#64748b',
                                                        background: '#f1f5f9',
                                                        border: 'none',
                                                        borderRadius: 6,
                                                        padding: '4px 8px',
                                                        cursor: 'pointer'
                                                    }}
                                                >
                                                    Clear
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {displayedServices.length === 0 ? (
                                    <div style={{
                                        padding: '32px 20px',
                                        borderRadius: 14,
                                        backgroundColor: '#f8fafc',
                                        border: '1px dashed #cbd5e1',
                                        textAlign: 'center',
                                        color: '#64748b'
                                    }}>
                                        <Wrench size={32} color="#94a3b8" style={{ marginBottom: 8 }} />
                                        <div style={{ fontWeight: 700, fontSize: 15, color: '#0f172a' }}>
                                            No services found for {activeSubcategories.find(s => s.slug === selectedSubcategory)?.name || 'this appliance type'} yet
                                        </div>
                                        <div style={{ fontSize: 13, marginTop: 4, color: '#64748b' }}>
                                            Please select another appliance type above or contact our support team.
                                        </div>
                                    </div>
                                ) : (
                                    <div style={{ position: 'relative' }}>
                                        {/* Scroll Left Button */}
                                        {canScrollLeft && (
                                            <button
                                                type="button"
                                                onClick={() => scrollServices('left')}
                                                className="v2-cat-desktop-hide-arrow"
                                                style={{
                                                    position: 'absolute',
                                                    left: -14,
                                                    top: '42%',
                                                    transform: 'translateY(-50%)',
                                                    width: 32,
                                                    height: 32,
                                                    borderRadius: '50%',
                                                    backgroundColor: '#ffffff',
                                                    boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                                                    border: '1px solid #e2e8f0',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    cursor: 'pointer',
                                                    zIndex: 10,
                                                    color: '#0f172a'
                                                }}
                                                aria-label="Scroll services left"
                                            >
                                                <ChevronLeft size={18} />
                                            </button>
                                        )}

                                        {/* Track */}
                                        <div
                                            ref={servicesScrollRef}
                                            className="v2-cat-services-track"
                                            style={{
                                                display: 'flex',
                                                gap: 12,
                                                overflowX: 'auto',
                                                scrollSnapType: 'x mandatory',
                                                paddingBottom: 8,
                                                paddingTop: 4,
                                                paddingLeft: 2,
                                                paddingRight: 2,
                                                scrollbarWidth: 'none',
                                                msOverflowStyle: 'none',
                                                WebkitOverflowScrolling: 'touch'
                                            }}
                                        >
                                            {displayedServices.map(service => {
                                                const qty = getItemQty(service.id);
                                                const isHighlighted = effectiveHighlightId && String(service.id) === String(effectiveHighlightId);
                                                const serviceImg = service.web_details?.thumbnail_image || service.image || service.images?.[0] || category?.icon || '/images/services/ac_3d.png';

                                                return (
                                                    <div
                                                        key={service.id}
                                                        id={`svc-${service.id}`}
                                                        className="v2-cat-service-card"
                                                        style={{
                                                            flex: '0 0 160px',
                                                            width: 160,
                                                            minWidth: 160,
                                                            flexShrink: 0,
                                                            scrollSnapAlign: 'start',
                                                            display: 'flex',
                                                            flexDirection: 'column',
                                                            justifyContent: 'space-between',
                                                            padding: 10,
                                                            borderRadius: 12,
                                                            border: isHighlighted ? '2px solid var(--v2-brand)' : '1px solid #e2e8f0',
                                                            backgroundColor: isHighlighted ? 'var(--v2-brand-tint)' : 'var(--v2-surface)',
                                                            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                                                            transition: 'all 0.15s ease'
                                                        }}
                                                    >
                                                        {/* Top: Image & Info (clickable for detail modal) */}
                                                        <div
                                                            onClick={() => handleOpenServiceModal(service)}
                                                            style={{ cursor: 'pointer' }}
                                                        >
                                                            <div
                                                                className="v2-img-shimmer"
                                                                style={{
                                                                    width: '100%',
                                                                    aspectRatio: '1 / 1',
                                                                    borderRadius: 8,
                                                                    overflow: 'hidden',
                                                                    marginBottom: 8,
                                                                    position: 'relative'
                                                                }}
                                                            >
                                                                <img
                                                                    src={serviceImg}
                                                                    alt={service.name}
                                                                    loading="lazy"
                                                                    decoding="async"
                                                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                                    onError={(e) => { e.currentTarget.src = category?.icon || '/images/services/ac_3d.png'; }}
                                                                />
                                                            </div>

                                                            <h3 style={{
                                                                fontSize: 12.5,
                                                                fontWeight: 700,
                                                                color: '#0f172a',
                                                                lineHeight: 1.25,
                                                                margin: '0 0 4px 0',
                                                                minHeight: 32,
                                                                display: '-webkit-box',
                                                                WebkitLineClamp: 2,
                                                                WebkitBoxOrient: 'vertical',
                                                                overflow: 'hidden'
                                                            }}>
                                                                {service.name}
                                                            </h3>

                                                            <div style={{
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                gap: 3,
                                                                fontSize: 11,
                                                                color: '#64748b',
                                                                marginBottom: 6
                                                            }}>
                                                                <span style={{ fontWeight: 700, color: '#0f172a' }}>★ 4.8</span>
                                                                <span>(20K)</span>
                                                            </div>

                                                            {(service.description || service.web_details?.description) && (
                                                                <p style={{
                                                                    fontSize: 11,
                                                                    color: '#64748b',
                                                                    margin: '0 0 6px 0',
                                                                    lineHeight: 1.35,
                                                                    display: '-webkit-box',
                                                                    WebkitLineClamp: 2,
                                                                    WebkitBoxOrient: 'vertical',
                                                                    overflow: 'hidden'
                                                                }}>
                                                                    {service.description || service.web_details?.description}
                                                                </p>
                                                            )}
                                                        </div>

                                                        {/* Bottom: Price + ADD button */}
                                                        <div style={{
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'space-between',
                                                            marginTop: 4,
                                                            paddingTop: 6,
                                                            borderTop: '1px solid #f1f5f9'
                                                        }}>
                                                            <div>
                                                                <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>
                                                                    {formatPrice(service.price || service.sale_price || service.selling_price || 299)}
                                                                </div>
                                                                <div style={{ fontSize: 10, fontWeight: 500, color: '#64748b', lineHeight: 1.2, marginTop: 1 }}>
                                                                    Pay on Visit
                                                                </div>
                                                            </div>

                                                            {qty === 0 ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        const selectedSubObj = activeSubcategories.find(s => s.slug === selectedSubcategory);
                                                                        addItem({
                                                                            ...service,
                                                                            selectedApplianceType: selectedSubObj?.name || service.subcategory || '',
                                                                            selectedApplianceTypeSlug: selectedSubObj?.slug || selectedSubcategory || '',
                                                                        });
                                                                        if (typeof window !== 'undefined') {
                                                                            if (window.innerWidth < 960) {
                                                                                setCartOpen(true);
                                                                            } else {
                                                                                setDesktopAddedToast({ name: service.name });
                                                                                if (desktopToastTimerRef.current) clearTimeout(desktopToastTimerRef.current);
                                                                                desktopToastTimerRef.current = setTimeout(() => {
                                                                                    setDesktopAddedToast(null);
                                                                                }, 6500);
                                                                            }
                                                                        }
                                                                    }}
                                                                    style={{
                                                                        padding: '4px 12px',
                                                                        borderRadius: 6,
                                                                        backgroundColor: 'var(--v2-surface)',
                                                                        border: '1px solid var(--v2-brand-border)',
                                                                        color: 'var(--v2-brand)',
                                                                        fontSize: 12,
                                                                        fontWeight: 700,
                                                                        cursor: 'pointer',
                                                                        boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                                                                        transition: 'all 0.15s ease'
                                                                    }}
                                                                >
                                                                    Add
                                                                </button>
                                                            ) : (
                                                                <div style={{
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: 4,
                                                                    backgroundColor: 'var(--v2-brand-tint)',
                                                                    borderRadius: 6,
                                                                    border: '1px solid var(--v2-brand-border-strong)',
                                                                    padding: '2px 4px'
                                                                }}>
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => { e.stopPropagation(); decrementItem(service.id); }}
                                                                        style={{
                                                                            width: 18,
                                                                            height: 18,
                                                                            border: 'none',
                                                                            background: 'transparent',
                                                                            color: 'var(--v2-brand)',
                                                                            cursor: 'pointer',
                                                                            display: 'flex',
                                                                            alignItems: 'center',
                                                                            justifyContent: 'center',
                                                                            padding: 0
                                                                        }}
                                                                    >
                                                                        <Minus size={11} />
                                                                    </button>
                                                                    <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--v2-brand)', minWidth: 12, textAlign: 'center' }}>
                                                                        {qty}
                                                                    </span>
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => { e.stopPropagation(); incrementItem(service.id); }}
                                                                        style={{
                                                                            width: 18,
                                                                            height: 18,
                                                                            border: 'none',
                                                                            background: 'transparent',
                                                                            color: 'var(--v2-brand)',
                                                                            cursor: 'pointer',
                                                                            display: 'flex',
                                                                            alignItems: 'center',
                                                                            justifyContent: 'center',
                                                                            padding: 0
                                                                        }}
                                                                    >
                                                                        <Plus size={11} />
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>

                                        {/* Scroll Right Button */}
                                        {canScrollRight && (
                                            <button
                                                type="button"
                                                onClick={() => scrollServices('right')}
                                                className="v2-cat-desktop-hide-arrow"
                                                style={{
                                                    position: 'absolute',
                                                    right: -14,
                                                    top: '42%',
                                                    transform: 'translateY(-50%)',
                                                    width: 32,
                                                    height: 32,
                                                    borderRadius: '50%',
                                                    backgroundColor: '#ffffff',
                                                    boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                                                    border: '1px solid #e2e8f0',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    cursor: 'pointer',
                                                    zIndex: 10,
                                                    color: '#0f172a'
                                                }}
                                                aria-label="Scroll services right"
                                            >
                                                <ChevronRight size={18} />
                                            </button>
                                        )}
                                    </div>
                                )}
                            </section>
                        )}

                        {/* ══════════════ 4. "NOT SURE WHAT'S WRONG?" CALL & WHATSAPP ASSIST STRIP ══════════════ */}
                        <div className="v2-cat-services-assist">
                            <CallAssistStrip config={callAssist} />
                            <QuickCallbackStrip
                                category={activeFilterCategory || category}
                                subcategoryName={selectedSubcategoryObj?.name || ''}
                                lowestPrice={lowestDisplayedPrice}
                            />
                        </div>
                </div>
            </div>

                    {/* ══════════════ RIGHT COLUMN: DESKTOP STICKY SIDEBAR (CART + PROMISE) ══════════════ */}
                    <aside className="v2-subcat-desktop-sidebar">
                        <div style={{ position: 'sticky', top: 90, display: 'flex', flexDirection: 'column', gap: 16 }}>
                            {/* Live Cart Summary Box */}
                            <div style={{
                                padding: 20,
                                borderRadius: 16,
                                backgroundColor: '#ffffff',
                                border: '1px solid #e2e8f0',
                                boxShadow: '0 4px 20px rgba(0,0,0,0.06)'
                            }}>
                                <h3 style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: '0 0 14px 0' }}>
                                    Your Cart
                                </h3>
                                <CartSummaryBody />
                            </div>

                            {/* Sorted Promise Card */}
                            <div style={{
                                padding: 18,
                                borderRadius: 16,
                                backgroundColor: '#f8fafc',
                                border: '1px solid #e2e8f0'
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <ShieldCheck size={18} color="var(--v2-brand)" />
                                        <strong style={{ fontSize: 14, color: '#0f172a' }}>
                                            {desktopStickyPromise.title || 'Sorted Promise'}
                                        </strong>
                                    </div>
                                    <span style={{ fontSize: 9.5, fontWeight: 800, color: '#10b981', backgroundColor: '#dcfce7', padding: '2px 6px', borderRadius: 4 }}>
                                        {desktopStickyPromise.badgeText || 'QUALITY ASSURED'}
                                    </span>
                                </div>

                                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: '#475569', lineHeight: 1.6 }}>
                                    {(desktopStickyPromise.points || [
                                        'Verified Professionals',
                                        'Hassle Free Booking',
                                        'Transparent Pricing'
                                    ]).map((pt, i) => (
                                        <li key={i}>{pt}</li>
                                    ))}
                                </ul>
                            </div>
                        </div>
                    </aside>
            </div>

            {/* ══════════════ MODULAR CATEGORY SECTIONS (ADMIN CONFIGURABLE) ══════════════ */}
            {(() => {
                const customSections = Array.isArray(pageConfig?.sections)
                    ? pageConfig.sections.filter(s => s && s.enabled !== false)
                    : [];
                const combinedSectionServices = Array.isArray(pageConfig?.extraSectionServices) && pageConfig.extraSectionServices.length > 0
                    ? [...services, ...pageConfig.extraSectionServices]
                    : services;
                const blockOrder = sanitizeCategoryBlockOrder(pageConfig?.blockOrder);
                const hasAnyModular =
                    customSections.length > 0 ||
                    pageConfig?.whyChooseUs?.enabled === true ||
                    pageConfig?.process?.showOnCategory === true ||
                    pageConfig?.coverPromise?.showOnCategory === true ||
                    pageConfig?.trustedReviews?.enabled === true ||
                    pageConfig?.servingAreas?.enabled === true ||
                    pageConfig?.faqs?.enabled === true;

                if (!hasAnyModular) return null;

                const renderBlock = (blockKey) => {
                    switch (blockKey) {
                        case 'sections':
                            return customSections.length > 0 ? (
                                <HomepageSections
                                    key="cat-custom-sections"
                                    sections={customSections}
                                    services={combinedSectionServices}
                                />
                            ) : null;
                        case 'whyChooseUs':
                            return pageConfig?.whyChooseUs?.enabled === true ? (
                                <V2WhyChooseUsSection
                                    key="cat-why-choose-us"
                                    config={pageConfig.whyChooseUs}
                                />
                            ) : null;
                        case 'process':
                            return pageConfig?.process?.showOnCategory === true ? (
                                <V2CategoryProcessSection
                                    key="cat-process"
                                    process={pageConfig.process}
                                />
                            ) : null;
                        case 'coverPromise':
                            return pageConfig?.coverPromise?.showOnCategory === true ? (
                                <V2CategoryCoverPromiseSection
                                    key="cat-cover-promise"
                                    coverPromise={pageConfig.coverPromise}
                                />
                            ) : null;
                        case 'trustedReviews':
                            return pageConfig?.trustedReviews?.enabled === true ? (
                                <TrustedInMumbaiSection
                                    key="cat-trusted-reviews"
                                    config={pageConfig.trustedReviews}
                                    reviews={pageConfig.trustedReviews.resolvedReviews}
                                />
                            ) : null;
                        case 'servingAreas':
                            return pageConfig?.servingAreas?.enabled === true ? (
                                <ServingAcrossMumbaiSection
                                    key="cat-serving-areas"
                                    config={pageConfig.servingAreas}
                                />
                            ) : null;
                        case 'faqs':
                            return pageConfig?.faqs?.enabled === true ? (
                                <HomepageFaqSection
                                    key="cat-faqs"
                                    config={pageConfig.faqs}
                                />
                            ) : null;
                        default:
                            return null;
                    }
                };

                return (
                    <div className="v2-cat-modular-stack" style={{ paddingTop: 4, paddingBottom: 16 }}>
                        <HomepageSectionDeepLinkHandler
                            sections={customSections}
                            trustedReviews={pageConfig?.trustedReviews}
                            servingAreas={pageConfig?.servingAreas}
                            homepageFaqs={pageConfig?.faqs}
                            whyChooseUs={pageConfig?.whyChooseUs}
                        />
                        {blockOrder.map(renderBlock)}
                    </div>
                );
            })()}

            {/* ══════════════ DESKTOP POST-ADD CHECKOUT NUDGE (>= 960px) ══════════════ */}
            {desktopAddedToast && totals.totalCount > 0 && (
                <div className="v2-desktop-cart-toast" role="status" aria-live="polite">
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: '#34d399' }}>
                            ✓ Added {desktopAddedToast.name}
                        </div>
                        <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 2 }}>
                            {totals.totalCount} {totals.totalCount === 1 ? 'service' : 'services'} in cart · {formatINR(totals.grandTotal)} (Payable at visit)
                        </div>
                    </div>
                    <Link
                        href="/checkout"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '8px 14px',
                            borderRadius: 10,
                            backgroundColor: 'var(--v2-brand)',
                            color: '#ffffff',
                            fontSize: 12.5,
                            fontWeight: 700,
                            textDecoration: 'none',
                            whiteSpace: 'nowrap',
                            flexShrink: 0,
                        }}
                    >
                        <span>Proceed to Checkout</span>
                        <ArrowRight size={14} />
                    </Link>
                </div>
            )}

            {/* ══════════════ SERVICE DETAIL POPUP MODAL ══════════════ */}
            {selectedServiceModal && (() => {
                const selectedSubObj = activeSubcategories.find(s => s.slug === selectedSubcategory);
                return (
                    <WebServiceModal
                        service={selectedServiceModal}
                        category={activeFilterCategory || category}
                        selectedApplianceType={selectedSubObj?.name || selectedServiceModal.subcategory || ''}
                        selectedApplianceTypeSlug={selectedSubObj?.slug || selectedSubcategory || ''}
                        callAssist={callAssist}
                        onClose={handleCloseServiceModal}
                    />
                );
            })()}
        </div>
    );
}
