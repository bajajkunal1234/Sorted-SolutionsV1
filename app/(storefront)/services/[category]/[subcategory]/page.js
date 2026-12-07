import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { getCategoryBySlug } from '@/lib/v2/catalogConfig';
import { loadV2CategoryPageData } from '@/lib/v2/categoryPageLoader';
import { createServerSupabase } from '@/lib/supabase-server';
import CategoryStorefront from '@/components/v2/CategoryStorefront';
import ServiceSchema from '@/components/services/ServiceSchema';

export const dynamic = 'force-dynamic';

function findMatchingSubcategory(category, subSlug) {
    if (!category || !subSlug) return null;
    const norm = String(subSlug).trim().toLowerCase();
    return (category.subcategories || []).find(
        s => !s.isDeleted && s.enabled !== false && String(s.slug || '').toLowerCase() === norm
    ) || null;
}

export async function generateMetadata({ params }) {
    const { category: catSlug, subcategory: subSlug } = params;
    const category = getCategoryBySlug(catSlug);
    const sub = findMatchingSubcategory(category, subSlug);
    const subLabel =
        sub?.name ||
        String(subSlug || '').replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    const catLabel =
        category?.name ||
        String(catSlug || '').replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());

    return {
        title: `${subLabel} Repair & Service in Mumbai | ${catLabel} | Sorted Solutions`,
        description:
            sub?.shortDesc ||
            `Book ${subLabel} repair and servicing in Mumbai. Upfront GST pricing, genuine spare parts & 30-day warranty.`,
        keywords: `${subLabel} repair Mumbai, ${subLabel} service, ${catLabel} repair near me`,
        alternates: {
            canonical: `/services/${catSlug}/${subSlug}`,
        },
        openGraph: {
            title: `${subLabel} Repair & Service in Mumbai | Sorted Solutions`,
            description:
                sub?.shortDesc ||
                `Book ${subLabel} repair and servicing in Mumbai with upfront pricing and 30-day warranty.`,
            url: `/services/${catSlug}/${subSlug}`,
        },
    };
}

export default async function SubcategoryPage({ params, searchParams }) {
    const { category: slug, subcategory: subSlug } = params;
    const supabase = createServerSupabase();
    const loaded = await loadV2CategoryPageData(slug, supabase);

    if (!loaded) {
        notFound();
    }

    const { category, subcategories, services, categoryCounts, logos, callAssist, pageConfig } = loaded;

    const matchedSub = subcategories.find(
        s => String(s.slug || '').toLowerCase() === String(subSlug || '').toLowerCase()
    );
    if (!matchedSub) {
        notFound();
    }

    const subServices = services.filter(s => {
        const subClean = String(s.subcategory || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const targetClean = String(matchedSub.slug || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        return !subClean || subClean === targetClean;
    });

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
                    initialType={matchedSub.slug}
                    pageConfig={pageConfig}
                    initialLogos={logos}
                    callAssist={callAssist}
                />
            </Suspense>
            <ServiceSchema
                serviceType={`${matchedSub.name} Repair`}
                locationName="Mumbai"
                services={subServices.length > 0 ? subServices : services}
            />
        </>
    );
}
