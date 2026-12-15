'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { attemptChunkReload, isChunkLoadError, trackClientError } from '@/lib/v2/trackClick';

export default function AppErrorBoundary({ error, reset }) {
    const [reloadingChunk, setReloadingChunk] = useState(false);
    const [isChunkErr, setIsChunkErr] = useState(false);

    useEffect(() => {
        const chunkErr = isChunkLoadError(error);
        setIsChunkErr(chunkErr);
        trackClientError(error, 'next_error_boundary', {
            digest: error?.digest || null,
            boundary: 'app/error.js',
        });

        if (chunkErr && attemptChunkReload('app_error')) {
            setReloadingChunk(true);
        }
    }, [error]);

    const handleRetry = () => {
        if (isChunkErr || reloadingChunk) {
            window.location.reload();
            return;
        }
        try {
            reset?.();
        } catch (_) {
            window.location.reload();
        }
    };

    return (
        <div
            style={{
                minHeight: '72vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '24px 16px',
                background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)',
                fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
            }}
        >
            <div
                style={{
                    width: '100%',
                    maxWidth: 440,
                    background: '#ffffff',
                    borderRadius: 20,
                    padding: '28px 22px',
                    boxShadow: '0 20px 45px rgba(15, 23, 42, 0.08)',
                    border: '1px solid #e2e8f0',
                    textAlign: 'center',
                    color: '#0f172a',
                }}
            >
                <div
                    style={{
                        width: 56,
                        height: 56,
                        borderRadius: 16,
                        margin: '0 auto 14px',
                        background: reloadingChunk ? '#eff6ff' : '#fef2f2',
                        color: reloadingChunk ? '#2563eb' : '#dc2626',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                        {reloadingChunk ? (
                            <>
                                <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                            </>
                        ) : (
                            <>
                                <circle cx="12" cy="12" r="10" />
                                <line x1="12" y1="8" x2="12" y2="12" />
                                <line x1="12" y1="16" x2="12.01" y2="16" />
                            </>
                        )}
                    </svg>
                </div>

                <h1 style={{ margin: '0 0 8px', fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>
                    {reloadingChunk ? 'Loading the latest page…' : 'That page didn’t load completely'}
                </h1>

                <p style={{ margin: '0 0 20px', fontSize: 14, lineHeight: 1.55, color: '#475569' }}>
                    {reloadingChunk
                        ? 'We updated the website moments ago and are refreshing cleanly for you.'
                        : 'An intermittent network drop prevented a page script from loading. Tap Try Again — or reach us directly by Call or WhatsApp.'}
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <button
                        type="button"
                        onClick={handleRetry}
                        style={{
                            width: '100%',
                            padding: '13px 16px',
                            borderRadius: 12,
                            border: 'none',
                            background: '#0f172a',
                            color: '#ffffff',
                            fontSize: 15,
                            fontWeight: 700,
                            cursor: 'pointer',
                        }}
                    >
                        {reloadingChunk ? 'Reload Page Now' : 'Try Again'}
                    </button>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        <Link
                            href="/services"
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: '11px 12px',
                                borderRadius: 12,
                                border: '1px solid #cbd5e1',
                                background: '#ffffff',
                                color: '#0f172a',
                                fontSize: 13.5,
                                fontWeight: 700,
                                textDecoration: 'none',
                            }}
                        >
                            Browse Services
                        </Link>
                        <Link
                            href="/"
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: '11px 12px',
                                borderRadius: 12,
                                border: '1px solid #cbd5e1',
                                background: '#ffffff',
                                color: '#0f172a',
                                fontSize: 13.5,
                                fontWeight: 700,
                                textDecoration: 'none',
                            }}
                        >
                            Back Home
                        </Link>
                    </div>

                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            gap: 10,
                            marginTop: 6,
                            paddingTop: 14,
                            borderTop: '1px solid #f1f5f9',
                        }}
                    >
                        <a
                            href="tel:+918928895590"
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: '10px 12px',
                                borderRadius: 10,
                                background: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                color: '#0f172a',
                                fontSize: 13,
                                fontWeight: 700,
                                textDecoration: 'none',
                            }}
                        >
                            Call 89288 95590
                        </a>
                        <a
                            href="https://wa.me/918928895590?text=Hi%20Sorted%20Solutions%2C%20I%20would%20like%20to%20book%20a%20service"
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: '10px 12px',
                                borderRadius: 10,
                                background: '#ecfdf5',
                                border: '1px solid #a7f3d0',
                                color: '#047857',
                                fontSize: 13,
                                fontWeight: 700,
                                textDecoration: 'none',
                            }}
                        >
                            WhatsApp Us
                        </a>
                    </div>
                </div>
            </div>
        </div>
    );
}
