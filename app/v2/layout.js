import './v2.css';
import V2Shell from '@/components/v2/V2Shell';
import { fetchHomepageBrandLogos, fetchHomepageCallAssistConfig } from '@/lib/v2/serverCatalog';

export const metadata = {
    title: 'Sorted Solutions | Appliance Repair & Home Services in Mumbai',
    description:
        'Book certified AC, Washing Machine, Refrigerator, Microwave, Water Purifier & Hob repair in Mumbai with upfront GST pricing and 30-day warranty.',
    robots: {
        index: false,
        follow: false,
        nocache: true,
        googleBot: {
            index: false,
            follow: false,
        },
    },
};

export default async function V2Layout({ children }) {
    let logos = null;
    let callPhone = null;
    try {
        const [loadedLogos, loadedCallAssist] = await Promise.all([
            fetchHomepageBrandLogos().catch(() => null),
            fetchHomepageCallAssistConfig().catch(() => null)
        ]);
        logos = loadedLogos;
        callPhone = loadedCallAssist?.phoneNumber || null;
    } catch (_) {}

    return <V2Shell initialLogos={logos} initialCallPhone={callPhone}>{children}</V2Shell>;
}
