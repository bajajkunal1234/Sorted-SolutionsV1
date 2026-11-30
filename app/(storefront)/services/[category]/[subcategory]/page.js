import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { getCategoryBySlug } from '@/lib/v2/catalogConfig';
import { fetchPublishedWebServices, fetchDynamicCatalogConfig } from '@/lib/v2/serverCatalog';
import { getCategoryDefaultConfig } from '@/lib/v2/categoryPageDefaults';
import { fetchProcessTemplatesConfig } from '@/lib/v2/processTemplatesServer';
import { resolveProcessForCategory } from '@/lib/v2/processTemplates';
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

async function fetchCategorySectionRow(supabase, slug) {
    if (!supabase) return null;
    try {
        const { data } = await supabase
            .from('website_section_configs')
            .select('extra_config')
            .eq('section_id', `ecom-v2-cat-${slug}`)
            .maybeSingle();
        return data || null;
    } catch (_) {
        return null;
    }
}

export default async function SubcategoryPage({ params, searchParams }) {
    const { category: slug, subcategory: subSlug } = params;
    const supabase = createServerSupabase();

    const [dynamicCats, data, catRow, tplConfig] = await Promise.all([
        fetchDynamicCatalogConfig(supabase),
        fetchPublishedWebServices({ categorySlug: slug, supabaseClient: supabase }).catch(err => {
            console.error('[SubcategoryPage] failed to fetch web services:', err?.message);
            return { services: [], categoryCounts: {} };
        }),
        fetchCategorySectionRow(supabase, slug),
        fetchProcessTemplatesConfig(supabase).catch(() => null),
    ]);

    const category = (dynamicCats || []).find(c => c.slug === slug) || getCategoryBySlug(slug);
    if (!category) {
        notFound();
    }

    const defaultConfig = getCategoryDefaultConfig(category.slug, category.name);
    let finalPageConfig = defaultConfig;

    if (catRow?.extra_config) {
        finalPageConfig = {
            ...defaultConfig,
            ...catRow.extra_config,
            subcategories: Array.isArray(catRow.extra_config.subcategories)
                ? catRow.extra_config.subcategories
                : (category.subcategories || []),
            hero: { ...defaultConfig.hero, ...(catRow.extra_config.hero || {}) },
            servicesSection: { ...defaultConfig.servicesSection, ...(catRow.extra_config.servicesSection || {}) },
            applianceType: { ...defaultConfig.applianceType, ...(catRow.extra_config.applianceType || {}) },
            process: { ...defaultConfig.process, ...(catRow.extra_config.process || {}) },
            technicians: { ...defaultConfig.technicians, ...(catRow.extra_config.technicians || {}) },
            brands: { ...defaultConfig.brands, ...(catRow.extra_config.brands || {}) },
            coverPromise: { ...defaultConfig.coverPromise, ...(catRow.extra_config.coverPromise || {}) },
            notIncluded: { ...defaultConfig.notIncluded, ...(catRow.extra_config.notIncluded || {}) },
            faqs: { ...defaultConfig.faqs, ...(catRow.extra_config.faqs || {}) },
            reviews: { ...defaultConfig.reviews, ...(catRow.extra_config.reviews || {}) },
            desktopStickyPromise: { ...defaultConfig.desktopStickyPromise, ...(catRow.extra_config.desktopStickyPromise || {}) },
        };
    }

    finalPageConfig = {
        ...finalPageConfig,
        process: resolveProcessForCategory(finalPageConfig.process, tplConfig, category.slug),
    };

    const finalSubcategories = (finalPageConfig.subcategories?.length > 0
        ? finalPageConfig.subcategories
        : (category.subcategories || [])
    ).filter(s => !s.isDeleted && s.enabled !== false);

    const matchedSub = finalSubcategories.find(
        s => String(s.slug || '').toLowerCase() === String(subSlug || '').toLowerCase()
    );
    if (!matchedSub) {
        notFound();
    }

    const subServices = (data.services || []).filter(s => {
        const subClean = String(s.subcategory || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const targetClean = String(matchedSub.slug || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        return !subClean || subClean === targetClean;
    });

    return (
        <>
            <Suspense fallback={<div style={{ minHeight: '60vh', background: '#fff' }} />}>
                <CategoryStorefront
                    category={category}
                    subcategories={finalSubcategories}
                    services={data.services || []}
                    categoryCounts={data.categoryCounts || {}}
                    highlightId={searchParams?.highlight || null}
                    initialQuery={searchParams?.q || ''}
                    initialType={matchedSub.slug}
                    pageConfig={finalPageConfig}
                    initialLogos={data.logos || null}
                />
            </Suspense>
            <ServiceSchema
                serviceType={`${matchedSub.name} Repair`}
                locationName="Mumbai"
                services={subServices.length > 0 ? subServices : (data.services || [])}
            />
        </>
    );
}
