/**
 * Human-readable sitemap at /sitemap-page
 * Protected — admin login required. Redirects to /login if not authenticated.
 * Server Component — combines live V2 catalog categories/subcategories with active location pages.
 */

import { createServerSupabase } from '@/lib/supabase-server';
import { fetchDynamicCatalogConfig } from '@/lib/v2/serverCatalog';
import { unstable_noStore as noStore } from 'next/cache';
import SitemapViewer from './SitemapViewer';
import SitemapAuthGuard from './SitemapAuthGuard';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata = {
    title: 'Sitemap | Sorted Solutions Admin',
    description: 'Admin-only sitemap viewer.',
    robots: { index: false, follow: false },
};

const STATIC_LINKS = [
    { label: 'Home',                             url: '/' },
    { label: 'All Services Catalog',             url: '/services' },
    { label: 'Quick Book Repair',                url: '/booking' },
    { label: 'About Us / Contact Us',            url: '/contact' },
    { label: 'Terms, Cancellations & Warranty',  url: '/terms' },
    { label: 'Privacy Policy',                   url: '/privacy' },
    { label: 'Accessibility',                    url: '/accessibility' },
];

const KNOWN_LOCS = [
    'andheri', 'malad', 'jogeshwari', 'kandivali', 'goregaon',
    'ville-parle', 'santacruz', 'bandra', 'khar', 'mahim',
    'dadar', 'powai', 'saki-naka', 'ghatkopar', 'kurla',
];

export default async function SitemapPage() {
    noStore();

    const supabase = createServerSupabase();
    const categories = [];
    const subcategories = [];
    const locations = [];
    const sublocations = [];

    const dynamicCats = await fetchDynamicCatalogConfig(supabase).catch(() => []);
    (dynamicCats || []).forEach(cat => {
        categories.push({ label: cat.name || cat.slug, url: `/services/${cat.slug}`, slug: cat.slug });
        (cat.subcategories || []).forEach(sub => {
            if (!sub.isDeleted && sub.enabled !== false) {
                subcategories.push({
                    catSlug: cat.slug,
                    label: sub.name || sub.slug,
                    url: `/services/${cat.slug}/${sub.slug}`,
                    slug: sub.slug,
                });
            }
        });
    });

    if (supabase) {
        const { data, error } = await supabase
            .from('page_settings')
            .select('page_id, page_type')
            .in('page_type', ['location', 'sublocation', 'loc', 'sub-loc'])
            .limit(2000);

        if (data && !error) {
            const seenLocs = new Set();
            const seenSlocs = new Set();

            data.forEach(page => {
                const id = page.page_id;

                if (id.startsWith('loc-')) {
                    const slug = id === 'loc-andheri-v2' ? 'andheri' : id.replace('loc-', '');
                    if (!seenLocs.has(slug)) {
                        seenLocs.add(slug);
                        locations.push({ label: slug, url: `/location/${slug}`, slug });
                    }
                } else if (id.startsWith('sloc-')) {
                    const normalizedId = id === 'sloc-andheri-water-purifier-repairs'
                        ? 'sloc-andheri-water-purifier-repair'
                        : id;
                    const rest = normalizedId.replace('sloc-', '');
                    const loc = KNOWN_LOCS.find(l => rest.startsWith(l + '-'));
                    if (loc) {
                        const catSlug = rest.slice(loc.length + 1);
                        const url = `/location/${loc}/${catSlug}`;
                        if (!seenSlocs.has(url)) {
                            seenSlocs.add(url);
                            sublocations.push({ locSlug: loc, catSlug, label: `${catSlug} in ${loc}`, url });
                        }
                    }
                }
            });
        }
    }

    return (
        <SitemapAuthGuard>
            <SitemapViewer
                staticLinks={STATIC_LINKS}
                categories={categories}
                subcategories={subcategories}
                locations={locations}
                sublocations={sublocations}
            />
        </SitemapAuthGuard>
    );
}
