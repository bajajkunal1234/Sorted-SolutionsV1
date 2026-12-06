'use client';

import React, { Component } from 'react';
import PartnerApp from '@/components/partner/PartnerApp';
import { AlertCircle, RefreshCw } from 'lucide-react';

class PartnerErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }

    componentDidCatch(error, info) {
        console.error('[PartnerApp ErrorBoundary]:', error, info);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div style={{
                    minHeight: '100dvh',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 24,
                    backgroundColor: '#f8fafc',
                    color: '#0f172a',
                    textAlign: 'center',
                }}>
                    <AlertCircle size={40} color="#ef4444" style={{ marginBottom: 12 }} />
                    <h2 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 700 }}>Partner App Needs a Refresh</h2>
                    <p style={{ margin: '0 0 18px', fontSize: 13, color: '#475569', maxWidth: 320 }}>
                        {this.state.error?.message || 'An unexpected display issue occurred.'}
                    </p>
                    <button
                        onClick={() => window.location.reload()}
                        style={{
                            padding: '10px 20px',
                            borderRadius: 10,
                            border: 'none',
                            backgroundColor: '#111827',
                            color: '#ffffff',
                            fontWeight: 600,
                            fontSize: 14,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                            cursor: 'pointer',
                        }}
                    >
                        <RefreshCw size={16} /> Reload Partner App
                    </button>
                </div>
            );
        }
        return this.props.children;
    }
}

export default function PartnerPage() {
    return (
        <PartnerErrorBoundary>
            <PartnerApp />
        </PartnerErrorBoundary>
    );
}
