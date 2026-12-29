/**
 * Resolves Google Ads / GBP UTM campaign & keyword parameters to the most
 * relevant V2 storefront category & appliance-type subcategory slug so paid
 * visitors land straight on the right appliance tab and pricing.
 */

const SUBCATEGORY_INTENT_RULES = [
    // AC Repair
    { categorySlug: 'ac-repair', subcategorySlug: 'window-ac', patterns: ['window ac', 'window-ac', 'window_ac'] },
    { categorySlug: 'ac-repair', subcategorySlug: 'cassette-ac', patterns: ['cassette ac', 'cassette-ac', 'cassette_ac', 'inverter ac', 'tower ac', 'ceiling ac'] },
    { categorySlug: 'ac-repair', subcategorySlug: 'split-ac', patterns: ['split ac', 'split-ac', 'split_ac'] },

    // Oven & Microwave
    { categorySlug: 'oven-repair', subcategorySlug: 'otg-oven', patterns: ['otg', 'built-in oven', 'builtin oven', 'built in oven', 'baking oven'] },
    { categorySlug: 'oven-repair', subcategorySlug: 'microwave-oven', patterns: ['microwave', 'micro oven', 'micro-oven', 'micro_oven'] },

    // Washing Machine
    { categorySlug: 'washing-machine-repair', subcategorySlug: 'front-load', patterns: ['front load', 'front-load', 'front_load'] },
    { categorySlug: 'washing-machine-repair', subcategorySlug: 'top-load', patterns: ['top load', 'top-load', 'top_load'] },
    { categorySlug: 'washing-machine-repair', subcategorySlug: 'semi-automatic', patterns: ['semi automatic', 'semi-automatic', 'semi_automatic', 'semi auto'] },

    // Refrigerator
    { categorySlug: 'refrigerator-repair', subcategorySlug: 'side-by-side', patterns: ['side by side', 'side-by-side', 'french door'] },
    { categorySlug: 'refrigerator-repair', subcategorySlug: 'double-door', patterns: ['double door', 'double-door', 'frost free'] },
    { categorySlug: 'refrigerator-repair', subcategorySlug: 'single-door', patterns: ['single door', 'single-door', 'direct cool'] },

    // Water Purifier
    { categorySlug: 'water-purifier-repair', subcategorySlug: 'uv-purifier', patterns: ['uv purifier', 'uv/uf', 'uv water'] },
    { categorySlug: 'water-purifier-repair', subcategorySlug: 'ro-purifier', patterns: ['ro purifier', 'ro water', 'ro service', 'ro repair', 'water purifier'] },

    // Hob & Chimney
    { categorySlug: 'hob-repair', subcategorySlug: 'chimney', patterns: ['chimney', 'kitchen chimney'] },
    { categorySlug: 'hob-repair', subcategorySlug: 'built-in-hob', patterns: ['hob', 'gas stove', 'cooktop'] },
];

const CATEGORY_FALLBACK_RULES = [
    { categorySlug: 'ac-repair', patterns: ['air conditioner', 'ac repair', 'ac service', 'ac install', 'ac uninstall', 'un-installation', 'uninstallation'] },
    { categorySlug: 'oven-repair', patterns: ['oven repair', 'microwave', 'otg'] },
    { categorySlug: 'washing-machine-repair', patterns: ['washing machine', 'washer repair'] },
    { categorySlug: 'refrigerator-repair', patterns: ['refrigerator', 'fridge'] },
    { categorySlug: 'water-purifier-repair', patterns: ['water purifier', 'aquaguard', 'kent ro'] },
    { categorySlug: 'hob-repair', patterns: ['gas stove', 'chimney', 'hob'] },
];

function normalizeHaystack(values = []) {
    return values
        .filter(Boolean)
        .map(v => String(v).toLowerCase().replace(/[_+]+/g, ' '))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function resolveUtmIntent({ utmCampaign = '', utmTerm = '', utmContent = '', q = '', categorySlug = '' } = {}) {
    const text = normalizeHaystack([utmCampaign, utmTerm, utmContent, q]);
    if (!text) return null;

    const scopedSubRules = categorySlug
        ? SUBCATEGORY_INTENT_RULES.filter(r => r.categorySlug === categorySlug)
        : SUBCATEGORY_INTENT_RULES;

    for (const rule of scopedSubRules) {
        if (rule.patterns.some(pat => text.includes(pat))) {
            return {
                categorySlug: rule.categorySlug,
                subcategorySlug: rule.subcategorySlug,
                targetPath: `/services/${rule.categorySlug}/${rule.subcategorySlug}`,
            };
        }
    }

    if (!categorySlug) {
        for (const rule of CATEGORY_FALLBACK_RULES) {
            if (rule.patterns.some(pat => text.includes(pat))) {
                return {
                    categorySlug: rule.categorySlug,
                    subcategorySlug: null,
                    targetPath: `/services/${rule.categorySlug}`,
                };
            }
        }
    }

    return null;
}

export function resolveSubcategoryFromUtm({ utmCampaign = '', utmTerm = '', utmContent = '', categorySlug = '', activeSubcategories = [] } = {}) {
    if (!categorySlug || !Array.isArray(activeSubcategories) || activeSubcategories.length === 0) {
        return null;
    }
    const intent = resolveUtmIntent({ utmCampaign, utmTerm, utmContent, categorySlug });
    if (!intent?.subcategorySlug) return null;

    const matched = activeSubcategories.find(
        s => String(s.slug || '').toLowerCase() === intent.subcategorySlug.toLowerCase()
    );
    return matched ? matched.slug : null;
}
