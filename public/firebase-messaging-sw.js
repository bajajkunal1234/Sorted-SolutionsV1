/**
 * public/firebase-messaging-sw.js
 * Firebase Cloud Messaging Service Worker + Offline App-Shell & Static Asset Cache
 *
 * Handles:
 *   - Background push notifications (tab closed / not focused)
 *   - App-shell HTML caching for /partner, /technician/dashboard, /customer/dashboard & /offline.html
 *   - Cache-first caching for /_next/static/* bundles, /icons/*, /sounds/*, and /data/*
 *     so cached pages remain interactive & styled when signal drops in basements.
 */

// ─── Cache config ─────────────────────────────────────────────────────────────
const SHELL_CACHE = 'sorted-shell-v2';
const STATIC_CACHE = 'sorted-static-v2';
const ACTIVE_CACHES = [SHELL_CACHE, STATIC_CACHE];

const APP_SHELL_URLS = [
    '/partner',
    '/technician/dashboard',
    '/customer/dashboard',
    '/offline.html',
    '/manifest.json',
    '/manifest-partner.json',
    '/manifest-technician.json',
    '/icons/icon-192x192.png',
    '/icons/icon-512x512.png',
    '/data/mumbai-pincode-boundaries.json',
];

const NAV_SHELL_PREFIXES = [
    '/partner',
    '/technician',
    '/tech',
    '/customer',
    '/login',
];

function isCacheableStaticPath(pathname) {
    return (
        pathname.startsWith('/_next/static/') ||
        pathname.startsWith('/icons/') ||
        pathname.startsWith('/sounds/') ||
        pathname.startsWith('/data/') ||
        pathname === '/favicon.png' ||
        pathname === '/favicon.ico' ||
        pathname === '/manifest.json' ||
        pathname === '/manifest-partner.json' ||
        pathname === '/manifest-technician.json' ||
        pathname === '/offline.html'
    );
}

function getShellFallbackUrl(pathname) {
    if (pathname.startsWith('/partner')) return '/partner';
    if (pathname.startsWith('/technician') || pathname === '/tech') return '/technician/dashboard';
    if (pathname.startsWith('/customer')) return '/customer/dashboard';
    return '/offline.html';
}

async function fetchWithTimeout(request, timeoutMs) {
    if (typeof AbortController === 'undefined') return fetch(request);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(request, { signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

// ─── Install — pre-cache app shell & offline fallback ─────────────────────────
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(SHELL_CACHE).then(async (cache) => {
            await Promise.allSettled(
                APP_SHELL_URLS.map(async (url) => {
                    try {
                        const res = await fetch(url, { cache: 'reload' });
                        if (res && res.ok) {
                            await cache.put(url, res.clone());
                        }
                    } catch (err) {
                        console.warn('[SW] Failed to pre-cache:', url, err.message);
                    }
                })
            );
        })
    );
    self.skipWaiting();
});

// ─── Activate — clean up old caches ───────────────────────────────────────────
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => !ACTIVE_CACHES.includes(k)).map((k) => caches.delete(k)))
        )
    );
    self.clients.claim();
});

// ─── Fetch — static cache-first + navigation network-first with shell fallback ──
self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    if (url.pathname.startsWith('/api/')) return; // Handled by lib/offlineSync.js

    // 1. Immutable Next.js build chunks & static app assets -> Cache-First (keeps offline shell working!)
    if (isCacheableStaticPath(url.pathname)) {
        event.respondWith(
            caches.open(STATIC_CACHE).then(async (cache) => {
                const cached = await cache.match(request, { ignoreSearch: false });
                if (cached) {
                    // Refresh non-hashed assets silently in background
                    if (!url.pathname.startsWith('/_next/static/')) {
                        fetch(request).then((fresh) => {
                            if (fresh && fresh.ok) cache.put(request, fresh.clone());
                        }).catch(() => {});
                    }
                    return cached;
                }
                try {
                    const networkRes = await fetch(request);
                    if (networkRes && networkRes.ok) {
                        cache.put(request, networkRes.clone());
                    }
                    return networkRes;
                } catch (err) {
                    const shellCached = await caches.match(request, { ignoreSearch: true });
                    if (shellCached) return shellCached;
                    throw err;
                }
            })
        );
        return;
    }

    // 2. App shell & navigation requests -> Network-First (4.5s timeout), falling back to cached shell -> /offline.html
    const isShellRoute = NAV_SHELL_PREFIXES.some((p) => url.pathname.startsWith(p));
    const isNavigation = request.mode === 'navigate' || isShellRoute;
    if (!isNavigation) return;

    event.respondWith(
        (async () => {
            const shellCache = await caches.open(SHELL_CACHE);
            try {
                const networkRes = await fetchWithTimeout(request, 4500);
                if (networkRes && networkRes.ok) {
                    // Cache clean path (without ephemeral query params) so /partner?tab=new matches /partner offline
                    const cleanUrl = url.origin + url.pathname;
                    shellCache.put(request, networkRes.clone()).catch(() => {});
                    shellCache.put(cleanUrl, networkRes.clone()).catch(() => {});
                }
                return networkRes;
            } catch (_) {
                console.log('[SW] Network unavailable, serving cached shell for:', url.pathname);
                const exactMatch = await caches.match(request, { ignoreSearch: true });
                if (exactMatch) return exactMatch;

                const baseFallback = getShellFallbackUrl(url.pathname);
                const baseMatch = await caches.match(baseFallback, { ignoreSearch: true });
                if (baseMatch) return baseMatch;

                const offlinePage = await caches.match('/offline.html', { ignoreSearch: true });
                if (offlinePage) return offlinePage;

                return new Response('Offline — please reconnect and retry.', {
                    status: 503,
                    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
                });
            }
        })()
    );
});

importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');

// ─── Firebase Config ─────────────────────────────────────────────────────────
const firebaseConfig = {
    apiKey: "AIzaSyCAPc5BIURGrPKig40qgRyaqi9eX8euXRA",
    authDomain: "sorted-cx-otp.firebaseapp.com",
    projectId: "sorted-cx-otp",
    storageBucket: "sorted-cx-otp.firebasestorage.app",
    messagingSenderId: "540860466737",
    appId: "1:540860466737:web:e5a2d028c9bd3f0e873710",
};
// ─────────────────────────────────────────────────────────────────────────────

firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

// ─── Background message handler ──────────────────────────────────────────────
// Fires when the browser tab is CLOSED or not focused.
messaging.onBackgroundMessage((payload) => {
    console.log('[SW] Background message received:', payload);

    const n = payload.notification || {};
    const d = payload.data || {};

    const title = n.title || d.title || 'Sorted Solutions';
    const body  = n.body  || d.body  || 'You have a new notification';
    const link  = d.link  || n.click_action || '/';

    const options = {
        body,
        icon:             '/icons/icon-192x192.png',
        badge:            '/icons/badge-72x72.png',
        data:             { ...d, link },
        requireInteraction: true,
        vibrate:          [200, 100, 200],
        tag:              d.tag || d.notification_id || d.rental_id || d.job_id || `sorted-${Date.now()}`,
        renotify:         true,
        actions: [
            { action: 'open', title: 'Open App' },
            { action: 'dismiss', title: 'Dismiss' },
        ],
    };

    return self.registration.showNotification(title, options);
});

// ─── Notification click handler ───────────────────────────────────────────────
self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    if (event.action === 'dismiss') return;

    const notifData = event.notification.data || {};
    const url = notifData.link || '/';

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
            const urlPath = url.split('?')[0];
            const match = wins.find((w) => w.url.includes(urlPath) && 'focus' in w);
            if (match) {
                match.postMessage({
                    type: 'NOTIFICATION_CLICK',
                    url: url,
                    data: notifData
                });
                if ('navigate' in match) {
                    return match.navigate(url).then(m => (m || match).focus()).catch(() => match.focus());
                }
                return match.focus();
            }
            return clients.openWindow(url);
        })
    );
});

// ─── Push event fallback ──────────────────────────────────────────────────────
self.addEventListener('push', (event) => {
    if (!event.data) return;

    let payload;
    try { payload = event.data.json(); } catch { return; }

    const n = payload.notification || {};
    const d = payload.data || {};

    if (n.title) return;

    const title = d.title || 'Sorted Solutions';
    const body  = d.body  || 'You have a new update';
    const link  = d.link  || '/';

    event.waitUntil(
        self.registration.showNotification(title, {
            body,
            icon:   '/icons/icon-192x192.png',
            badge:  '/icons/badge-72x72.png',
            data:   { ...d, link },
            tag:    d.tag || d.notification_id || d.rental_id || d.job_id || `sorted-push-${Date.now()}`,
            renotify: true,
            requireInteraction: true,
            vibrate: [200, 100, 200],
        })
    );
});
