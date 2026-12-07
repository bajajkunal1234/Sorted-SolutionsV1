import { Suspense } from 'react';
import { unstable_noStore as noStore } from 'next/cache';
import { notFound, permanentRedirect } from 'next/navigation';
import '@/app/v2/v2.css';
import { createServerSupabase } from '@/lib/supabase-server';
import { getFullPageData, resolveFaqs } from '@/lib/data/pageSettings';
import { loadV2CategoryPageData } from '@/lib/v2/categoryPageLoader';
import V2Shell from '@/components/v2/V2Shell';
import CategoryStorefront from '@/components/v2/CategoryStorefront';
import V2LocationSeoSection from '@/components/v2/V2LocationSeoSection';
import ServiceSchema from '@/components/services/ServiceSchema';

export const dynamic = 'force-dynamic';

const KNOWN_SERVICE_SLUGS = new Set([
    'ac-repair',
    'washing-machine-repair',
    'refrigerator-repair',
    'oven-repair',
    'water-purifier-repair',
    'hob-repair',
]);

export default async function SubLocationPage({ params, searchParams }) {
    noStore();
    const { loc, service } = params;

    const locationName = loc.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    const serviceName = service.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    const pageId = `sloc-${loc}-${service}`;

    let pageFound = false;
    let localities = [];
    let faqs = [];
    let otherLocations = [];

    try {
        let apiData = await getFullPageData(pageId);
        if ((!apiData.success || !apiData.data) && loc === 'andheri' && service === 'water-purifier-repair') {
            apiData = await getFullPageData('sloc-andheri-water-purifier-repairs');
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
                const faqRes = await resolveFaqs(r.faqIds);
                if (faqRes.success && Array.isArray(faqRes.faqs)) {
                    faqs = faqRes.faqs;
                }
            }
        }
    } catch (error) {
        console.error('[SublocPage] Error fetching page_settings:', error.message);
    }

    // If no custom sublocation page exists, redirect permanently to the live category page if known, else 404
    if (!pageFound) {
        if (KNOWN_SERVICE_SLUGS.has(service)) {
            permanentRedirect(`/services/${service}`);
        }
        notFound();
    }

    const supabase = createServerSupabase();
    const loaded = await loadV2CategoryPageData(service, supabase);
    if (!loaded) {
        notFound();
    }

    const { category, subcategories, services, categoryCounts, logos, callPhone, callAssist, pageConfig } = loaded;
    const locationContext = {
        slug: loc,
        name: locationName,
        serviceName: category.name || serviceName,
        localities,
        faqs,
        otherLocations,
    };

    return (
        <V2Shell initialLogos={logos} initialCallPhone={callPhone}>
            <Suspense fallback={<div style={{ minHeight: '60vh', background: '#fff' }} />}>
                <CategoryStorefront
                    category={category}
                    subcategories={subcategories}
                    services={services}
                    categoryCounts={categoryCounts}
                    highlightId={searchParams?.highlight || null}
                    initialQuery={searchParams?.q || ''}
                    initialType={searchParams?.type || null}
                    pageConfig={pageConfig}
                    initialLogos={logos}
                    callAssist={callAssist}
                    locationContext={locationContext}
                />
            </Suspense>
            <V2LocationSeoSection locationContext={locationContext} />
            <ServiceSchema
                serviceType={`${category.name || serviceName} Repair`}
                locationName={locationName}
                services={services}
            />
        </V2Shell>
    );
}

// Generate metadata for SEO
export async function generateMetadata({ params }) {
    const { loc, service } = params;
    const locationName = loc.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    const serviceName = service.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    const titleBase = serviceName.toLowerCase().endsWith('repair') ? serviceName : `${serviceName} Repair`;

    return {
        title: `${titleBase} in ${locationName} | Same Day Service | Sorted Solutions`,
        description: `Expert ${titleBase.toLowerCase()} services in ${locationName}. Upfront GST pricing, genuine spares, 30-day warranty. Book online!`,
        keywords: `${titleBase.toLowerCase()} ${locationName}, ${serviceName.toLowerCase()} service ${locationName}`,
        alternates: {
            canonical: `/location/${loc}/${service}`,
        },
    };
}
