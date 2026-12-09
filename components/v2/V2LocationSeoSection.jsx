import Link from 'next/link';
import { MapPin, HelpCircle, Navigation } from 'lucide-react';

/**
 * Renders localized SEO content (localities covered, local FAQs, nearby Mumbai locations)
 * on /location/[loc] and /location/[loc]/[service] using V2 light cards.
 */
export default function V2LocationSeoSection({ locationContext = null }) {
    if (!locationContext) return null;

    const {
        name = '',
        localities = [],
        faqs = [],
        otherLocations = [],
        serviceName = '',
    } = locationContext;

    const cleanLocalities = Array.isArray(localities) ? localities.filter(Boolean) : [];
    const cleanFaqs = Array.isArray(faqs) ? faqs.filter(f => f && (f.question || f.q) && (f.answer || f.a)) : [];
    const cleanOtherLocations = Array.isArray(otherLocations) ? otherLocations.filter(Boolean) : [];

    if (cleanLocalities.length === 0 && cleanFaqs.length === 0 && cleanOtherLocations.length === 0) {
        return null;
    }

    return (
        <section style={{ backgroundColor: '#f8fafc', borderTop: '1px solid #e2e8f0', padding: '28px 0 36px' }}>
            <div className="v2-container" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                {cleanLocalities.length > 0 && (
                    <div style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: 16,
                        padding: '18px 20px',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                            <MapPin size={17} color="var(--v2-brand)" />
                            <h2 style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: 0 }}>
                                Areas We Cover in {name}
                            </h2>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                            {cleanLocalities.map((area, idx) => (
                                <span
                                    key={`${area}-${idx}`}
                                    style={{
                                        padding: '6px 12px',
                                        borderRadius: 999,
                                        backgroundColor: idx === 0 ? 'var(--v2-brand-tint)' : '#f8fafc',
                                        border: idx === 0 ? '1px solid var(--v2-brand-border-strong)' : '1px solid #e2e8f0',
                                        color: idx === 0 ? 'var(--v2-brand)' : '#334155',
                                        fontSize: 12.5,
                                        fontWeight: 600,
                                    }}
                                >
                                    {area}
                                </span>
                            ))}
                        </div>
                    </div>
                )}

                {cleanFaqs.length > 0 && (
                    <div style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: 16,
                        padding: '18px 20px',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                            <HelpCircle size={17} color="var(--v2-brand)" />
                            <h2 style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: 0 }}>
                                {serviceName ? `${serviceName} FAQs in ${name}` : `Frequently Asked Questions in ${name}`}
                            </h2>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            {cleanFaqs.map((faq, idx) => (
                                <details
                                    key={faq.id || idx}
                                    style={{
                                        border: '1px solid #e2e8f0',
                                        borderRadius: 12,
                                        padding: '12px 14px',
                                        backgroundColor: '#f8fafc',
                                    }}
                                >
                                    <summary style={{
                                        fontSize: 13.5,
                                        fontWeight: 700,
                                        color: '#0f172a',
                                        cursor: 'pointer',
                                        lineHeight: 1.4,
                                    }}>
                                        {faq.question || faq.q}
                                    </summary>
                                    <p style={{
                                        margin: '8px 0 0',
                                        fontSize: 13,
                                        color: '#475569',
                                        lineHeight: 1.55,
                                    }}>
                                        {faq.answer || faq.a}
                                    </p>
                                </details>
                            ))}
                        </div>
                    </div>
                )}

                {cleanOtherLocations.length > 0 && (
                    <div style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: 16,
                        padding: '18px 20px',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                            <Navigation size={16} color="var(--v2-brand)" />
                            <h2 style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: 0 }}>
                                Explore Nearby Mumbai Locations
                            </h2>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                            {cleanOtherLocations.map((item, idx) => {
                                const rawLabel = typeof item === 'string' ? item : (item.name || item.label || item.slug || '');
                                const rawSlug = typeof item === 'string'
                                    ? item.toLowerCase().trim().replace(/\s+/g, '-')
                                    : (item.slug || rawLabel.toLowerCase().trim().replace(/\s+/g, '-'));
                                const href = item?.url || `/location/${rawSlug}`;
                                if (!rawLabel) return null;
                                return (
                                    <Link
                                        key={`${rawSlug}-${idx}`}
                                        href={href}
                                        style={{
                                            padding: '6px 12px',
                                            borderRadius: 999,
                                            border: '1px solid #e2e8f0',
                                            backgroundColor: '#ffffff',
                                            color: '#334155',
                                            fontSize: 12.5,
                                            fontWeight: 600,
                                            textDecoration: 'none',
                                        }}
                                    >
                                        {rawLabel}
                                    </Link>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}
