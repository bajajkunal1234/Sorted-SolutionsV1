'use client'

import { useState, useEffect } from 'react';
import { FileText, Globe, DollarSign, Settings, Calendar, CalendarClock, Printer, List, TrendingUp, Clock, Shield, Award, MessageSquare, QrCode, Package, History, ChevronRight, Building2, Moon, Sun, Search, Users, Database, Bell, Home, Smartphone, BookOpen, Mail, Download, Store, CreditCard, CheckCircle2, UserCheck, Wallet, Zap, RotateCcw } from 'lucide-react';
import DaybookView from './reports/DaybookView';
import StorePOSReport from './reports/StorePOSReport';
import DayPlannerTab from './reports/DayPlannerTab';
import VoucherNumberingSettings from './reports/VoucherNumberingSettings';

import WebsiteSettings from './reports/WebsiteSettings';
import PrintSetup from './reports/PrintSetup';
import IncentivesManagement from './reports/IncentivesManagement';
import FinancialReports from './reports/FinancialReports';
import InventoryReports from './reports/InventoryReports';
import NotificationCenter from './reports/NotificationCenter';
import QRCodeManager from './admin/QRCodeManager';
import RentalsTab from './reports/RentalsTab';
import AMCTab from './reports/AMCTab';
import BankAccountsReport from './reports/BankAccountsReport';
import InteractionsTab from './InteractionsTab';
import CompanyDetailsModal from './CompanyDetailsModal';
import TechnicianManagement from './reports/TechnicianManagement';
import AdminPropertiesTab from './reports/AdminPropertiesTab';
import CustomerAppSettings from './reports/CustomerAppSettings';
import PartnerAppSettings from './reports/PartnerAppSettings';
import SmartAssignSettings from './reports/SmartAssignSettings';
import WarrantyManagementTab from './reports/WarrantyManagementTab';
import AmcRentalSettingsTab from './reports/AmcRentalSettingsTab';
import QuoteApprovalsQueueTab from './reports/QuoteApprovalsQueueTab';
import AutocompleteSearch from '@/components/admin/AutocompleteSearch';
import AdminSupportPanel from '@/components/admin/support/AdminSupportPanel';
import SupportInbox from './reports/SupportInbox';
import MapSettingsTab from './reports/MapSettingsTab';
import InstalledDevicesReport from './reports/InstalledDevicesReport';

import { categoryGroups, settingsByCategory } from '@/lib/data/websiteSettingsData';
import { DEFAULT_PARTNER_SETTINGS } from '@/lib/partnerConfig';
import { probeApkAvailability, triggerApkNavigation, handlePartnerApkDownloadClick } from '@/lib/apkDownload';

import SQLRunnerPage from '../system/sql/page';

function ReportsTab({ initialSection, initialSubSection, initialTechSubTab, headerRight = null, onClearInitial }) {
    const [activeSection, setActiveSection] = useState(null); // null = homepage
    const [subSection, setSubSection] = useState(null);
    const [customSubTab, setCustomSubTab] = useState(null);
    const [currentTechSubTab, setCurrentTechSubTab] = useState(initialTechSubTab || null);
    const [bankAccountsSubTab, setBankAccountsSubTab] = useState('transactions');
    const [showCompanyDetails, setShowCompanyDetails] = useState(false);
    const [isDarkMode, setIsDarkMode] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [isMobile, setIsMobile] = useState(false);
    const [partnerApkUrl, setPartnerApkUrl] = useState(DEFAULT_PARTNER_SETTINGS.appFeatures.partnerApkUrl);
    const [partnerApkInfo, setPartnerApkInfo] = useState({ checked: false, available: null, sizeLabel: null });

    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth < 768);
        handleResize();
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    useEffect(() => {
        let cancelled = false;
        const loadPartnerApk = async () => {
            let resolvedUrl = DEFAULT_PARTNER_SETTINGS.appFeatures.partnerApkUrl;
            try {
                const res = await fetch('/api/partner/settings', { cache: 'no-store' });
                if (res.ok) {
                    const data = await res.json();
                    if (data?.success && data.settings?.appFeatures?.partnerApkUrl) {
                        resolvedUrl = data.settings.appFeatures.partnerApkUrl;
                    }
                }
            } catch {
                // Keep default APK URL fallback
            }
            if (!cancelled) {
                setPartnerApkUrl(resolvedUrl);
            }
            const info = await probeApkAvailability(resolvedUrl);
            if (!cancelled) {
                setPartnerApkInfo(info);
            }
        };
        loadPartnerApk();
        return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        if (initialSection) {
            if (initialSection === 'customer-payments') {
                setActiveSection('bank-accounts');
                setBankAccountsSubTab('collections');
            } else {
                setActiveSection(initialSection);
            }
            if (initialSubSection) {
                setSubSection(initialSubSection);
            }
            if (initialTechSubTab) {
                setCurrentTechSubTab(initialTechSubTab);
            }
            if (onClearInitial) onClearInitial();
        }
    }, [initialSection, initialSubSection, initialTechSubTab, onClearInitial]);

    // Synchronize toggle state with actual document theme attribute upon mounting
    useEffect(() => {
        const theme = document.documentElement.getAttribute('data-theme');
        setIsDarkMode(theme !== 'light');
    }, []);

    const sections = [
        { id: 'day-planner', label: 'Day Planner & Calendar', icon: CalendarClock, component: DayPlannerTab, color: '#6366f1', description: 'Plan daily activities, payment due dates, customer visits, and reminders' },
        { id: 'daybook', label: 'Daybook', icon: Calendar, component: DaybookView, color: '#3b82f6', description: 'View daily transaction records' },
        { id: 'properties', label: 'Properties', icon: Home, component: AdminPropertiesTab, color: '#f59e0b', description: 'Manage properties, tenants and service history' },
        { id: 'rentals', label: 'Rentals', icon: Package, component: RentalsTab, color: '#8b5cf6', description: 'Manage rental agreements' },
        { id: 'amc', label: 'AMC', icon: Shield, component: AMCTab, color: '#06b6d4', description: 'Annual Maintenance Contracts' },
        { id: 'interactions', label: 'Interactions', icon: History, component: InteractionsTab, color: '#ec4899', description: 'View all customer interactions' },
        { id: 'numbering', label: 'Voucher Numbering', icon: Settings, component: VoucherNumberingSettings, color: '#6366f1', description: 'Configure voucher sequences' },

        { id: 'slots', label: 'Website Settings', icon: Clock, component: WebsiteSettings, color: '#f97316', description: 'Manage website content & forms' },
        { id: 'print', label: 'Print Setup', icon: Printer, component: PrintSetup, color: '#84cc16', description: 'Configure print templates' },
        { id: 'technicians', label: 'Technician Management', icon: Users, component: TechnicianManagement, color: '#3b82f6', description: 'Manage technician accounts, credentials and permissions' },
        { id: 'incentives', label: 'Performance Tracking', icon: Award, component: IncentivesManagement, color: '#0ea5e9', description: 'Track technician daily metrics and target achievements' },
        { id: 'financial', label: 'Financial Reports', icon: TrendingUp, component: FinancialReports, color: '#a855f7', description: 'View financial analytics' },
        { id: 'pos-sales', label: 'Store POS Sales Summary', icon: Store, component: StorePOSReport, color: '#f59e0b', description: 'Frequently sold POS items & quantities, bills, payment modes (UPI vs Cash), and revenue summary' },
        { id: 'inventory-reports', label: 'Inventory Reports', icon: Package, component: InventoryReports, color: '#10b981', description: 'Analyse stock, valuation and product performance by category and brand' },
        { id: 'customer-app', label: 'Customer App', icon: Smartphone, component: CustomerAppSettings, color: '#ec4899', description: 'Manage customer app homepage banners' },
        { id: 'partner-app', label: 'Partner App', icon: UserCheck, component: PartnerAppSettings, color: '#f59e0b', description: 'Manage 3-step partner onboarding, interview queue, pincode map & Flex / Growth / Core tiers' },
        { id: 'quote-approvals', label: 'Company Quote Approvals', icon: CheckCircle2, component: QuoteApprovalsQueueTab, color: '#f59e0b', description: 'Approve, price-adjust, or reject off-rate-card partner quotes & mid-job add-ons before Customer OTP' },
        { id: 'smart-assign', label: 'Smart Assign Settings', icon: Zap, component: SmartAssignSettings, color: '#3b82f6', description: 'Configure auto-assign vs timed cascade dispatch, scoring weights, partner priorities & lead fee refunds' },
        { id: 'warranty-management', label: 'Warranty Management', icon: RotateCcw, component: WarrantyManagementTab, color: '#10b981', description: 'Configure 90-day repair warranty vs service/install, repeat callback reasons & Partner A -> B rework penalties' },
        { id: 'amc-rental-settings', label: 'AMC & Rental Settings', icon: Shield, component: AmcRentalSettingsTab, color: '#06b6d4', description: 'Configure ₹0 lead fee policy and fixed payout matrix for upcoming In-House AMC & Rental dispatch' },
        { id: 'notifications', label: 'Notification Center', icon: Bell, component: NotificationCenter, color: '#f59e0b', description: 'Manage push, WhatsApp notifications, templates and triggers' },
        { id: 'qrcodes', label: 'QR Codes', icon: QrCode, component: QRCodeManager, color: '#eab308', description: 'Generate and manage QR codes' },
        { id: 'sql', label: 'SQL Runner', icon: Database, component: SQLRunnerPage, color: '#ef4444', description: 'Run raw SQL queries (Admin Only)' },
        { id: 'bank-accounts', label: 'Bank Accounts', icon: Building2, component: BankAccountsReport, color: '#10b981', description: 'Manage bank settings, customer collections, gateway clearing, and reconciliation' },
        { id: 'support-sops', label: 'Support SOPs', icon: BookOpen, component: AdminSupportPanel, color: '#8b5cf6', description: 'View and manage technician SOP knowledge base and guides' },
        { id: 'support-inbox', label: 'Support Inbox', icon: Mail, component: SupportInbox, color: '#3b82f6', description: 'Manage customer emails sent to support@sortedsolutions.in and other mailboxes' },
        { id: 'map-settings', label: 'Map Settings', icon: Globe, component: MapSettingsTab, color: '#06b6d4', description: 'Configure satellite views, marker styles, overlays and routing for maps' },
        { id: 'installed-devices', label: 'Installed Devices', icon: Smartphone, component: InstalledDevicesReport, color: '#ec4899', description: 'View latest app versions, installed and logged-in devices' },
    ];

    // Create searchable index of all settings
    const searchSuggestions = [
        ...sections.map(s => ({ ...s, type: 'section' })),
        { id: 'bank-accounts', subTab: 'collections', label: 'Customer Payments (Collections)', icon: DollarSign, color: '#f59e0b', description: 'Verify tracking of payments collected by technicians', type: 'section' },
        { id: 'pos-sales', label: 'Frequently Sold POS Items & Quantities', icon: Store, color: '#f59e0b', description: 'Fastest-moving items, quantities and sales analytics', type: 'section' },
        { id: 'pos-sales', label: 'Store POS Sales Summary', icon: Store, color: '#f59e0b', description: 'Over-the-counter sales, bills, and UPI vs cash split', type: 'section' },
        { id: 'day-planner', label: 'Payment Reminders (Planner)', icon: DollarSign, color: '#10b981', description: 'Schedule and manage payment due dates', type: 'section' },
        { id: 'day-planner', label: 'Visit Reminders (Planner)', icon: CalendarClock, color: '#8b5cf6', description: 'Schedule client, site, and technician visits', type: 'section' },
        { id: 'partner-app', subTab: 'onboarding', label: 'Partner Onboarding Settings', icon: UserCheck, color: '#f59e0b', description: 'Configure 3-step self-onboarding wizard & post-interview agreement clauses', type: 'section' },
        { id: 'partner-app', subTab: 'applications', label: 'Partner Applications Queue', icon: UserCheck, color: '#3b82f6', description: 'Review submitted 3-step partner applications for interview & approval', type: 'section' },
        { id: 'partner-app', subTab: 'tiers', label: 'Partner Tiers & Economics (Flex / Growth / Core)', icon: Award, color: '#10b981', description: 'Configure Flex, Growth and Core job shares, salaries, leads & wallet', type: 'section' },
        ...categoryGroups.map(g => ({
            id: g.id,
            label: g.label,
            description: g.description,
            color: g.color,
            type: 'website-setting',
            parentId: 'slots',
            categoryLabel: 'Website Settings'
        })),
        ...Object.entries(settingsByCategory).flatMap(([catId, settings]) =>
            settings.map(s => ({
                ...s,
                type: 'website-setting',
                parentId: 'slots',
                categoryLabel: catId.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase())
            }))
        )
    ];

    // Restore Toggle dark mode
    const toggleDarkMode = () => {
        const nextMode = !isDarkMode;
        setIsDarkMode(nextMode);
        if (nextMode) {
            document.documentElement.setAttribute('data-theme', 'dark');
            localStorage.setItem('theme', 'dark');
        } else {
            document.documentElement.setAttribute('data-theme', 'light');
            localStorage.setItem('theme', 'light');
        }
    };

    const handleSelect = (item) => {
        if (item.type === 'section') {
            if (item.id === 'customer-payments') {
                setActiveSection('bank-accounts');
                setBankAccountsSubTab('collections');
            } else {
                setActiveSection(item.id);
                if (item.subTab) {
                    if (item.id === 'bank-accounts') setBankAccountsSubTab(item.subTab);
                    else setCustomSubTab(item.subTab);
                }
            }
            setSubSection(null);
            if (!item.subTab) setCustomSubTab(null);
        } else if (item.type === 'website-setting') {
            setActiveSection(item.parentId);
            setSubSection(item.id);
            setCustomSubTab(null);
        }
        setSearchTerm('');
    };

    const ActiveComponent = sections.find(s => s.id === activeSection)?.component;
    const activeLabel = sections.find(s => s.id === activeSection)?.label;

    return (
        <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
            {/* Header */}
            <div style={{
                padding: 'var(--spacing-md)',
                backgroundColor: 'var(--bg-elevated)',
                borderBottom: '1px solid var(--border-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 'var(--spacing-md)',
                flexWrap: 'wrap'
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-md)', flex: 1 }}>
                    <FileText size={24} style={{ color: 'var(--color-primary)' }} />
                    <h2 style={{ fontSize: 'var(--font-size-xl)', fontWeight: 600, margin: 0 }}>
                        {subSection ? (
                            searchSuggestions.find(s => s.id === subSection)?.label || subSection
                        ) : activeLabel || 'Reports & Settings'}
                    </h2>


                </div>

                {/* Search Bar */}
                {!activeSection && (
                    <div style={{ flex: 1, minWidth: '200px', maxWidth: '400px' }}>
                        <AutocompleteSearch
                            placeholder="Search settings, reports, locations..."
                            value={searchTerm}
                            onChange={setSearchTerm}
                            suggestions={searchSuggestions}
                            onSelect={handleSelect}
                            searchKey="label"
                            renderSuggestion={(item) => {
                                const Icon = item.icon || Settings;
                                return (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', width: '100%' }}>
                                        <div style={{
                                            padding: '6px',
                                            borderRadius: '6px',
                                            backgroundColor: `${item.color}15`,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center'
                                        }}>
                                            <Icon size={16} style={{ color: item.color }} />
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                            <span style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>
                                                {item.label}
                                            </span>
                                            <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)' }}>
                                                {item.type === 'website-setting' ? `Website Settings > ${item.categoryLabel}` : item.description}
                                            </span>
                                        </div>
                                    </div>
                                );
                            }}
                        />
                    </div>
                )}

                <div style={{ display: 'flex', gap: 'var(--spacing-sm)', alignItems: 'center', flexWrap: 'wrap' }}>
                    <a
                        href="/downloads/admin-app.apk"
                        download="admin-app.apk"
                        className="btn btn-primary"
                        onClick={(e) => triggerApkNavigation(e, '/downloads/admin-app.apk', '/downloads/admin-app.apk')}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '10px 12px'
                        }}
                        title="Download Admin App APK"
                    >
                        <Download size={18} />
                    </a>
                    <a
                        href="/downloads/technician-app-v10.apk"
                        download="technician-app-v10.apk"
                        className="btn btn-secondary"
                        onClick={(e) => triggerApkNavigation(e, '/downloads/technician-app-v10.apk', '/downloads/technician-app-v10.apk')}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '10px 12px'
                        }}
                        title="Download Tech App v10 APK"
                    >
                        <Download size={18} />
                    </a>
                    <a
                        href={partnerApkUrl}
                        download="SortedPartner.apk"
                        className="btn btn-secondary"
                        onClick={(e) => handlePartnerApkDownloadClick(e, partnerApkUrl, partnerApkInfo.available)}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px',
                            padding: '10px 12px',
                            border: '1px solid rgba(245, 158, 11, 0.45)',
                            backgroundColor: 'rgba(245, 158, 11, 0.14)',
                            color: '#f59e0b',
                            fontSize: '12px',
                            fontWeight: 700,
                            whiteSpace: 'nowrap',
                            textDecoration: 'none'
                        }}
                        title={
                            partnerApkInfo.checked && partnerApkInfo.available === false
                                ? `Partner App APK not uploaded yet (${partnerApkUrl})`
                                : `Download Partner App APK${partnerApkInfo.sizeLabel ? ` (${partnerApkInfo.sizeLabel})` : ''}`
                        }
                    >
                        <Download size={16} />
                        <span>Partner APK</span>
                    </a>
                    <button
                        onClick={toggleDarkMode}
                        className="btn btn-secondary"
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '10px 12px'
                        }}
                        title={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                    >
                        {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
                    </button>
                    <button
                        className="btn btn-secondary"
                        onClick={() => setShowCompanyDetails(true)}
                        data-company-details-btn
                        style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-xs)' }}
                    >
                        <Building2 size={16} />
                        Company Details
                    </button>
                    {headerRight}
                </div>
            </div>

            {/* Breadcrumb Navigation */}
            <div style={{
                padding: isMobile ? '4px 8px' : 'var(--spacing-sm) var(--spacing-md)',
                backgroundColor: 'var(--bg-primary)',
                borderBottom: '1px solid var(--border-primary)',
                display: 'flex',
                alignItems: 'center',
                gap: isMobile ? '4px' : 'var(--spacing-xs)',
                fontSize: isMobile ? '11px' : 'var(--font-size-sm)',
                minHeight: isMobile ? '34px' : '40px',
                boxSizing: 'border-box'
            }}>
                {isMobile && activeSection === 'bank-accounts' ? (
                    <button
                        onClick={() => {
                            setActiveSection(null);
                            setSubSection(null);
                            setCustomSubTab(null);
                        }}
                        style={{
                            background: 'none',
                            border: 'none',
                            padding: '2px 4px',
                            color: 'var(--text-secondary)',
                            fontSize: '11px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '2px',
                            flexShrink: 0
                        }}
                    >
                        ‹ Reports
                    </button>
                ) : (
                    <>
                        <span
                            style={{
                                cursor: 'pointer',
                                color: activeSection ? 'var(--text-secondary)' : 'var(--text-primary)',
                                fontWeight: activeSection ? 400 : 700,
                                transition: 'color 0.2s ease'
                            }}
                            onMouseEnter={(e) => activeSection && (e.currentTarget.style.color = 'var(--color-primary)')}
                            onMouseLeave={(e) => activeSection && (e.currentTarget.style.color = 'var(--text-secondary)')}
                            onClick={() => {
                                setActiveSection(null);
                                setSubSection(null);
                                setCustomSubTab(null);
                            }}
                        >
                            Reports
                        </span>
                        {activeSection && (
                            <>
                                <span style={{ color: 'var(--text-tertiary)' }}>›</span>
                                <span
                                    style={{
                                        cursor: subSection ? 'pointer' : 'default',
                                        color: subSection ? 'var(--text-secondary)' : 'var(--text-primary)',
                                        fontWeight: subSection ? 400 : 700,
                                        transition: 'color 0.2s ease'
                                    }}
                                    onMouseEnter={(e) => subSection && (e.currentTarget.style.color = 'var(--color-primary)')}
                                    onMouseLeave={(e) => subSection && (e.currentTarget.style.color = 'var(--text-secondary)')}
                                    onClick={() => setSubSection(null)}
                                >
                                    {activeLabel}
                                </span>
                            </>
                        )}
                        {subSection && (
                            <>
                                {typeof subSection === 'string' && subSection.includes('›') ? (
                                    subSection.split('›').map((part, idx, arr) => {
                                        const isLast = idx === arr.length - 1;
                                        return (
                                            <span key={idx} style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-xs)' }}>
                                                <span style={{ color: 'var(--text-tertiary)' }}>›</span>
                                                <span
                                                    style={{
                                                        cursor: !isLast ? 'pointer' : 'default',
                                                        color: !isLast ? 'var(--text-secondary)' : 'var(--text-primary)',
                                                        fontWeight: !isLast ? 400 : 700,
                                                        transition: 'color 0.2s ease'
                                                    }}
                                                    onMouseEnter={(e) => !isLast && (e.currentTarget.style.color = 'var(--color-primary)')}
                                                    onMouseLeave={(e) => !isLast && (e.currentTarget.style.color = 'var(--text-secondary)')}
                                                    onClick={() => {
                                                        if (!isLast) {
                                                            setSubSection(arr.slice(0, idx + 1).join(' › ').trim());
                                                        }
                                                    }}
                                                >
                                                    {part.trim()}
                                                </span>
                                            </span>
                                        );
                                    })
                                ) : (
                                    <>
                                        <span style={{ color: 'var(--text-tertiary)' }}>›</span>
                                        <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>
                                            {searchSuggestions.find(s => s.id === subSection || s.label === subSection)?.label || subSection}
                                        </span>
                                    </>
                                )}
                            </>
                        )}
                    </>
                )}
                {activeSection === 'bank-accounts' && (
                    <div style={{
                        marginLeft: 'auto',
                        display: 'flex',
                        gap: '2px',
                        backgroundColor: 'var(--bg-secondary)',
                        padding: '2px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border-primary)',
                        overflowX: 'auto',
                        WebkitOverflowScrolling: 'touch',
                        scrollbarWidth: 'none',
                        msOverflowStyle: 'none',
                        flexShrink: 0
                    }}>
                        {[
                            { id: 'transactions', label: 'Reconcile', icon: History },
                            { id: 'collections', label: 'Collections', icon: DollarSign },
                            { id: 'gateways', label: 'Gateways', icon: CreditCard },
                            { id: 'settlements', label: 'Settlements', icon: CheckCircle2 },
                            { id: 'partner-payouts', label: 'Partner Payouts', icon: Wallet },
                            { id: 'setup', label: 'Setup', icon: Settings },
                        ].map(tab => {
                            const Icon = tab.icon;
                            const isActive = bankAccountsSubTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    onClick={() => setBankAccountsSubTab(tab.id)}
                                    style={{
                                        padding: isMobile ? '3px 6px' : '4px 8px',
                                        borderRadius: 'var(--radius-sm)',
                                        border: 'none',
                                        backgroundColor: isActive ? 'var(--color-primary)' : 'transparent',
                                        color: isActive ? '#ffffff' : 'var(--text-secondary)',
                                        fontWeight: 600,
                                        fontSize: isMobile ? '10.5px' : '11px',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '3px',
                                        whiteSpace: 'nowrap',
                                        flexShrink: 0,
                                        transition: 'all 0.15s'
                                    }}
                                >
                                    {!isMobile && <Icon size={12} style={{ opacity: 0.8 }} />}
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Content Area */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                {!activeSection ? (
                    // Reports Homepage
                    <div style={{ padding: 'var(--spacing-lg)' }}>
                        <div style={{ marginBottom: 'var(--spacing-xl)' }}>
                            <h2 style={{ fontSize: 'var(--font-size-2xl)', fontWeight: 700, marginBottom: 'var(--spacing-xs)' }}>
                                Reports & Settings Dashboard
                            </h2>
                            <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)', margin: 0 }}>
                                Access all reports, analytics, and system configurations from one place
                            </p>
                        </div>

                        {/* Category Grid */}
                        <div style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                            gap: 'var(--spacing-md)'
                        }}>
                            {sections.map(section => {
                                const Icon = section.icon;
                                const isDisabled = !section.component;

                                return (
                                    <button
                                        key={section.id}
                                        onClick={() => {
                                            if (section.component) {
                                                setActiveSection(section.id);
                                                setCustomSubTab(null);
                                            }
                                        }}
                                        disabled={isDisabled}
                                        className="card"
                                        style={{
                                            padding: 'var(--spacing-lg)',
                                            border: '2px solid var(--border-primary)',
                                            borderRadius: 'var(--radius-lg)',
                                            backgroundColor: 'var(--bg-elevated)',
                                            cursor: isDisabled ? 'not-allowed' : 'pointer',
                                            transition: 'all 0.2s ease',
                                            textAlign: 'left',
                                            position: 'relative',
                                            overflow: 'hidden',
                                            opacity: isDisabled ? 0.5 : 1
                                        }}
                                        onMouseEnter={(e) => {
                                            if (!isDisabled) {
                                                e.currentTarget.style.borderColor = section.color;
                                                e.currentTarget.style.transform = 'translateY(-4px)';
                                                e.currentTarget.style.boxShadow = `0 8px 24px ${section.color}20`;
                                            }
                                        }}
                                        onMouseLeave={(e) => {
                                            if (!isDisabled) {
                                                e.currentTarget.style.borderColor = 'var(--border-primary)';
                                                e.currentTarget.style.transform = 'translateY(0)';
                                                e.currentTarget.style.boxShadow = 'none';
                                            }
                                        }}
                                    >
                                        {/* Icon Background */}
                                        <div style={{
                                            position: 'absolute',
                                            top: '-20px',
                                            right: '-20px',
                                            width: '100px',
                                            height: '100px',
                                            borderRadius: '50%',
                                            backgroundColor: section.color,
                                            opacity: 0.1
                                        }} />

                                        {/* Content */}
                                        <div style={{ position: 'relative', zIndex: 1 }}>
                                            <div style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 'var(--spacing-sm)',
                                                marginBottom: 'var(--spacing-sm)'
                                            }}>
                                                <div style={{
                                                    padding: 'var(--spacing-sm)',
                                                    borderRadius: 'var(--radius-md)',
                                                    backgroundColor: `${section.color}15`,
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center'
                                                }}>
                                                    <Icon size={24} style={{ color: section.color }} />
                                                </div>
                                                <h3 style={{
                                                    fontSize: 'var(--font-size-base)',
                                                    fontWeight: 600,
                                                    margin: 0,
                                                    color: 'var(--text-primary)',
                                                    flex: 1
                                                }}>
                                                    {section.label}
                                                </h3>
                                            </div>
                                            <p style={{
                                                fontSize: 'var(--font-size-sm)',
                                                color: 'var(--text-secondary)',
                                                margin: 0,
                                                lineHeight: 1.5
                                            }}>
                                                {section.description}
                                            </p>
                                        </div>

                                        {/* Arrow Indicator */}
                                        {!isDisabled && (
                                            <div style={{
                                                position: 'absolute',
                                                bottom: 'var(--spacing-md)',
                                                right: 'var(--spacing-md)',
                                                color: section.color,
                                                opacity: 0.5
                                            }}>
                                                <ChevronRight size={20} />
                                            </div>
                                        )}

                                        {/* Coming Soon Badge */}
                                        {isDisabled && (
                                            <div style={{
                                                position: 'absolute',
                                                top: 'var(--spacing-sm)',
                                                right: 'var(--spacing-sm)',
                                                padding: '4px 8px',
                                                borderRadius: 'var(--radius-sm)',
                                                backgroundColor: 'var(--bg-tertiary)',
                                                color: 'var(--text-tertiary)',
                                                fontSize: 'var(--font-size-xs)',
                                                fontWeight: 500
                                            }}>
                                                Soon
                                            </div>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                ) : ActiveComponent ? (
                    <ActiveComponent
                        subSection={subSection}
                        setSubSection={setSubSection}
                        searchTerm={searchTerm}
                        setSearchTerm={setSearchTerm}
                        initialSubTab={
                            customSubTab || (activeSection === 'technicians' || activeSection === 'incentives' || activeSection === 'partner-app'
                                ? (currentTechSubTab || initialTechSubTab)
                                : null)
                        }
                        navigateToSection={(sectionId, subTabId) => {
                            setActiveSection(sectionId);
                            setCustomSubTab(subTabId);
                        }}
                        activeSubTab={bankAccountsSubTab}
                        setActiveSubTab={setBankAccountsSubTab}
                    />
                ) : (
                    <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        height: '100%',
                        padding: 'var(--spacing-2xl)',
                        textAlign: 'center',
                        color: 'var(--text-tertiary)'
                    }}>
                        <FileText size={64} style={{ marginBottom: 'var(--spacing-md)', opacity: 0.3 }} />
                        <h3 style={{ fontSize: 'var(--font-size-lg)', marginBottom: 'var(--spacing-sm)' }}>
                            Coming Soon
                        </h3>
                        <p style={{ fontSize: 'var(--font-size-sm)' }}>
                            This feature is under development and will be available soon.
                        </p>
                    </div>
                )}
            </div>

            {/* Company Details Modal */}
            {showCompanyDetails && (
                <CompanyDetailsModal onClose={() => setShowCompanyDetails(false)} />
            )}
        </div>
    );
}

export default ReportsTab;
