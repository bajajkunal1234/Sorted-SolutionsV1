/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    experimental: {
        instrumentationHook: true,
        serverComponentsExternalPackages: ['pdf-parse'],
    },
    async redirects() {
        return [
            // ── V2 Staging Path -> Main Root (301 Permanent) ──
            { source: '/v2', destination: '/', permanent: true },
            { source: '/v2/:path*', destination: '/:path*', permanent: true },

            // ── V1 -> V2 Renamed Subcategory Slugs ──
            { source: '/services/hob-repair/in-built-hobs', destination: '/services/hob-repair/built-in-hob', permanent: true },
            { source: '/services/water-purifier-repair/domestic-ro-water-purifier', destination: '/services/water-purifier-repair/ro-purifier', permanent: true },
            { source: '/services/water-purifier-repair/commercial-plant-water-purifiers', destination: '/services/water-purifier-repair/ro-purifier', permanent: true },
            { source: '/services/refrigerator-repair/freezer', destination: '/services/refrigerator-repair', permanent: true },

            // ── Bare Subcategory Slugs (Legacy / Direct Links) ──
            { source: '/services/split-ac', destination: '/services/ac-repair/split-ac', permanent: true },
            { source: '/services/window-ac', destination: '/services/ac-repair/window-ac', permanent: true },
            { source: '/services/cassette-ac', destination: '/services/ac-repair/cassette-ac', permanent: true },
            { source: '/services/front-load', destination: '/services/washing-machine-repair/front-load', permanent: true },
            { source: '/services/top-load', destination: '/services/washing-machine-repair/top-load', permanent: true },
            { source: '/services/semi-automatic', destination: '/services/washing-machine-repair/semi-automatic', permanent: true },
            { source: '/services/single-door', destination: '/services/refrigerator-repair/single-door', permanent: true },
            { source: '/services/double-door', destination: '/services/refrigerator-repair/double-door', permanent: true },
            { source: '/services/side-by-side', destination: '/services/refrigerator-repair/side-by-side', permanent: true },
            { source: '/services/freezer', destination: '/services/refrigerator-repair', permanent: true },
            { source: '/services/microwave-oven', destination: '/services/oven-repair/microwave-oven', permanent: true },
            { source: '/services/otg-oven', destination: '/services/oven-repair/otg-oven', permanent: true },
            { source: '/services/built-in-oven', destination: '/services/oven-repair/built-in-oven', permanent: true },
            { source: '/services/commercial-ovens', destination: '/services/oven-repair/commercial-ovens', permanent: true },
            { source: '/services/ro-purifier', destination: '/services/water-purifier-repair/ro-purifier', permanent: true },
            { source: '/services/uv-purifier', destination: '/services/water-purifier-repair/uv-purifier', permanent: true },
            { source: '/services/domestic-ro-water-purifier', destination: '/services/water-purifier-repair/ro-purifier', permanent: true },
            { source: '/services/commercial-plant-water-purifiers', destination: '/services/water-purifier-repair/ro-purifier', permanent: true },
            { source: '/services/built-in-hob', destination: '/services/hob-repair/built-in-hob', permanent: true },
            { source: '/services/in-built-hobs', destination: '/services/hob-repair/built-in-hob', permanent: true },

            // ── Location Slug Normalizations & Legacy Short Service Slugs ──
            { source: '/location/andheri-v2', destination: '/location/andheri', permanent: true },
            { source: '/location/andheri/water-purifier-repairs', destination: '/location/andheri/water-purifier-repair', permanent: true },
            { source: '/location/:loc/ac', destination: '/location/:loc/ac-repair', permanent: true },
            { source: '/location/:loc/wm', destination: '/location/:loc/washing-machine-repair', permanent: true },
            { source: '/location/:loc/washing-machine', destination: '/location/:loc/washing-machine-repair', permanent: true },
            { source: '/location/:loc/fridge', destination: '/location/:loc/refrigerator-repair', permanent: true },
            { source: '/location/:loc/refrigerator', destination: '/location/:loc/refrigerator-repair', permanent: true },
            { source: '/location/:loc/oven', destination: '/location/:loc/oven-repair', permanent: true },
            { source: '/location/:loc/microwave', destination: '/location/:loc/oven-repair', permanent: true },
            { source: '/location/:loc/ro', destination: '/location/:loc/water-purifier-repair', permanent: true },
            { source: '/location/:loc/waterpurifier', destination: '/location/:loc/water-purifier-repair', permanent: true },
            { source: '/location/:loc/water-purifier', destination: '/location/:loc/water-purifier-repair', permanent: true },
            { source: '/location/:loc/hob', destination: '/location/:loc/hob-repair', permanent: true },
            { source: '/location/:loc/gas-stove', destination: '/location/:loc/hob-repair', permanent: true },

            // ── AC Repair (Legacy Wix) ──
            { source: '/ac-repair', destination: '/services/ac-repair', permanent: true },
            { source: '/service-page/split-a-c-installation', destination: '/services/ac-repair/split-ac', permanent: true },
            { source: '/service-page/foam-jet-ac-servicing', destination: '/services/ac-repair', permanent: true },
            { source: '/service-page/ac-water-leakage-repair', destination: '/services/ac-repair', permanent: true },
            { source: '/service-page/ac-less-no-cooling-solution', destination: '/services/ac-repair', permanent: true },
            { source: '/service-page/ac-power-issue-repair', destination: '/services/ac-repair', permanent: true },
            { source: '/service-page/ac-noise-smell-issue-repair', destination: '/services/ac-repair', permanent: true },

            // ── Refrigerator Repair (Legacy Wix) ──
            { source: '/refrigerator-repair', destination: '/services/refrigerator-repair', permanent: true },
            { source: '/fridge-repair', destination: '/services/refrigerator-repair', permanent: true },

            // ── Washing Machine (Legacy Wix) ──
            { source: '/washing-machine-repair', destination: '/services/washing-machine-repair', permanent: true },
            { source: '/wm-repair', destination: '/services/washing-machine-repair', permanent: true },
            { source: '/service-page/fully-automatic-check-up-top-load-1', destination: '/services/washing-machine-repair/top-load', permanent: true },
            { source: '/service-page/semi-automatic-check-up', destination: '/services/washing-machine-repair/semi-automatic', permanent: true },

            // ── Oven Repair (Legacy Wix) ──
            { source: '/oven-repair', destination: '/services/oven-repair', permanent: true },
            { source: '/microwave-repair', destination: '/services/oven-repair', permanent: true },
            { source: '/service-page/microwave-check-up-not-heating', destination: '/services/oven-repair/microwave-oven', permanent: true },

            // ── Water Purifier Repair (Legacy Wix) ──
            { source: '/water-purifier-repair', destination: '/services/water-purifier-repair', permanent: true },
            { source: '/ro-repair', destination: '/services/water-purifier-repair', permanent: true },
            { source: '/service-page/water-purifier-regular-service', destination: '/services/water-purifier-repair/ro-purifier', permanent: true },

            // ── Hob Repair (Legacy Wix) ──
            { source: '/hob-repair', destination: '/services/hob-repair', permanent: true },
            { source: '/gas-stove-hoobtop-repair', destination: '/services/hob-repair', permanent: true },
            { source: '/service-page/hob-top-check-up', destination: '/services/hob-repair', permanent: true },
            { source: '/service-page/gas-stove-check-up', destination: '/services/hob-repair', permanent: true },

            // ── Discontinued / Orphaned Wix Pages -> Homepage ──
            { source: '/service-page/induction-cooktop-repair-solutions', destination: '/', permanent: true },
            { source: '/service-page/kettle-repair-solutions', destination: '/', permanent: true },
            { source: '/service-page/mixer-grinder-juicer-body-change', destination: '/', permanent: true },
            { source: '/service-page/decorative-fan-un-installation', destination: '/', permanent: true },
            { source: '/service-page/exhaust-pedestal-tower-fan-installation', destination: '/', permanent: true },
            { source: '/service-page/geyser-service-upto-10ltr', destination: '/', permanent: true },
            { source: '/service-page/water-cooler-foul-taste-solutions', destination: '/', permanent: true },
            { source: '/water-cooler-repair', destination: '/', permanent: true },
            { source: '/smallappliances-repair', destination: '/', permanent: true },
            { source: '/service-page/:slug*', destination: '/', permanent: true },
            { source: '/booking-calendar/:slug*', destination: '/', permanent: true },
        ];
    },
    async headers() {
        return [
            {
                source: '/',
                headers: [
                    { key: 'Cache-Control', value: 'private, no-cache, no-store, max-age=0, must-revalidate, no-transform' },
                ],
            },
            {
                source: '/services/:path*',
                headers: [
                    { key: 'Cache-Control', value: 'public, s-maxage=300, stale-while-revalidate=60, no-transform' },
                ],
            },
            {
                source: '/location/:path*',
                headers: [
                    { key: 'Cache-Control', value: 'public, s-maxage=300, stale-while-revalidate=60, no-transform' },
                ],
            },
            {
                source: '/(contact|terms|privacy|accessibility|about)',
                headers: [
                    { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate, no-transform' },
                ],
            },
            {
                source: '/firebase-messaging-sw.js',
                headers: [
                    { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate, no-transform' },
                ],
            },
            {
                source: '/offline.html',
                headers: [
                    { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate, no-transform' },
                ],
            },
            {
                source: '/(checkout|customer|booking|technician|tech|admin|login|newera|print|sitemap-page)/:path*',
                headers: [
                    { key: 'Cache-Control', value: 'private, no-cache, no-store, max-age=0, must-revalidate, no-transform' },
                ],
            },
        ];
    },
};

module.exports = nextConfig;
