'use client'

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
    X,
    Upload,
    Image as ImageIcon,
    Search,
    CheckCircle2,
    AlertTriangle,
    ExternalLink,
    Landmark,
    Building2,
    DollarSign,
    Edit2,
    RefreshCw
} from 'lucide-react';
import { formatCurrency } from '@/lib/utils/accountingHelpers';

export default function PaidProofsAuditModal({
    isOpen,
    onClose,
    onOpenProofModal,
    onRefreshParent
}) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [filterTab, setFilterTab] = useState('missing'); // 'missing' | 'all'
    const [sourceFilter, setSourceFilter] = useState('all'); // 'all' | 'admin' | 'newera' | 'rental'
    const [searchQuery, setSearchQuery] = useState('');
    const [uploadingItemId, setUploadingItemId] = useState(null);

    const quickFileInputRef = useRef(null);
    const targetItemRef = useRef(null);

    const fetchAuditItems = useCallback(async () => {
        try {
            setLoading(true);
            setError('');
            const res = await fetch('/api/admin/planner?mode=paid_audit');
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Failed to load paid payments');
            }
            setItems(data.data || []);
        } catch (err) {
            console.error('Paid proofs audit fetch error:', err);
            setError(err.message || 'Failed to load paid entries');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (isOpen) {
            fetchAuditItems();
        }
    }, [isOpen, fetchAuditItems]);

    const handleQuickFileSelect = async (e) => {
        const file = e.target.files?.[0];
        const targetItem = targetItemRef.current;
        e.target.value = '';
        if (!file || !targetItem) return;

        try {
            setUploadingItemId(targetItem.id);
            const formData = new FormData();
            formData.append('file', file);
            formData.append('bucket', 'media');
            formData.append('folder', 'payment-proofs');

            const uploadRes = await fetch('/api/upload', { method: 'POST', body: formData });
            const uploadData = await uploadRes.json();
            if (!uploadRes.ok || !uploadData.success) {
                throw new Error(uploadData.error || 'Failed to upload screenshot');
            }

            const patchRes = await fetch('/api/admin/planner', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: targetItem.id,
                    status: 'completed',
                    proof_only: true,
                    payment_screenshot_url: uploadData.url,
                    payment_screenshot_name: uploadData.name || file.name
                })
            });
            const patchData = await patchRes.json();
            if (!patchRes.ok || !patchData.success) {
                throw new Error(patchData.error || 'Failed to link screenshot to payment');
            }

            await fetchAuditItems();
            if (onRefreshParent) onRefreshParent();
        } catch (err) {
            alert(err.message || 'Upload failed');
        } finally {
            setUploadingItemId(null);
            targetItemRef.current = null;
        }
    };

    const missingCount = useMemo(() => items.filter(it => !it.payment_screenshot_url).length, [items]);

    const filteredItems = useMemo(() => {
        return items.filter(it => {
            if (filterTab === 'missing' && it.payment_screenshot_url) return false;

            const isNewEra = Boolean(it.metadata?.is_newera || it.source === 'newera' || it.source === 'newera_payment');
            const isRental = Boolean(it.metadata?.is_rental || it.source === 'rental');
            if (sourceFilter === 'newera' && !isNewEra) return false;
            if (sourceFilter === 'rental' && !isRental) return false;
            if (sourceFilter === 'admin' && (isNewEra || isRental)) return false;

            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase();
                const match = (it.title || '').toLowerCase().includes(q) ||
                    (it.contact_name || '').toLowerCase().includes(q) ||
                    (it.payment_description || '').toLowerCase().includes(q) ||
                    (it.description || '').toLowerCase().includes(q) ||
                    (it.due_date || '').includes(q) ||
                    (it.payment_date || '').includes(q) ||
                    String(it.amount || '').includes(q);
                if (!match) return false;
            }
            return true;
        });
    }, [items, filterTab, sourceFilter, searchQuery]);

    if (!isOpen) return null;

    return (
        <div
            className="modal-overlay"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
            style={{ zIndex: 1150 }}
        >
            <div
                className="modal-container"
                onClick={(e) => e.stopPropagation()}
                style={{
                    maxWidth: '780px',
                    width: '96%',
                    maxHeight: '90vh',
                    display: 'flex',
                    flexDirection: 'column',
                    borderRadius: '12px',
                    overflow: 'hidden',
                    boxShadow: '0 24px 48px rgba(0,0,0,0.45)'
                }}
            >
                <input
                    ref={quickFileInputRef}
                    type="file"
                    accept="image/*,.pdf"
                    style={{ display: 'none' }}
                    onChange={handleQuickFileSelect}
                />

                {/* Header */}
                <div
                    className="modal-header"
                    style={{
                        padding: '14px 18px',
                        borderBottom: '1px solid var(--border-primary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        backgroundColor: 'var(--bg-elevated)',
                        flexShrink: 0
                    }}
                >
                    <div>
                        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <ImageIcon size={18} color="#f59e0b" />
                            <span>Paid Payments & Screenshot Audit</span>
                        </h3>
                        <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                            Upload screenshots, add descriptions, or adjust paid amounts across all historical paid items
                        </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                            type="button"
                            onClick={fetchAuditItems}
                            title="Refresh list"
                            style={{ border: '1px solid var(--border-primary)', background: 'var(--bg-secondary)', borderRadius: '6px', cursor: 'pointer', color: 'var(--text-secondary)', padding: '5px' }}
                        >
                            <RefreshCw size={14} />
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-secondary)', padding: '4px' }}
                        >
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {/* Filter & Search Bar */}
                <div style={{
                    padding: '10px 18px',
                    borderBottom: '1px solid var(--border-primary)',
                    backgroundColor: 'var(--bg-secondary)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    flexShrink: 0
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                                type="button"
                                onClick={() => setFilterTab('missing')}
                                style={{
                                    padding: '5px 10px',
                                    borderRadius: '6px',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    border: `1px solid ${filterTab === 'missing' ? '#f59e0b' : 'var(--border-primary)'}`,
                                    backgroundColor: filterTab === 'missing' ? 'rgba(245, 158, 11, 0.16)' : 'var(--bg-elevated)',
                                    color: filterTab === 'missing' ? '#fbbf24' : 'var(--text-secondary)'
                                }}
                            >
                                Missing Screenshots ({missingCount})
                            </button>
                            <button
                                type="button"
                                onClick={() => setFilterTab('all')}
                                style={{
                                    padding: '5px 10px',
                                    borderRadius: '6px',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    border: `1px solid ${filterTab === 'all' ? '#6366f1' : 'var(--border-primary)'}`,
                                    backgroundColor: filterTab === 'all' ? 'rgba(99, 102, 241, 0.16)' : 'var(--bg-elevated)',
                                    color: filterTab === 'all' ? '#a5b4fc' : 'var(--text-secondary)'
                                }}
                            >
                                All Paid ({items.length})
                            </button>
                        </div>

                        <select
                            value={sourceFilter}
                            onChange={(e) => setSourceFilter(e.target.value)}
                            style={{
                                padding: '5px 8px',
                                borderRadius: '6px',
                                border: '1px solid var(--border-primary)',
                                backgroundColor: 'var(--bg-elevated)',
                                color: 'var(--text-primary)',
                                fontSize: '11px',
                                fontWeight: 600
                            }}
                        >
                            <option value="all">All Sources</option>
                            <option value="admin">Admin Day Planner</option>
                            <option value="newera">Liabilities Tracker</option>
                            <option value="rental">Rentals</option>
                        </select>
                    </div>

                    <div style={{ position: 'relative' }}>
                        <Search size={13} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                        <input
                            type="text"
                            placeholder="Search paid items by title, party, lender, date, description..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            style={{
                                width: '100%',
                                padding: '6px 10px 6px 28px',
                                borderRadius: '6px',
                                border: '1px solid var(--border-primary)',
                                backgroundColor: 'var(--bg-elevated)',
                                color: 'var(--text-primary)',
                                fontSize: '12px',
                                boxSizing: 'border-box'
                            }}
                        />
                    </div>
                </div>

                {/* Items List */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '12px 18px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {error && (
                        <div style={{ padding: '10px', borderRadius: '6px', backgroundColor: 'rgba(239, 68, 68, 0.14)', color: '#f87171', fontSize: '12px' }}>
                            {error}
                        </div>
                    )}

                    {loading ? (
                        <div style={{ textAlign: 'center', padding: '32px 12px', color: 'var(--text-secondary)', fontSize: '13px' }}>
                            Loading already-paid payment records...
                        </div>
                    ) : filteredItems.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '36px 12px', color: 'var(--text-secondary)' }}>
                            <CheckCircle2 size={34} color="#10b981" style={{ opacity: 0.7, marginBottom: '8px' }} />
                            <p style={{ margin: 0, fontSize: '13px', fontWeight: 600 }}>
                                {filterTab === 'missing'
                                    ? 'All paid payments in this view already have screenshots uploaded!'
                                    : 'No paid payment entries match your filters.'}
                            </p>
                        </div>
                    ) : (
                        filteredItems.map(item => {
                            const isNewEra = Boolean(item.metadata?.is_newera || item.source === 'newera' || item.source === 'newera_payment');
                            const isRental = Boolean(item.metadata?.is_rental || item.source === 'rental');
                            const hasShot = Boolean(item.payment_screenshot_url);
                            const isUploadingThis = uploadingItemId === item.id;
                            const expAmt = Number(item.expected_amount ?? item.amount ?? 0);
                            const paidAmt = Number(item.paid_amount ?? item.amount ?? 0);
                            const hasVariance = Math.abs(paidAmt - expAmt) >= 0.01;

                            return (
                                <div
                                    key={item.id}
                                    style={{
                                        padding: '10px 12px',
                                        borderRadius: '8px',
                                        border: `1px solid ${hasShot ? 'rgba(16, 185, 129, 0.28)' : 'rgba(245, 158, 11, 0.35)'}`,
                                        backgroundColor: 'var(--bg-secondary)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '10px',
                                        flexWrap: 'wrap'
                                    }}
                                >
                                    <div style={{ flex: 1, minWidth: '210px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                            <span style={{
                                                fontSize: '9px',
                                                fontWeight: 700,
                                                padding: '2px 6px',
                                                borderRadius: '4px',
                                                backgroundColor: isNewEra ? 'rgba(99, 102, 241, 0.16)' : isRental ? 'rgba(168, 85, 247, 0.16)' : 'rgba(16, 185, 129, 0.14)',
                                                color: isNewEra ? '#a5b4fc' : isRental ? '#c084fc' : '#10b981',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '3px'
                                            }}>
                                                {isNewEra ? <Landmark size={9} /> : isRental ? <Building2 size={9} /> : <DollarSign size={9} />}
                                                {isNewEra ? (item.source === 'newera_payment' ? 'Liabilities (Direct)' : 'Liabilities Tracker') : isRental ? 'Rentals' : 'Admin Planner'}
                                            </span>
                                            <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                                {item.title}
                                            </span>
                                            <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                                                {item.payment_date || item.due_date}
                                            </span>
                                        </div>

                                        <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                            {item.contact_name && <span>Party: <strong>{item.contact_name}</strong></span>}
                                            <span style={{ color: '#10b981', fontWeight: 700 }}>
                                                Paid: {formatCurrency(paidAmt)}
                                            </span>
                                            {hasVariance && (
                                                <span style={{ color: '#fbbf24', fontSize: '10px' }}>
                                                    (Scheduled: {formatCurrency(expAmt)})
                                                </span>
                                            )}
                                        </div>

                                        {item.payment_description ? (
                                            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', fontStyle: 'italic', marginTop: '3px' }}>
                                                "{item.payment_description}"
                                            </div>
                                        ) : (
                                            <div style={{ fontSize: '10px', color: '#94a3b8', marginTop: '3px' }}>
                                                No payment description entered yet
                                            </div>
                                        )}
                                    </div>

                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                        {hasShot ? (
                                            <a
                                                href={item.payment_screenshot_url}
                                                target="_blank"
                                                rel="noreferrer"
                                                style={{
                                                    padding: '4px 9px',
                                                    borderRadius: '6px',
                                                    border: '1px solid rgba(16, 185, 129, 0.35)',
                                                    backgroundColor: 'rgba(16, 185, 129, 0.12)',
                                                    color: '#10b981',
                                                    fontSize: '11px',
                                                    fontWeight: 600,
                                                    textDecoration: 'none',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '4px'
                                                }}
                                            >
                                                <CheckCircle2 size={11} /> View Proof <ExternalLink size={10} />
                                            </a>
                                        ) : (
                                            <button
                                                type="button"
                                                disabled={isUploadingThis}
                                                onClick={() => {
                                                    targetItemRef.current = item;
                                                    quickFileInputRef.current?.click();
                                                }}
                                                style={{
                                                    padding: '5px 10px',
                                                    borderRadius: '6px',
                                                    border: '1px solid rgba(245, 158, 11, 0.45)',
                                                    backgroundColor: 'rgba(245, 158, 11, 0.14)',
                                                    color: '#fbbf24',
                                                    fontSize: '11px',
                                                    fontWeight: 700,
                                                    cursor: isUploadingThis ? 'wait' : 'pointer',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '4px'
                                                }}
                                            >
                                                <Upload size={11} />
                                                {isUploadingThis ? 'Uploading...' : '+ Quick Upload'}
                                            </button>
                                        )}

                                        <button
                                            type="button"
                                            onClick={() => onOpenProofModal(item, fetchAuditItems)}
                                            style={{
                                                padding: '5px 9px',
                                                borderRadius: '6px',
                                                border: '1px solid var(--border-primary)',
                                                backgroundColor: 'var(--bg-elevated)',
                                                color: 'var(--text-primary)',
                                                fontSize: '11px',
                                                fontWeight: 600,
                                                cursor: 'pointer',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px'
                                            }}
                                            title="Upload screenshot, add description, or adjust paid amount"
                                        >
                                            <Edit2 size={11} />
                                            {hasShot ? 'Edit' : 'Details'}
                                        </button>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
}
