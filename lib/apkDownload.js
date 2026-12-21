'use client';

/** Resolve a relative /downloads/... or external URL to an absolute downloadable href. */
export function resolveApkHref(url, fallbackPath = '/downloads/partner-app.apk') {
    const raw = (url || fallbackPath || '').trim();
    if (!raw) return `https://sortedsolutions.in${fallbackPath}`;
    if (/^https?:\/\//i.test(raw)) return raw;
    const pathPart = raw.startsWith('/') ? raw : `/${raw}`;
    if (typeof window !== 'undefined') {
        const origin = `${window.location.protocol}//${window.location.host}`;
        if (origin.startsWith('http') && !origin.includes('localhost')) {
            return `${origin}${pathPart}`;
        }
    }
    return `https://sortedsolutions.in${pathPart}`;
}

/** Check via HTTP HEAD whether a hosted APK exists and return its formatted size. */
export async function probeApkAvailability(url) {
    if (!url) return { checked: true, available: false, sizeLabel: null };
    if (/^https?:\/\//i.test(url)) {
        return { checked: true, available: true, sizeLabel: null };
    }
    try {
        const res = await fetch(url, { method: 'HEAD', cache: 'no-store' });
        if (!res.ok) {
            return { checked: true, available: false, sizeLabel: null };
        }
        const bytes = Number(res.headers.get('Content-Length') || 0);
        const sizeLabel = bytes > 0 ? `${(bytes / (1024 * 1024)).toFixed(2)} MB` : null;
        return { checked: true, available: true, sizeLabel };
    } catch {
        return { checked: true, available: false, sizeLabel: null };
    }
}

/** Open APK downloads via system browser when running inside Capacitor Android shell. */
export function triggerApkNavigation(e, url, fallbackPath = '/downloads/partner-app.apk') {
    const resolved = resolveApkHref(url, fallbackPath);
    if (typeof window !== 'undefined' && window.Capacitor) {
        if (e?.preventDefault) e.preventDefault();
        window.open(resolved, '_system');
        return true;
    }
    return false;
}

/** Handle Partner APK download click, guarding against missing unbuilt local APKs. */
export async function handlePartnerApkDownloadClick(e, url, knownAvailable) {
    const targetUrl = (url || '/downloads/partner-app.apk').trim();

    if (knownAvailable === false) {
        if (e?.preventDefault) e.preventDefault();
        const fresh = await probeApkAvailability(targetUrl);
        if (!fresh.available) {
            if (typeof window !== 'undefined') {
                window.alert(
                    `Partner APK is not hosted at "${targetUrl}" yet.\n\n` +
                    `Next steps:\n` +
                    `1. Register in.sortedsolutions.partner in Firebase Console & update google-services.json\n` +
                    `2. Build the Partner Android APK (partner flavor) and copy it to public/downloads/partner-app.apk\n` +
                    `   — or set a custom APK URL under Reports › Partner App › App & Pipeline Gates.`
                );
            }
            return;
        }
        const resolved = resolveApkHref(targetUrl);
        if (typeof window !== 'undefined' && window.Capacitor) {
            window.open(resolved, '_system');
        } else if (typeof document !== 'undefined') {
            const a = document.createElement('a');
            a.href = resolved;
            a.download = 'SortedPartner.apk';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
        }
        return;
    }

    triggerApkNavigation(e, targetUrl, '/downloads/partner-app.apk');
}
