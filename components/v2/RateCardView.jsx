'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { ArrowLeft, Search, X } from 'lucide-react';

function formatInr(amount) {
    const num = Number(amount) || 0;
    return `₹${num.toLocaleString('en-IN')}`;
}

export default function RateCardView({ category, rateCard, heroTitle }) {
    const [searchQuery, setSearchQuery] = useState('');

    const items = Array.isArray(rateCard?.items) ? rateCard.items : [];

    // Group items preserving first-seen group order
    const groupedSections = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const filtered = q
            ? items.filter(
                it =>
                    String(it.name || '').toLowerCase().includes(q) ||
                    String(it.group || '').toLowerCase().includes(q)
            )
            : items;

        const map = new Map();
        filtered.forEach(item => {
            const grp = String(item.group || 'General').trim() || 'General';
            if (!map.has(grp)) map.set(grp, []);
            map.get(grp).push(item);
        });

        return Array.from(map.entries()).map(([groupName, groupItems]) => ({
            groupName,
            items: groupItems
        }));
    }, [items, searchQuery]);

    const title = rateCard?.title || `${category?.name || 'Appliance'} Rate Card`;

    return (
        <div style={{ backgroundColor: '#ffffff', minHeight: '75vh' }}>
            <div style={{
                maxWidth: 780,
                margin: '0 auto',
                padding: '20px 16px 72px',
                fontFamily: 'var(--v2-font, system-ui, -apple-system, sans-serif)'
            }}>
                {/* Top Navigation & Search Row */}
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                    marginBottom: 24
                }}>
                    <Link
                        href={`/services/${category?.slug || ''}`}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            fontSize: 13.5,
                            fontWeight: 600,
                            color: '#334155',
                            textDecoration: 'none',
                            padding: '6px 12px',
                            borderRadius: 8,
                            backgroundColor: '#f8fafc',
                            border: '1px solid #e2e8f0'
                        }}
                    >
                        <ArrowLeft size={15} />
                        <span>Back to {heroTitle || category?.name || 'Services'}</span>
                    </Link>

                    {items.length > 0 && (
                        <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 280 }}>
                            <Search
                                size={14}
                                style={{
                                    position: 'absolute',
                                    left: 10,
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    color: '#64748b',
                                    pointerEvents: 'none'
                                }}
                            />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search item or group..."
                                aria-label="Search rate card items"
                                style={{
                                    width: '100%',
                                    padding: '7px 28px 7px 30px',
                                    fontSize: 13,
                                    borderRadius: 8,
                                    border: '1px solid #cbd5e1',
                                    backgroundColor: '#ffffff',
                                    color: '#0f172a',
                                    outline: 'none'
                                }}
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery('')}
                                    aria-label="Clear search"
                                    style={{
                                        position: 'absolute',
                                        right: 8,
                                        top: '50%',
                                        transform: 'translateY(-50%)',
                                        background: 'none',
                                        border: 'none',
                                        cursor: 'pointer',
                                        color: '#64748b',
                                        padding: 2,
                                        display: 'flex',
                                        alignItems: 'center'
                                    }}
                                >
                                    <X size={13} />
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {/* Centered Clean Page Title (Android Screen Repair Price List Style) */}
                <div style={{ textAlign: 'center', marginBottom: 24 }}>
                    <h1 style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 10,
                        fontSize: 'clamp(20px, 4vw, 25px)',
                        fontWeight: 800,
                        color: '#0f172a',
                        margin: '0 0 8px 0',
                        letterSpacing: '-0.015em'
                    }}>
                        <span
                            aria-hidden="true"
                            style={{
                                display: 'inline-block',
                                width: 13,
                                height: 13,
                                backgroundColor: '#0f172a',
                                flexShrink: 0
                            }}
                        />
                        <span>{title}</span>
                    </h1>

                    {rateCard?.labourNote && (
                        <p style={{
                            margin: '0 auto',
                            maxWidth: 640,
                            fontSize: 12.5,
                            lineHeight: 1.5,
                            color: '#475569'
                        }}>
                            {rateCard.labourNote}
                        </p>
                    )}
                </div>

                {/* Empty / Search-Empty State */}
                {groupedSections.length === 0 ? (
                    <div style={{
                        padding: '36px 20px',
                        textAlign: 'center',
                        border: '1px solid #cbd5e1',
                        borderRadius: 8,
                        backgroundColor: '#f8fafc',
                        color: '#475569',
                        fontSize: 14
                    }}>
                        {searchQuery.trim() ? (
                            <>
                                No items matching &ldquo;{searchQuery.trim()}&rdquo;.{' '}
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery('')}
                                    style={{
                                        background: 'none',
                                        border: 'none',
                                        color: '#003875',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        textDecoration: 'underline'
                                    }}
                                >
                                    Clear filter
                                </button>
                            </>
                        ) : (
                            'No rate card items are currently listed for this category.'
                        )}
                    </div>
                ) : (
                    /* Grouped Tables Matching Simple Clean Table Layout */
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
                        {groupedSections.map((section) => (
                            <section key={section.groupName}>
                                <h2 style={{
                                    fontSize: 15.5,
                                    fontWeight: 800,
                                    color: '#0f172a',
                                    margin: '0 0 8px 0'
                                }}>
                                    {section.groupName}
                                </h2>

                                <div style={{ overflowX: 'auto' }}>
                                    <table style={{
                                        width: '100%',
                                        borderCollapse: 'collapse',
                                        border: '1px solid #64748b',
                                        backgroundColor: '#ffffff',
                                        fontSize: 13.5
                                    }}>
                                        <thead>
                                            <tr style={{ backgroundColor: '#003875', color: '#ffffff' }}>
                                                <th style={{
                                                    textAlign: 'left',
                                                    padding: '9px 12px',
                                                    fontWeight: 700,
                                                    border: '1px solid #1e3a8a',
                                                    width: '56%'
                                                }}>
                                                    Item Name
                                                </th>
                                                <th style={{
                                                    textAlign: 'center',
                                                    padding: '9px 10px',
                                                    fontWeight: 700,
                                                    border: '1px solid #1e3a8a',
                                                    width: '22%'
                                                }}>
                                                    Price
                                                </th>
                                                <th style={{
                                                    textAlign: 'center',
                                                    padding: '9px 10px',
                                                    fontWeight: 700,
                                                    border: '1px solid #1e3a8a',
                                                    width: '22%'
                                                }}>
                                                    Labour
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {section.items.map((item, idx) => {
                                                const rowBg = idx % 2 === 0 ? '#f1f3f5' : '#ffffff';
                                                const hasLabour = Number(item.labour) > 0;
                                                return (
                                                    <tr key={item.id || `${section.groupName}-${idx}`} style={{ backgroundColor: rowBg }}>
                                                        <td style={{
                                                            padding: '7px 12px',
                                                            border: '1px solid #cbd5e1',
                                                            color: '#0f172a',
                                                            fontWeight: 500,
                                                            lineHeight: 1.4
                                                        }}>
                                                            {item.name}
                                                        </td>
                                                        <td style={{
                                                            padding: '7px 10px',
                                                            border: '1px solid #cbd5e1',
                                                            textAlign: 'center',
                                                            color: '#0f172a',
                                                            fontWeight: 600,
                                                            fontVariantNumeric: 'tabular-nums',
                                                            whiteSpace: 'nowrap'
                                                        }}>
                                                            {formatInr(item.price)}
                                                        </td>
                                                        <td style={{
                                                            padding: '7px 10px',
                                                            border: '1px solid #cbd5e1',
                                                            textAlign: 'center',
                                                            color: hasLabour ? '#0f172a' : '#64748b',
                                                            fontWeight: hasLabour ? 600 : 400,
                                                            fontVariantNumeric: 'tabular-nums',
                                                            whiteSpace: 'nowrap'
                                                        }}>
                                                            {hasLabour ? formatInr(item.labour) : '—'}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        ))}
                    </div>
                )}

                {/* Bottom CTA Back to Service Booking */}
                <div style={{
                    marginTop: 36,
                    paddingTop: 20,
                    borderTop: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12
                }}>
                    <span style={{ fontSize: 13, color: '#64748b' }}>
                        Prices shown are inclusive of genuine spare sourcing. GST applies as per invoice.
                    </span>
                    <Link
                        href={`/services/${category?.slug || ''}`}
                        style={{
                            padding: '9px 18px',
                            borderRadius: 8,
                            backgroundColor: '#003875',
                            color: '#ffffff',
                            fontSize: 13.5,
                            fontWeight: 700,
                            textDecoration: 'none'
                        }}
                    >
                        Book {category?.name || 'Service'}
                    </Link>
                </div>
            </div>
        </div>
    );
}
