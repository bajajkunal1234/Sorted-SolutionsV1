'use client';

import { useEffect } from 'react';
import { buildThemeCssVars, sanitizeThemeConfig } from '@/lib/v2/themeConfig';

export function applyThemeCssVarsToDocument(themeConfig) {
    if (typeof document === 'undefined') return;
    const vars = buildThemeCssVars(themeConfig);
    const rootStyle = document.documentElement?.style;
    const bodyStyle = document.body?.style;
    Object.entries(vars).forEach(([key, value]) => {
        if (rootStyle) rootStyle.setProperty(key, value);
        if (bodyStyle) bodyStyle.setProperty(key, value);
    });
}

export default function WebsiteThemeSync({ initialTheme }) {
    useEffect(() => {
        if (initialTheme) {
            applyThemeCssVarsToDocument(initialTheme);
        }

        const handleThemeEvent = (ev) => {
            if (ev?.detail) {
                applyThemeCssVarsToDocument(ev.detail);
            }
        };

        window.addEventListener('v2-theme-updated', handleThemeEvent);
        return () => window.removeEventListener('v2-theme-updated', handleThemeEvent);
    }, [initialTheme]);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const p = window.location.pathname || '';
            if (['/technician', '/partner', '/admin', '/login', '/newera', '/print'].some(prefix => p.startsWith(prefix))) {
                return undefined;
            }
        }
        let cancelled = false;
        fetch('/api/v2/theme-config', { cache: 'no-store' })
            .then((res) => (res.ok ? res.json() : null))
            .then((json) => {
                if (cancelled || !json?.success || !json?.data) return;
                applyThemeCssVarsToDocument(sanitizeThemeConfig(json.data));
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, []);

    return null;
}
