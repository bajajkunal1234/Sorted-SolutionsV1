'use client';

import { useState, useEffect } from 'react';
import { CheckCircle2, QrCode, ShieldCheck, KeyRound, Loader2, X, ThumbsUp } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

export default function PartnerCloseCallFlow({
    job,
    partner,
    sessionToken,
    isInspectionOnly = false,
    requireEndOtp = true,
    onClosed,
    onRequestOverride,
    onClose,
}) {
    const [step, setStep] = useState(1); // 1: Notes & End OTP, 2: Customer Feedback QR
    const [pocOption, setPocOption] = useState('customer');
    const [pocName, setPocName] = useState('');
    const [warrantyExplained, setWarrantyExplained] = useState('Yes');
    const [customerTested, setCustomerTested] = useState('Yes');
    const [notes, setNotes] = useState('');
    const [otpCode, setOtpCode] = useState('');
    const [otpSentMsg, setOtpSentMsg] = useState(null);
    const [sendingOtp, setSendingOtp] = useState(false);
    const [closing, setClosing] = useState(false);

    const [feedbackQr, setFeedbackQr] = useState(null);
    const [gaveFeedback, setGaveFeedback] = useState(null);
    const [closureResult, setClosureResult] = useState(null);

    const isRepairJob = !isInspectionOnly && String(job?.job_type || 'repair').toLowerCase() === 'repair';

    useEffect(() => {
        fetch('/api/admin/qrcodes')
            .then(r => r.json())
            .then(j => {
                if (j.success && Array.isArray(j.data)) {
                    const active = j.data.find(q => q.type === 'feedback' && q.is_active);
                    if (active) setFeedbackQr(active);
                }
            })
            .catch(() => {});
    }, []);

    const handleSendEndOtp = async () => {
        setSendingOtp(true);
        setOtpSentMsg(null);
        try {
            const finalInv = (job.sales_invoices || [])[0];
            const res = await fetch(`/api/partner/jobs/${job.id}/otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-session-token': sessionToken || '' },
                body: JSON.stringify({
                    action: 'send',
                    purpose: 'end_job',
                    technicianId: partner?.id,
                    payloadSnapshot: { total_amount: Number(finalInv?.total_amount || 0) },
                }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) throw new Error(json.error || 'Could not send End OTP');
            setOtpSentMsg(
                json.smsSent
                    ? `End-Job OTP sent via SMS to ${json.phoneMasked}.`
                    : `OTP published to Customer App / Push (${json.phoneMasked}).`
            );
        } catch (err) {
            alert(err.message);
        } finally {
            setSendingOtp(false);
        }
    };

    const handleConfirmClose = async () => {
        if (pocOption === 'someone_else' && !pocName.trim()) {
            return alert('Enter point of contact name.');
        }
        if (requireEndOtp && !otpCode.trim()) {
            return alert('Enter the Customer End-Job OTP (or Admin Override Code).');
        }
        setClosing(true);
        try {
            const pocStr = pocOption === 'customer' ? (job.customerName || job.customer_name || 'Customer') : `Someone Else - ${pocName.trim()}`;
            const formattedNotes = [
                `=== PARTNER CLOSURE SUMMARY ===`,
                `POC: ${pocStr}`,
                `Outcome: ${isInspectionOnly ? `Closed on Inspection Fee (${job.inspection_reason || ''})` : 'Repair / Service Completed'}`,
                isRepairJob ? `Warranty (90d) Explained: ${warrantyExplained}` : 'Warranty: N/A (0 days)',
                !isInspectionOnly ? `Customer Tested Working: ${customerTested}` : '',
                notes.trim() ? `Notes: ${notes.trim()}` : '',
            ].filter(Boolean).join('\n');

            const res = await fetch(`/api/partner/jobs/${job.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'x-session-token': sessionToken || '' },
                body: JSON.stringify({
                    action: 'close_job_final',
                    technicianId: partner?.id,
                    isInspectionOnly,
                    jobType: job.job_type || 'repair',
                    otpCode: otpCode.trim(),
                    poc: pocStr,
                    closureNotes: formattedNotes,
                }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) throw new Error(json.error || 'Could not close job');

            setClosureResult(json);
            setStep(2);
        } catch (err) {
            alert(err.message);
        } finally {
            setClosing(false);
        }
    };

    return (
        <div style={{ position: 'fixed', inset: 0, zIndex: 4200, backgroundColor: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
            <div style={{ width: '100%', maxWidth: 480, backgroundColor: '#ffffff', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 'calc(22px + env(safe-area-inset-bottom))', maxHeight: '92vh', overflowY: 'auto', color: '#0f172a' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                    <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
                        {step === 1 ? 'Final Closure & End-Job OTP' : 'Job Closed! Feedback QR'}
                    </h3>
                    {step === 1 && (
                        <button type="button" onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748b' }}>
                            <X size={20} />
                        </button>
                    )}
                </div>

                {step === 1 ? (
                    <div style={{ display: 'grid', gap: 12 }}>
                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Handover Point of Contact</label>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                <button type="button" onClick={() => setPocOption('customer')} style={{ padding: 10, borderRadius: 10, fontWeight: 700, fontSize: 12.5, cursor: 'pointer', border: pocOption === 'customer' ? '2px solid #0f172a' : '1px solid #cbd5e1', background: pocOption === 'customer' ? '#f1f5f9' : '#fff' }}>
                                    Customer
                                </button>
                                <button type="button" onClick={() => setPocOption('someone_else')} style={{ padding: 10, borderRadius: 10, fontWeight: 700, fontSize: 12.5, cursor: 'pointer', border: pocOption === 'someone_else' ? '2px solid #0f172a' : '1px solid #cbd5e1', background: pocOption === 'someone_else' ? '#f1f5f9' : '#fff' }}>
                                    Someone Else
                                </button>
                            </div>
                            {pocOption === 'someone_else' && (
                                <input type="text" placeholder="POC Name & Relation" value={pocName} onChange={e => setPocName(e.target.value)} style={{ width: '100%', marginTop: 8, padding: 10, borderRadius: 10, border: '1px solid #cbd5e1', boxSizing: 'border-box', fontSize: 13 }} />
                            )}
                        </div>

                        {isRepairJob && (
                            <div style={{ padding: 10, borderRadius: 10, backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                                <div style={{ fontSize: 12, fontWeight: 800, color: '#166534', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
                                    <ShieldCheck size={15} /> 90-Day Repair Warranty Checklist
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, fontSize: 12.5 }}>
                                    <span>Explained 90d repair warranty?</span>
                                    <select value={warrantyExplained} onChange={e => setWarrantyExplained(e.target.value)} style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}>
                                        <option value="Yes">Yes</option>
                                        <option value="No">No</option>
                                    </select>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                                    <span>Customer tested appliance?</span>
                                    <select value={customerTested} onChange={e => setCustomerTested(e.target.value)} style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}>
                                        <option value="Yes">Yes</option>
                                        <option value="No">No</option>
                                    </select>
                                </div>
                            </div>
                        )}

                        <textarea rows={2} placeholder="Final work note (optional)" value={notes} onChange={e => setNotes(e.target.value)} style={{ width: '100%', padding: 10, borderRadius: 10, border: '1px solid #cbd5e1', boxSizing: 'border-box', fontSize: 13 }} />

                        {requireEndOtp && (
                            <div style={{ padding: 12, borderRadius: 12, border: '1px solid #cbd5e1', backgroundColor: '#f8fafc' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                    <span style={{ fontSize: 12.5, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <KeyRound size={15} /> End-Job Customer OTP
                                    </span>
                                    <button type="button" onClick={handleSendEndOtp} disabled={sendingOtp} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #0f172a', backgroundColor: '#fff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>
                                        {sendingOtp ? 'Sending...' : 'Send / Resend OTP'}
                                    </button>
                                </div>
                                {otpSentMsg && <div style={{ fontSize: 11.5, color: '#047857', marginBottom: 8, fontWeight: 600 }}>{otpSentMsg}</div>}
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    placeholder="Enter 4-digit OTP or 6-digit Override"
                                    value={otpCode}
                                    onChange={e => setOtpCode(e.target.value)}
                                    style={{ width: '100%', padding: 11, borderRadius: 10, border: '1px solid #94a3b8', fontSize: 16, fontWeight: 800, letterSpacing: 4, textAlign: 'center', boxSizing: 'border-box' }}
                                />
                                {onRequestOverride && (
                                    <button type="button" onClick={() => onRequestOverride('end_job')} style={{ marginTop: 8, background: 'none', border: 'none', color: '#b45309', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', textDecoration: 'underline', padding: 0 }}>
                                        Customer has no SMS signal? Request Admin Override Code
                                    </button>
                                )}
                            </div>
                        )}

                        <button
                            type="button"
                            disabled={closing}
                            onClick={handleConfirmClose}
                            style={{ width: '100%', padding: 14, borderRadius: 12, border: 'none', backgroundColor: '#0f172a', color: '#fff', fontWeight: 800, fontSize: 14.5, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                        >
                            {closing ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                            {closing ? 'Closing & Settling...' : 'Verify OTP & Close Job'}
                        </button>
                    </div>
                ) : (
                    <div style={{ textAlign: 'center', display: 'grid', gap: 14 }}>
                        <div style={{ padding: 14, borderRadius: 14, backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534' }}>
                            <div style={{ fontSize: 14, fontWeight: 800 }}>
                                Job Closed Successfully {closureResult?.warrantyDays > 0 ? `· ${closureResult.warrantyDays}-Day Warranty Issued` : ''}
                            </div>
                            {closureResult?.settlement?.partnerShare > 0 && (
                                <div style={{ fontSize: 12.5, marginTop: 4 }}>
                                    Wallet Share Credited: <strong>+₹{Number(closureResult.settlement.partnerShare).toLocaleString('en-IN')}</strong> · Balance: ₹{Number(closureResult.settlement.walletAfter || 0).toLocaleString('en-IN')}
                                </div>
                            )}
                        </div>

                        {(() => {
                            const feedbackImg = feedbackQr?.image_url || feedbackQr?.qr_url || '';
                            const feedbackTarget = feedbackQr?.target_url || feedbackQr?.link || '';
                            if (!feedbackImg && !feedbackTarget) return null;
                            return (
                            <div style={{ padding: 14, borderRadius: 12, border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                                <div style={{ fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <QrCode size={16} /> Ask Customer to Scan &amp; Rate Service
                                </div>
                                {feedbackImg ? (
                                    <img src={feedbackImg} alt={feedbackQr?.name || 'Feedback QR'} style={{ width: 150, height: 150, objectFit: 'contain', backgroundColor: '#ffffff', borderRadius: 8, padding: 4 }} />
                                ) : (
                                    <QRCodeSVG value={feedbackTarget} size={150} />
                                )}
                            </div>
                            );
                        })()}

                        <div>
                            <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>Did the customer submit feedback?</div>
                            <div style={{ display: 'flex', gap: 8 }}>
                                {['Yes', 'No'].map(opt => (
                                    <button key={opt} type="button" onClick={() => setGaveFeedback(opt)} style={{ flex: 1, padding: 10, borderRadius: 10, fontWeight: 700, border: gaveFeedback === opt ? '2px solid #0f172a' : '1px solid #cbd5e1', background: gaveFeedback === opt ? '#f1f5f9' : '#fff', cursor: 'pointer' }}>
                                        {opt}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => { if (onClosed) onClosed(closureResult); onClose(); }}
                            style={{ width: '100%', padding: 13, borderRadius: 12, border: 'none', backgroundColor: '#166534', color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                        >
                            <ThumbsUp size={16} /> Done &amp; Return to Partner Jobs
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
