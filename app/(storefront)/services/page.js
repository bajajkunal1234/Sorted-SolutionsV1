import { Suspense } from 'react';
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
    let data = { services: [], categoryCounts: {} };
    try {
        data = await fetchPublishedWebServices();
    } catch (err) {
        console.error('[AllServicesPage] error:', err?.message);
    }

    return (
        <>
            <Suspense fallback={<div style={{ minHeight: '60vh', background: '#fff' }} />}>
                <CategoryStorefront
                    activeCategory={null}
                    services={data.services}
                    categoryCounts={data.categoryCounts}
                    highlightId={searchParams?.highlight || null}
                    initialQuery={searchParams?.q || ''}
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
