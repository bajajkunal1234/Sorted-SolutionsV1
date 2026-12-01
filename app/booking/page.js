import { Suspense } from 'react';
import '@/app/v2/v2.css';
import V2Shell from '@/components/v2/V2Shell';
import CategoryStorefront from '@/components/v2/CategoryStorefront';
import BookingWizard from '@/components/booking/BookingWizard';
import ServiceSchema from '@/components/services/ServiceSchema';
import {
    fetchPublishedWebServices,
    fetchHeroSlidesConfig,
    fetchHomepageCallAssistConfig
} from '@/lib/v2/serverCatalog';
import { cachedFetchQuickBookingData } from '@/lib/data/quickBookingData';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Book Appliance Repair Service in Mumbai | Sorted Solutions',
    description:
        'Book certified AC, Washing Machine, Refrigerator, Microwave/Oven, Water Purifier & Gas Hob repair in Mumbai with upfront GST pricing and 30-day warranty.',
    alternates: { canonical: '/booking' },
};

export default async function BookingPage({ searchParams }) {
    // Support legacy numeric quick-booking deep links (e.g. /booking?category=1&issue=2)
    const isLegacyNumericWizard = Boolean(
        searchParams?.category && /^\d+$/.test(String(searchParams.category).trim())
    );

    const [catalogData, heroSlides, callAssist] = await Promise.all([
        fetchPublishedWebServices().catch(err => {
            console.error('[BookingPage] failed to fetch web services:', err?.message);
            return { services: [], categories: [], categoryCounts: {}, logos: null };
        }),
        fetchHeroSlidesConfig().catch(() => null),
        fetchHomepageCallAssistConfig().catch(() => null),
    ]);

    const logos = catalogData.logos || null;
    const callPhone = callAssist?.phoneNumber || null;

    if (isLegacyNumericWizard) {
        let initialMetadata = null;
        try {
            const bookingData = await cachedFetchQuickBookingData();
            if (bookingData?.categories) {
                const cats = bookingData.categories || [];
                const subs = cats.flatMap(c => c.subcategories || []);
                const issues = subs.flatMap(s => s.issues || []);
                initialMetadata = { categories: cats, subcategories: subs, issues };
            }
        } catch (e) {
            console.error('Failed to pre-fetch quick booking data for /booking:', e);
        }

        return (
            <V2Shell initialLogos={logos} initialCallPhone={callPhone}>
                <div
                    style={{
                        backgroundColor: '#f6f7fb',
                        padding: '28px 16px 72px',
                        '--bg-primary': '#f8fafc',
                        '--bg-secondary': '#f1f5f9',
                        '--bg-elevated': '#ffffff',
                        '--bg-card': '#ffffff',
                        '--border-primary': '#e2e8f0',
                        '--border-secondary': '#cbd5e1',
                        '--text-primary': '#0f172a',
                        '--text-secondary': '#475569',
                        '--text-tertiary': '#64748b',
                        '--color-primary': '#6338f5',
                    }}
                >
                    <div style={{ maxWidth: 800, margin: '0 auto' }}>
                        <Suspense fallback={<div style={{ textAlign: 'center', padding: 48, color: '#475569' }}>Loading booking details...</div>}>
                            <BookingWizard initialMetadata={initialMetadata} />
                        </Suspense>
                    </div>
                </div>
            </V2Shell>
        );
    }

    const activeSlides = Array.isArray(heroSlides) && heroSlides.length > 0
        ? heroSlides.map((s, idx) => ({
            id: s.id || `slide-${idx + 1}`,
            mediaType: s.mediaType || 'image',
            mediaUrl: s.mediaUrl,
            desktopMediaType: s.desktopMediaType || 'image',
            desktopMediaUrl: s.desktopMediaUrl || '',
            title: s.title || '',
            active: s.active !== false,
        }))
        : undefined;

    const bookingPageConfig = {
        hero: {
            enabled: true,
            title: 'Quick Book Appliance Repair',
            rating: '4.86',
            reviewsCount: '85K',
            rateCardBadge: 'sorted cover',
            rateCardText: 'Upfront GST pricing & 30-day warranty',
            ...(activeSlides ? { slides: activeSlides } : {}),
        },
        servicesSection: {
            enabled: true,
            title: 'Select a Service to Book',
            subtitle: 'Live rates from our catalog — add services and pick your visit slot in checkout',
        },
        applianceType: { enabled: true },
        desktopStickyPromise: {
            title: 'Sorted Promise',
            badgeText: 'QUALITY ASSURED',
            points: [
                'Verified Technicians in Mumbai',
                '90-Min Express Arrival Slots',
                'Upfront Transparent GST Pricing',
            ],
        },
    };

    return (
        <V2Shell initialLogos={logos} initialCallPhone={callPhone}>
            <Suspense fallback={<div style={{ minHeight: '60vh', background: '#fff' }} />}>
                <CategoryStorefront
                    category={null}
                    services={catalogData.services || []}
                    categoryCounts={catalogData.categoryCounts || {}}
                    filterCategories={catalogData.categories || []}
                    highlightId={searchParams?.highlight || null}
                    initialQuery={searchParams?.q || ''}
                    initialType={searchParams?.type || null}
                    pageConfig={bookingPageConfig}
                    initialLogos={logos}
                />
            </Suspense>
            <ServiceSchema
                serviceType="Home Appliance Repair"
                locationName="Mumbai"
                services={(catalogData.services || []).slice(0, 30)}
            />
        </V2Shell>
    );
}
