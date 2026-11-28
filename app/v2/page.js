import { fetchPublishedWebServices, fetchHeroSlidesConfig, fetchHomepageSectionsConfig } from '@/lib/v2/serverCatalog';
import V2HomeClient from '@/components/v2/V2HomeClient';

export const dynamic = 'force-dynamic';

export default async function V2HomePage() {
    let services = [];
    let categories = [];
    let logos = null;
    let heroSlides = null;
    let homepageSections = [];

    try {
        const [data, loadedHeroSlides, loadedSections] = await Promise.all([
            fetchPublishedWebServices(),
            fetchHeroSlidesConfig(),
            fetchHomepageSectionsConfig()
        ]);
        services = data.services;
        categories = data.categories || [];
        logos = data.logos || null;
        heroSlides = loadedHeroSlides;
        homepageSections = loadedSections || [];
    } catch (err) {
        console.error('[V2HomePage] Failed to load web services:', err?.message);
    }

    return (
        <V2HomeClient
            services={services}
            categories={categories}
            initialLogos={logos}
            initialHeroSlides={heroSlides}
            homepageSections={homepageSections}
        />
    );
}
