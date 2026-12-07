import { createServerSupabase } from '@/lib/supabase-server';
import { getCategoryBySlug } from '@/lib/v2/catalogConfig';
import {
    fetchPublishedWebServices,
    fetchDynamicCatalogConfig,
    fetchHomepageCallAssistConfig
} from '@/lib/v2/serverCatalog';
import { getCategoryDefaultConfig } from '@/lib/v2/categoryPageDefaults';
import { fetchProcessTemplatesConfig } from '@/lib/v2/processTemplatesServer';
import { resolveProcessForCategory } from '@/lib/v2/processTemplates';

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

    const category = (dynamicCats || []).find(c => c.slug === categorySlug) || getCategoryBySlug(categorySlug);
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
            coverPromise: { ...defaultConfig.coverPromise, ...(catRow.extra_config.coverPromise || {}) },
            notIncluded: { ...defaultConfig.notIncluded, ...(catRow.extra_config.notIncluded || {}) },
            faqs: { ...defaultConfig.faqs, ...(catRow.extra_config.faqs || {}) },
            reviews: { ...defaultConfig.reviews, ...(catRow.extra_config.reviews || {}) },
            desktopStickyPromise: { ...defaultConfig.desktopStickyPromise, ...(catRow.extra_config.desktopStickyPromise || {}) },
        };
    }

    finalPageConfig = {
        ...finalPageConfig,
        rateCard: undefined,
        rateCardMeta: {
            enabled: catRow?.extra_config?.rateCard?.enabled !== false
        },
        process: resolveProcessForCategory(finalPageConfig.process, tplConfig, category.slug),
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
