'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { PhoneCall, CheckCircle2, ArrowRight, ShieldCheck } from 'lucide-react';
import { useV2Cart } from './CartContext';
import {
    ensureVisitorIds,
    identifyVisitor,
    pushDataLayerEvent,
    trackVisitorEvent,
} from '@/lib/v2/trackClick';
import { formatINR } from '@/lib/v2/catalogConfig';

/**
 * High-intent 1-field callback & quick booking capture strip for paid/organic visitors
 * who hesitate to dial directly or browse service cards without adding to cart.
 * Submits directly into /api/booking/enquiry (Admin Jobs/Enquiries + instant notification).
 */
export default function QuickCallbackStrip({
    category = null,
    subcategoryName = '',
    lowestPrice = 199,
    serviceName = '',
    idPrefix = 'v2-quick-callback',
}) {
    const { location, customerSession, items, totals } = useV2Cart();
    const [phone, setPhone] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [submittedPhone, setSubmittedPhone] = useState('');

    useEffect(() => {
        const stored = String(customerSession?.phone || customerSession?.mobile || '')
            .replace(/\D/g, '')
            .slice(-10);
        if (stored.length === 10 && !phone) {
            setPhone(stored);
        }
    }, [customerSession, phone]);

    const handlePhoneChange = (e) => {
        const digits = String(e.target.value || '').replace(/\D/g, '').slice(0, 10);
        setPhone(digits);
        if (error) setError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const digits = phone.replace(/\D/g, '').slice(-10);
        if (digits.length !== 10 || !/^[6-9]\d{9}$/.test(digits)) {
            setError('Enter a valid 10-digit Indian mobile number');
            return;
        }

        setSubmitting(true);
        setError('');

        try {
            const { session_id } = ensureVisitorIds();
            const catName = category?.name || 'Appliance Repair';
            const subLabel = subcategoryName || '';
            const issueLabel =
                items.length > 0
                    ? items.map(i => `${i.name}${i.qty > 1 ? ` x${i.qty}` : ''}`).join(', ')
                    : serviceName
                    ? `${serviceName}${subLabel ? ` (${subLabel})` : ''} — Quick Callback`
                    : `${subLabel || catName} Inspection / Callback`;

            const res = await fetch('/api/booking/enquiry', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    origin: 'category_quick_callback',
                    categoryId: category?.slug || '',
                    categoryName: catName,
                    subcategoryId: subLabel,
                    subcategoryName: subLabel,
                    issueName: issueLabel,
                    locality: location?.locality || '',
                    pincode: location?.pincode || '',
                    phone: digits,
                    session_id,
                    name: customerSession?.name || '',
                    ...(items.length > 0 ? { items, totalAmount: totals.grandTotal } : {}),
                }),
            });

            const json = await res.json();
            if (!res.ok || !json?.success) {
                throw new Error(json?.error || 'Could not submit request. Please try again.');
            }

            identifyVisitor({
                id: customerSession?.id || customerSession?.customerId || null,
                name: customerSession?.name || null,
                phone: digits,
                role: 'customer',
            });

            trackVisitorEvent(
                'callback_requested',
                `Callback requested for ${subLabel || catName} (+91-${digits})`,
                {
                    category: category?.slug || '',
                    subcategory: subLabel,
                    locality: location?.locality || '',
                    hasCartItems: items.length > 0,
                    enquiryId: json.enquiryId || null,
                },
                { user_phone: digits }
            );

            pushDataLayerEvent('generate_lead', {
                lead_source: 'category_quick_callback',
                category: catName,
                subcategory: subLabel,
                value: items.length > 0 ? totals.grandTotal : lowestPrice,
                currency: 'INR',
            });

            setSubmittedPhone(digits);
        } catch (err) {
            setError(err?.message || 'Unable to submit right now. Please tap Call.');
        } finally {
            setSubmitting(false);
        }
    };

    if (submittedPhone) {
        return (
            <section
                id={idPrefix}
                className="v2-quick-callback-card is-success"
                data-section-name="Quick Callback Capture"
            >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                    <CheckCircle2 size={22} color="#059669" style={{ flexShrink: 0, marginTop: 2 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14.5, fontWeight: 800, color: '#065f46', lineHeight: 1.3 }}>
                            Callback Confirmed for +91-{submittedPhone}
                        </div>
                        <p style={{ fontSize: 12.5, color: '#047857', margin: '4px 0 10px 0', lineHeight: 1.45 }}>
                            Our technician coordinator is calling you within <strong>2 minutes</strong> for{' '}
                            <strong>{subcategoryName || category?.name || 'your service'}</strong>. Pay ₹0 now.
                        </p>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <Link
                                href="/checkout"
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 5,
                                    padding: '7px 12px',
                                    borderRadius: 8,
                                    backgroundColor: '#059669',
                                    color: '#ffffff',
                                    fontSize: 12,
                                    fontWeight: 700,
                                    textDecoration: 'none',
                                }}
                            >
                                <span>Or Pick Arrival Slot Online</span>
                                <ArrowRight size={13} />
                            </Link>
                            <button
                                type="button"
                                onClick={() => setSubmittedPhone('')}
                                style={{
                                    border: 'none',
                                    background: 'transparent',
                                    color: '#065f46',
                                    fontSize: 12,
                                    fontWeight: 600,
                                    textDecoration: 'underline',
                                    cursor: 'pointer',
                                    padding: 0,
                                }}
                            >
                                Change number
                            </button>
                        </div>
                    </div>
                </div>
            </section>
        );
    }

    return (
        <section
            id={idPrefix}
            className="v2-quick-callback-card"
            data-section-name="Quick Callback Capture"
        >
            <div className="v2-quick-callback-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="v2-quick-callback-badge">
                        <PhoneCall size={14} />
                    </span>
                    <div>
                        <strong className="v2-quick-callback-title">
                            Prefer we call you back? Book in 10 seconds
                        </strong>
                        <span className="v2-quick-callback-sub">
                            Inspection from {formatINR(lowestPrice)} · Pay ₹0 now · Adjusted in final repair bill
                        </span>
                    </div>
                </div>
            </div>

            <form onSubmit={handleSubmit} className="v2-quick-callback-form" noValidate>
                <div className="v2-quick-callback-input-wrap">
                    <span className="v2-quick-callback-prefix">+91</span>
                    <input
                        id={`${idPrefix}-phone`}
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        maxLength={10}
                        value={phone}
                        onChange={handlePhoneChange}
                        placeholder="Enter 10-digit mobile number"
                        aria-label="Enter 10-digit mobile number for callback"
                        className="v2-quick-callback-input"
                    />
                </div>
                <button
                    type="submit"
                    disabled={submitting}
                    className="v2-quick-callback-btn"
                >
                    <span>{submitting ? 'Booking...' : 'Get Callback'}</span>
                    {!submitting && <ArrowRight size={14} />}
                </button>
            </form>

            {error ? (
                <div style={{ fontSize: 12, color: '#dc2626', fontWeight: 600, marginTop: 6 }}>
                    {error}
                </div>
            ) : (
                <div className="v2-quick-callback-trust">
                    <ShieldCheck size={13} color="#059669" style={{ flexShrink: 0 }} />
                    <span>
                        No spam · Instant confirmation{location?.locality ? ` for ${location.locality}` : ''} · 90-min Mumbai doorstep visit
                    </span>
                </div>
            )}
        </section>
    );
}
