import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { getCategoryBySlug } from '@/lib/v2/catalogConfig';
import { loadV2CategoryPageData } from '@/lib/v2/categoryPageLoader';
import { createServerSupabase } from '@/lib/supabase-server';
import CategoryStorefront from '@/components/v2/CategoryStorefront';
import ServiceSchema from '@/components/services/ServiceSchema';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
    const slug = params.category || params.slug;
    const category = getCategoryBySlug(slug);
    if (!category) {
        return { title: 'Appliance Repair | Sorted Solutions' };
    }
    return {
        title: `${category.name} Service & Repair in Mumbai | Sorted Solutions`,
        description:
            category.tagline ||
            `Expert ${category.name} repair and servicing across Mumbai. Upfront pricing, genuine spares & 30-day warranty.`,
        keywords: `${category.name} repair Mumbai, ${category.shortLabel} Mumbai, ${slug.replace(/-/g, ' ')} near me`,
        alternates: {
            canonical: `/services/${category.slug}`,
        },
        openGraph: {
            title: `${category.name} Service & Repair in Mumbai | Sorted Solutions`,
            description:
                category.tagline ||
                `Expert ${category.name} repair and servicing across Mumbai. Upfront pricing, genuine spares & 30-day warranty.`,
            url: `/services/${category.slug}`,
        },
    };
}

export default async function CategoryPage({ params, searchParams }) {
    const slug = params.category || params.slug;
    const supabase = createServerSupabase();
    const loaded = await loadV2CategoryPageData(slug, supabase);

    if (!loaded) {
        notFound();
    }

    const { category, subcategories, services, categoryCounts, logos, callAssist, pageConfig } = loaded;

    return (
        <>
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
                />
            </Suspense>
            <ServiceSchema
                serviceType={`${category.name} Repair`}
                locationName="Mumbai"
                services={services}
            />
        </>
    );
}
