'use client';

let _firebaseAuthMod = null;
let _firebaseAuthInst = null;

export async function getFirebaseAuthClient() {
    if (!_firebaseAuthMod || !_firebaseAuthInst) {
        const [fb, fa] = await Promise.all([
            import('@/lib/firebase'),
            import('firebase/auth'),
        ]);
        _firebaseAuthInst = fb.auth;
        _firebaseAuthMod = fa;
    }
    return { auth: _firebaseAuthInst, ..._firebaseAuthMod };
}

export function clearRecaptchaSlot(verifier = null, containerId = '') {
    try {
        verifier?.clear?.();
    } catch (_) {}
    if (typeof document !== 'undefined' && containerId) {
        try {
            const container = document.getElementById(containerId);
            if (container) container.innerHTML = '';
        } catch (_) {}
    }
}

export function isRetryableRecaptchaError(err) {
    const code = String(err?.code || '');
    const msg = String(err?.message || err || '');
    if (
        code === 'auth/too-many-requests' ||
        code === 'auth/invalid-phone-number' ||
        code === 'auth/quota-exceeded'
    ) {
        return false;
    }
    return /recaptcha timeout|timeout|captcha-check-failed|already been rendered|network-request-failed/i.test(
        `${code} ${msg}`
    );
}

/**
 * Sends a Firebase Phone Auth OTP using an on-demand, disposable RecaptchaVerifier slot.
 * Tears down the reCAPTCHA widget immediately once the SMS check resolves or fails so no
 * background widget timer stays alive to throw `reCAPTCHA Timeout (9)` across idle/SPA routes.
 */
export async function sendFirebasePhoneOtp({
    phoneE164,
    containerId,
    size = 'invisible',
    onChallengeVisible,
    onExpired,
    onError,
    maxAttempts = 2,
}) {
    const { auth, RecaptchaVerifier, signInWithPhoneNumber } = await getFirebaseAuthClient();
    let lastErr = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        let verifier = null;
        try {
            const container = typeof document !== 'undefined' ? document.getElementById(containerId) : null;
            if (!container) {
                throw new Error('Security verification container unavailable. Please refresh.');
            }
            container.innerHTML = '';
            const slot = document.createElement('div');
            slot.id = `${containerId}-slot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
            container.appendChild(slot);

            if (size === 'normal' && onChallengeVisible) {
                onChallengeVisible(true);
            }

            verifier = new RecaptchaVerifier(auth, slot.id, {
                size,
                callback: () => {
                    if (size === 'normal' && onChallengeVisible) onChallengeVisible(false);
                },
                'expired-callback': () => {
                    onExpired?.();
                    if (size === 'normal' && onChallengeVisible) onChallengeVisible(true);
                },
                'error-callback': (e) => {
                    onError?.(e);
                },
            });

            await verifier.render();
            const confirmationResult = await signInWithPhoneNumber(auth, phoneE164, verifier);
            return confirmationResult;
        } catch (err) {
            lastErr = err;
            clearRecaptchaSlot(verifier, containerId);
            verifier = null;
            if (attempt >= maxAttempts || !isRetryableRecaptchaError(err)) {
                break;
            }
        } finally {
            if (verifier) {
                clearRecaptchaSlot(verifier, containerId);
            }
            if (size === 'normal' && onChallengeVisible) {
                onChallengeVisible(false);
            }
        }
    }

    if (/recaptcha timeout/i.test(String(lastErr?.message || lastErr || ''))) {
        const wrapped = new Error('Verification check timed out. Please tap Verify OTP again.');
        wrapped.code = lastErr?.code || 'auth/recaptcha-timeout';
        throw wrapped;
    }
    throw lastErr;
}
