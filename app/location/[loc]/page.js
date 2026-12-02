import { Suspense } from 'react';
import { unstable_noStore as noStore } from 'next/cache';
import { notFound } from 'next/navigation';
import '@/app/v2/v2.css';
import { createServerSupabase } from '@/lib/supabase-server';
import { cachedGetFullPageData, cachedResolveFaqs } from '@/lib/data/pageSettings';
import {
    fetchPublishedWebServices,
    fetchHeroSlidesConfig,
    fetchHomepageSectionsConfig,
    fetchHomepageCallAssistConfig,
    fetchHomepageTrustAndSeoConfig,
} from '@/lib/v2/serverCatalog';
import V2Shell from '@/components/v2/V2Shell';
import V2HomeClient from '@/components/v2/V2HomeClient';
import ServiceSchema from '@/components/services/ServiceSchema';

export const dynamic = 'force-dynamic';

export default async function LocationPage({ params }) {
    noStore();
    const { loc } = params;
    const locationName = loc.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    const pageId = `loc-${loc}`;

    let pageFound = false;
    let localities = [];
    let faqs = [];
    let otherLocations = [];

    try {
        let apiData;
        try {
            apiData = await cachedGetFullPageData(pageId);
        } catch (primaryErr) {
            if (loc === 'andheri') {
                apiData = await cachedGetFullPageData('loc-andheri-v2');
            } else {
                throw primaryErr;
            }
        }
        if (apiData.success && apiData.data) {
            pageFound = true;
            const d = apiData.data;
            const r = apiData.related || {};

            localities = (r.localities || []).map(l => l.locality_name).filter(Boolean);
            otherLocations = Array.isArray(d.other_locations_settings?.items)
                ? d.other_locations_settings.items
                : [];

            if (r.faqIds?.length > 0) {
                const faqRes = await cachedResolveFaqs(r.faqIds);
                if (faqRes.success && Array.isArray(faqRes.faqs)) {
                    faqs = faqRes.faqs;
                }
            }
        }
    } catch (error) {
        console.error('[LocationPage] Error fetching page_settings:', error.message);
    }

    // 404 if no page_settings row — must be OUTSIDE try-catch so notFound() isn't swallowed
    if (!pageFound) {
        notFound();
    }

    const supabase = createServerSupabase();

    // Fetch live V2 storefront feeds (Admin Reports + Admin Inventory) & configured sub-location pages
    const [catalogData, heroSlides, homepageSections, callAssist, trustAndSeo, sublocRows] = await Promise.all([
        fetchPublishedWebServices({ supabaseClient: supabase }).catch(err => {
            console.error('[LocationPage] Failed to load web services:', err?.message);
            return { services: [], categories: [], logos: null };
        }),
        fetchHeroSlidesConfig().catch(() => null),
        fetchHomepageSectionsConfig().catch(() => []),
        fetchHomepageCallAssistConfig().catch(() => null),
        fetchHomepageTrustAndSeoConfig().catch(() => null),
        supabase
            ? supabase
                .from('page_settings')
                .select('page_id')
                .like('page_id', `sloc-${loc}-%`)
                .then(res => res.data || [])
                .catch(() => [])
            : Promise.resolve([]),
    ]);

    const activeServiceSlugs = (sublocRows || []).map(row => {
        const raw = String(row.page_id || '').replace(`sloc-${loc}-`, '');
        return raw === 'water-purifier-repairs' ? 'water-purifier-repair' : raw;
    }).filter(Boolean);

    const services = catalogData.services || [];
    const categories = catalogData.categories || [];
    const logos = catalogData.logos || null;
    const callPhone = callAssist?.phoneNumber || null;

    const locationContext = {
        slug: loc,
        name: locationName,
        activeServiceSlugs,
        localities,
        faqs,
        otherLocations,
    };

    return (
        <V2Shell initialLogos={logos} initialCallPhone={callPhone}>
            <Suspense fallback={null}>
                <V2HomeClient
                    services={services}
                    categories={categories}
                    initialLogos={logos}
                    initialHeroSlides={heroSlides}
                    homepageSections={homepageSections || []}
                    callAssist={callAssist || null}
                    trustedReviews={trustAndSeo?.trustedReviews || null}
                    liveReviews={trustAndSeo?.liveReviews || null}
                    servingAreas={trustAndSeo?.servingAreas || null}
                    homepageFaqs={trustAndSeo?.homepageFaqs || null}
                    locationContext={locationContext}
                />
            </Suspense>
            <ServiceSchema
                serviceType="Appliance Repair"
                locationName={locationName}
                services={services.slice(0, 30)}
            />
        </V2Shell>
    );
}

// Generate metadata for SEO
export async function generateMetadata({ params }) {
    const { loc } = params;
    const locationName = loc.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());

    return {
        title: `Appliance Repair in ${locationName} | AC, Fridge, Washing Machine | Sorted Solutions`,
        description: `Expert appliance repair services in ${locationName}. AC, refrigerator, washing machine, oven, water purifier & hob repair. Same-day service, upfront GST pricing & 30-day warranty!`,
        keywords: `appliance repair ${locationName}, AC repair ${locationName}, fridge repair ${locationName}`,
        alternates: {
            canonical: `/location/${loc}`,
        },
    };
}
