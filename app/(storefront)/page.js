import { Suspense } from 'react';
import {
    fetchPublishedWebServices,
    fetchHeroSlidesConfig,
    fetchHomepageSectionsConfig,
    fetchHomepageCallAssistConfig,
    fetchHomepageTrustAndSeoConfig,
} from '@/lib/v2/serverCatalog';
import V2HomeClient from '@/components/v2/V2HomeClient';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Appliance Repair Mumbai | AC, Washing Machine, Fridge Service | Sorted Solutions',
    description:
        'Expert appliance repair in Mumbai. AC, washing machine, refrigerator, microwave, RO purifier & hob service with upfront GST pricing and 30-day warranty. Book online or call +91-8928895590.',
    keywords:
        'AC repair Mumbai, washing machine repair, refrigerator service, microwave repair, RO water purifier repair, hob repair, appliance repair near me, Sorted Solutions',
    alternates: {
        canonical: '/',
    },
    openGraph: {
        title: 'Sorted Solutions | Appliance Repair & Home Services in Mumbai',
        description:
            'Book certified AC, Washing Machine, Refrigerator, Microwave, Water Purifier & Hob repair in Mumbai with upfront GST pricing and 30-day warranty.',
        url: '/',
        type: 'website',
    },
};

const LOCAL_BUSINESS_SCHEMA = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: 'Sorted Solutions',
    url: 'https://sortedsolutions.in',
    image: 'https://sortedsolutions.in/logo.jpg',
    description:
        'Professional doorstep home appliance repair service in Mumbai with transparent GST pricing and 30-day service warranty.',
    address: {
        '@type': 'PostalAddress',
        streetAddress: 'A-138, Orchard Corporate Park, Royal Palms, Aarey Milk Colony',
        addressLocality: 'Goregaon East',
        addressRegion: 'Mumbai, Maharashtra',
        postalCode: '400065',
        addressCountry: 'IN',
    },
    telephone: '+91-8928895590',
    priceRange: '₹₹',
    openingHours: 'Mo-Su 08:00-20:00',
    areaServed: [
        'Mumbai',
        'Andheri',
        'Bandra',
        'Dadar',
        'Ghatkopar',
        'Goregaon',
        'Jogeshwari',
        'Kandivali',
        'Khar',
        'Kurla',
        'Mahim',
        'Malad',
        'Powai',
        'Saki Naka',
        'Santacruz',
        'Vile Parle',
    ],
};

export default async function HomePage() {
    let services = [];
    let categories = [];
    let logos = null;
    let heroSlides = null;
    let homepageSections = [];
    let callAssist = null;
    let trustAndSeo = null;

    try {
        const [data, loadedHeroSlides, loadedSections, loadedCallAssist, loadedTrustAndSeo] = await Promise.all([
            fetchPublishedWebServices(),
            fetchHeroSlidesConfig(),
            fetchHomepageSectionsConfig(),
            fetchHomepageCallAssistConfig(),
            fetchHomepageTrustAndSeoConfig(),
        ]);
        services = data.services;
        categories = data.categories || [];
        logos = data.logos || null;
        heroSlides = loadedHeroSlides;
        homepageSections = loadedSections || [];
        callAssist = loadedCallAssist || null;
        trustAndSeo = loadedTrustAndSeo || null;
    } catch (err) {
        console.error('[HomePage] Failed to load web services:', err?.message);
    }

    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(LOCAL_BUSINESS_SCHEMA) }}
            />
            <Suspense fallback={null}>
                <V2HomeClient
                    services={services}
                    categories={categories}
                    initialLogos={logos}
                    initialHeroSlides={heroSlides}
                    homepageSections={homepageSections}
                    callAssist={callAssist}
                    trustedReviews={trustAndSeo?.trustedReviews || null}
                    liveReviews={trustAndSeo?.liveReviews || null}
                    servingAreas={trustAndSeo?.servingAreas || null}
                    homepageFaqs={trustAndSeo?.homepageFaqs || null}
                />
            </Suspense>
        </>
    );
}
