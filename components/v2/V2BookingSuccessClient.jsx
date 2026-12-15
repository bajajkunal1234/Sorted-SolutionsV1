'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { CheckCircle2, Home, UserPlus, Eye, ArrowRight } from 'lucide-react';

export default function V2BookingSuccessClient() {
    const searchParams = useSearchParams();
    const jobId = searchParams.get('id');
    const router = useRouter();
    const [signupDismissed, setSignupDismissed] = useState(false);

    return (
        <div style={{
            minHeight: 'calc(100vh - 140px)',
            backgroundColor: '#f6f7fb',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '32px 16px 64px',
        }}>
            <div style={{ maxWidth: 560, width: '100%', display: 'flex', flexDirection: 'column', gap: 18 }}>
                <div style={{
                    backgroundColor: '#ffffff',
                    borderRadius: 20,
                    padding: '34px 26px',
                    textAlign: 'center',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 10px 30px rgba(15, 23, 42, 0.06)',
                }}>
                    <div style={{
                        width: 72,
                        height: 72,
                        borderRadius: '50%',
                        backgroundColor: '#dcfce7',
                        color: '#10b981',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: 18,
                    }}>
                        <CheckCircle2 size={42} />
                    </div>

                    <h1 style={{
                        fontSize: 'clamp(22px, 5vw, 28px)',
                        fontWeight: 800,
                        color: '#0f172a',
                        margin: '0 0 8px 0',
                        letterSpacing: '-0.02em',
                    }}>
                        Booking Confirmed!
                    </h1>

                    <p style={{ color: '#475569', fontSize: 15, margin: '0 0 22px 0', lineHeight: 1.5 }}>
                        Your service request has been received. Our dispatch team will contact you shortly to confirm your technician visit.
                    </p>

                    <div style={{
                        backgroundColor: '#f8fafc',
                        padding: '16px 18px',
                        borderRadius: 14,
                        textAlign: 'left',
                        marginBottom: 22,
                        border: '1px solid #e2e8f0',
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                            <span style={{ color: '#64748b', fontSize: 13, fontWeight: 600 }}>Booking ID</span>
                            <span style={{ fontWeight: 800, fontSize: 13.5, color: '#0f172a', wordBreak: 'break-all', fontFamily: 'monospace' }}>
                                #{jobId || 'PENDING'}
                            </span>
                        </div>
                        <div style={{ fontSize: 13, color: '#334155', display: 'flex', flexDirection: 'column', gap: 5 }}>
                            <div>&#9989; Technician assignment in progress</div>
                            <div>&#9989; Confirmation call within 30 mins</div>
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                        <Link
                            href="/customer"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 7,
                                padding: '11px 20px',
                                borderRadius: 12,
                                backgroundColor: 'var(--v2-brand)',
                                color: '#ffffff',
                                fontSize: 14,
                                fontWeight: 700,
                                textDecoration: 'none',
                            }}
                        >
                            <span>My Bookings</span>
                            <ArrowRight size={16} />
                        </Link>
                        <Link
                            href="/"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 7,
                                padding: '11px 20px',
                                borderRadius: 12,
                                backgroundColor: '#f1f5f9',
                                color: '#0f172a',
                                fontSize: 14,
                                fontWeight: 700,
                                textDecoration: 'none',
                            }}
                        >
                            <Home size={16} />
                            <span>Back to Home</span>
                        </Link>
                    </div>
                </div>

                {!signupDismissed && (
                    <div style={{
                        backgroundColor: 'var(--v2-surface)',
                        borderRadius: 18,
                        padding: '20px 22px',
                        border: '1px solid var(--v2-brand-border)',
                        boxShadow: '0 4px 16px rgba(var(--v2-brand-rgb), 0.08)',
                        position: 'relative',
                    }}>
                        <button
                            type="button"
                            onClick={() => setSignupDismissed(true)}
                            aria-label="Dismiss"
                            style={{
                                position: 'absolute',
                                top: 10,
                                right: 14,
                                background: 'none',
                                border: 'none',
                                color: '#94a3b8',
                                cursor: 'pointer',
                                fontSize: 20,
                                lineHeight: 1,
                            }}
                        >
                            &times;
                        </button>

                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                            <div style={{
                                width: 44,
                                height: 44,
                                borderRadius: 12,
                                flexShrink: 0,
                                background: 'linear-gradient(135deg, var(--v2-brand), var(--v2-brand-end))',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}>
                                <Eye size={20} color="#ffffff" />
                            </div>
                            <div style={{ flex: 1 }}>
                                <h2 style={{ fontSize: 15.5, fontWeight: 800, color: '#0f172a', margin: '0 0 5px 0' }}>
                                    Track your service live
                                </h2>
                                <p style={{ fontSize: 13, color: '#475569', margin: '0 0 14px 0', lineHeight: 1.5 }}>
                                    Sign in with your mobile number to view your technician assignment, live updates, and GST invoice.
                                </p>
                                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            const dest = `/login?flow=signup&booking=${jobId || ''}`;
                                            import('@/lib/v2/clickFeedback').then((m) => m.startNavigationFeedback?.('Opening Account Setup…', dest, e.currentTarget)).catch(() => {});
                                            router.push(dest);
                                        }}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            padding: '9px 16px',
                                            borderRadius: 10,
                                            border: 'none',
                                            backgroundColor: 'var(--v2-brand)',
                                            color: '#ffffff',
                                            fontSize: 13,
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <UserPlus size={15} />
                                        <span>Create Free Account</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSignupDismissed(true)}
                                        style={{
                                            background: 'none',
                                            border: 'none',
                                            color: '#64748b',
                                            cursor: 'pointer',
                                            fontSize: 13,
                                            fontWeight: 600,
                                            padding: '8px 4px',
                                        }}
                                    >
                                        No thanks
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
