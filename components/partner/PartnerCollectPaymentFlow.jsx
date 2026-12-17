'use client';

import { useState, useEffect } from 'react';
import { X, Wallet, QrCode, Link2, Banknote, Loader2, CheckCircle2, Camera, AlertTriangle } from 'lucide-react';
import { uploadOrQueueFile } from '@/lib/offlineSync';

export default function PartnerCollectPaymentFlow({
    job,
    partner,
    sessionToken,
    amountLabel = 'full', // 'advance' | 'final' | 'inspection' | 'full'
    suggestedAmount = 0,
    maxAllowedAmount = null,
    advanceCapPercent = 50,
    jobSharePercent = 70,
    isInspectionOnly = false,
    onSuccess,
    onClose,
}) {
    const [amount, setAmount] = useState(String(suggestedAmount || ''));
    const [paymentMode, setPaymentMode] = useState('Cash'); // 'Cash' | 'Sorted UPI' | 'Payment Link'
    const [notes, setNotes] = useState('');
    const [paymentQr, setPaymentQr] = useState(null);
    const [paymentLink, setPaymentLink] = useState(null);
    const [paymentLinkId, setPaymentLinkId] = useState(null);
    const [creatingLink, setCreatingLink] = useState(false);
    const [checkingLink, setCheckingLink] = useState(false);
    const [screenshotUrl, setScreenshotUrl] = useState(null);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        fetch('/api/admin/qrcodes')
            .then(r => r.json())
            .then(j => {
                if (j.success && Array.isArray(j.data)) {
                    const qr = j.data.find(q => q.type === 'payment' && q.is_active) || j.data.find(q => q.is_active);
                    if (qr) setPaymentQr(qr);
                }
            })
            .catch(() => {});
    }, []);

    const handleCreateRazorpayLink = async () => {
        const num = Number(amount);
        if (!Number.isFinite(num) || num <= 0) return alert('Enter valid amount first.');
        setCreatingLink(true);
        try {
            const res = await fetch('/api/payment/create-link', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: num,
                    customer_name: job.customerName || job.customer_name || 'Customer',
                    customer_phone: job.mobile || job.customer_phone || '',
                    job_id: job.id,
                    account_id: job.customer_id || job.customerId || '',
                    collected_by: 'partner',
                    technician_name: partner?.name,
                    technician_id: partner?.id,
                    description: `Sorted Job #${job.job_number || ''} (${amountLabel})`,
                }),
            });
            const json = await res.json();
            if (!json.success) throw new Error(json.error || 'Failed to create payment link');
            setPaymentLink(json.short_url);
            setPaymentLinkId(json.link_id);
        } catch (err) {
            alert(err.message);
        } finally {
            setCreatingLink(false);
        }
    };

    const handleCheckLinkAndSave = async () => {
        if (!paymentLinkId) return alert('Generate a payment link first.');
        setCheckingLink(true);
        try {
            const res = await fetch(`/api/payment/check-link-status?link_id=${encodeURIComponent(paymentLinkId)}`);
            const json = await res.json();
            if (json.status === 'paid') {
                await handleSubmitPayment('Payment Link');
            } else {
                alert(`Payment Link status is currently "${json.status || 'created'}". Ask customer to complete payment, or select UPI QR / Cash.`);
            }
        } catch (err) {
            alert(err.message);
        } finally {
            setCheckingLink(false);
        }
    };

    const handleUploadProof = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const placeholderOrUrl = await uploadOrQueueFile(file, `partner_pay_${Date.now()}.jpg`);
        setScreenshotUrl(placeholderOrUrl);
    };

    const handleSubmitPayment = async (forcedMode = null) => {
        const mode = forcedMode || paymentMode;
        const num = Number(amount);
        if (!Number.isFinite(num) || num <= 0) {
            return alert('Enter a valid amount > ₹0.');
        }
        if (maxAllowedAmount !== null && num > maxAllowedAmount + 0.01) {
            return alert(`Amount cannot exceed ₹${maxAllowedAmount.toLocaleString('en-IN')}.`);
        }

        setSubmitting(true);
        try {
            const res = await fetch(`/api/partner/jobs/${job.id}/collect-payment`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-session-token': sessionToken || '',
                },
                body: JSON.stringify({
                    technicianId: partner?.id,
                    amount: num,
                    paymentMode: mode,
                    amountLabel,
                    screenshotUrl,
                    notes: notes.trim(),
                }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) throw new Error(json.error || 'Could not record payment');
            if (onSuccess) onSuccess(json);
            onClose();
        } catch (err) {
            alert(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    const numAmt = Number(amount) || 0;
    const estShare = isInspectionOnly
        ? numAmt
        : Math.round((numAmt * Number(jobSharePercent || 70)) / 100);

    return (
        <div style={{ position: 'fixed', inset: 0, zIndex: 4100, backgroundColor: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
            <div style={{ width: '100%', maxWidth: 480, backgroundColor: '#ffffff', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 'calc(22px + env(safe-area-inset-bottom))', maxHeight: '92vh', overflowY: 'auto', color: '#0f172a' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                    <div>
                        <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
                            {amountLabel === 'advance' ? 'Collect Part Advance' : amountLabel === 'inspection' ? 'Collect Inspection Fee' : 'Collect Partner Payment'}
                        </h3>
                        {amountLabel === 'advance' && maxAllowedAmount !== null && (
                            <div style={{ fontSize: 11.5, color: '#b45309', fontWeight: 700, marginTop: 2 }}>
                                Advance Cap Active: Max {advanceCapPercent}% (₹{maxAllowedAmount.toLocaleString('en-IN')})
                            </div>
                        )}
                    </div>
                    <button type="button" onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748b' }}>
                        <X size={20} />
                    </button>
                </div>

                {/* Amount Input */}
                <div style={{ marginBottom: 14 }}>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Amount to Collect (₹)</label>
                    <input
                        type="number"
                        value={amount}
                        onChange={e => setAmount(e.target.value)}
                        readOnly={amountLabel === 'inspection' || amountLabel === 'final' || amountLabel === 'full'}
                        style={{
                            width: '100%', padding: '12px 14px', borderRadius: 12, border: '1.5px solid #cbd5e1',
                            fontSize: 20, fontWeight: 800, boxSizing: 'border-box',
                            backgroundColor: (amountLabel === 'advance') ? '#ffffff' : '#f8fafc',
                        }}
                    />
                </div>

                {/* Mode Selector */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 14 }}>
                    {[
                        { id: 'Cash', label: 'Cash', icon: Banknote },
                        { id: 'Sorted UPI', label: 'Company QR', icon: QrCode },
                        { id: 'Payment Link', label: 'Pay Link', icon: Link2 },
                    ].map(m => {
                        const Icon = m.icon;
                        const active = paymentMode === m.id;
                        return (
                            <button
                                key={m.id}
                                type="button"
                                onClick={() => setPaymentMode(m.id)}
                                style={{
                                    padding: '10px 8px', borderRadius: 12, cursor: 'pointer', fontWeight: 700, fontSize: 12.5,
                                    border: active ? '2px solid #0f172a' : '1px solid #cbd5e1',
                                    backgroundColor: active ? '#f1f5f9' : '#ffffff',
                                    color: '#0f172a',
                                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5,
                                }}
                            >
                                <Icon size={18} />
                                {m.label}
                            </button>
                        );
                    })}
                </div>

                {/* Wallet Impact Box */}
                {paymentMode === 'Cash' ? (
                    <div style={{ padding: 12, borderRadius: 12, backgroundColor: '#fffbeb', border: '1px solid #fde68a', marginBottom: 14, fontSize: 12, color: '#92400e', lineHeight: 1.5 }}>
                        <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                            <Wallet size={15} /> Cash-in-Hand Wallet Impact
                        </div>
                        You retain ₹{numAmt.toLocaleString('en-IN')} physical cash. <strong>₹{numAmt.toLocaleString('en-IN')}</strong> is debited from your Partner Wallet now, and your share (<strong>₹{estShare.toLocaleString('en-IN')}</strong>) credits on job closure.
                    </div>
                ) : (
                    <div style={{ padding: 12, borderRadius: 12, backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', marginBottom: 14, fontSize: 12, color: '#065f46', lineHeight: 1.5 }}>
                        <strong>Online Settlement:</strong> Customer pays Sorted directly. Your Partner Wallet credits <strong>+₹{estShare.toLocaleString('en-IN')}</strong> on closure for Weekly Payout.
                    </div>
                )}

                {paymentMode === 'Sorted UPI' && (
                    <div style={{ padding: 14, borderRadius: 12, border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', textAlign: 'center', marginBottom: 14 }}>
                        {paymentQr?.qr_url ? (
                            <img src={paymentQr.qr_url} alt="Sorted UPI QR" style={{ width: 170, height: 170, objectFit: 'contain', borderRadius: 8 }} />
                        ) : (
                            <div style={{ fontSize: 12, color: '#64748b', padding: 16 }}>
                                No active payment QR configured in Admin &gt; QR Codes. Upload UPI screenshot below after customer pays Company UPI.
                            </div>
                        )}
                        <label style={{ marginTop: 10, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 10, border: '1px solid #0f172a', backgroundColor: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                            <Camera size={15} /> {screenshotUrl ? 'Screenshot Attached ✓' : 'Attach Payment Screenshot'}
                            <input type="file" accept="image/*" onChange={handleUploadProof} style={{ display: 'none' }} />
                        </label>
                    </div>
                )}

                {paymentMode === 'Payment Link' && (
                    <div style={{ padding: 14, borderRadius: 12, border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', marginBottom: 14, display: 'grid', gap: 10 }}>
                        {!paymentLink ? (
                            <button type="button" onClick={handleCreateRazorpayLink} disabled={creatingLink} style={{ width: '100%', padding: 11, borderRadius: 10, border: 'none', backgroundColor: '#0f172a', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
                                {creatingLink ? 'Generating Razorpay Link...' : 'Generate Customer Razorpay Link'}
                            </button>
                        ) : (
                            <>
                                <div style={{ fontSize: 12, wordBreak: 'break-all', padding: 8, borderRadius: 8, background: '#fff', border: '1px solid #cbd5e1', fontWeight: 600 }}>
                                    {paymentLink}
                                </div>
                                <div style={{ display: 'flex', gap: 8 }}>
                                    <button type="button" onClick={() => navigator.clipboard?.writeText(paymentLink)} style={{ flex: 1, padding: 10, borderRadius: 10, border: '1px solid #cbd5e1', background: '#fff', fontWeight: 700, fontSize: 12 }}>
                                        Copy Link
                                    </button>
                                    <button type="button" onClick={handleCheckLinkAndSave} disabled={checkingLink} style={{ flex: 2, padding: 10, borderRadius: 10, border: 'none', background: '#047857', color: '#fff', fontWeight: 700, fontSize: 12 }}>
                                        {checkingLink ? 'Verifying...' : 'Verify Paid & Record'}
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                )}

                <input
                    type="text"
                    placeholder="Payment note / UPI UTR (optional)"
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    style={{ width: '100%', padding: 10, borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, boxSizing: 'border-box', marginBottom: 14 }}
                />

                {paymentMode !== 'Payment Link' && (
                    <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleSubmitPayment()}
                        style={{
                            width: '100%', padding: 14, borderRadius: 12, border: 'none',
                            backgroundColor: '#0f172a', color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                        }}
                    >
                        {submitting ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                        {submitting ? 'Recording...' : `Confirm ${paymentMode} ₹${numAmt.toLocaleString('en-IN')}`}
                    </button>
                )}

                {maxAllowedAmount === 0 && (
                    <div style={{ marginTop: 8, fontSize: 11.5, color: '#dc2626', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                        <AlertTriangle size={14} /> Collection limit reached.
                    </div>
                )}
            </div>
        </div>
    );
}
