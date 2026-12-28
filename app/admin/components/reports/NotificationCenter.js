'use client'

import { useState, useEffect } from 'react';
import {
    Bell, MessageSquare, Smartphone, Users, Zap, Clock,
    Plus, Trash2, Edit2, Check, X, Loader2, Save,
    CheckCircle, XCircle, AlertCircle, ChevronDown, ChevronUp,
    Send, Star, Eye, EyeOff, RefreshCw, Toggle, PenLine, Inbox, CalendarClock, Play
} from 'lucide-react';

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────
const CHANNELS = [
    { id: 'push', label: 'Web Push', icon: Smartphone, color: '#6366f1', description: 'Browser push notifications (Chrome, Edge, Android)' },
    { id: 'whatsapp', label: 'WhatsApp', icon: MessageSquare, color: '#22c55e', description: 'WhatsApp messages via API templates' },
];

const AUDIENCE_GROUPS = [
    { id: 'customers', label: 'Customers', color: '#3b82f6' },
    { id: 'technicians', label: 'Technicians', color: '#f59e0b' },
    { id: 'visitors', label: 'Website Visitors', color: '#8b5cf6' },
    { id: 'admins', label: 'Admins', color: '#ef4444' },
];

const JOB_EVENTS = [
    { id: 'job_created_admin', label: 'Job Created (Admin)', icon: '📝' },
    { id: 'job_assigned', label: 'Job Assigned to Technician', icon: '👷' },
    { id: 'job_started', label: 'Job Started', icon: '🔧' },
    { id: 'job_completed', label: 'Job Completed', icon: '✅' },
    { id: 'job_cancelled', label: 'Job Cancelled', icon: '❌' },
    { id: 'booking_created_website', label: 'New Booking from Website', icon: '🌐' },
    { id: 'booking_enquiry_captured', label: 'New Website Enquiry', icon: '📞' },
    { id: 'account_created_website', label: 'New Customer Registered', icon: '👤' },
    { id: 'appliance_created', label: 'Appliance Added', icon: '🔌' },
    { id: 'sales_invoice_created', label: 'Sales Invoice Created', icon: '🧾' },
    { id: 'quotation_sent', label: 'Quotation Sent', icon: '📄' },
    // Rental events
    { id: 'rental_contract_created', label: 'Rental Contract Created', icon: '📋' },
    { id: 'rent_due_reminder', label: 'Rent Due / Overdue Reminder', icon: '💰' },
    { id: 'rental_contract_expiring', label: 'Rental Final Month Follow-up (Call CX)', icon: '⏰' },
    { id: 'rental_contract_ended', label: 'Rental Contract Ended (Extend/Terminate)', icon: '⚠️' },
    // Payment events
    { id: 'payment_received_online', label: 'Payment Received (Online/Razorpay)', icon: '💳' },
    { id: 'payment_received_cash', label: 'Payment Received (Cash by Tech)', icon: '💵' },
    { id: 'payment_link_sent', label: 'Payment Link Sent to Customer', icon: '🔗' },
    { id: 'payment_partial', label: 'Partial Payment Recorded', icon: '⚡' },
    { id: 'invoice_generated', label: 'Invoice Generated', icon: '🧾' },
    { id: 'rental_terminated', label: 'Rental / AMC Contract Terminated', icon: '🚫' },
    // Partner onboarding events
    { id: 'partner_onboarding_started', label: 'Partner Started Onboarding', icon: '🤝' },
    { id: 'partner_application_submitted', label: 'Partner Application Submitted (Interview Stage)', icon: '📋' },
    // Support / Incoming email events
    { id: 'support_email_received', label: 'New Support Email Received (Admin Alert)', icon: '📧' },
];

const TEMPLATE_TYPES = [
    { id: 'job_notification', label: 'Job Notification', channel: 'both' },
    { id: 'booking_confirmation', label: 'Booking Confirmation', channel: 'both' },
    { id: 'partner_onboarding', label: 'Partner Onboarding / Application', channel: 'both' },
    { id: 'support_email', label: 'Support / Incoming Email Alert', channel: 'both' },
    { id: 'rental_followup', label: 'Rental Reminder / Follow-up', channel: 'both' },
    { id: 'invoice_whatsapp', label: 'Invoice Whatsapp Message', channel: 'whatsapp' },
    { id: 'quotation_whatsapp', label: 'Quotation Whatsapp Message', channel: 'whatsapp' },
    { id: 'quotation', label: 'Quotation Message', channel: 'whatsapp' },
    { id: 'payment_reminder', label: 'Payment Reminder', channel: 'whatsapp' },
    { id: 'feedback_request', label: 'Feedback Request', channel: 'both' },
    { id: 'job_completion', label: 'Job Completion', channel: 'both' },
    { id: 'general', label: 'General Announcement', channel: 'push' },
];

const STATUS_COLOR = { sent: '#10b981', failed: '#ef4444', skipped: '#f59e0b', pending: '#6366f1' };

// ─────────────────────────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────────────────────────
function TabButton({ id, label, icon: Icon, active, onClick, badge }) {
    return (
        <button
            onClick={() => onClick(id)}
            style={{
                display: 'flex', alignItems: 'center', gap: '8px',
                padding: '12px 20px', border: 'none', backgroundColor: 'transparent',
                color: active ? 'var(--color-primary)' : 'var(--text-secondary)',
                borderBottom: active ? '3px solid var(--color-primary)' : '3px solid transparent',
                cursor: 'pointer', fontSize: '14px', fontWeight: 600,
                transition: 'all 0.2s ease', whiteSpace: 'nowrap',
            }}
        >
            <Icon size={16} />
            {label}
            {badge !== undefined && (
                <span style={{
                    fontSize: '11px', padding: '1px 6px', borderRadius: '99px',
                    backgroundColor: active ? 'var(--color-primary)' : 'var(--bg-secondary)',
                    color: active ? 'white' : 'var(--text-secondary)', fontWeight: 700
                }}>{badge}</span>
            )}
        </button>
    );
}

function SectionCard({ children, title, subtitle, action }) {
    return (
        <div style={{
            backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-primary)',
            borderRadius: 'var(--radius-lg)', overflow: 'hidden', marginBottom: '20px'
        }}>
            {(title || action) && (
                <div style={{
                    padding: '16px 20px', borderBottom: '1px solid var(--border-primary)',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                }}>
                    <div>
                        {title && <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>{title}</h3>}
                        {subtitle && <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>{subtitle}</p>}
                    </div>
                    {action}
                </div>
            )}
            <div style={{ padding: '20px' }}>{children}</div>
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// Channels Tab
// ─────────────────────────────────────────────────────────────────────────────
function ChannelsTab({ channelSettings, onToggleChannel, adminDeviceCount, adminDevices = [], onRefreshDevices, smsDlt, onSaveSmsDlt }) {
    const [pushStatus, setPushStatus] = useState(() => (typeof window !== 'undefined' ? window.__sortedPushStatus : null));
    const [syncing, setSyncing] = useState(false);
    const [testing, setTesting] = useState(false);
    const [testResult, setTestResult] = useState(null);
    const [deletingId, setDeletingId] = useState(null);
    const [pruning, setPruning] = useState(false);
    const [deviceMsg, setDeviceMsg] = useState(null);
    const [smsDraft, setSmsDraft] = useState(() => smsDlt || {
        provider: 'disabled',
        apiKey: '',
        senderId: 'SRTSOL',
        entityId: '',
        templates: { start_job: '', approve_quote: '', approve_addon: '', confirm_visit2: '', inspection_close: '', end_job: '' },
    });
    const [savingSms, setSavingSms] = useState(false);
    const [smsMsg, setSmsMsg] = useState(null);

    useEffect(() => {
        if (smsDlt) setSmsDraft(smsDlt);
    }, [smsDlt]);

    useEffect(() => {
        const handler = (e) => setPushStatus(e.detail);
        window.addEventListener('push-status-changed', handler);
        if (window.__sortedPushStatus) setPushStatus(window.__sortedPushStatus);
        return () => window.removeEventListener('push-status-changed', handler);
    }, []);

    const handleEnablePush = () => {
        setSyncing(true);
        window.dispatchEvent(new Event('request-push-registration'));
        setTimeout(() => {
            setSyncing(false);
            if (onRefreshDevices) onRefreshDevices();
        }, 1500);
    };

    const handleSendTestPush = async () => {
        setTesting(true);
        setTestResult(null);
        try {
            const res = await fetch('/api/notifications/test', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: 'Sorted Admin Test Alert',
                    message: 'Web & Android APK push notifications are active!',
                }),
            });
            const data = await res.json();
            setTestResult(data);
            if (onRefreshDevices) onRefreshDevices();
        } catch (err) {
            setTestResult({ success: false, error: err.message });
        } finally {
            setTesting(false);
        }
    };

    const handleDeleteDevice = async (deviceId) => {
        setDeletingId(deviceId);
        setDeviceMsg(null);
        try {
            const res = await fetch(`/api/notifications/channels?id=${encodeURIComponent(deviceId)}`, {
                method: 'DELETE',
            });
            const data = await res.json();
            if (data.success) {
                setDeviceMsg({ ok: true, text: 'Removed device token.' });
                if (onRefreshDevices) onRefreshDevices();
            } else {
                setDeviceMsg({ ok: false, text: data.error || 'Failed to delete device token.' });
            }
        } catch (err) {
            setDeviceMsg({ ok: false, text: err.message });
        } finally {
            setDeletingId(null);
        }
    };

    const handlePruneLegacy = async () => {
        setPruning(true);
        setDeviceMsg(null);
        try {
            const res = await fetch('/api/notifications/channels?mode=prune_legacy&days=14', {
                method: 'DELETE',
            });
            const data = await res.json();
            if (data.success) {
                setDeviceMsg({ ok: true, text: `Cleaned ${data.deletedCount || 0} old unlabeled token(s).` });
                if (onRefreshDevices) onRefreshDevices();
            } else {
                setDeviceMsg({ ok: false, text: data.error || 'Cleanup failed.' });
            }
        } catch (err) {
            setDeviceMsg({ ok: false, text: err.message });
        } finally {
            setPruning(false);
        }
    };

    const legacyDeviceCount = (adminDevices || []).filter(
        d => !d.name || /^(admin|admin-id)$/i.test(String(d.name).trim())
    ).length;

    const isNative = Boolean(pushStatus?.isNative || (typeof window !== 'undefined' && window.Capacitor));
    const perm = pushStatus?.permission || (typeof window !== 'undefined' && typeof window.Notification !== 'undefined' ? window.Notification.permission : 'unknown');

    return (
        <div style={{ display: 'grid', gap: '16px' }}>
            <div style={{ padding: '12px 16px', backgroundColor: '#6366f110', borderRadius: 'var(--radius-md)', border: '1px solid #6366f130' }}>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>
                    Enable or disable notification channels globally. Settings are saved automatically; disabled channels won&apos;t send even if triggers are active.
                </p>
            </div>

            {CHANNELS.map(ch => {
                const Icon = ch.icon;
                const isOn = channelSettings[ch.id] !== false;
                return (
                    <SectionCard key={ch.id}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                                <div style={{
                                    width: '48px', height: '48px', borderRadius: '12px',
                                    backgroundColor: `${ch.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}>
                                    <Icon size={24} style={{ color: ch.color }} />
                                </div>
                                <div>
                                    <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>{ch.label}</h4>
                                    <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>{ch.description}</p>
                                    <span style={{
                                        marginTop: '6px', display: 'inline-block',
                                        fontSize: '11px', padding: '2px 8px', borderRadius: '99px', fontWeight: 700,
                                        backgroundColor: isOn ? '#10b98115' : '#ef444415',
                                        color: isOn ? '#10b981' : '#ef4444',
                                    }}>{isOn ? '● Active' : '○ Disabled'}</span>
                                </div>
                            </div>
                            <button
                                onClick={() => onToggleChannel(ch.id)}
                                style={{
                                    width: '52px', height: '28px', borderRadius: '99px',
                                    border: 'none', cursor: 'pointer', transition: 'all 0.3s ease',
                                    backgroundColor: isOn ? ch.color : 'var(--bg-secondary)',
                                    position: 'relative', flexShrink: 0
                                }}
                            >
                                <div style={{
                                    position: 'absolute', top: '4px',
                                    left: isOn ? '26px' : '4px',
                                    width: '20px', height: '20px', borderRadius: '50%',
                                    backgroundColor: 'white',
                                    transition: 'left 0.3s ease',
                                    boxShadow: '0 1px 4px rgba(0,0,0,0.3)'
                                }} />
                            </button>
                        </div>
                    </SectionCard>
                );
            })}

            {/* Admin Device Push Setup & Diagnostics (Web + APK) */}
            <SectionCard
                title="Admin Push Setup & Diagnostics (Web & Android APK)"
                subtitle="Verify push permission and send a test alert to all registered Admin Web & APK devices."
            >
                <div style={{ display: 'grid', gap: '14px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                        <div style={{ padding: '10px 12px', borderRadius: '8px', backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-primary)' }}>
                            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontWeight: 600 }}>THIS PLATFORM</div>
                            <div style={{ fontSize: '13px', fontWeight: 700, marginTop: '2px' }}>
                                {isNative ? '📱 Admin Android APK' : '🌐 Web Browser / PWA'}
                            </div>
                        </div>
                        <div style={{ padding: '10px 12px', borderRadius: '8px', backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-primary)' }}>
                            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontWeight: 600 }}>PERMISSION STATUS</div>
                            <div style={{
                                fontSize: '13px', fontWeight: 700, marginTop: '2px',
                                color: perm === 'granted' ? '#10b981' : perm === 'denied' ? '#ef4444' : '#f59e0b'
                            }}>
                                {perm === 'granted' ? '✓ Granted' : perm === 'denied' ? '✕ Blocked / Denied' : perm}
                            </div>
                        </div>
                        <div style={{ padding: '10px 12px', borderRadius: '8px', backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-primary)' }}>
                            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontWeight: 600 }}>REGISTERED ADMIN DEVICES</div>
                            <div style={{ fontSize: '13px', fontWeight: 700, marginTop: '2px', color: '#6366f1' }}>
                                {adminDeviceCount} token{adminDeviceCount === 1 ? '' : 's'}
                            </div>
                        </div>
                    </div>

                    {pushStatus?.error && (
                        <div style={{ padding: '10px 12px', borderRadius: '8px', backgroundColor: '#ef444412', border: '1px solid #ef444435', color: '#ef4444', fontSize: '12px' }}>
                            ⚠️ {pushStatus.error}
                        </div>
                    )}

                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        <button
                            type="button"
                            onClick={handleEnablePush}
                            disabled={syncing}
                            className="btn btn-secondary"
                            style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}
                        >
                            {syncing ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                            {syncing ? 'Syncing Token...' : 'Enable / Refresh Push on This Device'}
                        </button>
                        <button
                            type="button"
                            onClick={handleSendTestPush}
                            disabled={testing}
                            className="btn btn-primary"
                            style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}
                        >
                            {testing ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                            {testing ? 'Sending Test...' : 'Send Test Push to Admin Devices'}
                        </button>
                    </div>

                    {testResult && (
                        <div style={{
                            padding: '10px 14px', borderRadius: '8px', fontSize: '12px',
                            backgroundColor: testResult.success ? '#10b98112' : '#ef444412',
                            border: `1px solid ${testResult.success ? '#10b98135' : '#ef444435'}`,
                            color: testResult.success ? '#10b981' : '#ef4444',
                        }}>
                            {testResult.success
                                ? `✓ Sent to ${testResult.sent}/${testResult.totalTargets} admin device(s)${testResult.failed ? `, ${testResult.failed} failed` : ''}${testResult.prunedStale ? ` (pruned ${testResult.prunedStale} stale token(s))` : ''}.`
                                : `❌ ${testResult.error}`}
                        </div>
                    )}

                    {/* Delivery Reliability Checklist */}
                    <div style={{ padding: '12px 14px', borderRadius: '8px', backgroundColor: '#f59e0b10', border: '1px solid #f59e0b35', fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                        <strong style={{ color: 'var(--text-primary)', display: 'block', marginBottom: '4px' }}>
                            Why push notifications can miss a device &amp; how to keep alerts instant:
                        </strong>
                        <div>• <strong>Admin Web / Desktop:</strong> Stay signed into <code>/admin</code> and ensure browser notifications are Allowed. The persistent Alert Bell in the top bar stays active across all tabs.</div>
                        <div>• <strong>Android APK:</strong> Long-press Sorted Admin/Partner app icon &gt; App Info &gt; Battery &gt; set to <strong>Unrestricted</strong> so Android doesn&apos;t pause background FCM delivery (<code>jobs_v3</code> / <code>money_v3</code>).</div>
                    </div>

                    {/* Registered Admin Device Tokens Table */}
                    <div style={{ borderTop: '1px solid var(--border-primary)', paddingTop: '14px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                            <div>
                                <div style={{ fontWeight: 700, fontSize: '13px' }}>Registered Admin Device Tokens ({adminDevices.length})</div>
                                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                                    Each active device updates its platform label automatically when opening Admin. Remove stale browsers/phones below.
                                </div>
                            </div>
                            {legacyDeviceCount > 0 && (
                                <button
                                    type="button"
                                    onClick={handlePruneLegacy}
                                    disabled={pruning}
                                    className="btn btn-secondary"
                                    style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '6px 10px' }}
                                >
                                    {pruning ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                                    {pruning ? 'Cleaning...' : `Prune Old Unlabeled (>14d)`}
                                </button>
                            )}
                        </div>

                        {deviceMsg && (
                            <div style={{
                                marginBottom: '10px', padding: '8px 12px', borderRadius: '6px', fontSize: '12px',
                                backgroundColor: deviceMsg.ok ? '#10b98115' : '#ef444415',
                                color: deviceMsg.ok ? '#10b981' : '#ef4444',
                            }}>
                                {deviceMsg.text}
                            </div>
                        )}

                        {adminDevices.length === 0 ? (
                            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', padding: '12px', backgroundColor: 'var(--bg-secondary)', borderRadius: '8px' }}>
                                No registered admin push tokens found yet. Click &ldquo;Enable / Refresh Push on This Device&rdquo; above.
                            </div>
                        ) : (
                            <div style={{ display: 'grid', gap: '6px', maxHeight: '280px', overflowY: 'auto' }}>
                                {adminDevices.map((dev) => {
                                    const isLegacy = !dev.name || /^(admin|admin-id)$/i.test(String(dev.name).trim());
                                    const dateStr = dev.created_at
                                        ? new Date(dev.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                                        : 'Unknown';
                                    return (
                                        <div
                                            key={dev.id}
                                            style={{
                                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px',
                                                padding: '8px 12px', borderRadius: '8px',
                                                backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-primary)',
                                                fontSize: '12px',
                                            }}
                                        >
                                            <div style={{ minWidth: 0 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                                    <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                                                        {isLegacy ? 'Unlabeled Legacy Device' : dev.name}
                                                    </span>
                                                    {isLegacy && (
                                                        <span style={{ fontSize: '10px', padding: '1px 6px', borderRadius: '99px', backgroundColor: '#f59e0b18', color: '#f59e0b', fontWeight: 700 }}>
                                                            Legacy
                                                        </span>
                                                    )}
                                                </div>
                                                <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                                    Added {dateStr} · Token <code>{dev.tokenPreview}</code>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteDevice(dev.id)}
                                                disabled={deletingId === dev.id}
                                                title="Remove this device token"
                                                style={{
                                                    border: '1px solid var(--border-primary)', background: 'var(--bg-elevated)',
                                                    color: '#ef4444', borderRadius: '6px', padding: '5px 8px', cursor: 'pointer',
                                                    display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', flexShrink: 0,
                                                }}
                                            >
                                                {deletingId === dev.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                                                Remove
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </SectionCard>

            {/* Transactional SMS & DLT OTP Gateway Settings */}
            <SectionCard
                title="Transactional SMS & DLT OTP Gateway (Job Verification)"
                subtitle="Configure your DLT-registered Indian SMS provider (MSG91 / Fast2SMS) for Start, Quote, Add-On, Visit 2 & End OTPs. Leave Disabled until DLT registration is complete (Customer App OTP cards stay active automatically)."
                action={
                    <button
                        type="button"
                        disabled={savingSms}
                        onClick={async () => {
                            setSavingSms(true);
                            setSmsMsg(null);
                            try {
                                const saved = await onSaveSmsDlt(smsDraft);
                                if (saved?.smsDlt) setSmsDraft(saved.smsDlt);
                                setSmsMsg({ ok: true, text: 'SMS & DLT settings saved cleanly.' });
                            } catch (e) {
                                setSmsMsg({ ok: false, text: e.message || 'Save failed' });
                            } finally {
                                setSavingSms(false);
                            }
                        }}
                        className="btn btn-primary"
                        style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '12px', padding: '7px 14px' }}
                    >
                        {savingSms ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                        {savingSms ? 'Saving...' : 'Save SMS Config'}
                    </button>
                }
            >
                <div style={{ display: 'grid', gap: '12px' }}>
                    {smsMsg && (
                        <div style={{
                            padding: '8px 12px', borderRadius: 8, fontSize: '12px', fontWeight: 600,
                            backgroundColor: smsMsg.ok ? '#10b98115' : '#ef444415',
                            color: smsMsg.ok ? '#10b981' : '#ef4444',
                            border: `1px solid ${smsMsg.ok ? '#10b98135' : '#ef444435'}`,
                        }}>
                            {smsMsg.text}
                        </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                        <div>
                            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 4 }}>SMS Gateway Provider</label>
                            <select
                                className="form-control"
                                value={smsDraft.provider || 'disabled'}
                                onChange={e => setSmsDraft(prev => ({ ...prev, provider: e.target.value }))}
                            >
                                <option value="disabled">Not Configured Yet (Customer App + Push Backup)</option>
                                <option value="msg91">MSG91 (DLT India)</option>
                                <option value="fast2sms">Fast2SMS (DLT India)</option>
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 4 }}>API Key / Auth Key</label>
                            <input
                                type="password"
                                className="form-control"
                                value={smsDraft.apiKey || ''}
                                onChange={e => setSmsDraft(prev => ({ ...prev, apiKey: e.target.value }))}
                                placeholder="Paste MSG91 / Fast2SMS API Key"
                            />
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 4 }}>DLT Header / Sender ID (6 chars)</label>
                            <input
                                type="text"
                                className="form-control"
                                maxLength={12}
                                value={smsDraft.senderId || ''}
                                onChange={e => setSmsDraft(prev => ({ ...prev, senderId: e.target.value.toUpperCase() }))}
                                placeholder="SRTSOL"
                            />
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 4 }}>DLT Principal Entity ID</label>
                            <input
                                type="text"
                                className="form-control"
                                value={smsDraft.entityId || ''}
                                onChange={e => setSmsDraft(prev => ({ ...prev, entityId: e.target.value }))}
                                placeholder="1201XXXXXXXXXXXX"
                            />
                        </div>
                    </div>

                    <div style={{ borderTop: '1px solid var(--border-primary)', paddingTop: '12px' }}>
                        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '8px' }}>
                            DLT Approved Template IDs (Paste after DLT Approval)
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
                            {[
                                { key: 'start_job', label: 'Start Job Arrival OTP' },
                                { key: 'approve_quote', label: 'Repair Quote Approval OTP' },
                                { key: 'approve_addon', label: 'Mid-Job Add-On OTP' },
                                { key: 'confirm_visit2', label: 'Visit 2 Slot Confirm OTP' },
                                { key: 'inspection_close', label: 'Inspection Fee Close OTP' },
                                { key: 'end_job', label: 'End Job Completion OTP' },
                            ].map(tpl => (
                                <div key={tpl.key}>
                                    <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: 4 }}>{tpl.label}</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        value={smsDraft.templates?.[tpl.key] || ''}
                                        onChange={e => setSmsDraft(prev => ({
                                            ...prev,
                                            templates: { ...(prev.templates || {}), [tpl.key]: e.target.value },
                                        }))}
                                        placeholder="DLT Template ID"
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </SectionCard>
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// Templates Tab
// ─────────────────────────────────────────────────────────────────────────────
function TemplatesTab() {
    const [templates, setTemplates] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);
    const [channelFilter, setChannelFilter] = useState('all');

    const emptyForm = { name: '', channel: 'push', type: 'job_notification', content: '', variables: '' };
    const [form, setForm] = useState(emptyForm);

    useEffect(() => { loadTemplates(); }, []);

    const loadTemplates = async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/notifications/templates');
            const data = await res.json();
            if (data.success) setTemplates(data.data);
        } catch (e) { console.error(e); }
        finally { setLoading(false); }
    };

    const openNew = () => { setEditing(null); setForm(emptyForm); setShowForm(true); };
    const openEdit = (t) => {
        setEditing(t);
        setForm({ ...t, variables: (t.variables || []).join(', ') });
        setShowForm(true);
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            const payload = {
                ...form,
                variables: form.variables ? form.variables.split(',').map(v => v.trim()).filter(Boolean) : [],
            };
            const method = editing ? 'PUT' : 'POST';
            const body = editing ? { ...payload, id: editing.id } : payload;
            await fetch('/api/notifications/templates', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
            await loadTemplates();
            setShowForm(false);
        } catch (e) { console.error(e); }
        finally { setSaving(false); }
    };

    const handleDelete = async (id) => {
        if (!confirm('Delete this template?')) return;
        await fetch(`/api/notifications/templates?id=${id}`, { method: 'DELETE' });
        await loadTemplates();
    };

    const filtered = channelFilter === 'all' ? templates : templates.filter(t => t.channel === channelFilter);
    const chColor = { push: '#6366f1', whatsapp: '#22c55e' };

    if (showForm) {
        return (
            <div>
                <button onClick={() => setShowForm(false)} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 14px', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--bg-elevated)', cursor: 'pointer', fontSize: '13px', marginBottom: '20px', color: 'var(--text-secondary)' }}>
                    ← Back to Templates
                </button>
                <SectionCard title={editing ? 'Edit Template' : 'New Template'}>
                    <div style={{ display: 'grid', gap: '16px' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                            <div>
                                <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px', fontSize: '13px' }}>Template Name *</label>
                                <input className="form-control" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Job Completed Alert" />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px', fontSize: '13px' }}>Channel *</label>
                                <select className="form-control" value={form.channel} onChange={e => setForm(p => ({ ...p, channel: e.target.value }))}>
                                    <option value="push">Web Push</option>
                                    <option value="whatsapp">WhatsApp</option>
                                </select>
                            </div>
                        </div>
                        <div>
                            <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px', fontSize: '13px' }}>Template Type *</label>
                            <select className="form-control" value={form.type} onChange={e => setForm(p => ({ ...p, type: e.target.value }))}>
                                {TEMPLATE_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px', fontSize: '13px' }}>Message Content *</label>
                            <textarea className="form-control" rows={5} value={form.content} onChange={e => setForm(p => ({ ...p, content: e.target.value }))} placeholder="Hi {customer_name}, your job #{job_id} has been completed!" style={{ resize: 'vertical' }} />
                            <p style={{ margin: '6px 0 0', fontSize: '12px', color: 'var(--text-secondary)' }}>
                                Use {'{'}<code>variable_name</code>{'}'} for dynamic values (e.g. <code>customer_name</code>, <code>sender_name</code>, <code>sender_email</code>, <code>email_subject</code>, <code>mailbox</code>, <code>partner_name</code>, <code>product_name</code>, <code>amount</code>, <code>due_date</code>, <code>notes</code>, <code>job_id</code>).
                            </p>
                        </div>
                        <div>
                            <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px', fontSize: '13px' }}>Variables (comma-separated)</label>
                            <input className="form-control" value={form.variables} onChange={e => setForm(p => ({ ...p, variables: e.target.value }))} placeholder="customer_name, job_id, technician_name" />
                        </div>
                        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                            <button onClick={() => setShowForm(false)} className="btn btn-secondary">Cancel</button>
                            <button onClick={handleSave} disabled={saving || !form.name || !form.content} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                                {saving ? 'Saving...' : 'Save Template'}
                            </button>
                        </div>
                    </div>
                </SectionCard>
            </div>
        );
    }

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div style={{ display: 'flex', gap: '8px' }}>
                    {['all', 'push', 'whatsapp'].map(f => (
                        <button key={f} onClick={() => setChannelFilter(f)} style={{
                            padding: '6px 14px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)',
                            backgroundColor: channelFilter === f ? 'var(--color-primary)' : 'var(--bg-elevated)',
                            color: channelFilter === f ? 'white' : 'var(--text-secondary)', cursor: 'pointer', fontSize: '13px', fontWeight: 600
                        }}>
                            {f === 'all' ? 'All' : f === 'push' ? '📱 Push' : '💬 WhatsApp'}
                        </button>
                    ))}
                </div>
                <button onClick={openNew} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                    <Plus size={16} /> New Template
                </button>
            </div>

            {loading ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)' }}>
                    <Loader2 size={24} className="animate-spin" />
                </div>
            ) : filtered.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)', border: '2px dashed var(--border-primary)', borderRadius: 'var(--radius-lg)' }}>
                    <Bell size={32} style={{ opacity: 0.3, marginBottom: '12px' }} />
                    <p>No templates yet. Click "New Template" to create one.</p>
                </div>
            ) : (
                <div style={{ display: 'grid', gap: '12px' }}>
                    {filtered.map(t => (
                        <div key={t.id} style={{ padding: '16px', backgroundColor: 'var(--bg-elevated)', border: `1px solid ${t.is_default ? chColor[t.channel] : 'var(--border-primary)'}`, borderRadius: 'var(--radius-md)', boxShadow: t.is_default ? `0 0 0 1px ${chColor[t.channel]}40` : 'none' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                    <span style={{ padding: '3px 10px', borderRadius: '99px', fontSize: '11px', fontWeight: 700, backgroundColor: `${chColor[t.channel]}15`, color: chColor[t.channel] }}>
                                        {t.channel === 'push' ? '📱 Push' : '💬 WhatsApp'}
                                    </span>
                                    <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>{t.name}</h4>
                                    {t.is_default && <span style={{ padding: '2px 8px', borderRadius: '99px', fontSize: '10px', fontWeight: 700, backgroundColor: '#f59e0b20', color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '3px' }}><Star size={10} fill="#f59e0b" /> DEFAULT</span>}
                                </div>
                                <div style={{ display: 'flex', gap: '6px' }}>
                                    <button onClick={() => openEdit(t)} style={{ padding: '6px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', cursor: 'pointer' }}><Edit2 size={13} /></button>
                                    <button onClick={() => handleDelete(t.id)} style={{ padding: '6px', borderRadius: 'var(--radius-sm)', border: '1px solid #ef444430', backgroundColor: '#ef444410', color: '#ef4444', cursor: 'pointer' }}><Trash2 size={13} /></button>
                                </div>
                            </div>
                            <div style={{ fontSize: '13px', color: 'var(--text-secondary)', fontFamily: 'monospace', backgroundColor: 'var(--bg-secondary)', padding: '10px', borderRadius: 'var(--radius-sm)', lineHeight: 1.6 }}>
                                {t.content}
                            </div>
                            {t.variables?.length > 0 && (
                                <div style={{ marginTop: '8px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                    {t.variables.map(v => <span key={v} style={{ fontSize: '11px', padding: '2px 8px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-secondary)', fontFamily: 'monospace', color: 'var(--text-secondary)' }}>{`{${v}}`}</span>)}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// Triggers Tab
// ─────────────────────────────────────────────────────────────────────────────
function TriggersTab() {
    const [triggers, setTriggers] = useState([]);
    const [templates, setTemplates] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [saving, setSaving] = useState(false);
    const [toggling, setToggling] = useState(null);
    const [seedingRental, setSeedingRental] = useState(false);
    const [seedingPartner, setSeedingPartner] = useState(false);

    const emptyForm = { event_type: 'job_completed', channel: 'push', template_id: '', audience: ['customers'], delay_minutes: 0, is_active: true, sound: 'default' };
    const [form, setForm] = useState(emptyForm);

    useEffect(() => {
        Promise.all([
            fetch('/api/notifications/triggers').then(r => r.json()),
            fetch('/api/notifications/templates').then(r => r.json()),
        ]).then(([trig, templ]) => {
            if (trig.success) setTriggers(trig.data);
            if (templ.success) setTemplates(templ.data);
        }).finally(() => setLoading(false));
    }, []);

    const reload = () => fetch('/api/notifications/triggers').then(r => r.json()).then(d => { if (d.success) setTriggers(d.data); });

    const missingAdminRentalEvents = ['rent_due_reminder', 'rental_contract_expiring', 'rental_contract_ended', 'rental_terminated', 'rental_contract_created']
        .filter(ev => !triggers.some(t => t.event_type === ev && t.channel === 'push' && (t.audience || []).includes('admins')));

    const missingAdminPartnerEvents = ['partner_onboarding_started', 'partner_application_submitted']
        .filter(ev => !triggers.some(t => t.event_type === ev && t.channel === 'push' && (t.audience || []).includes('admins')));

    const seedAdminRentalTriggers = async () => {
        setSeedingRental(true);
        try {
            const res = await fetch('/api/notifications/triggers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'seed_rental_admin_defaults' }),
            });
            const data = await res.json();
            if (data.success) {
                await reload();
                fetch('/api/notifications/templates').then(r => r.json()).then(d => { if (d.success) setTemplates(d.data); });
            }
        } finally {
            setSeedingRental(false);
        }
    };

    const seedAdminPartnerTriggers = async () => {
        setSeedingPartner(true);
        try {
            const res = await fetch('/api/notifications/triggers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'seed_partner_admin_defaults' }),
            });
            const data = await res.json();
            if (data.success) {
                await reload();
                fetch('/api/notifications/templates').then(r => r.json()).then(d => { if (d.success) setTemplates(d.data); });
            }
        } finally {
            setSeedingPartner(false);
        }
    };

    const toggleActive = async (trigger) => {
        setToggling(trigger.id);
        await fetch('/api/notifications/triggers', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: trigger.id, is_active: !trigger.is_active }) });
        await reload();
        setToggling(null);
    };

    const handleDelete = async (id) => {
        if (!confirm('Delete this trigger?')) return;
        await fetch(`/api/notifications/triggers?id=${id}`, { method: 'DELETE' });
        await reload();
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            await fetch('/api/notifications/triggers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
            await reload();
            setShowForm(false);
            setForm(emptyForm);
        } finally { setSaving(false); }
    };

    const toggleAudience = (id) => setForm(p => ({
        ...p, audience: p.audience.includes(id) ? p.audience.filter(a => a !== id) : [...p.audience, id]
    }));

    return (
        <div>
            {!loading && missingAdminRentalEvents.length > 0 && (
                <div style={{
                    padding: '12px 16px', marginBottom: '16px', borderRadius: 'var(--radius-md)',
                    backgroundColor: '#f59e0b12', border: '1px solid #f59e0b40',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px'
                }}>
                    <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                        <strong style={{ color: '#f59e0b' }}>Admin Rental Follow-up Push Triggers Missing ({missingAdminRentalEvents.length}):</strong>{' '}
                        Auto-create Admin push rules for Rent Due, Final Month Call CX, Contract Ended &amp; Terminated alerts.
                    </div>
                    <button
                        type="button"
                        onClick={seedAdminRentalTriggers}
                        disabled={seedingRental}
                        className="btn btn-primary"
                        style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '6px 12px' }}
                    >
                        {seedingRental ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
                        {seedingRental ? 'Creating...' : 'Setup Admin Rental Triggers'}
                    </button>
                </div>
            )}

            {!loading && missingAdminPartnerEvents.length > 0 && (
                <div style={{
                    padding: '12px 16px', marginBottom: '16px', borderRadius: 'var(--radius-md)',
                    backgroundColor: '#6366f114', border: '1px solid #6366f145',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px'
                }}>
                    <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                        <strong style={{ color: '#818cf8' }}>Admin Partner Onboarding Push Triggers Missing ({missingAdminPartnerEvents.length}):</strong>{' '}
                        Auto-create Admin push rules for Partner Started Onboarding &amp; Application Submitted (Interview Stage).
                    </div>
                    <button
                        type="button"
                        onClick={seedAdminPartnerTriggers}
                        disabled={seedingPartner}
                        className="btn btn-primary"
                        style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '6px 12px' }}
                    >
                        {seedingPartner ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
                        {seedingPartner ? 'Creating...' : 'Setup Admin Partner Triggers'}
                    </button>
                </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>
                    Triggers define when and how notifications fire automatically.
                </p>
                <button onClick={() => setShowForm(!showForm)} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                    {showForm ? <X size={16} /> : <Plus size={16} />}
                    {showForm ? 'Cancel' : 'Add Trigger'}
                </button>
            </div>

            {showForm && (
                <SectionCard title="New Trigger Rule" style={{ marginBottom: '20px' }}>
                    <div style={{ display: 'grid', gap: '14px' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: form.channel === 'push' ? '1fr 1fr 1fr' : '1fr 1fr', gap: '14px' }}>
                            <div>
                                <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px', fontSize: '13px' }}>On Event *</label>
                                <select className="form-control" value={form.event_type} onChange={e => setForm(p => ({ ...p, event_type: e.target.value }))}>
                                    {JOB_EVENTS.map(e => <option key={e.id} value={e.id}>{e.icon} {e.label}</option>)}
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px', fontSize: '13px' }}>Channel *</label>
                                <select className="form-control" value={form.channel} onChange={e => setForm(p => ({ ...p, channel: e.target.value }))}>
                                    <option value="push">📱 Web Push</option>
                                    <option value="whatsapp">💬 WhatsApp</option>
                                </select>
                            </div>
                            {form.channel === 'push' && (
                                <div>
                                    <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px', fontSize: '13px' }}>Notification Tone (Native)</label>
                                    <select className="form-control" value={form.sound || 'default'} onChange={e => setForm(p => ({ ...p, sound: e.target.value }))}>
                                        <option value="default">🔔 Default Ringtone</option>
                                        <option value="alerta_breaking_bad">🔔 Alerta Breaking Bad</option>
                                        <option value="complete">🔔 Complete Chime</option>
                                        <option value="lg_woodpecker">🔔 Woodpecker Alert</option>
                                        <option value="milomilo">🔔 Milo Milo Ring</option>
                                        <option value="money">🔔 Cash Register Money</option>
                                    </select>
                                </div>
                            )}
                        </div>
                        <div>
                            <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px', fontSize: '13px' }}>Template *</label>
                            <select className="form-control" value={form.template_id} onChange={e => setForm(p => ({ ...p, template_id: e.target.value }))}>
                                <option value="">— Select a template —</option>
                                {templates.filter(t => t.channel === form.channel).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                                {templates.filter(t => t.channel === form.channel).length === 0 && <option disabled>No {form.channel} templates yet</option>}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', fontWeight: 600, marginBottom: '8px', fontSize: '13px' }}>Send to *</label>
                            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                                {AUDIENCE_GROUPS.map(g => {
                                    const selected = form.audience.includes(g.id);
                                    return (
                                        <button key={g.id} onClick={() => toggleAudience(g.id)} style={{
                                            padding: '6px 14px', borderRadius: '99px', border: `2px solid ${selected ? g.color : 'var(--border-primary)'}`,
                                            backgroundColor: selected ? `${g.color}15` : 'var(--bg-secondary)',
                                            color: selected ? g.color : 'var(--text-secondary)', cursor: 'pointer', fontSize: '13px', fontWeight: 600
                                        }}>
                                            {selected ? '✓ ' : ''}{g.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                        <div>
                            <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px', fontSize: '13px' }}>Delay (minutes after event)</label>
                            <input type="number" min="0" max="1440" className="form-control" value={form.delay_minutes} onChange={e => setForm(p => ({ ...p, delay_minutes: parseInt(e.target.value) || 0 }))} style={{ maxWidth: '180px' }} />
                            <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--text-secondary)' }}>0 = immediately</p>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                            <button onClick={() => { setShowForm(false); setForm(emptyForm); }} className="btn btn-secondary">Cancel</button>
                            <button onClick={handleSave} disabled={saving || !form.template_id || form.audience.length === 0} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                                {saving ? 'Saving...' : 'Save Trigger'}
                            </button>
                        </div>
                    </div>
                </SectionCard>
            )}

            {loading ? (
                <div style={{ textAlign: 'center', padding: '40px' }}><Loader2 size={24} className="animate-spin" /></div>
            ) : triggers.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)', border: '2px dashed var(--border-primary)', borderRadius: 'var(--radius-lg)' }}>
                    <Zap size={32} style={{ opacity: 0.3, marginBottom: '12px' }} />
                    <p>No triggers yet. Add one to start sending automatic notifications.</p>
                </div>
            ) : (
                <div style={{ display: 'grid', gap: '12px' }}>
                    {triggers.map(tr => {
                        const event = JOB_EVENTS.find(e => e.id === tr.event_type);
                        const tmpl = tr.notification_templates;
                        return (
                            <div key={tr.id} style={{
                                padding: '16px', backgroundColor: 'var(--bg-elevated)',
                                border: `1px solid ${tr.is_active ? '#6366f140' : 'var(--border-primary)'}`,
                                borderRadius: 'var(--radius-md)', opacity: tr.is_active ? 1 : 0.6,
                                transition: 'opacity 0.2s'
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                                        <span style={{ fontSize: '20px' }}>{event?.icon || '⚡'}</span>
                                        <div>
                                            <div style={{ fontWeight: 700, fontSize: '14px' }}>{event?.label || tr.event_type}</div>
                                            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                                {tr.channel === 'push' ? '📱 Push' : '💬 WhatsApp'} · {tmpl?.name || 'Unknown template'} · to {(tr.audience || []).join(', ')}
                                                {tr.delay_minutes > 0 && ` · after ${tr.delay_minutes}m`}
                                                {tr.channel === 'push' && tr.sound && tr.sound !== 'default' && ` · 🎵 Tone: ${tr.sound}`}
                                            </div>
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                        {tr.channel === 'push' && (
                                            <select
                                                className="form-control"
                                                style={{ fontSize: '12px', padding: '4px 8px', width: 'auto', height: 'auto', cursor: 'pointer', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-sm)' }}
                                                value={tr.sound || 'default'}
                                                onChange={async (e) => {
                                                    const newSound = e.target.value;
                                                    await fetch('/api/notifications/triggers', {
                                                        method: 'PUT',
                                                        headers: { 'Content-Type': 'application/json' },
                                                        body: JSON.stringify({ id: tr.id, sound: newSound })
                                                    });
                                                    reload();
                                                }}
                                            >
                                                <option value="default">🔔 Default Ringtone</option>
                                                <option value="alerta_breaking_bad">🔔 Alerta Breaking Bad</option>
                                                <option value="complete">🔔 Complete Chime</option>
                                                <option value="lg_woodpecker">🔔 Woodpecker Alert</option>
                                                <option value="milomilo">🔔 Milo Milo Ring</option>
                                                <option value="money">🔔 Cash Register Money</option>
                                            </select>
                                        )}
                                        <button
                                            onClick={() => toggleActive(tr)}
                                            disabled={toggling === tr.id}
                                            style={{
                                                padding: '6px 14px', borderRadius: '99px', border: 'none', cursor: 'pointer',
                                                backgroundColor: tr.is_active ? '#10b98120' : '#ef444420',
                                                color: tr.is_active ? '#10b981' : '#ef4444', fontWeight: 700, fontSize: '12px',
                                                display: 'flex', alignItems: 'center', gap: '6px'
                                            }}
                                        >
                                            {toggling === tr.id ? <Loader2 size={12} className="animate-spin" /> : (tr.is_active ? <Eye size={12} /> : <EyeOff size={12} />)}
                                            {tr.is_active ? 'Active' : 'Paused'}
                                        </button>
                                        <button onClick={() => handleDelete(tr.id)} style={{ padding: '6px', borderRadius: 'var(--radius-sm)', border: '1px solid #ef444430', backgroundColor: '#ef444410', color: '#ef4444', cursor: 'pointer' }}><Trash2 size={13} /></button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// Audience Tab
// ─────────────────────────────────────────────────────────────────────────────
function AudienceTab() {
    return (
        <div style={{ display: 'grid', gap: '16px' }}>
            <div style={{ padding: '12px 16px', backgroundColor: '#f59e0b10', borderRadius: 'var(--radius-md)', border: '1px solid #f59e0b30' }}>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>
                    Audience groups define <strong>who</strong> receives notifications. Assign groups when creating triggers.
                </p>
            </div>
            {AUDIENCE_GROUPS.map(g => (
                <SectionCard key={g.id}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                        <div style={{ width: '44px', height: '44px', borderRadius: '12px', backgroundColor: `${g.color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Users size={22} style={{ color: g.color }} />
                        </div>
                        <div>
                            <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>{g.label}</h4>
                            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
                                {g.id === 'customers' && 'Registered customers with a customer account. Receives job status updates, booking confirmations.'}
                                {g.id === 'technicians' && 'Technicians assigned to jobs. Receives job assignment, schedule change notifications.'}
                                {g.id === 'visitors' && 'Non-registered website visitors. Currently only reachable via WhatsApp using the phone number from their booking form.'}
                                {g.id === 'admins' && 'Admin users of the panel. Receives alerts for new bookings, job completions, or any event you configure.'}
                            </p>
                            <span style={{ marginTop: '8px', display: 'inline-block', fontSize: '11px', padding: '2px 8px', borderRadius: '99px', fontWeight: 700, backgroundColor: `${g.color}15`, color: g.color }}>
                                {g.id === 'visitors' ? 'WhatsApp only' : 'Push + WhatsApp'}
                            </span>
                        </div>
                    </div>
                </SectionCard>
            ))}
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// Logs Tab
// ─────────────────────────────────────────────────────────────────────────────
function LogsTab() {
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');

    const load = async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/notifications/logs?limit=100');
            const data = await res.json();
            if (data.success) setLogs(data.data);
        } finally { setLoading(false); }
    };

    useEffect(() => { load(); }, []);

    const fmtTime = (ts) => {
        if (!ts) return '-';
        const d = new Date(ts);
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) + ' ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    };

    const filteredLogs = logs.filter((log) => {
        if (statusFilter !== 'all' && log.status !== statusFilter) return false;
        if (searchQuery.trim()) {
            const q = searchQuery.trim().toLowerCase();
            const hay = `${log.event_type || ''} ${log.recipient_name || ''} ${log.recipient_id || ''} ${log.error || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>
                    Showing {filteredLogs.length} of {logs.length} recent notification attempts
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <input
                        className="form-control"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filter event, recipient, error..."
                        style={{ width: '210px', padding: '6px 10px', fontSize: '12px' }}
                    />
                    <select
                        className="form-control"
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        style={{ width: 'auto', padding: '6px 10px', fontSize: '12px' }}
                    >
                        <option value="all">All Statuses</option>
                        <option value="sent">Sent Only</option>
                        <option value="failed">Failed Only</option>
                        <option value="skipped">Skipped Only</option>
                    </select>
                    <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 12px', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--bg-elevated)', cursor: 'pointer', fontSize: '13px' }}>
                        <RefreshCw size={14} /> Refresh
                    </button>
                </div>
            </div>

            {loading ? (
                <div style={{ textAlign: 'center', padding: '40px' }}><Loader2 size={24} className="animate-spin" /></div>
            ) : filteredLogs.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)', border: '2px dashed var(--border-primary)', borderRadius: 'var(--radius-lg)' }}>
                    <Send size={32} style={{ opacity: 0.3, marginBottom: '12px' }} />
                    <p>{logs.length === 0 ? 'No notifications sent yet.' : 'No logs match the selected filter.'}</p>
                </div>
            ) : (
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                        <thead>
                            <tr style={{ borderBottom: '2px solid var(--border-primary)' }}>
                                {['Time', 'Event', 'Channel', 'Recipient', 'Status'].map(h => (
                                    <th key={h} style={{ padding: '10px 12px', textAlign: 'left', fontWeight: 700, color: 'var(--text-secondary)', fontSize: '12px' }}>{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {filteredLogs.map(log => (
                                <tr key={log.id} style={{ borderBottom: '1px solid var(--border-primary)' }}>
                                    <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>{fmtTime(log.sent_at)}</td>
                                    <td style={{ padding: '10px 12px' }}>{(JOB_EVENTS.find(e => e.id === log.event_type)?.icon || '⚡') + ' ' + (log.event_type || '-')}</td>
                                    <td style={{ padding: '10px 12px' }}>
                                        <span style={{ padding: '2px 8px', borderRadius: '99px', fontSize: '11px', fontWeight: 700, backgroundColor: log.channel === 'push' ? '#6366f115' : '#22c55e15', color: log.channel === 'push' ? '#6366f1' : '#22c55e' }}>
                                            {log.channel === 'push' ? '📱 Push' : '💬 WhatsApp'}
                                        </span>
                                    </td>
                                    <td style={{ padding: '10px 12px' }}>{log.recipient_name || log.recipient_id || '-'}</td>
                                    <td style={{ padding: '10px 12px' }}>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: STATUS_COLOR[log.status] || 'var(--text-secondary)', fontWeight: 600, fontSize: '12px' }}>
                                            {log.status === 'sent' ? <CheckCircle size={14} /> : log.status === 'failed' ? <XCircle size={14} /> : <AlertCircle size={14} />}
                                            {log.status || '-'}
                                        </span>
                                        {log.error && <span style={{ fontSize: '11px', color: '#ef4444', marginTop: '2px', display: 'block' }}>{log.error}</span>}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// Compose Tab — manual send
// ─────────────────────────────────────────────────────────────────────────────
function ComposeTab() {
    const [templates, setTemplates] = useState([]);
    const [channel, setChannel] = useState('push');
    const [audienceType, setAudienceType] = useState('all_customers');
    const [title, setTitle] = useState('');
    const [message, setMessage] = useState('');
    const [selectedTemplateId, setSelectedTemplateId] = useState('');
    const [sending, setSending] = useState(false);
    const [results, setResults] = useState(null); // null = not sent yet

    // Load templates for preview population
    useEffect(() => {
        fetch('/api/notifications/templates').then(r => r.json()).then(d => {
            if (d.success) setTemplates(d.data);
        });
    }, []);

    const channelTemplates = templates.filter(t => t.channel === channel);

    const loadTemplate = (id) => {
        setSelectedTemplateId(id);
        const tmpl = templates.find(t => t.id === id);
        if (tmpl) {
            setTitle(tmpl.name);
            setMessage(tmpl.content);
        }
    };

    const handleSend = async () => {
        if (!message.trim()) return;
        setSending(true);
        setResults(null);
        try {
            const res = await fetch('/api/notifications/compose', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    channel,
                    audience_type: audienceType,
                    title: title || 'Sorted Solutions',
                    message,
                }),
            });
            const data = await res.json();
            setResults(data);
        } catch (e) {
            setResults({ success: false, error: e.message });
        } finally {
            setSending(false);
        }
    };

    const AUDIENCE_OPTIONS = [
        { id: 'all_customers', label: '👥 All Customers', description: 'Every registered customer with a push token' },
        { id: 'all_technicians', label: '🔧 All Technicians', description: 'Every active technician' },
        { id: 'all_admins', label: '⚙️ Admins Only', description: 'Admin devices that have allowed notifications' },
    ];

    return (
        <div style={{ maxWidth: '680px' }}>
            <div style={{ padding: '12px 16px', backgroundColor: '#f59e0b10', borderRadius: 'var(--radius-md)', border: '1px solid #f59e0b30', marginBottom: '20px' }}>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>
                    Send a one-off notification right now — not tied to any trigger. Use <code style={{ backgroundColor: 'var(--bg-secondary)', padding: '1px 4px', borderRadius: '3px' }}>{'{name}'}</code> to personalise per recipient.
                </p>
            </div>

            <SectionCard title="Compose Message">
                <div style={{ display: 'grid', gap: '16px' }}>

                    {/* Channel */}
                    <div>
                        <label style={{ display: 'block', fontWeight: 600, marginBottom: '8px', fontSize: '13px' }}>Channel</label>
                        <div style={{ display: 'flex', gap: '10px' }}>
                            {CHANNELS.map(ch => {
                                const Icon = ch.icon;
                                const active = channel === ch.id;
                                return (
                                    <button key={ch.id} onClick={() => { setChannel(ch.id); setSelectedTemplateId(''); }}
                                        style={{
                                            display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 18px',
                                            borderRadius: 'var(--radius-md)', border: `2px solid ${active ? ch.color : 'var(--border-primary)'}`,
                                            backgroundColor: active ? `${ch.color}12` : 'var(--bg-secondary)',
                                            color: active ? ch.color : 'var(--text-secondary)', cursor: 'pointer', fontWeight: 700, fontSize: '13px',
                                            transition: 'all 0.2s'
                                        }}>
                                        <Icon size={16} /> {ch.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Audience */}
                    <div>
                        <label style={{ display: 'block', fontWeight: 600, marginBottom: '8px', fontSize: '13px' }}>Send To</label>
                        <div style={{ display: 'grid', gap: '8px' }}>
                            {AUDIENCE_OPTIONS.map(opt => (
                                <label key={opt.id} style={{
                                    display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 14px',
                                    border: `2px solid ${audienceType === opt.id ? 'var(--color-primary)' : 'var(--border-primary)'}`,
                                    borderRadius: 'var(--radius-md)', cursor: 'pointer',
                                    backgroundColor: audienceType === opt.id ? 'var(--color-primary-subtle, #6366f110)' : 'var(--bg-secondary)',
                                    transition: 'all 0.2s'
                                }}>
                                    <input type="radio" name="audienceType" value={opt.id} checked={audienceType === opt.id}
                                        onChange={() => setAudienceType(opt.id)} style={{ accentColor: 'var(--color-primary)' }} />
                                    <div>
                                        <div style={{ fontWeight: 700, fontSize: '13px' }}>{opt.label}</div>
                                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>{opt.description}</div>
                                    </div>
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* Load from template */}
                    {channelTemplates.length > 0 && (
                        <div>
                            <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px', fontSize: '13px' }}>Load from Template <span style={{ fontWeight: 400, color: 'var(--text-secondary)' }}>(optional)</span></label>
                            <select className="form-control" value={selectedTemplateId} onChange={e => loadTemplate(e.target.value)}>
                                <option value="">— start fresh —</option>
                                {channelTemplates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                            </select>
                        </div>
                    )}

                    {/* Title (push only) */}
                    {channel === 'push' && (
                        <div>
                            <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px', fontSize: '13px' }}>Notification Title</label>
                            <input className="form-control" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Service Update from Sorted Solutions" />
                        </div>
                    )}

                    {/* Message body */}
                    <div>
                        <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px', fontSize: '13px' }}>Message *</label>
                        <textarea className="form-control" rows={5} value={message} onChange={e => setMessage(e.target.value)}
                            placeholder={`Hi {name}, your appointment has been confirmed! Our team will be there shortly.`}
                            style={{ resize: 'vertical' }} />
                        <p style={{ margin: '6px 0 0', fontSize: '12px', color: 'var(--text-secondary)' }}>
                            <code style={{ backgroundColor: 'var(--bg-secondary)', padding: '1px 4px', borderRadius: '3px' }}>{'{name}'}</code> will be replaced with each recipient's name.
                        </p>
                    </div>

                    {/* Send */}
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <button onClick={handleSend} disabled={sending || !message.trim()} className="btn btn-primary"
                            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 24px', fontSize: '14px', fontWeight: 700 }}>
                            {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                            {sending ? 'Sending...' : `Send via ${channel === 'push' ? 'Push' : 'WhatsApp'}`}
                        </button>
                    </div>
                </div>
            </SectionCard>

            {/* Results */}
            {results && (
                <SectionCard title="Send Results">
                    {!results.success && results.error ? (
                        <div style={{ color: '#ef4444', fontSize: '13px' }}>❌ Error: {results.error}</div>
                    ) : (
                        <div style={{ display: 'grid', gap: '12px' }}>
                            <div style={{ display: 'flex', gap: '20px', padding: '14px', backgroundColor: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)' }}>
                                <div style={{ textAlign: 'center' }}>
                                    <div style={{ fontSize: '22px', fontWeight: 800, color: '#10b981' }}>{results.sent}</div>
                                    <div style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600 }}>SENT</div>
                                </div>
                                {results.skipped > 0 && (
                                    <div style={{ textAlign: 'center' }}>
                                        <div style={{ fontSize: '22px', fontWeight: 800, color: '#f59e0b' }}>{results.skipped}</div>
                                        <div style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600 }}>SKIPPED</div>
                                    </div>
                                )}
                                {results.failed > 0 && (
                                    <div style={{ textAlign: 'center' }}>
                                        <div style={{ fontSize: '22px', fontWeight: 800, color: '#ef4444' }}>{results.failed}</div>
                                        <div style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600 }}>FAILED</div>
                                    </div>
                                )}
                            </div>
                            {results.results?.filter(r => r.status !== 'sent').map((r, i) => (
                                <div key={i} style={{ fontSize: '12px', padding: '8px 12px', borderRadius: 'var(--radius-sm)', backgroundColor: r.status === 'failed' ? '#ef444410' : '#f59e0b10', color: r.status === 'failed' ? '#ef4444' : '#f59e0b' }}>
                                    {r.status === 'failed' ? '❌' : '⚠️'} <strong>{r.name}</strong>: {r.error || r.status}
                                </div>
                            ))}
                        </div>
                    )}
                </SectionCard>
            )}
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// Inbox Tab — shows all app_notifications grouped by recipient type
// ─────────────────────────────────────────────────────────────────────────────
const RECIPIENT_META = {
    admin:      { label: 'Admin Bell',      color: '#ef4444', emoji: '🔴' },
    technician: { label: 'Technician Bell', color: '#f59e0b', emoji: '🟡' },
    customer:   { label: 'Customer Bell',   color: '#3b82f6', emoji: '🔵' },
};

function InboxTab() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [filterType, setFilterType] = useState('all');
    const [marking, setMarking] = useState(false);

    const load = async () => {
        setLoading(true); setError(null);
        try {
            const r = await fetch('/api/notifications/inbox?overview=true');
            const j = await r.json();
            if (j.success) setData(j);
            else setError(j.error || 'Failed to load');
        } catch (e) { setError(e.message); }
        finally { setLoading(false); }
    };

    useEffect(() => { load(); }, []);

    const markAllRead = async (recipientType) => {
        setMarking(true);
        try {
            // Mark all for this type as read by calling PUT for a sentinel value
            // Since the PUT endpoint needs recipient_id, we do it row-by-row via
            // the server using mark_all_read=true per-type.
            // We need per-id, so we'll call update on IDs in batch.
            const items = (data?.byType?.[recipientType] || []).filter(n => !n.is_read);
            for (const item of items) {
                await fetch('/api/notifications/inbox', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        recipient_id: item.recipient_id,
                        recipient_type: item.recipient_type,
                        notification_id: item.id,
                    })
                });
            }
            await load();
        } catch { /* no-op */ }
        finally { setMarking(false); }
    };

    const allTypes = data ? Object.keys(data.byType || {}) : [];
    const displayTypes = filterType === 'all' ? allTypes : [filterType];
    const totalUnread = data ? (data.data || []).filter(n => !n.is_read).length : 0;

    if (loading) return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '60px', gap: '12px', color: 'var(--text-secondary)' }}>
            <Loader2 size={20} className="animate-spin" />
            Loading inbox...
        </div>
    );

    if (error) return (
        <div style={{ padding: '24px', textAlign: 'center', color: '#ef4444' }}>
            <XCircle size={32} style={{ marginBottom: '8px' }} />
            <p>{error}</p>
            <button className="btn btn-secondary" onClick={load}>Retry</button>
        </div>
    );

    return (
        <div>
            {/* Header strip */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                        display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 16px',
                        backgroundColor: totalUnread > 0 ? '#ef444415' : 'var(--bg-secondary)',
                        borderRadius: '99px', border: `1px solid ${totalUnread > 0 ? '#ef4444' : 'var(--border-primary)'}`
                    }}>
                        <Bell size={14} style={{ color: totalUnread > 0 ? '#ef4444' : 'var(--text-secondary)' }} />
                        <span style={{ fontSize: '13px', fontWeight: 700, color: totalUnread > 0 ? '#ef4444' : 'var(--text-secondary)' }}>
                            {totalUnread} unread
                        </span>
                        <span style={{ fontSize: '13px', color: 'var(--text-tertiary)' }}>· {(data?.data || []).length} total</span>
                    </div>

                    {/* Filter pills */}
                    {['all', ...allTypes].map(t => {
                        const meta = RECIPIENT_META[t] || { label: 'All', color: 'var(--color-primary)', emoji: '🔔' };
                        const count = t === 'all' ? allTypes.length : (data?.byType?.[t] || []).length;
                        return (
                            <button key={t} onClick={() => setFilterType(t)} style={{
                                padding: '6px 14px', borderRadius: '99px', fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                                border: `1.5px solid ${filterType === t ? meta.color : 'var(--border-primary)'}`,
                                backgroundColor: filterType === t ? `${meta.color}20` : 'transparent',
                                color: filterType === t ? meta.color : 'var(--text-secondary)',
                                transition: 'all 0.2s ease'
                            }}>
                                {t === 'all' ? '📬 All Types' : `${meta.emoji} ${meta.label}`}
                                <span style={{ marginLeft: '6px', opacity: 0.7 }}>({count})</span>
                            </button>
                        );
                    })}
                </div>

                <button className="btn btn-secondary" onClick={load} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                    <RefreshCw size={14} />
                    Refresh
                </button>
            </div>

            {allTypes.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-tertiary)' }}>
                    <Inbox size={48} style={{ marginBottom: '16px', opacity: 0.3 }} />
                    <p style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>No notifications yet</p>
                    <p style={{ margin: '8px 0 0', fontSize: '13px' }}>In-app notifications will appear here once job events fire.</p>
                </div>
            ) : (
                displayTypes.map(recipientType => {
                    const meta = RECIPIENT_META[recipientType] || { label: recipientType, color: '#6b7280', emoji: '📬' };
                    const items = (data?.byType?.[recipientType] || []);
                    const unread = items.filter(n => !n.is_read).length;

                    return (
                        <div key={recipientType} style={{
                            marginBottom: '24px', border: '1px solid var(--border-primary)',
                            borderRadius: 'var(--radius-lg)', overflow: 'hidden',
                            borderLeft: `4px solid ${meta.color}`
                        }}>
                            {/* Group header */}
                            <div style={{
                                padding: '14px 20px', backgroundColor: 'var(--bg-elevated)',
                                borderBottom: '1px solid var(--border-primary)',
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <span style={{ fontSize: '18px' }}>{meta.emoji}</span>
                                    <div>
                                        <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>{meta.label}</h4>
                                        <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>
                                            {items.length} notification{items.length !== 1 ? 's' : ''}
                                            {unread > 0 && <span style={{ color: meta.color, fontWeight: 700, marginLeft: '6px' }}>· {unread} unread</span>}
                                        </p>
                                    </div>
                                </div>
                                {unread > 0 && (
                                    <button
                                        onClick={() => markAllRead(recipientType)}
                                        disabled={marking}
                                        style={{
                                            fontSize: '12px', padding: '6px 12px', border: `1px solid ${meta.color}`,
                                            borderRadius: 'var(--radius-md)', backgroundColor: `${meta.color}15`,
                                            color: meta.color, cursor: 'pointer', fontWeight: 600
                                        }}>
                                        {marking ? <Loader2 size={12} className="animate-spin" /> : '✓ Mark All Read'}
                                    </button>
                                )}
                            </div>

                            {/* Notification rows */}
                            <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
                                {items.slice(0, 30).map((notif, i) => (
                                    <div key={notif.id || i} style={{
                                        padding: '12px 20px',
                                        borderBottom: i < items.length - 1 ? '1px solid var(--border-primary)' : 'none',
                                        backgroundColor: notif.is_read ? 'transparent' : `${meta.color}08`,
                                        display: 'flex', alignItems: 'flex-start', gap: '12px'
                                    }}>
                                        <div style={{
                                            width: '8px', height: '8px', borderRadius: '50%', marginTop: '6px', flexShrink: 0,
                                            backgroundColor: notif.is_read ? 'var(--border-primary)' : meta.color
                                        }} />
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                                                <span style={{ fontSize: '13px', fontWeight: notif.is_read ? 500 : 700, color: 'var(--text-primary)' }}>
                                                    {notif.title}
                                                </span>
                                                <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }}>
                                                    {new Date(notif.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                                </span>
                                            </div>
                                            <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                                                {notif.message}
                                            </p>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                                                <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>
                                                    ID: {notif.recipient_id?.slice(0, 8)}…
                                                </span>
                                                {notif.is_read && (
                                                    <span style={{ fontSize: '11px', color: '#10b981' }}>✓ Read</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                {items.length > 30 && (
                                    <div style={{ padding: '12px 20px', textAlign: 'center', fontSize: '12px', color: 'var(--text-tertiary)' }}>
                                        Showing 30 of {items.length} — oldest not shown
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })
            )}
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// Rental Follow-ups Tab — automated & manual rental reminder push notifications
// ─────────────────────────────────────────────────────────────────────────────
function RentalFollowupsTab() {
    const [loading, setLoading] = useState(true);
    const [preview, setPreview] = useState(null);
    const [triggers, setTriggers] = useState([]);
    const [running, setRunning] = useState(false);
    const [seeding, setSeeding] = useState(false);
    const [runResult, setRunResult] = useState(null);
    const [error, setError] = useState(null);

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const [prevRes, trigRes] = await Promise.all([
                fetch('/api/cron/rental-reminders?preview=1').then(r => r.json()),
                fetch('/api/notifications/triggers').then(r => r.json()),
            ]);
            if (prevRes.success) setPreview(prevRes);
            else setError(prevRes.error || 'Failed to load rental follow-ups');
            if (trigRes.success) setTriggers(trigRes.data || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, []);

    const RENTAL_EVENTS = [
        { id: 'rent_due_reminder', label: 'Rent Due / Overdue Reminder' },
        { id: 'rental_contract_expiring', label: 'Final Month Follow-up (Call CX)' },
        { id: 'rental_contract_ended', label: 'Contract Ended Follow-up' },
        { id: 'rental_terminated', label: 'Contract Terminated Alert' },
        { id: 'rental_contract_created', label: 'New Rental Created Alert' },
    ];

    const missingAdminCount = RENTAL_EVENTS.filter(ev =>
        !triggers.some(t => t.event_type === ev.id && t.channel === 'push' && t.is_active && (t.audience || []).includes('admins'))
    ).length;

    const handleSetupTriggers = async () => {
        setSeeding(true);
        try {
            const res = await fetch('/api/notifications/triggers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'seed_rental_admin_defaults' }),
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error || 'Setup failed');
            await load();
        } catch (err) {
            setError(err.message);
        } finally {
            setSeeding(false);
        }
    };

    const handleRunNow = async (ignoreDailyDedup = false) => {
        setRunning(true);
        setRunResult(null);
        setError(null);
        try {
            const res = await fetch('/api/cron/rental-reminders', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ includeAllDue: true, ignoreDailyDedup }),
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error || 'Dispatch failed');
            setRunResult(data);
            await load();
        } catch (err) {
            setError(err.message);
        } finally {
            setRunning(false);
        }
    };

    return (
        <div style={{ display: 'grid', gap: '16px' }}>
            <div style={{ padding: '12px 16px', backgroundColor: '#6366f110', borderRadius: 'var(--radius-md)', border: '1px solid #6366f130' }}>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>
                    Automated rental follow-ups run daily at <strong>10:00 AM IST</strong> (excluding terminated contracts) and send push + in-app notifications to Admin Web, Admin Android APK, and configured customer triggers.
                </p>
            </div>

            {error && (
                <div style={{ padding: '12px 16px', borderRadius: 'var(--radius-md)', backgroundColor: '#ef444415', border: '1px solid #ef444440', color: '#ef4444', fontSize: '13px' }}>
                    ❌ {error}
                </div>
            )}

            {/* Admin Push Trigger Status Card */}
            <SectionCard
                title="Admin Push Trigger Readiness"
                subtitle="Active push notification rules targeting Admins (Web & Android APK)"
                action={
                    missingAdminCount > 0 && (
                        <button
                            type="button"
                            onClick={handleSetupTriggers}
                            disabled={seeding}
                            className="btn btn-primary"
                            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '6px 12px' }}
                        >
                            {seeding ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
                            {seeding ? 'Setting up...' : `Enable ${missingAdminCount} Missing Admin Trigger${missingAdminCount === 1 ? '' : 's'}`}
                        </button>
                    )
                }
            >
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                    {RENTAL_EVENTS.map(ev => {
                        const adminTrig = triggers.find(t => t.event_type === ev.id && t.channel === 'push' && (t.audience || []).includes('admins'));
                        const custTrig = triggers.find(t => t.event_type === ev.id && t.channel === 'push' && (t.audience || []).includes('customers'));
                        const isReady = Boolean(adminTrig?.is_active);
                        return (
                            <div key={ev.id} style={{
                                padding: '10px 12px', borderRadius: '8px',
                                backgroundColor: 'var(--bg-secondary)',
                                border: `1px solid ${isReady ? '#10b98140' : '#f59e0b40'}`
                            }}>
                                <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '4px' }}>{ev.label}</div>
                                <div style={{ fontSize: '11px', color: isReady ? '#10b981' : '#f59e0b', fontWeight: 600 }}>
                                    Admin Push: {isReady ? '● Active' : (adminTrig ? '○ Paused' : '○ Not Configured')}
                                </div>
                                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                                    Customer Push: {custTrig?.is_active ? '● Active' : '○ Not active'}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </SectionCard>

            {/* Pending Rental Follow-ups Preview & Dispatch */}
            <SectionCard
                title={`Active Rental Follow-ups Queue (${preview?.items?.length || 0})`}
                subtitle={preview ? `Evaluated ${preview.evaluated} active (non-terminated) rentals for ${preview.todayStr}` : 'Checking active rentals...'}
                action={
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                            type="button"
                            onClick={load}
                            disabled={loading || running}
                            className="btn btn-secondary"
                            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '6px 12px' }}
                        >
                            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                            Refresh
                        </button>
                        <button
                            type="button"
                            onClick={() => handleRunNow(false)}
                            disabled={running || loading}
                            className="btn btn-primary"
                            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '6px 12px' }}
                        >
                            {running ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                            {running ? 'Dispatching...' : 'Send Pending Follow-ups Now'}
                        </button>
                    </div>
                }
            >
                {runResult && (
                    <div style={{
                        padding: '12px 14px', marginBottom: '14px', borderRadius: '8px',
                        backgroundColor: '#10b98112', border: '1px solid #10b98135', fontSize: '13px',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px'
                    }}>
                        <div>
                            <strong style={{ color: '#10b981' }}>✓ Dispatch complete:</strong>{' '}
                            {runResult.dispatchedCount} item(s) triggered ({runResult.totalSent} push sent{runResult.totalFailed ? `, ${runResult.totalFailed} failed` : ''})
                            {runResult.skippedDuplicateCount > 0 ? ` · ${runResult.skippedDuplicateCount} already sent today` : ''}.
                        </div>
                        {runResult.skippedDuplicateCount > 0 && (
                            <button
                                type="button"
                                onClick={() => handleRunNow(true)}
                                disabled={running}
                                style={{
                                    padding: '4px 10px', borderRadius: '6px', border: '1px solid #6366f150',
                                    backgroundColor: '#6366f115', color: '#818cf8', fontSize: '11px', fontWeight: 700, cursor: 'pointer'
                                }}
                            >
                                Force Re-send All
                            </button>
                        )}
                    </div>
                )}

                {loading ? (
                    <div style={{ textAlign: 'center', padding: '32px' }}><Loader2 size={24} className="animate-spin" /></div>
                ) : !preview?.items?.length ? (
                    <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-secondary)', border: '2px dashed var(--border-primary)', borderRadius: 'var(--radius-md)' }}>
                        <CheckCircle size={32} style={{ color: '#10b981', marginBottom: '8px' }} />
                        <p style={{ margin: 0, fontWeight: 600 }}>All active rentals are up to date — no due/expiring follow-ups pending today.</p>
                    </div>
                ) : (
                    <div style={{ display: 'grid', gap: '10px' }}>
                        {preview.items.map((item, idx) => {
                            const badgeColor =
                                item.event_type === 'rental_contract_ended' ? '#ef4444'
                                : item.event_type === 'rental_contract_expiring' ? '#f59e0b'
                                : '#6366f1';
                            return (
                                <div key={`${item.dedup_key}-${idx}`} style={{
                                    padding: '12px 14px', borderRadius: '8px',
                                    backgroundColor: 'var(--bg-secondary)', border: `1px solid ${badgeColor}40`,
                                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px'
                                }}>
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                            <span style={{
                                                fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '99px',
                                                backgroundColor: `${badgeColor}18`, color: badgeColor
                                            }}>
                                                {item.category}
                                            </span>
                                            <strong style={{ fontSize: '14px' }}>{item.customer_name}</strong>
                                            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>• {item.product_name}</span>
                                        </div>
                                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                                            {item.status_label} · Rent: ₹{Number(item.amount || 0).toLocaleString('en-IN')}/mo
                                            {item.due_date ? ` · Due: ${item.due_date}` : ''}
                                            {item.end_date ? ` · Ends: ${item.end_date}` : ''}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </SectionCard>
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main NotificationCenter
// ─────────────────────────────────────────────────────────────────────────────
export default function NotificationCenter() {
    const [activeTab, setActiveTab] = useState('channels');
    const [channelSettings, setChannelSettings] = useState({ push: true, whatsapp: true });
    const [smsDlt, setSmsDlt] = useState(null);
    const [adminDeviceCount, setAdminDeviceCount] = useState(0);
    const [adminDevices, setAdminDevices] = useState([]);

    const loadChannelSettings = async () => {
        try {
            const res = await fetch('/api/notifications/channels');
            const data = await res.json();
            if (data.success) {
                if (data.channels) setChannelSettings(data.channels);
                if (data.smsDlt) setSmsDlt(data.smsDlt);
                if (typeof data.adminDeviceCount === 'number') setAdminDeviceCount(data.adminDeviceCount);
                if (Array.isArray(data.adminDevices)) setAdminDevices(data.adminDevices);
            }
        } catch (err) {
            console.warn('Failed to load channel settings:', err);
        }
    };

    const handleSaveSmsDlt = async (draft) => {
        const res = await fetch('/api/notifications/channels', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ smsDlt: draft }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save SMS config');
        if (data.smsDlt) setSmsDlt(data.smsDlt);
        return data;
    };

    useEffect(() => {
        loadChannelSettings();
    }, []);

    const handleToggleChannel = async (channelId) => {
        const next = { ...channelSettings, [channelId]: !(channelSettings[channelId] !== false) };
        setChannelSettings(next);
        try {
            await fetch('/api/notifications/channels', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(next),
            });
        } catch (err) {
            console.error('Failed to save channel settings:', err);
        }
    };

    const tabs = [
        { id: 'channels', label: 'Channels', icon: Smartphone },
        { id: 'rentals', label: 'Rental Follow-ups', icon: CalendarClock },
        { id: 'templates', label: 'Templates', icon: MessageSquare },
        { id: 'audience', label: 'Audience', icon: Users },
        { id: 'triggers', label: 'Triggers', icon: Zap },
        { id: 'compose', label: 'Compose & Send', icon: PenLine },
        { id: 'logs', label: 'Logs', icon: Clock },
        { id: 'inbox', label: 'Inbox', icon: Inbox },
    ];

    return (
        <div style={{ padding: 'var(--spacing-lg)', maxWidth: '1000px' }}>
            <div style={{ marginBottom: '24px' }}>
                <h2 style={{ margin: '0 0 6px', fontSize: '22px', fontWeight: 800 }}>Notification Center</h2>
                <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)' }}>
                    Manage notification channels, templates, triggers and logs across all user groups.
                </p>
            </div>

            {/* Tab Bar */}
            <div style={{ display: 'flex', borderBottom: '1px solid var(--border-primary)', marginBottom: '24px', overflowX: 'auto' }}>
                {tabs.map(tab => (
                    <TabButton key={tab.id} {...tab} active={activeTab === tab.id} onClick={setActiveTab} />
                ))}
            </div>

            {/* Tab Content */}
            {activeTab === 'channels' && (
                <ChannelsTab
                    channelSettings={channelSettings}
                    onToggleChannel={handleToggleChannel}
                    adminDeviceCount={adminDeviceCount}
                    adminDevices={adminDevices}
                    onRefreshDevices={loadChannelSettings}
                    smsDlt={smsDlt}
                    onSaveSmsDlt={handleSaveSmsDlt}
                />
            )}
            {activeTab === 'rentals' && <RentalFollowupsTab />}
            {activeTab === 'templates' && <TemplatesTab />}
            {activeTab === 'audience' && <AudienceTab />}
            {activeTab === 'triggers' && <TriggersTab />}
            {activeTab === 'compose' && <ComposeTab />}
            {activeTab === 'logs' && <LogsTab />}
            {activeTab === 'inbox' && <InboxTab />}

            <style jsx global>{`
                .form-control {
                    width: 100%;
                    padding: 10px 12px;
                    border: 1px solid var(--border-primary);
                    border-radius: var(--radius-md);
                    font-size: 13px;
                    background-color: var(--bg-elevated);
                    color: var(--text-primary);
                    transition: border-color 0.2s;
                    box-sizing: border-box;
                }
                .form-control:focus {
                    outline: none;
                    border-color: var(--color-primary);
                }
                .animate-spin { animation: spin 1s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
            `}</style>
        </div>
    );
}
