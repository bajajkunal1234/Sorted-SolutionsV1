/**
 * Shared client-side tracking helpers for the live storefront.
 * Fires GTM dataLayer events AND posts first-party click/conversion signals.
 */

export function pushDataLayerEvent(event, payload = {}) {
    if (typeof window === 'undefined') return;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event, ...payload });
}

export function trackStorefrontClick(clickType) {
    if (typeof window === 'undefined') return;
    const eventName = clickType === 'whatsapp' ? 'custom_whatsapp_click' : 'custom_call_click';
    pushDataLayerEvent(eventName);

    try {
        const session_id = sessionStorage.getItem('sorted_session_id');
        if (!session_id) return;
        fetch('/api/analytics/track/click', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                session_id,
                click_type: clickType === 'whatsapp' ? 'whatsapp' : 'call',
                page_path: window.location.pathname,
            }),
        }).catch(() => {});
    } catch (_) {}
}
