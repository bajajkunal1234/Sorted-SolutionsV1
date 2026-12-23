'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import dynamic from 'next/dynamic';
import {
    Home, FileText, Clock, Target, Wallet, Menu, Bell, AlertTriangle,
    Calendar, HelpCircle, X, CheckCircle2,
    MapPin, ShieldCheck, LogOut, Phone, MessageCircle,
    Sparkles, Lock, Award, IndianRupee, RefreshCw, Loader2, User,
    SlidersHorizontal, ChevronDown, ChevronRight, Check, Briefcase, Ban, PauseCircle,
    WifiOff, CreditCard, Smartphone, Wifi, Banknote, QrCode, Link2
} from 'lucide-react';
import {
    DEFAULT_PARTNER_SETTINGS,
    CORE_APPLIANCE_OPTIONS,
    TIER_ORDER,
    getPartnerAccessState,
    formatShortDayLabel,
    getISTDateYMD,
    normalizeTierKey,
    resolveTierConfig,
} from '@/lib/partnerConfig';
import { JOB_STATUSES } from '@/lib/jobStatuses';
import PartnerOnboardingWizard from './PartnerOnboardingWizard';
import PartnerJobDetail from './PartnerJobDetail';
import SafeAttachmentThumb from '@/components/common/SafeAttachmentThumb';
import { loadRazorpayScript } from '@/lib/razorpayClient';
import { apiCall, getCachedJson, getPendingOfflineSummary, syncOfflineQueue, discardFailedOfflineItems } from '@/lib/offlineSync';
import { loadPartnerActiveView, savePartnerActiveView } from '@/lib/partnerDrafts';
import { usePushNotifications } from '@/hooks/usePushNotifications';

function isNativeCapacitor() {
    if (typeof window === 'undefined') return false;
    return Boolean(window.Capacitor?.isNativePlatform ? window.Capacitor.isNativePlatform() : (window.Capacitor?.getPlatform && window.Capacitor.getPlatform() !== 'web'));
}

function getNativeGpsBridge() {
    if (!isNativeCapacitor()) return null;
    try {
        const plugins = window.Capacitor?.Plugins || {};
        if (plugins.GPSBridgePlugin) return plugins.GPSBridgePlugin;
        if (window.Capacitor?.registerPlugin) return window.Capacitor.registerPlugin('GPSBridgePlugin');
    } catch {}
    return null;
}

const PincodeCoverageMap = dynamic(() => import('./PincodeCoverageMap'), {
    ssr: false,
    loading: () => <div style={{ height: 260, borderRadius: 12, backgroundColor: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12.5, color: '#64748b' }}>Loading Map...</div>,
});

const PartnerHomeMapView = dynamic(() => import('@/components/technician/TechnicianJobsMapView'), {
    ssr: false,
    loading: () => (
        <div style={{ height: '100%', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', backgroundColor: '#f1f5f9', color: '#475569', gap: 8, fontSize: 13, fontWeight: 600 }}>
            <Loader2 size={24} className="spin" />
            <span>Loading live map...</span>
        </div>
    ),
});

const STORAGE_KEY_SESSION = 'partnerSession';
const STORAGE_KEY_DATA = 'partnerData';

import { sendFirebasePhoneOtp, clearRecaptchaSlot } from '@/lib/v2/firebaseOtpRecaptcha';

// Lazy Firebase Auth loader (delegated to shared OTP helper)
async function getFirebaseAuthClient() {
    const mod = await import('@/lib/v2/firebaseOtpRecaptcha');
    return mod.getFirebaseAuthClient();
}

function getStatusBadgeMeta(canonicalStatus) {
    switch (canonicalStatus) {
        case 'cancelled':
            return { label: 'Cancelled by customer', bg: '#fef2f2', color: '#991b1b', dot: '#b91c1c' };
        case 'parts_ordered':
        case 'cx_reschedule':
            return { label: 'Job paused', bg: '#fefce8', color: '#854d0e', dot: '#a16207' };
        case 'diagnosing_quoting':
        case 'quotation_sent':
            return { label: 'Job not closed', bg: '#f1f5f9', color: '#1e3a5f', dot: '#334155' };
        case 'work_in_progress':
            return { label: 'In progress', bg: '#f1f5f9', color: '#1e3a5f', dot: '#1e40af' };
        case 'closed':
            return { label: 'Completed', bg: '#f0fdf4', color: '#166534', dot: '#15803d' };
        default:
            return { label: JOB_STATUSES[canonicalStatus]?.label || 'Scheduled', bg: '#f1f5f9', color: '#334155', dot: '#64748b' };
    }
}

function formatTimeDisplay(timeStr, fallbackIso) {
    if (timeStr && String(timeStr).trim()) {
        return String(timeStr).trim();
    }
    if (fallbackIso) {
        try {
            return new Date(fallbackIso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).toUpperCase();
        } catch {}
    }
    return 'Today';
}

export default function PartnerApp() {
    // Session & Core State
    const [booting, setBooting] = useState(true);
    const [session, setSession] = useState(null); // { technicianId, session_token }
    const [partner, setPartner] = useState(null);
    const [settings, setSettings] = useState(DEFAULT_PARTNER_SETTINGS);
    const [appliancesCatalog, setAppliancesCatalog] = useState(CORE_APPLIANCE_OPTIONS);
    const [dashboard, setDashboard] = useState(null);
    const [loadingDash, setLoadingDash] = useState(false);

    // UI Navigation State (5 bottom tabs + Left Drawer from Home)
    const [activeTab, setActiveTab] = useState('home'); // 'home' | 'new' | 'ongoing' | 'target' | 'money'
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [showWizard, setShowWizard] = useState(false);

    // Modals & Sheets
    const [showNotificationsModal, setShowNotificationsModal] = useState(false);
    const [showEmergencyModal, setShowEmergencyModal] = useState(false);
    const [showHelpModal, setShowHelpModal] = useState(false);
    const [showAvailabilityModal, setShowAvailabilityModal] = useState(false);
    const [showCoverageModal, setShowCoverageModal] = useState(false);
    const [showTopupModal, setShowTopupModal] = useState(false);
    const [showAppHealthModal, setShowAppHealthModal] = useState(false);
    const [selectedMoneyItem, setSelectedMoneyItem] = useState(null);
    const [activeJobModal, setActiveJobModal] = useState(null);

    // Action Feedback States
    const [toast, setToast] = useState(null);
    const [emergencyNote, setEmergencyNote] = useState('');
    const [topupAmount, setTopupAmount] = useState('500');
    const [topupRef, setTopupRef] = useState('');
    const [actionBusy, setActionBusy] = useState(false);
    const [offlineSummary, setOfflineSummary] = useState({ queueCount: 0, photoCount: 0, lastError: null });
    const [syncingOffline, setSyncingOffline] = useState(false);
    const [isDeviceOnline, setIsDeviceOnline] = useState(true);
    const [nativeHealth, setNativeHealth] = useState({
        isNative: false,
        appVersion: 'Web PWA',
        gpsEnabled: null,
        batteryOptimizedIgnored: null,
    });
    const pendingDeepLinkJobIdRef = useRef(null);
    const hasFetchedFreshDashRef = useRef(false);
    const activeTabRef = useRef(activeTab);
    useEffect(() => { activeTabRef.current = activeTab; }, [activeTab]);

    // Pre-Auth (Join / Login via OTP on Homepage) State
    const [authMode, setAuthMode] = useState('join'); // 'join' | 'login'
    const [authPhone, setAuthPhone] = useState('');
    const [authName, setAuthName] = useState('');
    const [authOtpSent, setAuthOtpSent] = useState(false);
    const [authOtpCode, setAuthOtpCode] = useState('');
    const [authError, setAuthError] = useState('');
    const [authBusy, setAuthBusy] = useState(false);
    const [confirmOtherDevice, setConfirmOtherDevice] = useState(false);
    const [usingStaticOtp, setUsingStaticOtp] = useState(false);
    const [staticOtpLength, setStaticOtpLength] = useState(4);
    const confirmationResultRef = useRef(null);
    const recaptchaVerifierRef = useRef(null);
    const verifiedOtpRef = useRef({ phone10: '', firebaseUid: null, verified: false });

    // Force crisp light theme variables across /partner and any document.body portals (RepairCalculator / CollectPaymentFlow)
    useEffect(() => {
        if (typeof document === 'undefined') return undefined;
        const prevTheme = document.documentElement.getAttribute('data-theme');
        document.documentElement.setAttribute('data-theme', 'light');
        return () => {
            if (prevTheme) {
                document.documentElement.setAttribute('data-theme', prevTheme);
            } else {
                document.documentElement.removeAttribute('data-theme');
            }
        };
    }, []);

    const showToast = useCallback((msg, type = 'success') => {
        setToast({ msg, type });
        setTimeout(() => setToast(null), 3500);
    }, []);

    const resetOtpRefs = () => {
        try { recaptchaVerifierRef.current?.clear?.(); } catch {}
        recaptchaVerifierRef.current = null;
        confirmationResultRef.current = null;
        verifiedOtpRef.current = { phone10: '', firebaseUid: null, verified: false };
    };

    const persistSession = (techId, sessionToken, partnerObj) => {
        resetOtpRefs();
        const s = { technicianId: techId, session_token: sessionToken };
        setSession(s);
        setPartner(partnerObj);
        try {
            localStorage.setItem(STORAGE_KEY_SESSION, JSON.stringify(s));
            localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(partnerObj));
        } catch {}
        setAuthOtpSent(false);
        setAuthOtpCode('');
        setAuthError('');
        setConfirmOtherDevice(false);
        setUsingStaticOtp(false);
        setStaticOtpLength(4);
    };

    const clearAllSession = async () => {
        if (session?.technicianId) {
            fetch('/api/partner/auth', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'logout', technicianId: session.technicianId }),
            }).catch(() => {});
        }
        const gpsBridge = getNativeGpsBridge();
        if (gpsBridge?.clearTechnicianId) {
            gpsBridge.clearTechnicianId().catch(() => {});
        }
        try {
            localStorage.removeItem(STORAGE_KEY_SESSION);
            localStorage.removeItem(STORAGE_KEY_DATA);
        } catch {}
        resetOtpRefs();
        setAuthPhone('');
        setAuthName('');
        setAuthOtpSent(false);
        setAuthOtpCode('');
        setAuthError('');
        setConfirmOtherDevice(false);
        setUsingStaticOtp(false);
        setStaticOtpLength(4);
        setSession(null);
        setPartner(null);
        setDashboard(null);
        setShowWizard(false);
        setDrawerOpen(false);
    };

    // Register Service Worker + Load cached Partner App settings + restore saved session instantly
    useEffect(() => {
        let mounted = true;
        if (typeof window !== 'undefined') {
            setIsDeviceOnline(navigator.onLine !== false);
            if ('serviceWorker' in navigator) {
                navigator.serviceWorker.register('/firebase-messaging-sw.js').catch(() => {});
            }
            try {
                const params = new URLSearchParams(window.location.search || '');
                const tabParam = params.get('tab');
                const jobParam = params.get('jobId') || params.get('job_id');
                if (tabParam && ['home', 'new', 'ongoing', 'target', 'money'].includes(tabParam)) {
                    setActiveTab(tabParam);
                }
                if (jobParam) {
                    pendingDeepLinkJobIdRef.current = jobParam;
                }
            } catch {}
        }

        async function boot() {
            try {
                const cachedSettings = getCachedJson('/api/partner/settings');
                if (mounted && cachedSettings?.success) {
                    setSettings(cachedSettings.settings || DEFAULT_PARTNER_SETTINGS);
                    if (Array.isArray(cachedSettings.appliances) && cachedSettings.appliances.length > 0) {
                        setAppliancesCatalog(cachedSettings.appliances);
                    }
                }

                const rawSess = localStorage.getItem(STORAGE_KEY_SESSION);
                if (rawSess) {
                    const parsed = JSON.parse(rawSess);
                    if (parsed?.technicianId && parsed?.session_token) {
                        setSession(parsed);
                        const savedView = loadPartnerActiveView(parsed.technicianId);
                        const urlParams = typeof window !== 'undefined'
                            ? new URLSearchParams(window.location.search || '')
                            : null;
                        const urlTab = urlParams?.get('tab');
                        const urlJobId = urlParams?.get('jobId') || urlParams?.get('job_id');
                        if (!urlTab && savedView?.tab && ['home', 'new', 'ongoing', 'target', 'money'].includes(savedView.tab)) {
                            setActiveTab(savedView.tab);
                        }
                        if (!urlJobId && savedView?.jobId) {
                            pendingDeepLinkJobIdRef.current = String(savedView.jobId);
                        }
                        const cachedPartner = localStorage.getItem(STORAGE_KEY_DATA);
                        if (cachedPartner) {
                            try { setPartner(JSON.parse(cachedPartner)); } catch {}
                        }
                        const cachedDash = getCachedJson(`/api/partner/dashboard?technicianId=${parsed.technicianId}`);
                        if (mounted && cachedDash?.success) {
                            setDashboard(cachedDash);
                            if (cachedDash.partner) setPartner(cachedDash.partner);
                            if (cachedDash.settings) setSettings(cachedDash.settings);
                        }
                    }
                }

                if (mounted) setBooting(false);

                const settingsRes = await apiCall('/api/partner/settings').then(r => r.json()).catch(() => null);
                if (mounted && settingsRes?.success) {
                    setSettings(settingsRes.settings || DEFAULT_PARTNER_SETTINGS);
                    if (Array.isArray(settingsRes.appliances) && settingsRes.appliances.length > 0) {
                        setAppliancesCatalog(settingsRes.appliances);
                    }
                }
            } finally {
                if (mounted) setBooting(false);
            }
        }
        boot();
        return () => { mounted = false; };
    }, []);

    const fetchDashboard = useCallback(async (sessOverride = null) => {
        const activeSess = sessOverride || session;
        if (!activeSess?.technicianId || !activeSess?.session_token) return;
        const dashUrl = `/api/partner/dashboard?technicianId=${activeSess.technicianId}`;
        const cachedDash = getCachedJson(dashUrl);
        if (!cachedDash?.success) {
            setLoadingDash(true);
        }
        try {
            const res = await apiCall(dashUrl, {
                headers: { 'x-session-token': activeSess.session_token },
                cache: 'no-store',
            });
            const isOfflineServed = Boolean(res.headers?.get('x-offline-cached') || res.headers?.get('x-offline-fallback'));
            if (!isOfflineServed && (res.status === 401 || res.status === 403 || res.status === 404)) {
                clearAllSession();
                return;
            }
            const data = await res.json();
            if (data?.success && (data.partner || data.todayJobs)) {
                hasFetchedFreshDashRef.current = true;
                setDashboard(data);
                if (data.partner) setPartner(data.partner);
                if (data.settings) setSettings(data.settings);
                if (data.partner) {
                    try {
                        localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(data.partner));
                    } catch {}
                }
            }
        } catch (err) {
            console.error('[PartnerApp] fetchDashboard error:', err);
        } finally {
            setLoadingDash(false);
        }
    }, [session]);

    useEffect(() => {
        if (session?.technicianId) {
            fetchDashboard();
        }
    }, [session, fetchDashboard]);

    // Register FCM Push Notifications (Web + Capacitor Android) for Partner
    const pushState = usePushNotifications({
        userType: session?.technicianId ? 'technician' : null,
        userId: session?.technicianId || null,
    });

    // Listen to foreground pushes & notification click deep links
    useEffect(() => {
        if (typeof window === 'undefined' || !session?.technicianId) return undefined;
        const onPushReceived = (ev) => {
            const title = ev?.detail?.title || 'New Update';
            showToast(title);
            fetchDashboard();
        };
        const onNotifOpened = (ev) => {
            const link = ev?.detail?.link;
            const jobId = ev?.detail?.jobId;
            if (jobId) {
                pendingDeepLinkJobIdRef.current = String(jobId);
            }
            if (link) {
                try {
                    const u = new URL(link, window.location.origin);
                    const t = u.searchParams.get('tab');
                    const j = u.searchParams.get('jobId') || u.searchParams.get('job_id');
                    if (t && ['home', 'new', 'ongoing', 'target', 'money'].includes(t)) {
                        setActiveTab(t);
                    }
                    if (j) pendingDeepLinkJobIdRef.current = String(j);
                } catch {}
            }
            fetchDashboard();
        };
        window.addEventListener('app-push-received', onPushReceived);
        window.addEventListener('app-notification-opened', onNotifOpened);
        return () => {
            window.removeEventListener('app-push-received', onPushReceived);
            window.removeEventListener('app-notification-opened', onNotifOpened);
        };
    }, [session?.technicianId, fetchDashboard, showToast]);

    // Auto-open deep-linked / refresh-restored job once dashboard hydrates
    useEffect(() => {
        const targetId = pendingDeepLinkJobIdRef.current;
        if (!targetId || !dashboard) return;
        const allJobs = [
            ...(dashboard.todayJobs || []),
            ...(dashboard.newScheduledJobs || []),
            ...(dashboard.ongoingJobs || []),
        ];
        const found = allJobs.find(j => String(j.id) === String(targetId) || String(j.job_number) === String(targetId));
        if (found) {
            pendingDeepLinkJobIdRef.current = null;
            setActiveJobModal(found);
        } else if (hasFetchedFreshDashRef.current) {
            // Clear stale pointer if the job is no longer open/assigned after a fresh network hydrate
            pendingDeepLinkJobIdRef.current = null;
        }
    }, [dashboard]);

    // Persist active tab & open job modal in sessionStorage so refreshes restore where the partner left off
    useEffect(() => {
        if (!session?.technicianId || booting) return;
        savePartnerActiveView(session.technicianId, {
            tab: activeTab,
            jobId: activeJobModal?.id || pendingDeepLinkJobIdRef.current || null,
        });
    }, [session?.technicianId, booting, activeTab, activeJobModal?.id]);

    // Native Capacitor Bridge: Partner Background Service registration + Health Diagnostics + App Resume + Back Button
    const refreshNativeHealth = useCallback(async () => {
        const isNative = isNativeCapacitor();
        const bridge = getNativeGpsBridge();
        if (!isNative || !bridge) {
            setNativeHealth({ isNative: false, appVersion: 'Web / PWA', gpsEnabled: null, batteryOptimizedIgnored: null });
            return;
        }
        try {
            const [verRes, gpsRes] = await Promise.all([
                bridge.getAppVersion ? bridge.getAppVersion().catch(() => null) : Promise.resolve(null),
                bridge.isGpsEnabled ? bridge.isGpsEnabled().catch(() => null) : Promise.resolve(null),
            ]);
            setNativeHealth(prev => ({
                ...prev,
                isNative: true,
                appVersion: verRes?.version || prev.appVersion || 'Native APK',
                gpsEnabled: gpsRes?.enabled ?? prev.gpsEnabled,
            }));
        } catch {}
    }, []);

    useEffect(() => {
        refreshNativeHealth();
        const bridge = getNativeGpsBridge();
        if (!session?.technicianId || !bridge) return;
        if (bridge.setTechnicianId) {
            bridge.setTechnicianId({
                id: String(session.technicianId),
                sessionToken: session.session_token || '',
                appMode: 'partner',
            }).then(() => {
                if (bridge.checkAndRequestBatteryOptimization) {
                    bridge.checkAndRequestBatteryOptimization()
                        .then((r) => setNativeHealth(prev => ({ ...prev, batteryOptimizedIgnored: r?.isIgnoring ?? null })))
                        .catch(() => {});
                }
                refreshNativeHealth();
            }).catch(() => {});
        }
    }, [session?.technicianId, session?.session_token, refreshNativeHealth]);

    useEffect(() => {
        if (typeof window === 'undefined' || !isNativeCapacitor()) return undefined;
        let backListener = null;
        let stateListener = null;
        let lastBackPress = 0;

        (async () => {
            try {
                const { App } = await import('@capacitor/app');
                backListener = await App.addListener('backButton', () => {
                    if (window.__partnerBackHandlers && window.__partnerBackHandlers.length > 0) {
                        const fn = window.__partnerBackHandlers[window.__partnerBackHandlers.length - 1];
                        fn();
                        return;
                    }
                    if (selectedMoneyItem) { setSelectedMoneyItem(null); return; }
                    if (showAppHealthModal) { setShowAppHealthModal(false); return; }
                    if (showTopupModal) { setShowTopupModal(false); return; }
                    if (showHelpModal) { setShowHelpModal(false); return; }
                    if (showEmergencyModal) { setShowEmergencyModal(false); return; }
                    if (showNotificationsModal) { setShowNotificationsModal(false); return; }
                    if (showAvailabilityModal) { setShowAvailabilityModal(false); return; }
                    if (showCoverageModal) { setShowCoverageModal(false); return; }
                    if (drawerOpen) { setDrawerOpen(false); return; }
                    if (showWizard) { setShowWizard(false); return; }
                    if (activeTabRef.current !== 'home') {
                        setActiveTab('home');
                        return;
                    }
                    const now = Date.now();
                    if (now - lastBackPress < 2000) {
                        App.exitApp();
                    } else {
                        lastBackPress = now;
                        showToast('Press back again to exit Sorted Partner');
                    }
                });
                stateListener = await App.addListener('appStateChange', ({ isActive }) => {
                    if (isActive) {
                        syncOfflineQueue({ includeFailed: false }).catch(() => {});
                        fetchDashboard();
                        refreshNativeHealth();
                    }
                });
            } catch {}
        })();

        return () => {
            backListener?.remove?.();
            stateListener?.remove?.();
        };
    }, [selectedMoneyItem, showAppHealthModal, showTopupModal, showHelpModal, showEmergencyModal, showNotificationsModal, showAvailabilityModal, showCoverageModal, drawerOpen, showWizard, fetchDashboard, refreshNativeHealth, showToast]);

    // Firebase OTP Send (or Static Login OTP for designated test/training partners without SMS)
    const handleSendOtp = async () => {
        setAuthError('');
        const phone10 = authPhone.replace(/\D/g, '').slice(-10);
        if (phone10.length !== 10) {
            setAuthError('Please enter a valid 10-digit mobile number.');
            return;
        }

        const check = await fetch(`/api/partner/auth?phone=${phone10}`).then(r => r.json()).catch(() => ({}));
        if (check?.blockPartnerLogin) {
            setAuthError(check.error || 'This number belongs to a Company Technician account. Please use /login.');
            return;
        }
        if (check?.isFired) {
            setAuthError('This partner account has been deactivated by Sorted Solutions.');
            return;
        }

        if (check?.exists && check?.usesStaticOtp) {
            const len = Number(check.otpLength || 4);
            resetOtpRefs();
            setAuthMode('login');
            setUsingStaticOtp(true);
            setStaticOtpLength(len);
            setAuthOtpCode('');
            setConfirmOtherDevice(false);
            setAuthOtpSent(true);
            showToast(`Enter your ${len}-digit Partner Login OTP (no SMS sent)`);
            return;
        }

        if (authMode === 'join' && !authName.trim() && !check?.exists) {
            setAuthError('Please enter your full name to join.');
            return;
        }
        if (authMode === 'login' && check?.success && !check?.exists) {
            setAuthError('No partner account found for this mobile number. Tap "New Partner Join" to get started.');
            return;
        }

        setUsingStaticOtp(false);
        setStaticOtpLength(4);
        setAuthBusy(true);
        try {
            resetOtpRefs();
            const confirmation = await sendFirebasePhoneOtp({
                phoneE164: `+91${phone10}`,
                containerId: 'partner-recaptcha-box',
                size: 'invisible',
            });
            confirmationResultRef.current = confirmation;
            setAuthOtpCode('');
            setConfirmOtherDevice(false);
            setAuthOtpSent(true);
            showToast(`OTP sent to +91 ${phone10}`);
        } catch (err) {
            console.error('[Partner OTP Send Error]:', err);
            resetOtpRefs();
            clearRecaptchaSlot(null, 'partner-recaptcha-box');
            setAuthError(err.message || 'Could not send OTP. Please check your mobile number and try again.');
        } finally {
            setAuthBusy(false);
        }
    };

    const handleCompleteAuth = async () => {
        setAuthError('');
        const phone10 = authPhone.replace(/\D/g, '').slice(-10);
        if (phone10.length !== 10) {
            setAuthError('Please enter a valid 10-digit mobile number.');
            return;
        }
        if (usingStaticOtp) {
            if (!authOtpSent || authOtpCode.trim().length !== staticOtpLength) {
                setAuthError(`Please enter your ${staticOtpLength}-digit Partner Login OTP.`);
                return;
            }
        } else {
            if (!authOtpSent || (!verifiedOtpRef.current.verified && !confirmationResultRef.current)) {
                setAuthError('Please request and verify Mobile OTP first.');
                return;
            }
            if (!verifiedOtpRef.current.verified && authOtpCode.trim().length !== 6) {
                setAuthError('Please enter the 6-digit SMS OTP.');
                return;
            }
        }

        setAuthBusy(true);
        try {
            let firebaseUid = (!usingStaticOtp && verifiedOtpRef.current.verified && verifiedOtpRef.current.phone10 === phone10)
                ? verifiedOtpRef.current.firebaseUid
                : null;

            if (!usingStaticOtp && (!verifiedOtpRef.current.verified || verifiedOtpRef.current.phone10 !== phone10)) {
                const cred = await confirmationResultRef.current.confirm(authOtpCode.trim());
                firebaseUid = cred?.user?.uid || null;
                verifiedOtpRef.current = { phone10, firebaseUid, verified: true };
            }

            if (authMode === 'join' && !usingStaticOtp) {
                const res = await fetch('/api/partner/auth', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'register_or_resume',
                        phone: phone10,
                        name: authName.trim(),
                        otpVerified: true,
                        firebaseUid,
                    }),
                });
                const data = await res.json();
                if (!res.ok || !data.success) throw new Error(data.error || 'Could not start onboarding');

                persistSession(data.partner.id, data.sessionToken, data.partner);
                const status = data.partner.onboarding_status;
                if (status === 'draft' || status === 'revision_requested') {
                    setShowWizard(true);
                }
                await fetchDashboard({ technicianId: data.partner.id, session_token: data.sessionToken });
                return;
            }

            // OTP Login Mode (supports both Firebase OTP and server-verified Static Partner Login OTP)
            const res = await fetch('/api/partner/auth', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'login_otp',
                    phone: phone10,
                    firebaseUid,
                    staticOtpCode: usingStaticOtp ? authOtpCode.trim() : undefined,
                    confirm_logout_other_device: confirmOtherDevice,
                }),
            });
            const data = await res.json();
            if (res.status === 409 && data.require_confirmation) {
                setConfirmOtherDevice(true);
                setAuthError(data.message);
                setAuthBusy(false);
                return;
            }
            if (!res.ok || !data.success) throw new Error(data.error || 'Login failed');
            persistSession(data.partner.id, data.sessionToken, data.partner);
            if (['draft', 'revision_requested'].includes(data.partner.onboarding_status)) {
                setShowWizard(true);
            }
            await fetchDashboard({ technicianId: data.partner.id, session_token: data.sessionToken });
        } catch (err) {
            setAuthError(err.message || 'OTP verification failed. Please check the code and try again.');
        } finally {
            setAuthBusy(false);
        }
    };

    const callDashboardAction = async (payload) => {
        if (!session) return null;
        const res = await fetch('/api/partner/dashboard', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-session-token': session.session_token,
            },
            body: JSON.stringify({ technicianId: session.technicianId, ...payload }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
            throw new Error(data.error || 'Action failed');
        }
        return data;
    };

    const handleToggleDayAvailability = async (date, currentStatus) => {
        const nextStatus = currentStatus === 'available' ? 'unavailable' : 'available';
        try {
            await callDashboardAction({ action: 'toggle_availability', date, status: nextStatus });
            showToast(`${formatShortDayLabel(date)} marked ${nextStatus.toUpperCase()}`);
            fetchDashboard();
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const handleAcceptOffer = async (jobId) => {
        setActionBusy(true);
        try {
            await callDashboardAction({ action: 'accept_offer', jobId });
            showToast('Job accepted! Added to New (Scheduled).');
            await fetchDashboard();
            setActiveTab('new');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setActionBusy(false);
        }
    };

    const handleRejectOffer = async (jobId) => {
        setActionBusy(true);
        try {
            await callDashboardAction({ action: 'reject_offer', jobId });
            showToast('Offer declined');
            await fetchDashboard();
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setActionBusy(false);
        }
    };

    const handleSendEmergency = async () => {
        setActionBusy(true);
        try {
            await callDashboardAction({ action: 'trigger_emergency', note: emergencyNote });
            setShowEmergencyModal(false);
            setEmergencyNote('');
            showToast('Emergency SOS sent to Sorted Admin!');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setActionBusy(false);
        }
    };

    const handleRazorpayTopup = async () => {
        const amt = Math.round((Number(topupAmount) || 0) * 100) / 100;
        if (amt < 10) return showToast('Enter at least ₹10 to recharge wallet', 'error');
        setActionBusy(true);
        try {
            const loaded = await loadRazorpayScript();
            if (!loaded || typeof window === 'undefined' || !window.Razorpay) {
                throw new Error('Razorpay checkout failed to load. Check internet connection.');
            }
            const headers = {
                'Content-Type': 'application/json',
                ...(session?.session_token ? { 'x-session-token': session.session_token } : {}),
            };
            const orderRes = await fetch('/api/partner/wallet/topup', {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    action: 'create_order',
                    technicianId: session?.technicianId,
                    amount: amt,
                }),
            });
            const orderData = await orderRes.json();
            if (!orderRes.ok || !orderData.success || !orderData.order) {
                throw new Error(orderData.error || 'Could not start Razorpay recharge');
            }

            const rzp = new window.Razorpay({
                key: orderData.keyId,
                amount: orderData.order.amount,
                currency: 'INR',
                name: 'Sorted Solutions Partner',
                description: `Wallet Recharge ₹${amt}`,
                order_id: orderData.order.id,
                prefill: {
                    name: partner?.name || '',
                    contact: partner?.phone || '',
                    email: partner?.email || '',
                },
                handler: async (resp) => {
                    try {
                        const verifyRes = await fetch('/api/partner/wallet/topup', {
                            method: 'POST',
                            headers,
                            body: JSON.stringify({
                                action: 'verify_topup',
                                technicianId: session?.technicianId,
                                amount: amt,
                                razorpay_order_id: resp.razorpay_order_id,
                                razorpay_payment_id: resp.razorpay_payment_id,
                                razorpay_signature: resp.razorpay_signature,
                            }),
                        });
                        const verifyData = await verifyRes.json();
                        if (!verifyRes.ok || !verifyData.success) {
                            throw new Error(verifyData.error || 'Wallet top-up verification failed');
                        }
                        setShowTopupModal(false);
                        showToast(`Wallet credited ₹${amt.toLocaleString('en-IN')}!`);
                        await fetchDashboard();
                    } catch (err) {
                        showToast(err.message, 'error');
                    }
                },
            });
            rzp.open();
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setActionBusy(false);
        }
    };

    const refreshOfflineStatus = useCallback(() => {
        getPendingOfflineSummary().then(setOfflineSummary).catch(() => {});
    }, []);

    const handleSyncOfflineNow = useCallback(async () => {
        setSyncingOffline(true);
        try {
            await syncOfflineQueue();
            await refreshOfflineStatus();
            showToast('Offline photos & actions synced!');
        } catch {
            await refreshOfflineStatus();
        } finally {
            setSyncingOffline(false);
        }
    }, [refreshOfflineStatus, showToast]);

    useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const onOnline = () => {
            setIsDeviceOnline(true);
            if (session?.technicianId) {
                handleSyncOfflineNow();
                fetchDashboard();
            }
        };
        const onOffline = () => {
            setIsDeviceOnline(false);
        };
        window.addEventListener('online', onOnline);
        window.addEventListener('offline', onOffline);

        let timer = null;
        if (session?.technicianId) {
            refreshOfflineStatus();
            timer = setInterval(refreshOfflineStatus, 15000);
        }
        return () => {
            window.removeEventListener('online', onOnline);
            window.removeEventListener('offline', onOffline);
            if (timer) clearInterval(timer);
        };
    }, [session?.technicianId, refreshOfflineStatus, handleSyncOfflineNow, fetchDashboard]);

    const handleSubmitTopup = async () => {
        setActionBusy(true);
        try {
            await callDashboardAction({
                action: 'wallet_topup_request',
                amount: Number(topupAmount),
                reference: topupRef,
            });
            setShowTopupModal(false);
            setTopupRef('');
            showToast('Recharge request submitted to Admin!');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setActionBusy(false);
        }
    };

    const obStatus = partner?.onboarding_status || 'draft';
    const access = getPartnerAccessState(partner);
    const isApproved = access.eligibleForJobs;
    const isBlockedOrFired = access.gate === 'blocked' || access.gate === 'terminated';
    const tierKey = normalizeTierKey(partner?.partner_tier);
    const tierCfg = resolveTierConfig(settings, tierKey);
    const appCfg = settings?.appFeatures || DEFAULT_PARTNER_SETTINGS.appFeatures;

    const todayJobs = dashboard?.todayJobs || [];
    const newScheduledJobs = dashboard?.newScheduledJobs || [];
    const newOffers = dashboard?.newOffers || [];
    const ongoingJobs = dashboard?.ongoingJobs || [];
    const totalNewJobsCount = newScheduledJobs.length + newOffers.length;
    const targetStats = dashboard?.targetStats || {};
    const moneySummary = dashboard?.moneySummary || {};
    const creditsDisplay = Number(partner?.free_leads_remaining || 0) > 0
        ? `${partner.free_leads_remaining}`
        : `₹${Math.round(Number(partner?.wallet_balance || 0))}`;

    // Combine assigned jobs (Blue markers) and new job requests (Yellow markers) for full-page Home Map
    const homeMapJobs = (() => {
        if (!isApproved) return [];
        const byId = new Map();
        [...newScheduledJobs, ...ongoingJobs, ...todayJobs].forEach(job => {
            if (!job?.id) return;
            const st = job.canonical_status || job.status;
            if (st === 'closed' || st === 'cancelled' || st === 'completed') return;
            if (!byId.has(String(job.id))) {
                byId.set(String(job.id), {
                    ...job,
                    isNewRequest: false,
                    customerName: job.customer_name || job.customer?.name || 'Customer',
                });
            }
        });
        newOffers.forEach(offer => {
            if (!offer?.id) return;
            if (!byId.has(String(offer.id))) {
                byId.set(String(offer.id), {
                    ...offer,
                    isNewRequest: true,
                    customerName: `${offer.appliance || offer.category || 'New Request'}${offer.locality || offer.pincode ? ` · ${offer.locality || offer.pincode}` : ''}`,
                });
            }
        });
        return Array.from(byId.values());
    })();

    // ── RENDER: LOADING ────────────────────────────────────────────────────────
    if (booting) {
        return (
            <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff', color: '#0f172a' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, textAlign: 'center', padding: 16 }}>
                    <Loader2 size={28} className="spin" color="#111827" />
                    <h1 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#0f172a' }}>Sorted Solutions Partner Portal</h1>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>Loading Sorted Partner...</span>
                </div>
            </div>
        );
    }

    // ── RENDER: PRE-AUTH / SELF-ONBOARDING ENTRY ON /partner (OTP-ONLY) ────────
    if (!session || !partner) {
        return (
            <div style={{
                minHeight: '100dvh',
                backgroundColor: '#f8fafc',
                display: 'flex',
                justifyContent: 'center',
                paddingTop: 'env(safe-area-inset-top)',
                paddingBottom: 'env(safe-area-inset-bottom)',
            }}>
                <div style={{
                    width: '100%',
                    maxWidth: 460,
                    backgroundColor: '#ffffff',
                    minHeight: '100dvh',
                    display: 'flex',
                    flexDirection: 'column',
                    boxShadow: '0 0 40px rgba(15,23,42,0.06)',
                }}>
                    <div id="partner-recaptcha-box" style={{ position: 'fixed', bottom: 0, right: 0, pointerEvents: 'none' }} />
                    {/* Warm Header Hero */}
                    <div style={{
                        padding: '28px 20px 22px',
                        background: 'linear-gradient(180deg, #f1f5f9 0%, #ffffff 100%)',
                        borderBottom: '1px solid #e2e8f0',
                    }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999, backgroundColor: '#0f172a', color: '#ffffff', fontSize: 11, fontWeight: 700, letterSpacing: 0.4, marginBottom: 12 }}>
                            SORTED PARTNER PORTAL
                        </div>
                        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#0f172a', lineHeight: 1.25 }}>
                            {settings?.onboarding?.welcomeHeadline || 'Join Sorted Solutions as a Service Partner'}
                        </h1>
                    </div>

                    {/* Switch Join vs Login (OTP Only) */}
                    <div style={{ padding: 20, flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, padding: 4, borderRadius: 12, backgroundColor: '#f1f5f9' }}>
                            <button
                                type="button"
                                onClick={() => { resetOtpRefs(); setAuthMode('join'); setAuthError(''); setAuthOtpSent(false); setAuthOtpCode(''); setConfirmOtherDevice(false); setUsingStaticOtp(false); setStaticOtpLength(4); }}
                                style={{
                                    padding: '10px 8px', borderRadius: 9, border: 'none', fontWeight: 700, fontSize: 13, cursor: 'pointer',
                                    backgroundColor: authMode === 'join' ? '#ffffff' : 'transparent',
                                    color: authMode === 'join' ? '#0f172a' : '#64748b',
                                    boxShadow: authMode === 'join' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                                }}
                            >
                                New Partner Join
                            </button>
                            <button
                                type="button"
                                onClick={() => { resetOtpRefs(); setAuthMode('login'); setAuthError(''); setAuthOtpSent(false); setAuthOtpCode(''); setConfirmOtherDevice(false); setUsingStaticOtp(false); setStaticOtpLength(4); }}
                                style={{
                                    padding: '10px 8px', borderRadius: 9, border: 'none', fontWeight: 700, fontSize: 13, cursor: 'pointer',
                                    backgroundColor: authMode === 'login' ? '#ffffff' : 'transparent',
                                    color: authMode === 'login' ? '#0f172a' : '#64748b',
                                    boxShadow: authMode === 'login' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                                }}
                            >
                                Partner Login
                            </button>
                        </div>

                        {authError && (
                            <div style={{ padding: '10px 12px', borderRadius: 10, backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: 12.5 }}>
                                {authError}
                            </div>
                        )}

                        {authMode === 'join' && (
                            <div>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>Full Name *</label>
                                <input
                                    type="text"
                                    value={authName}
                                    onChange={e => setAuthName(e.target.value)}
                                    disabled={authOtpSent}
                                    placeholder="e.g. Rajesh Sharma"
                                    style={{ width: '100%', padding: '11px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 14, boxSizing: 'border-box', color: '#0f172a', backgroundColor: authOtpSent ? '#f8fafc' : '#ffffff' }}
                                />
                            </div>
                        )}

                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                                Mobile Number *
                            </label>
                            <input
                                type="tel"
                                maxLength={10}
                                value={authPhone}
                                onChange={e => {
                                    const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                                    setAuthPhone(val);
                                    if (authOtpSent) {
                                        resetOtpRefs();
                                        setAuthOtpSent(false);
                                        setAuthOtpCode('');
                                        setConfirmOtherDevice(false);
                                        setUsingStaticOtp(false);
                                        setStaticOtpLength(4);
                                    }
                                }}
                                placeholder="10-digit mobile number"
                                style={{ width: '100%', padding: '11px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 14, boxSizing: 'border-box', color: '#0f172a', backgroundColor: '#ffffff' }}
                            />
                        </div>

                        {authOtpSent && (
                            <div>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#166534', marginBottom: 4 }}>
                                    {usingStaticOtp ? `Enter ${staticOtpLength}-Digit Partner Login OTP *` : 'Enter 6-Digit SMS OTP *'}
                                </label>
                                <input
                                    type="tel"
                                    maxLength={usingStaticOtp ? staticOtpLength : 6}
                                    value={authOtpCode}
                                    onChange={e => setAuthOtpCode(e.target.value.replace(/\D/g, '').slice(0, usingStaticOtp ? staticOtpLength : 6))}
                                    placeholder={usingStaticOtp ? '•'.repeat(staticOtpLength) : '••••••'}
                                    style={{ width: '100%', padding: '12px', borderRadius: 10, border: '1.5px solid #0f172a', fontSize: 18, fontWeight: 800, letterSpacing: 6, textAlign: 'center', boxSizing: 'border-box', color: '#0f172a', backgroundColor: '#ffffff' }}
                                />
                            </div>
                        )}

                        {!authOtpSent ? (
                            <button
                                type="button"
                                onClick={handleSendOtp}
                                disabled={authBusy}
                                style={{
                                    width: '100%', padding: '13px', borderRadius: 12, border: 'none',
                                    backgroundColor: '#111827', color: '#ffffff', fontWeight: 700, fontSize: 13.5, cursor: 'pointer',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, whiteSpace: 'nowrap',
                                }}
                            >
                                {authBusy ? <Loader2 size={16} className="spin" /> : null}
                                <span>{authMode === 'join' ? 'Send OTP & Start Onboarding' : 'Send OTP to Login'} →</span>
                            </button>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                <button
                                    type="button"
                                    onClick={handleCompleteAuth}
                                    disabled={authBusy}
                                    style={{
                                        width: '100%', padding: '13px', borderRadius: 12, border: 'none',
                                        backgroundColor: '#111827', color: '#ffffff', fontWeight: 700, fontSize: 14, cursor: 'pointer',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                                    }}
                                >
                                    {authBusy ? <Loader2 size={16} className="spin" /> : null}
                                    <span>
                                        {authMode === 'join'
                                            ? 'Start Self-Onboarding →'
                                            : confirmOtherDevice
                                            ? 'Confirm Logout Other Device & Enter'
                                            : 'Verify & Enter Partner App →'}
                                    </span>
                                </button>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px' }}>
                                    <button
                                        type="button"
                                        disabled={authBusy}
                                        onClick={() => { resetOtpRefs(); setAuthOtpSent(false); setAuthOtpCode(''); setAuthError(''); setConfirmOtherDevice(false); setUsingStaticOtp(false); setStaticOtpLength(4); }}
                                        style={{ background: 'none', border: 'none', padding: 0, fontSize: 12, fontWeight: 600, color: '#64748b', cursor: 'pointer' }}
                                    >
                                        ← Change Number
                                    </button>
                                    {!usingStaticOtp && (
                                        <button
                                            type="button"
                                            disabled={authBusy}
                                            onClick={handleSendOtp}
                                            style={{ background: 'none', border: 'none', padding: 0, fontSize: 12, fontWeight: 700, color: '#1e3a5f', cursor: 'pointer' }}
                                        >
                                            Resend OTP
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    // ── RENDER: LOGGED IN 5-TAB PARTNER SHELL ──────────────────────────────────
    const LOCKED_TAB_PREVIEW = {
        new: {
            title: 'New Job Offers Locked',
            subtitle: 'Live customer job leads matching your selected service pincodes will appear here once your application & interview are approved.',
        },
        ongoing: {
            title: 'Ongoing Jobs Locked',
            subtitle: 'Track active customer visits, GPS check-in, upfront quotations, repair photos, and invoice collections once your Partner ID is active.',
        },
        target: {
            title: 'Targets & Career Path Locked',
            subtitle: 'Track your First-Time Fix Rate (FTFR), customer ratings, monthly jobs, and tier progression once activated.',
        },
        money: {
            title: 'Money & Wallet Locked',
            subtitle: 'View wallet balance, free lead credits, job earnings, and payout transactions once your Partner ID goes live.',
        },
    };

    const renderAssignedJobCard = (job, badgeOverride = null) => {
        const badge = badgeOverride || getStatusBadgeMeta(job.canonical_status);
        return (
            <div
                key={job.id}
                onClick={() => setActiveJobModal(job)}
                style={{ border: '1px solid #e2e8f0', borderRadius: 14, padding: 14, backgroundColor: '#ffffff', cursor: 'pointer' }}
            >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ padding: '3px 8px', borderRadius: 6, backgroundColor: badge.bg, color: badge.color, fontSize: 11, fontWeight: 700 }}>
                        {badge.label}
                    </span>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b' }}>#{job.job_number}</span>
                </div>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>
                    {job.customer_name || job.customer?.name || 'Customer'}
                </div>
                <div style={{ fontSize: 12.5, color: '#475569', marginTop: 2 }}>
                    {job.appliance || job.category} {job.issue ? `· ${job.issue}` : ''}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, fontSize: 12, color: '#64748b' }}>
                    <span>
                        {job.property?.locality || 'Mumbai'} · {job.scheduled_date || 'Today'} {job.scheduled_time ? `· ${job.scheduled_time}` : ''}
                    </span>
                    <span style={{ color: '#1e3a5f', fontWeight: 700 }}>Open Job →</span>
                </div>
            </div>
        );
    };

    const visibleTabs = [
        { id: 'home', label: 'Home', icon: Home, locked: false },
        { id: 'new', label: 'New', icon: FileText, badge: isApproved ? (totalNewJobsCount || 0) : 0, badgeBg: '#0f172a', locked: !isApproved },
        { id: 'ongoing', label: 'Ongoing', icon: Clock, badge: isApproved ? (ongoingJobs.length || 0) : 0, badgeBg: '#991b1b', locked: !isApproved },
        { id: 'target', label: 'Target', icon: Target, locked: !isApproved },
        { id: 'money', label: 'Money', icon: Wallet, locked: !isApproved },
    ].filter(t => appCfg.enabledTabs?.[t.id] !== false);

    const isHomeFullMap = isApproved && !activeJobModal && activeTab === 'home';

    return (
        <div style={{
            minHeight: '100dvh',
            height: isHomeFullMap ? '100dvh' : undefined,
            backgroundColor: '#f1f5f9',
            display: 'flex',
            justifyContent: 'center',
            overflowX: 'hidden',
            overflowY: isHomeFullMap ? 'hidden' : undefined,
            fontFamily: 'var(--font-outfit, Inter, -apple-system, sans-serif)',
        }}>
            {/* App Frame (native width on phone, clean app frame on desktop) */}
            <div style={{
                width: '100%',
                maxWidth: 480,
                minWidth: 0,
                overflowX: 'hidden',
                overflowY: isHomeFullMap ? 'hidden' : undefined,
                minHeight: '100dvh',
                height: isHomeFullMap ? '100dvh' : undefined,
                backgroundColor: '#ffffff',
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                boxShadow: '0 0 40px rgba(15,23,42,0.08)',
                paddingBottom: isApproved && activeJobModal ? 0 : 'calc(68px + env(safe-area-inset-bottom))',
            }}>
                {/* Toast Notification */}
                {toast && (
                    <div style={{
                        position: 'fixed',
                        top: 16,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        zIndex: 5000,
                        backgroundColor: toast.type === 'error' ? '#dc2626' : '#111827',
                        color: '#ffffff',
                        padding: '10px 16px',
                        borderRadius: 999,
                        fontSize: 12.5,
                        fontWeight: 700,
                        boxShadow: '0 8px 24px rgba(0,0,0,0.22)',
                        maxWidth: '90vw',
                        textAlign: 'center',
                    }}>
                        {toast.msg}
                    </div>
                )}

                {/* Live Offline Connection Banner (cache-first mode active) */}
                {!isDeviceOnline && (
                    <div style={{
                        padding: '8px 14px',
                        backgroundColor: '#0f172a',
                        color: '#f8fafc',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        fontSize: 11.5,
                        fontWeight: 700,
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <WifiOff size={14} color="#fbbf24" style={{ flexShrink: 0 }} />
                            <span>Offline Mode — Viewing cached jobs &amp; rate card</span>
                        </div>
                        <span style={{ fontSize: 10.5, color: '#94a3b8', whiteSpace: 'nowrap' }}>Auto-sync ready</span>
                    </div>
                )}

                {/* Persistent Top-Shell Offline Media Sync Banner (Job Detail shows its own richer banner) */}
                {session?.technicianId && !(isApproved && activeJobModal) && (offlineSummary.photoCount > 0 || offlineSummary.queueCount > 0 || offlineSummary.failedCount > 0 || offlineSummary.lastError) && (
                    <div style={{
                        padding: '9px 14px',
                        paddingTop: 'calc(9px + env(safe-area-inset-top))',
                        backgroundColor: offlineSummary.failedCount > 0 ? '#fef2f2' : '#fef3c7',
                        borderBottom: `1px solid ${offlineSummary.failedCount > 0 ? '#fecaca' : '#fcd34d'}`,
                        color: offlineSummary.failedCount > 0 ? '#991b1b' : '#92400e',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        fontSize: 12,
                        fontWeight: 700,
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                            <WifiOff size={15} style={{ flexShrink: 0 }} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {syncingOffline
                                    ? `Syncing ${offlineSummary.photoCount} offline photo(s)...`
                                    : offlineSummary.failedCount > 0 && offlineSummary.lastError
                                    ? offlineSummary.lastError
                                    : `${offlineSummary.photoCount} offline photo(s) queued${offlineSummary.queueCount > 0 ? ` · ${offlineSummary.queueCount} action(s)` : ''}`}
                            </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                            {offlineSummary.failedCount > 0 && (
                                <button
                                    type="button"
                                    onClick={() => { discardFailedOfflineItems(); refreshOfflineStatus(); }}
                                    style={{
                                        padding: '4px 9px',
                                        borderRadius: 8,
                                        border: '1px solid #fca5a5',
                                        backgroundColor: '#ffffff',
                                        color: '#991b1b',
                                        fontSize: 11,
                                        fontWeight: 800,
                                        cursor: 'pointer',
                                    }}
                                >
                                    Dismiss
                                </button>
                            )}
                            <button
                                type="button"
                                disabled={syncingOffline}
                                onClick={handleSyncOfflineNow}
                                style={{
                                    padding: '4px 10px',
                                    borderRadius: 8,
                                    border: `1px solid ${offlineSummary.failedCount > 0 ? '#b91c1c' : '#d97706'}`,
                                    backgroundColor: '#ffffff',
                                    color: offlineSummary.failedCount > 0 ? '#991b1b' : '#92400e',
                                    fontSize: 11,
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                    flexShrink: 0,
                                }}
                            >
                                {syncingOffline ? 'Syncing...' : 'Sync Now'}
                            </button>
                        </div>
                    </div>
                )}

                {isApproved && activeJobModal ? (
                    <PartnerJobDetail
                        key={activeJobModal.id}
                        job={activeJobModal}
                        partner={partner}
                        sessionToken={session?.session_token}
                        onClose={() => {
                            pendingDeepLinkJobIdRef.current = null;
                            setActiveJobModal(null);
                            fetchDashboard();
                        }}
                        onJobUpdate={() => fetchDashboard()}
                    />
                ) : (
                    <>
                {/* ═══════════════ HOMEPAGE: FULL-PAGE LIVE MAP (OR ONBOARDING/RESTRICTED GATE) ═══════════════ */}
                {activeTab === 'home' && (() => {
                    const renderTopHeaderControls = (floatingOverMap = false) => (
                        <div style={floatingOverMap ? {
                            position: 'absolute',
                            top: 'calc(12px + env(safe-area-inset-top))',
                            left: 12,
                            right: 12,
                            zIndex: 1010,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            pointerEvents: 'none',
                        } : {
                            backgroundColor: '#ffffff',
                            borderBottom: '1px solid #e2e8f0',
                            paddingTop: 'calc(12px + env(safe-area-inset-top))',
                            paddingLeft: 14,
                            paddingRight: 14,
                            paddingBottom: 12,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                        }}>
                            <button
                                type="button"
                                onClick={() => setDrawerOpen(true)}
                                aria-label="Open menu"
                                style={{
                                    pointerEvents: 'auto',
                                    width: 38,
                                    height: 38,
                                    borderRadius: 12,
                                    backgroundColor: floatingOverMap ? 'rgba(255, 255, 255, 0.95)' : '#ffffff',
                                    backdropFilter: floatingOverMap ? 'blur(8px)' : undefined,
                                    border: '1px solid #e2e8f0',
                                    boxShadow: floatingOverMap ? '0 4px 14px rgba(15, 23, 42, 0.16)' : 'none',
                                    cursor: 'pointer',
                                    color: '#111827',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}
                            >
                                <Menu size={20} strokeWidth={2.2} />
                            </button>

                            <div style={{ pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
                                {isApproved && appCfg.showCoinsBadge !== false && (
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('money')}
                                        aria-label="Open Money and Wallet"
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 5,
                                            padding: '6px 11px',
                                            borderRadius: 999,
                                            backgroundColor: floatingOverMap ? 'rgba(255, 255, 255, 0.95)' : '#ffffff',
                                            backdropFilter: floatingOverMap ? 'blur(8px)' : undefined,
                                            border: '1px solid #e2e8f0',
                                            boxShadow: floatingOverMap ? '0 4px 14px rgba(15, 23, 42, 0.16)' : 'none',
                                            color: '#0f172a',
                                            fontSize: 12.5,
                                            fontWeight: 800,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <Wallet size={14} color="#0f172a" />
                                        <span>{creditsDisplay}</span>
                                    </button>
                                )}

                                <button
                                    type="button"
                                    onClick={() => setShowNotificationsModal(true)}
                                    aria-label="Notifications"
                                    style={{
                                        position: 'relative',
                                        width: 36,
                                        height: 36,
                                        borderRadius: '50%',
                                        backgroundColor: floatingOverMap ? 'rgba(255, 255, 255, 0.95)' : '#ffffff',
                                        backdropFilter: floatingOverMap ? 'blur(8px)' : undefined,
                                        border: '1px solid #e2e8f0',
                                        boxShadow: floatingOverMap ? '0 4px 14px rgba(15, 23, 42, 0.16)' : 'none',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: '#111827',
                                        cursor: 'pointer',
                                    }}
                                >
                                    <Bell size={16} />
                                    {(dashboard?.unreadNotifications || 0) > 0 && (
                                        <span style={{
                                            position: 'absolute',
                                            top: -3,
                                            right: -3,
                                            minWidth: 16,
                                            height: 16,
                                            borderRadius: 999,
                                            backgroundColor: '#0f172a',
                                            color: '#ffffff',
                                            fontSize: 10,
                                            fontWeight: 800,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            padding: '0 4px',
                                        }}>
                                            {dashboard.unreadNotifications}
                                        </span>
                                    )}
                                </button>

                                {isApproved && appCfg.showEmergencyButton !== false && (
                                    <button
                                        type="button"
                                        onClick={() => setShowEmergencyModal(true)}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 4,
                                            padding: '7px 11px',
                                            borderRadius: 999,
                                            backgroundColor: floatingOverMap ? 'rgba(255, 255, 255, 0.95)' : '#ffffff',
                                            backdropFilter: floatingOverMap ? 'blur(8px)' : undefined,
                                            border: '1px solid #cbd5e1',
                                            boxShadow: floatingOverMap ? '0 4px 14px rgba(15, 23, 42, 0.16)' : 'none',
                                            color: '#111827',
                                            fontSize: 12,
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <span>Emergency</span>
                                        <AlertTriangle size={13} color="#991b1b" />
                                    </button>
                                )}
                            </div>
                        </div>
                    );

                    if (isApproved) {
                        return (
                            <div style={{ flex: 1, minHeight: 0, position: 'relative', width: '100%' }}>
                                {renderTopHeaderControls(true)}
                                <PartnerHomeMapView
                                    jobs={homeMapJobs}
                                    fullHeight
                                    colorScheme="partner"
                                    topControlsOffset={64}
                                    onJobClick={(clickedJob) => {
                                        if (clickedJob?.isNewRequest) {
                                            setActiveTab('new');
                                        } else {
                                            setActiveJobModal(clickedJob);
                                        }
                                    }}
                                />
                            </div>
                        );
                    }

                    return (
                    <>
                        {renderTopHeaderControls(false)}

                        {/* ── BLOCKED / TERMINATED ACCOUNT CARD ── */}
                        {isBlockedOrFired && (
                            <div style={{ padding: '16px 16px 18px' }}>
                                <div style={{
                                    borderRadius: 16,
                                    padding: 18,
                                    border: '1.5px solid #fca5a5',
                                    backgroundColor: '#fef2f2',
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                                        <div style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#dc2626', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                            <Ban size={20} />
                                        </div>
                                        <div>
                                            <div style={{ fontSize: 11, fontWeight: 800, color: '#b91c1c', textTransform: 'uppercase', letterSpacing: 0.4 }}>
                                                Account Restricted
                                            </div>
                                            <div style={{ fontSize: 16.5, fontWeight: 800, color: '#0f172a' }}>
                                                {access.title}
                                            </div>
                                        </div>
                                    </div>
                                    <div style={{ padding: '10px 12px', borderRadius: 10, backgroundColor: '#ffffff', border: '1px solid #fecaca', fontSize: 13, color: '#7f1d1d', lineHeight: 1.5 }}>
                                        <strong>Reason:</strong> {access.subtitle}
                                        {access.notes && (
                                            <div style={{ marginTop: 6, color: '#475569', fontSize: 12 }}>
                                                {access.notes}
                                            </div>
                                        )}
                                    </div>
                                    <p style={{ margin: '10px 0 12px', fontSize: 12, color: '#64748b', lineHeight: 1.5 }}>
                                        Job offers, today’s schedule, and availability updates are disabled while your Partner ID is blocked.
                                    </p>
                                    <div style={{ display: 'flex', gap: 8 }}>
                                        <button
                                            type="button"
                                            onClick={() => fetchDashboard()}
                                            style={{ flex: 1, padding: '10px 12px', borderRadius: 10, border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#0f172a', fontWeight: 700, fontSize: 12.5, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                                        >
                                            <RefreshCw size={14} /> Refresh Status
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setShowHelpModal(true)}
                                            style={{ flex: 1, padding: '10px 12px', borderRadius: 10, border: 'none', backgroundColor: '#111827', color: '#ffffff', fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}
                                        >
                                            Contact Support
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* ── APPROVED BUT MARKED INACTIVE CARD ── */}
                        {access.gate === 'inactive' && (
                            <div style={{ padding: '16px 16px 18px' }}>
                                <div style={{
                                    borderRadius: 16,
                                    padding: 18,
                                    border: '1.5px solid #cbd5e1',
                                    backgroundColor: '#f8fafc',
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                                        <div style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#334155', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                            <PauseCircle size={20} />
                                        </div>
                                        <div>
                                            <div style={{ fontSize: 11, fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.4 }}>
                                                Onboarding Approved · Standby
                                            </div>
                                            <div style={{ fontSize: 16.5, fontWeight: 800, color: '#0f172a' }}>
                                                {access.title}
                                            </div>
                                        </div>
                                    </div>
                                    <p style={{ margin: '0 0 12px', fontSize: 13, color: '#475569', lineHeight: 1.5 }}>
                                        {access.subtitle}
                                    </p>
                                    <div style={{ display: 'flex', gap: 8 }}>
                                        <button
                                            type="button"
                                            onClick={() => fetchDashboard()}
                                            style={{ flex: 1, padding: '10px 12px', borderRadius: 10, border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#0f172a', fontWeight: 700, fontSize: 12.5, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                                        >
                                            <RefreshCw size={14} /> Refresh Status
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setShowHelpModal(true)}
                                            style={{ flex: 1, padding: '10px 12px', borderRadius: 10, border: 'none', backgroundColor: '#111827', color: '#ffffff', fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}
                                        >
                                            Request Activation
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* ── SELF-ONBOARDING BLOCK RIGHT ON HOMEPAGE (ONLY WHILE NOT APPROVED & ACTIVE) ── */}
                        {!isBlockedOrFired && access.gate !== 'inactive' && (showWizard || obStatus !== 'approved') && (
                            <div style={{ padding: '16px 16px 14px' }}>
                                {showWizard ? (
                                    <PartnerOnboardingWizard
                                        partner={partner}
                                        sessionToken={session.session_token}
                                        settings={settings}
                                        appliancesCatalog={appliancesCatalog}
                                        onSaved={(updated) => setPartner(updated)}
                                        onCompleted={(updated) => {
                                            setPartner(updated);
                                            setShowWizard(false);
                                            fetchDashboard();
                                            showToast('Application submitted! We will call you shortly for your interview and further process.');
                                        }}
                                        onClose={() => setShowWizard(false)}
                                    />
                                ) : (
                                    <div style={{
                                        borderRadius: 16,
                                        padding: 16,
                                        border: `1.5px solid ${
                                            obStatus === 'submitted' ? '#93c5fd'
                                            : obStatus === 'rejected' ? '#fca5a5'
                                            : '#fcd34d'
                                        }`,
                                        background: obStatus === 'submitted'
                                            ? '#eff6ff'
                                            : obStatus === 'rejected'
                                            ? '#fef2f2'
                                            : 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
                                    }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                                            <div>
                                                <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 0.4, color: obStatus === 'submitted' ? '#1d4ed8' : obStatus === 'rejected' ? '#b91c1c' : '#b45309' }}>
                                                    {obStatus === 'submitted'
                                                        ? 'Application Submitted · Interview Stage'
                                                        : obStatus === 'revision_requested'
                                                        ? 'Revision Requested by Admin'
                                                        : obStatus === 'rejected'
                                                        ? 'Application Declined'
                                                        : `Self-Onboarding · Step ${Math.min(Number(partner.onboarding_step || 1), 3)} of 3`}
                                                </div>
                                                <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', marginTop: 3 }}>
                                                    {obStatus === 'submitted'
                                                        ? 'We Will Call You for Interview & Further Process'
                                                        : obStatus === 'rejected'
                                                        ? 'Contact Sorted Partner Support'
                                                        : 'Finish Your Partner Onboarding'}
                                                </div>
                                            </div>
                                        </div>

                                        {obStatus === 'submitted' && (
                                            <div style={{ marginTop: 10, padding: '10px 12px', borderRadius: 10, backgroundColor: '#ffffff', border: '1px solid #bfdbfe', fontSize: 12.5, color: '#1e3a8a', lineHeight: 1.5 }}>
                                                Thank you for submitting your profile, appliance experience, and work pincodes! Our team will review your details and <strong>call you for an interview</strong>. Your onboarding agreement signing will be completed after interview approval.
                                            </div>
                                        )}

                                        {partner.onboarding_review_notes && (
                                            <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 8, backgroundColor: '#ffffff', fontSize: 12, color: '#991b1b' }}>
                                                <strong>Note:</strong> {partner.onboarding_review_notes}
                                            </div>
                                        )}

                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 10, fontSize: 11.5, color: '#475569' }}>
                                            <span>Appliances: <strong>{(partner.skills || []).length}</strong></span>
                                            <span>•</span>
                                            <span>Pincodes: <strong>{(partner.service_pincodes || []).length}</strong></span>
                                            <span>•</span>
                                            <span>
                                                Exp: <strong>
                                                    {partner.onboarding_data?.experienceType === 'fresher'
                                                        ? 'Fresher'
                                                        : `${partner.years_experience ?? 0} yrs`}
                                                </strong>
                                            </span>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => setShowWizard(true)}
                                            style={{
                                                marginTop: 12,
                                                width: '100%',
                                                padding: '11px 14px',
                                                borderRadius: 11,
                                                border: 'none',
                                                backgroundColor: '#111827',
                                                color: '#ffffff',
                                                fontWeight: 700,
                                                fontSize: 13.5,
                                                cursor: 'pointer',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                gap: 6,
                                            }}
                                        >
                                            <span>
                                                {obStatus === 'submitted' ? 'Review / Edit Submitted Details' : 'Continue Onboarding →'}
                                            </span>
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                    );
                })()}

                {/* ═══════════════ NEW JOBS (SCHEDULED & OPEN LEADS) TAB ═══════════════ */}
                {isApproved && activeTab === 'new' && (
                    <div style={{ padding: '16px', paddingTop: 'calc(16px + env(safe-area-inset-top))' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                            <div>
                                <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#0f172a' }}>
                                    New Jobs ({totalNewJobsCount})
                                </h2>
                                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                                    {tierCfg.label} · {Number(partner.free_leads_remaining || 0) > 0
                                        ? `${partner.free_leads_remaining} free leads remaining`
                                        : Number(tierCfg.leadFee || 0) > 0
                                        ? `₹${tierCfg.leadFee} per lead`
                                        : 'Company Paid Leads'}
                                </p>
                            </div>
                            <button type="button" onClick={() => fetchDashboard()} style={{ padding: 8, borderRadius: 10, border: '1px solid #e2e8f0', backgroundColor: '#ffffff', cursor: 'pointer', color: '#334155' }}>
                                <RefreshCw size={16} />
                            </button>
                        </div>

                        {newScheduledJobs.length === 0 && newOffers.length === 0 ? (
                            <div style={{ padding: 36, textAlign: 'center', color: '#64748b', border: '1px dashed #cbd5e1', borderRadius: 14 }}>
                                <Briefcase size={32} style={{ opacity: 0.4, marginBottom: 8 }} />
                                <div style={{ fontWeight: 700, fontSize: 14, color: '#0f172a' }}>No new jobs right now</div>
                                <div style={{ fontSize: 12, marginTop: 4 }}>Scheduled visits and nearby open job offers will appear here.</div>
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                                {newScheduledJobs.length > 0 && (
                                    <div>
                                        <div style={{ fontSize: 11.5, fontWeight: 800, color: '#1e3a5f', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 }}>
                                            New (Scheduled) · {newScheduledJobs.length}
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                            {newScheduledJobs.map(job => renderAssignedJobCard(job, { label: 'New (Scheduled)', bg: '#f1f5f9', color: '#1e3a5f' }))}
                                        </div>
                                    </div>
                                )}

                                {newOffers.length > 0 && (
                                    <div>
                                        <div style={{ fontSize: 11.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 }}>
                                            Open Job Offers · {newOffers.length}
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                            {newOffers.map(offer => {
                                                const minsLeft = offer.offer_expires_at
                                                    ? Math.max(0, Math.ceil((new Date(offer.offer_expires_at).getTime() - Date.now()) / 60000))
                                                    : null;
                                                return (
                                                <div key={offer.id} style={{ border: offer.exclusiveOffer ? '2px solid #2563eb' : '1px solid #e2e8f0', borderRadius: 14, padding: 14, backgroundColor: '#ffffff' }}>
                                                    {offer.exclusiveOffer && (
                                                        <div style={{ marginBottom: 8, padding: '6px 10px', borderRadius: 8, backgroundColor: '#eff6ff', color: '#1d4ed8', fontSize: 11.5, fontWeight: 800, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                            <span>EXCLUSIVE DISPATCH · RANK #{offer.rankOrder || 1}</span>
                                                            <span>{minsLeft !== null ? `${minsLeft} min(s) left` : 'Accept Now'}</span>
                                                        </div>
                                                    )}
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                                        <span style={{
                                                            padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700,
                                                            backgroundColor: '#f1f5f9',
                                                            color: offer.matchesZone ? '#1e3a5f' : '#475569',
                                                        }}>
                                                            {offer.matchesZone ? 'In Your Pincode Zone' : 'Nearby Zone'} {offer.pincode ? `· ${offer.pincode}` : ''}
                                                        </span>
                                                        <span style={{ fontSize: 11.5, fontWeight: 800, color: offer.usesFreeLead || offer.leadFee === 0 ? '#166534' : '#854d0e' }}>
                                                            {offer.usesFreeLead ? 'FREE (1 Free Lead)' : offer.leadFee > 0 ? `Lead Fee: ₹${offer.leadFee}` : 'Company Paid Lead'}
                                                        </span>
                                                    </div>
                                                    <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>
                                                        {offer.appliance || offer.category} {offer.brand ? `· ${offer.brand}` : ''}
                                                    </div>
                                                    <div style={{ fontSize: 12.5, color: '#475569', marginTop: 2 }}>
                                                        {offer.issue || offer.description || 'Diagnostic & Service Visit'}
                                                    </div>
                                                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 6, display: 'flex', gap: 10 }}>
                                                        <span>{offer.property?.locality || 'Mumbai'}</span>
                                                        <span>•</span>
                                                        <span>{offer.scheduled_date || 'Today'} {offer.scheduled_time || ''}</span>
                                                    </div>
                                                    <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRejectOffer(offer.id)}
                                                            disabled={actionBusy}
                                                            style={{ flex: 1, padding: '10px', borderRadius: 10, border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#475569', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
                                                        >
                                                            Decline
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleAcceptOffer(offer.id)}
                                                            disabled={actionBusy}
                                                            style={{ flex: 2, padding: '10px', borderRadius: 10, border: 'none', backgroundColor: '#111827', color: '#ffffff', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
                                                        >
                                                            Accept Job
                                                        </button>
                                                    </div>
                                                </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* ═══════════════ ONGOING JOBS TAB ═══════════════ */}
                {isApproved && activeTab === 'ongoing' && (
                    <div style={{ padding: '16px', paddingTop: 'calc(16px + env(safe-area-inset-top))' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                            <div>
                                <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#0f172a' }}>
                                    Ongoing Jobs ({ongoingJobs.length})
                                </h2>
                                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                                    Active jobs in progress, diagnosis, quoting, or awaiting parts
                                </p>
                            </div>
                            <button type="button" onClick={() => fetchDashboard()} style={{ padding: 8, borderRadius: 10, border: '1px solid #e2e8f0', backgroundColor: '#ffffff', cursor: 'pointer', color: '#334155' }}>
                                <RefreshCw size={16} />
                            </button>
                        </div>

                        {ongoingJobs.length === 0 ? (
                            <div style={{ padding: 36, textAlign: 'center', color: '#64748b', border: '1px dashed #cbd5e1', borderRadius: 14 }}>
                                <Clock size={32} style={{ opacity: 0.4, marginBottom: 8 }} />
                                <div style={{ fontWeight: 700, fontSize: 14, color: '#0f172a' }}>No ongoing jobs right now</div>
                                <div style={{ fontSize: 12, marginTop: 4 }}>Scheduled visits are in the New tab until you start work.</div>
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                {ongoingJobs.map(job => renderAssignedJobCard(job))}
                            </div>
                        )}
                    </div>
                )}

                {/* ═══════════════ TARGET & CAREER LADDER TAB ═══════════════ */}
                {isApproved && activeTab === 'target' && (
                    <div style={{ padding: '16px', paddingTop: 'calc(16px + env(safe-area-inset-top))', display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div>
                            <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#0f172a' }}>Targets & Career Path</h2>
                            <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>Track your tier progression: L1 Flex → L2 Growth → L3 Core</p>
                        </div>

                        {/* Current Tier Card */}
                        <div style={{ padding: 16, borderRadius: 16, backgroundColor: '#0f172a', color: '#ffffff' }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                                Current Partner Level {tierCfg.level || 1}
                            </div>
                            <div style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>{tierCfg.label}</div>
                            <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 4 }}>{tierCfg.tagline}</div>

                            {tierKey === 'freelance' && (
                                <div style={{ marginTop: 14, padding: 10, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.08)' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 5 }}>
                                        <span>Progress to L2 Growth Milestone</span>
                                        <strong>{targetStats.jobsCompletedTotal || 0} / {tierCfg.minJobsToPromote || 25} jobs</strong>
                                    </div>
                                    <div style={{ height: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
                                        <div style={{ width: `${Math.min(100, Math.round(((targetStats.jobsCompletedTotal || 0) / (tierCfg.minJobsToPromote || 25)) * 100))}%`, height: '100%', backgroundColor: '#ffffff' }} />
                                    </div>
                                </div>
                            )}
                            {tierKey === 'hybrid' && (
                                <div style={{ marginTop: 14, padding: 10, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.08)' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 5 }}>
                                        <span>Monthly ₹{Number(tierCfg.basicSalary || 15000).toLocaleString('en-IN')} Salary Target</span>
                                        <strong>{targetStats.jobsCompletedMonth || 0} / {targetStats.hybridGoalJobs || 50} jobs</strong>
                                    </div>
                                    <div style={{ height: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
                                        <div style={{ width: `${Math.min(100, Math.round(((targetStats.jobsCompletedMonth || 0) / (targetStats.hybridGoalJobs || 50)) * 100))}%`, height: '100%', backgroundColor: '#ffffff' }} />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Live KPIs Grid */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                            <div style={{ padding: 14, borderRadius: 14, border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
                                <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>First-Time Fix (FTFR)</div>
                                <div style={{ fontSize: 22, fontWeight: 800, color: '#166534', marginTop: 4 }}>{targetStats.ftfrPercent ?? 100}%</div>
                            </div>
                            <div style={{ padding: 14, borderRadius: 14, border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
                                <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>Avg Rating</div>
                                <div style={{ fontSize: 22, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>{targetStats.avgRating ?? 5.0} ★</div>
                            </div>
                            <div style={{ padding: 14, borderRadius: 14, border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
                                <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>Job Earnings Share</div>
                                <div style={{ fontSize: 20, fontWeight: 800, color: '#1e3a5f', marginTop: 4 }}>
                                    Up to {targetStats.jobSharePercent ?? tierCfg.jobSharePercent ?? 70}%
                                </div>
                            </div>
                            <div style={{ padding: 14, borderRadius: 14, border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
                                <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>Fixed Basic Pay</div>
                                <div style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', marginTop: 5 }}>
                                    {Number(tierCfg.basicSalary || 0) > 0 ? `₹${Number(tierCfg.basicSalary).toLocaleString('en-IN')}/mo` : 'No Salary'}
                                </div>
                            </div>
                            <div style={{ padding: 14, borderRadius: 14, border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
                                <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>Jobs Closed (Month)</div>
                                <div style={{ fontSize: 22, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>{targetStats.jobsCompletedMonth || 0}</div>
                            </div>
                            <div style={{ padding: 14, borderRadius: 14, border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
                                <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>Incentive Cap</div>
                                <div style={{ fontSize: 18, fontWeight: 800, color: '#334155', marginTop: 5 }}>
                                    {Number(tierCfg.incentiveCap || 0) > 0 ? `₹${Number(tierCfg.incentiveCap).toLocaleString('en-IN')}/mo` : 'Growth / Core'}
                                </div>
                            </div>
                        </div>

                        {/* Partner Tier Benefits Comparison */}
                        <div style={{ border: '1px solid #e2e8f0', borderRadius: 14, padding: 14, backgroundColor: '#ffffff' }}>
                            <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', marginBottom: 10 }}>Partner Tier Benefits Comparison</div>
                            {TIER_ORDER.map(k => {
                                const t = resolveTierConfig(settings, k);
                                const active = k === tierKey;
                                const jobShareVal = t.jobSharePercent ?? 0;
                                return (
                                    <div key={k} style={{ padding: '12px', borderRadius: 12, border: `1.5px solid ${active ? '#111827' : '#e2e8f0'}`, backgroundColor: active ? '#f8fafc' : '#ffffff', marginBottom: 10 }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                            <strong style={{ fontSize: 14, color: '#0f172a' }}>L{t.level}. {t.label}</strong>
                                            {active && <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 7px', borderRadius: 999, backgroundColor: '#111827', color: '#ffffff' }}>YOU ARE HERE</span>}
                                        </div>
                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 11.5, color: '#334155', marginBottom: 6 }}>
                                            <div>
                                                <span style={{ color: '#64748b' }}>Job Earnings:</span>{' '}
                                                <strong>Up to {jobShareVal}%</strong>
                                            </div>
                                            <div>
                                                <span style={{ color: '#64748b' }}>Fixed Pay:</span>{' '}
                                                <strong>{Number(t.basicSalary || 0) > 0 ? `Starting ₹${Number(t.basicSalary).toLocaleString('en-IN')}/mo` : 'No Salary'}</strong>
                                            </div>
                                            <div>
                                                <span style={{ color: '#64748b' }}>Incentives:</span>{' '}
                                                <strong>{Number(t.incentiveCap || 0) > 0 ? `Up to ₹${Number(t.incentiveCap).toLocaleString('en-IN')}/mo` : 'Not Eligible'}</strong>
                                            </div>
                                            <div>
                                                <span style={{ color: '#64748b' }}>Leads (Call):</span>{' '}
                                                <strong>
                                                    {Number(t.leadFee || 0) > 0
                                                        ? `₹${t.leadFee}/lead${t.freeLeadsIncluded ? ` (${t.freeLeadsIncluded} free)` : ''}`
                                                        : 'Company Paid'}
                                                </strong>
                                            </div>
                                            <div>
                                                <span style={{ color: '#64748b' }}>Onboarding:</span>{' '}
                                                <strong>{Number(t.onboardingFee || 0) > 0 ? `₹${Number(t.onboardingFee).toLocaleString('en-IN')} Fee` : (t.onboardingRule || 'Performance Based')}</strong>
                                            </div>
                                            <div>
                                                <span style={{ color: '#64748b' }}>Wallet:</span>{' '}
                                                <strong>{Number(t.minWalletBalance || 0) > 0 ? `Min ₹${Number(t.minWalletBalance).toLocaleString('en-IN')}` : 'No Wallet'}</strong>
                                            </div>
                                        </div>
                                        <div style={{ fontSize: 11, color: '#64748b', lineHeight: 1.5, borderTop: '1px dashed #e2e8f0', paddingTop: 6 }}>
                                            Uniform: <strong>{t.tshirtPolicy === 'compulsory' ? 'T-shirt Compulsory' : 'T-shirt Optional'}</strong> · Toolkit: <strong>{t.toolkitPolicy === 'company' ? 'Company Provided' : 'Own Toolkit'}</strong> · Parts: <strong>{t.sparePartsPolicy === 'company' ? 'Company Provides' : 'Partner Sources'}</strong> · Travel: <strong>{t.travelPaidBy === 'company' ? 'Paid by Company' : 'Paid by Partner'}</strong> · Locations: <strong>{t.locationsControl === 'company' ? 'By Company' : 'By Partner'}</strong> · Hours: <strong>{t.workingHours}</strong>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* ═══════════════ MONEY / WALLET TAB ═══════════════ */}
                {isApproved && activeTab === 'money' && (
                    <div style={{ padding: '16px', paddingTop: 'calc(16px + env(safe-area-inset-top))', display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                                <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#0f172a' }}>Money & Wallet</h2>
                                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                                    {tierCfg.label} · Job Share up to {tierCfg.jobSharePercent ?? 70}% {Number(tierCfg.basicSalary || 0) > 0 ? `· ₹${Number(tierCfg.basicSalary).toLocaleString('en-IN')}/mo Base` : ''}
                                </p>
                            </div>
                            <button type="button" onClick={() => setShowTopupModal(true)} style={{ padding: '8px 14px', borderRadius: 10, border: 'none', backgroundColor: '#111827', color: '#ffffff', fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}>
                                + Recharge Wallet
                            </button>
                        </div>

                        <div style={{ padding: 16, borderRadius: 16, background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', color: '#ffffff' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <div>
                                    <div style={{ fontSize: 11.5, color: '#94a3b8', fontWeight: 600 }}>Wallet Balance</div>
                                    <div style={{ fontSize: 28, fontWeight: 800, marginTop: 2, color: Number(moneySummary.walletBalance ?? partner.wallet_balance ?? 0) < 0 ? '#fca5a5' : '#ffffff' }}>
                                        ₹{Number(moneySummary.walletBalance ?? partner.wallet_balance ?? 0).toLocaleString('en-IN')}
                                    </div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                    <div style={{ fontSize: 11.5, color: '#94a3b8', fontWeight: 600 }}>Free Leads Left</div>
                                    <div style={{ fontSize: 22, fontWeight: 800, color: '#f8fafc' }}>
                                        {moneySummary.freeLeadsRemaining ?? partner.free_leads_remaining ?? 0}
                                    </div>
                                </div>
                            </div>
                            <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.16)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, fontSize: 11.5, color: '#cbd5e1' }}>
                                <span>{Number(tierCfg.minWalletBalance || 0) > 0 ? `Min Wallet: ₹${tierCfg.minWalletBalance}` : 'No Wallet Required'}</span>
                                <span>{Number(tierCfg.leadFee || 0) > 0 ? `Lead: ₹${tierCfg.leadFee}` : 'Company Paid Leads'}</span>
                                <span>Payout Day: <strong style={{ textTransform: 'capitalize', color: '#fff' }}>{moneySummary.weeklySettlementDay || 'tuesday'}</strong></span>
                                <span>Monthly Billed: ₹{Number(targetStats.monthRevenue || 0).toLocaleString('en-IN')}</span>
                            </div>
                        </div>

                        {moneySummary.belowNegativeLimit && (
                            <div style={{ padding: '12px 14px', borderRadius: 12, backgroundColor: '#fef2f2', border: '1px solid #fecaca', display: 'flex', alignItems: 'flex-start', gap: 10, color: '#991b1b' }}>
                                <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                                <div style={{ fontSize: 12.5 }}>
                                    <strong>Wallet Limit Reached ({moneySummary.maxNegativeWalletBalance ?? -1000}):</strong> Your cash collections / deductions took your wallet below the allowed negative limit. New job offers are paused until you recharge or settle with Sorted Accounts.
                                </div>
                            </div>
                        )}

                        {(moneySummary.settlementBatches || []).length > 0 && (
                            <div style={{ border: '1px solid #e2e8f0', borderRadius: 14, padding: 14, backgroundColor: '#ffffff' }}>
                                <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', marginBottom: 10 }}>Weekly Settlement Payouts</div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    {moneySummary.settlementBatches.map(b => (
                                        <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 8, borderBottom: '1px solid #f1f5f9' }}>
                                            <div>
                                                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>{b.week_start} → {b.week_end} ({b.job_count} jobs)</div>
                                                <div style={{ fontSize: 11, color: '#64748b' }}>Share: ₹{b.partner_share_earned} · Cash Ded: ₹{b.cash_collected_deducted}{b.payment_reference ? ` · Ref: ${b.payment_reference}` : ''}</div>
                                            </div>
                                            <div style={{ textAlign: 'right' }}>
                                                <div style={{ fontSize: 13, fontWeight: 800, color: '#047857' }}>₹{Number(b.net_payout_amount || 0).toLocaleString('en-IN')}</div>
                                                <div style={{ fontSize: 10.5, textTransform: 'uppercase', color: '#047857', fontWeight: 700 }}>{b.status}</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Collected Job Payments — click to view Cash Wallet Impact / Online Settlement */}
                        <div style={{ border: '1px solid #e2e8f0', borderRadius: 14, padding: 14, backgroundColor: '#ffffff' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                                <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a' }}>Collected Job Payments</div>
                                <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Tap for settlement info</span>
                            </div>
                            {(moneySummary.collectedPayments || []).length === 0 ? (
                                <div style={{ fontSize: 12.5, color: '#64748b', padding: '10px 0' }}>
                                    No collected job payments yet. Payments recorded on jobs appear here with Wallet Impact &amp; Settlement details.
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    {(moneySummary.collectedPayments || []).map(p => (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onClick={() => setSelectedMoneyItem({ kind: 'payment', payment: p })}
                                            style={{
                                                width: '100%',
                                                textAlign: 'left',
                                                background: '#f8fafc',
                                                border: '1px solid #e2e8f0',
                                                borderRadius: 11,
                                                padding: '10px 12px',
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                gap: 10,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            <div style={{ minWidth: 0 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                                    <span style={{ fontSize: 12.5, fontWeight: 800, color: '#0f172a' }}>
                                                        #{p.job_number || 'JOB'} · {p.customer_name}
                                                    </span>
                                                    <span style={{
                                                        fontSize: 10,
                                                        fontWeight: 800,
                                                        padding: '2px 7px',
                                                        borderRadius: 999,
                                                        backgroundColor: p.is_cash ? '#fef3c7' : '#d1fae5',
                                                        color: p.is_cash ? '#92400e' : '#065f46',
                                                    }}>
                                                        {p.payment_mode}
                                                    </span>
                                                </div>
                                                <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                                                    {p.receipt_number} · {new Date(p.created_at).toLocaleString('en-IN')}
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                                                <div style={{ textAlign: 'right' }}>
                                                    <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a' }}>
                                                        ₹{Number(p.amount || 0).toLocaleString('en-IN')}
                                                    </div>
                                                    <div style={{ fontSize: 10, fontWeight: 700, color: p.is_cash ? '#b45309' : '#047857' }}>
                                                        {p.is_cash ? 'Cash Impact' : 'Online Settlement'}
                                                    </div>
                                                </div>
                                                <ChevronRight size={15} color="#64748b" />
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {(moneySummary.recentJobsBreakdown || []).length > 0 && (
                            <div style={{ border: '1px solid #e2e8f0', borderRadius: 14, padding: 14, backgroundColor: '#ffffff' }}>
                                <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', marginBottom: 10 }}>Closed Jobs Share Breakdown</div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    {moneySummary.recentJobsBreakdown.map(j => {
                                        const linkedPay = (moneySummary.collectedPayments || []).find(p => String(p.job_id) === String(j.id)) || null;
                                        return (
                                            <button
                                                key={j.id}
                                                type="button"
                                                onClick={() => setSelectedMoneyItem(linkedPay ? { kind: 'payment', payment: linkedPay, closedJob: j } : { kind: 'closed_job', job: j })}
                                                style={{
                                                    width: '100%',
                                                    textAlign: 'left',
                                                    background: 'transparent',
                                                    border: 'none',
                                                    borderBottom: '1px solid #f1f5f9',
                                                    padding: '0 0 8px',
                                                    display: 'flex',
                                                    justifyContent: 'space-between',
                                                    alignItems: 'center',
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                <div>
                                                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>#{j.job_number} · {j.customer_name}</div>
                                                    <div style={{ fontSize: 11, color: '#64748b' }}>Bill: ₹{Number(j.amount || 0).toLocaleString('en-IN')} · Settlement: {j.settlement_status || 'pending'}</div>
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                                    <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>
                                                        +₹{Number(j.partner_share_amount || 0).toLocaleString('en-IN')}
                                                    </div>
                                                    <ChevronRight size={14} color="#94a3b8" />
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Wallet Transactions */}
                        <div style={{ border: '1px solid #e2e8f0', borderRadius: 14, padding: 14, backgroundColor: '#ffffff' }}>
                            <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', marginBottom: 10 }}>Wallet & Credit Activity</div>
                            {(moneySummary.transactions || []).length === 0 ? (
                                <div style={{ fontSize: 12.5, color: '#64748b', padding: '12px 0' }}>
                                    No wallet transactions recorded yet. Free leads and job lead fees appear here.
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    {(moneySummary.transactions || []).map(tx => {
                                        const linkedPay = (moneySummary.collectedPayments || []).find(p =>
                                            (tx.reference_id && String(p.receipt_number) === String(tx.reference_id)) ||
                                            (tx.job_id && String(p.job_id) === String(tx.job_id))
                                        ) || null;
                                        return (
                                            <button
                                                key={tx.id}
                                                type="button"
                                                onClick={() => setSelectedMoneyItem({ kind: 'tx', tx, payment: linkedPay })}
                                                style={{
                                                    width: '100%',
                                                    textAlign: 'left',
                                                    background: 'transparent',
                                                    border: 'none',
                                                    borderBottom: '1px solid #f1f5f9',
                                                    padding: '0 0 8px',
                                                    display: 'flex',
                                                    justifyContent: 'space-between',
                                                    alignItems: 'center',
                                                    gap: 8,
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                <div>
                                                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>{tx.description || tx.tx_type}</div>
                                                    <div style={{ fontSize: 11, color: '#64748b' }}>{new Date(tx.created_at).toLocaleString('en-IN')}</div>
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                                                    <div style={{ fontSize: 13, fontWeight: 800, color: Number(tx.amount) >= 0 ? '#047857' : '#dc2626' }}>
                                                        {tx.tx_type === 'free_lead_grant'
                                                            ? `${tx.amount} Free`
                                                            : `${Number(tx.amount) >= 0 ? '+' : ''}₹${tx.amount}`}
                                                    </div>
                                                    <ChevronRight size={14} color="#94a3b8" />
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* ═══════════════ LOCKED TAB PREVIEW (FOR UNAPPROVED / INACTIVE PARTNERS) ═══════════════ */}
                {!isApproved && activeTab !== 'home' && (() => {
                    const meta = LOCKED_TAB_PREVIEW[activeTab] || LOCKED_TAB_PREVIEW.new;
                    const statusChip = isBlockedOrFired
                        ? access.title
                        : obStatus === 'submitted'
                        ? 'Interview Call Next'
                        : access.gate === 'inactive'
                        ? 'Approved · Awaiting Activation'
                        : 'Onboarding In Progress';
                    return (
                        <div style={{ padding: '24px 16px', paddingTop: 'calc(28px + env(safe-area-inset-top))' }}>
                            <div style={{
                                padding: 22,
                                borderRadius: 18,
                                backgroundColor: '#f8fafc',
                                border: '1.5px dashed #cbd5e1',
                                textAlign: 'center',
                            }}>
                                <div style={{
                                    width: 48,
                                    height: 48,
                                    borderRadius: 14,
                                    backgroundColor: '#e2e8f0',
                                    color: '#475569',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    marginBottom: 12,
                                }}>
                                    <Lock size={22} />
                                </div>
                                <div style={{ marginBottom: 6 }}>
                                    <span style={{
                                        display: 'inline-block',
                                        padding: '3px 10px',
                                        borderRadius: 999,
                                        backgroundColor: isBlockedOrFired ? '#fee2e2' : '#fef3c7',
                                        color: isBlockedOrFired ? '#b91c1c' : '#b45309',
                                        fontSize: 11,
                                        fontWeight: 800,
                                        textTransform: 'uppercase',
                                        letterSpacing: 0.3,
                                    }}>
                                        Preview Locked · {statusChip}
                                    </span>
                                </div>
                                <h3 style={{ margin: '6px 0', fontSize: 16.5, fontWeight: 800, color: '#0f172a' }}>
                                    {meta.title}
                                </h3>
                                <p style={{ margin: '0 0 16px', fontSize: 12.5, color: '#475569', lineHeight: 1.55 }}>
                                    {meta.subtitle}
                                </p>
                                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('home')}
                                        style={{
                                            padding: '10px 16px',
                                            borderRadius: 10,
                                            border: '1px solid #cbd5e1',
                                            backgroundColor: '#ffffff',
                                            color: '#0f172a',
                                            fontWeight: 700,
                                            fontSize: 13,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        Back to Home
                                    </button>
                                    {!isBlockedOrFired && access.canEditOnboarding && obStatus !== 'submitted' && (
                                        <button
                                            type="button"
                                            onClick={() => { setActiveTab('home'); setShowWizard(true); }}
                                            style={{
                                                padding: '10px 16px',
                                                borderRadius: 10,
                                                border: 'none',
                                                backgroundColor: '#111827',
                                                color: '#ffffff',
                                                fontWeight: 700,
                                                fontSize: 13,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            Continue Onboarding →
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    );
                })()}

                {/* ═══════════════ FLOATING "? HELP" DARK PILL ON HOMEPAGE ═══════════════ */}
                {activeTab === 'home' && appCfg.showHelpPill !== false && !showWizard && (
                    <button
                        type="button"
                        onClick={() => setShowHelpModal(true)}
                        style={{
                            position: 'fixed',
                            bottom: 'calc(80px + env(safe-area-inset-bottom))',
                            right: 'max(16px, calc(50% - 224px))',
                            zIndex: 1005,
                            padding: '10px 16px',
                            borderRadius: 999,
                            border: 'none',
                            backgroundColor: '#1f2937',
                            color: '#ffffff',
                            fontSize: 13,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            boxShadow: '0 6px 20px rgba(0,0,0,0.22)',
                            cursor: 'pointer',
                        }}
                    >
                        <HelpCircle size={16} /> Help
                    </button>
                )}

                {/* ═══════════════ 5 BOTTOM NAVIGATION TABS (LOCKED FOR PREVIEW UNTIL APPROVED & ACTIVE) ═══════════════ */}
                <nav style={{
                    position: 'fixed',
                    bottom: 0,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    width: '100%',
                    maxWidth: 480,
                    backgroundColor: '#ffffff',
                    borderTop: '1px solid #e2e8f0',
                    display: 'grid',
                    gridTemplateColumns: `repeat(${visibleTabs.length}, 1fr)`,
                    paddingBottom: 'env(safe-area-inset-bottom)',
                    zIndex: 1000,
                }}>
                    {visibleTabs.map(tab => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.id;
                        const locked = Boolean(tab.locked);
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                aria-label={locked ? `${tab.label} (Locked)` : tab.label}
                                onClick={() => setActiveTab(tab.id)}
                                style={{
                                    padding: '10px 4px 8px',
                                    background: 'none',
                                    border: 'none',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 3,
                                    color: locked ? (active ? '#475569' : '#94a3b8') : (active ? '#0f172a' : '#64748b'),
                                    fontWeight: active ? 800 : 500,
                                    fontSize: 11,
                                    cursor: 'pointer',
                                    position: 'relative',
                                }}
                            >
                                <div style={{ position: 'relative', display: 'inline-flex' }}>
                                    <Icon size={20} strokeWidth={active ? 2.4 : 1.8} />
                                    {locked ? (
                                        <span style={{
                                            position: 'absolute',
                                            top: -4,
                                            right: -8,
                                            width: 14,
                                            height: 14,
                                            borderRadius: 999,
                                            backgroundColor: '#f1f5f9',
                                            border: '1px solid #cbd5e1',
                                            color: '#64748b',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                        }}>
                                            <Lock size={8.5} strokeWidth={2.5} />
                                        </span>
                                    ) : tab.badge > 0 && (
                                        <span style={{
                                            position: 'absolute',
                                            top: -5,
                                            right: -9,
                                            minWidth: 16,
                                            height: 16,
                                            borderRadius: 999,
                                            backgroundColor: tab.badgeBg || '#ef4444',
                                            color: '#ffffff',
                                            fontSize: 9.5,
                                            fontWeight: 800,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            padding: '0 4px',
                                            border: '1.5px solid #ffffff',
                                        }}>
                                            {tab.badge}
                                        </span>
                                    )}
                                </div>
                                <span>{tab.label}</span>
                            </button>
                        );
                    })}
                </nav>

                {/* ═══════════════ LEFT NAVIGATION DRAWER (FROM HOMEPAGE) ═══════════════ */}
                {drawerOpen && (
                    <div
                        onClick={() => setDrawerOpen(false)}
                        style={{
                            position: 'fixed',
                            inset: 0,
                            zIndex: 3000,
                            backgroundColor: 'rgba(15, 23, 42, 0.5)',
                            display: 'flex',
                        }}
                    >
                        <div
                            onClick={e => e.stopPropagation()}
                            style={{
                                width: '82%',
                                maxWidth: 320,
                                height: '100%',
                                backgroundColor: '#ffffff',
                                display: 'flex',
                                flexDirection: 'column',
                                paddingTop: 'env(safe-area-inset-top)',
                                paddingBottom: 'env(safe-area-inset-bottom)',
                                boxShadow: '4px 0 30px rgba(0,0,0,0.2)',
                                overflowY: 'auto',
                            }}
                        >
                            {/* Drawer Profile Header */}
                            <div style={{ padding: '20px 16px', background: 'linear-gradient(135deg, #faebd7 0%, #fffbeb 100%)', borderBottom: '1px solid #f3e5d0' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                                        <div style={{ width: 52, height: 52, borderRadius: '50%', backgroundColor: '#ffffff', border: '2px solid #e2e8f0', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                            {partner.photo_url ? (
                                                <img src={partner.photo_url} alt={partner.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                            ) : (
                                                <User size={24} color="#64748b" />
                                            )}
                                        </div>
                                        <div>
                                            <div style={{ fontWeight: 800, fontSize: 15, color: '#0f172a' }}>{partner.name}</div>
                                            <div style={{ fontSize: 12, color: '#475569' }}>{partner.phone}</div>
                                            <div style={{ display: 'flex', gap: 5, marginTop: 4, flexWrap: 'wrap' }}>
                                                <span style={{ padding: '2px 7px', borderRadius: 999, backgroundColor: '#111827', color: '#ffffff', fontSize: 10, fontWeight: 700 }}>
                                                    {tierCfg.shortLabel || 'L1 Flex'}
                                                </span>
                                                <span style={{
                                                    padding: '2px 7px', borderRadius: 999, fontSize: 10, fontWeight: 700,
                                                    backgroundColor: isBlockedOrFired ? '#fee2e2' : isApproved ? '#d1fae5' : access.gate === 'inactive' ? '#e2e8f0' : '#fef3c7',
                                                    color: isBlockedOrFired ? '#b91c1c' : isApproved ? '#047857' : access.gate === 'inactive' ? '#334155' : '#b45309',
                                                }}>
                                                    {isBlockedOrFired ? 'Blocked' : isApproved ? 'Active' : access.gate === 'inactive' ? 'Inactive' : obStatus.replace('_', ' ')}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                    <button type="button" onClick={() => setDrawerOpen(false)} style={{ background: 'none', border: 'none', padding: 4, cursor: 'pointer', color: '#334155' }}>
                                        <X size={20} />
                                    </button>
                                </div>
                            </div>

                            {/* Drawer Items */}
                            <div style={{ padding: '10px 10px', flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
                                {[
                                    { icon: Home, label: 'Home Dashboard', onClick: () => { setActiveTab('home'); setShowWizard(false); setDrawerOpen(false); }, show: true },
                                    { icon: ShieldCheck, label: 'Partner Application Details', onClick: () => { setActiveTab('home'); setShowWizard(true); setDrawerOpen(false); }, show: access.canEditOnboarding },
                                    { icon: MapPin, label: `Work Pincodes Map (${(partner.service_pincodes || []).length})`, onClick: () => { setShowCoverageModal(true); setDrawerOpen(false); }, show: access.canEditCoverage },
                                    { icon: Calendar, label: 'Availability & Weekly Off', onClick: () => { setShowAvailabilityModal(true); setDrawerOpen(false); }, show: isApproved },
                                    { icon: Target, label: 'Targets & Promotion Path', onClick: () => { setActiveTab('target'); setDrawerOpen(false); }, show: isApproved },
                                    { icon: Wallet, label: 'Money, Credits & Wallet', onClick: () => { setActiveTab('money'); setDrawerOpen(false); }, show: isApproved },
                                    { icon: Smartphone, label: 'App Health & Offline Sync', onClick: () => { refreshNativeHealth(); refreshOfflineStatus(); setShowAppHealthModal(true); setDrawerOpen(false); }, show: true },
                                    { icon: HelpCircle, label: 'Help, SOPs & Support', onClick: () => { setShowHelpModal(true); setDrawerOpen(false); }, show: true },
                                ].filter(item => item.show).map((item, idx) => {
                                    const Icon = item.icon;
                                    return (
                                        <button
                                            key={idx}
                                            type="button"
                                            onClick={item.onClick}
                                            style={{
                                                display: 'flex', alignItems: 'center', gap: 12, width: '100%',
                                                padding: '12px 12px', borderRadius: 10, border: 'none',
                                                backgroundColor: 'transparent', color: '#0f172a',
                                                fontSize: 13.5, fontWeight: 600, textAlign: 'left', cursor: 'pointer',
                                            }}
                                        >
                                            <Icon size={18} color="#475569" />
                                            <span>{item.label}</span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div style={{ padding: 14, borderTop: '1px solid #e2e8f0' }}>
                                <button
                                    type="button"
                                    onClick={clearAllSession}
                                    style={{
                                        width: '100%', padding: '11px', borderRadius: 10,
                                        border: '1px solid #fecaca', backgroundColor: '#fef2f2',
                                        color: '#dc2626', fontSize: 13, fontWeight: 700,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: 'pointer',
                                    }}
                                >
                                    <LogOut size={16} /> Sign Out
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ═══════════════ SERVICE PINCODES MAP MODAL (FROM DRAWER) ═══════════════ */}
                {showCoverageModal && (
                    <div onClick={() => setShowCoverageModal(false)} style={{ position: 'fixed', inset: 0, zIndex: 3500, backgroundColor: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                        <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, maxHeight: '90dvh', overflowY: 'auto', backgroundColor: '#ffffff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>Service Area Pincodes</h3>
                                    <div style={{ fontSize: 11.5, color: '#64748b' }}>
                                        {tierCfg.locationsControl === 'company' && isApproved
                                            ? 'Managed by Sorted Operations for your tier'
                                            : 'Tap map or search to add/remove pincodes live'}
                                    </div>
                                </div>
                                <button type="button" onClick={() => setShowCoverageModal(false)} style={{ background: 'none', border: 'none', padding: 4, cursor: 'pointer', color: '#475569' }}>
                                    <X size={20} />
                                </button>
                            </div>
                            <PincodeCoverageMap
                                includedPincodes={partner.service_pincodes || []}
                                excludedPincodes={partner.excluded_pincodes || []}
                                baseLat={partner.base_latitude}
                                baseLng={partner.base_longitude}
                                radiusKm={partner.coverage_radius_km || 6}
                                readOnly={tierCfg.locationsControl === 'company' && isApproved}
                                height="320px"
                                onChange={async (patch) => {
                                    setPartner(prev => ({
                                        ...prev,
                                        service_pincodes: patch.included_pincodes,
                                        excluded_pincodes: patch.excluded_pincodes,
                                        base_latitude: patch.baseLat,
                                        base_longitude: patch.baseLng,
                                        coverage_radius_km: patch.coverageRadiusKm,
                                    }));
                                    try {
                                        await callDashboardAction({
                                            action: 'update_coverage',
                                            service_pincodes: patch.included_pincodes,
                                            excluded_pincodes: patch.excluded_pincodes,
                                            base_latitude: patch.baseLat,
                                            base_longitude: patch.baseLng,
                                            coverage_radius_km: patch.coverageRadiusKm,
                                        });
                                    } catch (e) {
                                        showToast(e.message, 'error');
                                    }
                                }}
                            />
                        </div>
                    </div>
                )}

                {/* ═══════════════ AVAILABILITY & EMERGENCY OPT-IN MODAL ═══════════════ */}
                {showAvailabilityModal && (
                    <div onClick={() => setShowAvailabilityModal(false)} style={{ position: 'fixed', inset: 0, zIndex: 3500, backgroundColor: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                        <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, maxHeight: '85dvh', overflowY: 'auto', backgroundColor: '#ffffff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>Availability & Emergency Jobs</h3>
                                <button type="button" onClick={() => setShowAvailabilityModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569' }}><X size={20} /></button>
                            </div>

                            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderRadius: 12, backgroundColor: '#fef3c7', marginBottom: 14, cursor: 'pointer' }}>
                                <div>
                                    <div style={{ fontWeight: 700, fontSize: 13, color: '#92400e' }}>Emergency Job Opt-In</div>
                                    <div style={{ fontSize: 11.5, color: '#b45309' }}>Receive urgent same-day / priority dispatch alerts</div>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={Boolean(partner.emergency_opt_in)}
                                    onChange={async (e) => {
                                        const v = e.target.checked;
                                        setPartner(p => ({ ...p, emergency_opt_in: v }));
                                        await callDashboardAction({ action: 'toggle_emergency_optin', emergency_opt_in: v }).catch(() => {});
                                    }}
                                />
                            </label>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {Array.from({ length: 7 }).map((_, i) => {
                                    const ymd = getISTDateYMD(i);
                                    const overrides = dashboard?.availabilityOverrides || {};
                                    const st = overrides[ymd] || 'available';
                                    return (
                                        <div key={ymd} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                                            <div>
                                                <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a' }}>{formatShortDayLabel(ymd)}</div>
                                                <div style={{ fontSize: 11, color: '#64748b' }}>{ymd}</div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleToggleDayAvailability(ymd, st)}
                                                style={{
                                                    padding: '6px 12px', borderRadius: 999, border: 'none', fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                                                    backgroundColor: st === 'available' ? '#d1fae5' : '#fef2f2',
                                                    color: st === 'available' ? '#047857' : '#dc2626',
                                                }}
                                            >
                                                {st === 'available' ? 'AVAILABLE' : 'UNAVAILABLE'}
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                )}

                {/* ═══════════════ NOTIFICATIONS MODAL ═══════════════ */}
                {showNotificationsModal && (
                    <div onClick={() => setShowNotificationsModal(false)} style={{ position: 'fixed', inset: 0, zIndex: 3500, backgroundColor: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                        <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, maxHeight: '80dvh', overflowY: 'auto', backgroundColor: '#ffffff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>Notifications</h3>
                                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                                    <button
                                        type="button"
                                        onClick={() => callDashboardAction({ action: 'mark_notifications_read' }).then(() => fetchDashboard())}
                                        style={{ fontSize: 11.5, fontWeight: 700, color: '#1e3a5f', background: 'none', border: 'none', cursor: 'pointer' }}
                                    >
                                        Mark all read
                                    </button>
                                    <button type="button" onClick={() => setShowNotificationsModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569' }}><X size={20} /></button>
                                </div>
                            </div>
                            {(dashboard?.notifications || []).length === 0 ? (
                                <div style={{ padding: 24, textAlign: 'center', color: '#64748b', fontSize: 13 }}>No notifications yet.</div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    {dashboard.notifications.map(n => (
                                        <div key={n.id} style={{ padding: 12, borderRadius: 10, border: '1px solid #e2e8f0', backgroundColor: n.is_read ? '#ffffff' : '#f8fafc' }}>
                                            <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a' }}>{n.title}</div>
                                            <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>{n.message}</div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* ═══════════════ EMERGENCY MODAL ═══════════════ */}
                {showEmergencyModal && (
                    <div onClick={() => setShowEmergencyModal(false)} style={{ position: 'fixed', inset: 0, zIndex: 3500, backgroundColor: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
                        <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 380, backgroundColor: '#ffffff', borderRadius: 18, padding: 18 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#dc2626', fontWeight: 800, fontSize: 16 }}>
                                    <AlertTriangle size={20} /> Partner Emergency Desk
                                </div>
                                <button type="button" onClick={() => setShowEmergencyModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569' }}><X size={20} /></button>
                            </div>
                            <p style={{ fontSize: 12.5, color: '#475569', margin: '0 0 12px' }}>
                                Need urgent safety assistance, customer escalation, or immediate dispatch backup?
                            </p>
                            <textarea
                                value={emergencyNote}
                                onChange={e => setEmergencyNote(e.target.value)}
                                placeholder="Describe the emergency briefly (optional)..."
                                style={{ width: '100%', minHeight: 74, padding: 10, borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, boxSizing: 'border-box', marginBottom: 10 }}
                            />
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                <button
                                    type="button"
                                    onClick={handleSendEmergency}
                                    disabled={actionBusy}
                                    style={{ width: '100%', padding: 12, borderRadius: 10, border: 'none', backgroundColor: '#dc2626', color: '#ffffff', fontWeight: 800, fontSize: 13.5, cursor: 'pointer' }}
                                >
                                    Send Urgent SOS Alert to Admin
                                </button>
                                <a
                                    href={`tel:${appCfg.emergencyPhone || '+918928895590'}`}
                                    style={{ width: '100%', padding: 11, borderRadius: 10, border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#0f172a', fontWeight: 700, fontSize: 13, textAlign: 'center', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, boxSizing: 'border-box' }}
                                >
                                    <Phone size={15} /> Call Control Room Now
                                </a>
                            </div>
                        </div>
                    </div>
                )}

                {/* ═══════════════ APP HEALTH & OFFLINE SYNC MODAL ═══════════════ */}
                {showAppHealthModal && (
                    <div onClick={() => setShowAppHealthModal(false)} style={{ position: 'fixed', inset: 0, zIndex: 3500, backgroundColor: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                        <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, backgroundColor: '#ffffff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18, paddingBottom: 'calc(20px + env(safe-area-inset-bottom))', display: 'grid', gap: 10 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 7 }}>
                                    <Smartphone size={18} /> App Health &amp; Offline Sync
                                </h3>
                                <button type="button" onClick={() => setShowAppHealthModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569' }}><X size={20} /></button>
                            </div>

                            <div style={{ display: 'grid', gap: 8, fontSize: 12.5 }}>
                                <div style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ color: '#475569', display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <Wifi size={14} color={isDeviceOnline ? '#047857' : '#dc2626'} /> Connection
                                    </span>
                                    <strong style={{ color: isDeviceOnline ? '#047857' : '#dc2626' }}>
                                        {isDeviceOnline ? 'Online' : 'Offline (Cached Mode)'}
                                    </strong>
                                </div>
                                <div style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ color: '#475569' }}>App Build</span>
                                    <strong style={{ color: '#0f172a' }}>{nativeHealth.appVersion}</strong>
                                </div>
                                <div style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ color: '#475569' }}>Push Alerts (Lead Ringtone)</span>
                                    {pushState.permissionState === 'granted' ? (
                                        <strong style={{ color: '#047857' }}>Enabled ✓</strong>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => pushState.promptNow?.()}
                                            style={{ padding: '5px 10px', borderRadius: 8, border: 'none', backgroundColor: '#0f172a', color: '#fff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}
                                        >
                                            Enable Alerts
                                        </button>
                                    )}
                                </div>
                                {nativeHealth.isNative && (
                                    <div style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <span style={{ color: '#475569' }}>Device GPS</span>
                                        {nativeHealth.gpsEnabled ? (
                                            <strong style={{ color: '#047857' }}>Enabled ✓</strong>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => getNativeGpsBridge()?.openLocationSettings?.().catch(() => {})}
                                                style={{ padding: '5px 10px', borderRadius: 8, border: 'none', backgroundColor: '#b45309', color: '#fff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}
                                            >
                                                Turn On GPS
                                            </button>
                                        )}
                                    </div>
                                )}
                                <div style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ color: '#475569' }}>Offline Queue</span>
                                    <strong style={{ color: '#0f172a' }}>
                                        {offlineSummary.photoCount} photo(s) · {offlineSummary.queueCount} action(s)
                                    </strong>
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: 8 }}>
                                <button
                                    type="button"
                                    disabled={syncingOffline}
                                    onClick={handleSyncOfflineNow}
                                    style={{ flex: 1, padding: 11, borderRadius: 10, border: 'none', backgroundColor: '#0f172a', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
                                >
                                    {syncingOffline ? 'Syncing...' : 'Sync Offline Queue'}
                                </button>
                                {nativeHealth.isNative && (
                                    <button
                                        type="button"
                                        onClick={() => getNativeGpsBridge()?.openAppSettings?.().catch(() => {})}
                                        style={{ flex: 1, padding: 11, borderRadius: 10, border: '1px solid #cbd5e1', backgroundColor: '#fff', color: '#0f172a', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
                                    >
                                        Android Permissions
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* ═══════════════ PAYMENT & WALLET IMPACT DETAIL MODAL ═══════════════ */}
                {selectedMoneyItem && (() => {
                    const p = selectedMoneyItem.payment || null;
                    const tx = selectedMoneyItem.tx || null;
                    const closedJob = selectedMoneyItem.closedJob || selectedMoneyItem.job || null;
                    const mode = p?.payment_mode || (tx?.tx_type === 'cash_collection_debit' ? 'Cash' : 'Online');
                    const isCash = p ? p.is_cash : tx?.tx_type === 'cash_collection_debit';
                    const amt = Number(p?.amount ?? closedJob?.amount ?? Math.abs(Number(tx?.amount || 0)));
                    const sharePct = Number(p?.share_percent ?? tierCfg.jobSharePercent ?? 70);
                    const estShare = Number(
                        p?.estimated_partner_share ??
                        closedJob?.partner_share_amount ??
                        Math.round((amt * sharePct) / 100)
                    );
                    const isSettled = (p?.settlement_status || closedJob?.settlement_status) === 'settled' || Boolean(p?.wallet_share_tx);
                    const payoutDay = moneySummary.weeklySettlementDay || 'tuesday';
                    const balanceAfter = tx?.balance_after ?? p?.wallet_share_tx?.balance_after ?? p?.wallet_debit_tx?.balance_after ?? null;
                    const showImpactBox = Boolean(
                        p ||
                        closedJob ||
                        ['cash_collection_debit', 'partner_share_credit', 'inspection_payout'].includes(tx?.tx_type)
                    );

                    return (
                        <div onClick={() => setSelectedMoneyItem(null)} style={{ position: 'fixed', inset: 0, zIndex: 3500, backgroundColor: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                            <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, maxHeight: '85dvh', overflowY: 'auto', backgroundColor: '#ffffff', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, paddingBottom: 'calc(22px + env(safe-area-inset-bottom))', display: 'grid', gap: 12 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div>
                                        <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 800, color: '#0f172a' }}>
                                            {p ? `Payment #${p.job_number || ''}` : closedJob ? `Job #${closedJob.job_number || ''} Settlement` : 'Wallet Activity Details'}
                                        </h3>
                                        {(p?.customer_name || closedJob?.customer_name) && (
                                            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                                                {p?.customer_name || closedJob?.customer_name}
                                            </div>
                                        )}
                                    </div>
                                    <button type="button" onClick={() => setSelectedMoneyItem(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569' }}><X size={20} /></button>
                                </div>

                                <div style={{ padding: 14, borderRadius: 14, backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div>
                                        <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                                            {tx && !p ? (tx.description || tx.tx_type) : `${mode} Collection`}
                                        </div>
                                        <div style={{ fontSize: 24, fontWeight: 900, color: '#0f172a', marginTop: 2 }}>
                                            {tx?.tx_type === 'free_lead_grant'
                                                ? `${tx.amount} Free Leads`
                                                : `₹${amt.toLocaleString('en-IN')}`}
                                        </div>
                                    </div>
                                    <span style={{
                                        padding: '4px 10px',
                                        borderRadius: 999,
                                        fontSize: 11,
                                        fontWeight: 800,
                                        backgroundColor: isCash ? '#fef3c7' : '#d1fae5',
                                        color: isCash ? '#92400e' : '#065f46',
                                    }}>
                                        {p ? p.payment_mode : closedJob ? 'Job Closed' : (tx?.tx_type || 'Wallet')}
                                    </span>
                                </div>

                                {showImpactBox && (
                                    isCash ? (
                                        <div style={{ padding: 13, borderRadius: 12, backgroundColor: '#fffbeb', border: '1px solid #fde68a', fontSize: 12.5, color: '#92400e', lineHeight: 1.55 }}>
                                            <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                                                <Wallet size={15} /> Cash-in-Hand Wallet Impact
                                            </div>
                                            You retained <strong>₹{amt.toLocaleString('en-IN')}</strong> physical cash. <strong>₹{amt.toLocaleString('en-IN')}</strong> was debited from your Partner Wallet immediately, and your share (<strong>+₹{estShare.toLocaleString('en-IN')}</strong> · {sharePct}%) {isSettled ? 'has been credited on job closure.' : 'credits on job closure.'}
                                        </div>
                                    ) : (
                                        <div style={{ padding: 13, borderRadius: 12, backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', fontSize: 12.5, color: '#065f46', lineHeight: 1.55 }}>
                                            <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                                                <CreditCard size={15} /> Online Settlement
                                            </div>
                                            Customer paid Sorted directly via <strong>{mode}</strong>. Your Partner Wallet {isSettled ? `credited +₹${estShare.toLocaleString('en-IN')}` : `credits +₹${estShare.toLocaleString('en-IN')} on closure`} ({sharePct}% share) for Weekly Payout (<span style={{ textTransform: 'capitalize' }}>{payoutDay}</span>).
                                        </div>
                                    )
                                )}

                                <div style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: 12, display: 'grid', gap: 8, fontSize: 12.5 }}>
                                    {(p?.receipt_number || tx?.reference_id) && (
                                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                            <span style={{ color: '#64748b' }}>Receipt / Ref</span>
                                            <strong style={{ color: '#0f172a' }}>{p?.receipt_number || tx?.reference_id}</strong>
                                        </div>
                                    )}
                                    {(p || closedJob) && (
                                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                            <span style={{ color: '#64748b' }}>Partner Share ({sharePct}%)</span>
                                            <strong style={{ color: '#047857' }}>+₹{estShare.toLocaleString('en-IN')}</strong>
                                        </div>
                                    )}
                                    {(p?.settlement_status || closedJob?.settlement_status) && (
                                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                            <span style={{ color: '#64748b' }}>Settlement Status</span>
                                            <strong style={{ color: isSettled ? '#047857' : '#b45309', textTransform: 'capitalize' }}>
                                                {isSettled ? 'Credited / Settled' : (p?.settlement_status || closedJob?.settlement_status || 'Pending Closure')}
                                            </strong>
                                        </div>
                                    )}
                                    {balanceAfter !== null && (
                                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                            <span style={{ color: '#64748b' }}>Wallet Balance After</span>
                                            <strong style={{ color: '#0f172a' }}>₹{Number(balanceAfter).toLocaleString('en-IN')}</strong>
                                        </div>
                                    )}
                                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                        <span style={{ color: '#64748b' }}>Recorded At</span>
                                        <strong style={{ color: '#0f172a' }}>{new Date(p?.created_at || tx?.created_at || closedJob?.completed_at || Date.now()).toLocaleString('en-IN')}</strong>
                                    </div>
                                    {(p?.narration || tx?.description) && (
                                        <div style={{ paddingTop: 6, borderTop: '1px dashed #e2e8f0', fontSize: 12, color: '#475569' }}>
                                            {p?.narration || tx?.description}
                                        </div>
                                    )}
                                </div>

                                {(p?.attachments || []).length > 0 && (
                                    <div>
                                        <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Payment Proof Screenshot</div>
                                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                            {p.attachments.map((att, idx) => (
                                                <SafeAttachmentThumb key={idx} url={att} alt="Payment proof" size={72} borderRadius="10px" border="1px solid #cbd5e1" clickable={true} />
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })()}

                {/* ═══════════════ HELP MODAL ═══════════════ */}
                {showHelpModal && (
                    <div onClick={() => setShowHelpModal(false)} style={{ position: 'fixed', inset: 0, zIndex: 3500, backgroundColor: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                        <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, backgroundColor: '#ffffff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>Sorted Partner Help Desk</h3>
                                <button type="button" onClick={() => setShowHelpModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569' }}><X size={20} /></button>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                <a
                                    href={`https://wa.me/${String(appCfg.helpWhatsapp || '+918928895590').replace(/\D/g, '')}?text=${encodeURIComponent(`Hi Sorted Team, Partner ${partner.name} (${partner.phone}) needs support.`)}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{ padding: 13, borderRadius: 12, backgroundColor: '#ecfdf5', color: '#047857', fontWeight: 700, fontSize: 13.5, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10 }}
                                >
                                    <MessageCircle size={18} /> WhatsApp Partner Desk
                                </a>
                                <a
                                    href={`tel:${appCfg.emergencyPhone || '+918928895590'}`}
                                    style={{ padding: 13, borderRadius: 12, backgroundColor: '#f1f5f9', color: '#0f172a', fontWeight: 700, fontSize: 13.5, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10 }}
                                >
                                    <Phone size={18} /> Call Partner Helpline
                                </a>
                            </div>
                        </div>
                    </div>
                )}

                {/* ═══════════════ WALLET RECHARGE MODAL ═══════════════ */}
                {showTopupModal && (
                    <div onClick={() => setShowTopupModal(false)} style={{ position: 'fixed', inset: 0, zIndex: 3500, backgroundColor: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
                        <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 380, backgroundColor: '#ffffff', borderRadius: 16, padding: 18 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>Recharge Partner Wallet</h3>
                                <button type="button" onClick={() => setShowTopupModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569' }}><X size={20} /></button>
                            </div>
                            <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 12px' }}>
                                Min balance for {tierCfg.label}: ₹{tierCfg.minWalletBalance || 0}. Recharge instantly via UPI/Razorpay or submit a bank UTR reference.
                            </p>
                            <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                                {['500', '1000', '2000', '3000'].map(preset => (
                                    <button
                                        key={preset}
                                        type="button"
                                        onClick={() => setTopupAmount(preset)}
                                        style={{
                                            flex: 1, padding: '6px 0', borderRadius: 8,
                                            border: topupAmount === preset ? '1.5px solid #0f172a' : '1px solid #cbd5e1',
                                            backgroundColor: topupAmount === preset ? '#f1f5f9' : '#ffffff',
                                            color: '#0f172a', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                                        }}
                                    >
                                        ₹{preset}
                                    </button>
                                ))}
                            </div>
                            <input
                                type="number"
                                value={topupAmount}
                                onChange={e => setTopupAmount(e.target.value)}
                                placeholder="Amount (₹)"
                                style={{ width: '100%', padding: 10, borderRadius: 10, border: '1px solid #cbd5e1', marginBottom: 10, boxSizing: 'border-box', fontSize: 14, color: '#0f172a' }}
                            />
                            <button
                                type="button"
                                onClick={handleRazorpayTopup}
                                disabled={actionBusy}
                                style={{ width: '100%', padding: 12, borderRadius: 10, border: 'none', backgroundColor: '#059669', color: '#ffffff', fontWeight: 800, fontSize: 13.5, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, marginBottom: 12 }}
                            >
                                <CreditCard size={16} /> Pay ₹{Number(topupAmount || 0).toLocaleString('en-IN')} Instantly (Razorpay)
                            </button>

                            <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: 10 }}>
                                <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6, fontWeight: 600 }}>Or submit manual NEFT/UPI UTR for Admin approval:</div>
                                <input
                                    type="text"
                                    value={topupRef}
                                    onChange={e => setTopupRef(e.target.value)}
                                    placeholder="UPI / UTR Reference"
                                    style={{ width: '100%', padding: 9, borderRadius: 10, border: '1px solid #cbd5e1', marginBottom: 8, boxSizing: 'border-box', fontSize: 12.5, color: '#0f172a' }}
                                />
                                <button
                                    type="button"
                                    onClick={handleSubmitTopup}
                                    disabled={actionBusy}
                                    style={{ width: '100%', padding: 10, borderRadius: 10, border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#0f172a', fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}
                                >
                                    Submit Manual UTR Request
                                </button>
                            </div>
                        </div>
                    </div>
                )}
                    </>
                )}
            </div>
        </div>
    );
}
