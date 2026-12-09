/**
 * hooks/usePushNotifications.js
 *
 * Requests notification permission and registers FCM token.
 * Handles both Native (Android/iOS Capacitor) and Web (Browser/PWA) platforms,
 * including foreground message delivery (web onMessage + native pushNotificationReceived).
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { requestNotificationPermission, saveFCMTokenToServer, onForegroundMessage } from '@/lib/firebase-client';

function playNotificationChime() {
    try {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

        const osc1 = audioCtx.createOscillator();
        const gain1 = audioCtx.createGain();
        osc1.connect(gain1);
        gain1.connect(audioCtx.destination);
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(880, audioCtx.currentTime);
        gain1.gain.setValueAtTime(0.08, audioCtx.currentTime);
        gain1.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.4);

        const osc2 = audioCtx.createOscillator();
        const gain2 = audioCtx.createGain();
        osc2.connect(gain2);
        gain2.connect(audioCtx.destination);
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(1320, audioCtx.currentTime + 0.08);
        gain2.gain.setValueAtTime(0, audioCtx.currentTime);
        gain2.gain.setValueAtTime(0.08, audioCtx.currentTime + 0.08);
        gain2.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.5);

        osc1.start(audioCtx.currentTime);
        osc1.stop(audioCtx.currentTime + 0.4);

        osc2.start(audioCtx.currentTime + 0.08);
        osc2.stop(audioCtx.currentTime + 0.5);
    } catch (e) {
        console.warn('Notification chime failed to play:', e);
    }
}

function broadcastPushStatus(status) {
    if (typeof window === 'undefined') return;
    window.__sortedPushStatus = status;
    window.dispatchEvent(new CustomEvent('push-status-changed', { detail: status }));
}

export function usePushNotifications({ userType, userId }) {
    const [needsPrompt, setNeedsPrompt] = useState(false);
    const [prompted, setPrompted] = useState(false);
    const [permissionState, setPermissionState] = useState('unknown');
    const [pushToken, setPushToken] = useState(null);
    const [pushError, setPushError] = useState(null);
    const fgUnsubRef = useRef(null);

    let isIOSStandalone = false;
    try {
        isIOSStandalone =
            typeof window !== 'undefined' &&
            (window.navigator?.standalone === true ||
                (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches));
    } catch {}

    const isIOS =
        typeof navigator !== 'undefined' &&
        /iphone|ipad|ipod/i.test(navigator.userAgent);

    const isNative =
        typeof window !== 'undefined' &&
        Boolean(window.Capacitor?.isNativePlatform ? window.Capacitor.isNativePlatform() : window.Capacitor);

    useEffect(() => {
        broadcastPushStatus({
            userType,
            userId,
            isNative,
            permission: permissionState,
            tokenPreview: pushToken ? `${pushToken.slice(0, 16)}...` : null,
            hasToken: Boolean(pushToken),
            error: pushError,
        });
    }, [userType, userId, isNative, permissionState, pushToken, pushError]);

    const attachWebForegroundListener = useCallback(() => {
        if (fgUnsubRef.current) {
            try { fgUnsubRef.current(); } catch {}
            fgUnsubRef.current = null;
        }
        fgUnsubRef.current = onForegroundMessage((payload) => {
            playNotificationChime();
            const n = payload?.notification || {};
            const d = payload?.data || {};
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('app-push-received', {
                    detail: {
                        title: n.title || d.title || 'Sorted Solutions',
                        body: n.body || d.body || 'New notification',
                        data: d,
                        source: 'web',
                    }
                }));
            }
        });
    }, []);

    const registerWebPush = useCallback(async () => {
        if (typeof window === 'undefined') return null;
        if (typeof window.Notification === 'undefined') {
            setPermissionState('unsupported');
            setPushError('Browser Notification API is unavailable on this device/context.');
            return null;
        }
        if (!userType || !userId) return null;

        try {
            setPrompted(true);
            setPushError(null);
            const token = await requestNotificationPermission();
            const perm = window.Notification.permission;
            setPermissionState(perm);

            if (token) {
                await saveFCMTokenToServer(token, userType, userId);
                setPushToken(token);
                setNeedsPrompt(false);
                attachWebForegroundListener();
                console.log(`[Push] Web Token registered for ${userType}:${userId}`);
                return token;
            } else if (perm === 'denied') {
                setPushError('Browser notification permission is blocked. Allow notifications in browser site settings.');
            } else {
                setPushError('Could not obtain a Web Push FCM token (check service worker / VAPID key).');
            }
        } catch (err) {
            setPushError(err?.message || 'Web push registration failed');
            console.warn('[Push] Web Token registration failed:', err?.message || err);
        }
        return null;
    }, [userType, userId, attachWebForegroundListener]);

    const registerNativePush = useCallback(async () => {
        if (!userType || !userId) return null;
        try {
            setPushError(null);
            const { PushNotifications } = await import('@capacitor/push-notifications');

            let permStatus = await PushNotifications.checkPermissions();

            if (permStatus.receive === 'prompt' || permStatus.receive === 'prompt-with-rationale') {
                permStatus = await PushNotifications.requestPermissions();
            }

            setPermissionState(permStatus.receive || 'unknown');

            if (permStatus.receive !== 'granted') {
                setPushError('Native notification permission is not granted. Enable notifications in Android App Settings.');
                console.warn('[Native Push] Permission not granted:', permStatus.receive);
                return null;
            }

            // Clear previously attached listeners to avoid duplicate callbacks across re-renders
            await PushNotifications.removeAllListeners();

            await PushNotifications.addListener('registration', async (token) => {
                console.log('[Native Push] Registration token obtained:', token.value.substring(0, 20) + '...');
                if (token.value) {
                    setPushToken(token.value);
                    await saveFCMTokenToServer(token.value, userType, userId);
                }
            });

            await PushNotifications.addListener('registrationError', (error) => {
                const msg = error?.error || error?.message || 'Native registration error';
                setPushError(msg);
                console.error('[Native Push] Registration error:', error);
            });

            await PushNotifications.addListener('pushNotificationReceived', (notification) => {
                console.log('[Native Push] Notification received in foreground:', notification);
                playNotificationChime();
                if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('app-push-received', {
                        detail: {
                            title: notification?.title || notification?.data?.title || 'Sorted Solutions',
                            body: notification?.body || notification?.data?.body || 'New notification',
                            data: notification?.data || {},
                            source: 'native',
                        }
                    }));
                }
            });

            await PushNotifications.addListener('actionPerformed', (action) => {
                console.log('[Native Push] Action performed (notification clicked):', action);
                const notification = action?.notification || {};
                const data = notification.data || {};
                const link = data.link || data.click_action || data.url;
                const jobId = data.job_id || data.jobId || data.job_number;

                if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('app-notification-opened', {
                        detail: { link, jobId, data, notification }
                    }));

                    if (jobId && typeof window.openJobInJobsTab === 'function') {
                        window.openJobInJobsTab({ id: jobId, job_number: jobId });
                    } else if (link && typeof window.processAdminTargetParams === 'function') {
                        window.processAdminTargetParams(link);
                    }

                    if (link) {
                        try {
                            const urlObj = new URL(link, window.location.origin);
                            const targetPath = urlObj.pathname + urlObj.search;
                            if (window.location.pathname === urlObj.pathname) {
                                window.history.pushState({}, '', targetPath);
                                window.dispatchEvent(new PopStateEvent('popstate'));
                            } else {
                                window.location.href = targetPath;
                            }
                        } catch (e) {
                            console.warn('[Native Push] Navigation parsing failed:', e);
                        }
                    }
                }
            });

            await PushNotifications.register();
            return true;
        } catch (err) {
            setPushError(err?.message || 'Native push setup failed');
            console.error('[Native Push] Setup failed:', err);
            return null;
        }
    }, [userType, userId]);

    const handlePrompt = useCallback(() => {
        if (isNative) {
            return registerNativePush();
        }
        return registerWebPush();
    }, [isNative, registerNativePush, registerWebPush]);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        if (!userType || !userId) return;

        const swMsgHandler = (event) => {
            if (event.data?.type === 'NOTIFICATION_CLICK') {
                console.log('[Web Push] Notification click message from SW:', event.data);
                const { url, data } = event.data;
                const jobId = data?.job_id || data?.jobId || data?.job_number;
                window.dispatchEvent(new CustomEvent('app-notification-opened', {
                    detail: { link: url, jobId, data }
                }));

                if (jobId && typeof window.openJobInJobsTab === 'function') {
                    window.openJobInJobsTab({ id: jobId, job_number: jobId });
                } else if (url && typeof window.processAdminTargetParams === 'function') {
                    window.processAdminTargetParams(url);
                }
            }
        };

        const manualReqHandler = () => {
            handlePrompt();
        };

        if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
            navigator.serviceWorker.addEventListener('message', swMsgHandler);
        }
        window.addEventListener('request-push-registration', manualReqHandler);

        if (isNative) {
            registerNativePush();
        } else {
            try {
                if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
                    setPermissionState('unsupported');
                } else {
                    const permission = window.Notification.permission;
                    setPermissionState(permission);

                    if (permission === 'granted') {
                        registerWebPush();
                    } else if (permission === 'denied') {
                        setPushError('Browser notification permission was denied. Enable notifications in browser site settings.');
                        console.warn('[Push] Web permission previously denied by user');
                    } else {
                        setNeedsPrompt(true);
                    }
                }
            } catch (err) {
                console.warn('[Push] Web permission check error:', err);
            }
        }

        return () => {
            if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
                navigator.serviceWorker.removeEventListener('message', swMsgHandler);
            }
            window.removeEventListener('request-push-registration', manualReqHandler);
            if (fgUnsubRef.current) {
                try { fgUnsubRef.current(); } catch {}
                fgUnsubRef.current = null;
            }
        };
    }, [userType, userId, isNative, registerNativePush, registerWebPush, handlePrompt, isIOS]);

    return {
        needsPrompt: needsPrompt && !prompted,
        promptNow: handlePrompt,
        isIOSStandalone,
        isIOS,
        isNative,
        permissionState,
        pushToken,
        pushError,
    };
}
