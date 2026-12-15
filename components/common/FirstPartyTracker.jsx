'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import {
    ensureVisitorIds,
    getAppArea,
    readStoredVisitorIdentity,
    trackVisitorEvent,
} from '@/lib/v2/trackClick';

function formatSlugLabel(slug = '') {
    return String(slug)
        .replace(/^v2-/i, '')
        .replace(/-section$/i, '')
        .replace(/[-_]+/g, ' ')
        .trim()
        .replace(/\b\w/g, ch => ch.toUpperCase());
}

function resolveSectionLabel(el) {
    if (!el || typeof el.getAttribute !== 'function') return '';
    const explicit = el.getAttribute('data-section-name') || el.getAttribute('aria-label');
    if (explicit && explicit.trim()) return explicit.trim().slice(0, 80);

    const heading = el.querySelector('h1, h2, h3, strong.v2-call-assist-title');
    if (heading) {
        const txt = (heading.innerText || heading.textContent || '').replace(/\s+/g, ' ').trim();
        if (txt && txt.length <= 75) return txt;
        if (txt) return `${txt.slice(0, 72)}...`;
    }

    const slug = el.getAttribute('data-section-slug') || el.id;
    if (slug) {
        const formatted = formatSlugLabel(slug);
        if (formatted) return formatted.slice(0, 80);
    }

    return '';
}

export default function FirstPartyTracker() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const currentViewId = useRef(null);
    const currentEventId = useRef(null);
    const startTime = useRef(null);
    const lastClickSigRef = useRef({ sig: '', at: 0 });
    const lastTrackedUrlRef = useRef('');

    // Capture unhandled browser errors & promise rejections into first-party telemetry
    // and enable instant click/navigation loading feedback on public routes
    useEffect(() => {
        if (typeof window === 'undefined') return;
        let reportErrorFn = null;
        import('@/lib/v2/trackClick')
            .then((m) => { reportErrorFn = m.trackClientError; })
            .catch(() => {});
        import('@/lib/v2/clickFeedback')
            .then((m) => { m.installGlobalClickFeedback?.(); })
            .catch(() => {});

        const handleWindowError = (event) => {
            const err = event?.error || new Error(event?.message || 'Window script error');
            const extra = {
                filename: event?.filename ? String(event.filename).slice(0, 200) : null,
                lineno: event?.lineno || null,
                colno: event?.colno || null,
            };
            if (reportErrorFn) reportErrorFn(err, 'window_error', extra);
            else import('@/lib/v2/trackClick').then((m) => m.trackClientError?.(err, 'window_error', extra)).catch(() => {});
        };

        const handleRejection = (event) => {
            const reason = event?.reason;
            const msg = String(reason?.message || reason || '');
            // External recaptcha__en.js idle/unmounted widget timers reject with "reCAPTCHA Timeout (9)"
            // outside app try/catch; suppress uncaught console error while logging a non-fatal signal.
            if (/reCAPTCHA Timeout/i.test(msg)) {
                try { event?.preventDefault?.(); } catch (_) {}
                const err = reason instanceof Error ? reason : new Error(msg);
                const extra = { non_fatal: true, category: 'recaptcha_background_timeout' };
                if (reportErrorFn) reportErrorFn(err, 'recaptcha_background_timeout', extra);
                else import('@/lib/v2/trackClick').then((m) => m.trackClientError?.(err, 'recaptcha_background_timeout', extra)).catch(() => {});
                return;
            }
            const err = reason instanceof Error ? reason : new Error(typeof reason === 'string' ? reason : JSON.stringify(reason || 'Unhandled rejection'));
            if (reportErrorFn) reportErrorFn(err, 'unhandled_rejection');
            else import('@/lib/v2/trackClick').then((m) => m.trackClientError?.(err, 'unhandled_rejection')).catch(() => {});
        };

        window.addEventListener('error', handleWindowError);
        window.addEventListener('unhandledrejection', handleRejection);
        return () => {
            window.removeEventListener('error', handleWindowError);
            window.removeEventListener('unhandledrejection', handleRejection);
        };
    }, []);

    // Track every route / page / app visit + sections viewed across ALL URLs
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const { visitor_id, session_id } = ensureVisitorIds();
        if (!visitor_id || !session_id) return;

        const searchStr = searchParams ? searchParams.toString() : '';
        const full_url = searchStr ? `${pathname}?${searchStr}` : pathname;
        import('@/lib/v2/clickFeedback')
            .then((m) => m.syncRouteNavigationFeedback?.(full_url))
            .catch(() => {});
        if (lastTrackedUrlRef.current === full_url) return;
        lastTrackedUrlRef.current = full_url;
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
        currentEventId.current = null;
        startTime.current = Date.now();

        // Section visibility & dwell time tracking for this page visit
        const sectionStats = new Map(); // name -> { name, ms, firstSeenOrder }
        const activeVisibleSince = new Map(); // name -> timestamp
        const elementToName = new WeakMap();
        let nextOrder = 1;
        let lastSentSignature = '';

        const flushVisibleTime = (nowMs = Date.now()) => {
            for (const [name, since] of activeVisibleSince.entries()) {
                const delta = Math.max(0, nowMs - since);
                const entry = sectionStats.get(name) || { name, ms: 0, order: nextOrder++ };
                entry.ms += delta;
                sectionStats.set(name, entry);
                activeVisibleSince.set(name, nowMs);
            }
        };

        const buildSectionsPayload = () => {
            flushVisibleTime(Date.now());
            return Array.from(sectionStats.values())
                .sort((a, b) => a.order - b.order)
                .map(s => ({
                    name: s.name,
                    seconds: Math.max(1, Math.round(s.ms / 1000)),
                }))
                .filter(s => s.name)
                .slice(0, 25);
        };

        const sendProgressUpdate = ({ useBeacon = false, force = false } = {}) => {
            if (!startTime.current || (!currentViewId.current && !currentEventId.current)) return;
            const duration_seconds = Math.max(0, Math.round((Date.now() - startTime.current) / 1000));
            const sections_viewed = buildSectionsPayload();
            const signature = `${duration_seconds}|${sections_viewed.map(s => `${s.name}:${s.seconds}`).join(',')}`;
            if (!force && signature === lastSentSignature) return;
            lastSentSignature = signature;

            const payload = JSON.stringify({
                type: 'duration_update',
                session_id,
                pathname,
                page_view_id: currentViewId.current,
                visitor_event_id: currentEventId.current,
                duration_seconds,
                sections_viewed,
            });

            if (useBeacon && navigator.sendBeacon) {
                navigator.sendBeacon('/api/analytics/track', new Blob([payload], { type: 'application/json' }));
            } else {
                fetch('/api/analytics/track', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: payload,
                    keepalive: useBeacon,
                }).catch(() => {});
            }
        };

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
                if (data.success) {
                    if (data.page_view_id) currentViewId.current = data.page_view_id;
                    if (data.visitor_event_id) currentEventId.current = data.visitor_event_id;
                    if (!startTime.current) startTime.current = Date.now();
                    if (sectionStats.size > 0 || activeVisibleSince.size > 0) {
                        sendProgressUpdate({ force: true });
                    }
                }
            })
            .catch(() => {});

        let intersectionObserver = null;
        let mutationObserver = null;
        let observeTimer = null;
        let heartbeatInterval = null;

        const handleSectionVisibility = (entries) => {
            if (document.visibilityState === 'hidden') return;
            const nowMs = Date.now();
            flushVisibleTime(nowMs);

            for (const entry of entries) {
                const name = elementToName.get(entry.target) || resolveSectionLabel(entry.target);
                if (!name) continue;
                elementToName.set(entry.target, name);

                const viewportH = window.innerHeight || 800;
                const rect = entry.boundingClientRect;
                const visiblePx = Math.min(rect.bottom, viewportH) - Math.max(rect.top, 0);
                const visibleViewportShare = viewportH > 0 ? visiblePx / viewportH : 0;
                const isMeaningfullyVisible =
                    entry.isIntersecting && (entry.intersectionRatio >= 0.18 || visibleViewportShare >= 0.35);

                if (isMeaningfullyVisible) {
                    if (!sectionStats.has(name)) {
                        sectionStats.set(name, { name, ms: 0, order: nextOrder++ });
                    }
                    if (!activeVisibleSince.has(name)) {
                        activeVisibleSince.set(name, nowMs);
                    }
                } else {
                    activeVisibleSince.delete(name);
                }
            }
        };

        const scanAndObserveSections = () => {
            if (typeof IntersectionObserver === 'undefined') return;
            if (!intersectionObserver) {
                intersectionObserver = new IntersectionObserver(handleSectionVisibility, {
                    threshold: [0, 0.18, 0.45, 0.75],
                });
            }

            const candidates = document.querySelectorAll('section, [data-section-name], [data-section-slug]');
            candidates.forEach((el) => {
                if (elementToName.has(el)) return;
                const rect = el.getBoundingClientRect();
                if (rect.height < 24 || rect.width < 24) return;
                const label = resolveSectionLabel(el);
                if (!label) return;
                elementToName.set(el, label);
                intersectionObserver.observe(el);
            });
        };

        observeTimer = setTimeout(scanAndObserveSections, 350);

        if (typeof MutationObserver !== 'undefined') {
            let mutDebounce = null;
            mutationObserver = new MutationObserver(() => {
                if (mutDebounce) return;
                mutDebounce = setTimeout(() => {
                    mutDebounce = null;
                    scanAndObserveSections();
                }, 600);
            });
            mutationObserver.observe(document.body, { childList: true, subtree: true });
        }

        heartbeatInterval = setInterval(() => {
            if (document.visibilityState === 'visible') {
                sendProgressUpdate();
            }
        }, 8000);

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'hidden') {
                sendProgressUpdate({ useBeacon: true, force: true });
                activeVisibleSince.clear();
            } else {
                scanAndObserveSections();
            }
        };

        const handlePageHide = () => {
            sendProgressUpdate({ useBeacon: true, force: true });
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('pagehide', handlePageHide);

        return () => {
            clearTimeout(observeTimer);
            clearInterval(heartbeatInterval);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('pagehide', handlePageHide);
            if (intersectionObserver) intersectionObserver.disconnect();
            if (mutationObserver) mutationObserver.disconnect();
            sendProgressUpdate({ useBeacon: true, force: true });
        };
    }, [pathname, searchParams]);

    // Global delegated click tracker so every CTA/link interaction across pages & apps is captured with section context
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

            const sectionEl = target.closest('section, [data-section-name], [data-section-slug]');
            const sectionName = sectionEl ? resolveSectionLabel(sectionEl) : '';

            const labelText = href && !href.startsWith('#') ? `${rawLabel} (${href})` : rawLabel;
            trackVisitorEvent('button_click', labelText, {
                tag: target.tagName.toLowerCase(),
                ...(href ? { href } : {}),
                ...(sectionName ? { section: sectionName } : {}),
            });
        };

        document.addEventListener('click', handleGlobalClick, { capture: true, passive: true });
        return () => {
            document.removeEventListener('click', handleGlobalClick, { capture: true });
        };
    }, []);

    return null;
}
