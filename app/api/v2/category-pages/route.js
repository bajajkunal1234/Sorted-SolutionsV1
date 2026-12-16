import { createServerSupabase } from '@/lib/supabase-server';
import { NextResponse } from 'next/server';
import {
    ALL_SERVICES_PAGE_SLUG,
    V2_ALL_SERVICES_CATEGORY,
} from '@/lib/v2/catalogConfig';
import { fetchDynamicCatalogConfig } from '@/lib/v2/serverCatalog';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const supabase = createServerSupabase();
        const savedMap = new Map();
        const savedSubCountMap = new Map();

        if (supabase) {
            const { data } = await supabase
                .from('website_section_configs')
                .select('section_id, extra_config, updated_at')
                .like('section_id', 'ecom-v2-cat-%');

            (data || []).forEach(row => {
                const slug = row.section_id.replace('ecom-v2-cat-', '');
                savedMap.set(slug, row.updated_at);
                if (Array.isArray(row.extra_config?.subcategories)) {
                    savedSubCountMap.set(slug, row.extra_config.subcategories.length);
                }
            });
        }

        const dynamicCats = await fetchDynamicCatalogConfig(supabase);

        const allServicesPage = {
            id: `ecom-v2-cat-${ALL_SERVICES_PAGE_SLUG}`,
            sectionId: `ecom-v2-cat-${ALL_SERVICES_PAGE_SLUG}`,
            categorySlug: ALL_SERVICES_PAGE_SLUG,
            categoryName: V2_ALL_SERVICES_CATEGORY.name,
            url: '/services',
            cleanUrl: '/services',
            isHubPage: true,
            icon: V2_ALL_SERVICES_CATEGORY.icon,
            accent: V2_ALL_SERVICES_CATEGORY.accent,
            banner: V2_ALL_SERVICES_CATEGORY.banner,
            subcategoriesCount: savedSubCountMap.get(ALL_SERVICES_PAGE_SLUG) ?? 0,
            isCustomized: savedMap.has(ALL_SERVICES_PAGE_SLUG),
            updatedAt: savedMap.get(ALL_SERVICES_PAGE_SLUG) || null
        };

        const pages = [
            allServicesPage,
            ...dynamicCats.map(cat => {
                const isCustomized = savedMap.has(cat.slug);
                const updatedAt = savedMap.get(cat.slug) || null;

                return {
                    id: `ecom-v2-cat-${cat.slug}`,
                    sectionId: `ecom-v2-cat-${cat.slug}`,
                    categorySlug: cat.slug,
                    categoryName: cat.name,
                    url: `/services/${cat.slug}`,
                    cleanUrl: `/${cat.slug}`,
                    isHubPage: false,
                    icon: cat.icon,
                    accent: cat.accent,
                    banner: cat.banner,
                    subcategoriesCount: savedSubCountMap.get(cat.slug) ?? (cat.subcategories || []).length,
                    isCustomized,
                    updatedAt
                };
            })
        ];

        return NextResponse.json({
            success: true,
            count: pages.length,
            pages
        });
    } catch (err) {
        console.error('[API category-pages] GET list error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
