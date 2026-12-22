'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
    ArrowLeft, Phone, Navigation, MapPin, Camera, Upload, KeyRound,
    CheckCircle2, AlertTriangle, Loader2, Wrench, ShieldAlert, Wallet,
    Clock, Calendar, PlusCircle, RefreshCw, X, FileText, WifiOff
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { getStatusConfig } from '@/lib/jobStatuses';
import { haversineKm } from '@/lib/partnerConfig';
import {
    apiCall,
    getCachedJson,
    uploadOrQueueFile,
    resolveOfflineMediaUrls,
    syncOfflineQueue,
    discardFailedOfflineItems,
    getPendingOfflineSummary,
} from '@/lib/offlineSync';
import { loadPartnerJobDraft, savePartnerJobDraftPatch, clearPartnerJobDraftKeys } from '@/lib/partnerDrafts';
import SafeAttachmentThumb from '@/components/common/SafeAttachmentThumb';
import PartnerRateCardCalculator from './PartnerRateCardCalculator';
import PartnerCollectPaymentFlow from './PartnerCollectPaymentFlow';
import PartnerCloseCallFlow from './PartnerCloseCallFlow';

function getNativeGpsBridge() {
    if (typeof window === 'undefined' || !window.Capacitor) return null;
    try {
        const platform = window.Capacitor.getPlatform ? window.Capacitor.getPlatform() : 'web';
        if (platform === 'web') return null;
        const plugins = window.Capacitor.Plugins || {};
        if (plugins.GPSBridgePlugin) return plugins.GPSBridgePlugin;
        if (window.Capacitor.registerPlugin) return window.Capacitor.registerPlugin('GPSBridgePlugin');
    } catch {}
    return null;
}

const DENIAL_REASONS = [
    'Customer Felt Quote Too High',
    'Required Spare Part Unavailable / Long Lead Time',
    'Beyond Economic Repair (BER)',
    'Customer Needs Time / Postponed',
    'Appliance Working / False Alarm',
    'No Access / Customer Refused Inspection Entry',
];

const VISIT2_SLOTS = [
    '09:00 AM – 11:00 AM',
    '11:00 AM – 01:00 PM',
    '02:00 PM – 04:00 PM',
    '04:00 PM – 06:00 PM',
    '06:00 PM – 08:00 PM',
];

function OfflineAwareThumb({ src }) {
    return (
        <SafeAttachmentThumb
            url={src}
            alt="Evidence"
            size={64}
            borderRadius="10px"
            border="1px solid #cbd5e1"
            clickable={false}
            offlineBadgeLabel="OFFLINE"
        />
    );
}

export default function PartnerJobDetail({
    job: initialJob,
    partner,
    sessionToken,
    onClose,
    onJobUpdate,
}) {
    const [subTab, setSubTab] = useState('pipeline'); // 'pipeline' | 'visits' | 'billing'
    const [job, setJob] = useState(initialJob);
    const [loading, setLoading] = useState(true);
    const [busyAction, setBusyAction] = useState(false);

    const [pipelineGates, setPipelineGates] = useState({});
    const [financeCfg, setFinanceCfg] = useState({ maxAdvanceCapPercent: 50, defaultInspectionFee: 299 });
    const [tierCfg, setTierCfg] = useState({ jobSharePercent: 70 });
    const [inspectionFee, setInspectionFee] = useState(299);
    const [verifiedOtps, setVerifiedOtps] = useState({});

    // Offline photo queue badge
    const [offlineSummary, setOfflineSummary] = useState({ queueCount: 0, photoCount: 0, lastError: null });
    const refreshOfflineSummary = useCallback(() => {
        getPendingOfflineSummary().then(setOfflineSummary).catch(() => {});
    }, []);

    // Arrival & Photo state (hydrated from persistent local draft)
    const initialDraft = useMemo(() => loadPartnerJobDraft(initialJob?.id), [initialJob?.id]);
    const hydratedDraftJobIdRef = useRef(initialJob?.id ? String(initialJob.id) : null);

    const [beforePhotos, setBeforePhotos] = useState(() => (Array.isArray(initialDraft.beforePhotos) ? initialDraft.beforePhotos : []));
    const [beforeNote, setBeforeNote] = useState(() => (typeof initialDraft.beforeNote === 'string' ? initialDraft.beforeNote : ''));
    const [startOtpCode, setStartOtpCode] = useState('');
    const [gpsStatus, setGpsStatus] = useState({ lat: null, lng: null, distMeters: null, error: null });

    // Quote OTP & Add-On state
    const [quoteOtpCode, setQuoteOtpCode] = useState('');
    const [addonOtpCode, setAddonOtpCode] = useState('');
    const [showCalculator, setShowCalculator] = useState(null); // null | 'initial' | 'addon'

    // Inspection Denial modal state
    const [showInspectionModal, setShowInspectionModal] = useState(false);
    const [inspectionReason, setInspectionReason] = useState(DENIAL_REASONS[0]);
    const [inspectionOtpCode, setInspectionOtpCode] = useState('');
    const [zeroFeeOverride, setZeroFeeOverride] = useState(false);

    // Multi-Visit / Parts Ordered state
    const [showVisit2Modal, setShowVisit2Modal] = useState(() => initialDraft.openSubModal?.type === 'visit2' && initialJob?.status !== 'closed');
    const [partPhotos, setPartPhotos] = useState(() => (Array.isArray(initialDraft.partPhotos) ? initialDraft.partPhotos : []));
    const [repairNote, setRepairNote] = useState(() => (typeof initialDraft.repairNote === 'string' ? initialDraft.repairNote : ''));
    const [visit2Date, setVisit2Date] = useState(() => new Date(Date.now() + 86400000).toISOString().split('T')[0]);
    const [visit2Slot, setVisit2Slot] = useState(VISIT2_SLOTS[0]);
    const [visit2OtpCode, setVisit2OtpCode] = useState('');

    // After Photos & Payment / Closure modals
    const [afterPhotos, setAfterPhotos] = useState(() => (Array.isArray(initialDraft.afterPhotos) ? initialDraft.afterPhotos : []));
    const [afterNote, setAfterNote] = useState(() => (typeof initialDraft.afterNote === 'string' ? initialDraft.afterNote : ''));
    const [paymentModalConfig, setPaymentModalConfig] = useState(() => (
        initialDraft.openSubModal?.type === 'payment' && initialJob?.status !== 'closed'
            ? (initialDraft.openSubModal.config || null)
            : null
    )); // { amountLabel, suggestedAmount, maxAllowedAmount, isInspectionOnly }
    const [closeModalConfig, setCloseModalConfig] = useState(null); // { isInspectionOnly }
    const [otpFeedbackMsg, setOtpFeedbackMsg] = useState('');
    const [arrivalErrorMsg, setArrivalErrorMsg] = useState('');

    const draftJobId = job?.id || initialJob?.id;

    // Re-hydrate drafts if initialJob switches directly to another job
    useEffect(() => {
        const nextId = initialJob?.id ? String(initialJob.id) : null;
        if (!nextId || hydratedDraftJobIdRef.current === nextId) return;
        const d = loadPartnerJobDraft(nextId);
        setBeforePhotos(Array.isArray(d.beforePhotos) ? d.beforePhotos : []);
        setBeforeNote(typeof d.beforeNote === 'string' ? d.beforeNote : '');
        setPartPhotos(Array.isArray(d.partPhotos) ? d.partPhotos : []);
        setRepairNote(typeof d.repairNote === 'string' ? d.repairNote : '');
        setAfterPhotos(Array.isArray(d.afterPhotos) ? d.afterPhotos : []);
        setAfterNote(typeof d.afterNote === 'string' ? d.afterNote : '');
        setShowVisit2Modal(d.openSubModal?.type === 'visit2' && initialJob?.status !== 'closed');
        setPaymentModalConfig(d.openSubModal?.type === 'payment' && initialJob?.status !== 'closed' ? (d.openSubModal.config || null) : null);
        hydratedDraftJobIdRef.current = nextId;
    }, [initialJob?.id, initialJob?.status]);

    // Persist photo / note / active sub-modal drafts continuously so refresh keeps everything intact
    useEffect(() => {
        if (!draftJobId || hydratedDraftJobIdRef.current !== String(draftJobId)) return;
        const openSubModal = job?.status === 'closed'
            ? null
            : paymentModalConfig
                ? { type: 'payment', config: paymentModalConfig }
                : showVisit2Modal
                    ? { type: 'visit2' }
                    : null;
        savePartnerJobDraftPatch(draftJobId, {
            beforePhotos,
            beforeNote,
            partPhotos,
            repairNote,
            afterPhotos,
            afterNote,
            openSubModal,
        });
    }, [draftJobId, job?.status, beforePhotos, beforeNote, partPhotos, repairNote, afterPhotos, afterNote, paymentModalConfig, showVisit2Modal]);

    const beforeCamRef = useRef(null);
    const beforeGalleryRef = useRef(null);
    const partCamRef = useRef(null);
    const partGalleryRef = useRef(null);
    const afterCamRef = useRef(null);
    const afterGalleryRef = useRef(null);

    const fetchDetail = useCallback(async () => {
        if (!initialJob?.id || !partner?.id) return;
        const detailUrl = `/api/partner/jobs/${initialJob.id}?technicianId=${encodeURIComponent(partner.id)}`;
        const applyDetailJson = (json) => {
            if (json?.success && json.job) {
                setJob(json.job);
                setPipelineGates(json.pipelineGates || {});
                setFinanceCfg(json.finance || {});
                setTierCfg(json.tierCfg || {});
                setInspectionFee(json.inspectionFee ?? 299);
                setVerifiedOtps(json.verifiedOtps || {});
            }
        };

        const cached = getCachedJson(detailUrl);
        if (cached?.success && cached.job) {
            applyDetailJson(cached);
            setLoading(false);
        } else {
            setLoading(true);
        }

        try {
            const res = await apiCall(detailUrl, {
                headers: { 'x-session-token': sessionToken || '' },
                cache: 'no-store',
            });
            const json = await res.json();
            applyDetailJson(json);
        } catch (err) {
            console.warn('[PartnerJobDetail] hydrate failed:', err);
        } finally {
            setLoading(false);
        }
    }, [initialJob?.id, partner?.id, sessionToken]);

    useEffect(() => {
        fetchDetail();
        refreshOfflineSummary();
        const onSyncDone = () => { refreshOfflineSummary(); fetchDetail(); };
        window.addEventListener('offline-queue-changed', refreshOfflineSummary);
        window.addEventListener('offline-sync-error', refreshOfflineSummary);
        window.addEventListener('offline-sync-complete', onSyncDone);
        window.scrollTo({ top: 0, behavior: 'auto' });
        return () => {
            window.removeEventListener('offline-queue-changed', refreshOfflineSummary);
            window.removeEventListener('offline-sync-error', refreshOfflineSummary);
            window.removeEventListener('offline-sync-complete', onSyncDone);
        };
    }, [fetchDetail, refreshOfflineSummary]);

    const isOnWay = Boolean(
        job?.on_way_at &&
        (!job?.arrived_at || new Date(job.on_way_at) > new Date(job.arrived_at))
    );

    // Register Android back-button handler for Job Detail & sub-modals
    useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const handler = () => {
            if (closeModalConfig) {
                setCloseModalConfig(null);
                return;
            }
            if (paymentModalConfig) {
                setPaymentModalConfig(null);
                return;
            }
            if (showVisit2Modal) {
                setShowVisit2Modal(false);
                return;
            }
            if (showInspectionModal) {
                setShowInspectionModal(false);
                return;
            }
            if (showCalculator) {
                setShowCalculator(null);
                return;
            }
            if (onClose) onClose();
        };
        window.__partnerBackHandlers = [...(window.__partnerBackHandlers || []), handler];
        return () => {
            window.__partnerBackHandlers = (window.__partnerBackHandlers || []).filter(h => h !== handler);
        };
    }, [closeModalConfig, paymentModalConfig, showVisit2Modal, showInspectionModal, showCalculator, onClose]);

    // Native Background GPS Activation when Partner is actively en-route or working on job
    useEffect(() => {
        const bridge = getNativeGpsBridge();
        if (!bridge?.setPartnerTripActive) return undefined;
        const active = Boolean(job?.id && (isOnWay || job?.status === 'work_in_progress'));
        bridge.setPartnerTripActive({
            active,
            jobId: job?.id ? String(job.id) : '',
        }).catch(() => {});
        return () => {
            bridge.setPartnerTripActive({ active: false, jobId: '' }).catch(() => {});
        };
    }, [job?.id, job?.status, isOnWay]);

    // Live GPS Broadcaster — active BOTH while traveling (`isOnWay`) AND during `work_in_progress`
    useEffect(() => {
        if (!job?.id || (!isOnWay && job?.status !== 'work_in_progress')) return;
        if (typeof navigator === 'undefined' || !navigator.geolocation) return;

        const channel = supabase.channel(`tracking:job_${job.id}`, {
            config: { broadcast: { self: true, ack: false } },
        });
        channel.subscribe();

        const watchId = navigator.geolocation.watchPosition(
            (pos) => {
                const { latitude, longitude } = pos.coords;
                const propLat = job?.property?.latitude;
                const propLng = job?.property?.longitude;
                const distMeters = (propLat && propLng)
                    ? Math.round(haversineKm(latitude, longitude, Number(propLat), Number(propLng)) * 1000)
                    : null;
                setGpsStatus({ lat: latitude, lng: longitude, distMeters, error: null });
                channel.send({
                    type: 'broadcast',
                    event: 'location_update',
                    payload: { latitude, longitude, timestamp: new Date().toISOString() },
                });
            },
            (err) => setGpsStatus(prev => ({ ...prev, error: err.message })),
            { enableHighAccuracy: true, maximumAge: 10000, timeout: 5000 }
        );

        return () => {
            navigator.geolocation.clearWatch(watchId);
            supabase.removeChannel(channel);
        };
    }, [job?.id, job?.status, isOnWay, job?.property?.latitude, job?.property?.longitude]);

    const callPartnerJobApi = async (payload) => {
        const res = await apiCall(`/api/partner/jobs/${job.id}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'x-session-token': sessionToken || '',
            },
            body: JSON.stringify({ ...payload, technicianId: partner?.id }),
        });
        const json = await res.json();
        if (!res.ok && !json.queued) {
            throw new Error(json.error || 'Action failed');
        }
        return json;
    };

    const handleSendOtp = async (purpose, snapshot = {}) => {
        setBusyAction(true);
        setOtpFeedbackMsg('');
        try {
            const res = await fetch(`/api/partner/jobs/${job.id}/otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-session-token': sessionToken || '' },
                body: JSON.stringify({
                    action: 'send',
                    purpose,
                    technicianId: partner?.id,
                    payloadSnapshot: snapshot,
                }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) throw new Error(json.error || 'Failed to send OTP');
            setOtpFeedbackMsg(json.smsSent
                ? `SMS OTP sent to ${json.phoneMasked}`
                : `OTP sent to Customer App / Notification (${json.phoneMasked})`);
        } catch (err) {
            alert(err.message);
        } finally {
            setBusyAction(false);
        }
    };

    const handleRequestOverride = async (purpose) => {
        const reason = window.prompt('Why is Customer unable to receive SMS OTP? (e.g. No signal / Landline / Phone dead)');
        if (!reason) return;
        setBusyAction(true);
        try {
            const res = await fetch(`/api/partner/jobs/${job.id}/otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-session-token': sessionToken || '' },
                body: JSON.stringify({
                    action: 'request_override',
                    purpose,
                    reason,
                    technicianId: partner?.id,
                }),
            });
            const json = await res.json();
            alert(json.message || 'Admin notified. Call Admin Support to get your temporary 6-digit Override Code.');
        } catch (err) {
            alert(err.message);
        } finally {
            setBusyAction(false);
        }
    };

    const getCurrentCoords = () => new Promise((resolve) => {
        if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null);
        navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
            () => resolve(null),
            { enableHighAccuracy: true, timeout: 5000 }
        );
    });

    const handlePhotoCapture = async (event, setter, prefix) => {
        const files = Array.from(event.target.files || []).filter(f => f && f.size > 0);
        try {
            for (const f of files) {
                const url = await uploadOrQueueFile(f, `${prefix}_${Date.now()}.jpg`);
                setter(prev => [...prev, url]);
            }
            setArrivalErrorMsg('');
        } catch (err) {
            alert(err?.message || 'Unable to save photo locally. Please try capturing again.');
        } finally {
            event.target.value = '';
            refreshOfflineSummary();
        }
    };

    const renderPhotoPicker = ({ photos, setPhotos, camRef, galleryRef, captureLabel, prefix }) => (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {photos.map((u, i) => (
                <div key={`${prefix}-${i}`} style={{ position: 'relative' }}>
                    <OfflineAwareThumb src={u} />
                    <button
                        type="button"
                        onClick={() => setPhotos(prev => prev.filter((_, idx) => idx !== i))}
                        aria-label="Remove photo"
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
            ))}
            <button
                type="button"
                onClick={() => camRef.current?.click()}
                style={{ width: 64, height: 64, borderRadius: 10, border: '1.5px dashed #94a3b8', background: '#f8fafc', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, cursor: 'pointer', fontSize: 10, fontWeight: 700, color: '#334155' }}
            >
                <Camera size={18} /> {captureLabel}
            </button>
            <button
                type="button"
                onClick={() => galleryRef.current?.click()}
                style={{ width: 64, height: 64, borderRadius: 10, border: '1.5px dashed #6366f1', background: '#eef2ff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, cursor: 'pointer', fontSize: 10, fontWeight: 700, color: '#3730a3' }}
            >
                <Upload size={17} /> Import
            </button>
            <input ref={camRef} type="file" accept="image/*" capture="environment" multiple onChange={e => handlePhotoCapture(e, setPhotos, prefix)} style={{ display: 'none' }} />
            <input ref={galleryRef} type="file" accept="image/*" multiple onChange={e => handlePhotoCapture(e, setPhotos, prefix)} style={{ display: 'none' }} />
        </div>
    );

    const handleStartTrip = async () => {
        setBusyAction(true);
        try {
            const coords = await getCurrentCoords();
            await callPartnerJobApi({
                action: 'mark_on_way',
                latitude: coords?.lat,
                longitude: coords?.lng,
            });
            await fetchDetail();
            if (onJobUpdate) onJobUpdate();
        } catch (err) {
            alert(err.message);
        } finally {
            setBusyAction(false);
        }
    };

    const handleSavePropertyPin = async () => {
        setBusyAction(true);
        try {
            const coords = await getCurrentCoords();
            if (!coords) throw new Error('Unable to read GPS coordinates.');
            await callPartnerJobApi({ action: 'verify_location', latitude: coords.lat, longitude: coords.lng });
            await fetchDetail();
        } catch (err) {
            alert(err.message);
        } finally {
            setBusyAction(false);
        }
    };

    const handleConfirmArrival = async () => {
        setArrivalErrorMsg('');
        if (pipelineGates.requireBeforeAfterPhotos !== false && beforePhotos.length === 0) {
            const msg = 'Capture or import at least 1 before photo before marking arrived.';
            setArrivalErrorMsg(msg);
            alert(msg);
            return;
        }
        setBusyAction(true);
        try {
            const resolved = beforePhotos.length > 0
                ? await resolveOfflineMediaUrls(beforePhotos)
                : { urls: [], allResolved: true };
            if (resolved.urls.length > 0) {
                setBeforePhotos(resolved.urls);
            }

            const coords = gpsStatus.lat ? { lat: gpsStatus.lat, lng: gpsStatus.lng } : await getCurrentCoords();
            const res = await callPartnerJobApi({
                action: 'mark_arrived',
                latitude: coords?.lat,
                longitude: coords?.lng,
                beforePhotos: resolved.urls,
                beforeNote,
                otpCode: startOtpCode.trim() || undefined,
            });
            if (res?.queued) {
                setArrivalErrorMsg('Device is offline — check-in & photos queued for sync when signal returns.');
                refreshOfflineSummary();
                return;
            }
            if (res?.job) {
                setJob(res.job);
            }
            if (offlineSummary.failedCount > 0) {
                discardFailedOfflineItems();
            }
            clearPartnerJobDraftKeys(draftJobId, ['beforePhotos', 'beforeNote']);
            setBeforePhotos([]);
            setBeforeNote('');
            setStartOtpCode('');
            await fetchDetail();
            refreshOfflineSummary();
            if (onJobUpdate) onJobUpdate();
        } catch (err) {
            const msg = err?.message || 'Doorstep check-in failed';
            setArrivalErrorMsg(msg);
            alert(msg);
        } finally {
            setBusyAction(false);
        }
    };

    const handleSubmitQuote = async (payload) => {
        setBusyAction(true);
        try {
            const res = await callPartnerJobApi({
                action: 'submit_quote',
                revisionType: showCalculator === 'addon' ? 'addon' : 'initial',
                ...payload,
            });
            setShowCalculator(null);
            if (res.needsCompanyApproval) {
                alert('Submitted for Sorted Company Price Approval. Once Admin approves, Customer OTP will be sent automatically.');
            } else {
                setOtpFeedbackMsg('Quote saved & Customer Approval OTP sent.');
            }
            await fetchDetail();
            if (onJobUpdate) onJobUpdate();
        } catch (err) {
            alert(err.message);
        } finally {
            setBusyAction(false);
        }
    };

    const revisions = useMemo(() => job?.quote_revisions || [], [job]);
    const latestRevision = revisions[0] || null;
    const latestApprovedRevision = revisions.find(r => r.customer_approval_status === 'approved') || null;
    const pendingAddonRevision = revisions.find(r => r.revision_type === 'addon' && r.customer_approval_status === 'pending' && r.company_approval_status !== 'rejected') || null;

    const receipts = job?.receipts || [];
    const totalPaid = receipts.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const activeInvoice = (job?.sales_invoices || []).find(inv => inv.status !== 'cancelled') || null;
    const hasAfterPhotos = Boolean((job?.interactions || []).some(i => i.type === 'after-photos-uploaded'));

    const approvedTotal = Number(latestApprovedRevision?.subtotal || 0);
    const remainingQuoteBalance = Math.max(0, approvedTotal - totalPaid);
    const maxAdvanceTotal = Math.round((approvedTotal * Number(financeCfg.maxAdvanceCapPercent ?? 50)) / 100);
    const remainingAdvanceAllowance = Math.max(0, maxAdvanceTotal - totalPaid);

    const statusCfg = getStatusConfig(job?.status);
    const customerPhone = job?.customer?.mobile || job?.customer?.phone || job?.customer_phone || job?.mobile || '';
    const addressLine = [job?.property?.flat_number, job?.property?.building_name, job?.property?.address, job?.property?.locality, job?.property?.pincode].filter(Boolean).join(', ') || job?.address || 'Address pending';

    return (
        <div style={{ minHeight: '100dvh', backgroundColor: '#f8fafc', color: '#0f172a', paddingBottom: 'calc(44px + env(safe-area-inset-bottom))' }}>
            {/* Top Sticky Header */}
            <div style={{ position: 'sticky', top: 0, zIndex: 50, backgroundColor: '#ffffff', borderBottom: '1px solid #e2e8f0', padding: '12px 16px', paddingTop: 'calc(12px + env(safe-area-inset-top))' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <button type="button" onClick={onClose} style={{ border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', borderRadius: 10, padding: '7px 10px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700, fontSize: 12.5, color: '#0f172a' }}>
                        <ArrowLeft size={16} /> Back
                    </button>
                    <div style={{ textAlign: 'center', flex: 1 }}>
                        <div style={{ fontSize: 14, fontWeight: 800 }}>Job #{job?.job_number || job?.id?.slice(0, 6)}</div>
                        <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 999, fontSize: 10.5, fontWeight: 800, backgroundColor: statusCfg.bg, color: statusCfg.color }}>
                            {statusCfg.label}
                        </span>
                    </div>
                    <button type="button" onClick={fetchDetail} disabled={loading} style={{ border: '1px solid #cbd5e1', backgroundColor: '#fff', borderRadius: 10, padding: 8, cursor: 'pointer', color: '#334155' }}>
                        <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                    </button>
                </div>

                {/* Sub-tabs */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginTop: 10 }}>
                    {[
                        { id: 'pipeline', label: 'Execution Flow' },
                        { id: 'visits', label: 'Visits & Timeline' },
                        { id: 'billing', label: 'Quotes & Bills' },
                    ].map(t => (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setSubTab(t.id)}
                            style={{
                                padding: '8px 6px', borderRadius: 9, fontSize: 12, fontWeight: 700, cursor: 'pointer',
                                border: subTab === t.id ? '1px solid #0f172a' : '1px solid #e2e8f0',
                                backgroundColor: subTab === t.id ? '#0f172a' : '#f8fafc',
                                color: subTab === t.id ? '#ffffff' : '#475569',
                            }}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
            </div>

            <div style={{ padding: 14, maxWidth: 480, margin: '0 auto', display: 'grid', gap: 12 }}>
                {/* Persistent Offline Photo Queue Banner */}
                {(offlineSummary.photoCount > 0 || offlineSummary.queueCount > 0 || offlineSummary.lastError) && (
                    <div style={{ padding: '10px 12px', borderRadius: 12, backgroundColor: offlineSummary.failedCount > 0 ? '#fef2f2' : '#fffbeb', border: offlineSummary.failedCount > 0 ? '1px solid #fecaca' : '1px solid #fde68a', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <div style={{ fontSize: 12, color: offlineSummary.failedCount > 0 ? '#991b1b' : '#92400e', fontWeight: 700, display: 'grid', gap: 2 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <WifiOff size={15} />
                                <span>{offlineSummary.photoCount} offline photo(s) / {offlineSummary.queueCount} pending sync</span>
                            </div>
                            {offlineSummary.lastError && (
                                <span style={{ fontSize: 11, fontWeight: 600 }}>{offlineSummary.lastError}</span>
                            )}
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                            {offlineSummary.failedCount > 0 && (
                                <button
                                    type="button"
                                    onClick={() => { discardFailedOfflineItems(); refreshOfflineSummary(); }}
                                    style={{ padding: '5px 9px', borderRadius: 8, border: '1px solid #fca5a5', backgroundColor: '#ffffff', color: '#991b1b', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}
                                >
                                    Dismiss
                                </button>
                            )}
                            <button type="button" onClick={() => syncOfflineQueue().then(refreshOfflineSummary)} style={{ padding: '5px 10px', borderRadius: 8, border: 'none', backgroundColor: offlineSummary.failedCount > 0 ? '#b91c1c' : '#b45309', color: '#fff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}>
                                Sync Now
                            </button>
                        </div>
                    </div>
                )}

                {otpFeedbackMsg && (
                    <div style={{ padding: '10px 12px', borderRadius: 10, backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', fontSize: 12.5, fontWeight: 700 }}>
                        ✓ {otpFeedbackMsg}
                    </div>
                )}

                {/* Customer Summary Card */}
                <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <div>
                            <div style={{ fontSize: 16, fontWeight: 800 }}>{job?.customer?.name || job?.customer_name || 'Customer'}</div>
                            <div style={{ fontSize: 12.5, color: '#475569', marginTop: 2 }}>
                                {[job?.category || job?.appliance, job?.brand, job?.issue].filter(Boolean).join(' · ')}
                            </div>
                        </div>
                        <span style={{ fontSize: 10.5, fontWeight: 800, padding: '3px 8px', borderRadius: 6, backgroundColor: '#f1f5f9', color: '#334155', textTransform: 'uppercase' }}>
                            {(job?.job_type || 'repair') === 'repair' ? 'Repair · 90d Warranty' : `${job?.job_type || 'Service'} · 0d Warranty`}
                        </span>
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 8, display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                        <MapPin size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                        <span>{addressLine}</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12 }}>
                        {customerPhone && (
                            <a href={`tel:${customerPhone}`} style={{ padding: '9px', borderRadius: 10, backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', color: '#0f172a', fontWeight: 700, fontSize: 12.5, textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                                <Phone size={14} /> Call Cx
                            </a>
                        )}
                        <a
                            href={job?.property?.latitude && job?.property?.longitude
                                ? `https://www.google.com/maps/dir/?api=1&destination=${job.property.latitude},${job.property.longitude}`
                                : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressLine)}`}
                            target="_blank"
                            rel="noreferrer"
                            style={{ padding: '9px', borderRadius: 10, backgroundColor: '#0f172a', color: '#ffffff', fontWeight: 700, fontSize: 12.5, textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                        >
                            <Navigation size={14} /> Navigate
                        </a>
                    </div>
                </div>

                {/* ═══════════════ EXECUTION PIPELINE TAB ═══════════════ */}
                {subTab === 'pipeline' && (
                    <>
                        {/* STAGE 1: SCHEDULED / VISIT 2 HEADING OUT */}
                        {(job?.status === 'scheduled' || job?.status === 'parts_ordered') && !isOnWay && (
                            <div style={{ backgroundColor: '#ffffff', border: '1.5px solid #0f172a', borderRadius: 14, padding: 16 }}>
                                <h3 style={{ margin: '0 0 6px', fontSize: 15.5, fontWeight: 800 }}>
                                    {job.status === 'parts_ordered' ? `Ready for Visit 2 (${job.visit2_scheduled_date || 'Confirmed'})` : 'Ready to Start Trip?'}
                                </h3>
                                <p style={{ margin: '0 0 12px', fontSize: 12.5, color: '#475569', lineHeight: 1.5 }}>
                                    Tapping Start Trip begins live en-route GPS tracking for the customer and locks last-minute cancellations.
                                </p>
                                <button type="button" onClick={handleStartTrip} disabled={busyAction} style={{ width: '100%', padding: 13, borderRadius: 12, border: 'none', backgroundColor: '#0f172a', color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>
                                    {busyAction ? 'Starting Trip...' : 'Start Job & Share En-Route GPS'}
                                </button>
                            </div>
                        )}

                        {/* STAGE 2: ON THE WAY -> ARRIVAL + GEOFENCE + START OTP + BEFORE PHOTOS */}
                        {isOnWay && job?.status !== 'closed' && job?.status !== 'cancelled' && (
                            <div style={{ backgroundColor: '#ffffff', border: '1.5px solid #4f46e5', borderRadius: 14, padding: 16, display: 'grid', gap: 12 }}>
                                <div style={{ fontSize: 15, fontWeight: 800, color: '#312e81' }}>Doorstep Arrival Check-In</div>

                                <div style={{ padding: 10, borderRadius: 10, backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', fontSize: 12 }}>
                                    {job?.property?.latitude && job?.property?.longitude ? (
                                        <div>
                                            Geofence Limit: <strong>{pipelineGates.maxGeofenceMeters || 300}m</strong> ·{' '}
                                            {gpsStatus.distMeters !== null
                                                ? <strong style={{ color: gpsStatus.distMeters <= (pipelineGates.maxGeofenceMeters || 300) ? '#047857' : '#dc2626' }}>Currently {gpsStatus.distMeters}m away</strong>
                                                : 'Acquiring GPS lock...'}
                                        </div>
                                    ) : (
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                            <span>Customer GPS pin not verified yet.</span>
                                            <button type="button" onClick={handleSavePropertyPin} style={{ padding: '5px 10px', borderRadius: 8, border: 'none', backgroundColor: '#0f172a', color: '#fff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>
                                                Pin Here Now
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* Before Photos (Basement IndexedDB Offline Safe + Gallery Import) */}
                                <div>
                                    <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>Before Photos * ({beforePhotos.length} captured)</div>
                                    {renderPhotoPicker({
                                        photos: beforePhotos,
                                        setPhotos: setBeforePhotos,
                                        camRef: beforeCamRef,
                                        galleryRef: beforeGalleryRef,
                                        captureLabel: 'Capture',
                                        prefix: 'before',
                                    })}
                                    <input type="text" placeholder="Initial inspection note (optional)" value={beforeNote} onChange={e => setBeforeNote(e.target.value)} style={{ width: '100%', marginTop: 8, padding: 9, borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 12.5, boxSizing: 'border-box' }} />
                                </div>

                                {arrivalErrorMsg && (
                                    <div style={{ padding: '9px 11px', borderRadius: 9, backgroundColor: '#fef2f2', border: '1px solid #fca5a5', color: '#991b1b', fontSize: 12, fontWeight: 700, lineHeight: 1.4 }}>
                                        {arrivalErrorMsg}
                                    </div>
                                )}

                                {pipelineGates.requireStartOtp !== false && (
                                    <div style={{ padding: 12, borderRadius: 12, backgroundColor: '#f8fafc', border: '1px solid #cbd5e1' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                            <span style={{ fontSize: 12.5, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 5 }}>
                                                <KeyRound size={14} /> Customer Start-Job OTP
                                            </span>
                                            <button type="button" onClick={() => handleSendOtp('start_job')} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #0f172a', background: '#fff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>
                                                Send OTP
                                            </button>
                                        </div>
                                        <input type="text" inputMode="numeric" maxLength={6} placeholder="4-digit Customer OTP" value={startOtpCode} onChange={e => setStartOtpCode(e.target.value)} style={{ width: '100%', padding: 10, borderRadius: 9, border: '1px solid #94a3b8', textAlign: 'center', fontSize: 16, fontWeight: 800, letterSpacing: 4, boxSizing: 'border-box' }} />
                                        <button type="button" onClick={() => handleRequestOverride('start_job')} style={{ marginTop: 6, background: 'none', border: 'none', color: '#b45309', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', textDecoration: 'underline', padding: 0 }}>
                                            No SMS Signal? Request Admin Override
                                        </button>
                                    </div>
                                )}

                                <button type="button" onClick={handleConfirmArrival} disabled={busyAction} style={{ width: '100%', padding: 13, borderRadius: 12, border: 'none', backgroundColor: '#4f46e5', color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>
                                    {busyAction ? 'Verifying Arrival...' : 'Verify OTP & Mark Arrived'}
                                </button>
                            </div>
                        )}

                        {/* STAGE 3: DIAGNOSING & QUOTING */}
                        {job?.status === 'diagnosing_quoting' && !isOnWay && (
                            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 16, display: 'grid', gap: 10 }}>
                                <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 800 }}>Inspection Complete — Next Step</h3>
                                <button type="button" onClick={() => setShowCalculator('initial')} style={{ width: '100%', padding: 13, borderRadius: 12, border: 'none', backgroundColor: '#0f172a', color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                                    <Wrench size={16} /> Build Website Rate-Card Estimate
                                </button>
                                <button type="button" onClick={() => setShowInspectionModal(true)} style={{ width: '100%', padding: 12, borderRadius: 12, border: '1px solid #fca5a5', backgroundColor: '#fef2f2', color: '#991b1b', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
                                    Customer Declined Repair → Inspection Fee Invoice (₹{inspectionFee})
                                </button>
                            </div>
                        )}

                        {/* STAGE 4: AWAITING COMPANY APPROVAL */}
                        {job?.status === 'awaiting_company_approval' && (
                            <div style={{ backgroundColor: '#fffbeb', border: '1.5px solid #f59e0b', borderRadius: 14, padding: 16 }}>
                                <div style={{ fontSize: 15, fontWeight: 800, color: '#92400e', display: 'flex', alignItems: 'center', gap: 7 }}>
                                    <ShieldAlert size={18} /> Waiting for Sorted Company Price Approval
                                </div>
                                <p style={{ fontSize: 12.5, color: '#78350f', lineHeight: 1.5, margin: '6px 0 12px' }}>
                                    Your quote contains out-of-price-list part(s). Once Admin approves or sets the customer rate, the Approval OTP will be sent to the customer automatically.
                                </p>
                                <button type="button" onClick={fetchDetail} style={{ padding: '8px 14px', borderRadius: 9, border: 'none', backgroundColor: '#b45309', color: '#fff', fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}>
                                    Check Approval Status
                                </button>
                            </div>
                        )}

                        {/* STAGE 5: QUOTATION SENT -> CUSTOMER OTP APPROVAL */}
                        {job?.status === 'quotation_sent' && latestRevision && (
                            <div style={{ backgroundColor: '#ffffff', border: '1.5px solid #0f172a', borderRadius: 14, padding: 16, display: 'grid', gap: 12 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ fontSize: 14.5, fontWeight: 800 }}>Quote v{latestRevision.version} Sent to Customer</span>
                                    <span style={{ fontSize: 16, fontWeight: 900 }}>₹{Number(latestRevision.subtotal || 0).toLocaleString('en-IN')}</span>
                                </div>
                                <div style={{ fontSize: 11.5, color: '#047857', fontWeight: 700 }}>
                                    ✓ Inspection fee automatically waived if repair is approved
                                </div>

                                <div style={{ padding: 12, borderRadius: 12, backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', display: 'grid', gap: 8 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <span style={{ fontSize: 12.5, fontWeight: 800 }}>Customer Quote Approval OTP</span>
                                        <button type="button" onClick={() => handleSendOtp('approve_quote', { total_amount: Number(latestRevision.subtotal || 0), quotation_id: latestRevision.quotation_id })} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #0f172a', background: '#fff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>
                                            Resend OTP
                                        </button>
                                    </div>
                                    <input type="text" inputMode="numeric" maxLength={6} placeholder="Enter Quote Approval OTP" value={quoteOtpCode} onChange={e => setQuoteOtpCode(e.target.value)} style={{ width: '100%', padding: 11, borderRadius: 9, border: '1px solid #94a3b8', textAlign: 'center', fontSize: 16, fontWeight: 800, letterSpacing: 4, boxSizing: 'border-box' }} />
                                    <button type="button" onClick={() => handleRequestOverride('approve_quote')} style={{ background: 'none', border: 'none', color: '#b45309', fontSize: 11.5, fontWeight: 700, textAlign: 'left', textDecoration: 'underline', cursor: 'pointer', padding: 0 }}>
                                        Customer cannot receive SMS? Request Admin Override
                                    </button>
                                </div>

                                <button
                                    type="button"
                                    disabled={busyAction}
                                    onClick={async () => {
                                        setBusyAction(true);
                                        try {
                                            await callPartnerJobApi({ action: 'verify_quote_otp', revisionId: latestRevision.id, otpCode: quoteOtpCode.trim() });
                                            setQuoteOtpCode('');
                                            await fetchDetail();
                                            if (onJobUpdate) onJobUpdate();
                                        } catch (err) { alert(err.message); }
                                        finally { setBusyAction(false); }
                                    }}
                                    style={{ width: '100%', padding: 13, borderRadius: 12, border: 'none', backgroundColor: '#166534', color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}
                                >
                                    Verify Quote OTP &amp; Start Repair
                                </button>
                                <button type="button" onClick={() => setShowInspectionModal(true)} style={{ width: '100%', padding: 11, borderRadius: 10, border: '1px solid #fca5a5', backgroundColor: '#fef2f2', color: '#991b1b', fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}>
                                    Customer Denied Quote → Charge Inspection Fee (₹{inspectionFee})
                                </button>
                            </div>
                        )}

                        {/* STAGE 6: WORK IN PROGRESS (OR PARTS ORDERED) */}
                        {(job?.status === 'work_in_progress' || job?.status === 'parts_ordered') && !isOnWay && (
                            <div style={{ display: 'grid', gap: 12 }}>
                                {/* Active Scope & Balance Card */}
                                <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 14 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                        <span style={{ fontSize: 13, fontWeight: 800 }}>Approved Scope (v{latestApprovedRevision?.version || 1})</span>
                                        <span style={{ fontSize: 16, fontWeight: 900, color: '#0f172a' }}>₹{approvedTotal.toLocaleString('en-IN')}</span>
                                    </div>
                                    <div style={{ fontSize: 12, color: '#475569' }}>
                                        Paid / Advance: <strong>₹{totalPaid.toLocaleString('en-IN')}</strong> · Balance Due: <strong style={{ color: '#0f172a' }}>₹{remainingQuoteBalance.toLocaleString('en-IN')}</strong>
                                    </div>

                                    {pendingAddonRevision && (
                                        <div style={{ marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: '#fffbeb', border: '1px solid #fde68a', display: 'grid', gap: 8 }}>
                                            <div style={{ fontSize: 12.5, fontWeight: 800, color: '#92400e' }}>
                                                Pending Mid-Job Add-On v{pendingAddonRevision.version}: +₹{Number(pendingAddonRevision.additional_amount || 0).toLocaleString('en-IN')} (New Total ₹{Number(pendingAddonRevision.subtotal || 0).toLocaleString('en-IN')})
                                            </div>
                                            {pendingAddonRevision.company_approval_status === 'pending' ? (
                                                <div style={{ fontSize: 12, color: '#b45309', fontWeight: 700 }}>Waiting for Company price approval...</div>
                                            ) : (
                                                <>
                                                    <input type="text" inputMode="numeric" maxLength={6} placeholder="Enter Add-On Approval OTP" value={addonOtpCode} onChange={e => setAddonOtpCode(e.target.value)} style={{ width: '100%', padding: 9, borderRadius: 8, border: '1px solid #f59e0b', textAlign: 'center', fontWeight: 800, letterSpacing: 4, boxSizing: 'border-box' }} />
                                                    <div style={{ display: 'flex', gap: 8 }}>
                                                        <button
                                                            type="button"
                                                            onClick={async () => {
                                                                setBusyAction(true);
                                                                try {
                                                                    await callPartnerJobApi({ action: 'verify_addon_otp', revisionId: pendingAddonRevision.id, otpCode: addonOtpCode.trim() });
                                                                    setAddonOtpCode('');
                                                                    await fetchDetail();
                                                                } catch (err) { alert(err.message); }
                                                                finally { setBusyAction(false); }
                                                            }}
                                                            style={{ flex: 2, padding: 9, borderRadius: 8, border: 'none', backgroundColor: '#047857', color: '#fff', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}
                                                        >
                                                            Verify Add-On OTP
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={async () => {
                                                                setBusyAction(true);
                                                                try {
                                                                    await callPartnerJobApi({ action: 'decline_addon', revisionId: pendingAddonRevision.id });
                                                                    await fetchDetail();
                                                                } catch (err) { alert(err.message); }
                                                                finally { setBusyAction(false); }
                                                            }}
                                                            style={{ flex: 1, padding: 9, borderRadius: 8, border: '1px solid #dc2626', backgroundColor: '#fff', color: '#dc2626', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}
                                                        >
                                                            Cx Declined (Keep v1)
                                                        </button>
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                    )}

                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12 }}>
                                        <button type="button" onClick={() => setShowCalculator('addon')} style={{ padding: 10, borderRadius: 10, border: '1px solid #0f172a', backgroundColor: '#fff', color: '#0f172a', fontWeight: 700, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                                            <PlusCircle size={14} /> Add-On Scope (v2)
                                        </button>
                                        {job.status === 'work_in_progress' && (
                                            <button type="button" onClick={() => setShowVisit2Modal(true)} style={{ padding: 10, borderRadius: 10, border: '1px solid #f59e0b', backgroundColor: '#fffbeb', color: '#92400e', fontWeight: 700, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                                                <Calendar size={14} /> Parts / Visit 2
                                            </button>
                                        )}
                                    </div>

                                    {latestApprovedRevision && remainingAdvanceAllowance > 0 && remainingQuoteBalance > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setPaymentModalConfig({
                                                amountLabel: 'advance',
                                                suggestedAmount: Math.min(remainingAdvanceAllowance, remainingQuoteBalance),
                                                maxAllowedAmount: Math.min(remainingAdvanceAllowance, remainingQuoteBalance),
                                                isInspectionOnly: false,
                                            })}
                                            style={{ width: '100%', marginTop: 8, padding: 10, borderRadius: 10, border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#0f172a', fontWeight: 700, fontSize: 12.5, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                                        >
                                            <Wallet size={14} /> Collect Part Advance (Cap {financeCfg.maxAdvanceCapPercent ?? 50}% = ₹{maxAdvanceTotal.toLocaleString('en-IN')})
                                        </button>
                                    )}
                                </div>

                                {/* After Photos + Final Payment + End-Job Closure */}
                                {job.status === 'work_in_progress' && (
                                    <div style={{ backgroundColor: '#ffffff', border: '1.5px solid #0f172a', borderRadius: 14, padding: 16, display: 'grid', gap: 12 }}>
                                        <div style={{ fontSize: 14.5, fontWeight: 800 }}>Complete Repair, Collect &amp; Close</div>

                                        {!hasAfterPhotos ? (
                                            <div style={{ display: 'grid', gap: 8 }}>
                                                {renderPhotoPicker({
                                                    photos: afterPhotos,
                                                    setPhotos: setAfterPhotos,
                                                    camRef: afterCamRef,
                                                    galleryRef: afterGalleryRef,
                                                    captureLabel: 'After Pic',
                                                    prefix: 'after',
                                                })}
                                                <input type="text" placeholder="Repair completion note (optional)" value={afterNote} onChange={e => setAfterNote(e.target.value)} style={{ padding: 9, borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 12.5 }} />
                                                <button
                                                    type="button"
                                                    disabled={afterPhotos.length === 0 || busyAction}
                                                    onClick={async () => {
                                                        setBusyAction(true);
                                                        try {
                                                            const resolved = await resolveOfflineMediaUrls(afterPhotos);
                                                            setAfterPhotos(resolved.urls);
                                                            const res = await callPartnerJobApi({ action: 'upload_after_photos', afterPhotos: resolved.urls, afterNote });
                                                            if (res?.queued) {
                                                                alert('Device is offline — After photos saved locally & queued to upload when signal returns.');
                                                                refreshOfflineSummary();
                                                                return;
                                                            }
                                                            clearPartnerJobDraftKeys(draftJobId, ['afterPhotos', 'afterNote']);
                                                            setAfterPhotos([]);
                                                            setAfterNote('');
                                                            await fetchDetail();
                                                            if (onJobUpdate) onJobUpdate();
                                                        } catch (err) { alert(err.message); }
                                                        finally { setBusyAction(false); }
                                                    }}
                                                    style={{ width: '100%', padding: 12, borderRadius: 10, border: 'none', backgroundColor: afterPhotos.length > 0 ? '#0f172a' : '#cbd5e1', color: '#fff', fontWeight: 800, fontSize: 13.5, cursor: 'pointer' }}
                                                >
                                                    Save After Photos ({afterPhotos.length})
                                                </button>
                                            </div>
                                        ) : (
                                            <div style={{ display: 'grid', gap: 8 }}>
                                                <div style={{ fontSize: 12.5, color: '#047857', fontWeight: 700 }}>✓ After photos uploaded</div>
                                                {remainingQuoteBalance > 0 ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => setPaymentModalConfig({
                                                            amountLabel: totalPaid > 0 ? 'final' : 'full',
                                                            suggestedAmount: remainingQuoteBalance,
                                                            maxAllowedAmount: remainingQuoteBalance,
                                                            isInspectionOnly: false,
                                                        })}
                                                        style={{ width: '100%', padding: 13, borderRadius: 12, border: 'none', backgroundColor: '#166534', color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}
                                                    >
                                                        Collect Remaining Balance ₹{remainingQuoteBalance.toLocaleString('en-IN')}
                                                    </button>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => setCloseModalConfig({ isInspectionOnly: false })}
                                                        style={{ width: '100%', padding: 13, borderRadius: 12, border: 'none', backgroundColor: '#0f172a', color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}
                                                    >
                                                        Verify End-Job OTP &amp; Close Job
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {job?.status === 'closed' && (
                            <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 14, padding: 16, textAlign: 'center', color: '#166534' }}>
                                <CheckCircle2 size={26} style={{ marginBottom: 6 }} />
                                <div style={{ fontSize: 15, fontWeight: 800 }}>Job Closed &amp; Settled</div>
                                <div style={{ fontSize: 12.5, marginTop: 4 }}>
                                    {job.warranty_days > 0 ? `Warranty Active: ${job.warranty_days} days (until ${job.warranty_expires_at ? new Date(job.warranty_expires_at).toLocaleDateString('en-IN') : ''})` : '0-Day Warranty Job'}
                                </div>
                            </div>
                        )}
                    </>
                )}

                {/* ═══════════════ VISITS & TIMELINE TAB ═══════════════ */}
                {subTab === 'visits' && (
                    <div style={{ display: 'grid', gap: 10 }}>
                        {(job?.interactions || []).map((int, idx) => (
                            <div key={int.id || idx} style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 12 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#64748b', marginBottom: 4 }}>
                                    <span style={{ fontWeight: 700, color: '#0f172a' }}>{int.performed_by_name || partner?.name}</span>
                                    <span>{int.timestamp ? new Date(int.timestamp).toLocaleString('en-IN') : ''}</span>
                                </div>
                                <div style={{ fontSize: 12.5, color: '#334155', lineHeight: 1.45 }}>{int.description || int.message}</div>
                                {Array.isArray(int.metadata?.attachments) && int.metadata.attachments.length > 0 && (
                                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                                        {int.metadata.attachments.map((url, k) => <OfflineAwareThumb key={k} src={url} />)}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}

                {/* ═══════════════ QUOTES & BILLS TAB ═══════════════ */}
                {subTab === 'billing' && (
                    <div style={{ display: 'grid', gap: 10 }}>
                        {revisions.map(rev => (
                            <div key={rev.id} style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 12 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 13 }}>
                                    <span>Quote v{rev.version} ({rev.revision_type})</span>
                                    <span>₹{Number(rev.subtotal || 0).toLocaleString('en-IN')}</span>
                                </div>
                                <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 4 }}>
                                    Company: <strong>{rev.company_approval_status}</strong> · Customer: <strong>{rev.customer_approval_status}</strong>
                                </div>
                            </div>
                        ))}
                        {activeInvoice && (
                            <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, padding: 12 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 13.5, color: '#166534' }}>
                                    <span>Invoice {activeInvoice.invoice_number}</span>
                                    <span>₹{Number(activeInvoice.total_amount || 0).toLocaleString('en-IN')}</span>
                                </div>
                                <div style={{ fontSize: 12, color: '#15803d', marginTop: 4 }}>
                                    Paid: ₹{Number(activeInvoice.paid_amount || 0).toLocaleString('en-IN')} · Status: {activeInvoice.status}
                                </div>
                            </div>
                        )}
                        {receipts.map(r => (
                            <div key={r.id} style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div>
                                    <div style={{ fontSize: 12.5, fontWeight: 700 }}>{r.receipt_number} · {r.payment_mode}</div>
                                    <div style={{ fontSize: 11, color: '#64748b' }}>{r.narration}</div>
                                </div>
                                <div style={{ fontSize: 14, fontWeight: 800, color: '#047857' }}>₹{Number(r.amount || 0).toLocaleString('en-IN')}</div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Inspection Denial Modal */}
            {showInspectionModal && (
                <div style={{ position: 'fixed', inset: 0, zIndex: 4100, backgroundColor: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                    <div style={{ width: '100%', maxWidth: 480, backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 'calc(22px + env(safe-area-inset-bottom))', display: 'grid', gap: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>Close with Inspection Fee (₹{zeroFeeOverride ? 0 : inspectionFee})</h3>
                            <button type="button" onClick={() => setShowInspectionModal(false)} style={{ border: 'none', background: 'none', cursor: 'pointer' }}><X size={20} /></button>
                        </div>
                        <select value={inspectionReason} onChange={e => setInspectionReason(e.target.value)} style={{ width: '100%', padding: 10, borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13 }}>
                            {DENIAL_REASONS.map(r => <option key={r} value={r}>{r}</option>)}
                        </select>
                        <div style={{ padding: 10, borderRadius: 10, backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', display: 'grid', gap: 8 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span style={{ fontSize: 12, fontWeight: 700 }}>Customer Denial OTP</span>
                                <button type="button" onClick={() => handleSendOtp('inspection_close', { inspection_fee: zeroFeeOverride ? 0 : inspectionFee, reason: inspectionReason })} style={{ padding: '4px 10px', borderRadius: 8, border: '1px solid #0f172a', background: '#fff', fontSize: 11.5, fontWeight: 700 }}>
                                    Send OTP
                                </button>
                            </div>
                            <input type="text" inputMode="numeric" maxLength={6} placeholder="Customer OTP / Admin Override Code" value={inspectionOtpCode} onChange={e => setInspectionOtpCode(e.target.value)} style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid #94a3b8', textAlign: 'center', fontWeight: 800, letterSpacing: 4, boxSizing: 'border-box' }} />
                            <label style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 6, color: '#92400e', fontWeight: 700 }}>
                                <input type="checkbox" checked={zeroFeeOverride} onChange={e => setZeroFeeOverride(e.target.checked)} />
                                Zero-Fee Closure (Requires Admin Override Code)
                            </label>
                        </div>
                        <button
                            type="button"
                            disabled={busyAction}
                            onClick={async () => {
                                setBusyAction(true);
                                try {
                                    const res = await callPartnerJobApi({
                                        action: 'prepare_inspection_invoice',
                                        reason: inspectionReason,
                                        otpCode: inspectionOtpCode.trim(),
                                        zeroFeeOverride,
                                    });
                                    setShowInspectionModal(false);
                                    await fetchDetail();
                                    if (res.feeAmount > 0) {
                                        setPaymentModalConfig({
                                            amountLabel: 'inspection',
                                            suggestedAmount: res.feeAmount,
                                            maxAllowedAmount: res.feeAmount,
                                            isInspectionOnly: true,
                                        });
                                    } else {
                                        setCloseModalConfig({ isInspectionOnly: true });
                                    }
                                } catch (err) { alert(err.message); }
                                finally { setBusyAction(false); }
                            }}
                            style={{ width: '100%', padding: 13, borderRadius: 12, border: 'none', backgroundColor: '#991b1b', color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}
                        >
                            Generate Inspection Invoice &amp; Proceed
                        </button>
                    </div>
                </div>
            )}

            {/* Visit 2 / Parts Ordered Modal */}
            {showVisit2Modal && (
                <div style={{ position: 'fixed', inset: 0, zIndex: 4100, backgroundColor: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                    <div style={{ width: '100%', maxWidth: 480, backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 'calc(22px + env(safe-area-inset-bottom))', display: 'grid', gap: 10 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>Schedule Visit 2 &amp; Part Sourcing</h3>
                            <button type="button" onClick={() => setShowVisit2Modal(false)} style={{ border: 'none', background: 'none', cursor: 'pointer' }}><X size={20} /></button>
                        </div>
                        {renderPhotoPicker({
                            photos: partPhotos,
                            setPhotos: setPartPhotos,
                            camRef: partCamRef,
                            galleryRef: partGalleryRef,
                            captureLabel: 'Part Pic',
                            prefix: 'part',
                        })}
                        <textarea rows={2} placeholder="Exact spare part specs needed..." value={repairNote} onChange={e => setRepairNote(e.target.value)} style={{ width: '100%', padding: 10, borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13, boxSizing: 'border-box' }} />
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                            <input type="date" value={visit2Date} onChange={e => setVisit2Date(e.target.value)} style={{ padding: 9, borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 12.5 }} />
                            <select value={visit2Slot} onChange={e => setVisit2Slot(e.target.value)} style={{ padding: 9, borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 12 }}>
                                {VISIT2_SLOTS.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                        </div>
                        {pipelineGates.requireVisit2CustomerConfirmation !== false && (
                            <div style={{ padding: 10, borderRadius: 10, backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', display: 'grid', gap: 8 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ fontSize: 12, fontWeight: 700 }}>Customer Visit 2 Slot OTP</span>
                                    <button type="button" onClick={() => handleSendOtp('confirm_visit2', { visit2_date: visit2Date, visit2_slot: visit2Slot })} style={{ padding: '4px 10px', borderRadius: 8, border: '1px solid #0f172a', background: '#fff', fontSize: 11.5, fontWeight: 700 }}>
                                        Send Visit 2 OTP
                                    </button>
                                </div>
                                <input type="text" inputMode="numeric" maxLength={6} placeholder="Enter Visit 2 Confirmation OTP" value={visit2OtpCode} onChange={e => setVisit2OtpCode(e.target.value)} style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid #94a3b8', textAlign: 'center', fontWeight: 800, letterSpacing: 4, boxSizing: 'border-box' }} />
                            </div>
                        )}
                        <button
                            type="button"
                            disabled={busyAction}
                            onClick={async () => {
                                setBusyAction(true);
                                try {
                                    const resolved = partPhotos.length > 0
                                        ? await resolveOfflineMediaUrls(partPhotos)
                                        : { urls: [] };
                                    if (resolved.urls.length > 0) {
                                        setPartPhotos(resolved.urls);
                                    }
                                    const res = await callPartnerJobApi({
                                        action: 'request_visit2',
                                        repairNote,
                                        partPhotos: resolved.urls,
                                        visit2Date,
                                        visit2Slot,
                                        otpCode: visit2OtpCode.trim(),
                                    });
                                    if (res?.queued) {
                                        alert('Device is offline — Visit 2 request & part photos queued for sync.');
                                        refreshOfflineSummary();
                                        return;
                                    }
                                    clearPartnerJobDraftKeys(draftJobId, ['partPhotos', 'repairNote', 'openSubModal']);
                                    setPartPhotos([]);
                                    setRepairNote('');
                                    setShowVisit2Modal(false);
                                    await fetchDetail();
                                    if (onJobUpdate) onJobUpdate();
                                } catch (err) { alert(err.message); }
                                finally { setBusyAction(false); }
                            }}
                            style={{ width: '100%', padding: 13, borderRadius: 12, border: 'none', backgroundColor: '#b45309', color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}
                        >
                            Confirm Visit 2 &amp; Mark Parts Ordered
                        </button>
                    </div>
                </div>
            )}

            {/* Website Rate Card Calculator */}
            {showCalculator && (
                <PartnerRateCardCalculator
                    jobCategory={job?.category || job?.appliance || 'ac'}
                    technicianId={partner?.id}
                    sessionToken={sessionToken}
                    mode={showCalculator}
                    existingApprovedTotal={approvedTotal}
                    onSubmitQuote={handleSubmitQuote}
                    onClose={() => setShowCalculator(null)}
                    submitting={busyAction}
                />
            )}

            {/* Dedicated Partner Collect Payment Flow */}
            {paymentModalConfig && (
                <PartnerCollectPaymentFlow
                    job={job}
                    partner={partner}
                    sessionToken={sessionToken}
                    amountLabel={paymentModalConfig.amountLabel}
                    suggestedAmount={paymentModalConfig.suggestedAmount}
                    maxAllowedAmount={paymentModalConfig.maxAllowedAmount}
                    advanceCapPercent={financeCfg.maxAdvanceCapPercent ?? 50}
                    jobSharePercent={tierCfg.jobSharePercent ?? 70}
                    isInspectionOnly={paymentModalConfig.isInspectionOnly}
                    onSuccess={async (res) => {
                        const wasInsp = paymentModalConfig.isInspectionOnly;
                        const wasFull = ['full', 'final', 'inspection'].includes(paymentModalConfig.amountLabel);
                        clearPartnerJobDraftKeys(draftJobId, ['paymentDraft', 'openSubModal']);
                        await fetchDetail();
                        if (onJobUpdate) onJobUpdate();
                        if (res?.belowNegativeLimit) {
                            alert(`Notice: Wallet balance is ₹${res.walletBalance}. Please recharge your Partner Wallet to keep receiving new job offers.`);
                        }
                        if (wasFull) {
                            setCloseModalConfig({ isInspectionOnly: wasInsp });
                        }
                    }}
                    onClose={() => {
                        clearPartnerJobDraftKeys(draftJobId, ['openSubModal']);
                        setPaymentModalConfig(null);
                    }}
                />
            )}

            {/* Dedicated Partner Close Call & End OTP Flow */}
            {closeModalConfig && (
                <PartnerCloseCallFlow
                    job={job}
                    partner={partner}
                    sessionToken={sessionToken}
                    isInspectionOnly={closeModalConfig.isInspectionOnly}
                    requireEndOtp={pipelineGates.requireEndOtp !== false}
                    onRequestOverride={handleRequestOverride}
                    onClosed={() => {
                        fetchDetail();
                        if (onJobUpdate) onJobUpdate();
                        onClose();
                    }}
                    onClose={() => setCloseModalConfig(null)}
                />
            )}
        </div>
    );
}
