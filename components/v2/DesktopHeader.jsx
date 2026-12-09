'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MapPin, ChevronDown, ShoppingCart, User, Phone } from 'lucide-react';
import { useV2Cart } from './CartContext';
import { formatINR } from '@/lib/v2/catalogConfig';
import { trackStorefrontClick } from '@/lib/v2/trackClick';
import ServiceSearchBox from './ServiceSearchBox';

export default function DesktopHeader() {
    const pathname = usePathname();
    const {
        location,
        setLocationModalOpen,
        totals,
        setCartOpen,
        customerSession,
        brandLogos,
        callPhoneNumber,
    } = useV2Cart();

    const locText = location.locality
        ? `${location.locality}${location.pincode ? `, ${location.pincode}` : ''}`
        : 'Mumbai — Select Locality';

    const headerLogo = brandLogos?.dayModeLogo || '/images/logos/logo-day.png';
    const cleanCallTel = (callPhoneNumber || '+918928895590').replace(/[^+\d]/g, '');

    return (
        <header className="v2-desktop-header">
            <div className="v2-container v2-header-inner">
                <Link href="/" className="v2-brand-link" aria-label={brandLogos?.altText || "Sorted Solutions"} style={{ display: 'inline-flex', alignItems: 'center' }}>
                    <img
                        src={headerLogo}
                        alt={brandLogos?.altText || "Sorted Solutions"}
                        style={{
                            height: 46,
                            maxHeight: 53,
                            width: 'auto',
                            maxWidth: 192,
                            objectFit: 'contain',
                            display: 'block'
                        }}
                        onError={(e) => { e.currentTarget.src = '/logo.jpg'; }}
                    />
                </Link>

                <div className="v2-header-controls">
                    <button
                        type="button"
                        className="v2-loc-pill"
                        onClick={() => setLocationModalOpen(true)}
                        suppressHydrationWarning
                    >
                        <MapPin size={16} color="var(--v2-brand)" style={{ flexShrink: 0 }} />
                        <span className="v2-loc-pill-text" suppressHydrationWarning>{locText}</span>
                        <ChevronDown size={15} color="#64748b" style={{ flexShrink: 0 }} />
                    </button>

                    <ServiceSearchBox variant="desktop" />
                </div>

                <nav className="v2-header-actions" aria-label="Main navigation">
                    <Link
                        href="/services"
                        className={`v2-nav-link ${pathname?.startsWith('/services') ? 'active' : ''}`}
                    >
                        Services
                    </Link>
                    <Link
                        href="/customer?tab=plans"
                        className={`v2-nav-link ${pathname === '/customer' ? 'active' : ''}`}
                    >
                        AMC & Rentals
                    </Link>

                    <button
                        type="button"
                        className={`v2-cart-btn ${totals.totalCount > 0 ? 'has-items' : ''}`}
                        onClick={() => setCartOpen(true)}
                        suppressHydrationWarning
                    >
                        <ShoppingCart size={16} />
                        <span suppressHydrationWarning>
                            {totals.totalCount > 0
                                ? `${totals.totalCount} · ${formatINR(totals.grandTotal)}`
                                : 'Cart'}
                        </span>
                    </button>

                    <Link href="/customer" className="v2-icon-btn" suppressHydrationWarning>
                        <User size={16} />
                        <span suppressHydrationWarning>{customerSession?.name?.split(' ')[0] || 'Account'}</span>
                    </Link>

                    <a
                        href={`tel:${cleanCallTel}`}
                        aria-label="Call Sorted Solutions"
                        className="v2-desktop-call-btn"
                        onClick={() => trackStorefrontClick('call')}
                    >
                        <Phone size={14} fill="currentColor" strokeWidth={2.2} />
                        <span>Call</span>
                    </a>
                </nav>
            </div>
        </header>
    );
}
