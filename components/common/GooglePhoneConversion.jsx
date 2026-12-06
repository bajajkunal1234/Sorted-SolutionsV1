'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

const EXCLUDED_PATHS = ['/admin', '/technician', '/partner', '/login', '/newera', '/print', '/sitemap-page'];
const CONVERSION_TARGET = 'AW-17188462382/woHECJyJpIQcEK6-jIRA';
const DEFAULT_CONVERSION_NUMBER = '+91-8928895590';
const PHONE_TEXT_RE = /(?:\+?91[-\s]?)?8928895590/g;

function applyGfnToTelLinks(formattedNumber, mobileNumber) {
    if (typeof document === 'undefined' || !mobileNumber) return;
    const cleanMobile = String(mobileNumber).trim();
    if (!cleanMobile) return;
    const targetHref = `tel:${cleanMobile}`;

    document.querySelectorAll('a[href^="tel:"]').forEach((el) => {
        el.setAttribute('href', targetHref);
        if (formattedNumber) {
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            let node;
            while ((node = walker.nextNode())) {
                if (PHONE_TEXT_RE.test(node.nodeValue || '')) {
                    node.nodeValue = node.nodeValue.replace(PHONE_TEXT_RE, formattedNumber);
                }
                PHONE_TEXT_RE.lastIndex = 0;
            }
        }
    });
}

/**
 * Registers Google Ads Website Call Conversion (phone_conversion_callback) on
 * every public route load & client-side transition so Call buttons without visible
 * digits (e.g. header "Call" and homepage Call Assist buttons) swap their tel: href
 * to the Google Forwarding Number for Google Ads visitors.
 */
export default function GooglePhoneConversion() {
    const pathname = usePathname();
    const swappedRef = useRef(null);

    useEffect(() => {
        if (!pathname || EXCLUDED_PATHS.some((p) => pathname.startsWith(p))) return;
        if (typeof window === 'undefined') return;

        // Immediately re-apply an already-resolved GFN after Next.js SPA route switches
        let delayedTimer = null;
        if (swappedRef.current?.mobile) {
            applyGfnToTelLinks(swappedRef.current.formatted, swappedRef.current.mobile);
            delayedTimer = setTimeout(() => {
                if (swappedRef.current?.mobile) {
                    applyGfnToTelLinks(swappedRef.current.formatted, swappedRef.current.mobile);
                }
            }, 300);
        }

        window.dataLayer = window.dataLayer || [];
        function gtag() {
            window.dataLayer.push(arguments);
        }
        const dispatchGtag = typeof window.gtag === 'function' ? window.gtag : gtag;
        if (typeof window.gtag !== 'function') {
            window.gtag = gtag;
        }

        dispatchGtag('config', CONVERSION_TARGET, {
            phone_conversion_number: DEFAULT_CONVERSION_NUMBER,
            phone_conversion_callback: function (formatted_number, mobile_number) {
                if (!mobile_number) return;
                swappedRef.current = {
                    formatted: formatted_number || '',
                    mobile: mobile_number,
                };
                applyGfnToTelLinks(formatted_number, mobile_number);
            },
        });

        return () => {
            if (delayedTimer) clearTimeout(delayedTimer);
        };
    }, [pathname]);

    return null;
}
