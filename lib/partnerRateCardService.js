import { V2_CATEGORIES, findCategoryForDbName, getCategoryBySlug } from '@/lib/v2/catalogConfig';
import { loadV2RateCardPageData } from '@/lib/v2/rateCardLoader';

const AC_LABOUR_CAP = 1000;
const DEFAULT_LABOUR_CAPS = {
    'ac-repair': 1000,
    'refrigerator-repair': 399,
    'washing-machine-repair': 399,
    'oven-repair': 399,
    'water-purifier-repair': 349,
    'hob-repair': 399,
};

export function resolveCategoryKeyForFee(categoryStr = '') {
    const low = String(categoryStr || '').toLowerCase();
    if (low.includes('ac') || low.includes('air conditioner')) return 'ac';
    if (low.includes('washing')) return 'washing_machine';
    if (low.includes('fridge') || low.includes('refrigerator')) return 'refrigerator';
    if (low.includes('oven') || low.includes('microwave') || low.includes('otg')) return 'oven';
    if (low.includes('water') || low.includes('purifier') || low.includes('ro')) return 'water_purifier';
    if (low.includes('hob') || low.includes('chimney') || low.includes('stove')) return 'hob';
    return 'ac';
}

export function resolveJobInspectionFee(financeSettings = {}, categoryStr = '') {
    const key = resolveCategoryKeyForFee(categoryStr);
    const catFee = Number(financeSettings?.categoryInspectionFees?.[key]);
    if (Number.isFinite(catFee) && catFee > 0) return catFee;
    const defFee = Number(financeSettings?.defaultInspectionFee);
    return Number.isFinite(defFee) && defFee > 0 ? defFee : 299;
}

/**
 * Fetches live Website Rate Cards (from website_section_configs + rateCardDefaults)
 * and active Web Services (type = 'service' in inventory), returning a normalized
 * lookup map so server endpoints always verify catalog prices.
 */
export async function fetchPartnerRateCardCatalog(supabase, categoryInput = null) {
    let targetCategories = V2_CATEGORIES;
    if (categoryInput) {
        const matched = getCategoryBySlug(categoryInput) || findCategoryForDbName(categoryInput);
        if (matched) targetCategories = [matched];
    }

    const pages = await Promise.all(
        targetCategories.map(cat => loadV2RateCardPageData(cat.slug, supabase))
    );

    const { data: webServices } = await supabase
        .from('inventory')
        .select('id, name, sku, type, subtype, category, job_type, sale_price, tax_rate, unit_of_measure, web_details')
        .eq('type', 'service')
        .neq('status', 'archived')
        .order('name', { ascending: true });

    const categories = [];
    const itemsById = {};

    for (const page of pages) {
        if (!page || !page.category) continue;
        const slug = page.category.slug;
        const rateItems = (page.rateCard?.items || []).map(it => {
            const entry = {
                id: String(it.id),
                name: it.name,
                group: it.group || 'Standard Parts',
                price: Number(it.price) || 0,
                labour: Number(it.labour) || 0,
                categorySlug: slug,
                categoryName: page.category.name,
                source: 'rate_card',
                itemType: 'product',
            };
            itemsById[entry.id] = entry;
            return entry;
        });

        const matchingServices = (webServices || [])
            .filter(svc => {
                const matchedCat = findCategoryForDbName(svc.category);
                return matchedCat?.slug === slug;
            })
            .map(svc => {
                const entry = {
                    id: `svc:${svc.id}`,
                    productId: svc.id,
                    name: svc.name,
                    group: svc.job_type ? `Service · ${svc.job_type}` : 'Service Packages',
                    price: Number(svc.sale_price) || 0,
                    labour: 0,
                    categorySlug: slug,
                    categoryName: page.category.name,
                    source: 'website_service',
                    itemType: 'service',
                };
                itemsById[entry.id] = entry;
                return entry;
            });

        categories.push({
            slug,
            name: page.category.name,
            title: page.rateCard?.title || `${page.category.name} Rate Card`,
            labourNote: page.rateCard?.labourNote || '',
            labourCap: DEFAULT_LABOUR_CAPS[slug] ?? AC_LABOUR_CAP,
            items: [...matchingServices, ...rateItems],
        });
    }

    return { categories, itemsById };
}

/**
 * Validates and compiles Partner Quotation line items strictly on the server.
 * Catalog items keep server-enforced prices; off-catalog items trigger Company Approval.
 */
export function compilePartnerQuoteLines({
    itemsById = {},
    selectedCatalogItems = [],
    offCatalogItems = [],
    categorySlug = 'ac-repair',
}) {
    const compiledLines = [];
    let catalogSubtotal = 0;
    let totalSeparateLabour = 0;

    for (const sel of selectedCatalogItems || []) {
        const refId = String(sel.id || sel.catalogId || '');
        const catalogEntry = itemsById[refId];
        if (!catalogEntry) {
            throw new Error(`Item "${sel.name || refId}" is not in the live Website Rate Card. Please submit it as an Out-of-Price-List part.`);
        }
        const qty = Math.max(1, Number(sel.qty) || 1);
        const unitPrice = Number(catalogEntry.price) || 0;
        const unitLabour = Number(catalogEntry.labour) || 0;
        const linePartTotal = unitPrice * qty;
        const lineLabourTotal = unitLabour * qty;

        catalogSubtotal += linePartTotal;
        totalSeparateLabour += lineLabourTotal;

        compiledLines.push({
            id: catalogEntry.id,
            catalogId: catalogEntry.id,
            productId: null, // Explicitly null so company warehouse stock is never touched
            source: catalogEntry.source,
            categorySlug: catalogEntry.categorySlug,
            description: catalogEntry.name,
            group: catalogEntry.group,
            qty,
            rate: unitPrice,
            labour: unitLabour,
            taxRate: 0,
            total: linePartTotal,
            isCharge: catalogEntry.itemType === 'service',
            isOffCatalog: false,
        });
    }

    // Add single aggregated capped labour line when rate card items declare separate labour
    const labourCap = DEFAULT_LABOUR_CAPS[categorySlug] ?? AC_LABOUR_CAP;
    const cappedLabour = Math.min(totalSeparateLabour, labourCap);
    if (cappedLabour > 0) {
        catalogSubtotal += cappedLabour;
        compiledLines.push({
            id: `labour:${categorySlug}`,
            productId: null,
            source: 'rate_card_labour',
            description: `Technician Labour Charge (Capped at ₹${labourCap})`,
            group: 'Labour',
            qty: 1,
            rate: cappedLabour,
            labour: 0,
            taxRate: 0,
            total: cappedLabour,
            isCharge: true,
            isOffCatalog: false,
        });
    }

    const sanitizedOffCatalog = [];
    let offCatalogSubtotal = 0;

    for (let idx = 0; idx < (offCatalogItems || []).length; idx++) {
        const raw = offCatalogItems[idx];
        const name = String(raw.name || raw.description || '').trim();
        const qty = Math.max(1, Number(raw.qty) || 1);
        const proposedRate = Number(raw.proposedRate ?? raw.rate ?? 0);
        const reason = String(raw.reason || '').trim();

        if (!name || proposedRate <= 0) {
            throw new Error('Every out-of-price-list part requires a valid name and price > ₹0.');
        }

        const lineTotal = qty * proposedRate;
        offCatalogSubtotal += lineTotal;

        const offEntry = {
            id: `offcat:${Date.now()}:${idx}`,
            productId: null,
            source: 'off_catalog',
            description: name,
            spec: String(raw.spec || '').trim(),
            reason,
            photoUrl: raw.photoUrl || null,
            qty,
            rate: proposedRate,
            taxRate: 0,
            total: lineTotal,
            isCharge: false,
            isOffCatalog: true,
        };
        sanitizedOffCatalog.push(offEntry);
        compiledLines.push(offEntry);
    }

    const subtotal = catalogSubtotal + offCatalogSubtotal;
    return {
        items: compiledLines,
        offCatalogItems: sanitizedOffCatalog,
        hasOffCatalogItems: sanitizedOffCatalog.length > 0,
        catalogSubtotal,
        offCatalogSubtotal,
        cappedLabour,
        subtotal,
        totalAmount: subtotal,
    };
}
