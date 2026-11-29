import { fetchPublishedWebServices, fetchHeroSlidesConfig, fetchHomepageSectionsConfig, fetchHomepageCallAssistConfig, fetchHomepageTrustAndSeoConfig } from '@/lib/v2/serverCatalog';
import V2HomeClient from '@/components/v2/V2HomeClient';

export const dynamic = 'force-dynamic';

export default async function V2HomePage() {
    let services = [];
    let categories = [];
    let logos = null;
    let heroSlides = null;
    let homepageSections = [];
    let callAssist = null;
    let trustAndSeo = null;

    try {
        const [data, loadedHeroSlides, loadedSections, loadedCallAssist, loadedTrustAndSeo] = await Promise.all([
            fetchPublishedWebServices(),
            fetchHeroSlidesConfig(),
            fetchHomepageSectionsConfig(),
            fetchHomepageCallAssistConfig(),
            fetchHomepageTrustAndSeoConfig()
        ]);
        services = data.services;
        categories = data.categories || [];
        logos = data.logos || null;
        heroSlides = loadedHeroSlides;
        homepageSections = loadedSections || [];
        callAssist = loadedCallAssist || null;
        trustAndSeo = loadedTrustAndSeo || null;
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
            trustedReviews={trustAndSeo?.trustedReviews || null}
            liveReviews={trustAndSeo?.liveReviews || null}
            servingAreas={trustAndSeo?.servingAreas || null}
        />
    );
}
