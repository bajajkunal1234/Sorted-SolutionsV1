'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import HeroTopHeaderBar from './HeroTopHeaderBar';

function getBackNavForPath(pathname) {
    if (!pathname || pathname === '/') {
        return { showBackButton: false, backHref: '/', backTitle: 'Back to Home' };
    }

    const parts = pathname.split('/').filter(Boolean);

    if (parts[0] === 'services' && parts.length === 3 && parts[2] === 'rate-card') {
        return {
            showBackButton: true,
            backHref: `/services/${parts[1]}`,
            backTitle: 'Back to Service'
        };
    }

    if (parts[0] === 'location' && parts.length >= 2) {
        return {
            showBackButton: true,
            backHref: parts.length === 2 ? '/' : `/location/${parts[1]}`,
            backTitle: parts.length === 2 ? 'Back to Home' : 'Back to Area'
        };
    }

    if (parts[0] === 'checkout') {
        return {
            showBackButton: true,
            backHref: '/services',
            backTitle: 'Back to Services'
        };
    }

    return {
        showBackButton: true,
        backHref: '/',
        backTitle: 'Back to Home'
    };
}

export default function MobileTopHeader({ initialLogos = null, initialCallPhone = null }) {
    const pathname = usePathname();
    const [useSolidBg, setUseSolidBg] = useState(true);

    useEffect(() => {
        if (typeof window === 'undefined') return;

        const updateHeaderMode = () => {
            const hasHero = Boolean(document.querySelector('.v2-hero-wrap, .v2-cat-hero-section'));
            const scrolled = (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0) > 12;
            setUseSolidBg(!hasHero || scrolled);
        };

        updateHeaderMode();
        const rafId = requestAnimationFrame(updateHeaderMode);
        window.addEventListener('scroll', updateHeaderMode, { passive: true });
        document.body?.addEventListener('scroll', updateHeaderMode, { passive: true });

        return () => {
            cancelAnimationFrame(rafId);
            window.removeEventListener('scroll', updateHeaderMode);
            document.body?.removeEventListener('scroll', updateHeaderMode);
        };
    }, [pathname]);

    const { showBackButton, backHref, backTitle } = getBackNavForPath(pathname);

    return (
        <header className={`v2-mobile-fixed-header ${useSolidBg ? 'is-solid' : 'is-over-hero'}`}>
            <HeroTopHeaderBar
                initialLogos={initialLogos}
                phoneNumber={initialCallPhone}
                showBackButton={showBackButton}
                backHref={backHref}
                backTitle={backTitle}
            />
        </header>
    );
}
