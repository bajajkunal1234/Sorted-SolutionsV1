import { createServerSupabase } from '@/lib/supabase-server';
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { ALL_SERVICES_PAGE_SLUG, getCategoryOrHubBySlug } from '@/lib/v2/catalogConfig';
import { getCategoryDefaultConfig } from '@/lib/v2/categoryPageDefaults';
import { getRateCardDefaultConfig } from '@/lib/v2/rateCardDefaults';
import { getDefaultTemplateIdForCategory } from '@/lib/v2/processTemplates';
import { invalidateServerCatalogCache } from '@/lib/v2/serverCatalog';
import {
    sanitizeCategorySections,
    sanitizeWhyChooseUsSection,
    sanitizeCategoryFaqs,
    sanitizeCategoryTrustedReviews,
    sanitizeCategoryServingAreas,
    sanitizeCategoryBlockOrder
} from '@/lib/v2/homepageSectionsConfig';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
    try {
        const { category: categorySlug } = params;
        const catalogInfo = getCategoryOrHubBySlug(categorySlug);
        const categoryName = catalogInfo?.name || categorySlug;

        const sectionId = `ecom-v2-cat-${categorySlug}`;
        const supabase = createServerSupabase();

        let savedConfig = null;
        let updatedAt = null;

        if (supabase) {
            const { data, error } = await supabase
                .from('website_section_configs')
                .select('*')
                .eq('section_id', sectionId)
                .maybeSingle();

            if (!error && data?.extra_config) {
                savedConfig = data.extra_config;
                updatedAt = data.updated_at;
            }
        }

        const defaultConfig = getCategoryDefaultConfig(categorySlug, categoryName);

        const defaultSubcategories = (catalogInfo?.subcategories || []).map(s => ({
            slug: s.slug,
            name: s.name,
            shortDesc: s.shortDesc || '',
            icon: s.icon || catalogInfo?.icon || '/images/services/ac_3d.png',
            thumbnailSlides: Array.isArray(s.thumbnailSlides) && s.thumbnailSlides.length > 0
                ? s.thumbnailSlides
                : (s.icon ? [{ id: '1', url: s.icon, title: s.name }] : []),
            enabled: s.enabled !== false
        }));

        const resolvedSubcategories = Array.isArray(savedConfig?.subcategories) && savedConfig.subcategories.length > 0
            ? savedConfig.subcategories
            : defaultSubcategories;

        // Merge saved config over default config
        const defaultTemplateId = getDefaultTemplateIdForCategory(categorySlug);
        const defaultRateCard = getRateCardDefaultConfig(categorySlug, categoryName);
        const resolvedRateCard = savedConfig?.rateCard ? {
            enabled: savedConfig.rateCard.enabled !== false,
            title: savedConfig.rateCard.title || defaultRateCard.title,
            labourNote: savedConfig.rateCard.labourNote ?? defaultRateCard.labourNote,
            items: Array.isArray(savedConfig.rateCard.items)
                ? savedConfig.rateCard.items
                : defaultRateCard.items
        } : defaultRateCard;

        const finalConfig = savedConfig ? {
            ...defaultConfig,
            ...savedConfig,
            subcategories: resolvedSubcategories,
            hero: { ...defaultConfig.hero, ...(savedConfig.hero || {}) },
            servicesSection: { ...defaultConfig.servicesSection, ...(savedConfig.servicesSection || {}) },
            applianceType: { ...defaultConfig.applianceType, ...(savedConfig.applianceType || {}) },
            process: {
                enabled: savedConfig.process?.enabled !== false,
                showOnCategory: savedConfig.process?.showOnCategory === true,
                templateId: savedConfig.process?.templateId || defaultTemplateId
            },
            technicians: { ...defaultConfig.technicians, ...(savedConfig.technicians || {}) },
            brands: { ...defaultConfig.brands, ...(savedConfig.brands || {}) },
            coverPromise: {
                ...defaultConfig.coverPromise,
                ...(savedConfig.coverPromise || {}),
                showOnCategory: savedConfig.coverPromise?.showOnCategory === true
            },
            notIncluded: { ...defaultConfig.notIncluded, ...(savedConfig.notIncluded || {}) },
            faqs: sanitizeCategoryFaqs(savedConfig.faqs, defaultConfig.faqs, categoryName),
            reviews: { ...defaultConfig.reviews, ...(savedConfig.reviews || {}) },
            trustedReviews: sanitizeCategoryTrustedReviews(
                savedConfig.trustedReviews,
                savedConfig.reviews || defaultConfig.reviews,
                categoryName
            ),
            servingAreas: sanitizeCategoryServingAreas(savedConfig.servingAreas),
            whyChooseUs: sanitizeWhyChooseUsSection(savedConfig.whyChooseUs),
            sections: sanitizeCategorySections(savedConfig.sections),
            blockOrder: sanitizeCategoryBlockOrder(savedConfig.blockOrder),
            desktopStickyPromise: { ...defaultConfig.desktopStickyPromise, ...(savedConfig.desktopStickyPromise || {}) },
            rateCard: resolvedRateCard,
        } : {
            ...defaultConfig,
            subcategories: defaultSubcategories,
            process: {
                enabled: true,
                showOnCategory: false,
                templateId: defaultTemplateId
            },
            coverPromise: {
                ...defaultConfig.coverPromise,
                showOnCategory: false
            },
            faqs: sanitizeCategoryFaqs({}, defaultConfig.faqs, categoryName),
            trustedReviews: sanitizeCategoryTrustedReviews({}, defaultConfig.reviews, categoryName),
            servingAreas: sanitizeCategoryServingAreas({}),
            whyChooseUs: sanitizeWhyChooseUsSection({}),
            sections: [],
            blockOrder: sanitizeCategoryBlockOrder(),
            rateCard: resolvedRateCard,
        };

        return NextResponse.json({
            success: true,
            isCustomized: Boolean(savedConfig),
            sectionId,
            categorySlug,
            categoryName,
            updatedAt,
            data: finalConfig
        });
    } catch (err) {
        console.error('[API category-page] GET error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function POST(request, { params }) {
    return handleSave(request, params);
}

export async function PUT(request, { params }) {
    return handleSave(request, params);
}

async function handleSave(request, params) {
    try {
        const { category: categorySlug } = params;
        const body = await request.json();
        const catalogInfo = getCategoryOrHubBySlug(categorySlug);
        const categoryName = catalogInfo?.name || categorySlug;

        const sectionId = `ecom-v2-cat-${categorySlug}`;
        const supabase = createServerSupabase();

        if (!supabase) {
            return NextResponse.json({ success: false, error: 'Database connection failed' }, { status: 500 });
        }

        const sanitizedBody = {
            ...body,
            ...(body.sections !== undefined ? { sections: sanitizeCategorySections(body.sections) } : {}),
            ...(body.whyChooseUs !== undefined ? { whyChooseUs: sanitizeWhyChooseUsSection(body.whyChooseUs) } : {}),
            ...(body.faqs !== undefined ? { faqs: sanitizeCategoryFaqs(body.faqs, null, categoryName) } : {}),
            ...(body.trustedReviews !== undefined ? { trustedReviews: sanitizeCategoryTrustedReviews(body.trustedReviews, null, categoryName) } : {}),
            ...(body.servingAreas !== undefined ? { servingAreas: sanitizeCategoryServingAreas(body.servingAreas) } : {}),
            ...(body.blockOrder !== undefined ? { blockOrder: sanitizeCategoryBlockOrder(body.blockOrder) } : {}),
        };

        const payload = {
            section_id: sectionId,
            extra_config: {
                ...sanitizedBody,
                page_slug: categorySlug === ALL_SERVICES_PAGE_SLUG ? 'services' : `v2/services/${categorySlug}`,
                categorySlug,
                categoryName
            },
            updated_at: new Date().toISOString()
        };

        const { data, error } = await supabase
            .from('website_section_configs')
            .upsert(payload, { onConflict: 'section_id' })
            .select()
            .single();

        if (error) {
            console.error('[API category-page] upsert error:', error);
            return NextResponse.json({ success: false, error: error.message }, { status: 500 });
        }

        try { invalidateServerCatalogCache(); } catch (_) {}
        try {
            if (categorySlug === ALL_SERVICES_PAGE_SLUG) {
                revalidatePath('/services');
            }
            revalidatePath(`/services/${categorySlug}`);
            revalidatePath(`/services/${categorySlug}/rate-card`);
        } catch (_) {}

        return NextResponse.json({
            success: true,
            message: `Category page for ${categoryName} saved successfully`,
            sectionId,
            updatedAt: data?.updated_at
        });
    } catch (err) {
        console.error('[API category-page] save error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
