/**
 * Shared client-side tracking helpers for the live storefront & apps.
 * Fires GTM dataLayer events AND posts first-party pageview, identity, click, and action signals.
 */

export function pushDataLayerEvent(event, payload = {}) {
    if (typeof window === 'undefined') return;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event, ...payload });
}

export function getAppArea(pathname = '') {
    const p = String(pathname || '/').toLowerCase();
    if (p.startsWith('/customer')) return 'Customer App';
    if (p.startsWith('/technician') || p === '/tech') return 'Technician App';
    if (p.startsWith('/admin') || p.startsWith('/newera')) return 'Admin Portal';
    if (p.startsWith('/login')) return 'Auth / Login';
    return 'Website';
}

function uuidv4Fallback() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}

export function ensureVisitorIds() {
    if (typeof window === 'undefined') return { visitor_id: null, session_id: null };
    let visitor_id = null;
    let session_id = null;
    try {
        visitor_id = localStorage.getItem('sorted_visitor_id');
        if (!visitor_id) {
            visitor_id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : uuidv4Fallback();
            localStorage.setItem('sorted_visitor_id', visitor_id);
        }
        session_id = sessionStorage.getItem('sorted_session_id');
        if (!session_id) {
            session_id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : uuidv4Fallback();
            sessionStorage.setItem('sorted_session_id', session_id);
        }
    } catch (_) {}
    return { visitor_id, session_id };
}

export function readStoredVisitorIdentity() {
    if (typeof window === 'undefined') return {};
    try {
        const parseJson = (raw) => {
            if (!raw) return null;
            try { return JSON.parse(raw); } catch { return null; }
        };
        const pathname = window.location.pathname || '/';
        const area = getAppArea(pathname);

        const cust = parseJson(localStorage.getItem('customerData') || sessionStorage.getItem('customerData'));
        const tech = parseJson(localStorage.getItem('technicianData') || sessionStorage.getItem('technicianData'));
        const userSess = parseJson(localStorage.getItem('user_session') || sessionStorage.getItem('user_session'));

        let pick = null;
        if (area === 'Customer App' && cust) pick = { ...cust, role: 'customer' };
        else if (area === 'Technician App' && tech) pick = { ...tech, role: 'technician' };
        else pick = userSess || cust || tech || null;

        if (!pick) return {};
        const phone = String(pick.phone || pick.mobile || '').replace(/\D/g, '').slice(-10);
        return {
            user_id: pick.id || pick.customerId || pick.technicianId || null,
            user_name: pick.name || pick.full_name || null,
            user_phone: phone || null,
            user_role: pick.role || (cust ? 'customer' : tech ? 'technician' : null),
        };
    } catch (_) {
        return {};
    }
}

function sendAnalyticsPayload(payload, useBeacon = false) {
    if (typeof window === 'undefined') return;
    try {
        const body = JSON.stringify(payload);
        if (useBeacon && navigator.sendBeacon) {
            navigator.sendBeacon('/api/analytics/track', new Blob([body], { type: 'application/json' }));
            return;
        }
        fetch('/api/analytics/track', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
            keepalive: useBeacon,
        }).catch(() => {});
    } catch (_) {}
}

export function trackVisitorEvent(eventType, label = '', metadata = {}, options = {}) {
    if (typeof window === 'undefined' || !eventType) return;
    const { visitor_id, session_id } = ensureVisitorIds();
    if (!session_id) return;
    const pathname = window.location.pathname || '/';
    const full_url = pathname + (window.location.search || '');
    const identity = readStoredVisitorIdentity();

    sendAnalyticsPayload(
        {
            type: 'event',
            visitor_id,
            session_id,
            event_type: eventType,
            app_area: getAppArea(pathname),
            page_path: pathname,
            full_url,
            label: String(label || '').slice(0, 140),
            metadata: metadata && typeof metadata === 'object' ? metadata : {},
            ...identity,
            ...(options.user_phone ? { user_phone: String(options.user_phone).replace(/\D/g, '').slice(-10) } : {}),
            ...(options.user_name ? { user_name: options.user_name } : {}),
            ...(options.user_id ? { user_id: options.user_id } : {}),
            ...(options.user_role ? { user_role: options.user_role } : {}),
        },
        Boolean(options.useBeacon)
    );
}

export function identifyVisitor(user = {}) {
    if (typeof window === 'undefined') return;
    const { visitor_id, session_id } = ensureVisitorIds();
    if (!session_id) return;
    const phone = String(user.phone || user.mobile || '').replace(/\D/g, '').slice(-10) || null;
    const payload = {
        type: 'identify',
        visitor_id,
        session_id,
        user_id: user.id || user.customerId || null,
        user_name: user.name || user.full_name || null,
        user_phone: phone,
        user_role: user.role || null,
        app_area: getAppArea(window.location.pathname || '/'),
    };
    sendAnalyticsPayload(payload);
    try {
        window.dispatchEvent(new CustomEvent('sorted:identify', { detail: payload }));
    } catch (_) {}
}

export function trackStorefrontClick(clickType) {
    if (typeof window === 'undefined') return;
    const eventName = clickType === 'whatsapp' ? 'custom_whatsapp_click' : 'custom_call_click';
    pushDataLayerEvent(eventName);

    try {
        const { session_id } = ensureVisitorIds();
        if (!session_id) return;
        fetch('/api/analytics/track/click', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                session_id,
                click_type: clickType === 'whatsapp' ? 'whatsapp' : 'call',
                page_path: window.location.pathname,
                app_area: getAppArea(window.location.pathname),
                ...readStoredVisitorIdentity(),
            }),
        }).catch(() => {});
    } catch (_) {}
}

export function isChunkLoadError(error) {
    const name = String(error?.name || '');
    const msg = String(error?.message || error || '');
    return (
        name === 'ChunkLoadError' ||
        /loading chunk [\w.-]+ failed|loading css chunk [\w.-]+ failed|failed to fetch dynamically imported module|importing a module script failed|chunkloaderror/i.test(msg)
    );
}

export function attemptChunkReload(source = 'boundary') {
    if (typeof window === 'undefined') return false;
    try {
        const key = 'sorted_chunk_reload_at';
        const now = Date.now();
        const prev = Number(sessionStorage.getItem(key) || '0');
        if (prev && now - prev < 15000) {
            return false;
        }
        sessionStorage.setItem(key, String(now));
        sessionStorage.setItem('sorted_chunk_reload_source', String(source || 'boundary'));
        window.location.reload();
        return true;
    } catch (_) {
        return false;
    }
}

const recentClientErrors = new Map();

export function trackClientError(error, source = 'client', extra = {}) {
    if (typeof window === 'undefined') return;
    try {
        const errName = String(error?.name || 'Error').slice(0, 80);
        const errMessage = String(error?.message || error?.reason?.message || error || 'Unknown client error').slice(0, 300);
        const errStack = String(error?.stack || error?.reason?.stack || '').slice(0, 700);
        const chunkErr = isChunkLoadError(error);
        const dedupKey = `${source}:${errName}:${errMessage.slice(0, 120)}`;
        const now = Date.now();
        const prevAt = recentClientErrors.get(dedupKey) || 0;
        if (!extra?.force && now - prevAt < 4000) return;
        recentClientErrors.set(dedupKey, now);
        if (recentClientErrors.size > 40) {
            const firstKey = recentClientErrors.keys().next().value;
            if (firstKey) recentClientErrors.delete(firstKey);
        }

        const ua = typeof navigator !== 'undefined' ? String(navigator.userAgent || '').slice(0, 220) : '';
        trackVisitorEvent(
            'client_error',
            `${source}: ${errMessage}`.slice(0, 140),
            {
                error_name: errName,
                error_message: errMessage,
                stack: errStack || null,
                source,
                is_chunk_error: chunkErr,
                href: window.location.href?.slice(0, 300),
                ua,
                ...(extra && typeof extra === 'object' ? extra : {}),
            },
            { useBeacon: true }
        );
    } catch (_) {}
}
