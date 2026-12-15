'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { LayoutDashboard, Briefcase, DollarSign, Package, FileText, LogOut } from 'lucide-react'
import JobsTab from './components/JobsTab'
import AccountsTab from './components/AccountsTab'
import InventoryTab from './components/InventoryTab'
import ReportsTab from './components/ReportsTab'
import './admin.css'
import './modal-improvements.css'
import NotificationBell from '@/components/common/NotificationBell'
import { usePushNotifications } from '@/hooks/usePushNotifications'
import DashboardFollowups from './components/DashboardFollowups'
import DashboardLivePerformance from './components/DashboardLivePerformance'
import ErrorBoundary from './components/ErrorBoundary'
import dynamic from 'next/dynamic'

import { resolveAdminSession, saveAdminSession, clearAdminSession } from '@/lib/auth-helpers'

const TechnicianLiveMap = dynamic(() => import('./components/reports/TechnicianLiveMap'), {
    ssr: false,
    loading: () => <div style={{ height: 325, borderRadius: 14, background: 'rgba(255,255,255,0.03)', border: '1px dashed rgba(56,189,248,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', fontSize: 14 }}>🗺️ Loading fleet map...</div>
})

const DashboardQuickInsights = dynamic(() => import('./components/DashboardQuickInsights'), {
    ssr: false,
    loading: () => <div style={{ height: 200, borderRadius: 14, background: 'rgba(255,255,255,0.03)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', fontSize: 14 }}>📊 Loading insights dashboard...</div>
})

const StorePOSModal = dynamic(() => import('./components/pos/StorePOSModal'), {
    ssr: false
})

export default function AdminApp() {
    const router = useRouter()
    const [activeTab, setActiveTab] = useState('dashboard')
    const [showPOSModal, setShowPOSModal] = useState(false)
    const [customerToOpen, setCustomerToOpen] = useState(null)
    const [jobToOpen, setJobToOpen] = useState(null)
    const [reportsSectionToOpen, setReportsSectionToOpen] = useState(null)
    const [reportsSubSectionToOpen, setReportsSubSectionToOpen] = useState(null)
    const [techSubTabToOpen, setTechSubTabToOpen] = useState(null)
    const [accountsFormToOpen, setAccountsFormToOpen] = useState(null)
    const [accountsSubTabToOpen, setAccountsSubTabToOpen] = useState(null)
    const [jobsViewTypeToOpen, setJobsViewTypeToOpen] = useState(null)
    const [jobsActiveTagsToOpen, setJobsActiveTagsToOpen] = useState(null)
    const [jobsViewNameToOpen, setJobsViewNameToOpen] = useState(null)
    const [authChecked, setAuthChecked] = useState(false)
    const [adminId, setAdminId] = useState(null)
    const [mounted, setMounted] = useState(false)
    const [foregroundToast, setForegroundToast] = useState(null)
    const [dismissedNotifBanner, setDismissedNotifBanner] = useState(false)

    useEffect(() => {
        setMounted(true)
    }, [])

    const handleAdminLogout = () => {
        if (typeof window !== 'undefined' && window.confirm('Are you sure you want to log out of Admin?')) {
            clearAdminSession();
            router.replace('/login?logout=true');
        }
    };

    // ── Auth Guard ─────────────────────────────────────────────────────────
    useEffect(() => {
        let isMounted = true;
        let retryCount = 0;
        const maxRetries = 3;

        const checkAuth = () => {
            const session = resolveAdminSession();
            if (session) {
                if (!isMounted) return;
                // Re-affirm persistent keys across localStorage, backup key, and cookies
                saveAdminSession(session);
                setAdminId('admin'); // Always use 'admin' as recipient_id to match notifications
                setAuthChecked(true);

                // Log active session for Installed Devices report
                const logAdminSession = async () => {
                    try {
                        const isNative = typeof window !== 'undefined' && (
                            window.Capacitor !== undefined || 
                            window.location.protocol === 'capacitor:'
                        );
                        
                        let devId = localStorage.getItem('device_session_id');
                        if (!devId) {
                            devId = 'dev_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
                            localStorage.setItem('device_session_id', devId);
                        }
                        
                        await fetch('/api/admin/reports/installed-devices', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                userId: 'admin',
                                userName: session.name || 'Admin',
                                role: 'admin',
                                platform: isNative ? 'Admin App (Mobile)' : 'Web Browser',
                                appVersion: '1.0.0',
                                deviceSessionId: devId
                            })
                        });
                    } catch (e) {
                        console.warn('Failed to log admin session:', e);
                    }
                };
                logAdminSession();
                return;
            }

            // Retry for cold-boot asynchronous storage initialization on Android WebView
            if (retryCount < maxRetries) {
                retryCount++;
                setTimeout(checkAuth, 120);
                return;
            }

            // Genuinely unauthenticated — send to login WITHOUT destructive storage wipes
            if (isMounted) {
                router.replace('/login');
            }
        };

        checkAuth();

        return () => {
            isMounted = false;
        };
    }, [router]);

    // ── Request push notification permission after login ────────────────────
    const { needsPrompt: needsNotifPrompt, promptNow: enableNotifications } =
        usePushNotifications({ userType: 'admin', userId: authChecked ? 'admin' : null })

    // Set up global function to open customer account from Jobs tab
    useEffect(() => {
        window.openCustomerAccount = (customer) => {
            setActiveTab('accounts')
            setCustomerToOpen(customer)
        }
        window.openJobInJobsTab = (job) => {
            setActiveTab('jobs')
            setJobToOpen(job)
        }
        window.openTechnicianManagement = (subTab) => {
            setReportsSectionToOpen('technicians')
            setTechSubTabToOpen(subTab)
            setActiveTab('reports')
        }
        window.openPerformanceTracking = (subTab) => {
            setReportsSectionToOpen('incentives')
            setTechSubTabToOpen(subTab)
            setActiveTab('reports')
        }
        window.openWebsiteAnalyticsLeadsTracker = () => {
            setReportsSectionToOpen('slots');
            setReportsSubSectionToOpen('🎯 Google Ads Leads & ROI Tracker');
            setActiveTab('reports');
        }
        window.openPOSModal = () => {
            setShowPOSModal(true);
        }
        window.openStorePOSReport = () => {
            setReportsSectionToOpen('pos-sales');
            setActiveTab('reports');
        }
        window.openCreatePaymentForm = () => {
            setAccountsFormToOpen('payment-voucher');
            setAccountsSubTabToOpen('payments');
            setActiveTab('accounts');
        }
        window.openCreatePurchaseForm = () => {
            setAccountsFormToOpen('purchase-invoice');
            setAccountsSubTabToOpen('purchases');
            setActiveTab('accounts');
        }
        window.openDaybookReport = () => {
            setReportsSectionToOpen('daybook');
            setActiveTab('reports');
        }
        window.openDayPlannerReport = () => {
            setReportsSectionToOpen('day-planner');
            setActiveTab('reports');
        }
        window.openRentalsReport = () => {
            setReportsSectionToOpen('rentals');
            setActiveTab('reports');
        }
        window.openCustomerPaymentsReport = () => {
            setReportsSectionToOpen('customer-payments');
            setActiveTab('reports');
        }
        window.openJobsMapWithFilter = (activeTags) => {
            setJobsViewTypeToOpen('map');
            setJobsActiveTagsToOpen(activeTags);
            setActiveTab('jobs');
        }
        window.openJobsSavedView = (viewName, viewType = 'map') => {
            setJobsViewNameToOpen(viewName);
            setJobsViewTypeToOpen(viewType);
            setActiveTab('jobs');
        }
        return () => {
            delete window.openPOSModal
            delete window.openStorePOSReport
            delete window.openCustomerAccount
            delete window.openJobInJobsTab
            delete window.openTechnicianManagement
            delete window.openPerformanceTracking
            delete window.openWebsiteAnalyticsLeadsTracker
            delete window.openCreatePaymentForm
            delete window.openCreatePurchaseForm
            delete window.openDaybookReport
            delete window.openDayPlannerReport
            delete window.openRentalsReport
            delete window.openCustomerPaymentsReport
            delete window.openJobsMapWithFilter
            delete window.openJobsSavedView
        }
    }, [])

    // Listen to visibilitychange (web/PWA) and Capacitor appStateChange (native app resume) to refresh active components
    useEffect(() => {
        if (typeof window === 'undefined') return;

        const handleForeground = () => {
            console.log('[App] Foreground focus/resume detected. Broadcasting refresh event...');
            window.dispatchEvent(new CustomEvent('refresh-active-tab'));
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                handleForeground();
            }
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);

        let appStateListener = null;
        const initCapacitorState = async () => {
            try {
                if (window.Capacitor) {
                    const { App } = await import('@capacitor/app');
                    appStateListener = await App.addListener('appStateChange', (state) => {
                        if (state.isActive) {
                            console.log('[Capacitor] App resumed (active)');
                            handleForeground();
                        }
                    });
                }
            } catch (err) {
                console.warn('Capacitor AppState listener failed to initialize:', err);
            }
        };
        initCapacitorState();

        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            if (appStateListener) {
                appStateListener.remove();
            }
        };
    }, [])

    // Handle URL query parameters and notification open events (clicks from phone panel or bell)
    useEffect(() => {
        if (typeof window === 'undefined') return;

        const processTargetParams = (urlStr) => {
            try {
                const targetUrl = urlStr ? new URL(urlStr, window.location.origin) : new URL(window.location.href);
                const tab = targetUrl.searchParams.get('tab');
                const jobId = targetUrl.searchParams.get('jobId') || targetUrl.searchParams.get('job_id');
                const customerId = targetUrl.searchParams.get('customerId') || targetUrl.searchParams.get('customer_id');
                const section = targetUrl.searchParams.get('section') || targetUrl.searchParams.get('sub');
                const subTab = targetUrl.searchParams.get('subTab');

                if (jobId) {
                    setActiveTab('jobs');
                    setJobToOpen({ id: jobId, job_number: jobId });
                } else if (customerId) {
                    setActiveTab('accounts');
                    setCustomerToOpen({ id: customerId });
                } else if (tab === 'reports' || section) {
                    setActiveTab('reports');
                    if (section) setReportsSectionToOpen(section);
                    if (subTab) setTechSubTabToOpen(subTab);
                } else if (tab && ['dashboard', 'jobs', 'accounts', 'inventory', 'reports'].includes(tab)) {
                    setActiveTab(tab);
                }
            } catch (err) {
                console.warn('Error processing target params:', err);
            }
        };

        processTargetParams();
        window.processAdminTargetParams = processTargetParams;

        const handlePopState = () => processTargetParams();
        window.addEventListener('popstate', handlePopState);

        const handleNotificationOpened = (e) => {
            const { link, jobId, tab } = e.detail || {};
            if (jobId) {
                setActiveTab('jobs');
                setJobToOpen({ id: jobId, job_number: jobId });
            } else if (link) {
                processTargetParams(link);
            } else if (tab) {
                setActiveTab(tab);
            }
        };
        window.addEventListener('app-notification-opened', handleNotificationOpened);

        let toastTimer = null;
        const handlePushReceived = (e) => {
            const detail = e.detail || {};
            setForegroundToast({
                id: Date.now(),
                title: detail.title || 'New Notification',
                body: detail.body || '',
                link: detail.data?.link || '',
            });
            if (toastTimer) clearTimeout(toastTimer);
            toastTimer = setTimeout(() => setForegroundToast(null), 8000);
        };
        window.addEventListener('app-push-received', handlePushReceived);

        return () => {
            delete window.processAdminTargetParams;
            window.removeEventListener('popstate', handlePopState);
            window.removeEventListener('app-notification-opened', handleNotificationOpened);
            window.removeEventListener('app-push-received', handlePushReceived);
            if (toastTimer) clearTimeout(toastTimer);
        };
    }, []);

    // ── Auth guard loading screen (AFTER all hooks) ─────────────────────────
    if (!authChecked) {
        return (
            <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary, #0f172a)', color: 'white', fontSize: 14 }}>
                Checking access...
            </div>
        )
    }
    // ───────────────────────────────────────────────────────────────────────

    const tabs = [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'jobs', label: 'Jobs', icon: Briefcase },
        { id: 'accounts', label: 'Accounts', icon: DollarSign },
        { id: 'inventory', label: 'Inventory', icon: Package },
        { id: 'reports', label: 'Reports', icon: FileText }
    ]

    const renderTabContent = () => {
        switch (activeTab) {
            case 'jobs':
                return (
                    <JobsTab 
                        jobToOpen={jobToOpen} 
                        onJobOpened={() => setJobToOpen(null)} 
                        initialViewType={jobsViewTypeToOpen}
                        initialActiveTags={jobsActiveTagsToOpen}
                        initialViewNameToOpen={jobsViewNameToOpen}
                        onClearInitial={() => {
                            setJobsViewTypeToOpen(null);
                            setJobsActiveTagsToOpen(null);
                            setJobsViewNameToOpen(null);
                        }}
                    />
                )
            case 'dashboard':
                return (
                    <div className="dashboard-placeholder" style={{ position: 'relative' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', maxWidth: '600px', margin: '0 auto 20px auto', position: 'relative' }}>
                            <h2 style={{ margin: 0 }}>Dashboard</h2>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                                <button
                                    onClick={handleAdminLogout}
                                    title="Log Out"
                                    style={{
                                        background: 'rgba(255, 255, 255, 0.05)',
                                        border: '1px solid rgba(255, 255, 255, 0.12)',
                                        borderRadius: 8,
                                        color: '#94a3b8',
                                        padding: '5px 9px',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 5
                                    }}
                                >
                                    <LogOut size={13} />
                                    <span>Logout</span>
                                </button>
                            </div>
                        </div>
                        
                        <div style={{ maxWidth: '600px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: 'var(--spacing-xl)' }}>
                            <DashboardLivePerformance />

                            <DashboardQuickInsights />

                            <div>
                                <h3 style={{ fontSize: 'var(--font-size-lg)', fontWeight: 600, marginBottom: 'var(--spacing-sm)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    👥 Technician Live Status
                                </h3>
                                <TechnicianLiveMap height={325} showRoster={true} isDashboard={true} hideMap={true} />
                            </div>

                            <DashboardFollowups />
                        </div>
                    </div>
                )
            case 'accounts':
                return (
                    <AccountsTab 
                        customerToOpen={customerToOpen} 
                        onCustomerOpened={() => setCustomerToOpen(null)} 
                        initialForm={accountsFormToOpen}
                        initialSubTab={accountsSubTabToOpen}
                        onClearInitial={() => {
                            setAccountsFormToOpen(null);
                            setAccountsSubTabToOpen(null);
                        }}
                    />
                )
            case 'inventory':
                return <InventoryTab />
            case 'reports':
                return (
                    <ReportsTab 
                        initialSection={reportsSectionToOpen}
                        initialSubSection={reportsSubSectionToOpen}
                        initialTechSubTab={techSubTabToOpen}
                        onClearInitial={() => {
                            setReportsSectionToOpen(null);
                            setReportsSubSectionToOpen(null);
                            setTechSubTabToOpen(null);
                        }}
                    />
                )
            default:
                return null
        }
    }

    if (!mounted || !authChecked) {
        return (
            <div style={{
                minHeight: "100vh",
                backgroundColor: "#090d16",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#64748b",
                fontFamily: "system-ui, -apple-system, sans-serif"
            }}>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
                    <div style={{
                        width: 32,
                        height: 32,
                        borderRadius: "50%",
                        border: "2px solid rgba(255, 255, 255, 0.1)",
                        borderTopColor: "#6366f1",
                        animation: "adminSpin 0.8s linear infinite"
                    }} />
                    <span style={{ fontSize: 13, letterSpacing: "0.02em", color: "#94a3b8" }}>Loading Admin Portal...</span>
                </div>
                <style>{`@keyframes adminSpin { to { transform: rotate(360deg); } }`}</style>
            </div>
        );
    }

    return (
        <div className="admin-app">
            {/* ── Web push permission prompt banner ── */}
            {needsNotifPrompt && !dismissedNotifBanner && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, right: 0, zIndex: 9999,
                    backgroundColor: '#f59e0b', color: '#0f172a',
                    padding: '10px 16px', display: 'flex', alignItems: 'center',
                    justifyContent: 'space-between', gap: 12, fontSize: 13, fontWeight: 600,
                }}>
                    <span>🔔 Enable push notifications for real-time rental &amp; job alerts</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button
                            onClick={enableNotifications}
                            style={{
                                padding: '6px 14px', backgroundColor: '#0f172a', color: '#f59e0b',
                                border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 13,
                            }}
                        >
                            Enable
                        </button>
                        <button
                            onClick={() => setDismissedNotifBanner(true)}
                            title="Dismiss"
                            style={{
                                padding: '4px 8px', backgroundColor: 'transparent', color: '#0f172a',
                                border: 'none', fontWeight: 700, cursor: 'pointer', fontSize: 16, lineHeight: 1,
                            }}
                        >
                            ×
                        </button>
                    </div>
                </div>
            )}

            {/* ── Foreground push toast (Web + Android APK) ── */}
            {foregroundToast && (
                <div style={{
                    position: 'fixed',
                    top: needsNotifPrompt && !dismissedNotifBanner ? 54 : 16,
                    right: 16,
                    left: 16,
                    maxWidth: 420,
                    margin: '0 auto',
                    zIndex: 10000,
                    backgroundColor: '#13192b',
                    border: '1px solid #6366f1',
                    borderRadius: 12,
                    padding: '12px 14px',
                    boxShadow: '0 14px 36px rgba(0,0,0,0.45)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 12,
                    color: '#f8fafc',
                }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#a5b4fc', marginBottom: 2 }}>
                            🔔 {foregroundToast.title}
                        </div>
                        {foregroundToast.body && (
                            <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.4 }}>
                                {foregroundToast.body}
                            </div>
                        )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                        {foregroundToast.link && (
                            <button
                                onClick={() => {
                                    const link = foregroundToast.link;
                                    setForegroundToast(null);
                                    if (typeof window.processAdminTargetParams === 'function') {
                                        window.processAdminTargetParams(link);
                                    }
                                }}
                                style={{
                                    padding: '5px 10px', borderRadius: 7, border: 'none',
                                    backgroundColor: '#6366f1', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                                }}
                            >
                                View
                            </button>
                        )}
                        <button
                            onClick={() => setForegroundToast(null)}
                            style={{
                                padding: '4px 6px', borderRadius: 6, border: 'none',
                                backgroundColor: 'rgba(255,255,255,0.08)', color: '#94a3b8', fontSize: 14, cursor: 'pointer', lineHeight: 1,
                            }}
                        >
                            ×
                        </button>
                    </div>
                </div>
            )}

            {/* Persistent Admin Alert Bar across all tabs */}
            {adminId && (
                <div
                    style={{
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '6px 14px',
                        backgroundColor: 'var(--bg-elevated)',
                        borderBottom: '1px solid var(--border-primary)',
                        position: 'relative',
                        zIndex: 400,
                        minHeight: '40px',
                    }}
                >
                    <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', letterSpacing: '0.02em' }}>
                        Sorted Admin
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', position: 'relative' }}>
                        <NotificationBell recipientId={adminId} recipientType="admin" theme="dark" />
                    </div>
                </div>
            )}

            {/* Main Content */}
            <div className="admin-content-area">
                {renderTabContent()}
            </div>

            {/* Bottom Navigation */}
            <nav className="bottom-nav">
                {tabs.map(tab => {
                    const Icon = tab.icon
                    return (
                        <button
                            key={tab.id}
                            className={`bottom-nav-item ${activeTab === tab.id ? 'active' : ''}`}
                            onClick={() => setActiveTab(tab.id)}
                        >
                            <Icon size={20} />
                            <span>{tab.label}</span>
                        </button>
                    )
                })}
            </nav>

            {/* Store POS Modal */}
            {showPOSModal && (
                <ErrorBoundary onReset={() => setShowPOSModal(false)}>
                    <StorePOSModal
                        isOpen={showPOSModal}
                        onClose={() => setShowPOSModal(false)}
                    />
                </ErrorBoundary>
            )}
        </div>
    );
}
