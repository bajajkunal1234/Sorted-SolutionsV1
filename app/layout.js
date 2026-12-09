import './globals.css'
import { Suspense } from 'react'
import Script from 'next/script'
import { Outfit } from 'next/font/google'
import GoogleTagsProvider, { GoogleTagsBodyNoscript, getGoogleConfig } from '@/components/GoogleTagsProvider'
import ClickTracker from '@/components/ClickTracker'
import FloatingCTA from '@/components/common/FloatingCTA'
import FirstPartyTracker from '@/components/common/FirstPartyTracker'
import GooglePhoneConversion from '@/components/common/GooglePhoneConversion'
import WebsiteThemeSync from '@/components/v2/WebsiteThemeSync'
import { SpeedInsights } from "@vercel/speed-insights/next"
import { fetchHomepageThemeConfig } from '@/lib/v2/serverCatalog'
import { buildThemeCssVars, DEFAULT_THEME_CONFIG } from '@/lib/v2/themeConfig'

import { supabase } from '@/lib/supabase'

const outfit = Outfit({
    subsets: ['latin'],
    weight: ['400', '500', '600', '700', '800'],
    variable: '--font-outfit',
    display: 'swap',
})

export async function generateMetadata() {
    let companyName = 'Sorted Solutions';
    let ogImageUrl = '/icon.jpg';
    let searchConsoleVerification = '';
    
    try {
        const [{ data }, googleCfg] = await Promise.all([
            supabase
                .from('print_settings')
                .select('company_name, whatsapp_preview_url')
                .limit(1),
            getGoogleConfig().catch(() => ({})),
        ]);
            
        if (data && data[0]) {
            if (data[0].company_name) companyName = data[0].company_name;
            if (data[0].whatsapp_preview_url) ogImageUrl = data[0].whatsapp_preview_url;
        }
        if (googleCfg?.searchConsoleVerification) {
            searchConsoleVerification = googleCfg.searchConsoleVerification;
        }
    } catch (e) {
        console.error('Error fetching dynamic metadata:', e);
    }
    
    return {
        metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://sortedsolutions.in'),
        title: `${companyName} - Expert Appliance Repair Services`,
        description: 'Professional repair services for AC, Refrigerator, Washing Machine, RO, Oven, and more. On-time service with 90-day warranty.',
        ...(searchConsoleVerification ? { verification: { google: searchConsoleVerification } } : {}),
        icons: {
            icon: [
                { url: '/favicon-light.png', media: '(prefers-color-scheme: light)' },
                { url: '/favicon-dark.png', media: '(prefers-color-scheme: dark)' },
                { url: '/favicon.png' },
            ],
            shortcut: '/favicon.ico',
            apple: '/icons/icon-192x192.png',
        },
        manifest: '/manifest.json',
        appleWebApp: {
            statusBarStyle: 'black-translucent',
            title: companyName,
        },
        other: {
            'mobile-web-app-capable': 'yes',
        },
        openGraph: {
            title: `${companyName} - Expert Appliance Repair Services`,
            description: 'Professional repair services for AC, Refrigerator, Washing Machine, RO, Oven, and more. On-time service with 90-day warranty.',
            images: [ogImageUrl],
        },
        twitter: {
            card: 'summary_large_image',
            title: `${companyName} - Expert Appliance Repair Services`,
            images: [ogImageUrl],
        }
    };
}

// ── Mobile viewport — prevents zoom/horizontal scroll on all devices ────────
export const viewport = {
    width: 'device-width',
    initialScale: 1,
    maximumScale: 5,   // still allows pinch-zoom for accessibility
    userScalable: true,
    viewportFit: 'cover', // enables env(safe-area-inset-*) for iPhone notch / Android gesture bar
    themeColor: '#090d16',
}

export default async function RootLayout({ children }) {
    let googleConfig = {};
    let themeConfig = DEFAULT_THEME_CONFIG;
    try {
        const [loadedGoogle, loadedTheme] = await Promise.all([
            getGoogleConfig().catch(() => ({})),
            fetchHomepageThemeConfig().catch(() => DEFAULT_THEME_CONFIG),
        ]);
        googleConfig = loadedGoogle || {};
        themeConfig = loadedTheme || DEFAULT_THEME_CONFIG;
    } catch (_) {}

    const themeCssVars = buildThemeCssVars(themeConfig);

    return (
        <html lang="en" className={outfit.variable} suppressHydrationWarning>
            {/* Keep <head> empty of custom React elements: Cloudflare Google Tag Gateway prepends scripts + whitespace text nodes inside <head>, which breaks React 18 head child hydration (#418/#423). Fonts & metadata are handled via next/font and generateMetadata(). */}
            <head />
            <body style={{ overflowX: 'hidden', maxWidth: '100vw', ...themeCssVars }} suppressHydrationWarning>
                {/* GTM noscript iframe fallback — placed immediately after <body> opens as per Google specification */}
                <GoogleTagsBodyNoscript config={googleConfig} />
                <script
                    dangerouslySetInnerHTML={{
                        __html: `
                            (function() {
                                // 1. globalThis polyfill (Chrome < 71, Android 8.0/8.1)
                                if (typeof globalThis === 'undefined') {
                                    if (typeof window !== 'undefined') { window.globalThis = window; }
                                    else if (typeof self !== 'undefined') { self.globalThis = self; }
                                    else if (typeof global !== 'undefined') { global.globalThis = global; }
                                }
                                // 2. Object.fromEntries polyfill (Chrome < 73)
                                if (!Object.fromEntries) {
                                    Object.fromEntries = function(entries) {
                                        if (!entries) return {};
                                        var obj = {};
                                        for (var pair of entries) {
                                            if (pair) obj[pair[0]] = pair[1];
                                        }
                                        return obj;
                                    };
                                }
                                // 3. Array.prototype.flat and flatMap (Chrome < 69)
                                if (!Array.prototype.flat) {
                                    Array.prototype.flat = function(depth) {
                                        depth = depth === undefined ? 1 : Math.floor(depth);
                                        if (depth < 1) return Array.prototype.slice.call(this);
                                        return (function flatten(arr, d) {
                                            return arr.reduce(function(acc, val) {
                                                return acc.concat(Array.isArray(val) && d > 0 ? flatten(val, d - 1) : val);
                                            }, []);
                                        })(this, depth);
                                    };
                                }
                                if (!Array.prototype.flatMap) {
                                    Array.prototype.flatMap = function(cb, thisArg) {
                                        return this.map(cb, thisArg).flat();
                                    };
                                }
                                // 4. Promise.allSettled (Chrome < 76)
                                if (!Promise.allSettled) {
                                    Promise.allSettled = function(promises) {
                                        return Promise.all((promises || []).map(function(p) {
                                            return Promise.resolve(p).then(
                                                function(value) { return { status: 'fulfilled', value: value }; },
                                                function(reason) { return { status: 'rejected', reason: reason }; }
                                            );
                                        }));
                                    };
                                }
                                // 5. crypto.randomUUID (Chrome < 92)
                                if (typeof crypto !== 'undefined' && !crypto.randomUUID) {
                                    crypto.randomUUID = function() {
                                        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
                                            var r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
                                            return v.toString(16);
                                        });
                                    };
                                }
                            })();
                        `,
                    }}
                />
                <script
                    dangerouslySetInnerHTML={{
                        __html: `
                            (function() {
                                try {
                                    const theme = localStorage.getItem('theme') || 'dark';
                                    document.documentElement.setAttribute('data-theme', theme);
                                    var el = document.querySelector('link[rel="icon"]:not([media])');
                                    if (el) {
                                        el.href = theme === 'light' ? '/favicon-light.png' : '/favicon-dark.png';
                                    }
                                } catch (e) {}
                            })();
                        `,
                    }}
                />
                <script
                    dangerouslySetInnerHTML={{
                        __html: `
                            window.triggerNativeDownload = async function(blob, filename) {
                                if (typeof window !== 'undefined' && window.Capacitor) {
                                    try {
                                        const reader = new FileReader();
                                        const dataUrl = await new Promise(function(resolve, reject) {
                                            reader.onload = function() { resolve(reader.result); };
                                            reader.onerror = reject;
                                            reader.readAsDataURL(blob);
                                        });

                                        const a = document.createElement('a');
                                        a.href = dataUrl;
                                        a.download = filename;
                                        a.style.display = 'none';
                                        document.body.appendChild(a);
                                        a.click();
                                        document.body.removeChild(a);
                                        return true;
                                    } catch (err) {
                                        console.error('Native data URI download failed:', err);
                                    }
                                }
                                return false;
                            };

                            window.triggerNativeShare = async function(blob, filename) {
                                if (typeof window !== 'undefined' && window.Capacitor) {
                                    try {
                                        const reader = new FileReader();
                                        const dataUrl = await new Promise(function(resolve, reject) {
                                            reader.onload = function() { resolve(reader.result); };
                                            reader.onerror = reject;
                                            reader.readAsDataURL(blob);
                                        });

                                        const Plugins = window.Capacitor.Plugins || {};
                                        let gpsBridge = Plugins.GPSBridgePlugin;
                                        if (!gpsBridge && window.Capacitor.registerPlugin) {
                                            gpsBridge = window.Capacitor.registerPlugin('GPSBridgePlugin');
                                        }

                                        if (gpsBridge && gpsBridge.shareBase64) {
                                            await gpsBridge.shareBase64({
                                                base64: dataUrl,
                                                filename: filename,
                                                mimeType: blob.type || 'application/pdf'
                                            });
                                            return true;
                                        }
                                    } catch (err) {
                                        console.error('Native data URI share failed:', err);
                                    }
                                }
                                return false;
                            };
                        `
                    }}
                />
                {/* Google tracking tags (GTM, GA4, Ads, Schema) */}
                <GoogleTagsProvider config={googleConfig} />
                {/* Global Print Engine injected via next/script to prevent hydration drop */}
                <Script src="/scripts/_print_func_inject.js?v=20260516_1" strategy="beforeInteractive" />
                {/* Manual ReCAPTCHA loading to ensure Firebase Auth identity verification */}
                <Script src="https://www.google.com/recaptcha/api.js" strategy="afterInteractive" />
                {children}
                {/*
                    Both ClickTracker and FloatingCTA are client components that use
                    hooks (usePathname, useEffect). Wrapping each in Suspense prevents
                    React error #423 "hydration error outside Suspense boundary" which
                    was causing the ENTIRE page root to fall back to client rendering,
                    wiping out all server-rendered sections on the page.
                */}
                <Suspense fallback={null}>
                    <ClickTracker />
                </Suspense>
                <Suspense fallback={null}>
                    <FloatingCTA />
                </Suspense>
                <Suspense fallback={null}>
                    <FirstPartyTracker />
                </Suspense>
                <Suspense fallback={null}>
                    <GooglePhoneConversion />
                </Suspense>
                <Suspense fallback={null}>
                    <WebsiteThemeSync initialTheme={themeConfig} />
                </Suspense>
                <SpeedInsights />
            </body>
        </html>
    )
}
