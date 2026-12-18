'use client';

import { useState, useEffect, useRef } from 'react';
import { Phone, ShieldCheck, Loader2, CheckCircle2, RotateCcw } from 'lucide-react';
import { sendFirebasePhoneOtp, clearRecaptchaSlot } from '@/lib/v2/firebaseOtpRecaptcha';
import { trackVisitorEvent, identifyVisitor } from '@/lib/v2/trackClick';

/**
 * Shared Firebase Phone OTP verification component used by /checkout and /customer.
 */
export default function PhoneOtpGate({
    phone = '',
    onPhoneChange,
    verifiedPhone = '',
    onVerified,
    onResetVerification,
    onBeforeSendOtp,
    onStepChange,
    containerId = 'v2-recaptcha-box',
    autoCreateIfNew = false,
}) {
    const [step, setStep] = useState('phone'); // phone -> otp
    const [otp, setOtp] = useState(['', '', '', '', '', '']);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [confirmationResult, setConfirmationResult] = useState(null);
    const [resendCooldown, setResendCooldown] = useState(0);
    const otpSessionNonceRef = useRef(0);
    const lastAutoVerifiedRef = useRef('');
    const onStepChangeRef = useRef(onStepChange);

    useEffect(() => {
        onStepChangeRef.current = onStepChange;
    }, [onStepChange]);

    useEffect(() => {
        onStepChangeRef.current?.(step);
    }, [step]);

    const rawPhone = String(phone || '').replace(/\D/g, '').slice(-10);
    const isVerified = verifiedPhone && rawPhone.length === 10 && verifiedPhone === rawPhone;

    useEffect(() => {
        if (resendCooldown <= 0) return;
        const timer = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
        return () => clearTimeout(timer);
    }, [resendCooldown]);

    useEffect(() => {
        return () => {
            clearRecaptchaSlot(null, containerId);
        };
    }, [containerId]);

    useEffect(() => {
        if (step !== 'otp') return;
        const timer = setTimeout(() => {
            document.getElementById(`${containerId}-otp-0`)?.focus();
        }, 60);
        return () => clearTimeout(timer);
    }, [step, containerId]);

    const handleSendOtp = async () => {
        setError('');
        if (rawPhone.length !== 10) {
            setError('Enter a valid 10-digit Indian mobile number.');
            return;
        }
        try {
            onBeforeSendOtp?.(rawPhone);
        } catch (_) {}
        identifyVisitor({
            phone: rawPhone,
            role: 'customer',
        });
        setLoading(true);
        try {
            const result = await sendFirebasePhoneOtp({
                phoneE164: `+91${rawPhone}`,
                containerId,
                size: 'invisible',
                onExpired: () => setError('Security check expired. Please tap Verify OTP again.'),
            });
            otpSessionNonceRef.current += 1;
            lastAutoVerifiedRef.current = '';
            setConfirmationResult(result);
            setOtp(['', '', '', '', '', '']);
            setResendCooldown(30);
            setStep('otp');
            trackVisitorEvent('otp_requested', `OTP requested for +91 ${rawPhone}`, { phone: rawPhone }, {
                user_phone: rawPhone,
                user_role: 'customer',
            });
        } catch (err) {
            const errCode = err?.code || 'unknown';
            const msg = errCode === 'auth/too-many-requests'
                ? 'Too many OTP attempts. Please wait a few minutes.'
                : (err?.message || 'Unable to send OTP right now.');
            setError(msg);
            trackVisitorEvent('otp_failed', `OTP send failed for +91 ${rawPhone}`, {
                phone: rawPhone,
                stage: 'send',
                code: errCode,
                message: err?.message || msg,
            }, {
                user_phone: rawPhone,
                user_role: 'customer',
            });
        } finally {
            setLoading(false);
        }
    };

    const applyOtpDigits = (digitsStr) => {
        const clean = String(digitsStr || '').replace(/\D/g, '').slice(0, 6);
        if (!clean) return false;
        const filled = ['', '', '', '', '', ''];
        clean.split('').forEach((d, idx) => {
            filled[idx] = d;
        });
        setOtp(filled);
        const focusIdx = Math.min(5, Math.max(0, clean.length - 1));
        document.getElementById(`${containerId}-otp-${focusIdx}`)?.focus();
        return true;
    };

    const handleOtpChange = (index, value) => {
        if (value === '') {
            const next = [...otp];
            next[index] = '';
            setOtp(next);
            return;
        }
        const digits = String(value).replace(/\D/g, '');
        if (!digits) return;
        if (digits.length >= 3) {
            applyOtpDigits(digits);
            return;
        }
        if (digits.length === 2 && otp[index]) {
            const newChar = digits[0] === otp[index] ? digits[1] : digits[digits.length - 1];
            const next = [...otp];
            next[index] = newChar;
            setOtp(next);
            if (index < 5) {
                document.getElementById(`${containerId}-otp-${index + 1}`)?.focus();
            }
            return;
        }
        if (digits.length > 1) {
            applyOtpDigits(digits);
            return;
        }
        const next = [...otp];
        next[index] = digits;
        setOtp(next);
        if (index < 5) {
            document.getElementById(`${containerId}-otp-${index + 1}`)?.focus();
        }
    };

    const handleOtpPaste = (e) => {
        const text = e.clipboardData?.getData('text') || '';
        if (text.replace(/\D/g, '')) {
            e.preventDefault();
            applyOtpDigits(text);
        }
    };

    const handleOtpKeyDown = (index, e) => {
        if (e.key === 'Backspace' && !otp[index] && index > 0) {
            document.getElementById(`${containerId}-otp-${index - 1}`)?.focus();
        }
    };

    const handleVerifyOtp = async (codeOverride) => {
        setError('');
        const code = typeof codeOverride === 'string' ? codeOverride : otp.join('');
        if (code.length !== 6) {
            setError('Enter all 6 digits of the SMS code.');
            return;
        }
        if (!confirmationResult) {
            setError('OTP session expired. Please request a new code.');
            setStep('phone');
            return;
        }

        setLoading(true);
        try {
            await confirmationResult.confirm(code);

            let lookup = null;
            try {
                const res = await fetch(`/api/auth/customer/lookup?phone=${encodeURIComponent(rawPhone)}`);
                const json = await res.json();
                if (json.success && json.customerId) {
                    lookup = {
                        id: json.customerId,
                        phone: rawPhone,
                        name: json.name || '',
                        email: json.email || '',
                        ledger_id: json.ledger_id || null,
                        profile_complete: json.profile_complete ?? true,
                        is_placeholder: Boolean(json.is_placeholder),
                    };
                } else if (json.success && json.hasAccountOnly) {
                    const simpleRes = await fetch('/api/customer/auth/simple', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ phoneNumber: rawPhone }),
                    });
                    const simpleJson = await simpleRes.json();
                    if (simpleJson.success && simpleJson.customer?.id) {
                        lookup = {
                            id: simpleJson.customer.id,
                            phone: rawPhone,
                            name: simpleJson.customer.name || json.name || '',
                            email: simpleJson.customer.email || '',
                            ledger_id: simpleJson.customer.ledger_id || json.accountId || null,
                            profile_complete: true,
                            is_placeholder: false,
                        };
                    }
                }
            } catch (_) {}

            if (!lookup && autoCreateIfNew) {
                try {
                    const simpleRes = await fetch('/api/customer/auth/simple', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ phoneNumber: rawPhone }),
                    });
                    const simpleJson = await simpleRes.json();
                    if (simpleJson.success && simpleJson.customer?.id) {
                        lookup = {
                            id: simpleJson.customer.id,
                            phone: rawPhone,
                            name: simpleJson.customer.name || `Customer ${rawPhone.slice(-4)}`,
                            profile_complete: simpleJson.customer.profile_complete ?? false,
                        };
                    }
                } catch (_) {}
            }

            identifyVisitor({
                id: lookup?.id || null,
                phone: rawPhone,
                name: lookup?.name || null,
                role: 'customer',
            });
            trackVisitorEvent('otp_verified', `Verified OTP for +91 ${rawPhone}`, {
                phone: rawPhone,
                customerId: lookup?.id || null,
                profileComplete: lookup?.profile_complete ?? null,
            }, {
                user_id: lookup?.id || null,
                user_phone: rawPhone,
                user_name: lookup?.name || null,
                user_role: 'customer',
            });

            setStep('phone');
            onVerified?.(rawPhone, lookup);
        } catch (err) {
            const errCode = err?.code || 'unknown';
            const msg = errCode === 'auth/invalid-verification-code'
                ? 'Incorrect OTP code. Please check your SMS and try again.'
                : (err?.message || 'Verification failed.');
            setError(msg);
            trackVisitorEvent('otp_failed', `OTP verify failed for +91 ${rawPhone}`, {
                phone: rawPhone,
                stage: 'verify',
                code: errCode,
                message: err?.message || msg,
            }, {
                user_phone: rawPhone,
                user_role: 'customer',
            });
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyOtpRef = useRef(handleVerifyOtp);
    useEffect(() => {
        handleVerifyOtpRef.current = handleVerifyOtp;
    });

    useEffect(() => {
        if (step !== 'otp' || loading || !confirmationResult) return;
        const code = otp.join('');
        if (code.length !== 6) return;
        const key = `${otpSessionNonceRef.current}:${code}`;
        if (lastAutoVerifiedRef.current === key) return;
        const timer = setTimeout(() => {
            lastAutoVerifiedRef.current = key;
            handleVerifyOtpRef.current?.(code);
        }, 40);
        return () => clearTimeout(timer);
    }, [step, loading, confirmationResult, otp]);

    if (isVerified) {
        return (
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#065f46' }}>
                    <CheckCircle2 size={17} />
                    <span style={{ fontSize: 13.5, fontWeight: 700 }}>
                        Verified: +91 {rawPhone}
                    </span>
                </div>
                <button
                    type="button"
                    onClick={() => {
                        onResetVerification?.();
                        setStep('phone');
                    }}
                    style={{
                        border: 'none',
                        background: 'transparent',
                        color: '#065f46',
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                        textDecoration: 'underline',
                    }}
                >
                    Change
                </button>
            </div>
        );
    }

    return (
        <div>
            <div id={containerId} />

            {step === 'phone' ? (
                <div style={{ display: 'flex', gap: 8 }}>
                    <div style={{ position: 'relative', flex: 1 }}>
                        <span
                            style={{
                                position: 'absolute',
                                left: 12,
                                top: '50%',
                                transform: 'translateY(-50%)',
                                fontSize: 13.5,
                                fontWeight: 700,
                                color: '#64748b',
                            }}
                        >
                            +91
                        </span>
                        <input
                            type="tel"
                            inputMode="numeric"
                            className="v2-input"
                            style={{ paddingLeft: 44 }}
                            maxLength={10}
                            value={rawPhone}
                            onChange={(e) => {
                                setError('');
                                onPhoneChange?.(e.target.value.replace(/\D/g, '').slice(0, 10));
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && rawPhone.length === 10 && !loading) {
                                    e.preventDefault();
                                    handleSendOtp();
                                }
                            }}
                            placeholder="9876543210"
                        />
                    </div>
                    <button
                        type="button"
                        className="v2-secondary-btn"
                        disabled={loading || rawPhone.length !== 10}
                        onClick={handleSendOtp}
                        style={{
                            height: 42,
                            background: rawPhone.length === 10 ? 'var(--v2-brand)' : '#f1f5f9',
                            color: rawPhone.length === 10 ? '#fff' : '#94a3b8',
                            borderColor: 'transparent',
                            whiteSpace: 'nowrap',
                        }}
                    >
                        {loading ? <Loader2 size={15} /> : <Phone size={14} />}
                        <span>{loading ? 'Sending...' : 'Verify OTP'}</span>
                    </button>
                </div>
            ) : (
                <div
                    style={{
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: 12,
                        padding: 12,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
                        <span style={{ color: '#334155', fontWeight: 600 }}>
                            Enter 6-digit OTP sent to +91 {rawPhone}
                        </span>
                        <button
                            type="button"
                            onClick={() => {
                                setStep('phone');
                                setError('');
                            }}
                            style={{
                                border: 'none',
                                background: 'transparent',
                                color: 'var(--v2-brand)',
                                fontWeight: 700,
                                cursor: 'pointer',
                                fontSize: 12,
                            }}
                        >
                            Edit
                        </button>
                    </div>

                    <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                        {otp.map((digit, idx) => (
                            <input
                                key={idx}
                                id={`${containerId}-otp-${idx}`}
                                name={idx === 0 ? 'one-time-code' : undefined}
                                type="text"
                                inputMode="numeric"
                                autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                                aria-label={`OTP digit ${idx + 1}`}
                                maxLength={6}
                                value={digit}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) => handleOtpChange(idx, e.target.value)}
                                onPaste={handleOtpPaste}
                                onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                                style={{
                                    width: 40,
                                    height: 44,
                                    textAlign: 'center',
                                    fontSize: 17,
                                    fontWeight: 700,
                                    borderRadius: 9,
                                    border: '1px solid #cbd5e1',
                                    background: '#fff',
                                    color: '#0f172a',
                                }}
                            />
                        ))}
                    </div>

                    <div style={{ display: 'flex', gap: 8 }}>
                        <button
                            type="button"
                            className="v2-primary-btn"
                            style={{ height: 40 }}
                            disabled={loading || otp.join('').length !== 6}
                            onClick={() => handleVerifyOtp()}
                        >
                            {loading ? <Loader2 size={15} /> : <ShieldCheck size={15} />}
                            <span>{loading ? 'Verifying...' : 'Confirm OTP'}</span>
                        </button>
                        <button
                            type="button"
                            className="v2-secondary-btn"
                            disabled={loading || resendCooldown > 0}
                            onClick={handleSendOtp}
                            title={resendCooldown > 0 ? `Resend available in ${resendCooldown}s` : 'Resend OTP'}
                            style={{ whiteSpace: 'nowrap' }}
                        >
                            <RotateCcw size={14} />
                            {resendCooldown > 0 ? <span>{resendCooldown}s</span> : null}
                        </button>
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748b', textAlign: 'center' }}>
                        SMS delivery typically takes 10&ndash;30 seconds depending on your mobile carrier.
                    </div>
                </div>
            )}

            {error && (
                <div style={{ marginTop: 6, fontSize: 12.5, color: '#dc2626', fontWeight: 600 }}>
                    {error}
                </div>
            )}
        </div>
    );
}
