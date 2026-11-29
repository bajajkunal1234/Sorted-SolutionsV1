import { fetchPublishedWebServices, fetchHeroSlidesConfig, fetchHomepageSectionsConfig, fetchHomepageCallAssistConfig } from '@/lib/v2/serverCatalog';
import V2HomeClient from '@/components/v2/V2HomeClient';

export const dynamic = 'force-dynamic';

export default async function V2HomePage() {
    let services = [];
    let categories = [];
    let logos = null;
    let heroSlides = null;
    let homepageSections = [];
    let callAssist = null;

    try {
        const [data, loadedHeroSlides, loadedSections, loadedCallAssist] = await Promise.all([
            fetchPublishedWebServices(),
            fetchHeroSlidesConfig(),
            fetchHomepageSectionsConfig(),
            fetchHomepageCallAssistConfig()
        ]);
        services = data.services;
        categories = data.categories || [];
        logos = data.logos || null;
        heroSlides = loadedHeroSlides;
        homepageSections = loadedSections || [];
        callAssist = loadedCallAssist || null;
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
            callAssist={callAssist}
        />
    );
}
