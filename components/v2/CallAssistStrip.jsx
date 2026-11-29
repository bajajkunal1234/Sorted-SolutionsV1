'use client';

import { Phone } from 'lucide-react';
import { DEFAULT_CALL_ASSIST, sanitizeCallAssist } from '@/lib/v2/homepageSectionsConfig';

function pushGtm(event) {
    if (typeof window !== 'undefined') {
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({ event });
    }
}

function WhatsAppGlyph() {
    return (
        <svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor" aria-hidden="true">
            <path d="M12.04 2C6.51 2 2.02 6.49 2.02 12.02c0 1.96.57 3.86 1.65 5.49L2 22l4.64-1.58a9.98 9.98 0 0 0 5.4 1.56h.01c5.52 0 10.01-4.49 10.01-10.02C22.06 6.49 17.57 2 12.04 2Zm5.83 14.23c-.25.7-1.45 1.34-2.01 1.42-.51.08-1.17.11-1.88-.12-.43-.14-.99-.32-1.7-.63-2.99-1.29-4.94-4.3-5.09-4.5-.15-.2-1.22-1.62-1.22-3.09 0-1.47.77-2.2 1.04-2.5.27-.3.6-.37.8-.37.2 0 .4 0 .58.01.19.01.44-.07.69.52.25.6.86 2.09.94 2.24.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.18-.32.4-.45.53-.15.15-.31.31-.13.61.18.3.78 1.29 1.68 2.09 1.16 1.03 2.13 1.35 2.43 1.5.3.15.48.13.66-.08.18-.2.75-.88.95-1.18.2-.3.4-.25.68-.15.27.1 1.75.83 2.05.98.3.15.5.22.58.35.08.13.08.73-.17 1.43Z" />
        </svg>
    );
}

export default function CallAssistStrip({ config = null, preview = false }) {
    const cfg = sanitizeCallAssist(config || DEFAULT_CALL_ASSIST);
    if (!preview && cfg.enabled === false) return null;

    const cleanTel = (cfg.phoneNumber || '+918928895590').replace(/[^+\d]/g, '');
    const waDigits = (cfg.whatsappNumber || '918928895590').replace(/[^\d]/g, '');
    const waHref = cfg.whatsappMessage
        ? `https://wa.me/${waDigits}?text=${encodeURIComponent(cfg.whatsappMessage)}`
        : `https://wa.me/${waDigits}`;

    const shakeClass = cfg.shakeEnabled
        ? `is-ringing intensity-${cfg.shakeIntensity || 'medium'}`
        : '';

    return (
        <section className="v2-call-assist-section">
            <div className="v2-container">
                <div className="v2-call-assist-card">
                    <div className="v2-call-assist-copy">
                        <strong className="v2-call-assist-title">{cfg.title}</strong>
                        {cfg.subtitle && (
                            <span className="v2-call-assist-sub">{cfg.subtitle}</span>
                        )}
                    </div>

                    <div className="v2-call-assist-actions">
                        <a
                            href={preview ? undefined : `tel:${cleanTel}`}
                            onClick={(e) => {
                                if (preview) {
                                    e.preventDefault();
                                    return;
                                }
                                pushGtm('custom_call_click');
                            }}
                            className={`v2-call-assist-btn ${shakeClass}`}
                        >
                            <Phone size={15} fill="currentColor" strokeWidth={2.2} style={{ flexShrink: 0 }} />
                            <span>{cfg.callText}</span>
                        </a>

                        {cfg.showWhatsapp !== false && (
                            <a
                                href={preview ? undefined : waHref}
                                target={preview ? undefined : '_blank'}
                                rel={preview ? undefined : 'noopener noreferrer'}
                                aria-label="Chat on WhatsApp"
                                onClick={(e) => {
                                    if (preview) {
                                        e.preventDefault();
                                        return;
                                    }
                                    pushGtm('custom_whatsapp_click');
                                }}
                                className="v2-whatsapp-assist-btn"
                            >
                                <WhatsAppGlyph />
                            </a>
                        )}
                    </div>
                </div>
            </div>
        </section>
    );
}
