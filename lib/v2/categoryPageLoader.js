import { createServerSupabase } from '@/lib/supabase-server';
import { getCategoryBySlug, getCategoryOrHubBySlug, ALL_SERVICES_PAGE_SLUG } from '@/lib/v2/catalogConfig';
import {
    fetchPublishedWebServices,
    fetchDynamicCatalogConfig,
    fetchHomepageCallAssistConfig,
    resolveTestimonialsForTrustedSection,
    fetchGlobalWhyChooseUsFeatures
} from '@/lib/v2/serverCatalog';
import { getCategoryDefaultConfig } from '@/lib/v2/categoryPageDefaults';
import { fetchProcessTemplatesConfig } from '@/lib/v2/processTemplatesServer';
import { resolveProcessForCategory } from '@/lib/v2/processTemplates';
import {
    sanitizeCategorySections,
    sanitizeWhyChooseUsSection,
    sanitizeCategoryFaqs,
    sanitizeCategoryTrustedReviews,
    sanitizeCategoryServingAreas,
    sanitizeCategoryBlockOrder
} from '@/lib/v2/homepageSectionsConfig';

export async function fetchCategorySectionRow(supabase, slug) {
    if (!supabase || !slug) return null;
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

/**
 * Loads live V2 Category Page settings (Admin > Reports > Category Pages),
 * Process Templates, Brand Logos, Call phone, and live Inventory Web Services
 * so /services/[category], /services/[category]/[subcategory], and
 * /location/[loc]/[service] always stay 100% synced.
 */
export async function loadV2CategoryPageData(categorySlug, supabaseClient = null) {
    const supabase = supabaseClient || createServerSupabase();

    const [dynamicCats, data, catRow, tplConfig, callAssist] = await Promise.all([
        fetchDynamicCatalogConfig(supabase).catch(() => []),
        fetchPublishedWebServices({ categorySlug, supabaseClient: supabase }).catch(err => {
            console.error('[loadV2CategoryPageData] failed to fetch web services:', err?.message);
            return { services: [], categoryCounts: {} };
        }),
        fetchCategorySectionRow(supabase, categorySlug),
        fetchProcessTemplatesConfig(supabase).catch(() => null),
        fetchHomepageCallAssistConfig(supabase).catch(() => null),
    ]);

    const category = categorySlug === ALL_SERVICES_PAGE_SLUG
        ? getCategoryOrHubBySlug(ALL_SERVICES_PAGE_SLUG)
        : ((dynamicCats || []).find(c => c.slug === categorySlug) || getCategoryBySlug(categorySlug));
    if (!category) return null;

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
            coverPromise: {
                ...defaultConfig.coverPromise,
                ...(catRow.extra_config.coverPromise || {}),
                showOnCategory: catRow.extra_config.coverPromise?.showOnCategory === true
            },
            notIncluded: { ...defaultConfig.notIncluded, ...(catRow.extra_config.notIncluded || {}) },
            faqs: sanitizeCategoryFaqs(catRow.extra_config.faqs, defaultConfig.faqs, category.name),
            reviews: { ...defaultConfig.reviews, ...(catRow.extra_config.reviews || {}) },
            trustedReviews: sanitizeCategoryTrustedReviews(
                catRow.extra_config.trustedReviews,
                catRow.extra_config.reviews || defaultConfig.reviews,
                category.name
            ),
            servingAreas: sanitizeCategoryServingAreas(catRow.extra_config.servingAreas),
            whyChooseUs: sanitizeWhyChooseUsSection(catRow.extra_config.whyChooseUs),
            sections: sanitizeCategorySections(catRow.extra_config.sections),
            blockOrder: sanitizeCategoryBlockOrder(catRow.extra_config.blockOrder),
            desktopStickyPromise: { ...defaultConfig.desktopStickyPromise, ...(catRow.extra_config.desktopStickyPromise || {}) },
        };
    } else {
        finalPageConfig = {
            ...defaultConfig,
            coverPromise: { ...defaultConfig.coverPromise, showOnCategory: false },
            faqs: sanitizeCategoryFaqs({}, defaultConfig.faqs, category.name),
            trustedReviews: sanitizeCategoryTrustedReviews({}, defaultConfig.reviews, category.name),
            servingAreas: sanitizeCategoryServingAreas({}),
            whyChooseUs: sanitizeWhyChooseUsSection({}),
            sections: [],
            blockOrder: sanitizeCategoryBlockOrder(),
        };
    }

    const resolvedProcess = resolveProcessForCategory(finalPageConfig.process, tplConfig, category.slug);

    const [liveReviews, globalWhyChooseUsItems, extraReferencedServices] = await Promise.all([
        finalPageConfig.trustedReviews?.enabled
            ? resolveTestimonialsForTrustedSection(supabase, finalPageConfig.trustedReviews).catch(() => finalPageConfig.trustedReviews.reviews)
            : Promise.resolve(finalPageConfig.trustedReviews?.reviews || []),
        (finalPageConfig.whyChooseUs?.enabled && finalPageConfig.whyChooseUs?.sourceMode === 'global')
            ? fetchGlobalWhyChooseUsFeatures(supabase).catch(() => finalPageConfig.whyChooseUs.items)
            : Promise.resolve(null),
        (Array.isArray(finalPageConfig.sections) && finalPageConfig.sections.length > 0)
            ? fetchPublishedWebServices({ categorySlug: 'all', supabaseClient: supabase })
                .then(res => res?.services || [])
                .catch(() => [])
            : Promise.resolve([])
    ]);

    const categoryServices = data.services || [];
    const categoryServiceIds = new Set(categoryServices.map(s => String(s.id)));
    const referencedIds = new Set();
    (finalPageConfig.sections || []).forEach(sec => {
        if (sec?.enabled === false) return;
        (sec?.items || []).forEach(item => {
            if (item?.serviceId && !categoryServiceIds.has(String(item.serviceId))) {
                referencedIds.add(String(item.serviceId));
            }
        });
    });
    const extraSectionServices = referencedIds.size > 0
        ? extraReferencedServices.filter(s => referencedIds.has(String(s.id)))
        : [];

    finalPageConfig = {
        ...finalPageConfig,
        whyChooseUs: globalWhyChooseUsItems
            ? { ...finalPageConfig.whyChooseUs, items: globalWhyChooseUsItems }
            : finalPageConfig.whyChooseUs,
        trustedReviews: {
            ...finalPageConfig.trustedReviews,
            resolvedReviews: liveReviews
        },
        extraSectionServices,
        rateCard: undefined,
        rateCardMeta: {
            enabled: catRow?.extra_config?.rateCard?.enabled !== false
        },
        process: {
            ...resolvedProcess,
            showOnCategory: catRow?.extra_config?.process?.showOnCategory === true
        },
    };

    const subcategories = (finalPageConfig.subcategories?.length > 0
        ? finalPageConfig.subcategories
        : (category.subcategories || [])
    ).filter(s => !s.isDeleted && s.enabled !== false);

    return {
        category,
        subcategories,
        services: data.services || [],
        categoryCounts: data.categoryCounts || {},
        logos: data.logos || null,
        callPhone: callAssist?.phoneNumber || null,
        callAssist: callAssist || null,
        pageConfig: finalPageConfig,
        dynamicCats: dynamicCats || [],
    };
}
