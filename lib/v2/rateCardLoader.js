import { createServerSupabase } from '@/lib/supabase-server';
import { getCategoryOrHubBySlug } from '@/lib/v2/catalogConfig';
import { getRateCardDefaultConfig } from '@/lib/v2/rateCardDefaults';

/**
 * Loads live Rate Card data for a category from Supabase `website_section_configs`
 * (`ecom-v2-cat-<slug>`) with fallback to `getRateCardDefaultConfig`.
 */
export async function loadV2RateCardPageData(categorySlug, supabaseClient = null) {
    const category = getCategoryOrHubBySlug(categorySlug);
    if (!category) return null;

    const supabase = supabaseClient || createServerSupabase();
    let savedConfig = null;

    if (supabase) {
        try {
            const { data } = await supabase
                .from('website_section_configs')
                .select('extra_config')
                .eq('section_id', `ecom-v2-cat-${category.slug}`)
                .maybeSingle();
            savedConfig = data?.extra_config || null;
        } catch (_) {
            savedConfig = null;
        }
    }

    const defaultRateCard = getRateCardDefaultConfig(category.slug, category.name);
    const savedRateCard = savedConfig?.rateCard;

    const rateCard = savedRateCard ? {
        enabled: savedRateCard.enabled !== false,
        title: savedRateCard.title || defaultRateCard.title,
        labourNote: savedRateCard.labourNote ?? defaultRateCard.labourNote,
        items: Array.isArray(savedRateCard.items)
            ? savedRateCard.items
            : defaultRateCard.items
    } : defaultRateCard;

    return {
        category,
        rateCard,
        heroTitle: savedConfig?.hero?.title || `${category.name} Service & Repair`,
    };
}
