'use client';

let installed = false;
let activeNavUrl = '';
let activeNavStartedAt = 0;
let hideTimer = null;
let safetyTimer = null;
let finishTimer = null;
let lastPathnameCache = '';

export function isPublicFeedbackPath(pathname = '') {
    const p = String(pathname || (typeof window !== 'undefined' ? window.location.pathname : '/') || '/').toLowerCase();
    if (
        p.startsWith('/admin') ||
        p.startsWith('/technician') ||
        p === '/tech' ||
        p.startsWith('/tech/') ||
        p.startsWith('/newera') ||
        p.startsWith('/partner')
    ) {
        return false;
    }
    return true;
}

function titleCaseSlug(slug = '') {
    return String(slug || '')
        .split('-')
        .filter(Boolean)
        .map((word) => {
            const lower = word.toLowerCase();
            if (lower === 'ac' || lower === 'ro' || lower === 'tv' || lower === 'led') return lower.toUpperCase();
            return lower.charAt(0).toUpperCase() + lower.slice(1);
        })
        .join(' ');
}

function deriveLoadingLabel(label = '', targetUrl = '', el = null) {
    if (label && String(label).trim()) return String(label).trim();

    const dataLabel = el?.getAttribute?.('data-loading-label');
    if (dataLabel && dataLabel.trim()) return dataLabel.trim();

    if (targetUrl) {
        try {
            const parsed = new URL(targetUrl, window.location.origin);
            const path = parsed.pathname.toLowerCase();
            if (path.startsWith('/checkout')) return 'Opening Checkout…';
            if (path.startsWith('/booking-success')) return 'Confirming Booking…';
            if (path === '/services' || path === '/services/') return 'Opening Services…';
            if (path.startsWith('/services/')) {
                const segs = path.replace(/^\/services\//, '').split('/').filter(Boolean);
                const readable = titleCaseSlug(segs[segs.length - 1] || '');
                return readable ? `Opening ${readable}…` : 'Opening Service…';
            }
            if (path.startsWith('/location/')) {
                const segs = path.replace(/^\/location\//, '').split('/').filter(Boolean);
                const readable = titleCaseSlug(segs[segs.length - 1] || '');
                return readable ? `Loading ${readable}…` : 'Loading Area…';
            }
            if (path.startsWith('/login')) return 'Opening Login…';
            if (path.startsWith('/customer')) return 'Opening Account…';
            if (path === '/' || path === '') return 'Going Home…';
        } catch (_) {}
    }

    const txt = String(el?.textContent || '').replace(/\s+/g, ' ').trim();
    if (txt && txt.length <= 24) return `Opening ${txt}…`;
    return 'Loading…';
}

function ensureDomElements() {
    if (typeof document === 'undefined' || !document.body) return null;
    let root = document.getElementById('v2-nav-feedback-root');
    if (!root) {
        root = document.createElement('div');
        root.id = 'v2-nav-feedback-root';
        root.setAttribute('aria-live', 'polite');
        root.setAttribute('aria-atomic', 'true');

        const track = document.createElement('div');
        track.id = 'v2-nav-progress-track';
        const bar = document.createElement('div');
        bar.id = 'v2-nav-progress-bar';
        track.appendChild(bar);

        const pill = document.createElement('div');
        pill.id = 'v2-nav-pill';
        pill.innerHTML =
            '<span class="v2-nav-pill-spinner" aria-hidden="true"></span>' +
            '<span id="v2-nav-pill-text">Loading…</span>';

        root.appendChild(track);
        root.appendChild(pill);
        document.body.appendChild(root);
    }
    return {
        root,
        track: document.getElementById('v2-nav-progress-track'),
        bar: document.getElementById('v2-nav-progress-bar'),
        pill: document.getElementById('v2-nav-pill'),
        pillText: document.getElementById('v2-nav-pill-text'),
    };
}

function clearBusyElements() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-v2-busy="true"]').forEach((node) => {
        node.removeAttribute('data-v2-busy');
    });
}

export function stopNavigationFeedback(immediate = false) {
    if (typeof window === 'undefined') return;
    activeNavUrl = '';
    activeNavStartedAt = 0;

    if (safetyTimer) {
        clearTimeout(safetyTimer);
        safetyTimer = null;
    }
    if (finishTimer) {
        clearTimeout(finishTimer);
        finishTimer = null;
    }

    clearBusyElements();

    const dom = document.getElementById('v2-nav-feedback-root')
        ? ensureDomElements()
        : null;
    if (!dom) return;

    if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
    }

    if (immediate) {
        dom.root.removeAttribute('data-state');
        if (dom.bar) dom.bar.style.width = '0%';
        return;
    }

    if (dom.bar) dom.bar.style.width = '100%';
    dom.root.setAttribute('data-state', 'done');
    hideTimer = setTimeout(() => {
        dom.root.removeAttribute('data-state');
        if (dom.bar) dom.bar.style.width = '0%';
    }, 220);
}

export function startNavigationFeedback(label = '', targetUrl = '', triggerEl = null) {
    if (typeof window === 'undefined') return;
    if (!isPublicFeedbackPath()) return;

    const dom = ensureDomElements();
    if (!dom) return;

    if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
    }
    if (safetyTimer) {
        clearTimeout(safetyTimer);
        safetyTimer = null;
    }
    if (finishTimer) {
        clearTimeout(finishTimer);
        finishTimer = null;
    }

    clearBusyElements();

    if (triggerEl && typeof triggerEl.setAttribute === 'function') {
        triggerEl.setAttribute('data-v2-busy', 'true');
    }

    const displayLabel = deriveLoadingLabel(label, targetUrl, triggerEl);
    activeNavUrl = targetUrl || '';
    activeNavStartedAt = Date.now();

    if (dom.pillText) {
        dom.pillText.textContent = displayLabel;
    }
    if (dom.bar) {
        dom.bar.style.width = '18%';
        requestAnimationFrame(() => {
            if (dom.bar && dom.root.getAttribute('data-state') === 'loading') {
                dom.bar.style.width = '78%';
            }
        });
    }
    dom.root.setAttribute('data-state', 'loading');

    // Auto-clear safety fallback in case route aborts or fails silently
    safetyTimer = setTimeout(() => {
        stopNavigationFeedback(false);
    }, 9000);
}

export function syncRouteNavigationFeedback(fullUrl = '') {
    if (typeof window === 'undefined') return;
    const normalized = String(fullUrl || `${window.location.pathname}${window.location.search || ''}`);
    if (lastPathnameCache && lastPathnameCache !== normalized) {
        stopNavigationFeedback(false);
    } else if (activeNavUrl) {
        stopNavigationFeedback(false);
    }
    lastPathnameCache = normalized;
}

function pulseTappedElement(target) {
    if (!target || typeof target.closest !== 'function') return;
    const interactive = target.closest(
        'button, a[href], [role="button"], .v2-cat-tile, .v2-appliance-type-card, .v2-hs-card, .v2-hs-tile, .v2-btn-add, .v2-btn-checkout, .v2-cat-pill'
    );
    if (!interactive) return;

    interactive.removeAttribute('data-v2-tapped');
    void interactive.offsetWidth;
    interactive.setAttribute('data-v2-tapped', 'true');
    setTimeout(() => {
        interactive.removeAttribute('data-v2-tapped');
    }, 360);
}

export function installGlobalClickFeedback() {
    if (typeof window === 'undefined' || installed) return;
    installed = true;
    lastPathnameCache = `${window.location.pathname}${window.location.search || ''}`;

    const onPointerDown = (e) => {
        if (!isPublicFeedbackPath()) return;
        pulseTappedElement(e.target);
    };

    const onClickCapture = (e) => {
        if (!isPublicFeedbackPath()) return;
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
            return;
        }

        const anchor = e.target?.closest?.('a[href]');
        if (!anchor) return;

        const rawHref = anchor.getAttribute('href') || '';
        if (
            !rawHref ||
            rawHref.startsWith('#') ||
            rawHref.startsWith('tel:') ||
            rawHref.startsWith('mailto:') ||
            rawHref.startsWith('javascript:') ||
            anchor.hasAttribute('download')
        ) {
            return;
        }

        const targetAttr = (anchor.getAttribute('target') || '').toLowerCase();
        if (targetAttr && targetAttr !== '_self') return;

        let dest;
        try {
            dest = new URL(anchor.href, window.location.origin);
        } catch {
            return;
        }

        if (dest.origin !== window.location.origin) return;

        const currentBase = `${window.location.pathname}${window.location.search}`;
        const destBase = `${dest.pathname}${dest.search}`;
        if (currentBase === destBase) return; // same-page hash/scroll only

        // Guard against rapid multi-tap on the exact same pending route (e.g. clicking Checkout 5x)
        const now = Date.now();
        if (
            activeNavUrl === destBase &&
            activeNavStartedAt > 0 &&
            now - activeNavStartedAt < 1500
        ) {
            e.preventDefault();
            pulseTappedElement(anchor);
            return;
        }

        startNavigationFeedback('', destBase, anchor);
    };

    const onPopOrHide = () => {
        stopNavigationFeedback(true);
    };

    document.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
    document.addEventListener('click', onClickCapture, { capture: true });
    window.addEventListener('popstate', onPopOrHide);
    window.addEventListener('pagehide', onPopOrHide);
}
