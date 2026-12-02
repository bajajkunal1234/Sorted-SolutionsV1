'use client';

import { useState, Suspense } from 'react';
import Link from 'next/link';
import { ShieldCheck, Sparkles, Wrench, FileText } from 'lucide-react';
import { V2_CATEGORIES } from '@/lib/v2/catalogConfig';
import ServiceSearchBox from './ServiceSearchBox';
import ServiceCard from './ServiceCard';
import HeroCarousel from './HeroCarousel';
import HeroTopHeaderBar from './HeroTopHeaderBar';
import SlidingThumbnail from './SlidingThumbnail';
import HomepageSections, { HomepageSectionDeepLinkHandler } from './HomepageSections';
import CallAssistStrip from './CallAssistStrip';
import { TrustedInMumbaiSection, ServingAcrossMumbaiSection, HomepageFaqSection } from './TrustedAndAreasSections';
import V2LocationSeoSection from './V2LocationSeoSection';

export default function V2HomeClient({ services = [], categories = [], initialLogos = null, initialHeroSlides = null, homepageSections = [], callAssist = null, trustedReviews = null, liveReviews = null, servingAreas = null, homepageFaqs = null, locationContext = null }) {
    const activeCategories = Array.isArray(categories) && categories.length > 0
        ? categories
        : V2_CATEGORIES;

    const popularServices = services.slice(0, 6);

    return (
        <div>
            <Suspense fallback={null}>
                <HomepageSectionDeepLinkHandler
                    sections={homepageSections}
                    trustedReviews={trustedReviews}
                    servingAreas={servingAreas}
                    homepageFaqs={homepageFaqs}
                />
            </Suspense>
            {/* ── Top Band: Full-bleed Stack on Mobile | 2 Equal Columns on Desktop (UC Style) ── */}
            <div className="v2-home-top-band">
                {/* ── Hero Carousel ── */}
                <section className="v2-hero-wrap">
                    <HeroCarousel
                        initialSlides={initialHeroSlides}
                        floatingHeader={
                            <>
                                {/* Top Floating Row: Brand Logo (Left) | Location Selector + Floating Call Pill (Right) */}
                                <HeroTopHeaderBar
                                    initialLogos={initialLogos}
                                    phoneNumber={callAssist?.phoneNumber}
                                    showBackButton={Boolean(locationContext)}
                                    backHref="/"
                                    backTitle="Back to Home"
                                />

                                {/* Floating Search Bar */}
                                <div className="v2-hero-floating-search">
                                    <ServiceSearchBox variant="mobile-hero" placeholder="Search for a service" />
                                </div>
                            </>
                        }
                    />
                </section>

                {/* ── Category Grid (4x2 inside bordered Left Card on Desktop, full sheet on Mobile) ── */}
                <section className="v2-surface-sheet">
                    <div className="v2-container">
                        <div className="v2-section-head">
                            {locationContext?.name ? (
                                <h1 style={{ fontSize: 'inherit', fontWeight: 'inherit', margin: 0 }}>
                                    Appliance Services in {locationContext.name}
                                </h1>
                            ) : (
                                <h2>Appliance Services</h2>
                            )}
                            <Link
                                href="/services"
                                style={{ fontSize: 13, fontWeight: 700, color: '#6338f5', textDecoration: 'none' }}
                            >
                                Explore all →
                            </Link>
                        </div>

                        <div className="v2-cat-grid">
                            {activeCategories.map(cat => {
                                const hasLocServicePage = Boolean(
                                    locationContext?.slug &&
                                    Array.isArray(locationContext.activeServiceSlugs) &&
                                    locationContext.activeServiceSlugs.includes(cat.slug)
                                );
                                const tileHref = hasLocServicePage
                                    ? `/location/${locationContext.slug}/${cat.slug}`
                                    : `/services/${cat.slug}`;

                                return (
                                <Link
                                    key={cat.slug}
                                    href={tileHref}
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
                                );
                            })}

                            {/* 2 Utility Tiles to complete balanced 4x2 grid */}
                            <Link href="/customer?tab=plans" className="v2-cat-tile">
                                <div className="v2-cat-icon-box" style={{ background: '#f5f3ff' }}>
                                    <ShieldCheck size={32} color="#6338f5" />
                                </div>
                                <span className="v2-cat-label">AMC & Care Plans</span>
                            </Link>

                            <Link href="/customer" className="v2-cat-tile">
                                <div className="v2-cat-icon-box" style={{ background: '#f8fafc' }}>
                                    <FileText size={32} color="#0f172a" />
                                </div>
                                <span className="v2-cat-label">My Bookings & Bills</span>
                            </Link>
                        </div>
                    </div>
                </section>

                {/* ── "Not sure what's wrong?" Call & WhatsApp Strip (Top Placement / Desktop Right Column below Hero) ── */}
                {(!callAssist || callAssist.position !== 'after_sections') && (
                    <div className="v2-home-top-assist">
                        <CallAssistStrip config={callAssist} />
                    </div>
                )}
            </div>

            {/* ── Admin-Designed Homepage Sections OR Default Most Booked Fallback ── */}
            {Array.isArray(homepageSections) && homepageSections.length > 0 ? (
                <HomepageSections sections={homepageSections} services={services} />
            ) : (
                <section style={{ padding: '24px 0' }}>
                    <div className="v2-container">
                        <div className="v2-section-head">
                            <h2>Most Booked Packages</h2>
                            <Link
                                href="/services"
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
                                            href={`/services/${cat.slug}`}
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

            {/* ── Localized Mumbai SEO Areas, FAQs & Nearby Locations (on /location/[loc]) ── */}
            <V2LocationSeoSection locationContext={locationContext} />

            {/* ── Trusted in Mumbai (Reviews Carousel) ── */}
            <TrustedInMumbaiSection config={trustedReviews} reviews={liveReviews} />

            {/* ── Serving Across Mumbai (Non-Clickable SEO Area Pills) ── */}
            <ServingAcrossMumbaiSection config={servingAreas} />

            {/* ── Homepage FAQs Section ── */}
            <HomepageFaqSection config={homepageFaqs} />
        </div>
    );
}
