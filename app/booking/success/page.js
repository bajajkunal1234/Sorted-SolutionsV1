import { Suspense } from 'react';
import '@/app/v2/v2.css';
import V2Shell from '@/components/v2/V2Shell';
import V2BookingSuccessClient from '@/components/v2/V2BookingSuccessClient';
import { fetchHomepageBrandLogos, fetchHomepageCallAssistConfig } from '@/lib/v2/serverCatalog';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Booking Confirmed | Sorted Solutions',
    robots: { index: false, follow: false },
};

export default async function BookingSuccessPage() {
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

    return (
        <V2Shell initialLogos={logos} initialCallPhone={callPhone}>
            <Suspense fallback={<div style={{ minHeight: '60vh', background: '#f6f7fb' }} />}>
                <V2BookingSuccessClient />
            </Suspense>
        </V2Shell>
    );
}
