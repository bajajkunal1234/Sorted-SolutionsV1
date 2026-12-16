import { notFound } from 'next/navigation';
import { getCategoryOrHubBySlug } from '@/lib/v2/catalogConfig';
import { loadV2RateCardPageData } from '@/lib/v2/rateCardLoader';
import { createServerSupabase } from '@/lib/supabase-server';
import RateCardView from '@/components/v2/RateCardView';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
    const slug = params.category;
    const category = getCategoryOrHubBySlug(slug);
    if (!category) {
        return { title: 'Standard Rate Card | Sorted Solutions' };
    }
    return {
        title: `${category.name} Standard Rate Card & Spare Parts Price List | Sorted Solutions Mumbai`,
        description: `View transparent spare part prices and labour charges for ${category.name} repair in Mumbai.`,
        alternates: {
            canonical: `/services/${category.slug}/rate-card`,
        },
    };
}

export default async function CategoryRateCardPage({ params }) {
    const slug = params.category;
    const supabase = createServerSupabase();
    const loaded = await loadV2RateCardPageData(slug, supabase);

    if (!loaded) {
        notFound();
    }

    return (
        <RateCardView
            category={loaded.category}
            rateCard={loaded.rateCard}
            heroTitle={loaded.heroTitle}
        />
    );
}
