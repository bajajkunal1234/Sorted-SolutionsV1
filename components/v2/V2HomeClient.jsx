'use client';

import { useState } from 'react';
import Link from 'next/link';
import { MapPin, ChevronDown, ShieldCheck, Sparkles, Wrench, FileText, Phone } from 'lucide-react';
import { V2_CATEGORIES } from '@/lib/v2/catalogConfig';
import { useV2Cart } from './CartContext';
import ServiceSearchBox from './ServiceSearchBox';
import ServiceCard from './ServiceCard';
import HeroCarousel from './HeroCarousel';
import SlidingThumbnail from './SlidingThumbnail';
import HomepageSections from './HomepageSections';
import CallAssistStrip from './CallAssistStrip';
import { TrustedInMumbaiSection, ServingAcrossMumbaiSection } from './TrustedAndAreasSections';

export default function V2HomeClient({ services = [], categories = [], initialLogos = null, initialHeroSlides = null, homepageSections = [], callAssist = null, trustedReviews = null, liveReviews = null, servingAreas = null }) {
    const { location, setLocationModalOpen, brandLogos } = useV2Cart();

    const activeCategories = Array.isArray(categories) && categories.length > 0
        ? categories
        : V2_CATEGORIES;

    const effectiveLogos = brandLogos || initialLogos;
    const heroDarkLogo = effectiveLogos?.darkModeLogo || effectiveLogos?.dayModeLogo || '/images/logos/logo-dark.png';

    const primaryAddressTitle = location.flat && location.building
        ? `${location.flat}, ${location.building}`
        : (location.locality || 'Select Locality');

    const cleanCallTel = (callAssist?.phoneNumber || '+918928895590').replace(/[^+\d]/g, '');

    const popularServices = services.slice(0, 6);

    return (
        <div>
            {/* ── Urban Company Style Full-Bleed Hero with Floating Controls ── */}
            <section className="v2-hero-wrap">
                <HeroCarousel
                    initialSlides={initialHeroSlides}
                    floatingHeader={
                        <>
                            {/* Top Floating Row: Brand Logo (Left) | Location Selector + Floating Call Pill (Right) */}
                            <div className="v2-hero-top-meta">
                                <div className="v2-hero-top-brand-loc">
                                    <Link
                                        href="/v2"
                                        aria-label={effectiveLogos?.altText || 'Sorted Solutions'}
                                        className="v2-hero-floating-logo"
                                    >
                                        <img
                                            src={heroDarkLogo}
                                            alt={effectiveLogos?.altText || 'Sorted Solutions'}
                                            suppressHydrationWarning
                                            onError={(e) => {
                                                if (effectiveLogos?.dayModeLogo && e.currentTarget.src !== effectiveLogos.dayModeLogo) {
                                                    e.currentTarget.src = effectiveLogos.dayModeLogo;
                                                } else {
                                                    e.currentTarget.src = '/images/logos/logo-dark.png';
                                                }
                                            }}
                                        />
                                    </Link>

                                    <span className="v2-hero-top-divider" aria-hidden="true" />

                                    <button
                                        type="button"
                                        className="v2-mobile-loc-btn"
                                        onClick={() => setLocationModalOpen(true)}
                                        suppressHydrationWarning
                                    >
                                        <span className="v2-mobile-loc-left">
                                            <MapPin size={15} style={{ flexShrink: 0, color: '#ffffff' }} />
                                            <span className="v2-mobile-loc-title" suppressHydrationWarning>
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {primaryAddressTitle}
                                                </span>
                                                <ChevronDown size={13} style={{ flexShrink: 0, opacity: 0.9 }} />
                                            </span>
                                        </span>
                                    </button>
                                </div>

                                <a
                                    href={`tel:${cleanCallTel}`}
                                    aria-label="Call Sorted Solutions"
                                    className="v2-hero-header-call-btn"
                                    onClick={() => {
                                        if (typeof window !== 'undefined') {
                                            window.dataLayer = window.dataLayer || [];
                                            window.dataLayer.push({ event: 'custom_call_click' });
                                        }
                                    }}
                                >
                                    <Phone size={13} fill="currentColor" strokeWidth={2.2} />
                                    <span>Call</span>
                                </a>
                            </div>

                            {/* Floating Search Bar */}
                            <div className="v2-hero-floating-search">
                                <ServiceSearchBox variant="mobile-hero" placeholder="Search for a service" />
                            </div>
                        </>
                    }
                />
            </section>

            {/* ── White 4-Col (Mobile) / 6-Col (Desktop) Category Grid ── */}
            <section className="v2-surface-sheet">
                <div className="v2-container">
                    <div className="v2-section-head">
                        <h2>Appliance Services</h2>
                        <Link
                            href="/v2/services"
                            style={{ fontSize: 13, fontWeight: 700, color: '#6338f5', textDecoration: 'none' }}
                        >
                            Explore all →
                        </Link>
                    </div>

                    <div className="v2-cat-grid">
                        {activeCategories.map(cat => (
                            <Link
                                key={cat.slug}
                                href={`/v2/services/${cat.slug}`}
                                prefetch={true}
                                className="v2-cat-tile"
                                style={{
                                    textDecoration: 'none',
                                    color: 'inherit',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    textAlign: 'center',
                                    padding: 0,
                                    fontFamily: 'inherit'
                                }}
                            >
                                <div className="v2-cat-icon-box" style={{ background: cat.accent, overflow: 'hidden', position: 'relative' }}>
                                    <SlidingThumbnail
                                        slides={cat.thumbnailSlides}
                                        fallbackUrl={cat.icon}
                                        alt={cat.name}
                                        interval={cat.thumbnailInterval || 3500}
                                        directionCycle={
                                            cat.thumbnailDirection === 'vertical'
                                                ? ['from-top', 'from-bottom']
                                                : cat.thumbnailDirection === 'horizontal'
                                                ? ['from-right', 'from-left']
                                                : ['from-top', 'from-right', 'from-bottom', 'from-left']
                                        }
                                        width="100%"
                                        height="100%"
                                        objectFit="contain"
                                    />
                                </div>
                                <span className="v2-cat-label">{cat.mobileLabel || cat.name}</span>
                            </Link>
                        ))}

                        {/* 2 Utility Tiles to complete balanced 4x2 mobile grid */}
                        <Link href="/v2/customer?tab=plans" className="v2-cat-tile">
                            <div className="v2-cat-icon-box" style={{ background: '#f5f3ff' }}>
                                <ShieldCheck size={32} color="#6338f5" />
                            </div>
                            <span className="v2-cat-label">AMC & Care Plans</span>
                        </Link>

                        <Link href="/v2/customer" className="v2-cat-tile">
                            <div className="v2-cat-icon-box" style={{ background: '#f8fafc' }}>
                                <FileText size={32} color="#0f172a" />
                            </div>
                            <span className="v2-cat-label">My Bookings & Bills</span>
                        </Link>
                    </div>
                </div>
            </section>

            {/* ── "Not sure what's wrong?" Call & WhatsApp Strip (Top Placement) ── */}
            {(!callAssist || callAssist.position !== 'after_sections') && (
                <CallAssistStrip config={callAssist} />
            )}

            {/* ── Admin-Designed Homepage Sections OR Default Most Booked Fallback ── */}
            {Array.isArray(homepageSections) && homepageSections.length > 0 ? (
                <HomepageSections sections={homepageSections} services={services} />
            ) : (
                <section style={{ padding: '24px 0' }}>
                    <div className="v2-container">
                        <div className="v2-section-head">
                            <h2>Most Booked Packages</h2>
                            <Link
                                href="/v2/services"
                                style={{ fontSize: 13, fontWeight: 700, color: '#6338f5', textDecoration: 'none' }}
                            >
                                View catalog
                            </Link>
                        </div>

                        {popularServices.length > 0 ? (
                            <div
                                style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
                                    gap: 14,
                                }}
                            >
                                {popularServices.map(svc => (
                                    <ServiceCard key={svc.id} service={svc} />
                                ))}
                            </div>
                        ) : (
                            <div
                                className="v2-card"
                                style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 10,
                                    background: '#fff',
                                    borderColor: '#ddd6fe',
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                    <div
                                        style={{
                                            width: 40,
                                            height: 40,
                                            borderRadius: 10,
                                            background: '#f5f3ff',
                                            color: '#6338f5',
                                            display: 'grid',
                                            placeItems: 'center',
                                            flexShrink: 0,
                                        }}
                                    >
                                        <Sparkles size={20} />
                                    </div>
                                    <div>
                                        <strong style={{ display: 'block', fontSize: 15 }}>
                                            Storefront Ready for Web Services
                                        </strong>
                                        <span style={{ fontSize: 13, color: '#64748b' }}>
                                            No items are marked <code>subtype = &apos;web&apos;</code> in Admin Inventory yet, so internal technician pricing stays hidden.
                                        </span>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 4 }}>
                                    {V2_CATEGORIES.map(cat => (
                                        <Link
                                            key={cat.slug}
                                            href={`/v2/services/${cat.slug}`}
                                            className="v2-cat-pill"
                                        >
                                            <Wrench size={13} />
                                            {cat.name}
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </section>
            )}

            {/* ── "Not sure what's wrong?" Call & WhatsApp Strip (Bottom Placement) ── */}
            {(callAssist?.position === 'after_sections' || callAssist?.position === 'both') && (
                <CallAssistStrip config={callAssist} />
            )}

            {/* ── Trusted in Mumbai (Reviews Carousel) ── */}
            <TrustedInMumbaiSection config={trustedReviews} reviews={liveReviews} />

            {/* ── Serving Across Mumbai (Non-Clickable SEO Area Pills) ── */}
            <ServingAcrossMumbaiSection config={servingAreas} />
        </div>
    );
}
