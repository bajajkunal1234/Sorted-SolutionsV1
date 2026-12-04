'use client';

import { useState, useEffect } from 'react';

/**
 * Renders a mailto: email link only after client hydration completes.
 * Prevents Cloudflare Email Address Obfuscation from rewriting SSR HTML
 * into /cdn-cgi/l/email-protection links and __cf_email__ spans, which
 * otherwise triggers React hydration mismatches (#418 / #423).
 */
export default function SafeEmailLink({
    user = 'support',
    domain = 'sortedsolutions.in',
    prefix = '',
    fallbackHref = '/contact',
    fallbackText = 'Contact Support Desk',
    className = '',
    style = undefined,
    icon = null,
}) {
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    if (!mounted) {
        return (
            <a href={fallbackHref} className={className || undefined} style={style}>
                {icon}
                <span>
                    {prefix}{fallbackText}
                </span>
            </a>
        );
    }

    const email = [user, domain].join('@');
    return (
        <a href={`mailto:${email}`} className={className || undefined} style={style}>
            {icon}
            <span>
                {prefix}{email}
            </span>
        </a>
    );
}
