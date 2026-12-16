import { Suspense } from 'react';
import { createServerSupabase } from '@/lib/supabase-server';
import { ALL_SERVICES_PAGE_SLUG } from '@/lib/v2/catalogConfig';
import { loadV2CategoryPageData } from '@/lib/v2/categoryPageLoader';
import { fetchPublishedWebServices } from '@/lib/v2/serverCatalog';
import CategoryStorefront from '@/components/v2/CategoryStorefront';
import ServiceSchema from '@/components/services/ServiceSchema';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'All Appliance Repair Services & Rate Card in Mumbai | Sorted Solutions',
    description:
        'Explore transparent rates for AC, Washing Machine, Refrigerator, Microwave/OTG Oven, Water Purifier & Gas Hob repair in Mumbai with 30-day warranty.',
    alternates: {
        canonical: '/services',
    },
    openGraph: {
        title: 'All Appliance Repair Services in Mumbai | Sorted Solutions',
        description:
            'Transparent pricing for AC, Refrigerator, Washing Machine, Microwave, Water Purifier & Hob repair across Mumbai.',
        url: '/services',
    },
};

export default async function AllServicesPage({ searchParams }) {
    const supabase = createServerSupabase();
    let loaded = null;

    try {
        loaded = await loadV2CategoryPageData(ALL_SERVICES_PAGE_SLUG, supabase);
    } catch (err) {
        console.error('[AllServicesPage] loadV2CategoryPageData error:', err?.message);
    }

    if (loaded) {
        return (
            <>
                <Suspense fallback={<div style={{ minHeight: '60vh', background: '#fff' }} />}>
                    <CategoryStorefront
                        category={loaded.category}
                        subcategories={loaded.subcategories}
                        services={loaded.services}
                        categoryCounts={loaded.categoryCounts}
                        highlightId={searchParams?.highlight || null}
                        initialQuery={searchParams?.q || ''}
                        initialType={searchParams?.type || null}
                        pageConfig={loaded.pageConfig}
                        initialLogos={loaded.logos}
                        callAssist={loaded.callAssist}
                        filterCategories={loaded.dynamicCats}
                    />
                </Suspense>
                <ServiceSchema
                    serviceType="Home Appliance Repair"
                    locationName="Mumbai"
                    services={(loaded.services || []).slice(0, 30)}
                />
            </>
        );
    }

    let data = { services: [], categoryCounts: {} };
    try {
        data = await fetchPublishedWebServices({ categorySlug: 'all', supabaseClient: supabase });
    } catch (err) {
        console.error('[AllServicesPage] fallback error:', err?.message);
    }

    return (
        <>
            <Suspense fallback={<div style={{ minHeight: '60vh', background: '#fff' }} />}>
                <CategoryStorefront
                    services={data.services}
                    categoryCounts={data.categoryCounts}
                    highlightId={searchParams?.highlight || null}
                    initialQuery={searchParams?.q || ''}
                    filterCategories={data.categories}
                />
            </Suspense>
            <ServiceSchema
                serviceType="Home Appliance Repair"
                locationName="Mumbai"
                services={(data.services || []).slice(0, 30)}
            />
        </>
    );
}
