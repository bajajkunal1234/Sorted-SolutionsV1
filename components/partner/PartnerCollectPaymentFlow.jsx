'use client';

import { useState, useEffect, useMemo } from 'react';
import { X, QrCode, Link2, Banknote, Loader2, CheckCircle2, Camera, Upload, AlertTriangle } from 'lucide-react';
import { uploadOrQueueFile, resolveOfflineMediaUrls } from '@/lib/offlineSync';
import { loadPartnerJobDraft, savePartnerJobDraftPatch, clearPartnerJobDraftKeys } from '@/lib/partnerDrafts';
import SafeAttachmentThumb from '@/components/common/SafeAttachmentThumb';

export default function PartnerCollectPaymentFlow({
    job,
    partner,
    sessionToken,
    amountLabel = 'full', // 'advance' | 'final' | 'inspection' | 'full'
    suggestedAmount = 0,
    maxAllowedAmount = null,
    advanceCapPercent = 50,
    jobSharePercent = 70, // kept for caller compatibility; settlement details move to Money tab
    isInspectionOnly = false,
    onSuccess,
    onClose,
}) {
    const initialDraft = useMemo(() => loadPartnerJobDraft(job?.id)?.paymentDraft || {}, [job?.id]);
    const isFixedAmount = amountLabel === 'inspection' || amountLabel === 'final' || amountLabel === 'full';
    const [amount, setAmount] = useState(() => {
        if (!isFixedAmount && initialDraft.amount !== undefined && initialDraft.amount !== '') {
            const draftNum = Number(initialDraft.amount);
            if (maxAllowedAmount === null || (Number.isFinite(draftNum) && draftNum <= maxAllowedAmount + 0.01)) {
                return String(initialDraft.amount);
            }
        }
        return String(suggestedAmount || '');
    });
    const [paymentMode, setPaymentMode] = useState(() => initialDraft.paymentMode || 'Cash'); // 'Cash' | 'Sorted UPI' | 'Payment Link'
    const [notes, setNotes] = useState(() => initialDraft.notes || '');
    const [paymentQr, setPaymentQr] = useState(null);
    const [paymentLink, setPaymentLink] = useState(() => initialDraft.paymentLink || null);
    const [paymentLinkId, setPaymentLinkId] = useState(() => initialDraft.paymentLinkId || null);
    const [creatingLink, setCreatingLink] = useState(false);
    const [checkingLink, setCheckingLink] = useState(false);
    const [screenshotUrl, setScreenshotUrl] = useState(() => initialDraft.screenshotUrl || null);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!job?.id) return;
        const defaultAmt = String(suggestedAmount || '');
        const hasDraftChanges = Boolean(
            screenshotUrl ||
            notes ||
            paymentLink ||
            paymentLinkId ||
            paymentMode !== 'Cash' ||
            (!isFixedAmount && amount !== defaultAmt)
        );
        if (hasDraftChanges) {
            savePartnerJobDraftPatch(job.id, {
                paymentDraft: {
                    amount,
                    paymentMode,
                    notes,
                    screenshotUrl,
                    paymentLink,
                    paymentLinkId,
                },
            });
        } else {
            clearPartnerJobDraftKeys(job.id, ['paymentDraft']);
        }
    }, [job?.id, amount, paymentMode, notes, screenshotUrl, paymentLink, paymentLinkId, isFixedAmount, suggestedAmount]);

    useEffect(() => {
        let cancelled = false;
        fetch('/api/admin/qrcodes', { cache: 'no-store' })
            .then(r => r.json())
            .then(j => {
                if (cancelled || !j?.success || !Array.isArray(j.data)) return;
                const activePaymentQrs = j.data.filter(q =>
                    q.type === 'payment' &&
                    q.is_active !== false &&
                    Boolean(q.image_url || q.qr_url)
                );
                const techIdStr = String(partner?.id || '').trim();
                const techNameLower = String(partner?.name || '').trim().toLowerCase();
                const jobLocLower = String(job?.locality || job?.property?.locality || job?.pincode || job?.property?.pincode || '').trim().toLowerCase();

                const picked =
                    activePaymentQrs.find(q =>
                        q.category === 'technician' &&
                        q.assigned_to &&
                        (String(q.assigned_to).trim() === techIdStr || String(q.assigned_to).trim().toLowerCase() === techNameLower)
                    ) ||
                    (jobLocLower
                        ? activePaymentQrs.find(q =>
                            q.category === 'location' &&
                            q.assigned_to &&
                            jobLocLower.includes(String(q.assigned_to).trim().toLowerCase())
                        )
                        : null) ||
                    activePaymentQrs.find(q => q.category === 'company') ||
                    activePaymentQrs[0] ||
                    null;

                if (picked) setPaymentQr(picked);
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [partner?.id, partner?.name, job?.locality, job?.property?.locality, job?.pincode, job?.property?.pincode]);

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
        try {
            const placeholderOrUrl = await uploadOrQueueFile(file, `partner_pay_${Date.now()}.jpg`);
            setScreenshotUrl(placeholderOrUrl);
        } catch (err) {
            alert(err?.message || 'Unable to save screenshot locally.');
        } finally {
            e.target.value = '';
        }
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
            let finalScreenshotUrl = screenshotUrl;
            if (finalScreenshotUrl && String(finalScreenshotUrl).includes('/offline-file-placeholder?id=')) {
                const resolved = await resolveOfflineMediaUrls([finalScreenshotUrl]);
                if (resolved?.urls?.[0]) {
                    finalScreenshotUrl = resolved.urls[0];
                    setScreenshotUrl(finalScreenshotUrl);
                }
            }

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
                    screenshotUrl: finalScreenshotUrl,
                    notes: notes.trim(),
                }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) throw new Error(json.error || 'Could not record payment');
            clearPartnerJobDraftKeys(job?.id, ['paymentDraft', 'openSubModal']);
            if (onSuccess) onSuccess(json);
            onClose();
        } catch (err) {
            alert(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    const numAmt = Number(amount) || 0;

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

                {paymentMode === 'Sorted UPI' && (() => {
                    const qrImageSrc = paymentQr?.image_url || paymentQr?.qr_url || '';
                    return (
                    <div style={{ padding: 14, borderRadius: 12, border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', textAlign: 'center', marginBottom: 14 }}>
                        {qrImageSrc ? (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                                <div style={{ fontSize: 12, fontWeight: 800, color: '#0f172a' }}>
                                    {paymentQr?.name || 'Sorted Company Payment QR'}
                                </div>
                                <div style={{ padding: 8, backgroundColor: '#ffffff', borderRadius: 12, border: '1px solid #e2e8f0', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <img
                                        src={qrImageSrc}
                                        alt={paymentQr?.name || 'Sorted UPI QR'}
                                        style={{ width: 200, height: 200, objectFit: 'contain', borderRadius: 8 }}
                                    />
                                </div>
                                <div style={{ fontSize: 11.5, color: '#475569', fontWeight: 600 }}>
                                    Ask customer to scan &amp; pay <strong>₹{numAmt.toLocaleString('en-IN')}</strong>, then attach proof screenshot below.
                                </div>
                            </div>
                        ) : (
                            <div style={{ fontSize: 12, color: '#64748b', padding: 16 }}>
                                No active payment QR configured in Admin &gt; Reports &gt; QR Codes. Upload UPI screenshot below after customer pays Company UPI.
                            </div>
                        )}
                        {screenshotUrl && (
                            <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                                <div style={{ position: 'relative', display: 'inline-block' }}>
                                    <SafeAttachmentThumb
                                        url={screenshotUrl}
                                        alt="Payment proof"
                                        size={68}
                                        borderRadius="10px"
                                        border="1.5px solid #cbd5e1"
                                        clickable={true}
                                        offlineBadgeLabel="SAVED"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setScreenshotUrl('')}
                                        aria-label="Remove screenshot"
                                        style={{
                                            position: 'absolute',
                                            top: -6,
                                            right: -6,
                                            width: 20,
                                            height: 20,
                                            borderRadius: '50%',
                                            border: '1.5px solid #ffffff',
                                            backgroundColor: '#dc2626',
                                            color: '#ffffff',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            cursor: 'pointer',
                                            padding: 0,
                                            boxShadow: '0 2px 6px rgba(0,0,0,0.25)',
                                        }}
                                    >
                                        <X size={11} strokeWidth={2.8} />
                                    </button>
                                </div>
                                <span style={{ fontSize: 12, fontWeight: 700, color: '#047857' }}>Screenshot Attached ✓</span>
                            </div>
                        )}
                        <div style={{ marginTop: 10, display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 10, border: '1px solid #0f172a', backgroundColor: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                                <Camera size={14} /> {screenshotUrl ? 'Retake' : 'Capture Proof'}
                                <input type="file" accept="image/*" capture="environment" onChange={handleUploadProof} style={{ display: 'none' }} />
                            </label>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 10, border: '1px solid #6366f1', backgroundColor: '#eef2ff', color: '#3730a3', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                                <Upload size={14} /> {screenshotUrl ? 'Replace from Gallery' : 'Import Screenshot'}
                                <input type="file" accept="image/*" onChange={handleUploadProof} style={{ display: 'none' }} />
                            </label>
                        </div>
                    </div>
                    );
                })()}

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
