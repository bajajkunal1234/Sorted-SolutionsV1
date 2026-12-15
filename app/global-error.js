'use client';

import { useEffect, useState } from 'react';
import { attemptChunkReload, isChunkLoadError, trackClientError } from '@/lib/v2/trackClick';

export default function GlobalErrorBoundary({ error }) {
    const [reloadingChunk, setReloadingChunk] = useState(false);

    useEffect(() => {
        trackClientError(error, 'next_global_error_boundary', {
            digest: error?.digest || null,
            boundary: 'app/global-error.js',
        });

        if (isChunkLoadError(error) && attemptChunkReload('global_error')) {
            setReloadingChunk(true);
        }
    }, [error]);

    return (
        <html lang="en">
            <body
                style={{
                    margin: 0,
                    minHeight: '100vh',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '24px 16px',
                    background: '#f8fafc',
                    color: '#0f172a',
                    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
                }}
            >
                <div
                    style={{
                        width: '100%',
                        maxWidth: 420,
                        background: '#ffffff',
                        borderRadius: 20,
                        padding: '28px 22px',
                        boxShadow: '0 20px 45px rgba(15, 23, 42, 0.08)',
                        border: '1px solid #e2e8f0',
                        textAlign: 'center',
                    }}
                >
                    <h1 style={{ margin: '0 0 10px', fontSize: 20, fontWeight: 800 }}>
                        {reloadingChunk ? 'Updating the website…' : 'We couldn’t finish loading this screen'}
                    </h1>
                    <p style={{ margin: '0 0 20px', fontSize: 14, lineHeight: 1.55, color: '#475569' }}>
                        {reloadingChunk
                            ? 'Refreshing automatically so you get the latest version.'
                            : 'Tap Reload below to continue, or reach us directly to book your appliance repair.'}
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <button
                            type="button"
                            onClick={() => window.location.reload()}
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
                            Reload Page
                        </button>
                        <a
                            href="/services"
                            style={{
                                display: 'block',
                                padding: '11px 14px',
                                borderRadius: 12,
                                border: '1px solid #cbd5e1',
                                background: '#ffffff',
                                color: '#0f172a',
                                fontSize: 14,
                                fontWeight: 700,
                                textDecoration: 'none',
                            }}
                        >
                            Go to Services
                        </a>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 4 }}>
                            <a
                                href="tel:+918928895590"
                                style={{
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
            </body>
        </html>
    );
}
