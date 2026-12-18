'use client';

import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { ArrowLeft, MapPin, ChevronDown, Phone } from 'lucide-react';
import { useV2Cart } from './CartContext';
import { trackStorefrontClick } from '@/lib/v2/trackClick';

/**
 * Common top floating header row shared across homepage and service/category pages:
 * [Optional Back Arrow] + [Floating Brand Logo] | [Locality Selector] ... [Call Button]
 */
export default function HeroTopHeaderBar({
    initialLogos = null,
    phoneNumber = null,
    showBackButton = false,
    backHref = '/',
    backTitle = 'Back to Home'
}) {
    const router = useRouter();
    const pathname = usePathname();
    const { location, setLocationModalOpen, brandLogos, callPhoneNumber, prevPath } = useV2Cart();

    const effectiveLogos = brandLogos || initialLogos;
    const heroDarkLogo = effectiveLogos?.darkModeLogo || effectiveLogos?.dayModeLogo || '/images/logos/logo-dark.png';

    const primaryAddressTitle = location.flat && location.building
        ? `${location.flat}, ${location.building}`
        : (location.locality || 'Select Locality');

    const cleanCallTel = (phoneNumber || callPhoneNumber || '+918928895590').replace(/[^+\d]/g, '');

    return (
        <div className={`v2-hero-top-meta ${showBackButton ? 'has-back-btn' : ''}`}>
            <div className="v2-hero-top-brand-loc">
                {showBackButton && (
                    <Link
                        href={backHref}
                        prefetch={true}
                        className="v2-hero-back-btn"
                        aria-label={backTitle}
                        title={backTitle}
                        onClick={(e) => {
                            if (
                                prevPath &&
                                prevPath !== pathname &&
                                !prevPath.startsWith('/checkout') &&
                                (prevPath === backHref || backHref === '/services')
                            ) {
                                e.preventDefault();
                                router.back();
                            }
                        }}
                    >
                        <ArrowLeft size={21} strokeWidth={2.8} />
                    </Link>
                )}

                <Link
                    href="/"
                    prefetch={true}
                    aria-label={effectiveLogos?.altText || 'Sorted Solutions'}
                    className="v2-hero-floating-logo"
                >
                    <img
                        src={heroDarkLogo}
                        alt={effectiveLogos?.altText || 'Sorted Solutions'}
                        suppressHydrationWarning
                        onError={(e) => {
                            if (effectiveLogos?.dayModeLogo && e.currentTarget.src !== effectiveLogos.dayModeLogo) {
                                e.currentTarget.src = effectiveLogos.dayModeLogo;
                            } else {
                                e.currentTarget.src = '/images/logos/logo-dark.png';
                            }
                        }}
                    />
                </Link>

                <span className="v2-hero-top-divider" aria-hidden="true" />

                <button
                    type="button"
                    className="v2-mobile-loc-btn"
                    onClick={() => setLocationModalOpen(true)}
                    suppressHydrationWarning
                >
                    <span className="v2-mobile-loc-left">
                        <MapPin size={15} style={{ flexShrink: 0, color: '#ffffff' }} />
                        <span className="v2-mobile-loc-title" suppressHydrationWarning>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {primaryAddressTitle}
                            </span>
                            <ChevronDown size={13} style={{ flexShrink: 0, opacity: 0.9 }} />
                        </span>
                    </span>
                </button>
            </div>

            <a
                href={`tel:${cleanCallTel}`}
                aria-label="Call Sorted Solutions"
                className="v2-hero-header-call-btn"
                onClick={() => trackStorefrontClick('call')}
            >
                <Phone size={13} fill="currentColor" strokeWidth={2.2} />
                <span>Call</span>
            </a>
        </div>
    );
}
