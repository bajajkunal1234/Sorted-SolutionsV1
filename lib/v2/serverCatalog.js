import { createServerSupabase } from '@/lib/supabase-server';
import {
    V2_CATEGORIES,
    ALL_SERVICES_PAGE_SLUG,
    getCategoryBySlug,
    normalizeWebServiceItem,
} from '@/lib/v2/catalogConfig';
import {
    sanitizeHomepageSection,
    sanitizeCallAssist,
    DEFAULT_CALL_ASSIST,
    sanitizeTrustedReviews,
    DEFAULT_TRUSTED_REVIEWS,
    sanitizeServingAreas,
    DEFAULT_SERVING_AREAS,
    sanitizeHomepageFaqs,
    DEFAULT_HOMEPAGE_FAQS,
    DEFAULT_WHY_CHOOSE_US_ITEMS
} from '@/lib/v2/homepageSectionsConfig';

import {
    THEME_SECTION_ID,
    DEFAULT_THEME_CONFIG,
    sanitizeThemeConfig
} from '@/lib/v2/themeConfig';

export const WEB_SERVICE_SELECT_FIELDS =
    'id, name, category, subcategory, sku, description, type, subtype, status, sale_price, selling_price, retail_price, gst_applicable, gst_rate, sac_code, hsn_code, images, terms_conditions, service_terms_template, job_type, web_details';

// ── In-Memory Server Cache (60-second TTL, invalidated on Admin save) ────────
const CACHE_TTL_MS = 60 * 1000;
let homepageExtraConfigCache = { data: null, timestamp: 0 };
let homepageBrandLogosCache = { data: null, timestamp: 0 };
let dynamicCatalogCache = { data: null, timestamp: 0 };
let publishedServicesCache = { data: null, timestamp: 0 };
let heroSlidesCache = { data: null, timestamp: 0 };
let homepageSectionsCache = { data: null, timestamp: 0 };
let homepageCallAssistCache = { data: null, timestamp: 0 };
let homepageTrustSeoCache = { data: null, timestamp: 0 };
let homepageThemeCache = { data: null, timestamp: 0 };
let globalWhyChooseUsCache = { data: null, timestamp: 0 };
const inFlightRequests = new Map();

function dedupeInFlight(key, fn) {
    if (inFlightRequests.has(key)) {
        return inFlightRequests.get(key);
    }
    const promise = Promise.resolve().then(fn).finally(() => {
        inFlightRequests.delete(key);
    });
    inFlightRequests.set(key, promise);
    return promise;
}

export function invalidateServerCatalogCache() {
    homepageExtraConfigCache = { data: null, timestamp: 0 };
    homepageBrandLogosCache = { data: null, timestamp: 0 };
    dynamicCatalogCache = { data: null, timestamp: 0 };
    publishedServicesCache = { data: null, timestamp: 0 };
    heroSlidesCache = { data: null, timestamp: 0 };
    homepageSectionsCache = { data: null, timestamp: 0 };
    homepageCallAssistCache = { data: null, timestamp: 0 };
    homepageTrustSeoCache = { data: null, timestamp: 0 };
    homepageThemeCache = { data: null, timestamp: 0 };
    globalWhyChooseUsCache = { data: null, timestamp: 0 };
}

export async function fetchHomepageThemeConfig(supabaseClient = null) {
    const now = Date.now();
    if (homepageThemeCache.data && (now - homepageThemeCache.timestamp < CACHE_TTL_MS)) {
        return homepageThemeCache.data;
    }

    return dedupeInFlight('homepageTheme', async () => {
        const supabase = supabaseClient || createServerSupabase();
        if (!supabase) return DEFAULT_THEME_CONFIG;
        try {
            const { data, error } = await supabase
                .from('website_section_configs')
                .select('extra_config, updated_at')
                .eq('section_id', THEME_SECTION_ID)
                .maybeSingle();

            if (error || !data?.extra_config) {
                return DEFAULT_THEME_CONFIG;
            }

            const sanitized = sanitizeThemeConfig({
                ...data.extra_config,
                updatedAt: data.extra_config.updatedAt || data.updated_at || null,
            });
            homepageThemeCache = { data: sanitized, timestamp: Date.now() };
            return sanitized;
        } catch (_) {
            return DEFAULT_THEME_CONFIG;
        }
    });
}

async function fetchHomepageExtraConfig(supabaseClient = null) {
    const now = Date.now();
    if (homepageExtraConfigCache.data !== null && (now - homepageExtraConfigCache.timestamp < CACHE_TTL_MS)) {
        return homepageExtraConfigCache.data;
    }

    return dedupeInFlight('homepageExtraConfig', async () => {
        const supabase = supabaseClient || createServerSupabase();
        if (!supabase) return {};
        try {
            const { data } = await supabase
                .from('website_section_configs')
                .select('extra_config')
                .eq('section_id', 'ecom-v2-homepage')
                .maybeSingle();

            const extra = data?.extra_config || {};
            homepageExtraConfigCache = { data: extra, timestamp: Date.now() };
            return extra;
        } catch (_) {
            return {};
        }
    });
}

export async function resolveTestimonialsForTrustedSection(supabase, trustedReviews) {
    let liveReviews = trustedReviews?.reviews || DEFAULT_TRUSTED_REVIEWS.reviews;
    if (!supabase || trustedReviews?.enabled === false) return liveReviews;

    if (trustedReviews.sourceMode === 'selected' || trustedReviews.sourceMode === 'auto') {
        try {
            const selectedIds = trustedReviews.selectedTestimonialIds || [];
            let query = supabase
                .from('website_testimonials')
                .select('id, customer_name, location, rating, review_text, source, date')
                .eq('show_on_website', true)
                .order('date', { ascending: false });

            if (trustedReviews.sourceMode === 'selected' && selectedIds.length > 0) {
                query = query.in('id', selectedIds);
            } else {
                query = query.limit(trustedReviews.maxReviews || 8);
            }

            const { data: rows } = await query;

            if (Array.isArray(rows) && rows.length > 0) {
                const orderMap = new Map(selectedIds.map((id, index) => [String(id), index]));
                const orderedRows = (trustedReviews.sourceMode === 'selected' && selectedIds.length > 0)
                    ? [...rows].sort((a, b) => (orderMap.get(String(a.id)) ?? 9999) - (orderMap.get(String(b.id)) ?? 9999))
                    : rows;

                const mapped = orderedRows
                    .filter(r => r && r.review_text)
                    .map((r, idx) => ({
                        id: String(r.id || `db-rev-${idx}`),
                        customerName: r.customer_name || 'Customer',
                        location: r.location || 'Mumbai',
                        dateLabel: r.date
                            ? new Date(r.date).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
                            : '',
                        rating: Math.max(1, Math.min(5, Number(r.rating) || 5)),
                        source: r.source === 'Google Reviews' ? 'Google Review' : (r.source || 'Verified Review'),
                        reviewText: String(r.review_text || '').trim()
                    }));
                if (mapped.length > 0) {
                    liveReviews = mapped;
                }
            }
        } catch (_) {
            // fall back to configured reviews
        }
    }

    return liveReviews;
}

export async function fetchGlobalWhyChooseUsFeatures(supabaseClient = null) {
    const now = Date.now();
    if (globalWhyChooseUsCache.data && (now - globalWhyChooseUsCache.timestamp < CACHE_TTL_MS)) {
        return globalWhyChooseUsCache.data;
    }

    return dedupeInFlight('globalWhyChooseUs', async () => {
        const supabase = supabaseClient || createServerSupabase();
        if (!supabase) return DEFAULT_WHY_CHOOSE_US_ITEMS;
        try {
            const { data, error } = await supabase
                .from('website_why_choose_us')
                .select('id, title, description, icon, is_active, display_order')
                .eq('is_active', true)
                .order('display_order', { ascending: true });

            if (error || !Array.isArray(data) || data.length === 0) {
                return DEFAULT_WHY_CHOOSE_US_ITEMS;
            }

            const mapped = data
                .map((row, idx) => ({
                    id: String(row.id || `global-wcu-${idx + 1}`),
                    icon: String(row.icon || 'ShieldCheck').trim() || 'ShieldCheck',
                    badge: '',
                    title: String(row.title || '').trim(),
                    description: String(row.description || '').trim(),
                    enabled: true
                }))
                .filter(item => item.title);

            const finalList = mapped.length > 0 ? mapped : DEFAULT_WHY_CHOOSE_US_ITEMS;
            globalWhyChooseUsCache = { data: finalList, timestamp: Date.now() };
            return finalList;
        } catch (_) {
            return DEFAULT_WHY_CHOOSE_US_ITEMS;
        }
    });
}

export async function fetchHomepageTrustAndSeoConfig(supabaseClient = null) {
    const now = Date.now();
    if (homepageTrustSeoCache.data && (now - homepageTrustSeoCache.timestamp < CACHE_TTL_MS)) {
        return homepageTrustSeoCache.data;
    }

    return dedupeInFlight('homepageTrustSeo', async () => {
        const supabase = supabaseClient || createServerSupabase();
        if (!supabase) {
            return {
                trustedReviews: DEFAULT_TRUSTED_REVIEWS,
                servingAreas: DEFAULT_SERVING_AREAS,
                homepageFaqs: DEFAULT_HOMEPAGE_FAQS,
                liveReviews: DEFAULT_TRUSTED_REVIEWS.reviews
            };
        }

        try {
            const extra = await fetchHomepageExtraConfig(supabase);

            const trustedReviews = sanitizeTrustedReviews(extra?.trustedReviews || DEFAULT_TRUSTED_REVIEWS);
            const servingAreas = sanitizeServingAreas(extra?.servingAreas || DEFAULT_SERVING_AREAS);
            const homepageFaqs = sanitizeHomepageFaqs(extra?.homepageFaqs || DEFAULT_HOMEPAGE_FAQS);
            const liveReviews = await resolveTestimonialsForTrustedSection(supabase, trustedReviews);

            const result = { trustedReviews, servingAreas, homepageFaqs, liveReviews };
            homepageTrustSeoCache = { data: result, timestamp: Date.now() };
            return result;
        } catch (_) {
            return {
                trustedReviews: DEFAULT_TRUSTED_REVIEWS,
                servingAreas: DEFAULT_SERVING_AREAS,
                homepageFaqs: DEFAULT_HOMEPAGE_FAQS,
                liveReviews: DEFAULT_TRUSTED_REVIEWS.reviews
            };
        }
    });
}

export async function fetchHomepageCallAssistConfig(supabaseClient = null) {
    const now = Date.now();
    if (homepageCallAssistCache.data && (now - homepageCallAssistCache.timestamp < CACHE_TTL_MS)) {
        return homepageCallAssistCache.data;
    }

    return dedupeInFlight('homepageCallAssist', async () => {
        try {
            const extra = await fetchHomepageExtraConfig(supabaseClient);
            const cfg = sanitizeCallAssist(extra?.callAssist || DEFAULT_CALL_ASSIST);
            homepageCallAssistCache = { data: cfg, timestamp: Date.now() };
            return cfg;
        } catch (_) {
            return DEFAULT_CALL_ASSIST;
        }
    });
}

export async function fetchHomepageSectionsConfig(supabaseClient = null) {
    const now = Date.now();
    if (homepageSectionsCache.data && (now - homepageSectionsCache.timestamp < CACHE_TTL_MS)) {
        return homepageSectionsCache.data;
    }

    return dedupeInFlight('homepageSections', async () => {
        try {
            const extra = await fetchHomepageExtraConfig(supabaseClient);
            const raw = Array.isArray(extra?.sections) ? extra.sections : [];
            const sections = raw
                .map((s, idx) => sanitizeHomepageSection(s, idx))
                .filter(s => s.enabled !== false);

            homepageSectionsCache = { data: sections, timestamp: Date.now() };
            return sections;
        } catch (_) {
            return [];
        }
    });
}

export async function fetchHeroSlidesConfig(supabaseClient = null) {
    const now = Date.now();
    if (heroSlidesCache.data && (now - heroSlidesCache.timestamp < CACHE_TTL_MS)) {
        return heroSlidesCache.data;
    }

    return dedupeInFlight('heroSlides', async () => {
        const supabase = supabaseClient || createServerSupabase();
        if (!supabase) return null;

        try {
            const { data } = await supabase
                .from('website_section_configs')
                .select('*')
                .eq('section_id', 'ecom-v2-hero')
                .maybeSingle();

            const config = data?.extra_config || data?.config;
            const slides = Array.isArray(config?.slides) && config.slides.length > 0
                ? config.slides.filter(s => s && s.active !== false)
                : null;

            if (slides) {
                heroSlidesCache = { data: slides, timestamp: Date.now() };
                return slides;
            }
            return null;
        } catch (_) {
            return null;
        }
    });
}

export async function fetchHomepageBrandLogos(supabaseClient = null) {
    const now = Date.now();
    if (homepageBrandLogosCache.data && (now - homepageBrandLogosCache.timestamp < CACHE_TTL_MS)) {
        return homepageBrandLogosCache.data;
    }

    return dedupeInFlight('homepageBrandLogos', async () => {
        try {
            const extra = await fetchHomepageExtraConfig(supabaseClient);
            const logos = extra?.logos;
            const result = {
                dayModeLogo: logos?.dayModeLogo || '/images/logos/logo-day.png',
                darkModeLogo: logos?.darkModeLogo || logos?.dayModeLogo || '/images/logos/logo-dark.png',
                altText: logos?.altText || 'Sorted Solutions'
            };
            homepageBrandLogosCache = { data: result, timestamp: Date.now() };
            return result;
        } catch (_) {
            return { dayModeLogo: '/images/logos/logo-day.png', darkModeLogo: '/images/logos/logo-dark.png', altText: 'Sorted Solutions' };
        }
    });
}

/**
 * Fetches dynamic category & subcategory configurations from Supabase `website_section_configs`.
 * Overlays:
 * - 3-image sliding thumbnails for categories (`ecom-v2-homepage` / `ecom-v2-thumbnails`)
 * - Subcategory custom names, custom thumbnails/slides, and excluded/deleted subcategories (`ecom-v2-sub-%`)
 */
export async function fetchDynamicCatalogConfig(supabaseClient = null) {
    const now = Date.now();
    if (dynamicCatalogCache.data && (now - dynamicCatalogCache.timestamp < CACHE_TTL_MS)) {
        return dynamicCatalogCache.data;
    }

    const supabase = supabaseClient || createServerSupabase();
    if (!supabase) return V2_CATEGORIES;

    try {
        const [hpExtra, thumbRes, subcatRes, catPagesRes] = await Promise.all([
            fetchHomepageExtraConfig(supabase),
            supabase.from('website_section_configs').select('extra_config').eq('section_id', 'ecom-v2-thumbnails').maybeSingle(),
            supabase.from('website_section_configs').select('section_id, extra_config').like('section_id', 'ecom-v2-sub-%'),
            supabase.from('website_section_configs').select('section_id, extra_config').like('section_id', 'ecom-v2-cat-%')
        ]);

        const thumbRow = thumbRes.data;
        const savedThumbnails = hpExtra?.categories || thumbRow?.extra_config?.categories || {};
        const subcatRows = Array.isArray(subcatRes.data) ? subcatRes.data : [];
        const catPageRows = Array.isArray(catPagesRes.data) ? catPagesRes.data : [];

        const subConfigMap = new Map();
        const customSubcategoriesByCat = {};
        const categoryPageSubcatsMap = new Map();

        // Index category pages subcategories
        catPageRows.forEach(row => {
            const catSlug = row.section_id.replace('ecom-v2-cat-', '');
            if (Array.isArray(row.extra_config?.subcategories)) {
                categoryPageSubcatsMap.set(catSlug, row.extra_config.subcategories);
            }
        });

        subcatRows.forEach(row => {
            const cfg = row.extra_config;
            if (!cfg) return;

            const sectionKey = row.section_id.replace('ecom-v2-sub-', '');
            const catSlug = cfg.categorySlug || sectionKey.split('-')[0];
            const subSlug = cfg.subcategorySlug || sectionKey.substring(catSlug.length + 1);
            const fullKey = `${catSlug}/${subSlug}`;

            subConfigMap.set(fullKey, {
                ...cfg,
                sectionId: row.section_id,
                catSlug,
                subSlug
            });

            if (cfg.isCustomCreated) {
                if (!customSubcategoriesByCat[catSlug]) customSubcategoriesByCat[catSlug] = [];
                customSubcategoriesByCat[catSlug].push({
                    slug: subSlug,
                    name: cfg.subcategoryName || subSlug.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
                    headline: cfg.hero?.title || `${cfg.subcategoryName || subSlug} Service`,
                    shortDesc: cfg.hero?.subtitle || '',
                    icon: cfg.thumbnailUrl || cfg.hero?.mediaUrl || '/images/services/ac_3d.png',
                    thumbnailSlides: Array.isArray(cfg.thumbnailSlides) ? cfg.thumbnailSlides : [],
                    isDeleted: Boolean(cfg.isDeleted)
                });
            }
        });

        const dynamicCats = V2_CATEGORIES.map(cat => {
            const thumbCfg = savedThumbnails[cat.slug] || {};
            const categorySlides = Array.isArray(thumbCfg.slides) && thumbCfg.slides.length > 0
                ? thumbCfg.slides
                : [
                    { id: `${cat.slug}-1`, url: cat.icon, title: cat.name },
                    { id: `${cat.slug}-2`, url: cat.banner, title: 'Doorstep Care' }
                ];

            let resolvedSubcategories = [];

            if (categoryPageSubcatsMap.has(cat.slug)) {
                const pageSubcats = categoryPageSubcatsMap.get(cat.slug) || [];
                resolvedSubcategories = pageSubcats
                    .filter(s => !s.isDeleted && s.enabled !== false)
                    .map(s => {
                        const subSlides = Array.isArray(s.thumbnailSlides) && s.thumbnailSlides.length > 0
                            ? s.thumbnailSlides
                            : (s.icon ? [{ id: '1', url: s.icon, title: s.name }] : []);
                        return {
                            ...s,
                            slug: s.slug,
                            name: s.name,
                            shortDesc: s.shortDesc || '',
                            icon: s.icon || cat.icon || '/images/services/ac_3d.png',
                            thumbnailSlides: subSlides,
                            isCustomized: true
                        };
                    });
            } else {
                (cat.subcategories || []).forEach(sub => {
                    const override = subConfigMap.get(`${cat.slug}/${sub.slug}`);
                    if (override?.isDeleted) {
                        return; // Exclude deleted subcategory
                    }

                    const subSlides = Array.isArray(override?.thumbnailSlides) && override.thumbnailSlides.length > 0
                        ? override.thumbnailSlides
                        : (override?.thumbnailUrl ? [{ id: 'sub-1', url: override.thumbnailUrl }] : []);

                    resolvedSubcategories.push({
                        ...sub,
                        name: override?.subcategoryName || sub.name,
                        icon: override?.thumbnailUrl || sub.icon,
                        thumbnailSlides: subSlides,
                        headline: override?.hero?.title || sub.headline,
                        shortDesc: override?.hero?.subtitle || sub.shortDesc,
                        isCustomized: Boolean(override)
                    });
                });

                const customForCat = customSubcategoriesByCat[cat.slug] || [];
                customForCat.forEach(cSub => {
                    if (!cSub.isDeleted && !resolvedSubcategories.some(s => s.slug === cSub.slug)) {
                        resolvedSubcategories.push(cSub);
                    }
                });
            }

            return {
                ...cat,
                thumbnailSlides: categorySlides,
                thumbnailInterval: thumbCfg.interval || 3500,
                thumbnailDirection: thumbCfg.directionStyle || 'multidirectional',
                subcategories: resolvedSubcategories
            };
        });

        dynamicCatalogCache = { data: dynamicCats, timestamp: now };
        return dynamicCats;
    } catch (err) {
        console.error('[fetchDynamicCatalogConfig] Error:', err);
        return V2_CATEGORIES;
    }
}

/**
 * Fetches all active website-published inventory items (strictly subtype = 'web').
 */
export async function fetchPublishedWebServices({ categorySlug = null, query = null, supabaseClient = null } = {}) {
    const now = Date.now();
    let allServices, categoryCounts, dynamicCategories, logos;

    if (publishedServicesCache.data && (now - publishedServicesCache.timestamp < CACHE_TTL_MS)) {
        ({ allServices, categoryCounts, dynamicCategories, logos } = publishedServicesCache.data);
    } else {
        ({ allServices, categoryCounts, dynamicCategories, logos } = await dedupeInFlight('publishedWebServices', async () => {
            const supabase = supabaseClient || createServerSupabase();
            if (!supabase) {
                return {
                    allServices: [],
                    categoryCounts: {},
                    dynamicCategories: V2_CATEGORIES,
                    logos: null,
                };
            }

            try {
                const [invRes, dynamicCats, hpLogos] = await Promise.all([
                    supabase
                        .from('inventory')
                        .select(WEB_SERVICE_SELECT_FIELDS)
                        .eq('subtype', 'web')
                        .eq('status', 'active')
                        .order('name', { ascending: true }),
                    fetchDynamicCatalogConfig(supabase),
                    fetchHomepageBrandLogos(supabase)
                ]);

                if (invRes.error) throw invRes.error;

                const mappedServices = (invRes.data || []).map(normalizeWebServiceItem);
                const counts = {};
                mappedServices.forEach(item => {
                    counts[item.categorySlug] = (counts[item.categorySlug] || 0) + 1;
                });

                const result = {
                    allServices: mappedServices,
                    categoryCounts: counts,
                    dynamicCategories: dynamicCats,
                    logos: hpLogos
                };
                publishedServicesCache = {
                    data: result,
                    timestamp: Date.now()
                };
                return result;
            } catch (err) {
                console.error('[fetchPublishedWebServices] Error:', err);
                if (publishedServicesCache.data) {
                    return publishedServicesCache.data;
                }
                return {
                    allServices: [],
                    categoryCounts: {},
                    dynamicCategories: V2_CATEGORIES,
                    logos: null,
                };
            }
        }));
    }

    const categories = (dynamicCategories || []).map(cat => ({
        ...cat,
        count: categoryCounts[cat.slug] || 0,
    }));

    let services = allServices;
    const catParam = (categorySlug || '').trim().toLowerCase();
    if (catParam && catParam !== 'all' && catParam !== ALL_SERVICES_PAGE_SLUG) {
        const matched = getCategoryBySlug(catParam);
        if (matched) {
            services = services.filter(item => item.categorySlug === matched.slug);
        } else {
            services = services.filter(
                item =>
                    item.categorySlug === catParam ||
                    item.dbCategory.toLowerCase() === catParam
            );
        }
    }

    const q = (query || '').trim().toLowerCase();
    if (q) {
        services = services.filter(
            item =>
                item.name.toLowerCase().includes(q) ||
                item.categoryName.toLowerCase().includes(q) ||
                item.subgroup.toLowerCase().includes(q) ||
                item.description.toLowerCase().includes(q)
        );
    }

    return {
        categories,
        services,
        categoryCounts,
        totalPublished: allServices.length,
        logos
    };
}
