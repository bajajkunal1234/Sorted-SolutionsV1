'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    ArrowLeft,
    RefreshCw,
    Download,
    Search,
    ArrowUpDown,
    ArrowUp,
    ArrowDown,
    ChevronDown,
    ChevronUp,
    Phone,
    MessageSquare,
    ShoppingCart,
    KeyRound,
    CalendarCheck,
    Eye,
    MousePointerClick,
    Globe,
    Smartphone,
    Monitor,
    Bot,
    Shield,
    Users,
    Activity,
    Clock,
    MapPin,
} from 'lucide-react';

const DATE_RANGES = [
    { id: 'today', label: 'Today' },
    { id: 'yesterday', label: 'Yesterday' },
    { id: '24h', label: 'Last 24h' },
    { id: '7d', label: 'Last 7 Days' },
    { id: '30d', label: 'Last 30 Days' },
    { id: 'all', label: 'All Time' },
];

const APP_AREAS = ['all', 'Website', 'Customer App', 'Technician App', 'Admin Portal', 'Auth / Login'];

const ACTIVITY_FILTERS = [
    { id: 'all', label: 'All Visitors' },
    { id: 'identified', label: 'Identified (Phone / User)' },
    { id: 'otp', label: 'OTP & Login Attempts' },
    { id: 'cart', label: 'Added / Edited Cart' },
    { id: 'bookings', label: 'Checkout & Bookings' },
    { id: 'calls', label: 'Call & WhatsApp Clicks' },
    { id: 'google_ads', label: 'Google Ads Clicks' },
    { id: 'errors', label: 'Client Errors / Crashes' },
];

const EVENT_META = {
    page_view: { label: 'Viewed URL', bg: 'rgba(59, 130, 246, 0.14)', color: '#60a5fa' },
    service_view: { label: 'Viewed Service', bg: 'rgba(139, 92, 246, 0.16)', color: '#a78bfa' },
    cart_add: { label: 'Added to Cart', bg: 'rgba(16, 185, 129, 0.16)', color: '#34d399' },
    cart_remove: { label: 'Removed Cart Item', bg: 'rgba(245, 158, 11, 0.16)', color: '#fbbf24' },
    search: { label: 'Searched', bg: 'rgba(6, 182, 212, 0.16)', color: '#22d3ee' },
    location_select: { label: 'Set Location', bg: 'rgba(20, 184, 166, 0.16)', color: '#2dd4bf' },
    otp_requested: { label: 'Requested OTP', bg: 'rgba(249, 115, 22, 0.18)', color: '#fb923c' },
    otp_verified: { label: 'Verified OTP', bg: 'rgba(34, 197, 94, 0.18)', color: '#4ade80' },
    customer_signup: { label: 'Customer Registered', bg: 'rgba(16, 185, 129, 0.22)', color: '#10b981' },
    login: { label: 'Logged In', bg: 'rgba(16, 185, 129, 0.2)', color: '#10b981' },
    logout: { label: 'Logged Out', bg: 'rgba(148, 163, 184, 0.16)', color: '#94a3b8' },
    checkout_started: { label: 'Started Payment', bg: 'rgba(99, 102, 241, 0.18)', color: '#818cf8' },
    booking_submitted: { label: 'Booked Service', bg: 'rgba(16, 185, 129, 0.22)', color: '#10b981' },
    callback_requested: { label: 'Callback Lead', bg: 'rgba(16, 185, 129, 0.2)', color: '#34d399' },
    payment_success: { label: 'Paid Online', bg: 'rgba(34, 197, 94, 0.24)', color: '#22c55e' },
    call_click: { label: 'Call Click', bg: 'rgba(16, 185, 129, 0.18)', color: '#34d399' },
    whatsapp_click: { label: 'WhatsApp Click', bg: 'rgba(34, 197, 94, 0.18)', color: '#4ade80' },
    button_click: { label: 'Clicked Button', bg: 'rgba(148, 163, 184, 0.14)', color: '#94a3b8' },
    client_error: { label: 'Client Error', bg: 'rgba(239, 68, 68, 0.2)', color: '#ef4444' },
};

function formatIstDateTime(iso) {
    if (!iso) return '—';
    try {
        return new Date(iso).toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata',
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
        });
    } catch {
        return iso;
    }
}

function formatIstTimeOnly(iso) {
    if (!iso) return '—';
    try {
        return new Date(iso).toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true,
        });
    } catch {
        return iso;
    }
}

function formatDuration(sec = 0) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    const rem = s % 60;
    if (m < 60) return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
    const h = Math.floor(m / 60);
    const remM = m % 60;
    return `${h}h ${remM}m`;
}

function escapeCsv(val) {
    const s = String(val ?? '').replace(/"/g, '""');
    return `"${s}"`;
}

function renderSectionContext(item) {
    const sections = Array.isArray(item?.sections) ? item.sections : [];
    const singleSection = item?.sectionName || item?.metadata?.section || null;
    if (sections.length === 0 && !singleSection) return null;

    if (sections.length > 0) {
        return (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '5px', marginTop: '5px', paddingLeft: '90px' }}>
                <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                    Sections viewed:
                </span>
                {sections.map((sec, idx) => (
                    <span
                        key={`${sec.name}-${idx}`}
                        style={{
                            fontSize: '11px',
                            padding: '1px 7px',
                            borderRadius: '999px',
                            backgroundColor: 'rgba(139, 92, 246, 0.14)',
                            color: '#c4b5fd',
                            border: '1px solid rgba(139, 92, 246, 0.25)',
                        }}
                    >
                        {sec.name}
                        {sec.seconds > 0 ? ` · ${formatDuration(sec.seconds)}` : ''}
                    </span>
                ))}
            </div>
        );
    }

    return (
        <span style={{ fontSize: '11px', color: '#c4b5fd', backgroundColor: 'rgba(139, 92, 246, 0.14)', padding: '1px 7px', borderRadius: '999px' }}>
            @ {singleSection}
        </span>
    );
}

function getActionChips(counts = {}) {
    const chips = [];
    if (counts.bookings > 0) chips.push({ text: `${counts.bookings} Booking`, bg: 'rgba(16,185,129,0.2)', color: '#10b981' });
    if (counts.otpEvents > 0 || counts.logins > 0) {
        chips.push({ text: `${counts.otpEvents + counts.logins} OTP/Login`, bg: 'rgba(249,115,22,0.18)', color: '#fb923c' });
    }
    if (counts.cartEvents > 0) chips.push({ text: `${counts.cartEvents} Cart`, bg: 'rgba(99,102,241,0.18)', color: '#818cf8' });
    if (counts.calls > 0) chips.push({ text: `${counts.calls} Call`, bg: 'rgba(34,197,94,0.18)', color: '#4ade80' });
    if (counts.whatsapp > 0) chips.push({ text: `${counts.whatsapp} WhatsApp`, bg: 'rgba(34,197,94,0.18)', color: '#22c55e' });
    if (counts.serviceViews > 0) chips.push({ text: `${counts.serviceViews} Service`, bg: 'rgba(139,92,246,0.16)', color: '#a78bfa' });
    if (counts.searches > 0) chips.push({ text: `${counts.searches} Search/Loc`, bg: 'rgba(6,182,212,0.16)', color: '#22d3ee' });
    if (counts.buttonClicks > 0) chips.push({ text: `${counts.buttonClicks} Click`, bg: 'rgba(148,163,184,0.14)', color: '#94a3b8' });
    return chips;
}

export default function EcomV2Analytics({ onBack }) {
    const [range, setRange] = useState('today');
    const [appArea, setAppArea] = useState('all');
    const [activity, setActivity] = useState('all');
    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [includeBots, setIncludeBots] = useState(false);
    const [includeInternal, setIncludeInternal] = useState(false);
    const [viewMode, setViewMode] = useState('sessions'); // 'sessions' | 'feed'
    const [feedTypeFilter, setFeedTypeFilter] = useState('all');
    const [hideButtonNoise, setHideButtonNoise] = useState(false);

    const [sortField, setSortField] = useState('lastActiveAt');
    const [sortDir, setSortDir] = useState('desc');
    const [feedSortField, setFeedSortField] = useState('createdAt');
    const [feedSortDir, setFeedSortDir] = useState('desc');

    const [expandedSessionId, setExpandedSessionId] = useState(null);
    const [hideTimelineClicks, setHideTimelineClicks] = useState(false);

    const [data, setData] = useState({ summary: {}, sessions: [], recentEvents: [] });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(search), 300);
        return () => clearTimeout(timer);
    }, [search]);

    const fetchAnalytics = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const params = new URLSearchParams({
                range,
                appArea,
                activity,
                includeBots: String(includeBots),
                includeInternal: String(includeInternal),
            });
            if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());
            const res = await fetch(`/api/v2/analytics?${params.toString()}`, { cache: 'no-store' });
            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.error || 'Failed to load analytics');
            }
            setData({
                summary: json.summary || {},
                sessions: json.sessions || [],
                recentEvents: json.recentEvents || [],
            });
        } catch (err) {
            setError(err.message || 'Unable to load Analytics V2');
        } finally {
            setLoading(false);
        }
    }, [range, appArea, activity, debouncedSearch, includeBots, includeInternal]);

    useEffect(() => {
        fetchAnalytics();
    }, [fetchAnalytics]);

    const handleSort = (field) => {
        if (sortField === field) {
            setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
        } else {
            setSortField(field);
            setSortDir(field === 'userName' || field === 'sourceLabel' || field === 'appArea' ? 'asc' : 'desc');
        }
    };

    const handleFeedSort = (field) => {
        if (feedSortField === field) {
            setFeedSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
        } else {
            setFeedSortField(field);
            setFeedSortDir(field === 'createdAt' ? 'desc' : 'asc');
        }
    };

    const sortedSessions = useMemo(() => {
        const rows = [...(data.sessions || [])];
        rows.sort((a, b) => {
            let av;
            let bv;
            switch (sortField) {
                case 'lastActiveAt':
                    av = new Date(a.lastActiveAt || a.createdAt).getTime();
                    bv = new Date(b.lastActiveAt || b.createdAt).getTime();
                    break;
                case 'userName':
                    av = (a.userName || a.userPhone || a.ipAddress || '').toLowerCase();
                    bv = (b.userName || b.userPhone || b.ipAddress || '').toLowerCase();
                    break;
                case 'appArea':
                    av = (a.appArea || '').toLowerCase();
                    bv = (b.appArea || '').toLowerCase();
                    break;
                case 'sourceLabel':
                    av = (a.sourceLabel || '').toLowerCase();
                    bv = (b.sourceLabel || '').toLowerCase();
                    break;
                case 'pagesCount':
                    av = Number(a.pagesCount || 0);
                    bv = Number(b.pagesCount || 0);
                    break;
                case 'totalDurationSeconds':
                    av = Number(a.totalDurationSeconds || 0);
                    bv = Number(b.totalDurationSeconds || 0);
                    break;
                case 'totalActions':
                    av = Number(a.totalActions || 0);
                    bv = Number(b.totalActions || 0);
                    break;
                default:
                    av = new Date(a.lastActiveAt).getTime();
                    bv = new Date(b.lastActiveAt).getTime();
            }
            if (av < bv) return sortDir === 'asc' ? -1 : 1;
            if (av > bv) return sortDir === 'asc' ? 1 : -1;
            return 0;
        });
        return rows;
    }, [data.sessions, sortField, sortDir]);

    const filteredFeedEvents = useMemo(() => {
        let events = [...(data.recentEvents || [])];
        if (hideButtonNoise) {
            events = events.filter(e => e.type !== 'button_click');
        }
        if (feedTypeFilter !== 'all') {
            events = events.filter(e => {
                if (feedTypeFilter === 'otp_auth') return ['otp_requested', 'otp_verified', 'login', 'logout'].includes(e.type);
                if (feedTypeFilter === 'bookings') return ['checkout_started', 'booking_submitted', 'payment_success'].includes(e.type);
                if (feedTypeFilter === 'cart') return ['cart_add', 'cart_remove'].includes(e.type);
                if (feedTypeFilter === 'calls') return ['call_click', 'whatsapp_click'].includes(e.type);
                return e.type === feedTypeFilter;
            });
        }
        events.sort((a, b) => {
            let av;
            let bv;
            switch (feedSortField) {
                case 'createdAt':
                    av = new Date(a.createdAt).getTime();
                    bv = new Date(b.createdAt).getTime();
                    break;
                case 'visitor':
                    av = (a.visitorName || a.visitorPhone || a.ipAddress || '').toLowerCase();
                    bv = (b.visitorName || b.visitorPhone || b.ipAddress || '').toLowerCase();
                    break;
                case 'appArea':
                    av = (a.appArea || '').toLowerCase();
                    bv = (b.appArea || '').toLowerCase();
                    break;
                case 'type':
                    av = (a.type || '').toLowerCase();
                    bv = (b.type || '').toLowerCase();
                    break;
                default:
                    av = new Date(a.createdAt).getTime();
                    bv = new Date(b.createdAt).getTime();
            }
            if (av < bv) return feedSortDir === 'asc' ? -1 : 1;
            if (av > bv) return feedSortDir === 'asc' ? 1 : -1;
            return 0;
        });
        return events;
    }, [data.recentEvents, hideButtonNoise, feedTypeFilter, feedSortField, feedSortDir]);

    const exportCsv = () => {
        const headers = [
            'Last Active (IST)',
            'Started (IST)',
            'Phone',
            'Name',
            'Role',
            'Device',
            'IP Address',
            'IP Location',
            'Apps Visited',
            'Entry URL',
            'Last URL',
            'Source',
            'Campaign',
            'Pages Viewed',
            'Time Spent (sec)',
            'Total Actions',
            'Timeline Summary',
        ];
        const lines = [headers.map(escapeCsv).join(',')];
        for (const s of sortedSessions) {
            const timelineText = (s.timeline || [])
                .map(t => `${formatIstTimeOnly(t.createdAt)} [${t.type}] ${t.label || t.url}`)
                .join(' -> ');
            lines.push(
                [
                    formatIstDateTime(s.lastActiveAt),
                    formatIstDateTime(s.createdAt),
                    s.userPhone || 'Anonymous',
                    s.userName || '',
                    s.userRole || 'visitor',
                    s.deviceType || '',
                    s.ipAddress || '',
                    s.ipLocation?.label || s.locationLabel || '',
                    (s.appAreas || []).join(' | '),
                    s.landingUrl || '/',
                    s.lastPath || '/',
                    s.sourceLabel || 'Direct',
                    s.utmCampaign || '',
                    s.pagesCount,
                    s.totalDurationSeconds,
                    s.totalActions,
                    timelineText,
                ]
                    .map(escapeCsv)
                    .join(',')
            );
        }
        const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `analytics-v2-${range}-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };

    const renderSortIcon = (activeField, field, dir) => {
        if (activeField !== field) return <ArrowUpDown size={13} style={{ opacity: 0.45 }} />;
        return dir === 'asc' ? <ArrowUp size={13} color="#3b82f6" /> : <ArrowDown size={13} color="#3b82f6" />;
    };

    const summary = data.summary || {};

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Header Bar */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {onBack && (
                        <button
                            type="button"
                            onClick={onBack}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '8px 14px',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--border-primary)',
                                backgroundColor: 'var(--bg-elevated)',
                                color: 'var(--text-secondary)',
                                cursor: 'pointer',
                                fontSize: 'var(--font-size-sm)',
                                fontWeight: 500,
                            }}
                        >
                            <ArrowLeft size={15} /> Back
                        </button>
                    )}
                    <div>
                        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)' }}>
                            Analytics V2
                        </h2>
                        <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
                            Every visitor, URL, app area & action tracked across Website, Customer App, Technician App & Admin
                        </p>
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                        type="button"
                        onClick={exportCsv}
                        disabled={sortedSessions.length === 0}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '8px 14px',
                            borderRadius: 'var(--radius-md)',
                            border: '1px solid var(--border-primary)',
                            backgroundColor: 'var(--bg-elevated)',
                            color: 'var(--text-primary)',
                            cursor: sortedSessions.length ? 'pointer' : 'not-allowed',
                            fontSize: '13px',
                            fontWeight: 500,
                            opacity: sortedSessions.length ? 1 : 0.5,
                        }}
                    >
                        <Download size={14} /> Export CSV
                    </button>
                    <button
                        type="button"
                        onClick={fetchAnalytics}
                        disabled={loading}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '8px 14px',
                            borderRadius: 'var(--radius-md)',
                            border: '1px solid var(--exec-accent-border)',
                            backgroundColor: 'var(--exec-accent-bg)',
                            color: 'var(--exec-accent-text)',
                            cursor: 'pointer',
                            fontSize: '13px',
                            fontWeight: 600,
                        }}
                    >
                        <RefreshCw size={14} style={loading ? { animation: 'spin 1s linear infinite' } : undefined} />
                        {loading ? 'Refreshing...' : 'Refresh'}
                    </button>
                </div>
            </div>

            {/* Range + View Mode + Visibility Toggles */}
            <div
                style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-lg)',
                    backgroundColor: 'var(--bg-elevated)',
                    border: '1px solid var(--border-primary)',
                }}
            >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {DATE_RANGES.map(r => {
                        const active = range === r.id;
                        return (
                            <button
                                key={r.id}
                                type="button"
                                onClick={() => setRange(r.id)}
                                style={{
                                    padding: '6px 12px',
                                    borderRadius: 'var(--radius-md)',
                                    border: active ? '1px solid var(--exec-accent-border)' : '1px solid var(--border-primary)',
                                    backgroundColor: active ? 'var(--exec-accent-soft)' : 'var(--bg-secondary)',
                                    color: active ? 'var(--exec-accent-ink)' : 'var(--text-secondary)',
                                    fontSize: '12px',
                                    fontWeight: active ? 600 : 500,
                                    cursor: 'pointer',
                                }}
                            >
                                {r.label}
                            </button>
                        );
                    })}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                        <input
                            type="checkbox"
                            checked={includeInternal}
                            onChange={e => setIncludeInternal(e.target.checked)}
                        />
                        Show Office / Internal IPs
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                        <input
                            type="checkbox"
                            checked={includeBots}
                            onChange={e => setIncludeBots(e.target.checked)}
                        />
                        Show Crawlers / Bots
                    </label>
                    <div style={{ display: 'inline-flex', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', overflow: 'hidden' }}>
                        <button
                            type="button"
                            onClick={() => setViewMode('sessions')}
                            style={{
                                padding: '6px 12px',
                                border: 'none',
                                backgroundColor: viewMode === 'sessions' ? 'var(--exec-accent-bg)' : 'var(--bg-secondary)',
                                color: viewMode === 'sessions' ? 'var(--exec-accent-text)' : 'var(--text-secondary)',
                                fontSize: '12px',
                                fontWeight: 600,
                                cursor: 'pointer',
                            }}
                        >
                            Visitors Table ({sortedSessions.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('feed')}
                            style={{
                                padding: '6px 12px',
                                border: 'none',
                                backgroundColor: viewMode === 'feed' ? 'var(--exec-accent-bg)' : 'var(--bg-secondary)',
                                color: viewMode === 'feed' ? 'var(--exec-accent-text)' : 'var(--text-secondary)',
                                fontSize: '12px',
                                fontWeight: 600,
                                cursor: 'pointer',
                            }}
                        >
                            Live Action Stream ({filteredFeedEvents.length})
                        </button>
                    </div>
                </div>
            </div>

            {/* KPI Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
                <div style={{ padding: '14px', borderRadius: 'var(--radius-lg)', backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-primary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '12px' }}>
                        <span>Total Visitors</span>
                        <Users size={15} color="#3b82f6" />
                    </div>
                    <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '6px' }}>
                        {summary.totalSessions ?? 0}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        {summary.googleAdsSessions ?? 0} from Google Ads
                    </div>
                </div>

                <div style={{ padding: '14px', borderRadius: 'var(--radius-lg)', backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-primary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '12px' }}>
                        <span>Identified Users</span>
                        <Phone size={15} color="#10b981" />
                    </div>
                    <div style={{ fontSize: '22px', fontWeight: 700, color: '#10b981', marginTop: '6px' }}>
                        {summary.identifiedVisitors ?? 0}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        With phone or user ID
                    </div>
                </div>

                <div style={{ padding: '14px', borderRadius: 'var(--radius-lg)', backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-primary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '12px' }}>
                        <span>Page Views</span>
                        <Eye size={15} color="#6366f1" />
                    </div>
                    <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '6px' }}>
                        {summary.totalPageViews ?? 0}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        Across all apps & URLs
                    </div>
                </div>

                <div style={{ padding: '14px', borderRadius: 'var(--radius-lg)', backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-primary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '12px' }}>
                        <span>Tracked Actions</span>
                        <Activity size={15} color="#ec4899" />
                    </div>
                    <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '6px' }}>
                        {summary.totalActions ?? 0}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        Clicks, views, searches, cart
                    </div>
                </div>

                <div style={{ padding: '14px', borderRadius: 'var(--radius-lg)', backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-primary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '12px' }}>
                        <span>Calls & WhatsApp</span>
                        <MessageSquare size={15} color="#22c55e" />
                    </div>
                    <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '6px' }}>
                        {summary.totalCallsWhatsapp ?? 0}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        Direct lead taps
                    </div>
                </div>

                <div style={{ padding: '14px', borderRadius: 'var(--radius-lg)', backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-primary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '12px' }}>
                        <span>OTP / Logins / Orders</span>
                        <KeyRound size={15} color="#f59e0b" />
                    </div>
                    <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '6px' }}>
                        {(summary.totalOtpLogins ?? 0)} / {(summary.totalBookings ?? 0)}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        {summary.totalCartEvents ?? 0} cart interactions
                    </div>
                </div>
            </div>

            {/* Search + Dropdown Filters */}
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                    gap: '10px',
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-lg)',
                    backgroundColor: 'var(--bg-elevated)',
                    border: '1px solid var(--border-primary)',
                }}
            >
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <Search size={15} style={{ position: 'absolute', left: '10px', color: 'var(--text-secondary)' }} />
                    <input
                        type="text"
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        placeholder="Search phone, name, city, URL, section, IP, campaign..."
                        style={{
                            width: '100%',
                            padding: '8px 10px 8px 32px',
                            borderRadius: 'var(--radius-md)',
                            border: '1px solid var(--border-primary)',
                            backgroundColor: 'var(--bg-secondary)',
                            color: 'var(--text-primary)',
                            fontSize: '13px',
                        }}
                    />
                </div>

                <select
                    value={appArea}
                    onChange={e => setAppArea(e.target.value)}
                    style={{
                        padding: '8px 10px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border-primary)',
                        backgroundColor: 'var(--bg-secondary)',
                        color: 'var(--text-primary)',
                        fontSize: '13px',
                    }}
                >
                    {APP_AREAS.map(a => (
                        <option key={a} value={a}>
                            {a === 'all' ? 'All Apps & Portals' : a}
                        </option>
                    ))}
                </select>

                <select
                    value={activity}
                    onChange={e => setActivity(e.target.value)}
                    style={{
                        padding: '8px 10px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border-primary)',
                        backgroundColor: 'var(--bg-secondary)',
                        color: 'var(--text-primary)',
                        fontSize: '13px',
                    }}
                >
                    {ACTIVITY_FILTERS.map(f => (
                        <option key={f.id} value={f.id}>
                            {f.label}
                        </option>
                    ))}
                </select>

                {viewMode === 'feed' && (
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <select
                            value={feedTypeFilter}
                            onChange={e => setFeedTypeFilter(e.target.value)}
                            style={{
                                flex: 1,
                                padding: '8px 10px',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--border-primary)',
                                backgroundColor: 'var(--bg-secondary)',
                                color: 'var(--text-primary)',
                                fontSize: '13px',
                            }}
                        >
                            <option value="all">All Event Types</option>
                            <option value="page_view">Page Views Only</option>
                            <option value="otp_auth">OTP & Logins</option>
                            <option value="bookings">Bookings & Payments</option>
                            <option value="cart">Cart Actions</option>
                            <option value="service_view">Service Modal Views</option>
                            <option value="calls">Calls & WhatsApp</option>
                            <option value="client_error">Client Errors & Crashes</option>
                        </select>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                            <input
                                type="checkbox"
                                checked={hideButtonNoise}
                                onChange={e => setHideButtonNoise(e.target.checked)}
                            />
                            Hide generic clicks
                        </label>
                    </div>
                )}
            </div>

            {error && (
                <div style={{ padding: '12px 14px', borderRadius: 'var(--radius-md)', backgroundColor: 'rgba(239, 68, 68, 0.14)', border: '1px solid rgba(239, 68, 68, 0.4)', color: '#f87171', fontSize: '13px' }}>
                    {error}
                </div>
            )}

            {/* Main Table Container */}
            {viewMode === 'sessions' ? (
                <div
                    style={{
                        borderRadius: 'var(--radius-lg)',
                        backgroundColor: 'var(--bg-elevated)',
                        border: '1px solid var(--border-primary)',
                        overflowX: 'auto',
                    }}
                >
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', minWidth: '940px' }}>
                        <thead>
                            <tr style={{ backgroundColor: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-primary)', textAlign: 'left' }}>
                                <th
                                    onClick={() => handleSort('lastActiveAt')}
                                    style={{ padding: '11px 12px', cursor: 'pointer', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}
                                >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        Last Active {renderSortIcon(sortField, 'lastActiveAt', sortDir)}
                                    </span>
                                </th>
                                <th
                                    onClick={() => handleSort('userName')}
                                    style={{ padding: '11px 12px', cursor: 'pointer', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}
                                >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        Visitor / Identity {renderSortIcon(sortField, 'userName', sortDir)}
                                    </span>
                                </th>
                                <th
                                    onClick={() => handleSort('appArea')}
                                    style={{ padding: '11px 12px', cursor: 'pointer', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}
                                >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        App & URLs {renderSortIcon(sortField, 'appArea', sortDir)}
                                    </span>
                                </th>
                                <th
                                    onClick={() => handleSort('sourceLabel')}
                                    style={{ padding: '11px 12px', cursor: 'pointer', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}
                                >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        Source {renderSortIcon(sortField, 'sourceLabel', sortDir)}
                                    </span>
                                </th>
                                <th
                                    onClick={() => handleSort('pagesCount')}
                                    style={{ padding: '11px 12px', cursor: 'pointer', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}
                                >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        Pages {renderSortIcon(sortField, 'pagesCount', sortDir)}
                                    </span>
                                </th>
                                <th
                                    onClick={() => handleSort('totalDurationSeconds')}
                                    style={{ padding: '11px 12px', cursor: 'pointer', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}
                                >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        Time {renderSortIcon(sortField, 'totalDurationSeconds', sortDir)}
                                    </span>
                                </th>
                                <th
                                    onClick={() => handleSort('totalActions')}
                                    style={{ padding: '11px 12px', cursor: 'pointer', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}
                                >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        What They Did {renderSortIcon(sortField, 'totalActions', sortDir)}
                                    </span>
                                </th>
                                <th style={{ padding: '11px 12px', color: 'var(--text-secondary)', fontWeight: 600, textAlign: 'right' }}>
                                    Timeline
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading && sortedSessions.length === 0 ? (
                                <tr>
                                    <td colSpan={8} style={{ padding: '32px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                                        Loading visitor telemetry...
                                    </td>
                                </tr>
                            ) : sortedSessions.length === 0 ? (
                                <tr>
                                    <td colSpan={8} style={{ padding: '32px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                                        No matching visitor sessions found for this filter.
                                    </td>
                                </tr>
                            ) : (
                                sortedSessions.map(session => {
                                    const isExpanded = expandedSessionId === session.id;
                                    const chips = getActionChips(session.counts);
                                    const timelineRows = hideTimelineClicks
                                        ? (session.timeline || []).filter(t => t.type !== 'button_click')
                                        : (session.timeline || []);

                                    return (
                                        <React.Fragment key={session.id}>
                                            <tr
                                                onClick={() => setExpandedSessionId(isExpanded ? null : session.id)}
                                                style={{
                                                    borderBottom: '1px solid var(--border-primary)',
                                                    cursor: 'pointer',
                                                    backgroundColor: isExpanded ? 'rgba(59, 130, 246, 0.06)' : 'transparent',
                                                }}
                                            >
                                                <td style={{ padding: '11px 12px', verticalAlign: 'top', whiteSpace: 'nowrap' }}>
                                                    <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                                                        {formatIstDateTime(session.lastActiveAt)}
                                                    </div>
                                                    <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                                        Started {formatIstTimeOnly(session.createdAt)}
                                                    </div>
                                                </td>

                                                <td style={{ padding: '11px 12px', verticalAlign: 'top', maxWidth: '230px' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                                        {session.deviceType === 'Mobile' ? (
                                                            <Smartphone size={14} color="#60a5fa" />
                                                        ) : session.deviceType === 'Bot' ? (
                                                            <Bot size={14} color="#f59e0b" />
                                                        ) : (
                                                            <Monitor size={14} color="#94a3b8" />
                                                        )}
                                                        <span style={{ fontWeight: 600, color: session.isIdentified ? '#10b981' : 'var(--text-primary)' }}>
                                                            {session.userName || (session.userPhone ? `+91 ${session.userPhone}` : 'Anonymous Visitor')}
                                                        </span>
                                                    </div>
                                                    {session.userPhone && (
                                                        <div style={{ fontSize: '12px', color: '#34d399', marginTop: '2px', fontWeight: 500 }}>
                                                            +91 {session.userPhone}
                                                            {session.userRole && session.userRole !== 'visitor' ? ` · ${session.userRole}` : ''}
                                                        </div>
                                                    )}
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '3px', flexWrap: 'wrap' }}>
                                                        <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
                                                            IP: {session.ipAddress}
                                                        </span>
                                                        {session.isInternal && (
                                                            <span style={{ fontSize: '10px', padding: '1px 6px', borderRadius: '999px', backgroundColor: 'rgba(245, 158, 11, 0.16)', color: '#fbbf24' }}>
                                                                Internal
                                                            </span>
                                                        )}
                                                        {session.isBot && (
                                                            <span style={{ fontSize: '10px', padding: '1px 6px', borderRadius: '999px', backgroundColor: 'rgba(239, 68, 68, 0.16)', color: '#f87171' }}>
                                                                Bot
                                                            </span>
                                                        )}
                                                    </div>
                                                    {session.ipLocation?.shortLabel && !session.ipLocation?.isPrivate && (
                                                        <div
                                                            title={`${session.ipLocation.label || session.ipLocation.shortLabel}${session.ipLocation.isp ? ` · ${session.ipLocation.isp}` : ''}`}
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '4px',
                                                                marginTop: '4px',
                                                                padding: '2px 7px',
                                                                borderRadius: '999px',
                                                                fontSize: '11px',
                                                                fontWeight: 500,
                                                                backgroundColor: session.ipLocation.isProxy
                                                                    ? 'rgba(245, 158, 11, 0.12)'
                                                                    : 'rgba(20, 184, 166, 0.14)',
                                                                color: session.ipLocation.isProxy ? '#fbbf24' : '#2dd4bf',
                                                            }}
                                                        >
                                                            <MapPin size={11} />
                                                            <span>
                                                                {session.ipLocation.isProxy && session.ipLocation.shortLabel !== 'Proxy IP (Cloudflare)'
                                                                    ? `${session.ipLocation.shortLabel} (CF Proxy)`
                                                                    : session.ipLocation.shortLabel}
                                                            </span>
                                                        </div>
                                                    )}
                                                </td>

                                                <td style={{ padding: '11px 12px', verticalAlign: 'top', maxWidth: '280px' }}>
                                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '4px' }}>
                                                        {(session.appAreas || []).map(area => (
                                                            <span
                                                                key={area}
                                                                style={{
                                                                    fontSize: '11px',
                                                                    fontWeight: 600,
                                                                    padding: '2px 7px',
                                                                    borderRadius: '999px',
                                                                    backgroundColor:
                                                                        area === 'Customer App'
                                                                            ? 'rgba(139, 92, 246, 0.18)'
                                                                            : area === 'Technician App'
                                                                            ? 'rgba(245, 158, 11, 0.18)'
                                                                            : area === 'Admin Portal'
                                                                            ? 'rgba(239, 68, 68, 0.16)'
                                                                            : 'rgba(59, 130, 246, 0.14)',
                                                                    color:
                                                                        area === 'Customer App'
                                                                            ? '#a78bfa'
                                                                            : area === 'Technician App'
                                                                            ? '#fbbf24'
                                                                            : area === 'Admin Portal'
                                                                            ? '#f87171'
                                                                            : '#60a5fa',
                                                                }}
                                                            >
                                                                {area}
                                                            </span>
                                                        ))}
                                                    </div>
                                                    <div style={{ fontSize: '12px', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={session.landingUrl}>
                                                        Entry: {session.landingUrl}
                                                    </div>
                                                    {session.lastPath && session.lastPath !== session.landingUrl && (
                                                        <div style={{ fontSize: '11px', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={session.lastPath}>
                                                            Last: {session.lastPath}
                                                        </div>
                                                    )}
                                                </td>

                                                <td style={{ padding: '11px 12px', verticalAlign: 'top' }}>
                                                    <span
                                                        style={{
                                                            display: 'inline-block',
                                                            fontSize: '11px',
                                                            fontWeight: 600,
                                                            padding: '2px 8px',
                                                            borderRadius: '999px',
                                                            backgroundColor: session.isPaidAd ? 'rgba(234, 179, 8, 0.18)' : 'var(--bg-secondary)',
                                                            color: session.isPaidAd ? '#facc15' : 'var(--text-secondary)',
                                                            border: '1px solid var(--border-primary)',
                                                        }}
                                                    >
                                                        {session.sourceLabel}
                                                    </span>
                                                    {session.utmCampaign && (
                                                        <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '3px', maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={session.utmCampaign}>
                                                            {session.utmCampaign}
                                                        </div>
                                                    )}
                                                </td>

                                                <td style={{ padding: '11px 12px', verticalAlign: 'top', fontWeight: 600, color: 'var(--text-primary)' }}>
                                                    {session.pagesCount}
                                                </td>

                                                <td style={{ padding: '11px 12px', verticalAlign: 'top', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                                                    {formatDuration(session.totalDurationSeconds)}
                                                </td>

                                                <td style={{ padding: '11px 12px', verticalAlign: 'top', maxWidth: '250px' }}>
                                                    {chips.length === 0 ? (
                                                        <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Browse only</span>
                                                    ) : (
                                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                                            {chips.map((c, idx) => (
                                                                <span
                                                                    key={idx}
                                                                    style={{
                                                                        fontSize: '11px',
                                                                        fontWeight: 600,
                                                                        padding: '2px 7px',
                                                                        borderRadius: '999px',
                                                                        backgroundColor: c.bg,
                                                                        color: c.color,
                                                                    }}
                                                                >
                                                                    {c.text}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </td>

                                                <td style={{ padding: '11px 12px', verticalAlign: 'top', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                    <button
                                                        type="button"
                                                        onClick={e => {
                                                            e.stopPropagation();
                                                            setExpandedSessionId(isExpanded ? null : session.id);
                                                        }}
                                                        style={{
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '4px',
                                                            padding: '5px 10px',
                                                            borderRadius: 'var(--radius-md)',
                                                            border: '1px solid var(--border-primary)',
                                                            backgroundColor: isExpanded ? '#3b82f6' : 'var(--bg-secondary)',
                                                            color: isExpanded ? '#ffffff' : 'var(--text-primary)',
                                                            fontSize: '12px',
                                                            fontWeight: 500,
                                                            cursor: 'pointer',
                                                        }}
                                                    >
                                                        {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                                                        {isExpanded ? 'Close' : `Journey (${(session.timeline || []).length})`}
                                                    </button>
                                                </td>
                                            </tr>

                                            {isExpanded && (
                                                <tr>
                                                    <td colSpan={8} style={{ padding: '14px 18px', backgroundColor: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-primary)' }}>
                                                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '10px' }}>
                                                            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                                                                <strong style={{ color: 'var(--text-primary)' }}>Session ID:</strong>{' '}
                                                                <span style={{ fontFamily: 'monospace' }}>{session.id}</span>
                                                                {session.ipLocation?.label && (
                                                                    <span style={{ marginLeft: '12px' }}>
                                                                        <strong style={{ color: 'var(--text-primary)' }}>IP Location:</strong>{' '}
                                                                        {session.ipLocation.label}
                                                                        {session.ipLocation.isp ? ` (${session.ipLocation.isp})` : ''}
                                                                    </span>
                                                                )}
                                                                {session.referrer && (
                                                                    <span style={{ marginLeft: '12px' }}>
                                                                        <strong style={{ color: 'var(--text-primary)' }}>Referrer:</strong> {session.referrer}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={hideTimelineClicks}
                                                                    onChange={e => setHideTimelineClicks(e.target.checked)}
                                                                />
                                                                Hide generic button clicks
                                                            </label>
                                                        </div>

                                                        {timelineRows.length === 0 ? (
                                                            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                                                                No timeline events recorded.
                                                            </div>
                                                        ) : (
                                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '340px', overflowY: 'auto' }}>
                                                                {timelineRows.map(item => {
                                                                    const meta = EVENT_META[item.type] || {
                                                                        label: item.type,
                                                                        bg: 'rgba(148, 163, 184, 0.14)',
                                                                        color: '#cbd5e1',
                                                                    };
                                                                    return (
                                                                        <div
                                                                            key={item.id}
                                                                            style={{
                                                                                display: 'flex',
                                                                                flexDirection: 'column',
                                                                                padding: '8px 10px',
                                                                                borderRadius: 'var(--radius-md)',
                                                                                backgroundColor: 'var(--bg-elevated)',
                                                                                border: '1px solid var(--border-primary)',
                                                                            }}
                                                                        >
                                                                            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0 }}>
                                                                                    <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontFamily: 'monospace', minWidth: '82px' }}>
                                                                                        {formatIstTimeOnly(item.createdAt)}
                                                                                    </span>
                                                                                    <span
                                                                                        style={{
                                                                                            fontSize: '11px',
                                                                                            fontWeight: 600,
                                                                                            padding: '2px 8px',
                                                                                            borderRadius: '999px',
                                                                                            backgroundColor: meta.bg,
                                                                                            color: meta.color,
                                                                                        }}
                                                                                    >
                                                                                        {meta.label}
                                                                                    </span>
                                                                                    <span style={{ fontSize: '11px', color: 'var(--text-secondary)', padding: '1px 6px', borderRadius: '6px', border: '1px solid var(--border-primary)' }}>
                                                                                        {item.appArea}
                                                                                    </span>
                                                                                    <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)' }}>
                                                                                        {item.label}
                                                                                    </span>
                                                                                    {(!item.sections || item.sections.length === 0) && renderSectionContext(item)}
                                                                                </div>
                                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '11px', color: 'var(--text-secondary)' }}>
                                                                                    {item.url && item.url !== item.label && (
                                                                                        <span style={{ fontFamily: 'monospace', maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                                            {item.url}
                                                                                        </span>
                                                                                    )}
                                                                                    {item.durationSeconds > 0 && (
                                                                                        <span style={{ color: '#60a5fa', fontWeight: 600 }}>
                                                                                            {formatDuration(item.durationSeconds)}
                                                                                        </span>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                            {Array.isArray(item.sections) && item.sections.length > 0 && renderSectionContext(item)}
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            ) : (
                /* Live Chronological Action Stream */
                <div
                    style={{
                        borderRadius: 'var(--radius-lg)',
                        backgroundColor: 'var(--bg-elevated)',
                        border: '1px solid var(--border-primary)',
                        overflowX: 'auto',
                    }}
                >
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', minWidth: '820px' }}>
                        <thead>
                            <tr style={{ backgroundColor: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-primary)', textAlign: 'left' }}>
                                <th
                                    onClick={() => handleFeedSort('createdAt')}
                                    style={{ padding: '11px 12px', cursor: 'pointer', color: 'var(--text-secondary)', fontWeight: 600 }}
                                >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        Time (IST) {renderSortIcon(feedSortField, 'createdAt', feedSortDir)}
                                    </span>
                                </th>
                                <th
                                    onClick={() => handleFeedSort('visitor')}
                                    style={{ padding: '11px 12px', cursor: 'pointer', color: 'var(--text-secondary)', fontWeight: 600 }}
                                >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        Visitor / Phone {renderSortIcon(feedSortField, 'visitor', feedSortDir)}
                                    </span>
                                </th>
                                <th
                                    onClick={() => handleFeedSort('appArea')}
                                    style={{ padding: '11px 12px', cursor: 'pointer', color: 'var(--text-secondary)', fontWeight: 600 }}
                                >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        App {renderSortIcon(feedSortField, 'appArea', feedSortDir)}
                                    </span>
                                </th>
                                <th
                                    onClick={() => handleFeedSort('type')}
                                    style={{ padding: '11px 12px', cursor: 'pointer', color: 'var(--text-secondary)', fontWeight: 600 }}
                                >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        Action Type {renderSortIcon(feedSortField, 'type', feedSortDir)}
                                    </span>
                                </th>
                                <th style={{ padding: '11px 12px', color: 'var(--text-secondary)', fontWeight: 600 }}>
                                    Details & Page URL
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredFeedEvents.length === 0 ? (
                                <tr>
                                    <td colSpan={5} style={{ padding: '32px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                                        No recorded actions match your filters.
                                    </td>
                                </tr>
                            ) : (
                                filteredFeedEvents.map(ev => {
                                    const meta = EVENT_META[ev.type] || {
                                        label: ev.type,
                                        bg: 'rgba(148, 163, 184, 0.14)',
                                        color: '#cbd5e1',
                                    };
                                    return (
                                        <tr key={ev.id} style={{ borderBottom: '1px solid var(--border-primary)' }}>
                                            <td style={{ padding: '10px 12px', whiteSpace: 'nowrap', color: 'var(--text-secondary)', fontSize: '12px' }}>
                                                {formatIstDateTime(ev.createdAt)}
                                            </td>
                                            <td style={{ padding: '10px 12px' }}>
                                                <div style={{ fontWeight: 600, color: ev.visitorPhone ? '#10b981' : 'var(--text-primary)' }}>
                                                    {ev.visitorName || (ev.visitorPhone ? `+91 ${ev.visitorPhone}` : 'Anonymous')}
                                                </div>
                                                <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                                                    {ev.visitorPhone ? `+91 ${ev.visitorPhone}` : ev.ipAddress}
                                                    {ev.locationLabel ? ` (${ev.locationLabel})` : ''} · {ev.sourceLabel}
                                                </div>
                                            </td>
                                            <td style={{ padding: '10px 12px', whiteSpace: 'nowrap', fontSize: '12px', color: 'var(--text-primary)' }}>
                                                {ev.appArea}
                                            </td>
                                            <td style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>
                                                <span
                                                    style={{
                                                        fontSize: '11px',
                                                        fontWeight: 600,
                                                        padding: '2px 8px',
                                                        borderRadius: '999px',
                                                        backgroundColor: meta.bg,
                                                        color: meta.color,
                                                    }}
                                                >
                                                    {meta.label}
                                                </span>
                                            </td>
                                            <td style={{ padding: '10px 12px' }}>
                                                <div style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                                                    {ev.label}{' '}
                                                    {ev.sectionName && (
                                                        <span style={{ fontSize: '11px', color: '#c4b5fd', backgroundColor: 'rgba(139, 92, 246, 0.14)', padding: '1px 7px', borderRadius: '999px', marginLeft: '6px' }}>
                                                            @ {ev.sectionName}
                                                        </span>
                                                    )}
                                                </div>
                                                <div style={{ fontSize: '11px', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
                                                    {ev.url}
                                                    {ev.durationSeconds > 0 ? ` · ${formatDuration(ev.durationSeconds)}` : ''}
                                                </div>
                                                {Array.isArray(ev.sections) && ev.sections.length > 0 && (
                                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '4px' }}>
                                                        {ev.sections.map((sec, idx) => (
                                                            <span
                                                                key={`${sec.name}-${idx}`}
                                                                style={{
                                                                    fontSize: '10.5px',
                                                                    padding: '1px 6px',
                                                                    borderRadius: '999px',
                                                                    backgroundColor: 'rgba(139, 92, 246, 0.14)',
                                                                    color: '#c4b5fd',
                                                                }}
                                                            >
                                                                {sec.name}{sec.seconds > 0 ? ` · ${formatDuration(sec.seconds)}` : ''}
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
