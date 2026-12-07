'use client';

import { useState, useEffect, useMemo } from 'react';
import {
    Phone,
    Mail,
    MapPin,
    Briefcase,
    Wrench,
    Search,
    RefreshCw,
    Trash2,
    Check,
    MessageCircle,
    Clock,
    UserCheck,
    AlertCircle,
} from 'lucide-react';

const STATUS_OPTIONS = [
    { id: 'new', label: 'New', bg: 'rgba(59, 130, 246, 0.14)', color: '#60a5fa', border: 'rgba(59, 130, 246, 0.35)' },
    { id: 'contacted', label: 'Contacted', bg: 'rgba(245, 158, 11, 0.14)', color: '#fbbf24', border: 'rgba(245, 158, 11, 0.35)' },
    { id: 'interviewed', label: 'Interviewed', bg: 'rgba(139, 92, 246, 0.14)', color: '#a78bfa', border: 'rgba(139, 92, 246, 0.35)' },
    { id: 'hired', label: 'Hired', bg: 'rgba(16, 185, 129, 0.14)', color: '#34d399', border: 'rgba(16, 185, 129, 0.35)' },
    { id: 'rejected', label: 'Rejected', bg: 'rgba(239, 68, 68, 0.14)', color: '#f87171', border: 'rgba(239, 68, 68, 0.35)' },
];

function getStatusMeta(status) {
    return STATUS_OPTIONS.find((item) => item.id === status) || STATUS_OPTIONS[0];
}

function formatDateTime(iso) {
    if (!iso) return 'Unknown date';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Unknown date';
    return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    });
}

function buildWhatsAppUrl(app) {
    const digits = String(app?.phone || '').replace(/\D/g, '');
    if (!digits) return null;
    const normalized = digits.length === 10 ? `91${digits}` : digits;
    const msg = encodeURIComponent(
        `Hi ${app?.name || 'there'}, thank you for applying to join Sorted Solutions as a technician${app?.specialty ? ` (${app.specialty})` : ''}. When is a good time to connect?`
    );
    return `https://wa.me/${normalized}?text=${msg}`;
}

export default function TechnicianApplicationsReport() {
    const [applications, setApplications] = useState([]);
    const [counts, setCounts] = useState({ all: 0, new: 0, contacted: 0, interviewed: 0, hired: 0, rejected: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [noteDrafts, setNoteDrafts] = useState({});
    const [savingId, setSavingId] = useState('');
    const [deletingId, setDeletingId] = useState('');

    const fetchApplications = async () => {
        setLoading(true);
        setError('');
        try {
            const res = await fetch('/api/v2/technician-applications', { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok || !data?.success) {
                throw new Error(data?.error || 'Failed to load technician applications');
            }
            const list = Array.isArray(data.applications) ? data.applications : [];
            setApplications(list);
            setCounts(data.counts || { all: list.length, new: 0, contacted: 0, interviewed: 0, hired: 0, rejected: 0 });
            const drafts = {};
            for (const item of list) {
                drafts[item.id] = item.notes || '';
            }
            setNoteDrafts(drafts);
        } catch (err) {
            setError(err?.message || 'Unable to load applications');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchApplications();
    }, []);

    const filteredApplications = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return applications.filter((app) => {
            if (statusFilter !== 'all' && (app.status || 'new') !== statusFilter) {
                return false;
            }
            if (!q) return true;
            return [
                app.name,
                app.phone,
                app.email,
                app.location,
                app.experience,
                app.specialty,
                app.notes,
            ]
                .filter(Boolean)
                .some((val) => String(val).toLowerCase().includes(q));
        });
    }, [applications, statusFilter, searchQuery]);

    const handleUpdate = async (id, patch) => {
        setSavingId(id);
        setError('');
        try {
            const res = await fetch('/api/v2/technician-applications', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, ...patch }),
            });
            const data = await res.json();
            if (!res.ok || !data?.success) {
                throw new Error(data?.error || 'Failed to update application');
            }
            setApplications((prev) =>
                prev.map((item) => (item.id === id ? data.application : item))
            );
            if (data.counts) setCounts(data.counts);
        } catch (err) {
            setError(err?.message || 'Failed to update application');
        } finally {
            setSavingId('');
        }
    };

    const handleDelete = async (app) => {
        if (!window.confirm(`Delete application from ${app.name || 'this applicant'}?`)) {
            return;
        }
        setDeletingId(app.id);
        setError('');
        try {
            const res = await fetch(`/api/v2/technician-applications?id=${encodeURIComponent(app.id)}`, {
                method: 'DELETE',
            });
            const data = await res.json();
            if (!res.ok || !data?.success) {
                throw new Error(data?.error || 'Failed to delete application');
            }
            setApplications((prev) => prev.filter((item) => item.id !== app.id));
            if (data.counts) setCounts(data.counts);
        } catch (err) {
            setError(err?.message || 'Failed to delete application');
        } finally {
            setDeletingId('');
        }
    };

    return (
        <div style={{ padding: '20px', maxWidth: '1200px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                marginBottom: '20px',
            }}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <UserCheck size={22} color="#10b981" />
                        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: 'var(--text-primary, #f8fafc)' }}>
                            Technician Applications
                        </h2>
                        <span style={{
                            padding: '2px 10px',
                            borderRadius: '999px',
                            fontSize: '12px',
                            fontWeight: 600,
                            backgroundColor: 'rgba(16, 185, 129, 0.14)',
                            color: '#34d399',
                        }}>
                            {counts.all} Total
                        </span>
                    </div>
                    <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'var(--text-secondary, #94a3b8)' }}>
                        Submissions from the website footer &ldquo;Join Our Team &rarr; Are You A Technician?&rdquo; form.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={fetchApplications}
                    disabled={loading}
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '9px 14px',
                        borderRadius: '8px',
                        border: '1px solid var(--border-primary, #334155)',
                        backgroundColor: 'var(--bg-secondary, #1e293b)',
                        color: 'var(--text-primary, #f8fafc)',
                        fontSize: '13px',
                        fontWeight: 600,
                        cursor: loading ? 'wait' : 'pointer',
                    }}
                >
                    <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                    Refresh
                </button>
            </div>

            {error && (
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    backgroundColor: 'rgba(239, 68, 68, 0.12)',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    color: '#fca5a5',
                    fontSize: '13px',
                    marginBottom: '16px',
                }}>
                    <AlertCircle size={16} />
                    <span>{error}</span>
                </div>
            )}

            {/* Filter Tabs & Search */}
            <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                marginBottom: '18px',
            }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {[{ id: 'all', label: 'All' }, ...STATUS_OPTIONS].map((tab) => {
                        const active = statusFilter === tab.id;
                        const count = counts[tab.id] ?? 0;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setStatusFilter(tab.id)}
                                style={{
                                    padding: '7px 12px',
                                    borderRadius: '8px',
                                    border: active
                                        ? '1px solid #6366f1'
                                        : '1px solid var(--border-primary, #334155)',
                                    backgroundColor: active
                                        ? 'rgba(99, 102, 241, 0.18)'
                                        : 'var(--bg-secondary, #1e293b)',
                                    color: active ? '#c7d2fe' : 'var(--text-secondary, #cbd5e1)',
                                    fontSize: '12.5px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                {tab.label} ({count})
                            </button>
                        );
                    })}
                </div>

                <div style={{ position: 'relative', minWidth: '250px', flex: '0 1 320px' }}>
                    <Search
                        size={15}
                        style={{
                            position: 'absolute',
                            left: '11px',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            color: 'var(--text-tertiary, #94a3b8)',
                        }}
                    />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search name, phone, locality, specialty..."
                        style={{
                            width: '100%',
                            padding: '8px 12px 8px 34px',
                            borderRadius: '8px',
                            border: '1px solid var(--border-primary, #334155)',
                            backgroundColor: 'var(--bg-secondary, #1e293b)',
                            color: 'var(--text-primary, #f8fafc)',
                            fontSize: '13px',
                            outline: 'none',
                        }}
                    />
                </div>
            </div>

            {/* List */}
            {loading ? (
                <div style={{
                    padding: '48px 20px',
                    textAlign: 'center',
                    color: 'var(--text-secondary, #94a3b8)',
                    backgroundColor: 'var(--bg-secondary, #1e293b)',
                    borderRadius: '12px',
                    border: '1px solid var(--border-primary, #334155)',
                }}>
                    Loading technician applications...
                </div>
            ) : filteredApplications.length === 0 ? (
                <div style={{
                    padding: '48px 20px',
                    textAlign: 'center',
                    backgroundColor: 'var(--bg-secondary, #1e293b)',
                    borderRadius: '12px',
                    border: '1px solid var(--border-primary, #334155)',
                }}>
                    <UserCheck size={40} style={{ color: 'var(--text-tertiary, #64748b)', marginBottom: '10px' }} />
                    <h3 style={{ margin: '0 0 6px', fontSize: '16px', color: 'var(--text-primary, #f8fafc)' }}>
                        {applications.length === 0 ? 'No applications recorded yet' : 'No matching applications'}
                    </h3>
                    <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary, #94a3b8)', maxWidth: '520px', marginInline: 'auto' }}>
                        {applications.length === 0
                            ? 'New technician submissions from the website footer form will automatically appear here.'
                            : 'Try clearing the search query or switching the status filter above.'}
                    </p>
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    {filteredApplications.map((app) => {
                        const meta = getStatusMeta(app.status);
                        const waUrl = buildWhatsAppUrl(app);
                        const notesChanged = (noteDrafts[app.id] ?? '') !== (app.notes || '');
                        const isBusy = savingId === app.id || deletingId === app.id;

                        return (
                            <div
                                key={app.id}
                                style={{
                                    backgroundColor: 'var(--bg-secondary, #1e293b)',
                                    border: '1px solid var(--border-primary, #334155)',
                                    borderRadius: '12px',
                                    padding: '16px 18px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '12px',
                                }}
                            >
                                {/* Top Row */}
                                <div style={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    justifyContent: 'space-between',
                                    alignItems: 'flex-start',
                                    gap: '12px',
                                }}>
                                    <div>
                                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                                            <span style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary, #f8fafc)' }}>
                                                {app.name}
                                            </span>
                                            <span style={{
                                                padding: '2px 9px',
                                                borderRadius: '999px',
                                                fontSize: '11.5px',
                                                fontWeight: 600,
                                                backgroundColor: meta.bg,
                                                color: meta.color,
                                                border: `1px solid ${meta.border}`,
                                            }}>
                                                {meta.label}
                                            </span>
                                            <span style={{
                                                padding: '2px 8px',
                                                borderRadius: '6px',
                                                fontSize: '11px',
                                                backgroundColor: 'var(--bg-tertiary, #0f172a)',
                                                color: 'var(--text-tertiary, #94a3b8)',
                                            }}>
                                                {app.source === 'footer_legacy' ? 'Legacy Footer' : 'V2 Footer'}
                                            </span>
                                        </div>

                                        <div style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '6px',
                                            marginTop: '4px',
                                            fontSize: '12px',
                                            color: 'var(--text-tertiary, #94a3b8)',
                                        }}>
                                            <Clock size={13} />
                                            <span>Submitted {formatDateTime(app.submittedAt)}</span>
                                        </div>
                                    </div>

                                    {/* Controls */}
                                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                                        {app.phone && (
                                            <a
                                                href={`tel:${app.phone}`}
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '6px',
                                                    padding: '6px 11px',
                                                    borderRadius: '8px',
                                                    backgroundColor: 'rgba(59, 130, 246, 0.14)',
                                                    color: '#60a5fa',
                                                    border: '1px solid rgba(59, 130, 246, 0.35)',
                                                    fontSize: '12.5px',
                                                    fontWeight: 600,
                                                    textDecoration: 'none',
                                                }}
                                            >
                                                <Phone size={13} />
                                                Call
                                            </a>
                                        )}
                                        {waUrl && (
                                            <a
                                                href={waUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '6px',
                                                    padding: '6px 11px',
                                                    borderRadius: '8px',
                                                    backgroundColor: 'rgba(16, 185, 129, 0.14)',
                                                    color: '#34d399',
                                                    border: '1px solid rgba(16, 185, 129, 0.35)',
                                                    fontSize: '12.5px',
                                                    fontWeight: 600,
                                                    textDecoration: 'none',
                                                }}
                                            >
                                                <MessageCircle size={13} />
                                                WhatsApp
                                            </a>
                                        )}

                                        <select
                                            value={app.status || 'new'}
                                            disabled={isBusy}
                                            onChange={(e) => handleUpdate(app.id, { status: e.target.value })}
                                            style={{
                                                padding: '6px 10px',
                                                borderRadius: '8px',
                                                border: '1px solid var(--border-primary, #334155)',
                                                backgroundColor: 'var(--bg-tertiary, #0f172a)',
                                                color: 'var(--text-primary, #f8fafc)',
                                                fontSize: '12.5px',
                                                fontWeight: 600,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            {STATUS_OPTIONS.map((opt) => (
                                                <option key={opt.id} value={opt.id}>
                                                    {opt.label}
                                                </option>
                                            ))}
                                        </select>

                                        <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleDelete(app)}
                                            title="Delete application"
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                padding: '7px',
                                                borderRadius: '8px',
                                                border: '1px solid rgba(239, 68, 68, 0.35)',
                                                backgroundColor: 'rgba(239, 68, 68, 0.12)',
                                                color: '#f87171',
                                                cursor: isBusy ? 'not-allowed' : 'pointer',
                                            }}
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                </div>

                                {/* Detail Grid */}
                                <div style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                                    gap: '10px',
                                    padding: '10px 12px',
                                    borderRadius: '8px',
                                    backgroundColor: 'var(--bg-tertiary, #0f172a)',
                                    fontSize: '13px',
                                    color: 'var(--text-secondary, #cbd5e1)',
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        {app.phone ? <Phone size={14} color="#60a5fa" /> : <Mail size={14} color="#60a5fa" />}
                                        <span>{app.phone || app.email || 'Not provided'}</span>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <MapPin size={14} color="#f59e0b" />
                                        <span>{app.location || 'Locality not provided'}</span>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <Briefcase size={14} color="#a78bfa" />
                                        <span>{app.experience ? `${app.experience} exp.` : 'Experience not provided'}</span>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <Wrench size={14} color="#34d399" />
                                        <span>{app.specialty || 'All Appliances'}</span>
                                    </div>
                                </div>

                                {/* Notes */}
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                                    <input
                                        type="text"
                                        value={noteDrafts[app.id] ?? ''}
                                        onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [app.id]: e.target.value }))}
                                        placeholder="Add recruiter notes (e.g. called, scheduled interview for Friday)..."
                                        style={{
                                            flex: '1 1 260px',
                                            padding: '7px 11px',
                                            borderRadius: '8px',
                                            border: '1px solid var(--border-primary, #334155)',
                                            backgroundColor: 'var(--bg-tertiary, #0f172a)',
                                            color: 'var(--text-primary, #f8fafc)',
                                            fontSize: '12.5px',
                                            outline: 'none',
                                        }}
                                    />
                                    <button
                                        type="button"
                                        disabled={!notesChanged || isBusy}
                                        onClick={() => handleUpdate(app.id, { notes: noteDrafts[app.id] ?? '' })}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '6px',
                                            padding: '7px 12px',
                                            borderRadius: '8px',
                                            border: 'none',
                                            backgroundColor: notesChanged ? '#6366f1' : 'var(--bg-tertiary, #0f172a)',
                                            color: notesChanged ? '#ffffff' : 'var(--text-tertiary, #64748b)',
                                            fontSize: '12.5px',
                                            fontWeight: 600,
                                            cursor: notesChanged && !isBusy ? 'pointer' : 'default',
                                        }}
                                    >
                                        <Check size={14} />
                                        {savingId === app.id ? 'Saving...' : 'Save Notes'}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
