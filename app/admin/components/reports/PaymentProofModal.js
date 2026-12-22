'use client'

import { useState, useEffect, useRef } from 'react';
import {
    X,
    Upload,
    Image as ImageIcon,
    FileText,
    CheckCircle2,
    AlertCircle,
    ExternalLink,
    Trash2,
    RotateCcw,
    DollarSign,
    Clipboard,
    Landmark,
    Building2
} from 'lucide-react';
import { formatCurrency } from '@/lib/utils/accountingHelpers';

function computeSplit(paidAmount, expectedTotal, expectedPrincipal, expectedInterest) {
    const amt = parseFloat(paidAmount);
    if (isNaN(amt) || amt < 0) return { principal: '0', interest: '0' };
    const expT = parseFloat(expectedTotal || 0);
    const expP = parseFloat(expectedPrincipal || 0);
    const expI = parseFloat(expectedInterest || 0);

    if (Math.abs(amt - expT) < 0.01) {
        return {
            principal: Number.isInteger(expP) ? String(expP) : expP.toFixed(2),
            interest: Number.isInteger(expI) ? String(expI) : expI.toFixed(2)
        };
    }
    if (amt >= expI) {
        const p = Number((amt - expI).toFixed(2));
        return {
            principal: Number.isInteger(p) ? String(p) : p.toFixed(2),
            interest: Number.isInteger(expI) ? String(expI) : expI.toFixed(2)
        };
    }
    return {
        principal: '0',
        interest: Number.isInteger(amt) ? String(amt) : amt.toFixed(2)
    };
}

export default function PaymentProofModal({
    isOpen,
    onClose,
    item,
    mode = 'mark_paid', // 'mark_paid' | 'edit_proof'
    onSave
}) {
    const isNewEra = Boolean(item?.metadata?.is_newera || item?.source === 'newera' || item?.source === 'newera_payment');
    const isRental = Boolean(item?.metadata?.is_rental || item?.source === 'rental');
    const expectedAmount = Number(item?.expected_amount ?? item?.metadata?.expected_amount ?? item?.amount ?? 0);

    const [paidAmount, setPaidAmount] = useState('');
    const [principalPortion, setPrincipalPortion] = useState('');
    const [interestPortion, setInterestPortion] = useState('');
    const [manualSplit, setManualSplit] = useState(false);
    const [paymentDate, setPaymentDate] = useState('');
    const [description, setDescription] = useState('');
    const [screenshotUrl, setScreenshotUrl] = useState('');
    const [screenshotName, setScreenshotName] = useState('');
    const [allowWithoutScreenshot, setAllowWithoutScreenshot] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [showLightbox, setShowLightbox] = useState(false);

    const fileInputRef = useRef(null);

    useEffect(() => {
        if (!isOpen || !item) return;

        const initialPaid = item.paid_amount != null
            ? String(item.paid_amount)
            : (item.amount != null ? String(item.amount) : '0');

        setPaidAmount(initialPaid);

        if (isNewEra) {
            if (item.metadata?.principal_portion != null && item.metadata?.interest_portion != null) {
                setPrincipalPortion(String(item.metadata.principal_portion));
                setInterestPortion(String(item.metadata.interest_portion));
            } else {
                const split = computeSplit(
                    initialPaid,
                    expectedAmount,
                    item.metadata?.expected_principal || 0,
                    item.metadata?.expected_interest || 0
                );
                setPrincipalPortion(split.principal);
                setInterestPortion(split.interest);
            }
            setManualSplit(false);
        }

        const todayStr = new Date().toISOString().split('T')[0];
        setPaymentDate(item.payment_date || item.metadata?.payment_date || (mode === 'mark_paid' ? todayStr : item.due_date) || todayStr);
        setDescription(item.payment_description || item.metadata?.payment_description || '');
        setScreenshotUrl(item.payment_screenshot_url || item.metadata?.payment_screenshot_url || '');
        setScreenshotName(item.payment_screenshot_name || item.metadata?.payment_screenshot_name || '');
        setAllowWithoutScreenshot(false);
        setError('');
        setShowLightbox(false);
    }, [isOpen, item, mode, isNewEra, expectedAmount]);

    const uploadFile = async (file) => {
        if (!file) return;
        try {
            setUploading(true);
            setError('');

            const formData = new FormData();
            formData.append('file', file);
            formData.append('bucket', 'media');
            formData.append('folder', 'payment-proofs');

            const res = await fetch('/api/upload', {
                method: 'POST',
                body: formData
            });
            const result = await res.json();
            if (!res.ok || !result.success) {
                throw new Error(result.error || 'Failed to upload screenshot');
            }

            setScreenshotUrl(result.url);
            setScreenshotName(result.name || file.name || 'payment-screenshot');
            setAllowWithoutScreenshot(false);
        } catch (err) {
            console.error('Screenshot upload error:', err);
            setError(err.message || 'Failed to upload screenshot');
        } finally {
            setUploading(false);
        }
    };

    // Support Ctrl+V paste of screenshots directly into the modal
    useEffect(() => {
        if (!isOpen) return;
        const handlePaste = (e) => {
            const clipboardItems = e.clipboardData?.items;
            if (!clipboardItems) return;
            for (const clipItem of clipboardItems) {
                if (clipItem.type && clipItem.type.startsWith('image/')) {
                    const blob = clipItem.getAsFile();
                    if (blob) {
                        const file = new File([blob], `pasted-screenshot-${Date.now()}.png`, { type: blob.type || 'image/png' });
                        uploadFile(file);
                        e.preventDefault();
                        break;
                    }
                }
            }
        };
        window.addEventListener('paste', handlePaste);
        return () => window.removeEventListener('paste', handlePaste);
    }, [isOpen]);

    if (!isOpen || !item) return null;

    const handleAmountChange = (val) => {
        setPaidAmount(val);
        if (isNewEra && !manualSplit) {
            const split = computeSplit(
                val,
                expectedAmount,
                item.metadata?.expected_principal || 0,
                item.metadata?.expected_interest || 0
            );
            setPrincipalPortion(split.principal);
            setInterestPortion(split.interest);
        }
    };

    const handleResetToExpected = () => {
        const expStr = String(expectedAmount);
        setPaidAmount(expStr);
        if (isNewEra) {
            setManualSplit(false);
            const split = computeSplit(
                expStr,
                expectedAmount,
                item.metadata?.expected_principal || 0,
                item.metadata?.expected_interest || 0
            );
            setPrincipalPortion(split.principal);
            setInterestPortion(split.interest);
        }
    };

    const numericPaid = parseFloat(paidAmount);
    const diff = !isNaN(numericPaid) ? (numericPaid - expectedAmount) : 0;
    const isPdf = screenshotUrl && screenshotUrl.toLowerCase().includes('.pdf');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (paidAmount === '' || isNaN(numericPaid) || numericPaid < 0) {
            setError('Please enter a valid paid amount (0 or greater).');
            return;
        }

        if (isNewEra) {
            const prinNum = parseFloat(principalPortion || 0);
            const intrNum = parseFloat(interestPortion || 0);
            if (isNaN(prinNum) || isNaN(intrNum) || prinNum < 0 || intrNum < 0) {
                setError('Principal and Interest components must be valid non-negative numbers.');
                return;
            }
            if (Math.abs((prinNum + intrNum) - numericPaid) > 0.05) {
                setError(`Principal (₹${prinNum.toLocaleString('en-IN')}) + Interest (₹${intrNum.toLocaleString('en-IN')}) must equal Total Paid (₹${numericPaid.toLocaleString('en-IN')}).`);
                return;
            }
        }

        if (mode === 'mark_paid' && !description.trim()) {
            setError('Please fill in the payment description box (e.g. UPI ref, bank/cash details, reason if amount adjusted).');
            return;
        }

        if (mode === 'mark_paid' && !screenshotUrl && !allowWithoutScreenshot) {
            setError('Please attach a payment screenshot (or check "No screenshot available right now" below if paying cash).');
            return;
        }

        if (mode === 'edit_proof' && !screenshotUrl && !description.trim() && Math.abs(diff) < 0.01) {
            setError('Please attach a screenshot, enter a description, or adjust the paid amount before saving.');
            return;
        }

        try {
            setSaving(true);
            await onSave({
                id: item.id,
                status: 'completed',
                proof_only: mode === 'edit_proof',
                paid_amount: numericPaid,
                payment_description: description.trim(),
                payment_screenshot_url: screenshotUrl || null,
                payment_screenshot_name: screenshotName || null,
                payment_date: paymentDate || undefined,
                ...(isNewEra ? {
                    principal_portion: parseFloat(principalPortion || 0),
                    interest_portion: parseFloat(interestPortion || 0)
                } : {})
            });
            onClose();
        } catch (err) {
            console.error('Failed to save payment proof:', err);
            setError(err.message || 'Failed to save payment details.');
        } finally {
            setSaving(false);
        }
    };

    const handleMarkPending = async () => {
        if (!window.confirm('Mark this payment back as Pending? Its saved screenshot and paid record will be cleared.')) {
            return;
        }
        try {
            setSaving(true);
            await onSave({
                id: item.id,
                status: 'pending'
            });
            onClose();
        } catch (err) {
            setError(err.message || 'Failed to revert payment to pending.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div
            className="modal-overlay"
            onClick={(e) => {
                if (e.target === e.currentTarget && !uploading && !saving) onClose();
            }}
            style={{ zIndex: 1200 }}
        >
            <div
                className="modal-container"
                onClick={(e) => e.stopPropagation()}
                style={{
                    maxWidth: '520px',
                    width: '94%',
                    maxHeight: '92vh',
                    display: 'flex',
                    flexDirection: 'column',
                    borderRadius: '12px',
                    overflow: 'hidden',
                    boxShadow: '0 24px 48px rgba(0, 0, 0, 0.45)'
                }}
            >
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
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                        <div
                            style={{
                                padding: '8px',
                                borderRadius: '8px',
                                backgroundColor: 'rgba(16, 185, 129, 0.14)',
                                color: '#10b981',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                            }}
                        >
                            {isNewEra ? <Landmark size={18} /> : isRental ? <Building2 size={18} /> : <CheckCircle2 size={18} />}
                        </div>
                        <div style={{ minWidth: 0 }}>
                            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                {mode === 'edit_proof' ? 'Payment Proof & Details' : 'Mark Payment as Paid'}
                            </h3>
                            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {item.title}{item.contact_name ? ` • ${item.contact_name}` : ''} • Due {item.due_date}
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={uploading || saving}
                        style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-secondary)', padding: '4px' }}
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
                    <div
                        className="modal-content"
                        style={{
                            flex: 1,
                            overflowY: 'auto',
                            padding: '14px 18px 20px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '12px'
                        }}
                    >
                        {error && (
                            <div style={{
                                padding: '9px 12px',
                                borderRadius: '8px',
                                backgroundColor: 'rgba(239, 68, 68, 0.14)',
                                border: '1px solid rgba(239, 68, 68, 0.35)',
                                color: '#f87171',
                                fontSize: '12px',
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '7px'
                            }}>
                                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
                                <span>{error}</span>
                            </div>
                        )}

                        {/* Source & Expected Summary Strip */}
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '8px 12px',
                            borderRadius: '8px',
                            backgroundColor: 'var(--bg-secondary)',
                            border: '1px solid var(--border-primary)',
                            fontSize: '12px',
                            flexWrap: 'wrap',
                            gap: '6px'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ color: 'var(--text-secondary)' }}>Source:</span>
                                <span style={{
                                    padding: '2px 7px',
                                    borderRadius: '4px',
                                    fontSize: '10px',
                                    fontWeight: 700,
                                    backgroundColor: isNewEra ? 'rgba(99, 102, 241, 0.18)' : isRental ? 'rgba(168, 85, 247, 0.18)' : 'rgba(16, 185, 129, 0.15)',
                                    color: isNewEra ? '#a5b4fc' : isRental ? '#c084fc' : '#10b981'
                                }}>
                                    {isNewEra ? 'Liabilities Tracker' : isRental ? 'Rentals' : 'Admin Day Planner'}
                                </span>
                                {item.metadata?.installment_number && (
                                    <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                                        Inst #{item.metadata.installment_number}
                                    </span>
                                )}
                            </div>
                            <div>
                                <span style={{ color: 'var(--text-secondary)', marginRight: '4px' }}>Scheduled:</span>
                                <strong style={{ color: 'var(--text-primary)' }}>{formatCurrency(expectedAmount)}</strong>
                            </div>
                        </div>

                        {/* Amount Paid + Payment Date */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 150px', gap: '10px' }}>
                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                                    <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                                        Actual Amount Paid (₹) *
                                    </label>
                                    {Math.abs(diff) >= 0.01 && expectedAmount > 0 && (
                                        <button
                                            type="button"
                                            onClick={handleResetToExpected}
                                            style={{
                                                border: 'none',
                                                background: 'transparent',
                                                color: '#818cf8',
                                                fontSize: '10px',
                                                fontWeight: 600,
                                                cursor: 'pointer',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '3px',
                                                padding: 0
                                            }}
                                        >
                                            <RotateCcw size={10} /> Reset to ₹{expectedAmount.toLocaleString('en-IN')}
                                        </button>
                                    )}
                                </div>
                                <div style={{ position: 'relative' }}>
                                    <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)', fontWeight: 700 }}>₹</span>
                                    <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        value={paidAmount}
                                        onChange={(e) => handleAmountChange(e.target.value)}
                                        placeholder="0.00"
                                        style={{
                                            width: '100%',
                                            padding: '8px 10px 8px 26px',
                                            borderRadius: '6px',
                                            border: `1px solid ${Math.abs(diff) >= 0.01 ? '#f59e0b' : 'var(--border-primary)'}`,
                                            backgroundColor: 'var(--bg-secondary)',
                                            color: 'var(--text-primary)',
                                            fontSize: '14px',
                                            fontWeight: 700,
                                            boxSizing: 'border-box'
                                        }}
                                        required
                                    />
                                </div>
                            </div>

                            <div>
                                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)', display: 'block', marginBottom: '4px' }}>
                                    Payment Date
                                </label>
                                <input
                                    type="date"
                                    value={paymentDate}
                                    onChange={(e) => setPaymentDate(e.target.value)}
                                    style={{
                                        width: '100%',
                                        padding: '8px 10px',
                                        borderRadius: '6px',
                                        border: '1px solid var(--border-primary)',
                                        backgroundColor: 'var(--bg-secondary)',
                                        color: 'var(--text-primary)',
                                        fontSize: '12px',
                                        boxSizing: 'border-box'
                                    }}
                                />
                            </div>
                        </div>

                        {/* Variance Callout when paid less or more */}
                        {!isNaN(numericPaid) && Math.abs(diff) >= 0.01 && (
                            <div style={{
                                padding: '6px 10px',
                                borderRadius: '6px',
                                fontSize: '11px',
                                fontWeight: 600,
                                backgroundColor: diff < 0 ? 'rgba(245, 158, 11, 0.12)' : 'rgba(56, 189, 248, 0.12)',
                                border: `1px solid ${diff < 0 ? 'rgba(245, 158, 11, 0.35)' : 'rgba(56, 189, 248, 0.35)'}`,
                                color: diff < 0 ? '#fbbf24' : '#38bdf8',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px'
                            }}>
                                <DollarSign size={13} />
                                {diff < 0
                                    ? `Paid ${formatCurrency(Math.abs(diff))} LESS than scheduled (${formatCurrency(expectedAmount)})`
                                    : `Paid ${formatCurrency(diff)} MORE than scheduled (${formatCurrency(expectedAmount)})`}
                            </div>
                        )}

                        {/* Principal & Interest Breakdown for New Era Liabilities */}
                        {isNewEra && (
                            <div style={{
                                padding: '9px 11px',
                                borderRadius: '8px',
                                backgroundColor: 'rgba(99, 102, 241, 0.07)',
                                border: '1px solid rgba(99, 102, 241, 0.25)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '8px'
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#a5b4fc' }}>
                                        Liabilities Tracker Breakdown (Synced to Ledger)
                                    </span>
                                    {manualSplit && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setManualSplit(false);
                                                const split = computeSplit(
                                                    paidAmount,
                                                    expectedAmount,
                                                    item.metadata?.expected_principal || 0,
                                                    item.metadata?.expected_interest || 0
                                                );
                                                setPrincipalPortion(split.principal);
                                                setInterestPortion(split.interest);
                                            }}
                                            style={{ fontSize: '10px', color: '#818cf8', background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontWeight: 600 }}
                                        >
                                            Auto-Split
                                        </button>
                                    )}
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                                    <div>
                                        <label style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'block', marginBottom: '2px' }}>
                                            Principal Portion (₹)
                                        </label>
                                        <input
                                            type="number"
                                            step="any"
                                            min="0"
                                            value={principalPortion}
                                            onChange={(e) => {
                                                setManualSplit(true);
                                                setPrincipalPortion(e.target.value);
                                            }}
                                            style={{
                                                width: '100%',
                                                padding: '6px 8px',
                                                borderRadius: '5px',
                                                border: '1px solid var(--border-primary)',
                                                backgroundColor: 'var(--bg-secondary)',
                                                color: 'var(--text-primary)',
                                                fontSize: '12px',
                                                boxSizing: 'border-box'
                                            }}
                                        />
                                    </div>
                                    <div>
                                        <label style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'block', marginBottom: '2px' }}>
                                            Interest Portion (₹)
                                        </label>
                                        <input
                                            type="number"
                                            step="any"
                                            min="0"
                                            value={interestPortion}
                                            onChange={(e) => {
                                                setManualSplit(true);
                                                setInterestPortion(e.target.value);
                                            }}
                                            style={{
                                                width: '100%',
                                                padding: '6px 8px',
                                                borderRadius: '5px',
                                                border: '1px solid var(--border-primary)',
                                                backgroundColor: 'var(--bg-secondary)',
                                                color: 'var(--text-primary)',
                                                fontSize: '12px',
                                                boxSizing: 'border-box'
                                            }}
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Description Box */}
                        <div>
                            <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)', display: 'block', marginBottom: '4px' }}>
                                Payment Description / Notes {mode === 'mark_paid' ? '*' : ''}
                            </label>
                            <textarea
                                rows={2}
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="e.g. Paid via HDFC UPI Ref #429182, adjusted ₹500 late fee / short payment..."
                                style={{
                                    width: '100%',
                                    padding: '8px 10px',
                                    borderRadius: '6px',
                                    border: '1px solid var(--border-primary)',
                                    backgroundColor: 'var(--bg-secondary)',
                                    color: 'var(--text-primary)',
                                    fontSize: '12px',
                                    resize: 'vertical',
                                    boxSizing: 'border-box'
                                }}
                            />
                        </div>

                        {/* Screenshot Upload Area */}
                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
                                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                                    Payment Screenshot / Receipt {mode === 'mark_paid' && !allowWithoutScreenshot ? '*' : ''}
                                </label>
                                <span style={{ fontSize: '10px', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                    <Clipboard size={10} /> Supports Ctrl+V paste
                                </span>
                            </div>

                            {screenshotUrl ? (
                                <div style={{
                                    borderRadius: '8px',
                                    border: '1px solid rgba(16, 185, 129, 0.35)',
                                    backgroundColor: 'rgba(16, 185, 129, 0.06)',
                                    padding: '10px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '8px'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                        {isPdf ? (
                                            <div style={{
                                                width: '56px',
                                                height: '56px',
                                                borderRadius: '6px',
                                                backgroundColor: 'rgba(239, 68, 68, 0.12)',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                color: '#ef4444',
                                                flexShrink: 0
                                            }}>
                                                <FileText size={24} />
                                            </div>
                                        ) : (
                                            <img
                                                src={screenshotUrl}
                                                alt="Payment screenshot"
                                                onClick={() => setShowLightbox(true)}
                                                style={{
                                                    width: '68px',
                                                    height: '68px',
                                                    objectFit: 'cover',
                                                    borderRadius: '6px',
                                                    border: '1px solid var(--border-primary)',
                                                    cursor: 'pointer',
                                                    flexShrink: 0
                                                }}
                                                title="Click to enlarge"
                                            />
                                        )}

                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ fontSize: '12px', fontWeight: 600, color: '#10b981', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                <CheckCircle2 size={13} /> Screenshot Attached
                                            </div>
                                            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '2px' }}>
                                                {screenshotName || 'payment-proof'}
                                            </div>
                                            <div style={{ display: 'flex', gap: '8px', marginTop: '6px', flexWrap: 'wrap' }}>
                                                <a
                                                    href={screenshotUrl}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    style={{
                                                        fontSize: '11px',
                                                        color: '#38bdf8',
                                                        textDecoration: 'none',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '3px',
                                                        fontWeight: 600
                                                    }}
                                                >
                                                    <ExternalLink size={11} /> View Full
                                                </a>
                                                <button
                                                    type="button"
                                                    onClick={() => fileInputRef.current?.click()}
                                                    disabled={uploading}
                                                    style={{
                                                        fontSize: '11px',
                                                        color: '#818cf8',
                                                        background: 'none',
                                                        border: 'none',
                                                        cursor: 'pointer',
                                                        padding: 0,
                                                        fontWeight: 600
                                                    }}
                                                >
                                                    Replace
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setScreenshotUrl('');
                                                        setScreenshotName('');
                                                    }}
                                                    style={{
                                                        fontSize: '11px',
                                                        color: '#ef4444',
                                                        background: 'none',
                                                        border: 'none',
                                                        cursor: 'pointer',
                                                        padding: 0,
                                                        fontWeight: 600
                                                    }}
                                                >
                                                    Remove
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div
                                    onClick={() => !uploading && fileInputRef.current?.click()}
                                    onDragOver={(e) => e.preventDefault()}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        const f = e.dataTransfer?.files?.[0];
                                        if (f) uploadFile(f);
                                    }}
                                    style={{
                                        border: '1.5px dashed rgba(99, 102, 241, 0.45)',
                                        borderRadius: '8px',
                                        padding: '16px 12px',
                                        textAlign: 'center',
                                        backgroundColor: 'rgba(99, 102, 241, 0.05)',
                                        cursor: uploading ? 'wait' : 'pointer',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        gap: '6px'
                                    }}
                                >
                                    {uploading ? (
                                        <>
                                            <Upload size={22} color="#818cf8" />
                                            <span style={{ fontSize: '12px', fontWeight: 600, color: '#818cf8' }}>
                                                Uploading screenshot...
                                            </span>
                                        </>
                                    ) : (
                                        <>
                                            <ImageIcon size={22} color="#818cf8" />
                                            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                                                Click to Upload, Drop File, or Paste Screenshot (Ctrl+V)
                                            </span>
                                            <span style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>
                                                Supports PNG, JPG, WebP images or PDF receipts
                                            </span>
                                        </>
                                    )}
                                </div>
                            )}

                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*,.pdf"
                                style={{ display: 'none' }}
                                onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) uploadFile(f);
                                    e.target.value = '';
                                }}
                            />

                            {mode === 'mark_paid' && !screenshotUrl && (
                                <label style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    marginTop: '8px',
                                    fontSize: '11px',
                                    color: 'var(--text-secondary)',
                                    cursor: 'pointer'
                                }}>
                                    <input
                                        type="checkbox"
                                        checked={allowWithoutScreenshot}
                                        onChange={(e) => setAllowWithoutScreenshot(e.target.checked)}
                                    />
                                    <span>No screenshot available right now (e.g. cash — I will upload proof later)</span>
                                </label>
                            )}
                        </div>
                    </div>

                    {/* Footer */}
                    <div
                        className="modal-footer"
                        style={{
                            padding: '12px 18px',
                            borderTop: '1px solid var(--border-primary)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '8px',
                            backgroundColor: 'var(--bg-elevated)',
                            flexShrink: 0,
                            flexWrap: 'wrap'
                        }}
                    >
                        <div>
                            {mode === 'edit_proof' && item.status === 'completed' && item.source !== 'newera_payment' && (
                                <button
                                    type="button"
                                    onClick={handleMarkPending}
                                    disabled={saving || uploading}
                                    style={{
                                        padding: '6px 10px',
                                        borderRadius: '6px',
                                        border: '1px solid rgba(239, 68, 68, 0.35)',
                                        backgroundColor: 'rgba(239, 68, 68, 0.1)',
                                        color: '#f87171',
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px'
                                    }}
                                >
                                    <Trash2 size={12} /> Revert to Pending
                                </button>
                            )}
                        </div>

                        <div style={{ display: 'flex', gap: '8px', marginLeft: 'auto' }}>
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={uploading || saving}
                                className="btn btn-secondary"
                                style={{ padding: '7px 14px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={uploading || saving}
                                className="btn btn-primary"
                                style={{
                                    padding: '7px 16px',
                                    borderRadius: '6px',
                                    backgroundColor: '#10b981',
                                    borderColor: 'transparent',
                                    color: '#ffffff',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    cursor: (uploading || saving) ? 'not-allowed' : 'pointer',
                                    opacity: (uploading || saving) ? 0.7 : 1
                                }}
                            >
                                {uploading ? 'Uploading...' : saving ? 'Saving...' : mode === 'edit_proof' ? 'Save Proof & Details' : 'Confirm & Mark Paid'}
                            </button>
                        </div>
                    </div>
                </form>
            </div>

            {/* Fullscreen Lightbox for attached image */}
            {showLightbox && screenshotUrl && !isPdf && (
                <div
                    onClick={() => setShowLightbox(false)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(0,0,0,0.88)',
                        zIndex: 1300,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '20px',
                        cursor: 'zoom-out'
                    }}
                >
                    <img
                        src={screenshotUrl}
                        alt="Full payment proof"
                        style={{ maxWidth: '94vw', maxHeight: '90vh', borderRadius: '8px', boxShadow: '0 10px 40px rgba(0,0,0,0.6)' }}
                    />
                </div>
            )}
        </div>
    );
}
