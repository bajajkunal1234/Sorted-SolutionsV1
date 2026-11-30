import '@/app/v2/v2.css';
import V2Shell from '@/components/v2/V2Shell';
import V2CustomerPortal from '@/components/v2/V2CustomerPortal';
import { fetchHomepageBrandLogos, fetchHomepageCallAssistConfig } from '@/lib/v2/serverCatalog';

export const dynamic = 'force-dynamic';

export default async function CustomerPortalPage({ searchParams }) {
    let logos = null;
    let callPhone = null;
    try {
        const [loadedLogos, loadedCallAssist] = await Promise.all([
            fetchHomepageBrandLogos().catch(() => null),
            fetchHomepageCallAssistConfig().catch(() => null),
        ]);
        logos = loadedLogos;
        callPhone = loadedCallAssist?.phoneNumber || null;
    } catch (_) {}

    const initialTab = searchParams?.tab || 'bookings';

    return (
        <V2Shell initialLogos={logos} initialCallPhone={callPhone}>
            <V2CustomerPortal initialTab={initialTab} />
        </V2Shell>
    );
}
