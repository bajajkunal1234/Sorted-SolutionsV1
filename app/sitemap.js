/**
 * Dynamic Sitemap — served at /sitemap.xml by Next.js App Router.
 *
 * Combines:
 *  1. Core storefront pages (/, /services, /booking, /contact, /terms, /privacy, /accessibility)
 *  2. Live V2 catalog categories & subcategories (from website_section_configs + catalogConfig)
 *  3. Active Location & Sub-location SEO pages from page_settings
 *
 * Redirected legacy slugs (e.g. old V1 subcategory renames) are excluded so
 * Google Search Console only receives clean HTTP 200 canonical URLs.
 */

import { createServerSupabase } from '@/lib/supabase-server';
import { fetchDynamicCatalogConfig } from '@/lib/v2/serverCatalog';

export const dynamic = 'force-dynamic';
export const revalidate = 3600; // Regenerate at most once per hour

const BASE_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://sortedsolutions.in').replace(/\/$/, '');

const KNOWN_LOCS = [
    'andheri', 'malad', 'jogeshwari', 'kandivali', 'goregaon',
    'ville-parle', 'santacruz', 'bandra', 'khar', 'mahim',
    'dadar', 'powai', 'saki-naka', 'ghatkopar', 'kurla',
];

function locationPageIdToUrl(pageId) {
    if (!pageId) return null;

    if (pageId === 'loc-andheri-v2') {
        return '/location/andheri';
    }
    if (pageId.startsWith('loc-')) {
        return `/location/${pageId.replace('loc-', '')}`;
    }

    if (pageId === 'sloc-andheri-water-purifier-repairs') {
        return '/location/andheri/water-purifier-repair';
    }
    if (pageId.startsWith('sloc-')) {
        const rest = pageId.replace('sloc-', '');
        const loc = KNOWN_LOCS.find(l => rest.startsWith(l + '-'));
        if (loc) return `/location/${loc}/${rest.slice(loc.length + 1)}`;
        return null;
    }

    return null;
}

async function fetchLocationPages(supabase) {
    if (!supabase) return [];
    try {
        const { data, error } = await supabase
            .from('page_settings')
            .select('page_id, page_type, updated_at')
            .in('page_type', ['location', 'sublocation', 'loc', 'sub-loc'])
            .order('page_type', { ascending: true })
            .limit(2000);

        if (error) {
            console.error('[sitemap] page_settings fetch error:', error.message);
            return [];
        }
        return data || [];
    } catch (err) {
        console.error('[sitemap] fetchLocationPages error:', err.message);
        return [];
    }
}

export default async function sitemap() {
    const now = new Date().toISOString();
    const supabase = createServerSupabase();

    const [dynamicCats, locationRows] = await Promise.all([
        fetchDynamicCatalogConfig(supabase).catch(() => []),
        fetchLocationPages(supabase),
    ]);

    const entries = [];
    const seenUrls = new Set();

    const addEntry = (path, { lastModified = now, changeFrequency = 'weekly', priority = 0.7 } = {}) => {
        const cleanPath = path.startsWith('/') ? path : `/${path}`;
        const fullUrl = `${BASE_URL}${cleanPath === '/' ? '/' : cleanPath}`;
        if (seenUrls.has(fullUrl)) return;
        seenUrls.add(fullUrl);
        entries.push({ url: fullUrl, lastModified, changeFrequency, priority });
    };

    // 1. Core Static Pages
    addEntry('/',              { changeFrequency: 'daily',   priority: 1.0 });
    addEntry('/services',      { changeFrequency: 'weekly',  priority: 0.95 });
    addEntry('/booking',       { changeFrequency: 'weekly',  priority: 0.85 });
    addEntry('/contact',       { changeFrequency: 'monthly', priority: 0.7 });
    addEntry('/terms',         { changeFrequency: 'yearly',  priority: 0.3 });
    addEntry('/privacy',       { changeFrequency: 'yearly',  priority: 0.3 });
    addEntry('/accessibility', { changeFrequency: 'yearly',  priority: 0.2 });

    // 2. Live V2 Category & Subcategory Pages
    (dynamicCats || []).forEach(cat => {
        addEntry(`/services/${cat.slug}`, { changeFrequency: 'weekly', priority: 0.9 });
        (cat.subcategories || []).forEach(sub => {
            if (!sub.isDeleted && sub.enabled !== false) {
                addEntry(`/services/${cat.slug}/${sub.slug}`, { changeFrequency: 'weekly', priority: 0.85 });
            }
        });
    });

    // 3. Active Location & Sub-location Pages from page_settings
    const priorityMap = {
        location: 0.8, loc: 0.8,
        sublocation: 0.75, 'sub-loc': 0.75,
    };

    locationRows.forEach(page => {
        const url = locationPageIdToUrl(page.page_id);
        if (!url) return;

        let lastModifiedDate = now;
        if (page.updated_at) {
            try {
                const dateStr = page.updated_at.endsWith('Z') ? page.updated_at : `${page.updated_at}Z`;
                lastModifiedDate = new Date(dateStr).toISOString();
            } catch (_) {
                lastModifiedDate = now;
            }
        }

        addEntry(url, {
            lastModified: lastModifiedDate,
            changeFrequency: 'weekly',
            priority: priorityMap[page.page_type] ?? 0.75,
        });
    });

    return entries;
}
