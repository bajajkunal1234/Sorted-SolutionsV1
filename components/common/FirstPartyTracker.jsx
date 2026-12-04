'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import {
    ensureVisitorIds,
    getAppArea,
    readStoredVisitorIdentity,
    trackVisitorEvent,
} from '@/lib/v2/trackClick';

export default function FirstPartyTracker() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const currentViewId = useRef(null);
    const startTime = useRef(null);
    const lastClickSigRef = useRef({ sig: '', at: 0 });

    // Track every route / page / app visit across ALL URLs
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const { visitor_id, session_id } = ensureVisitorIds();
        if (!visitor_id || !session_id) return;

        const searchStr = searchParams ? searchParams.toString() : '';
        const full_url = searchStr ? `${pathname}?${searchStr}` : pathname;
        const referrer = document.referrer || '';
        const utm_source = searchParams?.get('utm_source') || null;
        const utm_medium = searchParams?.get('utm_medium') || null;
        const utm_campaign = searchParams?.get('utm_campaign') || null;

        const gclidFromUrl = searchParams?.get('gclid');
        if (gclidFromUrl) {
            try { sessionStorage.setItem('sorted_gclid', gclidFromUrl); } catch (_) {}
        }
        let gclid = null;
        try { gclid = sessionStorage.getItem('sorted_gclid') || null; } catch (_) {}

        const identity = readStoredVisitorIdentity();
        currentViewId.current = null;
        startTime.current = Date.now();

        fetch('/api/analytics/track', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                type: 'pageview',
                visitor_id,
                session_id,
                pathname,
                full_url,
                app_area: getAppArea(pathname),
                referrer,
                utm_source,
                utm_medium,
                utm_campaign,
                gclid,
                ...identity,
            }),
        })
            .then((res) => res.json())
            .then((data) => {
                if (data.success && data.page_view_id) {
                    currentViewId.current = data.page_view_id;
                    if (!startTime.current) startTime.current = Date.now();
                }
            })
            .catch(() => {});

        return () => {
            if (currentViewId.current && startTime.current) {
                const duration_seconds = Math.max(0, Math.round((Date.now() - startTime.current) / 1000));
                const payload = JSON.stringify({
                    type: 'duration_update',
                    session_id,
                    page_view_id: currentViewId.current,
                    duration_seconds,
                });

                if (navigator.sendBeacon) {
                    navigator.sendBeacon('/api/analytics/track', new Blob([payload], { type: 'application/json' }));
                } else {
                    fetch('/api/analytics/track', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: payload,
                        keepalive: true,
                    }).catch(() => {});
                }
            }
        };
    }, [pathname, searchParams]);

    // Global delegated click tracker so every CTA/link interaction across pages & apps is captured
    useEffect(() => {
        if (typeof document === 'undefined') return;

        const handleGlobalClick = (e) => {
            const target = e.target?.closest?.('button, a, [role="button"]');
            if (!target) return;

            const href = target.getAttribute('href') || '';
            if (href.startsWith('tel:') || href.includes('wa.me')) return; // Tracked separately as call_click / whatsapp_click

            const rawLabel = (
                target.getAttribute('data-track-label') ||
                target.getAttribute('aria-label') ||
                target.innerText ||
                ''
            )
                .replace(/\s+/g, ' ')
                .trim();

            if (!rawLabel || rawLabel.length > 80) return;

            const now = Date.now();
            const sig = `${window.location.pathname}|${rawLabel}|${href}`;
            if (lastClickSigRef.current.sig === sig && now - lastClickSigRef.current.at < 400) {
                return;
            }
            lastClickSigRef.current = { sig, at: now };

            const labelText = href && !href.startsWith('#') ? `${rawLabel} (${href})` : rawLabel;
            trackVisitorEvent('button_click', labelText, {
                tag: target.tagName.toLowerCase(),
                ...(href ? { href } : {}),
            });
        };

        document.addEventListener('click', handleGlobalClick, { capture: true, passive: true });
        return () => {
            document.removeEventListener('click', handleGlobalClick, { capture: true });
        };
    }, []);

    return null;
}
