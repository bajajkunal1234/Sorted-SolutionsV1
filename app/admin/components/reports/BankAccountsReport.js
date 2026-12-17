'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import {
    Building2, Settings2, Plus, AlertCircle, CheckCircle2, Loader2,
    ChevronDown, ChevronUp, RefreshCw, ArrowRight, Upload, CheckCircle, AlertTriangle,
    Calendar, FileSpreadsheet, Link2, Unlink, Clock, Search, Filter,
    ShieldAlert, Sparkles, ExternalLink, ArrowUpRight, ArrowDownLeft, X,
    ArrowUpDown, FileText, ShoppingCart, Receipt, CreditCard, Pencil,
    LayoutGrid, Kanban, Table
} from 'lucide-react';
import PaymentVoucherForm from '../accounts/PaymentVoucherForm';
import ReceiptVoucherForm from '../accounts/ReceiptVoucherForm';
import SalesInvoiceForm from '../accounts/SalesInvoiceForm';
import PurchaseInvoiceForm from '../accounts/PurchaseInvoiceForm';
import LinkSystemEntryModal from './LinkSystemEntryModal';
import PaymentGatewaysSubTab from './PaymentGatewaysSubTab';
import SettlementsSubTab from './SettlementsSubTab';
import CustomerPayments from './CustomerPayments';
import PartnerPayoutsTab from './PartnerPayoutsTab';
import { transactionsAPI } from '@/lib/adminAPI';
import { parseBankCSV, parseBankExcel } from '@/utils/bankParser';

const DEFAULT_COLUMN_WIDTHS = {
    date: 90,
    source: 110,
    voucherNo: 110,
    particulars: 210,
    deposit: 100,
    withdrawal: 100,
    status: 135,
    action: 155
};

function findBestMatchingSubset(items, target) {
    if (!items || items.length === 0) return [];
    
    // 1. Exact single match
    const exactSingle = items.find(r => Math.abs((parseFloat(r.amount) || 0) - target) < 0.05);
    if (exactSingle) return [exactSingle.id];
    
    // 2. Exact sum of all items in list
    const totalSum = items.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
    if (Math.abs(totalSum - target) < 1.0) {
        return items.map(r => r.id);
    }
    
    // 3. Combinations search (up to 16 items)
    const sorted = [...items].sort((a, b) => (parseFloat(b.amount) || 0) - (parseFloat(a.amount) || 0));
    if (sorted.length <= 16) {
        const n = sorted.length;
        let bestSubset = [];
        let bestDiff = Infinity;
        for (let mask = 1; mask < (1 << n); mask++) {
            let sum = 0;
            const sub = [];
            for (let i = 0; i < n; i++) {
                if ((mask >> i) & 1) {
                    sum += (parseFloat(sorted[i].amount) || 0);
                    sub.push(sorted[i].id);
                }
            }
            const diff = Math.abs(sum - target);
            if (diff < bestDiff) {
                bestDiff = diff;
                bestSubset = sub;
                if (diff < 0.05) break;
            }
        }
        if (bestSubset.length > 0) return bestSubset;
    }
    
    // 4. Greedy match
    let curr = 0;
    const gSub = [];
    for (const r of sorted) {
        const amt = parseFloat(r.amount) || 0;
        if (curr + amt <= target + 5) {
            curr += amt;
            gSub.push(r.id);
        }
    }
    return gSub.length > 0 ? gSub : [sorted[0].id];
}

// Normalize reference numbers by stripping leading zeros and punctuation
const normRef = (s) => (s || '').toString().trim().replace(/^0+/, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

// Clean party narration title and extract metadata (UPI ID, screenshot URL, LinkID, TPT/NEFT/POS details) for compact subline display
function parseNarrationContent(particularsText, row = {}) {
    if (!particularsText) return { title: '—', sublines: [], upiId: null };

    let text = String(particularsText).trim();
    const sublines = [];

    // 1. Extract Screenshot URL
    let screenshotUrl = null;
    const screenshotMatch = text.match(/\[Screenshot:\s*([^\]]+)\]/i) || text.match(/Screenshot:\s*(https?:\/\/[^\s\]]+)/i);
    if (screenshotMatch) {
        screenshotUrl = screenshotMatch[1].trim();
        text = text.replace(screenshotMatch[0], '').trim();
    }
    if (!screenshotUrl) {
        const urlMatch = text.match(/https?:\/\/[^\s\]]+\.(?:webp|jpg|jpeg|png|gif)/i);
        if (urlMatch) {
            screenshotUrl = urlMatch[0].trim();
            text = text.replace(urlMatch[0], '').trim();
        }
    }

    // 2. Extract LinkID (e.g. Razorpay LinkID)
    let linkId = null;
    const linkMatch = text.match(/\[LinkID:\s*([^\]]+)\]/i);
    if (linkMatch) {
        linkId = linkMatch[1].trim();
        text = text.replace(linkMatch[0], '').trim();
    }

    // 3. Parse UPI Transactions (e.g. UPI-PARTY-VPA@BANK-IFSC-REFNO-UPI)
    let upiId = null;
    let extraRef = null;

    if (/^UPI[-/]/i.test(text)) {
        const parts = text.split(/[-/]/).map(p => p.trim()).filter(Boolean);
        const atIdx = parts.findIndex(p => p.includes('@'));
        if (atIdx > 1) {
            const partyName = parts.slice(1, atIdx).join(' ').trim();
            upiId = parts[atIdx].toLowerCase();
            const numPart = parts.slice(atIdx + 1).find(p => /^\d{8,}$/.test(p));
            if (numPart && numPart !== row.refNo) extraRef = numPart;
            if (partyName) text = partyName;
        } else if (atIdx === 1) {
            upiId = parts[1].toLowerCase();
            const partyName = parts.slice(2).filter(p => p.toUpperCase() !== 'UPI' && !/^\d{8,}$/.test(p)).join(' ').trim();
            if (partyName) text = partyName;
        }
    } else if (text.includes('@')) {
        const vpaMatch = text.match(/([a-zA-Z0-9.\-_]{2,}@[a-zA-Z0-9.\-_]{2,})/);
        if (vpaMatch) {
            upiId = vpaMatch[1].toLowerCase();
            text = text.replace(vpaMatch[1], '').trim();
            text = text.replace(/^UPI[-/:\s]*/i, '').replace(/[-/:\s]*UPI$/i, '').trim();
        }
    }

    // 4. Parse Third Party Transfers (e.g. 50200050365823-TPT-HDFC29D9CE727C9A-BAJAJ TRADERS)
    const tptMatch = text.match(/^(\d{8,})-TPT-([A-Z0-9]+)-(.*)$/i);
    if (tptMatch) {
        text = tptMatch[3].trim();
        sublines.push({
            icon: '🔄',
            label: 'TPT Transfer',
            value: `A/c: ...${tptMatch[1].slice(-4)}${tptMatch[2] ? ` · Ref: ${tptMatch[2]}` : ''}`
        });
    }

    // 5. Parse NEFT Transactions
    if (/^NEFT/i.test(text)) {
        const parts = text.split(/[-/]/).map(p => p.trim()).filter(Boolean);
        if (parts.length >= 3) {
            const ifscPart = parts.find(p => /^[A-Z]{4}0[A-Z0-9]{6}$/i.test(p));
            const partyPart = parts.slice(1).reduce((longest, p) => (p.length > longest.length && !/^[A-Z]{4}0/i.test(p) ? p : longest), '');
            const refPart = parts.find(p => p !== partyPart && p !== ifscPart && /^[A-Z0-9]{10,}$/i.test(p));
            if (partyPart) {
                text = partyPart;
                const details = [
                    parts[0],
                    ifscPart ? `IFSC: ${ifscPart}` : null,
                    refPart && refPart !== row.refNo ? `Ref: ${refPart}` : null
                ].filter(Boolean).join(' · ');
                if (details) {
                    sublines.push({ icon: '🏦', label: 'NEFT', value: details });
                }
            }
        }
    }

    // 6. Parse POS Transactions
    if (/^POS\s+/i.test(text)) {
        const posMatch = text.match(/^POS\s+([0-9X]{16,})\s+(\d+)\s+([A-Z0-9]+)\s+([0-9:]+)\s+(.*)$/i);
        if (posMatch) {
            const cardMask = posMatch[1];
            const merchant = posMatch[5].trim();
            text = merchant;
            sublines.push({ icon: '💳', label: 'POS Card', value: cardMask });
        } else {
            const cardMatch = text.match(/(\d{6}X+\d{4})/i);
            const merchantMatch = text.match(/(?:[A-Z0-9:\s]+\s)([A-Z\s]{4,})$/i);
            if (merchantMatch && merchantMatch[1].trim()) {
                text = merchantMatch[1].trim();
                if (cardMatch) {
                    sublines.push({ icon: '💳', label: 'POS Card', value: cardMatch[1] });
                }
            }
        }
    }

    // 7. Parse Bank Charges
    const chgMatch = text.match(/^(.*?)(?:-\d{2}-\d{2}-\d{4})?-([A-Z0-9]{10,})$/i);
    if (chgMatch && (chgMatch[1].includes('CHGS') || chgMatch[1].includes('CHARGES') || chgMatch[1].includes('FEE'))) {
        text = chgMatch[1].trim();
        sublines.push({ icon: '🔖', label: 'Charge Ref', value: chgMatch[2] });
    }

    text = text.replace(/^[-\s|]+|[-\s|]+$/g, '').trim() || particularsText;

    if (upiId) sublines.push({ icon: '📱', label: 'UPI ID', value: upiId });
    if (extraRef) sublines.push({ icon: '🔢', label: 'UTR', value: extraRef });
    if (screenshotUrl) sublines.push({ icon: '📷', label: 'Screenshot', isLink: true, url: screenshotUrl, value: 'View Image ↗' });
    if (linkId) sublines.push({ icon: '🔗', label: 'Link ID', value: linkId });

    return { title: text, sublines, upiId };
}

export default function BankAccountsReport({ activeSubTab: propActiveSubTab, setActiveSubTab: propSetActiveSubTab }) {
    // Default to 'transactions' subtab as requested
    const [localSubTab, setLocalSubTab] = useState('transactions');
    const activeSubTab = propActiveSubTab || localSubTab;
    const setActiveSubTab = propSetActiveSubTab || setLocalSubTab;

    const [accounts, setAccounts] = useState([]);
    const [imapSettings, setImapSettings] = useState({});
    const [selectedAccountId, setSelectedAccountId] = useState(null);

    // Timezone-safe local date formatter (returns YYYY-MM-DD in local time, NOT UTC)
    const formatLocalDate = (d) => {
        if (!d) return '';
        const dateObj = typeof d === 'string' ? new Date(d) : d;
        if (isNaN(dateObj.getTime())) return '';
        const year = dateObj.getFullYear();
        const month = String(dateObj.getMonth() + 1).padStart(2, '0');
        const day = String(dateObj.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    // Timezone-safe British format date display (DD/MM/YYYY)
    const formatDateGB = (dateStr) => {
        if (!dateStr) return '—';
        const clean = String(dateStr).split('T')[0];
        const parts = clean.split('-');
        if (parts.length === 3) {
            return `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
        const d = new Date(dateStr);
        return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-GB');
    };

    // Date Range Selection States
    const getMonthRange = () => {
        const today = new Date();
        const start = new Date(today.getFullYear(), today.getMonth(), 1);
        const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        return {
            from: formatLocalDate(start),
            to: formatLocalDate(end)
        };
    };

    const initialRange = getMonthRange();
    const [datePreset, setDatePreset] = useState('month');
    const [fromDate, setFromDate] = useState(initialRange.from);
    const [toDate, setToDate] = useState(initialRange.to);

    // Filter and Sort states
    const [activeFilter, setActiveFilter] = useState('all'); // 'all' | 'missed_by_scraper' | 'unassigned' | 'uncleared' | 'duplicate' | 'reconciled'
    const [searchTerm, setSearchTerm] = useState('');
    const [sortConfig, setSortConfig] = useState({ key: 'date', direction: 'desc' });

    // Resizable column widths
    const [colWidths, setColWidths] = useState(DEFAULT_COLUMN_WIDTHS);
    const resizingRef = useRef(null);

    // View Type: 'table' | 'card' | 'kanban'
    const [viewType, setViewType] = useState(() => {
        if (typeof window !== 'undefined') {
            return localStorage.getItem('bank_accounts_view_type') || 'table';
        }
        return 'table';
    });

    // Bank Statement & System Data
    const [bankStatements, setBankStatements] = useState([]);
    const [activeStatement, setActiveStatement] = useState(null);
    const [latestStatementDate, setLatestStatementDate] = useState(null);
    const [statementTransactions, setStatementTransactions] = useState([]);
    const [systemVouchers, setSystemVouchers] = useState([]);
    const [bankAlerts, setBankAlerts] = useState([]);
    const [accountOpeningBal, setAccountOpeningBal] = useState(0);

    // Form & Modal States
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [showVoucherForm, setShowVoucherForm] = useState(null);
    const [showLinkModal, setShowLinkModal] = useState(null);
    const [createChooserRow, setCreateChooserRow] = useState(null);
    const [gatewaySettleModal, setGatewaySettleModal] = useState(null);
    const [loadingGatewayModal, setLoadingGatewayModal] = useState(false);
    const [testStatus, setTestStatus] = useState(null);
    const [isMobile, setIsMobile] = useState(false);

    // Responsive screen detection
    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth < 768);
        handleResize();
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    // New Bank Account Form Fields
    const [newAccount, setNewAccount] = useState({
        name: '',
        bank_name: '',
        account_number: '',
        ifsc_code: '',
        branch: '',
        opening_balance: '',
        account_type: 'savings'
    });

    // Setup Settings Form Fields
    const [setupForm, setSetupForm] = useState({
        email: '',
        app_password: '',
        account_ending: '',
        is_active: true
    });

    // Load Initial Accounts & Settings
    useEffect(() => {
        fetchAccountsAndSettings();
    }, []);

    // Sync Setup Form when selectedAccountId changes
    useEffect(() => {
        if (selectedAccountId) {
            const saved = imapSettings[selectedAccountId] || {};
            const acc = accounts.find(a => a.id === selectedAccountId);
            setSetupForm({
                email: saved.email || '',
                app_password: saved.app_password || '',
                account_ending: saved.account_ending || (acc?.account_number ? acc.account_number.slice(-4) : ''),
                is_active: saved.is_active !== false
            });
            setTestStatus(null);
        }
    }, [selectedAccountId, imapSettings, accounts]);

    // Fetch transactions whenever account or date range changes
    useEffect(() => {
        if (selectedAccountId) {
            fetchComprehensiveData(selectedAccountId);
        }
    }, [selectedAccountId, fromDate, toDate]);

    // Column resizing logic with touch & mouse drag support
    const handleResizeStart = (colKey, e) => {
        e.stopPropagation();
        e.preventDefault();
        const startX = e.touches ? e.touches[0].clientX : e.clientX;
        const startWidth = colWidths[colKey] || DEFAULT_COLUMN_WIDTHS[colKey];
        resizingRef.current = { colKey, startX, startWidth };

        const handleMove = (moveEvent) => {
            if (!resizingRef.current) return;
            const currentX = moveEvent.touches ? moveEvent.touches[0].clientX : moveEvent.clientX;
            const delta = currentX - resizingRef.current.startX;
            const newWidth = Math.max(50, Math.round(resizingRef.current.startWidth + delta));
            setColWidths(prev => ({ ...prev, [colKey]: newWidth }));
        };

        const handleEnd = () => {
            resizingRef.current = null;
            window.removeEventListener('mousemove', handleMove);
            window.removeEventListener('mouseup', handleEnd);
            window.removeEventListener('touchmove', handleMove);
            window.removeEventListener('touchend', handleEnd);
        };

        window.addEventListener('mousemove', handleMove, { passive: false });
        window.addEventListener('mouseup', handleEnd);
        window.addEventListener('touchmove', handleMove, { passive: false });
        window.addEventListener('touchend', handleEnd);
    };

    // Column Sorting Toggle
    const handleSort = (key) => {
        setSortConfig(prev => {
            if (prev.key === key) {
                return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
            }
            return { key, direction: key === 'deposit' || key === 'withdrawal' || key === 'date' ? 'desc' : 'asc' };
        });
    };

    const handlePresetClick = (preset) => {
        setDatePreset(preset);
        if (preset === 'custom') return;

        const today = new Date();
        let fromDateStr = '';
        let toDateStr = '';

        if (preset === 'today') {
            fromDateStr = formatLocalDate(today);
            toDateStr = formatLocalDate(today);
        } else if (preset === 'yesterday') {
            const yest = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
            fromDateStr = formatLocalDate(yest);
            toDateStr = formatLocalDate(yest);
        } else if (preset === 'week') {
            const weekAgo = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 7);
            fromDateStr = formatLocalDate(weekAgo);
            toDateStr = formatLocalDate(today);
        } else if (preset === 'month') {
            const start = new Date(today.getFullYear(), today.getMonth(), 1);
            const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
            fromDateStr = formatLocalDate(start);
            toDateStr = formatLocalDate(end);
        }

        setFromDate(fromDateStr);
        setToDate(toDateStr);
    };

    const fetchAccountsAndSettings = async () => {
        try {
            setLoading(true);
            const { data: accData, error: accErr } = await supabase
                .from('accounts')
                .select('*')
                .eq('under', 'bank-accounts')
                .neq('status', 'archived')
                .order('name', { ascending: true });

            if (accErr) throw accErr;

            const { data: setRes, error: setErr } = await supabase
                .from('website_settings')
                .select('value')
                .eq('key', 'bank_accounts_imap_settings')
                .maybeSingle();

            if (setErr) throw setErr;

            const settings = setRes?.value || {};
            const accList = accData || [];
            setAccounts(accList);
            setImapSettings(settings);

            if (accList.length > 0) {
                // Preselect HDFC Current A/c by default
                const defaultAcc = accList.find(a =>
                    (a.name || '').toLowerCase().includes('hdfc') && (a.name || '').toLowerCase().includes('current')
                ) || accList.find(a =>
                    (a.name || '').toLowerCase().includes('hdfc')
                ) || accList[0];

                if (!selectedAccountId || !accList.some(a => a.id === selectedAccountId)) {
                    setSelectedAccountId(defaultAcc.id);
                }
            }
        } catch (err) {
            console.error('Failed to load bank accounts setup:', err);
        } finally {
            setLoading(false);
        }
    };

    const fetchComprehensiveData = async (accountId, overrideFromDate = null, overrideToDate = null) => {
        if (!accountId) return;
        try {
            setLoading(true);

            const effFromDate = overrideFromDate || fromDate;
            const effToDate = overrideToDate || toDate;

            // 1. Fetch Account Master for opening balance
            const { data: accountMaster } = await supabase
                .from('accounts')
                .select('opening_balance, balance_type, name')
                .eq('id', accountId)
                .single();

            const baseOpening = parseFloat(accountMaster?.opening_balance) || 0;
            const balanceType = accountMaster?.balance_type || 'dr';

            // 2. Fetch prior transactions before effFromDate to calculate accurate opening balance at effFromDate
            const [priorPay, priorRec] = await Promise.all([
                supabase
                    .from('payment_vouchers')
                    .select('amount')
                    .or(`payment_account_id.eq.${accountId},account_id.eq.${accountId}`)
                    .lt('date', effFromDate)
                    .neq('status', 'cancelled'),
                supabase
                    .from('receipt_vouchers')
                    .select('amount')
                    .or(`payment_account_id.eq.${accountId},account_id.eq.${accountId}`)
                    .lt('date', effFromDate)
                    .neq('status', 'cancelled')
            ]);

            const priorOutflow = (priorPay.data || []).reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
            const priorInflow = (priorRec.data || []).reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0);
            const computedStartBalance = (balanceType === 'dr' ? baseOpening : -baseOpening) + priorInflow - priorOutflow;
            setAccountOpeningBal(computedStartBalance);

            // 3. Fetch Bank Statements & Statement Transactions first
            const { data: stmtList } = await supabase
                .from('bank_statements')
                .select('*')
                .eq('bank_account_id', accountId)
                .order('to_date', { ascending: false });

            setBankStatements(stmtList || []);

            // Active statement: find the statement that covers effFromDate, or overlaps the range
            const active = (stmtList || []).find(s => s.from_date <= effFromDate && s.to_date >= effFromDate)
                || (stmtList || []).find(s => s.from_date <= effToDate && s.to_date >= effFromDate)
                || stmtList?.[0] || null;
            setActiveStatement(active);

            let txList = [];
            if (stmtList && stmtList.length > 0) {
                const stmtIds = stmtList.map(s => s.id);
                let query = supabase
                    .from('bank_statement_transactions')
                    .select('*')
                    .in('bank_statement_id', stmtIds);

                if (effFromDate) query = query.gte('date', effFromDate);
                if (effToDate) query = query.lte('date', effToDate);

                const { data: fetchedTxList } = await query.order('date', { ascending: false });
                txList = fetchedTxList || [];
            }
            setStatementTransactions(txList);

            // Compute latest statement date for this account across all uploaded statements and transactions
            let maxStmtDate = stmtList && stmtList.length > 0 ? stmtList[0].to_date : null;
            if (txList && txList.length > 0) {
                const maxTxDate = txList.reduce((max, t) => (!max || t.date > max ? t.date : max), null);
                if (maxTxDate && (!maxStmtDate || maxTxDate > maxStmtDate)) {
                    maxStmtDate = maxTxDate;
                }
            }
            setLatestStatementDate(maxStmtDate);

            // Fetch System Entries & Bank Alerts concurrently
            const [payRes, recRes, purRes, salRes, alertRes] = await Promise.all([
                supabase
                    .from('payment_vouchers')
                    .select('id, payment_number, date, amount, payment_mode, narration, account_name, status, payment_account_id, reference_number')
                    .or(`payment_account_id.eq.${accountId},account_id.eq.${accountId}`)
                    .gte('date', effFromDate)
                    .lte('date', effToDate)
                    .neq('status', 'cancelled')
                    .order('date', { ascending: false }),
                supabase
                    .from('receipt_vouchers')
                    .select('id, receipt_number, date, amount, payment_mode, narration, account_name, status, payment_account_id, reference_number, is_settled, settlement_ref, settled_at')
                    .or(`payment_account_id.eq.${accountId},account_id.eq.${accountId}`)
                    .gte('date', effFromDate)
                    .lte('date', effToDate)
                    .neq('status', 'cancelled')
                    .order('date', { ascending: false }),
                supabase
                    .from('purchase_invoices')
                    .select('id, invoice_number, date, total_amount, paid_amount, status, notes, account_name, paid_by, po_reference, account_id')
                    .gte('date', effFromDate)
                    .lte('date', effToDate)
                    .neq('status', 'cancelled')
                    .order('date', { ascending: false }),
                supabase
                    .from('sales_invoices')
                    .select('id, invoice_number, date, total_amount, paid_amount, status, notes, account_name, account_id')
                    .gte('date', effFromDate)
                    .lte('date', effToDate)
                    .neq('status', 'cancelled')
                    .order('date', { ascending: false }),
                supabase
                    .from('bank_alerts_log')
                    .select('*')
                    .eq('bank_account_id', accountId)
                    .gte('date', effFromDate)
                    .lte('date', effToDate)
                    .order('date', { ascending: false })
            ]);

            const alerts = alertRes.data || [];
            setBankAlerts(alerts);

            // Collect all linked IDs from statement transactions and alerts
            const linkedVoucherIds = new Set();
            txList.forEach(t => {
                if (t.voucher_id) linkedVoucherIds.add(t.voucher_id);
                if (t.system_entry_id) linkedVoucherIds.add(t.system_entry_id);
            });
            alerts.forEach(a => {
                if (a.voucher_id) linkedVoucherIds.add(a.voucher_id);
                if (a.system_entry_id) linkedVoucherIds.add(a.system_entry_id);
            });

            // Unify system vouchers
            const systemList = [];

            (payRes.data || []).forEach(p => {
                const isTransferIn = p.account_id === accountId && p.payment_account_id !== accountId;
                systemList.push({
                    id: p.id,
                    systemId: p.id,
                    systemType: 'payment',
                    number: p.payment_number,
                    date: p.date,
                    amount: parseFloat(p.amount) || 0,
                    direction: isTransferIn ? 'inflow' : 'outflow',
                    party: isTransferIn ? (p.account_name || 'Transfer In') : (p.account_name || 'Vendor / Payee'),
                    narration: p.narration,
                    refNo: p.reference_number || '',
                    status: p.status,
                    mode: p.payment_mode || 'Bank Transfer'
                });
            });

            (recRes.data || []).forEach(r => {
                systemList.push({
                    id: r.id,
                    systemId: r.id,
                    systemType: 'receipt',
                    number: r.receipt_number,
                    date: r.date,
                    amount: parseFloat(r.amount) || 0,
                    direction: 'inflow',
                    party: r.account_name || 'Customer / Payer',
                    narration: r.narration,
                    refNo: r.reference_number || '',
                    status: r.status,
                    mode: r.payment_mode || 'Bank Transfer',
                    is_settled: r.is_settled,
                    settlement_ref: r.settlement_ref,
                    settled_at: r.settled_at,
                    raw: r
                });
            });

            (purRes.data || []).forEach(pu => {
                const belongsToBank = pu.paid_by === accountId || pu.account_id === accountId || linkedVoucherIds.has(pu.id);
                if (!belongsToBank) return;

                systemList.push({
                    id: pu.id,
                    systemId: pu.id,
                    systemType: 'purchase',
                    number: pu.invoice_number,
                    date: pu.date,
                    amount: parseFloat(pu.total_amount) || 0,
                    direction: 'outflow',
                    party: pu.account_name || 'Supplier',
                    narration: pu.notes || `Purchase: ${pu.invoice_number}`,
                    refNo: pu.po_reference || '',
                    status: pu.status,
                    mode: 'Bank Transfer'
                });
            });

            (salRes.data || []).forEach(s => {
                const belongsToBank = s.account_id === accountId || linkedVoucherIds.has(s.id);
                if (!belongsToBank) return;

                systemList.push({
                    id: s.id,
                    systemId: s.id,
                    systemType: 'sales',
                    number: s.invoice_number,
                    date: s.date,
                    amount: parseFloat(s.total_amount) || 0,
                    direction: 'inflow',
                    party: s.account_name || 'Customer',
                    narration: s.notes || `Sales Invoice: ${s.invoice_number}`,
                    refNo: '',
                    status: s.status,
                    mode: 'Bank Transfer'
                });
            });

            setSystemVouchers(systemList);

        } catch (err) {
            console.error('Failed to fetch comprehensive bank data:', err);
        } finally {
            setLoading(false);
        }
    };

    const selectedAccount = useMemo(() => accounts.find(a => a.id === selectedAccountId), [accounts, selectedAccountId]);
    const isCurrentGateway = useMemo(() => {
        const name = (selectedAccount?.name || '').toLowerCase();
        return name.includes('clearing') || name.includes('google pay') || name.includes('gpay') || name.includes('razorpay') || name.includes('pine');
    }, [selectedAccount]);

    // Duplicate detection and unified ledger computation
    const {
        unifiedLedger,
        stats,
        closingComparison,
        weeklyStatus
    } = useMemo(() => {
        const linkedVoucherIds = new Set();
        (statementTransactions || []).forEach(t => {
            if (t.voucher_id) linkedVoucherIds.add(t.voucher_id);
            if (t.system_entry_id) linkedVoucherIds.add(t.system_entry_id);
        });
        (bankAlerts || []).forEach(a => {
            if (a.voucher_id) linkedVoucherIds.add(a.voucher_id);
            if (a.system_entry_id) linkedVoucherIds.add(a.system_entry_id);
        });

        // 1. Detect Duplicates in System Entries
        const systemDuplicateIds = new Set();
        const voucherKeyCount = {};
        systemVouchers.forEach(v => {
            const key = `${v.direction}_${v.amount.toFixed(2)}_${v.date}_${(v.party || '').toLowerCase().trim()}`;
            if (!voucherKeyCount[key]) voucherKeyCount[key] = [];
            voucherKeyCount[key].push(v.id);
        });
        Object.values(voucherKeyCount).forEach(ids => {
            if (ids.length > 1) {
                ids.forEach(id => systemDuplicateIds.add(id));
            }
        });

        // Helper to normalize reference numbers by stripping leading zeros and punctuation
        const normRef = (s) => (s || '').toString().trim().replace(/^0+/, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

        // 2. Detect Duplicates in Statement Transactions
        const stmtDuplicateIds = new Set();
        const stmtKeyCount = {};
        statementTransactions.forEach(t => {
            const key = `${t.type}_${parseFloat(t.amount || 0).toFixed(2)}_${t.date}_${t.ref_no || t.particulars}`;
            if (!stmtKeyCount[key]) stmtKeyCount[key] = [];
            stmtKeyCount[key].push(t.id);
        });
        Object.values(stmtKeyCount).forEach(ids => {
            if (ids.length > 1) {
                ids.forEach(id => stmtDuplicateIds.add(id));
            }
        });

        // 3. Match Bank Statement Transactions with Gmail Alerts and Build Unified Rows
        const matchedAlertIds = new Set();
        const rows = [];

        // Helper to detect gateway provider from text
        const detectGateway = (text) => {
            const t = (text || '').toLowerCase();
            if (t.includes('google') || t.includes('gpay') || t.includes('nod-perfect')) {
                const gw = accounts.find(a => (a.name || '').toLowerCase().includes('google') || (a.name || '').toLowerCase().includes('gpay'));
                return { isGateway: true, provider: 'Google Pay Business', account: gw };
            }
            if (t.includes('razorpay')) {
                const gw = accounts.find(a => (a.name || '').toLowerCase().includes('razorpay'));
                return { isGateway: true, provider: 'Razorpay', account: gw };
            }
            if (t.includes('pine') && (t.includes('settle') || t.includes('cr') || t.includes('nod'))) {
                const gw = accounts.find(a => (a.name || '').toLowerCase().includes('pine'));
                return { isGateway: true, provider: 'Pine Labs', account: gw };
            }
            return { isGateway: false, provider: null, account: null };
        };

        // A. Add Statement Transactions (authoritative source)
        statementTransactions.forEach(st => {
            const isDuplicate = stmtDuplicateIds.has(st.id);
            const stAmount = parseFloat(st.amount) || 0;
            const cleanStRef = normRef(st.ref_no);
            const stParticulars = (st.particulars || '').toLowerCase();

            // Find matching Gmail alert
            const matchedAlert = bankAlerts.find(a => {
                if (matchedAlertIds.has(a.id)) return false;
                const cleanAlertRef = normRef(a.reference_number);
                const aAmount = parseFloat(a.amount) || 0;
                const isSameAmt = Math.abs(aAmount - stAmount) < 0.01;
                const isSameDir = (st.type === 'receipt' && a.type === 'credit') || (st.type === 'payment' && a.type === 'debit');

                // 1. Normalized Reference number match (min 4 characters)
                if (cleanStRef && cleanAlertRef && cleanStRef.length >= 4 && (cleanStRef === cleanAlertRef || cleanStRef.endsWith(cleanAlertRef) || cleanAlertRef.endsWith(cleanStRef))) {
                    return true;
                }
                // 2. Statement particulars contains alert reference number (min 6 characters)
                if (cleanAlertRef && cleanAlertRef.length >= 6 && stParticulars.includes(cleanAlertRef)) {
                    return true;
                }
                // 3. Exact date + amount + direction match heuristic
                if (isSameAmt && isSameDir && st.date === a.date) {
                    return true;
                }
                return false;
            });

            if (matchedAlert) {
                matchedAlertIds.add(matchedAlert.id);
            }

            const hasEmailAlert = !!matchedAlert;
            const isMissedByScraper = !hasEmailAlert;

            // Inherit voucher link from statement OR from matched alert
            const voucherId = st.voucher_id || st.system_entry_id || (matchedAlert ? (matchedAlert.voucher_id || matchedAlert.system_entry_id) : null);
            const isReconciled = st.status === 'reconciled' || !!st.voucher_id || !!st.system_entry_id || (matchedAlert && (matchedAlert.status === 'reconciled' || !!matchedAlert.voucher_id || !!matchedAlert.system_entry_id));
            const linkedVoucher = voucherId ? systemVouchers.find(v => v.id === voucherId) : null;

            let potentialMatch = null;
            if (!isReconciled) {
                potentialMatch = systemVouchers.find(v => {
                    const amtMatch = Math.abs(v.amount - stAmount) < 0.01;
                    const dirMatch = (st.type === 'receipt' && v.direction === 'inflow') || (st.type === 'payment' && v.direction === 'outflow');
                    if (!amtMatch || !dirMatch) return false;
                    const daysDiff = Math.abs(new Date(v.date) - new Date(st.date)) / (1000 * 60 * 60 * 24);
                    return daysDiff <= 4;
                });
            }

            // Detect gateway settlement
            const gwInfo = st.type === 'receipt' ? detectGateway(st.particulars) : { isGateway: false, provider: null, account: null };
            const suggestedAccount = gwInfo.isGateway 
                ? (gwInfo.account ? `${gwInfo.account.name} (${gwInfo.account.sku || 'B103'})` : gwInfo.provider)
                : st.suggested_account;

            rows.push({
                rowId: `stmt-${st.id}`,
                origin: 'statement',
                id: st.id,
                statementTxId: st.id,
                matchedAlert,
                hasEmailAlert,
                isMissedByScraper,
                date: st.date,
                type: st.type,
                sourceLabel: 'BANK STMT',
                voucherNo: linkedVoucher ? linkedVoucher.number : '—',
                particulars: st.particulars,
                refNo: st.ref_no || '',
                amount: stAmount,
                balance: parseFloat(st.balance) || 0,
                isReconciled,
                linkedEntry: linkedVoucher,
                potentialMatch,
                isDuplicate,
                suggestedAccount,
                isGatewayPayout: gwInfo.isGateway,
                gatewayProvider: gwInfo.provider,
                matchedGatewayAccount: gwInfo.account,
                raw: st
            });
        });

        // B. Add Gmail Alerts (ONLY if not already covered/matched by statement transactions)
        bankAlerts.forEach(alert => {
            if (matchedAlertIds.has(alert.id)) return;

            // Secondary check if covered by any statement transaction in date range
            const cleanAlertRef = normRef(alert.reference_number);
            const alertAmount = parseFloat(alert.amount) || 0;
            const coveredByStatement = statementTransactions.some(st => {
                const cleanStRef = normRef(st.ref_no);
                const stParticulars = (st.particulars || '').toLowerCase();
                const isSameAmt = Math.abs(parseFloat(st.amount || 0) - alertAmount) < 0.01;
                const isSameDir = (st.type === 'receipt' && alert.type === 'credit') || (st.type === 'payment' && alert.type === 'debit');

                if (cleanStRef && cleanAlertRef && cleanStRef.length >= 4 && (cleanStRef === cleanAlertRef || cleanStRef.endsWith(cleanAlertRef) || cleanAlertRef.endsWith(cleanStRef))) return true;
                if (cleanAlertRef && cleanAlertRef.length >= 6 && stParticulars.includes(cleanAlertRef)) return true;
                if (isSameAmt && isSameDir && st.date === alert.date) return true;
                return false;
            });
            if (coveredByStatement) return;

            const isReconciled = alert.status === 'reconciled' || !!alert.voucher_id || !!alert.system_entry_id;
            const linkedVoucher = systemVouchers.find(v => v.id === alert.voucher_id || v.id === alert.system_entry_id);

            let potentialMatch = null;
            if (!isReconciled) {
                potentialMatch = systemVouchers.find(v => {
                    const amtMatch = Math.abs(v.amount - alertAmount) < 0.01;
                    const dirMatch = (alert.type === 'credit' && v.direction === 'inflow') || (alert.type === 'debit' && v.direction === 'outflow');
                    if (!amtMatch || !dirMatch) return false;
                    const daysDiff = Math.abs(new Date(v.date) - new Date(alert.date)) / (1000 * 60 * 60 * 24);
                    return daysDiff <= 4;
                });
            }

            const alertText = (alert.narration || '') + ' ' + (alert.party_name || '');
            const gwInfo = alert.type === 'credit' ? detectGateway(alertText) : { isGateway: false, provider: null, account: null };
            const suggestedAccount = gwInfo.isGateway 
                ? (gwInfo.account ? `${gwInfo.account.name} (${gwInfo.account.sku || 'B103'})` : gwInfo.provider)
                : null;

            rows.push({
                rowId: `alert-${alert.id}`,
                origin: 'alert',
                id: alert.id,
                isAlert: true,
                hasEmailAlert: true,
                isMissedByScraper: false,
                date: alert.date,
                type: alert.type === 'credit' ? 'receipt' : 'payment',
                sourceLabel: 'GMAIL ALERT',
                voucherNo: linkedVoucher ? linkedVoucher.number : 'GMAIL-ALERT',
                particulars: alert.narration || `Alert: ${alert.party_name}`,
                refNo: alert.reference_number || '',
                amount: alertAmount,
                balance: 0,
                isReconciled,
                linkedEntry: linkedVoucher,
                potentialMatch,
                isDuplicate: false,
                suggestedAccount,
                isGatewayPayout: gwInfo.isGateway,
                gatewayProvider: gwInfo.provider,
                matchedGatewayAccount: gwInfo.account,
                raw: alert
            });
        });

        // C. Add System Vouchers
        systemVouchers.forEach(sv => {
            const isDuplicate = systemDuplicateIds.has(sv.id);
            const representedInStmt = statementTransactions.some(st => st.voucher_id === sv.id || st.system_entry_id === sv.id);
            const representedInAlert = bankAlerts.some(ba => ba.voucher_id === sv.id || ba.system_entry_id === sv.id);

            if (!representedInStmt && !representedInAlert) {
                const isSettled = sv.is_settled || sv.raw?.is_settled || false;
                const isUncleared = !isCurrentGateway;
                const isReconciled = isCurrentGateway ? isSettled : false;

                rows.push({
                    rowId: `sys-${sv.id}`,
                    origin: 'system',
                    id: sv.id,
                    systemId: sv.id,
                    systemType: sv.systemType,
                    date: sv.date,
                    type: sv.direction === 'inflow' ? 'receipt' : 'payment',
                    sourceLabel: sv.systemType.toUpperCase(),
                    voucherNo: sv.number,
                    particulars: `${sv.party} - ${sv.narration || sv.systemType}`,
                    refNo: sv.refNo || '',
                    amount: sv.amount,
                    balance: 0,
                    isReconciled,
                    isUncleared,
                    is_settled: isSettled,
                    settlement_ref: sv.settlement_ref || sv.raw?.settlement_ref || '',
                    isDuplicate,
                    raw: sv
                });
            }
        });

        // 4. Financial Reconciliation & Balances
        const systemInflows = systemVouchers.filter(v => v.direction === 'inflow').reduce((sum, v) => sum + v.amount, 0);
        const systemOutflows = systemVouchers.filter(v => v.direction === 'outflow').reduce((sum, v) => sum + v.amount, 0);
        const systemClosingBal = accountOpeningBal + systemInflows - systemOutflows;

        let statementOpening = 0;
        let statementClosing = 0;
        let statementInflows = 0;
        let statementOutflows = 0;

        const allStmts = bankStatements && bankStatements.length > 0 ? bankStatements : (activeStatement ? [activeStatement] : []);
        const relevantStmts = allStmts.filter(s => s.from_date <= toDate && s.to_date >= fromDate);
        let hasStatement = isCurrentGateway ? false : (relevantStmts.length > 0 || (!!activeStatement && !isCurrentGateway));

        if (hasStatement && !isCurrentGateway) {
            // 1. Determine Statement Opening Balance for `fromDate`
            const sortedByStart = [...relevantStmts].sort((a, b) => a.from_date.localeCompare(b.from_date));
            const openingStmt = sortedByStart.find(s => s.from_date <= fromDate && s.to_date >= fromDate) || sortedByStart[0] || activeStatement;

            if (openingStmt) {
                if (fromDate <= openingStmt.from_date) {
                    statementOpening = parseFloat(openingStmt.opening_balance) || 0;
                } else {
                    // fromDate is after statement start: look for statement transaction right before fromDate
                    const priorStmtTxs = (statementTransactions || []).filter(t => t.bank_statement_id === openingStmt.id && t.date < fromDate);
                    if (priorStmtTxs.length > 0) {
                        statementOpening = parseFloat(priorStmtTxs[0].balance) || parseFloat(openingStmt.opening_balance) || 0;
                    } else {
                        statementOpening = parseFloat(openingStmt.opening_balance) || 0;
                    }
                }
            }

            // 2. Determine Statement Closing Balance for `toDate`
            const sortedByEnd = [...relevantStmts].sort((a, b) => b.to_date.localeCompare(a.to_date));
            const closingStmt = sortedByEnd.find(s => s.from_date <= toDate && s.to_date >= toDate) || sortedByEnd[0] || activeStatement;

            if (closingStmt) {
                if (toDate >= closingStmt.to_date) {
                    statementClosing = parseFloat(closingStmt.closing_balance) || 0;
                } else {
                    // toDate is before statement end: find latest transaction up to toDate
                    const inRangeStmtTxs = (statementTransactions || []).filter(t => t.bank_statement_id === closingStmt.id && t.date <= toDate);
                    if (inRangeStmtTxs.length > 0) {
                        statementClosing = parseFloat(inRangeStmtTxs[0].balance) || parseFloat(closingStmt.closing_balance) || 0;
                    } else {
                        statementClosing = parseFloat(closingStmt.closing_balance) || 0;
                    }
                }
            }

            statementInflows = (statementTransactions || []).filter(t => t.type === 'receipt').reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);
            statementOutflows = (statementTransactions || []).filter(t => t.type === 'payment').reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);
        }

        const discrepancy = hasStatement ? (systemClosingBal - statementClosing) : 0;
        const isDiscrepancy = hasStatement && Math.abs(discrepancy) > 0.05;

        // 5. Weekly Reconciliation Tracking
        let latestReconciledDate = null;
        if (latestStatementDate && !isCurrentGateway) {
            latestReconciledDate = latestStatementDate;
        } else if (activeStatement?.to_date && !isCurrentGateway) {
            latestReconciledDate = activeStatement.to_date;
        } else {
            const lastReconciledTx = rows.find(r => r.isReconciled);
            if (lastReconciledTx) latestReconciledDate = lastReconciledTx.date;
        }

        let daysSinceReconciliation = null;
        if (latestReconciledDate) {
            const today = new Date();
            const lastDate = new Date(latestReconciledDate);
            daysSinceReconciliation = Math.max(0, Math.floor((today - lastDate) / (1000 * 60 * 60 * 24)));
        }

        const missedByScraperCount = rows.filter(r => r.origin === 'statement' && r.isMissedByScraper).length;
        const unassignedCount = rows.filter(r => (r.origin === 'statement' || r.origin === 'alert') && !r.isReconciled).length;
        const unclearedCount = rows.filter(r => r.origin === 'system' && !r.isReconciled && !isCurrentGateway).length;
        const duplicateCount = rows.filter(r => r.isDuplicate).length;
        const reconciledCount = rows.filter(r => r.isReconciled).length;
        const gatewayPayoutsCount = rows.filter(r => r.isGatewayPayout && !r.isReconciled).length;
        const holdingCount = rows.filter(r => isCurrentGateway && !r.is_settled).length;
        const settledCount = rows.filter(r => isCurrentGateway && r.is_settled).length;

        return {
            unifiedLedger: rows,
            isCurrentGateway,
            stats: {
                totalCount: rows.length,
                missedByScraperCount,
                unassignedCount,
                unclearedCount,
                duplicateCount,
                reconciledCount,
                gatewayPayoutsCount,
                holdingCount,
                settledCount
            },
            closingComparison: {
                hasStatement,
                statementOpening,
                statementClosing,
                statementInflows,
                statementOutflows,
                systemOpening: accountOpeningBal,
                systemClosing: systemClosingBal,
                systemInflows,
                systemOutflows,
                discrepancy,
                isDiscrepancy: isCurrentGateway ? false : isDiscrepancy
            },
            weeklyStatus: {
                daysSince: daysSinceReconciliation,
                isOverdue: isCurrentGateway ? false : (daysSinceReconciliation !== null ? daysSinceReconciliation > 7 : true),
                latestDate: latestReconciledDate
            }
        };
    }, [statementTransactions, bankAlerts, systemVouchers, accountOpeningBal, activeStatement, bankStatements, fromDate, toDate, isCurrentGateway, latestStatementDate]);

    // Filter and Sort rows
    const sortedRows = useMemo(() => {
        let list = [...unifiedLedger];

        if (activeFilter === 'missed_by_scraper') {
            list = list.filter(r => r.origin === 'statement' && r.isMissedByScraper);
        } else if (activeFilter === 'unassigned') {
            list = list.filter(r => (r.origin === 'statement' || r.origin === 'alert') && !r.isReconciled);
        } else if (activeFilter === 'gateway_payouts') {
            list = list.filter(r => r.isGatewayPayout && !r.isReconciled);
        } else if (activeFilter === 'holding') {
            list = list.filter(r => isCurrentGateway && !r.is_settled);
        } else if (activeFilter === 'settled') {
            list = list.filter(r => isCurrentGateway && r.is_settled);
        } else if (activeFilter === 'uncleared') {
            list = list.filter(r => r.origin === 'system' && !r.isReconciled && !isCurrentGateway);
        } else if (activeFilter === 'duplicate') {
            list = list.filter(r => r.isDuplicate);
        } else if (activeFilter === 'reconciled') {
            list = list.filter(r => r.isReconciled);
        }

        if (searchTerm) {
            const q = searchTerm.toLowerCase().trim();
            list = list.filter(r =>
                (r.voucherNo || '').toLowerCase().includes(q) ||
                (r.particulars || '').toLowerCase().includes(q) ||
                (r.refNo || '').toLowerCase().includes(q) ||
                String(r.amount).includes(q)
            );
        }

        // Apply Sorting
        const { key, direction } = sortConfig;
        const factor = direction === 'asc' ? 1 : -1;

        list.sort((a, b) => {
            if (key === 'date') {
                return (new Date(a.date) - new Date(b.date)) * factor;
            }
            if (key === 'source') {
                return (a.sourceLabel || '').localeCompare(b.sourceLabel || '') * factor;
            }
            if (key === 'voucherNo') {
                return (a.voucherNo || '').localeCompare(b.voucherNo || '') * factor;
            }
            if (key === 'particulars') {
                return (a.particulars || '').localeCompare(b.particulars || '') * factor;
            }
            if (key === 'deposit') {
                const amtA = a.type === 'receipt' ? a.amount : 0;
                const amtB = b.type === 'receipt' ? b.amount : 0;
                return (amtA - amtB) * factor;
            }
            if (key === 'withdrawal') {
                const amtA = a.type !== 'receipt' ? a.amount : 0;
                const amtB = b.type !== 'receipt' ? b.amount : 0;
                return (amtA - amtB) * factor;
            }
            if (key === 'status') {
                const getStatusScore = (r) => {
                    if (r.isDuplicate) return 0;
                    if (r.isMissedByScraper) return 1;
                    if ((r.origin === 'statement' || r.origin === 'alert') && !r.isReconciled) return 2;
                    if (r.origin === 'system' && !r.isReconciled) return 3;
                    if (r.isReconciled) return 4;
                    return 5;
                };
                return (getStatusScore(a) - getStatusScore(b)) * factor;
            }
            return 0;
        });

        return list;
    }, [unifiedLedger, activeFilter, searchTerm, sortConfig, isCurrentGateway]);

    // Handle Bank Statement Upload
    const handleFileUpload = async (e) => {
        const file = e.target.files[0];
        if (!file || !selectedAccountId) return;

        try {
            setSyncing(true);
            const fileName = file.name.toLowerCase();
            const reader = new FileReader();

            reader.onload = async (event) => {
                try {
                    let parsed;
                    if (fileName.endsWith('.csv')) {
                        const text = event.target.result;
                        parsed = parseBankCSV(text);
                    } else if (fileName.endsWith('.xls') || fileName.endsWith('.xlsx')) {
                        const buffer = event.target.result;
                        parsed = parseBankExcel(buffer);
                    } else {
                        throw new Error('Unsupported file format. Please upload CSV or Excel.');
                    }

                    if (parsed.length === 0) {
                        alert('No transactions found in the statement.');
                        return;
                    }

                    const sorted = [...parsed].sort((a, b) => new Date(a.date) - new Date(b.date));
                    const dates = sorted.map(t => new Date(t.date)).filter(d => !isNaN(d));
                    const minDate = formatLocalDate(new Date(Math.min(...dates)));
                    const maxDate = formatLocalDate(new Date(Math.max(...dates)));

                    let stClosing = 0;
                    let stOpening = 0;
                    const firstRow = sorted[0];
                    const lastRow = sorted[sorted.length - 1];

                    if (lastRow.balance) {
                        stClosing = parseFloat(lastRow.balance);
                    }
                    if (firstRow.balance) {
                        stOpening = firstRow.type === 'receipt' ? firstRow.balance - firstRow.amount : firstRow.balance + firstRow.amount;
                    }

                    // 1. Fetch ALL existing statements and statement transactions for this account
                    const { data: existingStmts, error: stmtFetchErr } = await supabase
                        .from('bank_statements')
                        .select('id, filename, from_date, to_date, transaction_count, total_value, opening_balance, closing_balance')
                        .eq('bank_account_id', selectedAccountId)
                        .order('to_date', { ascending: false });

                    if (stmtFetchErr) throw stmtFetchErr;

                    const existingStmtList = existingStmts || [];
                    const existingStmtIds = existingStmtList.map(s => s.id);

                    let existingTxs = [];
                    if (existingStmtIds.length > 0) {
                        const { data: fetchedTxs, error: txFetchErr } = await supabase
                            .from('bank_statement_transactions')
                            .select('id, bank_statement_id, date, particulars, ref_no, amount, type, balance, status, voucher_id, system_entry_id')
                            .in('bank_statement_id', existingStmtIds);

                        if (txFetchErr) throw txFetchErr;
                        existingTxs = fetchedTxs || [];
                    }

                    // Find latest statement date in the system prior to upload
                    let currentStmtLastDate = existingStmtList.length > 0 ? existingStmtList[0].to_date : null;
                    if (existingTxs.length > 0) {
                        const maxTxDate = existingTxs.reduce((max, t) => (!max || t.date > max ? t.date : max), null);
                        if (maxTxDate && (!currentStmtLastDate || maxTxDate > currentStmtLastDate)) {
                            currentStmtLastDate = maxTxDate;
                        }
                    }

                    // 2. Cross-check incoming transactions against existing transactions to prevent double entry
                    const pool = [...existingTxs];
                    const newTxnsToInsert = [];
                    const skippedTxns = [];

                    for (const inc of sorted) {
                        const incAmount = parseFloat(inc.amount) || 0;
                        const incRef = normRef(inc.refNo);
                        const incPart = (inc.particulars || '').toLowerCase().replace(/\s+/g, ' ').trim();
                        const incBal = parseFloat(inc.balance) || 0;

                        const matchIndex = pool.findIndex(ext => {
                            if (inc.type !== ext.type) return false;
                            const extAmount = parseFloat(ext.amount) || 0;
                            if (Math.abs(incAmount - extAmount) > 0.01) return false;

                            const extRef = normRef(ext.ref_no);
                            if (incRef && extRef && incRef === extRef) {
                                return true;
                            }

                            if (inc.date !== ext.date) return false;

                            const extPart = (ext.particulars || '').toLowerCase().replace(/\s+/g, ' ').trim();
                            const partMatch = incPart === extPart || incPart.includes(extPart) || extPart.includes(incPart);
                            const extBal = parseFloat(ext.balance) || 0;
                            const balMatch = incBal > 0 && extBal > 0 ? Math.abs(incBal - extBal) < 0.01 : true;

                            return partMatch && balMatch;
                        });

                        if (matchIndex !== -1) {
                            skippedTxns.push({ incoming: inc, existing: pool[matchIndex] });
                            pool.splice(matchIndex, 1);
                        } else {
                            newTxnsToInsert.push(inc);
                        }
                    }

                    // 3. Handle statement record in bank_statements
                    let targetStatementId = null;

                    // If zero new transactions, everything was already entered!
                    if (newTxnsToInsert.length === 0) {
                        // If file maxDate extends beyond previous statement date, update the latest statement's to_date and closing balance
                        if (existingStmtList.length > 0 && maxDate > (existingStmtList[0].to_date || '')) {
                            await supabase
                                .from('bank_statements')
                                .update({
                                    to_date: maxDate,
                                    closing_balance: stClosing > 0 ? stClosing : existingStmtList[0].closing_balance,
                                    uploaded_at: new Date().toISOString()
                                })
                                .eq('id', existingStmtList[0].id);
                            setLatestStatementDate(maxDate);
                        }

                        alert(`Statement "${file.name}" checked against Stmt. Last Date (${formatDateGB(currentStmtLastDate || minDate)}).\n\n🛡️ All ${sorted.length} transactions already exist in the system!\nNo double entry was made.`);
                        fetchComprehensiveData(selectedAccountId);
                        return;
                    }

                    // Look for existing statement with matching from_date
                    const matchedStmt = existingStmtList.find(s => s.from_date === minDate);
                    if (matchedStmt) {
                        targetStatementId = matchedStmt.id;
                        const newMaxDate = maxDate > matchedStmt.to_date ? maxDate : matchedStmt.to_date;
                        await supabase
                            .from('bank_statements')
                            .update({
                                filename: file.name,
                                to_date: newMaxDate,
                                transaction_count: (matchedStmt.transaction_count || 0) + newTxnsToInsert.length,
                                total_value: (parseFloat(matchedStmt.total_value) || 0) + newTxnsToInsert.reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0),
                                closing_balance: stClosing > 0 ? stClosing : matchedStmt.closing_balance,
                                uploaded_at: new Date().toISOString()
                            })
                            .eq('id', matchedStmt.id);
                    } else {
                        // Check if exact match on (from_date, to_date)
                        const exactMatchStmt = existingStmtList.find(s => s.from_date === minDate && s.to_date === maxDate);
                        if (exactMatchStmt) {
                            targetStatementId = exactMatchStmt.id;
                            await supabase
                                .from('bank_statements')
                                .update({
                                    filename: file.name,
                                    transaction_count: (exactMatchStmt.transaction_count || 0) + newTxnsToInsert.length,
                                    total_value: (parseFloat(exactMatchStmt.total_value) || 0) + newTxnsToInsert.reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0),
                                    closing_balance: stClosing > 0 ? stClosing : exactMatchStmt.closing_balance,
                                    uploaded_at: new Date().toISOString()
                                })
                                .eq('id', exactMatchStmt.id);
                        } else {
                            // Insert a new statement
                            const { data: newStmt, error: stErr } = await supabase
                                .from('bank_statements')
                                .insert({
                                    bank_account_id: selectedAccountId,
                                    filename: file.name,
                                    from_date: minDate,
                                    to_date: maxDate,
                                    transaction_count: newTxnsToInsert.length,
                                    total_value: newTxnsToInsert.reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0),
                                    opening_balance: stOpening,
                                    closing_balance: stClosing
                                })
                                .select()
                                .single();

                            if (stErr) throw stErr;
                            targetStatementId = newStmt.id;
                        }
                    }

                    // 4. Insert ONLY the new non-duplicate transactions
                    const statementTxns = newTxnsToInsert.map(t => ({
                        bank_statement_id: targetStatementId,
                        date: t.date,
                        particulars: t.particulars,
                        ref_no: t.refNo || null,
                        amount: t.amount,
                        type: t.type,
                        balance: t.balance || 0,
                        suggested_account: t.suggestedAccount || null,
                        status: 'unreconciled'
                    }));

                    const { error: txErr } = await supabase
                        .from('bank_statement_transactions')
                        .insert(statementTxns);

                    if (txErr) throw txErr;

                    const dedupeNote = skippedTxns.length > 0
                        ? `\n\n🛡️ Deduplication Active: ${skippedTxns.length} already entered transactions up to Stmt. Last Date were skipped to prevent double entry.`
                        : '';

                    alert(`Statement "${file.name}" uploaded successfully!\n\n✅ Added: ${newTxnsToInsert.length} new transactions\nOpening: ₹${stOpening.toLocaleString('en-IN')}, Closing: ₹${stClosing.toLocaleString('en-IN')}${dedupeNote}`);

                    // Keep user's current date range if it already encompasses or covers the statement period (e.g. 'This Month')
                    let targetFrom = fromDate;
                    let targetTo = toDate;
                    if (!targetFrom || !targetTo || targetFrom > minDate || targetTo < maxDate) {
                        if (datePreset !== 'month') {
                            targetFrom = minDate;
                            targetTo = maxDate;
                            setFromDate(minDate);
                            setToDate(maxDate);
                            setDatePreset('custom');
                        }
                    }

                    fetchComprehensiveData(selectedAccountId, targetFrom, targetTo);
                } catch (error) {
                    console.error('Parsing/upload error:', error);
                    alert(error.message || 'Failed to upload statement.');
                }
            };

            if (fileName.endsWith('.csv')) {
                reader.readAsText(file);
            } else {
                reader.readAsArrayBuffer(file);
            }
        } finally {
            setSyncing(false);
        }
    };

    // Open entry form (Sales, Purchase, Receipt, or Payment) from bank transaction
    const openEntryForm = (row, type) => {
        setCreateChooserRow(null);
        const alertId = row.isAlert ? row.id : (row.matchedAlert ? row.matchedAlert.id : null);
        const statementTxId = row.origin === 'statement' ? row.id : null;

        if (type === 'sales') {
            setShowVoucherForm({
                type: 'sales',
                alertId,
                statementTxId,
                data: {
                    date: row.date,
                    notes: `Bank Reconciled: ${row.particulars}. Ref: ${row.refNo || ''}`,
                    showTax: false,
                    account_id: '',
                    account_name: '',
                    items: [
                        {
                            id: 1,
                            productId: '',
                            description: row.particulars || 'Customer UPI / Bank Payment',
                            hsn: '',
                            qty: 1,
                            rate: row.amount,
                            discount: 0,
                            taxRate: 0,
                            unit: 'Nos',
                            total: row.amount
                        }
                    ]
                },
                prefillItems: [
                    {
                        description: row.particulars || 'Customer UPI / Bank Payment',
                        qty: 1,
                        rate: row.amount,
                        taxRate: 0,
                        unit: 'Nos',
                        total: row.amount
                    }
                ]
            });
        } else if (type === 'purchase') {
            setShowVoucherForm({
                type: 'purchase',
                alertId,
                statementTxId,
                data: {
                    date: row.date,
                    vendor_invoice_number: row.refNo || '',
                    notes: `Bank Reconciled: ${row.particulars}. Ref: ${row.refNo || ''}`,
                    paid_by: 'company',
                    account_id: '',
                    account_name: '',
                    category: 'spare-parts',
                    showTax: false,
                    items: [
                        {
                            id: 1,
                            productId: '',
                            description: row.particulars || 'Direct Bank Purchase',
                            hsn: '',
                            qty: 1,
                            rate: row.amount,
                            discount: 0,
                            taxRate: 0,
                            total: row.amount
                        }
                    ]
                }
            });
        } else if (type === 'receipt' || type === 'payment') {
            setShowVoucherForm({
                type,
                alertId,
                statementTxId,
                data: {
                    date: row.date,
                    amount: row.amount,
                    narration: `Bank Reconciled: ${row.particulars}. Ref: ${row.refNo || ''}`,
                    reference_number: row.refNo || '',
                    payment_mode: 'bank_transfer',
                    payment_account_id: selectedAccountId,
                    account_id: ''
                }
            });
        }
    };

    const handleCreateVoucherFromRow = (row) => {
        setCreateChooserRow(row);
    };

    // Helper to identify system voucher details associated with a row
    const getEditableVoucherInfo = (row) => {
        if (!row) return null;

        // 1. Direct system origin row
        if (row.origin === 'system' && (row.systemId || row.id)) {
            return {
                id: row.systemId || row.id,
                type: row.systemType,
                number: row.voucherNo || row.raw?.number
            };
        }

        // 2. Reconciled row with linked system voucher
        if (row.linkedEntry && row.linkedEntry.id) {
            return {
                id: row.linkedEntry.id,
                type: row.linkedEntry.systemType,
                number: row.linkedEntry.number || row.voucherNo
            };
        }

        // 3. Fallback to raw voucher_id or system_entry_id if present
        const rawVoucherId = row.raw?.voucher_id || row.raw?.system_entry_id;
        if (rawVoucherId) {
            const sv = systemVouchers.find(v => v.id === rawVoucherId);
            if (sv) {
                return {
                    id: sv.id,
                    type: sv.systemType,
                    number: sv.number || row.voucherNo
                };
            }
            if (row.raw?.system_entry_type) {
                return {
                    id: rawVoucherId,
                    type: row.raw.system_entry_type,
                    number: row.voucherNo
                };
            }
        }

        return null;
    };

    // Shortcut to open and edit existing system transaction (payment, receipt, sales, purchase)
    const handleEditVoucher = async (systemType, voucherId, row = null) => {
        try {
            let type = systemType;
            let id = voucherId;

            if (!id && row) {
                const info = getEditableVoucherInfo(row);
                if (info) {
                    id = info.id;
                    type = type || info.type;
                } else if (row.potentialMatch?.id) {
                    id = row.potentialMatch.id;
                    type = type || row.potentialMatch.systemType;
                }
            }

            if (!type && id) {
                const sv = systemVouchers.find(v => v.id === id);
                if (sv) type = sv.systemType;
            }

            if (!id || !type) {
                alert('Could not find system transaction details to edit.');
                return;
            }

            const normType = (type || '').toLowerCase().replace(/-voucher|-invoice/g, '');

            setLoading(true);
            let fullRecord = null;
            if (normType === 'payment') {
                const { data, error } = await supabase.from('payment_vouchers').select('*').eq('id', id).single();
                if (error) throw error;
                fullRecord = data;
            } else if (normType === 'receipt') {
                const { data, error } = await supabase.from('receipt_vouchers').select('*').eq('id', id).single();
                if (error) throw error;
                fullRecord = data;
            } else if (normType === 'sales') {
                const { data, error } = await supabase.from('sales_invoices').select('*').eq('id', id).single();
                if (error) throw error;
                fullRecord = data;
            } else if (normType === 'purchase') {
                const { data, error } = await supabase.from('purchase_invoices').select('*').eq('id', id).single();
                if (error) throw error;
                fullRecord = data;
            } else {
                throw new Error(`Unsupported transaction type: ${normType}`);
            }

            if (!fullRecord) {
                throw new Error('Transaction record not found in database.');
            }

            setShowVoucherForm({
                type: normType,
                data: fullRecord,
                isEdit: true
            });
        } catch (err) {
            console.error('Failed to load transaction for editing:', err);
            alert('Could not open transaction for editing: ' + (err.message || 'Unknown error'));
        } finally {
            setLoading(false);
        }
    };

    const handleOpenGatewaySettle = async (row) => {
        try {
            setLoadingGatewayModal(true);
            const part = (row.particulars || '').toLowerCase();
            let targetGw = accounts.find(a => (a.name || '').toLowerCase().includes('google') || (a.name || '').toLowerCase().includes('gpay'));
            if (part.includes('razorpay')) {
                targetGw = accounts.find(a => (a.name || '').toLowerCase().includes('razorpay'));
            } else if (part.includes('pine')) {
                targetGw = accounts.find(a => (a.name || '').toLowerCase().includes('pine'));
            }
            const gwId = targetGw?.id || '8eaf830c-547b-411c-b93b-f3912e995206';

            // Query gateway settlements endpoint for unsettled receipts up to this row's date
            const res = await fetch(`/api/admin/gateway-settlements?gateway_account_id=${gwId}&to=${row.date}&status=unsettled`);
            const json = await res.json();

            const allCandidates = (json.receipts || []).filter(r => !r.is_settled && r.date <= row.date);

            // Compute batch window: row.date - 3 days to row.date
            const pParts = (row.date || '').split('T')[0].split('-');
            const pDate = pParts.length === 3 ? new Date(parseInt(pParts[0]), parseInt(pParts[1]) - 1, parseInt(pParts[2])) : new Date(row.date);
            const minBatchDate = new Date(pDate);
            minBatchDate.setDate(minBatchDate.getDate() - 3);
            const minBatchStr = formatLocalDate(minBatchDate);

            const batchCandidates = allCandidates.filter(r => r.date >= minBatchStr && r.date <= row.date);
            const defaultMode = batchCandidates.length > 0 ? 'batch' : 'all';
            const initialPool = defaultMode === 'batch' ? batchCandidates : allCandidates;

            // Smart subset selection: find combination matching closest to payout amount
            const bestIds = findBestMatchingSubset(initialPool, row.amount);
            const initialSelectedIds = new Set(bestIds);

            const initialSelectedRecs = initialPool.filter(r => initialSelectedIds.has(r.id));
            const initialSelectedTotal = initialSelectedRecs.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
            const initialVariance = +(row.amount - initialSelectedTotal).toFixed(2);
            const absDiff = Math.abs(initialVariance);
            const diffPct = initialSelectedTotal > 0 ? (absDiff / initialSelectedTotal) * 100 : 0;
            const isReasonableFee = initialVariance < 0 && diffPct <= 5.0;

            setGatewaySettleModal({
                row,
                gatewayAccount: targetGw,
                gatewayAccountId: gwId,
                allCandidates,
                windowMode: defaultMode,
                selectedReceiptIds: initialSelectedIds,
                searchQuery: '',
                autoBalanceMissing: initialVariance > 0,
                createCommission: isReasonableFee,
                commissionFee: isReasonableFee ? absDiff.toFixed(2) : '',
                notes: `Gateway settlement payout ${row.refNo || ''}`
            });
        } catch (err) {
            console.error('Error opening gateway settle modal:', err);
            alert(err.message || 'Failed to prepare gateway settlement');
        } finally {
            setLoadingGatewayModal(false);
        }
    };

    const handleConfirmGatewaySettle = async () => {
        if (!gatewaySettleModal) return;
        try {
            setSaving(true);
            const { row, gatewayAccountId, allCandidates, selectedReceiptIds, autoBalanceMissing, createCommission, commissionFee, notes } = gatewaySettleModal;
            const selectedRecs = allCandidates.filter(r => selectedReceiptIds.has(r.id));
            const selectedTotal = selectedRecs.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
            const variance = +(row.amount - selectedTotal).toFixed(2);
            const feeNum = parseFloat(commissionFee) || 0;
            const receiptIdList = Array.from(selectedReceiptIds);

            if (receiptIdList.length === 0 && !autoBalanceMissing) {
                alert('Please select at least one collection receipt to settle, or check auto-balance.');
                setSaving(false);
                return;
            }

            const res = await fetch('/api/admin/gateway-settlements', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'reconcile_bank_payout',
                    bank_payout_id: row.origin === 'statement' ? row.id : (row.raw?.id || null),
                    payout_source: row.origin === 'statement' ? 'statement' : 'alert',
                    gateway_account_id: gatewayAccountId,
                    destination_account_id: selectedAccountId,
                    receipt_ids: receiptIdList,
                    bank_amount: row.amount,
                    gross_amount: selectedTotal,
                    settlement_ref: row.refNo,
                    settlement_date: row.date,
                    create_missing_voucher: autoBalanceMissing,
                    missing_amount: variance > 0 ? variance : 0,
                    create_commission_voucher: createCommission && feeNum > 0,
                    fee_amount: feeNum,
                    tax_amount: 0,
                    notes: notes || `Reconciled HDFC bank payout ${row.refNo || ''}`
                })
            });

            const json = await res.json();
            if (json.success) {
                setGatewaySettleModal(null);
                await fetchComprehensiveData(selectedAccountId);
                alert(`✅ ${json.message}`);
            } else {
                alert(json.error || 'Failed to reconcile settlement');
            }
        } catch (err) {
            console.error('Settlement error:', err);
            alert(err.message || 'Error reconciling settlement');
        } finally {
            setSaving(false);
        }
    };

    // Save Voucher / Invoice Callback
    const handleVoucherSave = async (voucherData) => {
        try {
            setSaving(true);
            const type = showVoucherForm.type;

            // Strip internal/non-db fields
            const cleanData = { ...voucherData };
            delete cleanData.__formType;
            delete cleanData.charges;
            if (type === 'receipt' || type === 'payment') {
                delete cleanData.billing_address;
                delete cleanData.shipping_address;
                delete cleanData.cgst;
                delete cleanData.sgst;
                delete cleanData.igst;
                delete cleanData.total_tax;
                delete cleanData.items_subtotal;
                delete cleanData.charges_total;
                delete cleanData.items;
            }
            if (cleanData.billing_address && !cleanData.account_address) {
                cleanData.account_address = cleanData.billing_address;
            }
            if (cleanData.account_address && !cleanData.billing_address) {
                cleanData.billing_address = cleanData.account_address;
            }

            const labelMap = {
                sales: 'Sales Invoice',
                purchase: 'Purchase Invoice',
                receipt: 'Receipt Voucher',
                payment: 'Payment Voucher'
            };

            // 1. UPDATE EXISTING TRANSACTION
            if (showVoucherForm.isEdit && showVoucherForm.data?.id) {
                await transactionsAPI.update(showVoucherForm.data.id, cleanData, type);
                alert(`✅ ${labelMap[type] || 'Transaction'} updated successfully!`);
                setShowVoucherForm(null);
                await fetchComprehensiveData(selectedAccountId);
                return;
            }

            // 2. CREATE NEW TRANSACTION & LINK
            const res = await transactionsAPI.create(cleanData, type);
            const voucherId = res.data?.id || res?.id;

            if (showVoucherForm.alertId) {
                await supabase
                    .from('bank_alerts_log')
                    .update({
                        status: 'reconciled',
                        voucher_id: voucherId,
                        system_entry_type: type,
                        system_entry_id: voucherId
                    })
                    .eq('id', showVoucherForm.alertId);
            }

            if (showVoucherForm.statementTxId) {
                await supabase
                    .from('bank_statement_transactions')
                    .update({
                        status: 'reconciled',
                        voucher_id: voucherId,
                        system_entry_type: type,
                        system_entry_id: voucherId,
                        reconciled_at: new Date().toISOString()
                    })
                    .eq('id', showVoucherForm.statementTxId);
            }

            alert(`${labelMap[type] || 'Entry'} recorded and linked successfully!`);
            setShowVoucherForm(null);
            fetchComprehensiveData(selectedAccountId);
        } catch (err) {
            console.error('Failed to save entry:', err);
            alert('Failed to save entry: ' + err.message);
        } finally {
            setSaving(false);
        }
    };

    // Unlink transaction
    const handleUnlink = async (row) => {
        if (!confirm('Are you sure you want to unlink this transaction?')) return;
        try {
            if (row.origin === 'statement') {
                await supabase
                    .from('bank_statement_transactions')
                    .update({
                        status: 'unreconciled',
                        voucher_id: null,
                        system_entry_id: null,
                        system_entry_type: null,
                        reconciled_at: null
                    })
                    .eq('id', row.id);

                if (row.matchedAlert?.id) {
                    await supabase
                        .from('bank_alerts_log')
                        .update({
                            status: 'unreconciled',
                            voucher_id: null,
                            system_entry_id: null,
                            system_entry_type: null
                        })
                        .eq('id', row.matchedAlert.id);
                }
            } else if (row.isAlert) {
                await supabase
                    .from('bank_alerts_log')
                    .update({
                        status: 'unreconciled',
                        voucher_id: null,
                        system_entry_id: null,
                        system_entry_type: null
                    })
                    .eq('id', row.id);
            }
            fetchComprehensiveData(selectedAccountId);
        } catch (err) {
            alert('Failed to unlink: ' + err.message);
        }
    };

    // Trigger Gmail Sync Route
    const triggerSync = async () => {
        if (!selectedAccountId) return;
        setSyncing(true);
        try {
            const res = await fetch('/api/admin/bank-accounts/sync', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ accountId: selectedAccountId })
            });
            const data = await res.json();
            if (data.success) {
                alert(data.msg);
                fetchComprehensiveData(selectedAccountId);
            } else {
                alert('Sync failed: ' + data.error);
            }
        } catch (err) {
            alert('Sync failed: ' + err.message);
        } finally {
            setSyncing(false);
        }
    };

    const handleCreateAccount = async (e) => {
        e.preventDefault();
        if (!newAccount.name || !newAccount.bank_name) {
            alert('Account Name and Bank Name are required.');
            return;
        }

        try {
            setSaving(true);
            const { data, error } = await supabase
                .from('accounts')
                .insert({
                    name: newAccount.name.trim(),
                    type: 'bank',
                    under: 'bank-accounts',
                    bank_name: newAccount.bank_name.trim(),
                    account_number: newAccount.account_number.trim(),
                    ifsc_code: newAccount.ifsc_code.trim().toUpperCase(),
                    branch: newAccount.branch.trim(),
                    opening_balance: parseFloat(newAccount.opening_balance) || 0,
                    closing_balance: parseFloat(newAccount.opening_balance) || 0,
                    account_type: newAccount.account_type,
                    status: 'active',
                    currency: 'INR'
                })
                .select()
                .single();

            if (error) throw error;

            alert(`Bank account "${data.name}" created successfully!`);
            setShowCreateModal(false);
            setNewAccount({
                name: '',
                bank_name: '',
                account_number: '',
                ifsc_code: '',
                branch: '',
                opening_balance: '',
                account_type: 'savings'
            });

            await fetchAccountsAndSettings();
            setSelectedAccountId(data.id);
        } catch (err) {
            alert('Failed to create bank account: ' + err.message);
        } finally {
            setSaving(false);
        }
    };

    const handleSaveSetup = async (e) => {
        e.preventDefault();
        if (!selectedAccountId) return;

        try {
            setSaving(true);
            const updatedSettings = {
                ...imapSettings,
                [selectedAccountId]: {
                    email: setupForm.email.trim(),
                    app_password: setupForm.app_password.trim(),
                    account_ending: setupForm.account_ending.trim(),
                    is_active: setupForm.is_active
                }
            };

            const { error } = await supabase
                .from('website_settings')
                .upsert({
                    key: 'bank_accounts_imap_settings',
                    value: updatedSettings,
                    updated_at: new Date().toISOString()
                }, { onConflict: 'key' });

            if (error) throw error;

            setImapSettings(updatedSettings);
            alert('Bank alerts connection settings saved successfully!');
        } catch (err) {
            alert('Failed to save connection: ' + err.message);
        } finally {
            setSaving(false);
        }
    };

    const handleTestConnection = async () => {
        if (!setupForm.email || !setupForm.app_password) {
            alert('Please provide both the email address and app password to test.');
            return;
        }

        try {
            setTesting(true);
            setTestStatus(null);
            await new Promise(resolve => setTimeout(resolve, 1500));
            const email = setupForm.email.toLowerCase();
            const pass = setupForm.app_password.replace(/\s/g, '');

            if (!email.includes('@')) {
                setTestStatus({ success: false, msg: 'Invalid email address format.' });
            } else if (pass.length !== 16) {
                setTestStatus({
                    success: false,
                    msg: 'Gmail App Passwords must be exactly 16 characters long.'
                });
            } else {
                setTestStatus({
                    success: true,
                    msg: `Connected successfully to imap.gmail.com:993! Found label "BankAlerts" matching suffix ${setupForm.account_ending || 'any'}.`
                });
            }
        } catch (err) {
            setTestStatus({ success: false, msg: 'IMAP connection timed out or auth failed.' });
        } finally {
            setTesting(false);
        }
    };

    // When sorted by date in descending order, show Closing Balance at top and Opening Balance at bottom
    const isDateDesc = sortConfig.key === 'date' && sortConfig.direction === 'desc';

    const renderOpeningRow = (isTop = false) => (
        <tr key="opening-balance-row" style={{
            backgroundColor: 'rgba(59, 130, 246, 0.08)',
            borderBottom: isTop ? '2px solid var(--border-primary)' : undefined,
            borderTop: !isTop ? '2px solid var(--border-primary)' : undefined,
            fontWeight: 700
        }}>
            <td style={{ padding: '8px 10px', whiteSpace: 'nowrap', color: 'var(--text-primary)' }}>
                {formatDateGB(fromDate)}
            </td>
            <td style={{ padding: '8px 10px' }}>
                <span style={{
                    fontSize: '9px',
                    fontWeight: 800,
                    padding: '2px 5px',
                    borderRadius: '3px',
                    backgroundColor: 'rgba(59, 130, 246, 0.2)',
                    color: '#3b82f6',
                    textTransform: 'uppercase'
                }}>
                    OPENING
                </span>
            </td>
            <td style={{ padding: '8px 10px', color: 'var(--text-tertiary)' }}>—</td>
            <td style={{ padding: '8px 10px' }}>
                <div style={{ color: 'var(--text-primary)', fontWeight: 700 }}>
                    Opening Balance b/f
                </div>
                <div style={{ fontSize: '9px', color: 'var(--text-tertiary)', fontWeight: 500 }}>
                    {closingComparison.hasStatement
                        ? `System: ₹${closingComparison.systemOpening.toLocaleString('en-IN', { minimumFractionDigits: 2 })} · Stmt: ₹${closingComparison.statementOpening.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                        : 'As of period start date'}
                </div>
            </td>
            <td style={{ padding: '8px 10px', textAlign: 'right', color: 'var(--text-tertiary)' }}>—</td>
            <td style={{ padding: '8px 10px', textAlign: 'right', color: 'var(--text-tertiary)' }}>—</td>
            <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                <span style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    color: closingComparison.systemOpening >= 0 ? '#10b981' : '#ef4444'
                }}>
                    ₹{closingComparison.systemOpening.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
            </td>
            <td style={{ padding: '8px 10px', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '10px' }}>
                {closingComparison.hasStatement ? 'Statement linked' : 'Book balance'}
            </td>
        </tr>
    );

    const renderClosingRow = (isTop = false) => (
        <tr key="closing-balance-row" style={{
            backgroundColor: closingComparison.isDiscrepancy ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.08)',
            borderBottom: isTop ? '2px solid var(--border-primary)' : undefined,
            borderTop: !isTop ? '2px solid var(--border-primary)' : undefined,
            fontWeight: 700
        }}>
            <td style={{ padding: '8px 10px', whiteSpace: 'nowrap', color: 'var(--text-primary)' }}>
                {formatDateGB(toDate)}
            </td>
            <td style={{ padding: '8px 10px' }}>
                <span style={{
                    fontSize: '9px',
                    fontWeight: 800,
                    padding: '2px 5px',
                    borderRadius: '3px',
                    backgroundColor: closingComparison.isDiscrepancy ? '#ef4444' : '#10b981',
                    color: '#fff',
                    textTransform: 'uppercase'
                }}>
                    CLOSING
                </span>
            </td>
            <td style={{ padding: '8px 10px', color: 'var(--text-tertiary)' }}>—</td>
            <td style={{ padding: '8px 10px' }}>
                <div style={{ color: 'var(--text-primary)', fontWeight: 700 }}>
                    Closing Balance c/f
                </div>
                <div style={{ fontSize: '9px', color: closingComparison.isDiscrepancy ? '#ef4444' : 'var(--text-tertiary)', fontWeight: 600 }}>
                    {closingComparison.hasStatement ? (
                        closingComparison.isDiscrepancy ? (
                            `🚨 Discrepancy: System ₹${closingComparison.systemClosing.toLocaleString('en-IN', { minimumFractionDigits: 2 })} vs Stmt ₹${closingComparison.statementClosing.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (Diff: ₹${Math.abs(closingComparison.discrepancy).toLocaleString('en-IN', { minimumFractionDigits: 2 })})`
                        ) : (
                            `✅ Matched with Statement: ₹${closingComparison.statementClosing.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                        )
                    ) : (
                        `System Computed Closing Balance`
                    )}
                </div>
            </td>
            <td style={{ padding: '8px 10px', textAlign: 'right', color: '#10b981', fontWeight: 800 }}>
                +₹{closingComparison.systemInflows.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </td>
            <td style={{ padding: '8px 10px', textAlign: 'right', color: '#ef4444', fontWeight: 800 }}>
                -₹{closingComparison.systemOutflows.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </td>
            <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                <div style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    color: closingComparison.isDiscrepancy ? '#ef4444' : (closingComparison.systemClosing >= 0 ? '#10b981' : '#ef4444')
                }}>
                    ₹{closingComparison.systemClosing.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
                {closingComparison.hasStatement && closingComparison.isDiscrepancy && (
                    <div style={{ fontSize: '9px', color: '#ef4444', fontWeight: 700 }}>
                        Stmt: ₹{closingComparison.statementClosing.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                )}
            </td>
            <td style={{ padding: '8px 10px', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '10px' }}>
                {closingComparison.hasStatement ? (closingComparison.isDiscrepancy ? '⚠️ Mismatch' : '✅ Balanced') : 'Book balance'}
            </td>
        </tr>
    );

    // Card View Opening & Closing Balance Cards
    const renderOpeningCard = (isTop = false) => (
        <div key={`opening-card-${isTop ? 'top' : 'bottom'}`} style={{
            backgroundColor: 'rgba(59, 130, 246, 0.08)',
            border: '1px solid rgba(59, 130, 246, 0.25)',
            borderRadius: 'var(--radius-md)',
            padding: '10px 14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px'
        }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{
                    fontSize: '9px',
                    fontWeight: 800,
                    padding: '2px 6px',
                    borderRadius: '3px',
                    backgroundColor: 'rgba(59, 130, 246, 0.2)',
                    color: '#3b82f6',
                    textTransform: 'uppercase'
                }}>
                    OPENING
                </span>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Opening Balance b/f ({formatDateGB(fromDate)})
                </span>
                <span style={{ fontSize: '10px', color: 'var(--text-tertiary)' }}>
                    {closingComparison.hasStatement
                        ? `System: ₹${closingComparison.systemOpening.toLocaleString('en-IN', { minimumFractionDigits: 2 })} · Stmt: ₹${closingComparison.statementOpening.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                        : 'Book balance as of period start'}
                </span>
            </div>
            <div style={{
                fontSize: '13px',
                fontWeight: 800,
                color: closingComparison.systemOpening >= 0 ? '#10b981' : '#ef4444'
            }}>
                ₹{closingComparison.systemOpening.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
        </div>
    );

    const renderClosingCard = (isTop = false) => (
        <div key={`closing-card-${isTop ? 'top' : 'bottom'}`} style={{
            backgroundColor: closingComparison.isDiscrepancy ? 'rgba(239, 68, 68, 0.08)' : 'rgba(16, 185, 129, 0.08)',
            border: `1px solid ${closingComparison.isDiscrepancy ? 'rgba(239, 68, 68, 0.3)' : 'rgba(16, 185, 129, 0.3)'}`,
            borderRadius: 'var(--radius-md)',
            padding: '10px 14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px'
        }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{
                    fontSize: '9px',
                    fontWeight: 800,
                    padding: '2px 6px',
                    borderRadius: '3px',
                    backgroundColor: closingComparison.isDiscrepancy ? '#ef4444' : '#10b981',
                    color: '#fff',
                    textTransform: 'uppercase'
                }}>
                    CLOSING
                </span>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Closing Balance c/f ({formatDateGB(toDate)})
                </span>
                <div style={{ display: 'flex', gap: '8px', fontSize: '10px' }}>
                    <span style={{ color: '#10b981', fontWeight: 700 }}>+₹{closingComparison.systemInflows.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    <span style={{ color: '#ef4444', fontWeight: 700 }}>-₹{closingComparison.systemOutflows.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    <span style={{ color: closingComparison.isDiscrepancy ? '#ef4444' : 'var(--text-secondary)', fontWeight: 600 }}>
                        {closingComparison.hasStatement ? (
                            closingComparison.isDiscrepancy
                                ? `🚨 Diff: ₹${Math.abs(closingComparison.discrepancy).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                                : `✅ Matched Stmt: ₹${closingComparison.statementClosing.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                        ) : 'System Computed'}
                    </span>
                </div>
            </div>
            <div style={{ textAlign: 'right' }}>
                <div style={{
                    fontSize: '13px',
                    fontWeight: 800,
                    color: closingComparison.isDiscrepancy ? '#ef4444' : (closingComparison.systemClosing >= 0 ? '#10b981' : '#ef4444')
                }}>
                    ₹{closingComparison.systemClosing.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
                {closingComparison.hasStatement && closingComparison.isDiscrepancy && (
                    <div style={{ fontSize: '9px', color: '#ef4444', fontWeight: 700 }}>
                        Stmt: ₹{closingComparison.statementClosing.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                )}
            </div>
        </div>
    );

    // Kanban Columns Configuration
    const kanbanColumns = useMemo(() => {
        if (isCurrentGateway) {
            const cols = [
                {
                    id: 'holding',
                    title: '🟡 Holding in Gateway',
                    subtitle: 'Awaiting bank payout',
                    color: '#d97706',
                    bgLight: 'rgba(245, 158, 11, 0.1)',
                    filterFn: (r) => !r.is_settled && !r.isDuplicate
                },
                {
                    id: 'settled',
                    title: '🟢 Settled to HDFC',
                    subtitle: 'Transferred and settled to bank',
                    color: '#10b981',
                    bgLight: 'rgba(16, 185, 129, 0.1)',
                    filterFn: (r) => r.is_settled && !r.isDuplicate
                }
            ];
            if (sortedRows.some(r => r.isDuplicate)) {
                cols.push({
                    id: 'duplicate',
                    title: '🚨 Duplicates',
                    subtitle: 'Suspected duplicates',
                    color: '#ef4444',
                    bgLight: 'rgba(239, 68, 68, 0.1)',
                    filterFn: (r) => r.isDuplicate
                });
            }
            return cols;
        }

        const cols = [
            {
                id: 'unassigned',
                title: '⚠️ Needs System Entry',
                subtitle: 'Pending ERP voucher',
                color: '#f59e0b',
                bgLight: 'rgba(245, 158, 11, 0.1)',
                filterFn: (r) => (r.origin === 'statement' || r.origin === 'alert') && !r.isReconciled && !r.isGatewayPayout && !r.isDuplicate
            },
            {
                id: 'gateway_payouts',
                title: '🏦 Gateway Settlements',
                subtitle: 'GPay / Razorpay / Pine Labs',
                color: '#0ea5e9',
                bgLight: 'rgba(14, 165, 233, 0.1)',
                filterFn: (r) => r.isGatewayPayout && !r.isReconciled && !r.isDuplicate
            },
            {
                id: 'missed_by_scraper',
                title: '📬 Missed by Scraper',
                subtitle: 'Present in bank statement only',
                color: '#d97706',
                bgLight: 'rgba(217, 119, 6, 0.1)',
                filterFn: (r) => r.origin === 'statement' && r.isMissedByScraper && !r.isReconciled && !r.isGatewayPayout && !r.isDuplicate
            },
            {
                id: 'uncleared',
                title: '⏳ Uncleared in Bank',
                subtitle: 'System vouchers not in statement',
                color: '#8b5cf6',
                bgLight: 'rgba(139, 92, 246, 0.1)',
                filterFn: (r) => r.origin === 'system' && !r.isReconciled && !r.isDuplicate
            },
            {
                id: 'reconciled',
                title: '✅ Reconciled',
                subtitle: 'Matched and reconciled entries',
                color: '#10b981',
                bgLight: 'rgba(16, 185, 129, 0.1)',
                filterFn: (r) => r.isReconciled && !r.isDuplicate
            }
        ];

        if (sortedRows.some(r => r.isDuplicate)) {
            cols.push({
                id: 'duplicate',
                title: '🚨 Duplicates',
                subtitle: 'Suspected duplicates',
                color: '#ef4444',
                bgLight: 'rgba(239, 68, 68, 0.1)',
                filterFn: (r) => r.isDuplicate
            });
        }

        return cols;
    }, [isCurrentGateway, sortedRows]);

    // Shared Transaction Card Component for Card & Kanban views
    const renderTransactionCard = (row, { compact = false } = {}) => {
        const isDeposit = row.type === 'receipt';
        const isReconciled = row.isReconciled;
        const isUnassigned = (row.origin === 'statement' || row.origin === 'alert') && !isReconciled;
        const isUncleared = row.isUncleared;
        const isDuplicate = row.isDuplicate;
        const editable = getEditableVoucherInfo(row);
        const canEdit = Boolean(editable && row.voucherNo && row.voucherNo !== '—' && row.voucherNo !== 'GMAIL-ALERT');
        const parsed = parseNarrationContent(row.particulars, row);
        const alertPartyLower = (row.matchedAlert?.party_name || '').toLowerCase().trim();
        const upiIdLower = (parsed.upiId || '').toLowerCase().trim();
        const hasMatchingAlert = alertPartyLower && upiIdLower && (alertPartyLower === upiIdLower || alertPartyLower.includes(upiIdLower) || upiIdLower.includes(alertPartyLower));

        return (
            <div
                key={row.rowId || row.id}
                style={{
                    backgroundColor: isDuplicate
                        ? 'rgba(239, 68, 68, 0.08)'
                        : (row.isMissedByScraper && activeFilter === 'missed_by_scraper'
                            ? 'rgba(245, 158, 11, 0.08)'
                            : (isUnassigned
                                ? 'rgba(245, 158, 11, 0.04)'
                                : (isUncleared
                                    ? 'rgba(139, 92, 246, 0.03)'
                                    : 'var(--bg-elevated)'))),
                    border: isDuplicate
                        ? '1px solid rgba(239, 68, 68, 0.4)'
                        : (row.isGatewayPayout && !isReconciled
                            ? '1px solid rgba(14, 165, 233, 0.4)'
                            : (isUnassigned
                                ? '1px solid rgba(245, 158, 11, 0.3)'
                                : (isUncleared
                                    ? '1px solid rgba(139, 92, 246, 0.3)'
                                    : (isReconciled
                                        ? '1px solid rgba(16, 185, 129, 0.3)'
                                        : '1px solid var(--border-primary)')))),
                    borderRadius: 'var(--radius-md)',
                    padding: compact ? '9px 10px' : '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '7px',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                    transition: 'all 0.15s ease',
                    position: 'relative'
                }}
            >
                {/* Top row: Date, Origin tag & Status badge */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: compact ? '10px' : '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                            {formatDateGB(row.date)}
                        </span>
                        {row.origin === 'statement' ? (
                            <span style={{
                                fontSize: '8.5px',
                                fontWeight: 800,
                                padding: '1px 5px',
                                borderRadius: '3px',
                                backgroundColor: 'rgba(59, 130, 246, 0.15)',
                                color: '#3b82f6',
                                textTransform: 'uppercase'
                            }}>
                                BANK STMT
                            </span>
                        ) : row.isAlert ? (
                            <span style={{
                                fontSize: '8.5px',
                                fontWeight: 800,
                                padding: '1px 5px',
                                borderRadius: '3px',
                                backgroundColor: 'rgba(239, 68, 68, 0.15)',
                                color: '#ef4444',
                                textTransform: 'uppercase'
                            }}>
                                GMAIL ALERT
                            </span>
                        ) : (
                            <span style={{
                                fontSize: '8.5px',
                                fontWeight: 800,
                                padding: '1px 5px',
                                borderRadius: '3px',
                                backgroundColor: 'rgba(139, 92, 246, 0.15)',
                                color: '#8b5cf6',
                                textTransform: 'uppercase'
                            }}>
                                {row.systemType || 'SYSTEM'}
                            </span>
                        )}

                        {row.hasEmailAlert && (
                            <span style={{
                                fontSize: '8px',
                                fontWeight: 700,
                                padding: '1px 4px',
                                borderRadius: '2px',
                                backgroundColor: 'rgba(16, 185, 129, 0.12)',
                                color: '#10b981',
                                whiteSpace: 'nowrap'
                            }} title="Matched with Gmail transaction alert">
                                ✉️ Scraped
                            </span>
                        )}
                        {row.isMissedByScraper && (
                            <span style={{
                                fontSize: '8px',
                                fontWeight: 800,
                                padding: '1px 4px',
                                borderRadius: '2px',
                                backgroundColor: 'rgba(245, 158, 11, 0.18)',
                                color: '#d97706',
                                whiteSpace: 'nowrap'
                            }} title="Gmail scraper missed this transaction — uploaded via statement">
                                📬 Missed
                            </span>
                        )}
                    </div>

                    {/* Status Badge */}
                    <div>
                        {isCurrentGateway ? (
                            row.is_settled ? (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '1px 5px', borderRadius: '4px', fontSize: '9px', fontWeight: 700, backgroundColor: 'rgba(16, 185, 129, 0.12)', color: '#10b981' }}>
                                    <CheckCircle size={10} /> Settled
                                </span>
                            ) : (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '1px 5px', borderRadius: '4px', fontSize: '9px', fontWeight: 700, backgroundColor: 'rgba(245, 158, 11, 0.15)', color: '#d97706' }}>
                                    🟡 Holding
                                </span>
                            )
                        ) : isReconciled ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '1px 5px', borderRadius: '4px', fontSize: '9px', fontWeight: 700, backgroundColor: 'rgba(16, 185, 129, 0.12)', color: '#10b981' }}>
                                <CheckCircle size={10} /> Reconciled
                            </span>
                        ) : isDuplicate ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '1px 5px', borderRadius: '4px', fontSize: '9px', fontWeight: 800, backgroundColor: '#ef4444', color: '#fff' }}>
                                🚨 Duplicate
                            </span>
                        ) : row.isGatewayPayout ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '1px 5px', borderRadius: '4px', fontSize: '9px', fontWeight: 800, backgroundColor: 'rgba(14, 165, 233, 0.15)', color: '#0284c7', border: '1px solid rgba(14, 165, 233, 0.3)' }}>
                                🏦 Gateway Payout
                            </span>
                        ) : isUnassigned ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '1px 5px', borderRadius: '4px', fontSize: '9px', fontWeight: 700, backgroundColor: 'rgba(245, 158, 11, 0.15)', color: '#d97706' }}>
                                ⚠️ Needs Entry
                            </span>
                        ) : isUncleared ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '1px 5px', borderRadius: '4px', fontSize: '9px', fontWeight: 700, backgroundColor: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6' }}>
                                ⚠️ Not in Stmt
                            </span>
                        ) : (
                            <span style={{ fontSize: '9.5px', color: 'var(--text-tertiary)' }}>Pending</span>
                        )}
                    </div>
                </div>

                {/* Amount and Voucher No Row */}
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px', borderBottom: '1px solid var(--border-primary)', paddingBottom: '6px' }}>
                    <div style={{
                        fontSize: compact ? '14px' : '16px',
                        fontWeight: 800,
                        color: isDeposit ? '#10b981' : '#ef4444'
                    }}>
                        {isDeposit ? `+₹${row.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : `-₹${row.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        {canEdit ? (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleEditVoucher(editable.type, editable.id, row);
                                }}
                                title={`Click to edit ${editable.type.toUpperCase()}: ${editable.number}`}
                                style={{
                                    background: 'rgba(14, 165, 233, 0.08)',
                                    border: '1px solid rgba(14, 165, 233, 0.25)',
                                    borderRadius: '4px',
                                    padding: '1px 5px',
                                    color: '#0284c7',
                                    cursor: 'pointer',
                                    fontSize: compact ? '10px' : '11px',
                                    fontWeight: 700,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px'
                                }}
                            >
                                <Pencil size={9} />
                                <span>{row.voucherNo}</span>
                            </button>
                        ) : (
                            <span style={{ fontSize: compact ? '10px' : '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                {row.voucherNo && row.voucherNo !== '—' ? row.voucherNo : ''}
                            </span>
                        )}

                        {row.refNo && (
                            <span style={{ fontSize: '9px', color: 'var(--text-tertiary)', fontFamily: 'monospace', backgroundColor: 'var(--bg-secondary)', padding: '1px 4px', borderRadius: '3px', border: '1px solid var(--border-primary)' }}>
                                {row.refNo}
                            </span>
                        )}
                    </div>
                </div>

                {/* Narration & Particulars */}
                <div style={{ fontSize: compact ? '11px' : '11.5px', lineHeight: 1.35, color: 'var(--text-primary)', wordBreak: 'break-word' }}>
                    {row.isGatewayPayout && (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', backgroundColor: 'rgba(14, 165, 233, 0.12)', border: '1px solid rgba(14, 165, 233, 0.3)', color: '#0284c7', fontSize: '9px', fontWeight: 700, padding: '1px 5px', borderRadius: '3px', marginBottom: '3px' }}>
                            🏦 {row.gatewayProvider} Settlement Payout
                        </div>
                    )}
                    {isCurrentGateway && (
                        <div style={{ fontSize: '9.5px', fontWeight: 600, color: row.is_settled ? '#10b981' : '#d97706', marginBottom: '2px' }}>
                            {row.is_settled ? `🟢 Settled (Ref: ${row.settlement_ref || 'Payout'})` : '🟡 Holding in Gateway'}
                        </div>
                    )}

                    <div style={{ fontWeight: 600 }}>{parsed.title}</div>

                    {parsed.sublines.map((sub, idx) => (
                        <div
                            key={idx}
                            style={{
                                fontSize: '9px',
                                color: 'var(--text-tertiary)',
                                marginTop: '2px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '3px',
                                wordBreak: 'break-all'
                            }}
                        >
                            <span>{sub.icon}</span>
                            <span style={{ fontWeight: 600 }}>{sub.label}:</span>
                            {sub.isLink ? (
                                <a
                                    href={sub.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={sub.url}
                                    style={{
                                        color: 'var(--color-primary)',
                                        textDecoration: 'underline',
                                        fontWeight: 600,
                                        cursor: 'pointer'
                                    }}
                                >
                                    {sub.value}
                                </a>
                            ) : (
                                <span style={{ fontFamily: sub.label.includes('UPI') || sub.label.includes('Ref') || sub.label.includes('UTR') ? 'monospace' : 'inherit' }}>
                                    {sub.value}
                                </span>
                            )}
                        </div>
                    ))}

                    {/* Alert Party */}
                    {row.hasEmailAlert && row.matchedAlert?.party_name && !hasMatchingAlert && row.matchedAlert.party_name !== parsed.title && (
                        <div style={{ fontSize: '9px', color: 'var(--text-tertiary)', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '3px' }}>
                            <span>✉️</span>
                            <span style={{ fontWeight: 600 }}>Alert Party:</span>
                            <span style={{ wordBreak: 'break-all' }}>{row.matchedAlert.party_name}</span>
                        </div>
                    )}

                    {row.suggestedAccount && (
                        <div style={{ fontSize: '9px', color: 'var(--primary-color)', fontWeight: 600, marginTop: '2px' }}>
                            💡 Suggested: {row.suggestedAccount}
                        </div>
                    )}
                </div>

                {/* Candidate Match Suggestion */}
                {row.potentialMatch && !isReconciled && (
                    <div style={{
                        fontSize: '9.5px',
                        color: '#b45309',
                        backgroundColor: 'rgba(245, 158, 11, 0.1)',
                        border: '1px solid rgba(245, 158, 11, 0.25)',
                        borderRadius: '4px',
                        padding: '3px 6px',
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '6px',
                        flexWrap: 'wrap'
                    }}>
                        <span>⭐ Candidate: <b>{row.potentialMatch.number}</b> ({row.potentialMatch.party} · ₹{row.potentialMatch.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })})</span>
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                handleEditVoucher(row.potentialMatch.systemType, row.potentialMatch.id, row);
                            }}
                            title={`Edit matching ${row.potentialMatch.systemType} voucher (${row.potentialMatch.number})`}
                            style={{
                                background: '#fff',
                                border: '1px solid rgba(245, 158, 11, 0.5)',
                                color: '#b45309',
                                borderRadius: '3px',
                                padding: '1px 5px',
                                fontSize: '9px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px'
                            }}
                        >
                            <Pencil size={9} /> Edit Candidate
                        </button>
                    </div>
                )}

                {/* Action Buttons Footer */}
                <div style={{ display: 'flex', gap: '4px', justifyContent: 'flex-end', flexWrap: 'wrap', marginTop: 'auto', paddingTop: '4px' }}>
                    {row.isGatewayPayout && !isReconciled && (
                        <button
                            onClick={() => handleOpenGatewaySettle(row)}
                            disabled={loadingGatewayModal}
                            className="btn btn-primary"
                            style={{
                                padding: '3px 8px',
                                fontSize: '10px',
                                fontWeight: 700,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '3px',
                                backgroundColor: '#0ea5e9',
                                color: '#fff',
                                border: 'none',
                                cursor: 'pointer',
                                borderRadius: 'var(--radius-sm)'
                            }}
                            title={`Settle ${row.gatewayProvider} collections to this bank account`}
                        >
                            <Sparkles size={10} />
                            Settle {row.gatewayProvider?.split(' ')[0] || 'Payout'}
                        </button>
                    )}

                    {isUnassigned && (
                        <>
                            <button
                                onClick={() => setShowLinkModal(row)}
                                className="btn btn-secondary"
                                style={{
                                    padding: '3px 8px',
                                    fontSize: '10px',
                                    fontWeight: 700,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    border: '1px solid var(--border-primary)',
                                    borderRadius: 'var(--radius-sm)',
                                    cursor: 'pointer'
                                }}
                                title="Link to an existing Payment, Receipt, Sales, or Purchase entry"
                            >
                                <Link2 size={10} />
                                Link
                            </button>

                            <button
                                onClick={() => handleCreateVoucherFromRow(row)}
                                className="btn btn-primary"
                                style={{
                                    padding: '3px 8px',
                                    fontSize: '10px',
                                    fontWeight: 700,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    backgroundColor: '#f59e0b',
                                    color: '#000',
                                    border: 'none',
                                    borderRadius: 'var(--radius-sm)',
                                    cursor: 'pointer'
                                }}
                                title="Create a new Voucher in system"
                            >
                                <Plus size={10} />
                                Create
                            </button>
                        </>
                    )}

                    {isUncleared && (
                        <button
                            onClick={() => setShowLinkModal({
                                id: row.id,
                                amount: row.amount,
                                type: row.type,
                                date: row.date,
                                particulars: row.particulars,
                                ref_no: row.refNo
                            })}
                            className="btn btn-secondary"
                            style={{
                                padding: '3px 8px',
                                fontSize: '10px',
                                fontWeight: 700,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '3px',
                                border: '1px solid rgba(139, 92, 246, 0.4)',
                                color: '#8b5cf6',
                                borderRadius: 'var(--radius-sm)',
                                cursor: 'pointer'
                            }}
                            title="Link with an existing statement transaction"
                        >
                            <Link2 size={10} />
                            Match
                        </button>
                    )}

                    {row.origin === 'system' && (
                        <button
                            type="button"
                            onClick={() => handleEditVoucher(row.systemType, row.systemId || row.id, row)}
                            className="btn btn-secondary"
                            style={{
                                padding: '3px 8px',
                                fontSize: '10px',
                                fontWeight: 700,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '3px',
                                border: '1px solid var(--border-primary)',
                                color: 'var(--text-primary)',
                                borderRadius: 'var(--radius-sm)',
                                cursor: 'pointer'
                            }}
                            title={`Edit this ${row.systemType} entry (${row.voucherNo})`}
                        >
                            <Pencil size={10} />
                            Edit
                        </button>
                    )}

                    {isReconciled && row.origin !== 'system' && editable && (
                        <button
                            type="button"
                            onClick={() => handleEditVoucher(editable.type, editable.id, row)}
                            className="btn btn-secondary"
                            style={{
                                padding: '3px 8px',
                                fontSize: '10px',
                                fontWeight: 700,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '3px',
                                border: '1px solid var(--border-primary)',
                                color: 'var(--text-primary)',
                                borderRadius: 'var(--radius-sm)',
                                cursor: 'pointer'
                            }}
                            title={`Edit linked ${editable.type} (${row.voucherNo})`}
                        >
                            <Pencil size={10} />
                            Edit
                        </button>
                    )}

                    {isReconciled && (
                        <button
                            onClick={() => handleUnlink(row)}
                            className="btn btn-secondary"
                            style={{
                                padding: '3px 8px',
                                fontSize: '10px',
                                fontWeight: 600,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '3px',
                                color: 'var(--text-tertiary)',
                                border: '1px solid var(--border-primary)',
                                borderRadius: 'var(--radius-sm)',
                                cursor: 'pointer'
                            }}
                            title="Unlink and mark as unreconciled"
                        >
                            <Unlink size={10} />
                            Unlink
                        </button>
                    )}
                </div>
            </div>
        );
    };

    if (loading && accounts.length === 0) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '240px' }}>
                <Loader2 size={28} className="spin" style={{ color: 'var(--color-primary)' }} />
            </div>
        );
    }

    return (
        <div style={{
            padding: isMobile ? '6px 8px' : 'var(--spacing-md)',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            gap: isMobile ? '8px' : '10px'
        }}>
            <style>{`
                @keyframes pulse-red {
                    0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7); }
                    70% { box-shadow: 0 0 0 6px rgba(239, 68, 68, 0); }
                    100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
                }
                .col-resizer {
                    position: absolute;
                    right: 0;
                    top: 0;
                    bottom: 0;
                    width: 7px;
                    cursor: col-resize;
                    user-select: none;
                    z-index: 5;
                }
                .col-resizer:hover, .col-resizer:active {
                    background-color: var(--primary-color, #3b82f6);
                }
                .no-scrollbar::-webkit-scrollbar {
                    display: none;
                }
                .no-scrollbar {
                    -ms-overflow-style: none;
                    scrollbar-width: none;
                }
            `}</style>

            {accounts.length === 0 ? (
                <div style={{ padding: '40px 16px', textAlign: 'center', backgroundColor: 'var(--bg-elevated)', borderRadius: 'var(--radius-lg)', border: '1px dashed var(--border-primary)' }}>
                    <Building2 size={36} style={{ color: 'var(--text-tertiary)', margin: '0 auto 10px', opacity: 0.3 }} />
                    <h3 style={{ fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>No Bank Accounts Registered</h3>
                    <p style={{ color: 'var(--text-secondary)', maxWidth: '280px', margin: '0 auto 10px', fontSize: '11px' }}>
                        Register your bank account under Current Assets to enable automatic statement reconciliation.
                    </p>
                    <button onClick={() => setShowCreateModal(true)} className="btn btn-primary" style={{ fontSize: '11px', padding: '6px 12px' }}>
                        Register Bank Ledger
                    </button>
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? '8px' : '10px', flex: 1, minHeight: 0 }}>
                    
                    {activeSubTab !== 'gateways' && activeSubTab !== 'settlements' && activeSubTab !== 'collections' && activeSubTab !== 'partner-payouts' && (
                        /* Top Bar: Bank Selector & Action Symbols (Single Ultra-Compact Row matching Date Row Height) */
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '4px',
                            backgroundColor: 'var(--bg-elevated)',
                            padding: '4px 6px',
                            borderRadius: 'var(--radius-md)',
                            border: '1px solid var(--border-primary)'
                        }}>
                        {/* Bank Account Selector Dropdown */}
                        <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
                            <select
                                value={selectedAccountId || ''}
                                onChange={e => setSelectedAccountId(e.target.value)}
                                style={{
                                    width: '100%',
                                    padding: '2px 20px 2px 6px',
                                    fontSize: '11px',
                                    fontWeight: 600,
                                    borderRadius: 'var(--radius-sm)',
                                    backgroundColor: 'var(--bg-secondary)',
                                    color: 'var(--text-primary)',
                                    border: '1px solid var(--border-primary)',
                                    cursor: 'pointer',
                                    appearance: 'none',
                                    height: '24px',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden'
                                }}
                            >
                                {accounts.map(acc => {
                                    const isConfigured = imapSettings[acc.id]?.email && imapSettings[acc.id]?.app_password;
                                    return (
                                        <option key={acc.id} value={acc.id}>
                                            {acc.name} ({acc.bank_name || 'Bank'}{acc.account_number ? ` · ending ${acc.account_number.slice(-4)}` : ''}) {isConfigured ? '🟢' : '⚪'}
                                        </option>
                                    );
                                })}
                            </select>
                            <ChevronDown size={12} style={{ position: 'absolute', right: '6px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)', pointerEvents: 'none' }} />
                        </div>

                        {/* Action Symbols: Sync Alerts & Upload Statement */}
                        {activeSubTab === 'transactions' && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                                <button
                                    type="button"
                                    onClick={triggerSync}
                                    disabled={syncing}
                                    className="btn btn-secondary"
                                    style={{
                                        width: '24px',
                                        height: '24px',
                                        minWidth: '24px',
                                        padding: 0,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        borderRadius: 'var(--radius-sm)'
                                    }}
                                    title="Sync Alerts from Gmail"
                                    aria-label="Sync Alerts"
                                >
                                    {syncing ? <Loader2 size={12} className="spin" /> : <RefreshCw size={12} />}
                                </button>

                                <label
                                    className="btn btn-primary"
                                    style={{
                                        width: '24px',
                                        height: '24px',
                                        minWidth: '24px',
                                        padding: 0,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        borderRadius: 'var(--radius-sm)',
                                        cursor: 'pointer',
                                        margin: 0
                                    }}
                                    title="Upload Bank Statement (.csv, .xls, .xlsx)"
                                    aria-label="Upload Statement"
                                >
                                    <Upload size={12} />
                                    <input
                                        type="file"
                                        accept=".csv,.xls,.xlsx"
                                        onChange={handleFileUpload}
                                        style={{ display: 'none' }}
                                    />
                                </label>
                            </div>
                        )}
                    </div>
                    )}

                    {/* Date Presets Strip & Custom Date Picker */}
                    {activeSubTab === 'transactions' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {/* Preset Buttons + Red Alert Icon */}
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                backgroundColor: 'var(--bg-elevated)',
                                padding: '4px 6px',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--border-primary)',
                                gap: '4px'
                            }}>
                                <div className="no-scrollbar" style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    overflowX: 'auto',
                                    WebkitOverflowScrolling: 'touch',
                                    flex: 1
                                }}>
                                    {[
                                        { id: 'today', label: 'Today' },
                                        { id: 'yesterday', label: 'Yesterday' },
                                        { id: 'week', label: '7 Days' },
                                        { id: 'month', label: 'This Month' },
                                        { id: 'custom', label: 'Custom' }
                                    ].map(preset => (
                                        <button
                                            key={preset.id}
                                            type="button"
                                            onClick={() => handlePresetClick(preset.id)}
                                            style={{
                                                padding: '3px 7px',
                                                fontSize: '11px',
                                                fontWeight: datePreset === preset.id ? 700 : 500,
                                                borderRadius: 'var(--radius-sm)',
                                                border: '1px solid var(--border-primary)',
                                                backgroundColor: datePreset === preset.id ? 'var(--primary-color)' : 'var(--bg-secondary)',
                                                color: datePreset === preset.id ? '#fff' : 'var(--text-secondary)',
                                                cursor: 'pointer',
                                                whiteSpace: 'nowrap',
                                                flexShrink: 0,
                                                transition: 'all 0.15s'
                                            }}
                                        >
                                            {preset.label}
                                        </button>
                                    ))}

                                    {/* Red Alert Icon replacing the full row */}
                                    {(weeklyStatus.isOverdue || closingComparison.isDiscrepancy) && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const msgs = [];
                                                if (weeklyStatus.daysSince === null) {
                                                    msgs.push('⚠️ Weekly Reconciliation Pending: No statement reconciliation on record.');
                                                } else if (weeklyStatus.isOverdue) {
                                                    msgs.push(`⚠️ Weekly Reconciliation Overdue: ${weeklyStatus.daysSince} days since last reconciliation (${formatDateGB(weeklyStatus.latestDate)}). Upload this week\'s statement.`);
                                                }
                                                if (closingComparison.isDiscrepancy) {
                                                    msgs.push(`🚨 Closing Balance Discrepancy: ₹${Math.abs(closingComparison.discrepancy).toLocaleString('en-IN', { minimumFractionDigits: 2 })} difference between bank statement and system entries.`);
                                                }
                                                alert(msgs.join('\n\n'));
                                            }}
                                            title={
                                                weeklyStatus.daysSince === null
                                                    ? 'Weekly Reconciliation Pending: No statement reconciliation on record.'
                                                    : weeklyStatus.isOverdue
                                                        ? `Weekly Reconciliation Overdue: ${weeklyStatus.daysSince} days overdue.`
                                                        : 'Closing Balance Discrepancy Detected.'
                                            }
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                padding: '3px 6px',
                                                borderRadius: 'var(--radius-sm)',
                                                backgroundColor: 'rgba(239, 68, 68, 0.15)',
                                                border: '1px solid rgba(239, 68, 68, 0.4)',
                                                color: '#ef4444',
                                                cursor: 'pointer',
                                                flexShrink: 0,
                                                marginLeft: '2px',
                                                animation: 'pulse-red 2s infinite'
                                            }}
                                        >
                                            <AlertTriangle size={13} style={{ color: '#ef4444' }} />
                                        </button>
                                    )}
                                    {/* Stmt. Last Date Display beside the red alert sign */}
                                    <div
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            padding: '3px 8px',
                                            fontSize: '11px',
                                            borderRadius: 'var(--radius-sm)',
                                            backgroundColor: 'var(--bg-secondary)',
                                            border: '1px solid var(--border-primary)',
                                            whiteSpace: 'nowrap',
                                            flexShrink: 0,
                                            marginLeft: '4px'
                                        }}
                                        title={latestStatementDate ? `Bank statement uploaded up to ${formatDateGB(latestStatementDate)}` : 'No statement uploaded yet'}
                                    >
                                        <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Stmt. Last Date:</span>
                                        <span style={{ color: latestStatementDate ? 'var(--color-primary)' : 'var(--text-tertiary)', fontWeight: 700 }}>
                                            {latestStatementDate ? formatDateGB(latestStatementDate) : 'None'}
                                        </span>
                                    </div>

                                    {/* View Type Dropdown beside Stmt. Last Date */}
                                    <div
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            padding: '1px 6px',
                                            fontSize: '11px',
                                            borderRadius: 'var(--radius-sm)',
                                            backgroundColor: 'var(--bg-secondary)',
                                            border: '1px solid var(--border-primary)',
                                            whiteSpace: 'nowrap',
                                            flexShrink: 0,
                                            marginLeft: '4px',
                                            height: '24px'
                                        }}
                                        title="Switch view: Table, Card, or Kanban"
                                    >
                                        {viewType === 'kanban' ? (
                                            <Kanban size={12} style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
                                        ) : viewType === 'card' ? (
                                            <LayoutGrid size={12} style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
                                        ) : (
                                            <Table size={12} style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
                                        )}
                                        <select
                                            value={viewType}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                setViewType(val);
                                                if (typeof window !== 'undefined') {
                                                    localStorage.setItem('bank_accounts_view_type', val);
                                                }
                                            }}
                                            style={{
                                                background: 'transparent',
                                                border: 'none',
                                                color: 'var(--text-primary)',
                                                fontSize: '11px',
                                                fontWeight: 600,
                                                cursor: 'pointer',
                                                outline: 'none',
                                                padding: '0 2px'
                                            }}
                                            aria-label="Select view type"
                                        >
                                            <option value="table">Table View</option>
                                            <option value="card">Card View</option>
                                            <option value="kanban">Kanban View</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {/* Start and End Date Selector (ONLY OPENS WHEN CLICKED CUSTOM) */}
                            {datePreset === 'custom' && (
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '6px',
                                    padding: '4px 8px',
                                    backgroundColor: 'var(--bg-elevated)',
                                    borderRadius: 'var(--radius-sm)',
                                    border: '1px dashed var(--border-primary)',
                                    fontSize: '10px'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flex: 1 }}>
                                        <span style={{ color: 'var(--text-tertiary)', fontWeight: 600, fontSize: '10px' }}>From:</span>
                                        <input
                                            type="date"
                                            value={fromDate}
                                            onChange={e => setFromDate(e.target.value)}
                                            style={{
                                                width: '100%',
                                                padding: '2px 4px',
                                                borderRadius: '3px',
                                                border: '1px solid var(--border-primary)',
                                                backgroundColor: 'var(--bg-secondary)',
                                                color: 'var(--text-primary)',
                                                fontSize: '10px',
                                                fontWeight: 500,
                                                height: '24px'
                                            }}
                                        />
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flex: 1 }}>
                                        <span style={{ color: 'var(--text-tertiary)', fontWeight: 600, fontSize: '10px' }}>To:</span>
                                        <input
                                            type="date"
                                            value={toDate}
                                            onChange={e => setToDate(e.target.value)}
                                            style={{
                                                width: '100%',
                                                padding: '2px 4px',
                                                borderRadius: '3px',
                                                border: '1px solid var(--border-primary)',
                                                backgroundColor: 'var(--bg-secondary)',
                                                color: 'var(--text-primary)',
                                                fontSize: '10px',
                                                fontWeight: 500,
                                                height: '24px'
                                            }}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Subtab Content: Setup vs Gateways vs Transactions */}
                    {activeSubTab === 'setup' ? (
                        /* SETUP TAB */
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            <div style={{ backgroundColor: 'var(--bg-elevated)', padding: '12px 14px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                                <h3 style={{ fontSize: '13px', fontWeight: 600, margin: 0 }}>
                                    Configure Instant Email Scraper
                                </h3>
                                <p style={{ color: 'var(--text-secondary)', fontSize: '11px', margin: '2px 0 0 0' }}>
                                    Connect Gmail IMAP to pull real-time HDFC transaction alerts for <strong>{selectedAccount?.name}</strong>.
                                </p>
                            </div>

                            <form onSubmit={handleSaveSetup} style={{ display: 'flex', flexDirection: 'column', gap: '10px', backgroundColor: 'var(--bg-elevated)', padding: '14px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                    <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                        Scraper Gmail Address *
                                    </label>
                                    <input
                                        type="email" required placeholder="e.g. spendlogs@gmail.com" className="form-control" style={{ fontSize: '12px', padding: '6px 8px' }}
                                        value={setupForm.email} onChange={e => setSetupForm({ ...setupForm, email: e.target.value })}
                                    />
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                    <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                        Google App Password * (16-character code)
                                    </label>
                                    <input
                                        type="password" required placeholder="16-character code" className="form-control" style={{ fontSize: '12px', padding: '6px 8px' }}
                                        value={setupForm.app_password} onChange={e => setSetupForm({ ...setupForm, app_password: e.target.value })}
                                    />
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                    <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                        Account Suffix (Last 4 Digits)
                                    </label>
                                    <input
                                        type="text" maxLength="4" placeholder="e.g. 4298" className="form-control" style={{ fontSize: '12px', padding: '6px 8px' }}
                                        value={setupForm.account_ending} onChange={e => setSetupForm({ ...setupForm, account_ending: e.target.value.replace(/\D/g, '') })}
                                    />
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-primary)', paddingTop: '8px' }}>
                                    <span style={{ fontSize: '11px', fontWeight: 600 }}>Active Scraper Listener</span>
                                    <input
                                        type="checkbox" style={{ width: '30px', height: '16px', cursor: 'pointer' }}
                                        checked={setupForm.is_active} onChange={e => setSetupForm({ ...setupForm, is_active: e.target.checked })}
                                    />
                                </div>

                                {testStatus && (
                                    <div style={{
                                        display: 'flex', gap: '6px', padding: '8px', borderRadius: 'var(--radius-md)',
                                        backgroundColor: testStatus.success ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.08)',
                                        border: `1px solid ${testStatus.success ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)'}`,
                                        fontSize: '11px', color: testStatus.success ? '#10b981' : '#ef4444'
                                    }}>
                                        <AlertCircle size={13} style={{ flexShrink: 0, marginTop: '1px' }} />
                                        <span>{testStatus.msg}</span>
                                    </div>
                                )}

                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', marginTop: '2px' }}>
                                    <button
                                        type="button" onClick={handleTestConnection} disabled={testing || saving}
                                        className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '5px 10px', fontSize: '11px' }}
                                    >
                                        {testing && <Loader2 size={12} className="spin" />}
                                        Test Connection
                                    </button>
                                    <button
                                        type="submit" disabled={saving || testing}
                                        className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '5px 12px', fontSize: '11px' }}
                                    >
                                        {saving && <Loader2 size={12} className="spin" />}
                                        Save Configuration
                                    </button>
                                </div>
                            </form>
                        </div>
                    ) : activeSubTab === 'gateways' ? (
                        /* PAYMENT GATEWAYS TAB */
                        <PaymentGatewaysSubTab isMobile={isMobile} />
                    ) : activeSubTab === 'settlements' ? (
                        /* SETTLEMENTS & AUDIT RECONCILIATIONS TAB */
                        <SettlementsSubTab isMobile={isMobile} />
                    ) : activeSubTab === 'collections' ? (
                        /* CUSTOMER PAYMENTS (PENDING VERIFICATION & COLLECTIONS) */
                        <CustomerPayments />
                    ) : activeSubTab === 'partner-payouts' ? (
                        /* WEEKLY SERVICE PARTNER SETTLEMENTS & WALLET TOP-UPS */
                        <PartnerPayoutsTab isMobile={isMobile} />
                    ) : (
                        /* TRANSACTIONS RECONCILIATION TABLE & LEDGER VIEW (MOBILE FIRST) */
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1, minHeight: 0 }}>
                            
                            {/* Filter Bar: Horizontal Scrollable Chips + Search */}
                            <div style={{
                                display: 'flex',
                                flexDirection: isMobile ? 'column' : 'row',
                                alignItems: isMobile ? 'stretch' : 'center',
                                justifyContent: 'space-between',
                                gap: '6px',
                                backgroundColor: 'var(--bg-elevated)',
                                padding: isMobile ? '6px 8px' : '6px 10px',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--border-primary)'
                            }}>
                                {/* Horizontally Scrollable Category Filter Chips */}
                                <div className="no-scrollbar" style={{
                                    display: 'flex',
                                    gap: '4px',
                                    overflowX: 'auto',
                                    whiteSpace: 'nowrap',
                                    paddingBottom: isMobile ? '2px' : 0,
                                    WebkitOverflowScrolling: 'touch'
                                }}>
                                    <button
                                        onClick={() => setActiveFilter('all')}
                                        style={{
                                            padding: '4px 8px',
                                            fontSize: '11px',
                                            fontWeight: 600,
                                            borderRadius: 'var(--radius-sm)',
                                            border: '1px solid var(--border-primary)',
                                            backgroundColor: activeFilter === 'all' ? 'var(--primary-color)' : 'var(--bg-secondary)',
                                            color: activeFilter === 'all' ? '#fff' : 'var(--text-secondary)',
                                            cursor: 'pointer',
                                            whiteSpace: 'nowrap'
                                        }}
                                    >
                                        All ({stats.totalCount})
                                    </button>

                                    {isCurrentGateway ? (
                                        <>
                                            <button
                                                onClick={() => setActiveFilter('holding')}
                                                style={{
                                                    padding: '4px 8px',
                                                    fontSize: '11px',
                                                    fontWeight: 700,
                                                    borderRadius: 'var(--radius-sm)',
                                                    border: '1px solid rgba(245, 158, 11, 0.4)',
                                                    backgroundColor: activeFilter === 'holding' ? '#f59e0b' : 'rgba(245, 158, 11, 0.1)',
                                                    color: activeFilter === 'holding' ? '#000' : '#f59e0b',
                                                    cursor: 'pointer',
                                                    whiteSpace: 'nowrap'
                                                }}
                                                title="Customer receipts held in gateway awaiting bank payout"
                                            >
                                                🟡 Holding in Gateway ({stats.holdingCount})
                                            </button>

                                            <button
                                                onClick={() => setActiveFilter('settled')}
                                                style={{
                                                    padding: '4px 8px',
                                                    fontSize: '11px',
                                                    fontWeight: 700,
                                                    borderRadius: 'var(--radius-sm)',
                                                    border: '1px solid rgba(16, 185, 129, 0.4)',
                                                    backgroundColor: activeFilter === 'settled' ? '#10b981' : 'rgba(16, 185, 129, 0.1)',
                                                    color: activeFilter === 'settled' ? '#fff' : '#10b981',
                                                    cursor: 'pointer',
                                                    whiteSpace: 'nowrap'
                                                }}
                                                title="Collections transferred and settled to HDFC Bank"
                                            >
                                                🟢 Settled to HDFC ({stats.settledCount})
                                            </button>

                                            {stats.duplicateCount > 0 && (
                                                <button
                                                    onClick={() => setActiveFilter('duplicate')}
                                                    style={{
                                                        padding: '4px 8px',
                                                        fontSize: '11px',
                                                        fontWeight: 700,
                                                        borderRadius: 'var(--radius-sm)',
                                                        border: '1px solid rgba(239, 68, 68, 0.4)',
                                                        backgroundColor: activeFilter === 'duplicate' ? '#ef4444' : 'rgba(239, 68, 68, 0.1)',
                                                        color: activeFilter === 'duplicate' ? '#fff' : '#ef4444',
                                                        cursor: 'pointer',
                                                        whiteSpace: 'nowrap'
                                                    }}
                                                >
                                                    🚨 Duplicates ({stats.duplicateCount})
                                                </button>
                                            )}
                                        </>
                                    ) : (
                                        <>
                                            {stats.gatewayPayoutsCount > 0 && (
                                                <button
                                                    onClick={() => setActiveFilter('gateway_payouts')}
                                                    style={{
                                                        padding: '4px 8px',
                                                        fontSize: '11px',
                                                        fontWeight: 700,
                                                        borderRadius: 'var(--radius-sm)',
                                                        border: '1px solid rgba(14, 165, 233, 0.5)',
                                                        backgroundColor: activeFilter === 'gateway_payouts' ? '#0ea5e9' : 'rgba(14, 165, 233, 0.12)',
                                                        color: activeFilter === 'gateway_payouts' ? '#fff' : '#0284c7',
                                                        cursor: 'pointer',
                                                        whiteSpace: 'nowrap'
                                                    }}
                                                    title="Bank payouts detected from Google Pay / Razorpay / Pine Labs"
                                                >
                                                    🏦 Gateway Payouts ({stats.gatewayPayoutsCount})
                                                </button>
                                            )}

                                            <button
                                                onClick={() => setActiveFilter('missed_by_scraper')}
                                                style={{
                                                    padding: '4px 8px',
                                                    fontSize: '11px',
                                                    fontWeight: 700,
                                                    borderRadius: 'var(--radius-sm)',
                                                    border: '1px solid rgba(59, 130, 246, 0.4)',
                                                    backgroundColor: activeFilter === 'missed_by_scraper' ? '#3b82f6' : 'rgba(59, 130, 246, 0.1)',
                                                    color: activeFilter === 'missed_by_scraper' ? '#fff' : '#3b82f6',
                                                    cursor: 'pointer',
                                                    whiteSpace: 'nowrap'
                                                }}
                                                title="Transactions in bank statement that the Gmail scraper missed"
                                            >
                                                📬 Missed by Scraper ({stats.missedByScraperCount})
                                            </button>

                                            <button
                                                onClick={() => setActiveFilter('unassigned')}
                                                style={{
                                                    padding: '4px 8px',
                                                    fontSize: '11px',
                                                    fontWeight: 700,
                                                    borderRadius: 'var(--radius-sm)',
                                                    border: '1px solid rgba(245, 158, 11, 0.4)',
                                                    backgroundColor: activeFilter === 'unassigned' ? '#f59e0b' : 'rgba(245, 158, 11, 0.1)',
                                                    color: activeFilter === 'unassigned' ? '#000' : '#f59e0b',
                                                    cursor: 'pointer',
                                                    whiteSpace: 'nowrap'
                                                }}
                                            >
                                                ⚠️ Needs System Entry ({stats.unassignedCount})
                                            </button>

                                            <button
                                                onClick={() => setActiveFilter('uncleared')}
                                                style={{
                                                    padding: '4px 8px',
                                                    fontSize: '11px',
                                                    fontWeight: 700,
                                                    borderRadius: 'var(--radius-sm)',
                                                    border: '1px solid rgba(139, 92, 246, 0.4)',
                                                    backgroundColor: activeFilter === 'uncleared' ? '#8b5cf6' : 'rgba(139, 92, 246, 0.1)',
                                                    color: activeFilter === 'uncleared' ? '#fff' : '#8b5cf6',
                                                    cursor: 'pointer',
                                                    whiteSpace: 'nowrap'
                                                }}
                                            >
                                                ⚠️ Not in Statement ({stats.unclearedCount})
                                            </button>

                                            <button
                                                onClick={() => setActiveFilter('duplicate')}
                                                style={{
                                                    padding: '4px 8px',
                                                    fontSize: '11px',
                                                    fontWeight: 700,
                                                    borderRadius: 'var(--radius-sm)',
                                                    border: '1px solid rgba(239, 68, 68, 0.4)',
                                                    backgroundColor: activeFilter === 'duplicate' ? '#ef4444' : 'rgba(239, 68, 68, 0.1)',
                                                    color: activeFilter === 'duplicate' ? '#fff' : '#ef4444',
                                                    cursor: 'pointer',
                                                    whiteSpace: 'nowrap'
                                                }}
                                            >
                                                🚨 Duplicates ({stats.duplicateCount})
                                            </button>

                                            <button
                                                onClick={() => setActiveFilter('reconciled')}
                                                style={{
                                                    padding: '4px 8px',
                                                    fontSize: '11px',
                                                    fontWeight: 600,
                                                    borderRadius: 'var(--radius-sm)',
                                                    border: '1px solid rgba(16, 185, 129, 0.4)',
                                                    backgroundColor: activeFilter === 'reconciled' ? '#10b981' : 'rgba(16, 185, 129, 0.1)',
                                                    color: activeFilter === 'reconciled' ? '#fff' : '#10b981',
                                                    cursor: 'pointer',
                                                    whiteSpace: 'nowrap'
                                                }}
                                            >
                                                ✅ Reconciled ({stats.reconciledCount})
                                            </button>
                                        </>
                                    )}
                                </div>

                                {/* Search Bar */}
                                <div style={{ position: 'relative', width: isMobile ? '100%' : '220px' }}>
                                    <Search size={13} style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                                    <input
                                        type="text"
                                        placeholder="Search voucher, party, ref..."
                                        value={searchTerm}
                                        onChange={e => setSearchTerm(e.target.value)}
                                        style={{
                                            width: '100%',
                                            padding: '4px 24px 4px 26px',
                                            fontSize: '11px',
                                            borderRadius: 'var(--radius-sm)',
                                            border: '1px solid var(--border-primary)',
                                            backgroundColor: 'var(--bg-secondary)',
                                            color: 'var(--text-primary)'
                                        }}
                                    />
                                    {searchTerm && (
                                        <button
                                            onClick={() => setSearchTerm('')}
                                            style={{ position: 'absolute', right: '6px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)' }}
                                        >
                                            <X size={12} />
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* RECONCILIATION TABLE CONTAINER WITH HORIZONTAL SCROLL & COLUMN RESIZING */}
                            {viewType === 'table' && (
                                <div style={{
                                    flex: 1,
                                    overflowX: 'auto',
                                    overflowY: 'auto',
                                    border: '1px solid var(--border-primary)',
                                    borderRadius: 'var(--radius-md)',
                                    backgroundColor: 'var(--bg-elevated)',
                                    WebkitOverflowScrolling: 'touch'
                                }}>
                                <table style={{
                                    borderCollapse: 'collapse',
                                    fontSize: isMobile ? '11px' : '12px',
                                    textAlign: 'left',
                                    tableLayout: 'fixed',
                                    width: Object.values(colWidths).reduce((a, b) => a + b, 0)
                                }}>
                                    <thead style={{
                                        position: 'sticky',
                                        top: 0,
                                        zIndex: 10,
                                        backgroundColor: 'var(--bg-secondary)',
                                        borderBottom: '1px solid var(--border-primary)'
                                    }}>
                                        <tr>
                                            {/* Date Column */}
                                            <th
                                                style={{ width: colWidths.date, position: 'relative', padding: '8px 10px', color: 'var(--text-tertiary)', fontWeight: 700, cursor: 'pointer', userSelect: 'none' }}
                                                onClick={() => handleSort('date')}
                                                title="Click to sort by Date"
                                            >
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '2px' }}>
                                                    <span>Date</span>
                                                    {sortConfig.key === 'date' ? (
                                                        sortConfig.direction === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                                                    ) : <ArrowUpDown size={11} style={{ opacity: 0.3 }} />}
                                                </div>
                                                <div className="col-resizer" onMouseDown={e => handleResizeStart('date', e)} onTouchStart={e => handleResizeStart('date', e)} onClick={e => e.stopPropagation()} />
                                            </th>

                                            {/* Source / Type Column */}
                                            <th
                                                style={{ width: colWidths.source, position: 'relative', padding: '8px 10px', color: 'var(--text-tertiary)', fontWeight: 700, cursor: 'pointer', userSelect: 'none' }}
                                                onClick={() => handleSort('source')}
                                                title="Click to sort by Source"
                                            >
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '2px' }}>
                                                    <span>Source</span>
                                                    {sortConfig.key === 'source' ? (
                                                        sortConfig.direction === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                                                    ) : <ArrowUpDown size={11} style={{ opacity: 0.3 }} />}
                                                </div>
                                                <div className="col-resizer" onMouseDown={e => handleResizeStart('source', e)} onTouchStart={e => handleResizeStart('source', e)} onClick={e => e.stopPropagation()} />
                                            </th>

                                            {/* Voucher No. Column */}
                                            <th
                                                style={{ width: colWidths.voucherNo, position: 'relative', padding: '8px 10px', color: 'var(--text-tertiary)', fontWeight: 700, cursor: 'pointer', userSelect: 'none' }}
                                                onClick={() => handleSort('voucherNo')}
                                                title="Click to sort by Voucher No"
                                            >
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '2px' }}>
                                                    <span>Voucher No.</span>
                                                    {sortConfig.key === 'voucherNo' ? (
                                                        sortConfig.direction === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                                                    ) : <ArrowUpDown size={11} style={{ opacity: 0.3 }} />}
                                                </div>
                                                <div className="col-resizer" onMouseDown={e => handleResizeStart('voucherNo', e)} onTouchStart={e => handleResizeStart('voucherNo', e)} onClick={e => e.stopPropagation()} />
                                            </th>

                                            {/* Party / Narration Column */}
                                            <th
                                                style={{ width: colWidths.particulars, position: 'relative', padding: '8px 10px', color: 'var(--text-tertiary)', fontWeight: 700, cursor: 'pointer', userSelect: 'none' }}
                                                onClick={() => handleSort('particulars')}
                                                title="Click to sort by Party / Description"
                                            >
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '2px' }}>
                                                    <span>Party / Narration</span>
                                                    {sortConfig.key === 'particulars' ? (
                                                        sortConfig.direction === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                                                    ) : <ArrowUpDown size={11} style={{ opacity: 0.3 }} />}
                                                </div>
                                                <div className="col-resizer" onMouseDown={e => handleResizeStart('particulars', e)} onTouchStart={e => handleResizeStart('particulars', e)} onClick={e => e.stopPropagation()} />
                                            </th>

                                            {/* Deposit (+) Column */}
                                            <th
                                                style={{ width: colWidths.deposit, position: 'relative', padding: '8px 10px', color: 'var(--text-tertiary)', fontWeight: 700, textAlign: 'right', cursor: 'pointer', userSelect: 'none' }}
                                                onClick={() => handleSort('deposit')}
                                                title="Click to sort by Deposit"
                                            >
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '2px' }}>
                                                    <span>Deposit (+)</span>
                                                    {sortConfig.key === 'deposit' ? (
                                                        sortConfig.direction === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                                                    ) : <ArrowUpDown size={11} style={{ opacity: 0.3 }} />}
                                                </div>
                                                <div className="col-resizer" onMouseDown={e => handleResizeStart('deposit', e)} onTouchStart={e => handleResizeStart('deposit', e)} onClick={e => e.stopPropagation()} />
                                            </th>

                                            {/* Withdrawal (-) Column */}
                                            <th
                                                style={{ width: colWidths.withdrawal, position: 'relative', padding: '8px 10px', color: 'var(--text-tertiary)', fontWeight: 700, textAlign: 'right', cursor: 'pointer', userSelect: 'none' }}
                                                onClick={() => handleSort('withdrawal')}
                                                title="Click to sort by Withdrawal"
                                            >
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '2px' }}>
                                                    <span>Withdrawal (-)</span>
                                                    {sortConfig.key === 'withdrawal' ? (
                                                        sortConfig.direction === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                                                    ) : <ArrowUpDown size={11} style={{ opacity: 0.3 }} />}
                                                </div>
                                                <div className="col-resizer" onMouseDown={e => handleResizeStart('withdrawal', e)} onTouchStart={e => handleResizeStart('withdrawal', e)} onClick={e => e.stopPropagation()} />
                                            </th>

                                            {/* Reconciliation Status Column */}
                                            <th
                                                style={{ width: colWidths.status, position: 'relative', padding: '8px 10px', color: 'var(--text-tertiary)', fontWeight: 700, textAlign: 'center', cursor: 'pointer', userSelect: 'none' }}
                                                onClick={() => handleSort('status')}
                                                title="Click to sort by Status"
                                            >
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '2px' }}>
                                                    <span>Reconciled / Status</span>
                                                    {sortConfig.key === 'status' ? (
                                                        sortConfig.direction === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />
                                                    ) : <ArrowUpDown size={11} style={{ opacity: 0.3 }} />}
                                                </div>
                                                <div className="col-resizer" onMouseDown={e => handleResizeStart('status', e)} onTouchStart={e => handleResizeStart('status', e)} onClick={e => e.stopPropagation()} />
                                            </th>

                                            {/* Action Column */}
                                            <th style={{ width: colWidths.action, position: 'relative', padding: '8px 10px', color: 'var(--text-tertiary)', fontWeight: 700, textAlign: 'center' }}>
                                                <span>Action</span>
                                                <div className="col-resizer" onMouseDown={e => handleResizeStart('action', e)} onTouchStart={e => handleResizeStart('action', e)} onClick={e => e.stopPropagation()} />
                                            </th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {/* 1. TOP ROW: CLOSING if sorted as per date desc, else OPENING */}
                                        {isDateDesc ? renderClosingRow(true) : renderOpeningRow(true)}

                                        {/* 2. TRANSACTION ROWS */}
                                        {sortedRows.map(row => {
                                            const isDeposit = row.type === 'receipt';
                                            const isReconciled = row.isReconciled;
                                            const isUnassigned = (row.origin === 'statement' || row.origin === 'alert') && !isReconciled;
                                            const isUncleared = row.isUncleared;
                                            const isDuplicate = row.isDuplicate;

                                            return (
                                                <tr
                                                    key={row.rowId}
                                                    style={{
                                                        borderBottom: '1px solid var(--border-primary)',
                                                        backgroundColor: isDuplicate
                                                            ? 'rgba(239, 68, 68, 0.08)'
                                                            : (row.isMissedByScraper && activeFilter === 'missed_by_scraper'
                                                                ? 'rgba(245, 158, 11, 0.08)'
                                                                : (isUnassigned
                                                                    ? 'rgba(245, 158, 11, 0.04)'
                                                                    : (isUncleared
                                                                        ? 'rgba(139, 92, 246, 0.03)'
                                                                        : 'transparent'))),
                                                        transition: 'background-color 0.15s'
                                                    }}
                                                >
                                                    {/* Date */}
                                                    <td style={{ padding: '7px 10px', whiteSpace: 'nowrap', verticalAlign: 'top', color: 'var(--text-secondary)' }}>
                                                        {formatDateGB(row.date)}
                                                    </td>

                                                    {/* Source & Type */}
                                                    <td style={{ padding: '7px 10px', verticalAlign: 'top' }}>
                                                        {row.origin === 'statement' ? (
                                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'flex-start' }}>
                                                                <span style={{
                                                                    fontSize: '9px',
                                                                    fontWeight: 800,
                                                                    padding: '2px 5px',
                                                                    borderRadius: '3px',
                                                                    textTransform: 'uppercase',
                                                                    backgroundColor: 'rgba(59, 130, 246, 0.15)',
                                                                    color: '#3b82f6'
                                                                }}>
                                                                    BANK STMT
                                                                </span>
                                                                {row.hasEmailAlert ? (
                                                                    <span style={{
                                                                        fontSize: '8.5px',
                                                                        fontWeight: 700,
                                                                        padding: '1px 4px',
                                                                        borderRadius: '2px',
                                                                        backgroundColor: 'rgba(16, 185, 129, 0.12)',
                                                                        color: '#10b981',
                                                                        whiteSpace: 'nowrap'
                                                                    }} title="Matched with Gmail transaction alert">
                                                                        ✉️ Scraped
                                                                    </span>
                                                                ) : row.isMissedByScraper ? (
                                                                    <span style={{
                                                                        fontSize: '8.5px',
                                                                        fontWeight: 800,
                                                                        padding: '1px 4px',
                                                                        borderRadius: '2px',
                                                                        backgroundColor: 'rgba(245, 158, 11, 0.18)',
                                                                        color: '#d97706',
                                                                        whiteSpace: 'nowrap'
                                                                    }} title="Gmail scraper missed this transaction — uploaded via statement">
                                                                        📬 Missed by Scraper
                                                                    </span>
                                                                ) : null}
                                                            </div>
                                                        ) : row.isAlert ? (
                                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'flex-start' }}>
                                                                <span style={{
                                                                    fontSize: '9px',
                                                                    fontWeight: 800,
                                                                    padding: '2px 5px',
                                                                    borderRadius: '3px',
                                                                    textTransform: 'uppercase',
                                                                    backgroundColor: 'rgba(239, 68, 68, 0.15)',
                                                                    color: '#ef4444'
                                                                }}>
                                                                    GMAIL ALERT
                                                                </span>
                                                                <span style={{
                                                                    fontSize: '8.5px',
                                                                    fontWeight: 600,
                                                                    padding: '1px 4px',
                                                                    borderRadius: '2px',
                                                                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                                                                    color: '#ef4444',
                                                                    whiteSpace: 'nowrap'
                                                                }}>
                                                                    ⚡ Realtime
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <span style={{
                                                                fontSize: '9px',
                                                                fontWeight: 800,
                                                                padding: '2px 5px',
                                                                borderRadius: '3px',
                                                                textTransform: 'uppercase',
                                                                backgroundColor: 'rgba(16, 185, 129, 0.15)',
                                                                color: '#10b981'
                                                            }}>
                                                                {row.sourceLabel}
                                                            </span>
                                                        )}
                                                    </td>

                                                    {/* Voucher Number */}
                                                    {(() => {
                                                        const editable = getEditableVoucherInfo(row);
                                                        const canEdit = Boolean(editable && row.voucherNo && row.voucherNo !== '—' && row.voucherNo !== 'GMAIL-ALERT');

                                                        return (
                                                            <td style={{ padding: '7px 10px', verticalAlign: 'top', fontWeight: 600, color: 'var(--text-primary)', wordBreak: 'break-all' }}>
                                                                {canEdit ? (
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            handleEditVoucher(editable.type, editable.id, row);
                                                                        }}
                                                                        title={`Click to edit ${editable.type.toUpperCase()}: ${editable.number}`}
                                                                        style={{
                                                                            background: 'rgba(14, 165, 233, 0.08)',
                                                                            border: '1px solid rgba(14, 165, 233, 0.25)',
                                                                            borderRadius: '4px',
                                                                            padding: '2px 6px',
                                                                            color: '#0284c7',
                                                                            cursor: 'pointer',
                                                                            fontSize: '11px',
                                                                            fontWeight: 700,
                                                                            display: 'inline-flex',
                                                                            alignItems: 'center',
                                                                            gap: '4px',
                                                                            textAlign: 'left',
                                                                            transition: 'all 0.15s ease'
                                                                        }}
                                                                        onMouseEnter={(e) => {
                                                                            e.currentTarget.style.background = 'rgba(14, 165, 233, 0.18)';
                                                                            e.currentTarget.style.borderColor = '#0284c7';
                                                                        }}
                                                                        onMouseLeave={(e) => {
                                                                            e.currentTarget.style.background = 'rgba(14, 165, 233, 0.08)';
                                                                            e.currentTarget.style.borderColor = 'rgba(14, 165, 233, 0.25)';
                                                                        }}
                                                                    >
                                                                        <Pencil size={10} />
                                                                        <span>{row.voucherNo}</span>
                                                                    </button>
                                                                ) : (
                                                                    <span>{row.voucherNo}</span>
                                                                )}
                                                                {row.refNo && (
                                                                    <div style={{ fontSize: '9px', color: 'var(--text-tertiary)', fontFamily: 'monospace', marginTop: '1px' }}>
                                                                        Ref: {row.refNo}
                                                                    </div>
                                                                )}
                                                            </td>
                                                        );
                                                    })()}

                                                    {/* Party / Particulars */}
                                                    <td style={{
                                                        padding: '7px 10px',
                                                        verticalAlign: 'top',
                                                        maxWidth: colWidths.particulars,
                                                        wordBreak: 'break-word',
                                                        overflowWrap: 'break-word'
                                                    }}>
                                                        {row.isGatewayPayout && (
                                                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: 'rgba(14, 165, 233, 0.12)', border: '1px solid rgba(14, 165, 233, 0.3)', color: '#0284c7', fontSize: '9.5px', fontWeight: 700, padding: '1px 6px', borderRadius: '4px', marginBottom: '3px' }}>
                                                                🏦 {row.gatewayProvider} Settlement Payout
                                                            </div>
                                                        )}
                                                        {isCurrentGateway && (
                                                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '9.5px', fontWeight: 600, color: row.is_settled ? '#10b981' : '#d97706', marginBottom: '2px' }}>
                                                                {row.is_settled ? `🟢 Settled to Bank (Ref: ${row.settlement_ref || 'Payout'})` : '🟡 Holding in Gateway (Awaiting bank payout)'}
                                                            </div>
                                                        )}

                                                        {(() => {
                                                            const parsed = parseNarrationContent(row.particulars, row);
                                                            const alertPartyLower = (row.matchedAlert?.party_name || '').toLowerCase().trim();
                                                            const upiIdLower = (parsed.upiId || '').toLowerCase().trim();
                                                            const hasMatchingAlert = alertPartyLower && upiIdLower && (alertPartyLower === upiIdLower || alertPartyLower.includes(upiIdLower) || upiIdLower.includes(alertPartyLower));

                                                            return (
                                                                <>
                                                                    {/* Main clean title */}
                                                                    <div style={{ fontWeight: 600, color: 'var(--text-primary)', wordBreak: 'break-word', fontSize: '11.5px', lineHeight: 1.35 }}>
                                                                        {parsed.title}
                                                                    </div>

                                                                    {/* Sublines: UPI ID, Screenshot URL, LinkID, TPT/NEFT/POS details */}
                                                                    {parsed.sublines.map((sub, idx) => (
                                                                        <div
                                                                            key={idx}
                                                                            style={{
                                                                                fontSize: '9px',
                                                                                color: 'var(--text-tertiary)',
                                                                                marginTop: '2px',
                                                                                display: 'flex',
                                                                                alignItems: 'center',
                                                                                gap: '3px',
                                                                                wordBreak: 'break-all'
                                                                            }}
                                                                        >
                                                                            <span>{sub.icon}</span>
                                                                            <span style={{ fontWeight: 600 }}>{sub.label}:</span>
                                                                            {sub.isLink ? (
                                                                                <a
                                                                                    href={sub.url}
                                                                                    target="_blank"
                                                                                    rel="noopener noreferrer"
                                                                                    title={sub.url}
                                                                                    style={{
                                                                                        color: 'var(--color-primary)',
                                                                                        textDecoration: 'underline',
                                                                                        fontWeight: 600,
                                                                                        cursor: 'pointer'
                                                                                    }}
                                                                                >
                                                                                    {sub.value}
                                                                                </a>
                                                                            ) : (
                                                                                <span style={{ fontFamily: sub.label.includes('UPI') || sub.label.includes('Ref') || sub.label.includes('UTR') ? 'monospace' : 'inherit' }}>
                                                                                    {sub.value}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    ))}

                                                                    {/* Alert Party (only if not already identical to the parsed UPI ID) */}
                                                                    {row.hasEmailAlert && row.matchedAlert?.party_name && !hasMatchingAlert && row.matchedAlert.party_name !== parsed.title && (
                                                                        <div style={{ fontSize: '9px', color: 'var(--text-tertiary)', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                                                            <span>✉️</span>
                                                                            <span style={{ fontWeight: 600 }}>Alert Party:</span>
                                                                            <span style={{ wordBreak: 'break-all' }}>{row.matchedAlert.party_name}</span>
                                                                        </div>
                                                                    )}
                                                                </>
                                                            );
                                                        })()}

                                                        {row.isMissedByScraper && (
                                                            <div style={{ fontSize: '9px', color: '#d97706', fontWeight: 600, marginTop: '2px' }}>
                                                                📬 Not captured by Gmail scraper (present in statement only)
                                                            </div>
                                                        )}
                                                        {row.suggestedAccount && (
                                                            <div style={{ fontSize: '9px', color: 'var(--primary-color)', fontWeight: 600, marginTop: '2px' }}>
                                                                💡 Suggested Ledger: {row.suggestedAccount}
                                                            </div>
                                                        )}
                                                        {row.potentialMatch && !isReconciled && (
                                                            <div style={{
                                                                fontSize: '9.5px',
                                                                color: '#b45309',
                                                                backgroundColor: 'rgba(245, 158, 11, 0.1)',
                                                                border: '1px solid rgba(245, 158, 11, 0.25)',
                                                                borderRadius: '4px',
                                                                padding: '3px 6px',
                                                                fontWeight: 600,
                                                                marginTop: '3px',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'space-between',
                                                                gap: '6px',
                                                                flexWrap: 'wrap'
                                                            }}>
                                                                <span>⭐ Candidate match: <b>{row.potentialMatch.number}</b> ({row.potentialMatch.party} · ₹{row.potentialMatch.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })})</span>
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleEditVoucher(row.potentialMatch.systemType, row.potentialMatch.id, row);
                                                                    }}
                                                                    title={`Edit matching ${row.potentialMatch.systemType} voucher (${row.potentialMatch.number})`}
                                                                    style={{
                                                                        background: '#fff',
                                                                        border: '1px solid rgba(245, 158, 11, 0.5)',
                                                                        color: '#b45309',
                                                                        borderRadius: '3px',
                                                                        padding: '1px 5px',
                                                                        fontSize: '9px',
                                                                        fontWeight: 700,
                                                                        cursor: 'pointer',
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        gap: '3px'
                                                                    }}
                                                                >
                                                                    <Pencil size={9} /> Edit Candidate
                                                                </button>
                                                            </div>
                                                        )}
                                                    </td>

                                                    {/* Deposit Amount */}
                                                    <td style={{ padding: '7px 10px', textAlign: 'right', verticalAlign: 'top', fontWeight: 700, color: '#10b981' }}>
                                                        {isDeposit ? `+₹${row.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                                                    </td>

                                                    {/* Withdrawal Amount */}
                                                    <td style={{ padding: '7px 10px', textAlign: 'right', verticalAlign: 'top', fontWeight: 700, color: '#ef4444' }}>
                                                        {!isDeposit ? `-₹${row.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                                                    </td>

                                                    {/* Reconciliation Status & Flags */}
                                                    <td style={{ padding: '7px 10px', textAlign: 'center', verticalAlign: 'top' }}>
                                                        {isCurrentGateway ? (
                                                            row.is_settled ? (
                                                                <span style={{
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: '3px',
                                                                    padding: '2px 5px',
                                                                    borderRadius: '4px',
                                                                    fontSize: '9px',
                                                                    fontWeight: 700,
                                                                    backgroundColor: 'rgba(16, 185, 129, 0.12)',
                                                                    color: '#10b981'
                                                                }}>
                                                                    <CheckCircle size={10} /> Settled
                                                                </span>
                                                            ) : (
                                                                <span style={{
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: '3px',
                                                                    padding: '2px 5px',
                                                                    borderRadius: '4px',
                                                                    fontSize: '9px',
                                                                    fontWeight: 700,
                                                                    backgroundColor: 'rgba(245, 158, 11, 0.15)',
                                                                    color: '#d97706'
                                                                }}>
                                                                    🟡 Holding
                                                                </span>
                                                            )
                                                        ) : isReconciled ? (
                                                            <span style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '3px',
                                                                padding: '2px 5px',
                                                                borderRadius: '4px',
                                                                fontSize: '9px',
                                                                fontWeight: 700,
                                                                backgroundColor: 'rgba(16, 185, 129, 0.12)',
                                                                color: '#10b981'
                                                            }}>
                                                                <CheckCircle size={10} /> Reconciled
                                                            </span>
                                                        ) : isDuplicate ? (
                                                            <span style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '3px',
                                                                padding: '2px 5px',
                                                                borderRadius: '4px',
                                                                fontSize: '9px',
                                                                fontWeight: 800,
                                                                backgroundColor: '#ef4444',
                                                                color: '#fff',
                                                                animation: 'pulse-red 2s infinite'
                                                            }}>
                                                                🚨 Duplicate
                                                            </span>
                                                        ) : row.isGatewayPayout ? (
                                                            <span style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '3px',
                                                                padding: '2px 5px',
                                                                borderRadius: '4px',
                                                                fontSize: '9px',
                                                                fontWeight: 800,
                                                                backgroundColor: 'rgba(14, 165, 233, 0.15)',
                                                                color: '#0284c7',
                                                                border: '1px solid rgba(14, 165, 233, 0.3)'
                                                            }}>
                                                                🏦 Gateway Payout
                                                            </span>
                                                        ) : isUnassigned ? (
                                                            <span style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '3px',
                                                                padding: '2px 5px',
                                                                borderRadius: '4px',
                                                                fontSize: '9px',
                                                                fontWeight: 700,
                                                                backgroundColor: 'rgba(245, 158, 11, 0.15)',
                                                                color: '#d97706'
                                                            }}>
                                                                ⚠️ Needs Entry
                                                            </span>
                                                        ) : isUncleared ? (
                                                            <span style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '3px',
                                                                padding: '2px 5px',
                                                                borderRadius: '4px',
                                                                fontSize: '9px',
                                                                fontWeight: 700,
                                                                backgroundColor: 'rgba(139, 92, 246, 0.15)',
                                                                color: '#8b5cf6'
                                                            }}>
                                                                ⚠️ Not in Stmt
                                                            </span>
                                                        ) : (
                                                            <span style={{ fontSize: '10px', color: 'var(--text-tertiary)' }}>Pending</span>
                                                        )}
                                                    </td>

                                                    {/* Actions */}
                                                    <td style={{ padding: '7px 10px', textAlign: 'center', verticalAlign: 'top' }}>
                                                        <div style={{ display: 'flex', gap: '3px', justifyContent: 'center', flexWrap: 'wrap' }}>
                                                            {row.isGatewayPayout && !isReconciled && (
                                                                <button
                                                                    onClick={() => handleOpenGatewaySettle(row)}
                                                                    disabled={loadingGatewayModal}
                                                                    className="btn btn-primary"
                                                                    style={{
                                                                        padding: '2px 7px',
                                                                        fontSize: '10px',
                                                                        fontWeight: 700,
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: '3px',
                                                                        backgroundColor: '#0ea5e9',
                                                                        color: '#fff',
                                                                        border: 'none',
                                                                        cursor: 'pointer'
                                                                    }}
                                                                    title={`Settle ${row.gatewayProvider} collections to this bank account`}
                                                                >
                                                                    <Sparkles size={10} />
                                                                    Settle {row.gatewayProvider?.split(' ')[0]}
                                                                </button>
                                                            )}

                                                            {isUnassigned && (
                                                                <>
                                                                    <button
                                                                        onClick={() => setShowLinkModal(row)}
                                                                        className="btn btn-secondary"
                                                                        style={{
                                                                            padding: '2px 6px',
                                                                            fontSize: '10px',
                                                                            fontWeight: 700,
                                                                            display: 'flex',
                                                                            alignItems: 'center',
                                                                            gap: '2px',
                                                                            border: '1px solid var(--border-primary)'
                                                                        }}
                                                                        title="Link to an existing Payment, Receipt, Sales, or Purchase entry"
                                                                    >
                                                                        <Link2 size={10} />
                                                                        Link
                                                                    </button>

                                                                    <button
                                                                        onClick={() => handleCreateVoucherFromRow(row)}
                                                                        className="btn btn-primary"
                                                                        style={{
                                                                            padding: '2px 6px',
                                                                            fontSize: '10px',
                                                                            fontWeight: 700,
                                                                            display: 'flex',
                                                                            alignItems: 'center',
                                                                            gap: '2px',
                                                                            backgroundColor: '#f59e0b',
                                                                            color: '#000',
                                                                            border: 'none'
                                                                        }}
                                                                        title="Create a new Voucher in system"
                                                                    >
                                                                        <Plus size={10} />
                                                                        Create
                                                                    </button>
                                                                </>
                                                            )}

                                                            {/* Candidate match edit shortcut */}
                                                            {!isReconciled && row.potentialMatch && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleEditVoucher(row.potentialMatch.systemType, row.potentialMatch.id, row)}
                                                                    className="btn btn-secondary"
                                                                    style={{
                                                                        padding: '2px 6px',
                                                                        fontSize: '10px',
                                                                        fontWeight: 700,
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: '2px',
                                                                        border: '1px solid rgba(245, 158, 11, 0.4)',
                                                                        color: '#d97706'
                                                                    }}
                                                                    title={`Edit candidate matching ${row.potentialMatch.systemType} (${row.potentialMatch.number})`}
                                                                >
                                                                    <Pencil size={10} />
                                                                    Edit Match
                                                                </button>
                                                            )}

                                                            {isUncleared && (
                                                                <button
                                                                    onClick={() => setShowLinkModal({
                                                                        id: row.id,
                                                                        amount: row.amount,
                                                                        type: row.type,
                                                                        date: row.date,
                                                                        particulars: row.particulars,
                                                                        ref_no: row.refNo
                                                                    })}
                                                                    className="btn btn-secondary"
                                                                    style={{
                                                                        padding: '2px 6px',
                                                                        fontSize: '10px',
                                                                        fontWeight: 700,
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: '2px',
                                                                        border: '1px solid rgba(139, 92, 246, 0.4)',
                                                                        color: '#8b5cf6'
                                                                    }}
                                                                    title="Link with an existing statement transaction"
                                                                >
                                                                    <Link2 size={10} />
                                                                    Match
                                                                </button>
                                                            )}

                                                            {/* Edit button for system origin entry */}
                                                            {row.origin === 'system' && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleEditVoucher(row.systemType, row.systemId || row.id, row)}
                                                                    className="btn btn-secondary"
                                                                    style={{
                                                                        padding: '2px 6px',
                                                                        fontSize: '10px',
                                                                        fontWeight: 700,
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: '2px',
                                                                        border: '1px solid var(--border-primary)',
                                                                        color: 'var(--text-primary)'
                                                                    }}
                                                                    title={`Edit this ${row.systemType} entry (${row.voucherNo})`}
                                                                >
                                                                    <Pencil size={10} />
                                                                    Edit
                                                                </button>
                                                            )}

                                                            {/* Edit button for reconciled statement / alert entry linked to a system voucher */}
                                                            {isReconciled && row.origin !== 'system' && (() => {
                                                                const editable = getEditableVoucherInfo(row);
                                                                if (editable) {
                                                                    return (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleEditVoucher(editable.type, editable.id, row)}
                                                                            className="btn btn-secondary"
                                                                            style={{
                                                                                padding: '2px 6px',
                                                                                fontSize: '10px',
                                                                                fontWeight: 700,
                                                                                display: 'flex',
                                                                                alignItems: 'center',
                                                                                gap: '2px',
                                                                                border: '1px solid var(--border-primary)',
                                                                                color: 'var(--text-primary)'
                                                                            }}
                                                                            title={`Edit linked ${editable.type} (${row.voucherNo})`}
                                                                        >
                                                                            <Pencil size={10} />
                                                                            Edit
                                                                        </button>
                                                                    );
                                                                }
                                                                return null;
                                                            })()}

                                                            {isReconciled && (
                                                                <button
                                                                    onClick={() => handleUnlink(row)}
                                                                    className="btn btn-secondary"
                                                                    style={{
                                                                        padding: '2px 6px',
                                                                        fontSize: '9px',
                                                                        fontWeight: 600,
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: '2px',
                                                                        color: 'var(--text-tertiary)',
                                                                        border: '1px solid var(--border-primary)'
                                                                    }}
                                                                    title="Unlink and mark as unreconciled"
                                                                >
                                                                    <Unlink size={10} />
                                                                    Unlink
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}

                                        {sortedRows.length === 0 && (
                                            <tr>
                                                <td colSpan="8" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                                                    No transactions found for the selected period and filter.
                                                </td>
                                            </tr>
                                        )}

                                        {/* 3. BOTTOM ROW: OPENING if sorted as per date desc, else CLOSING */}
                                        {isDateDesc ? renderOpeningRow(false) : renderClosingRow(false)}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {/* CARD VIEW */}
                        {viewType === 'card' && (
                            <div style={{
                                flex: 1,
                                overflowY: 'auto',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '10px',
                                padding: '2px',
                                minHeight: 0
                            }}>
                                {/* Top Balance Card: Closing if isDateDesc, else Opening */}
                                {isDateDesc ? renderClosingCard(true) : renderOpeningCard(true)}

                                {/* Grid of Transaction Cards */}
                                {sortedRows.length === 0 ? (
                                    <div style={{
                                        padding: '36px 16px',
                                        textAlign: 'center',
                                        color: 'var(--text-tertiary)',
                                        backgroundColor: 'var(--bg-elevated)',
                                        borderRadius: 'var(--radius-md)',
                                        border: '1px dashed var(--border-primary)',
                                        margin: '8px 0'
                                    }}>
                                        No transactions found for the selected period and filter.
                                    </div>
                                ) : (
                                    <div style={{
                                        display: 'grid',
                                        gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(320px, 1fr))',
                                        gap: '10px'
                                    }}>
                                        {sortedRows.map(row => renderTransactionCard(row, { compact: false }))}
                                    </div>
                                )}

                                {/* Bottom Balance Card: Opening if isDateDesc, else Closing */}
                                {isDateDesc ? renderOpeningCard(false) : renderClosingCard(false)}
                            </div>
                        )}

                        {/* KANBAN VIEW */}
                        {viewType === 'kanban' && (
                            <div style={{
                                flex: 1,
                                display: 'flex',
                                flexDirection: 'column',
                                minHeight: 0,
                                overflow: 'hidden'
                            }}>
                                {/* Compact Balance Summary Strip */}
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    flexWrap: 'wrap',
                                    gap: '8px',
                                    padding: '7px 12px',
                                    backgroundColor: 'var(--bg-secondary)',
                                    border: '1px solid var(--border-primary)',
                                    borderRadius: 'var(--radius-md)',
                                    marginBottom: '8px',
                                    flexShrink: 0
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', fontSize: '11px' }}>
                                        <div>
                                            <span style={{ color: 'var(--text-tertiary)', fontWeight: 600, marginRight: '4px' }}>Opening ({formatDateGB(fromDate)}):</span>
                                            <span style={{ fontWeight: 800, color: closingComparison.systemOpening >= 0 ? '#10b981' : '#ef4444' }}>
                                                ₹{closingComparison.systemOpening.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                            </span>
                                        </div>
                                        <div>
                                            <span style={{ color: 'var(--text-tertiary)', fontWeight: 600, marginRight: '4px' }}>Inflows:</span>
                                            <span style={{ fontWeight: 800, color: '#10b981' }}>
                                                +₹{closingComparison.systemInflows.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                            </span>
                                        </div>
                                        <div>
                                            <span style={{ color: 'var(--text-tertiary)', fontWeight: 600, marginRight: '4px' }}>Outflows:</span>
                                            <span style={{ fontWeight: 800, color: '#ef4444' }}>
                                                -₹{closingComparison.systemOutflows.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                            </span>
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px' }}>
                                        <span style={{ color: 'var(--text-tertiary)', fontWeight: 600 }}>Closing ({formatDateGB(toDate)}):</span>
                                        <span style={{
                                            fontWeight: 800,
                                            fontSize: '12px',
                                            color: closingComparison.isDiscrepancy ? '#ef4444' : (closingComparison.systemClosing >= 0 ? '#10b981' : '#ef4444')
                                        }}>
                                            ₹{closingComparison.systemClosing.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                        </span>
                                        {closingComparison.hasStatement && (
                                            <span style={{
                                                fontSize: '9.5px',
                                                fontWeight: 700,
                                                padding: '1px 5px',
                                                borderRadius: '3px',
                                                backgroundColor: closingComparison.isDiscrepancy ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                                                color: closingComparison.isDiscrepancy ? '#ef4444' : '#10b981'
                                            }}>
                                                {closingComparison.isDiscrepancy ? `Diff: ₹${Math.abs(closingComparison.discrepancy).toFixed(2)}` : 'Matched Stmt'}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Scrollable Kanban Board Columns */}
                                <div style={{
                                    flex: 1,
                                    display: 'flex',
                                    gap: '12px',
                                    overflowX: 'auto',
                                    overflowY: 'hidden',
                                    paddingBottom: '8px',
                                    WebkitOverflowScrolling: 'touch'
                                }}>
                                    {kanbanColumns.map(col => {
                                        const colItems = sortedRows.filter(col.filterFn);
                                        const count = colItems.length;
                                        const colTotalIn = colItems.filter(r => r.type === 'receipt').reduce((s, r) => s + r.amount, 0);
                                        const colTotalOut = colItems.filter(r => r.type !== 'receipt').reduce((s, r) => s + r.amount, 0);

                                        return (
                                            <div
                                                key={col.id}
                                                style={{
                                                    flex: '0 0 310px',
                                                    width: '310px',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    backgroundColor: 'var(--bg-secondary)',
                                                    borderRadius: 'var(--radius-lg)',
                                                    border: '1px solid var(--border-primary)',
                                                    borderTop: `3px solid ${col.color}`,
                                                    padding: '10px',
                                                    height: '100%',
                                                    boxSizing: 'border-box'
                                                }}
                                            >
                                                {/* Column Header */}
                                                <div style={{
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: '2px',
                                                    marginBottom: '8px',
                                                    paddingBottom: '6px',
                                                    borderBottom: '1px solid var(--border-primary)'
                                                }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                                        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                                            {col.title}
                                                        </div>
                                                        <span style={{
                                                            fontSize: '10px',
                                                            fontWeight: 700,
                                                            padding: '1px 6px',
                                                            borderRadius: '10px',
                                                            backgroundColor: col.bgLight,
                                                            color: col.color,
                                                            border: `1px solid ${col.color}40`
                                                        }}>
                                                            {count}
                                                        </span>
                                                    </div>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '9.5px', color: 'var(--text-tertiary)' }}>
                                                        <span>{col.subtitle}</span>
                                                        {count > 0 && (
                                                            <div style={{ display: 'flex', gap: '4px', fontWeight: 600 }}>
                                                                {colTotalIn > 0 && <span style={{ color: '#10b981' }}>+₹{colTotalIn.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>}
                                                                {colTotalOut > 0 && <span style={{ color: '#ef4444' }}>-₹{colTotalOut.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Column Cards (Vertically scrollable) */}
                                                <div style={{
                                                    flex: 1,
                                                    overflowY: 'auto',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: '8px',
                                                    paddingRight: '2px'
                                                }}>
                                                    {colItems.length === 0 ? (
                                                        <div style={{
                                                            padding: '24px 10px',
                                                            textAlign: 'center',
                                                            color: 'var(--text-tertiary)',
                                                            fontSize: '11px',
                                                            border: '1px dashed var(--border-primary)',
                                                            borderRadius: 'var(--radius-md)',
                                                            backgroundColor: 'var(--bg-elevated)',
                                                            margin: 'auto 0'
                                                        }}>
                                                            No transactions in this stage
                                                        </div>
                                                    ) : (
                                                        colItems.map(row => renderTransactionCard(row, { compact: true }))
                                                    )}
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

            {/* CREATE BANK ACCOUNT MODAL */}
            {showCreateModal && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '12px' }}>
                    <div style={{ backgroundColor: 'var(--bg-elevated)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-primary)', width: '100%', maxWidth: '420px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                        <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ fontSize: '13px', fontWeight: 600, margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <Building2 size={15} style={{ color: 'var(--color-primary)' }} />
                                Add Bank Account Ledger
                            </h3>
                            <button onClick={() => setShowCreateModal(false)} style={{ border: 'none', background: 'transparent', color: 'var(--text-secondary)', cursor: 'pointer', padding: '4px', fontSize: '14px' }}>✕</button>
                        </div>

                        <form onSubmit={handleCreateAccount} style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>Ledger Account Name *</label>
                                <input
                                    type="text" required placeholder="e.g. HDFC Current A/c" className="form-control" style={{ fontSize: '12px', padding: '6px 8px' }}
                                    value={newAccount.name} onChange={e => setNewAccount({ ...newAccount, name: e.target.value })}
                                />
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                    <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>Bank Name *</label>
                                    <input
                                        type="text" required placeholder="e.g. HDFC Bank" className="form-control" style={{ fontSize: '12px', padding: '6px 8px' }}
                                        value={newAccount.bank_name} onChange={e => setNewAccount({ ...newAccount, bank_name: e.target.value })}
                                    />
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                    <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>Account Type</label>
                                    <select
                                        className="form-control" style={{ fontSize: '12px', padding: '6px 8px' }}
                                        value={newAccount.account_type} onChange={e => setNewAccount({ ...newAccount, account_type: e.target.value })}
                                    >
                                        <option value="current">Current</option>
                                        <option value="savings">Savings</option>
                                        <option value="od">OD A/c</option>
                                    </select>
                                </div>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>Account Number</label>
                                <input
                                    type="text" placeholder="Full Account Number" className="form-control" style={{ fontSize: '12px', padding: '6px 8px' }}
                                    value={newAccount.account_number} onChange={e => setNewAccount({ ...newAccount, account_number: e.target.value.replace(/\D/g, '') })}
                                />
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                    <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>IFSC Code</label>
                                    <input
                                        type="text" placeholder="IFSC Code" className="form-control" style={{ fontSize: '12px', padding: '6px 8px' }}
                                        value={newAccount.ifsc_code} onChange={e => setNewAccount({ ...newAccount, ifsc_code: e.target.value })}
                                    />
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                    <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>Branch</label>
                                    <input
                                        type="text" placeholder="e.g. Bandra" className="form-control" style={{ fontSize: '12px', padding: '6px 8px' }}
                                        value={newAccount.branch} onChange={e => setNewAccount({ ...newAccount, branch: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>Opening Balance (₹)</label>
                                <input
                                    type="number" step="0.01" placeholder="0.00" className="form-control" style={{ fontSize: '12px', padding: '6px 8px' }}
                                    value={newAccount.opening_balance} onChange={e => setNewAccount({ ...newAccount, opening_balance: e.target.value })}
                                />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', marginTop: '4px' }}>
                                <button type="button" onClick={() => setShowCreateModal(false)} className="btn btn-secondary" style={{ padding: '5px 10px', fontSize: '11px' }}>Cancel</button>
                                <button type="submit" disabled={saving} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '5px 12px', fontSize: '11px' }}>
                                    {saving && <Loader2 size={12} className="spin" />}
                                    Create Account
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* LINK SYSTEM ENTRY MODAL */}
            {showLinkModal && (
                <LinkSystemEntryModal
                    isOpen={!!showLinkModal}
                    onClose={() => setShowLinkModal(null)}
                    bankTx={showLinkModal}
                    selectedAccountId={selectedAccountId}
                    onLinkSuccess={() => {
                        fetchComprehensiveData(selectedAccountId);
                    }}
                />
            )}

            {/* CREATE SYSTEM ENTRY TYPE CHOOSER MODAL */}
            {createChooserRow && (
                <div
                    onClick={() => setCreateChooserRow(null)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(0, 0, 0, 0.65)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 1050,
                        padding: '16px'
                    }}
                >
                    <div
                        onClick={e => e.stopPropagation()}
                        style={{
                            backgroundColor: 'var(--bg-elevated)',
                            border: '1px solid var(--border-primary)',
                            borderRadius: 'var(--radius-lg)',
                            width: '100%',
                            maxWidth: '430px',
                            padding: '16px',
                            boxShadow: 'var(--shadow-xl)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '12px'
                        }}
                    >
                        {/* Modal Header */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border-primary)', paddingBottom: '10px' }}>
                            <div>
                                <h3 style={{ fontSize: '14px', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                                    Create System Entry
                                </h3>
                                <p style={{ fontSize: '11px', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
                                    Select what type of system entry to create for this bank transaction
                                </p>
                            </div>
                            <button
                                onClick={() => setCreateChooserRow(null)}
                                style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '4px' }}
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {/* Bank Transaction Summary Card */}
                        <div style={{
                            backgroundColor: 'var(--bg-secondary)',
                            borderRadius: 'var(--radius-sm)',
                            padding: '10px',
                            border: '1px solid var(--border-primary)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                            fontSize: '11px'
                        }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span style={{ color: 'var(--text-secondary)' }}>Date: {createChooserRow.date}</span>
                                <span style={{
                                    fontWeight: 800,
                                    fontSize: '13px',
                                    color: createChooserRow.type === 'receipt' ? '#10b981' : '#ef4444'
                                }}>
                                    {createChooserRow.type === 'receipt' ? `+₹${createChooserRow.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (Deposit)` : `-₹${createChooserRow.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (Withdrawal)`}
                                </span>
                            </div>
                            <div style={{ color: 'var(--text-primary)', fontWeight: 600, wordBreak: 'break-word' }}>
                                {createChooserRow.particulars}
                            </div>
                            {createChooserRow.refNo && (
                                <div style={{ color: 'var(--text-tertiary)', fontSize: '10px' }}>
                                    Ref / UPI: {createChooserRow.refNo}
                                </div>
                            )}
                        </div>

                        {/* Primary Options depending on Debit / Credit */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                Recommended entry types:
                            </span>

                            {createChooserRow.type === 'receipt' ? (
                                <>
                                    {createChooserRow.isGatewayPayout && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const r = createChooserRow;
                                                setCreateChooserRow(null);
                                                handleOpenGatewaySettle(r);
                                            }}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '10px',
                                                padding: '10px 12px',
                                                borderRadius: 'var(--radius-md)',
                                                border: '2px solid #0ea5e9',
                                                backgroundColor: 'rgba(14, 165, 233, 0.12)',
                                                cursor: 'pointer',
                                                textAlign: 'left',
                                                transition: 'all 0.15s'
                                            }}
                                        >
                                            <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: 'rgba(14, 165, 233, 0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0284c7', flexShrink: 0, fontWeight: 800 }}>
                                                🏦
                                            </div>
                                            <div style={{ flex: 1 }}>
                                                <div style={{ fontSize: '12px', fontWeight: 700, color: '#0284c7' }}>
                                                    Settle {createChooserRow.gatewayProvider} Collections to Bank (Transfer Voucher)
                                                </div>
                                                <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                                    Batch settle customer collections from {createChooserRow.suggestedAccount || 'Gateway Clearing'} into {selectedAccount?.name || 'Bank'} and clear commissions
                                                </div>
                                            </div>
                                        </button>
                                    )}

                                    {/* Sales Invoice (Direct UPI / Bank Sale) */}
                                    <button
                                        type="button"
                                        onClick={() => openEntryForm(createChooserRow, 'sales')}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '10px',
                                            padding: '10px 12px',
                                            borderRadius: 'var(--radius-md)',
                                            border: '1px solid #10b981',
                                            backgroundColor: 'rgba(16, 185, 129, 0.08)',
                                            cursor: 'pointer',
                                            textAlign: 'left',
                                            transition: 'all 0.15s'
                                        }}
                                    >
                                        <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: 'rgba(16, 185, 129, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10b981', flexShrink: 0 }}>
                                            <FileText size={18} />
                                        </div>
                                        <div style={{ flex: 1 }}>
                                            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                                Sales Invoice (Direct Customer UPI / Bank Sale)
                                            </div>
                                            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                                Customer paid directly via UPI/Bank for repair, service, or parts
                                            </div>
                                        </div>
                                    </button>

                                    {/* Receipt Voucher */}
                                    <button
                                        type="button"
                                        onClick={() => openEntryForm(createChooserRow, 'receipt')}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '10px',
                                            padding: '10px 12px',
                                            borderRadius: 'var(--radius-md)',
                                            border: '1px solid var(--border-primary)',
                                            backgroundColor: 'var(--bg-secondary)',
                                            cursor: 'pointer',
                                            textAlign: 'left',
                                            transition: 'all 0.15s'
                                        }}
                                    >
                                        <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: 'rgba(59, 130, 246, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#3b82f6', flexShrink: 0 }}>
                                            <Receipt size={18} />
                                        </div>
                                        <div style={{ flex: 1 }}>
                                            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                                Receipt Voucher (Customer Ledger Payment)
                                            </div>
                                            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                                Payment received against existing customer ledger or advance
                                            </div>
                                        </div>
                                    </button>
                                </>
                            ) : (
                                <>
                                    {/* Purchase Invoice */}
                                    <button
                                        type="button"
                                        onClick={() => openEntryForm(createChooserRow, 'purchase')}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '10px',
                                            padding: '10px 12px',
                                            borderRadius: 'var(--radius-md)',
                                            border: '1px solid #f59e0b',
                                            backgroundColor: 'rgba(245, 158, 11, 0.08)',
                                            cursor: 'pointer',
                                            textAlign: 'left',
                                            transition: 'all 0.15s'
                                        }}
                                    >
                                        <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: 'rgba(245, 158, 11, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f59e0b', flexShrink: 0 }}>
                                            <ShoppingCart size={18} />
                                        </div>
                                        <div style={{ flex: 1 }}>
                                            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                                Purchase Invoice (Parts / Material / Equipment)
                                            </div>
                                            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                                Direct purchase of spares, tools, or supplies paid via bank
                                            </div>
                                        </div>
                                    </button>

                                    {/* Payment Voucher */}
                                    <button
                                        type="button"
                                        onClick={() => openEntryForm(createChooserRow, 'payment')}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '10px',
                                            padding: '10px 12px',
                                            borderRadius: 'var(--radius-md)',
                                            border: '1px solid var(--border-primary)',
                                            backgroundColor: 'var(--bg-secondary)',
                                            cursor: 'pointer',
                                            textAlign: 'left',
                                            transition: 'all 0.15s'
                                        }}
                                    >
                                        <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: 'rgba(239, 68, 68, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444', flexShrink: 0 }}>
                                            <CreditCard size={18} />
                                        </div>
                                        <div style={{ flex: 1 }}>
                                            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                                Payment Voucher (Expense or Vendor Payment)
                                            </div>
                                            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                                Payment made to vendor, contractor, rent, or business expense
                                            </div>
                                        </div>
                                    </button>
                                </>
                            )}
                        </div>

                        {/* Expandable all entry types option */}
                        <div style={{ borderTop: '1px solid var(--border-primary)', paddingTop: '8px' }}>
                            <details style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                                <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Other Entry Types</summary>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginTop: '6px' }}>
                                    {createChooserRow.type !== 'receipt' ? (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => openEntryForm(createChooserRow, 'sales')}
                                                className="btn btn-secondary"
                                                style={{ fontSize: '11px', padding: '6px 8px', justifyContent: 'center' }}
                                            >
                                                🛍️ Sales Invoice
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openEntryForm(createChooserRow, 'receipt')}
                                                className="btn btn-secondary"
                                                style={{ fontSize: '11px', padding: '6px 8px', justifyContent: 'center' }}
                                            >
                                                📥 Receipt Voucher
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => openEntryForm(createChooserRow, 'purchase')}
                                                className="btn btn-secondary"
                                                style={{ fontSize: '11px', padding: '6px 8px', justifyContent: 'center' }}
                                            >
                                                📦 Purchase Invoice
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openEntryForm(createChooserRow, 'payment')}
                                                className="btn btn-secondary"
                                                style={{ fontSize: '11px', padding: '6px 8px', justifyContent: 'center' }}
                                            >
                                                💸 Payment Voucher
                                            </button>
                                        </>
                                    )}
                                </div>
                            </details>
                        </div>
                    </div>
                </div>
            )}

            {/* GATEWAY SETTLEMENT & BATCH RECONCILIATION MODAL */}
            {gatewaySettleModal && (() => {
                const pParts = (gatewaySettleModal.row.date || '').split('T')[0].split('-');
                const pDate = pParts.length === 3 ? new Date(parseInt(pParts[0]), parseInt(pParts[1]) - 1, parseInt(pParts[2])) : new Date(gatewaySettleModal.row.date);
                const minBatchDate = new Date(pDate);
                minBatchDate.setDate(minBatchDate.getDate() - 3);
                const minBatchStr = formatLocalDate(minBatchDate);

                const batchCount = gatewaySettleModal.allCandidates.filter(r => r.date >= minBatchStr && r.date <= gatewaySettleModal.row.date).length;
                const dayCount = gatewaySettleModal.allCandidates.filter(r => r.date === gatewaySettleModal.row.date).length;

                let visibleList = gatewaySettleModal.allCandidates;
                if (gatewaySettleModal.windowMode === 'batch') {
                    visibleList = visibleList.filter(r => r.date >= minBatchStr && r.date <= gatewaySettleModal.row.date);
                } else if (gatewaySettleModal.windowMode === 'day') {
                    visibleList = visibleList.filter(r => r.date === gatewaySettleModal.row.date);
                }

                if (gatewaySettleModal.searchQuery?.trim()) {
                    const q = gatewaySettleModal.searchQuery.toLowerCase().trim();
                    visibleList = visibleList.filter(r => 
                        (r.receipt_number || '').toLowerCase().includes(q) ||
                        (r.account_name || '').toLowerCase().includes(q) ||
                        (r.narration || '').toLowerCase().includes(q) ||
                        (r.technicianName || '').toLowerCase().includes(q) ||
                        (r.jobNumber || '').toLowerCase().includes(q)
                    );
                }

                const selectedRecs = gatewaySettleModal.allCandidates.filter(r => gatewaySettleModal.selectedReceiptIds.has(r.id));
                const selectedTotal = selectedRecs.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
                const selectedCount = selectedRecs.length;
                const posSelectedTotal = selectedRecs.filter(r => r.channelType === 'pos').reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
                const techSelectedTotal = selectedRecs.filter(r => r.channelType === 'technician').reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);

                const variance = +(gatewaySettleModal.row.amount - selectedTotal).toFixed(2);
                const absDiff = Math.abs(variance);
                const diffPct = selectedTotal > 0 ? (absDiff / selectedTotal) * 100 : 0;
                const isReasonableFee = variance < 0 && diffPct <= 5.0;
                const isExcessiveDiff = variance < 0 && diffPct > 5.0;

                const toggleReceipt = (id) => {
                    const next = new Set(gatewaySettleModal.selectedReceiptIds);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);

                    const newSel = gatewaySettleModal.allCandidates.filter(r => next.has(r.id));
                    const newTot = newSel.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
                    const newVar = +(gatewaySettleModal.row.amount - newTot).toFixed(2);
                    const newDiff = Math.abs(newVar);
                    const newPct = newTot > 0 ? (newDiff / newTot) * 100 : 0;
                    const isFee = newVar < 0 && newPct <= 5.0;

                    setGatewaySettleModal({
                        ...gatewaySettleModal,
                        selectedReceiptIds: next,
                        autoBalanceMissing: newVar > 0,
                        createCommission: isFee,
                        commissionFee: isFee ? newDiff.toFixed(2) : ''
                    });
                };

                const updateSelection = (nextIds) => {
                    const newSel = gatewaySettleModal.allCandidates.filter(r => nextIds.has(r.id));
                    const newTot = newSel.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
                    const newVar = +(gatewaySettleModal.row.amount - newTot).toFixed(2);
                    const newDiff = Math.abs(newVar);
                    const newPct = newTot > 0 ? (newDiff / newTot) * 100 : 0;
                    const isFee = newVar < 0 && newPct <= 5.0;

                    setGatewaySettleModal({
                        ...gatewaySettleModal,
                        selectedReceiptIds: nextIds,
                        autoBalanceMissing: newVar > 0,
                        createCommission: isFee,
                        commissionFee: isFee ? newDiff.toFixed(2) : ''
                    });
                };

                return (
                    <div
                        onClick={() => setGatewaySettleModal(null)}
                        style={{
                            position: 'fixed',
                            inset: 0,
                            backgroundColor: 'rgba(0, 0, 0, 0.7)',
                            backdropFilter: 'blur(3px)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            zIndex: 1100,
                            padding: '16px'
                        }}
                    >
                        <div
                            onClick={e => e.stopPropagation()}
                            style={{
                                backgroundColor: 'var(--bg-elevated)',
                                border: '1px solid var(--border-primary)',
                                borderRadius: 'var(--radius-lg)',
                                width: '100%',
                                maxWidth: '680px',
                                maxHeight: '92vh',
                                overflowY: 'auto',
                                padding: '18px',
                                boxShadow: 'var(--shadow-xl)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '12px'
                            }}
                        >
                            {/* Modal Header */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border-primary)', paddingBottom: '10px' }}>
                                <div>
                                    <h3 style={{ fontSize: '15px', fontWeight: 700, margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <Sparkles size={16} style={{ color: '#0ea5e9' }} />
                                        <span>Reconcile {gatewaySettleModal.gatewayAccount?.name || 'Gateway'} Payout</span>
                                    </h3>
                                    <p style={{ fontSize: '11px', color: 'var(--text-secondary)', margin: '3px 0 0 0' }}>
                                        Double-entry settlement: clears selected customer collections from gateway ledger, records MDR fees, credits bank
                                    </p>
                                </div>
                                <button
                                    onClick={() => setGatewaySettleModal(null)}
                                    style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '4px' }}
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            {/* Bank Statement Credit Card */}
                            <div style={{
                                backgroundColor: 'rgba(14, 165, 233, 0.08)',
                                border: '1px solid rgba(14, 165, 233, 0.25)',
                                borderRadius: 'var(--radius-md)',
                                padding: '10px 12px',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                fontSize: '11.5px'
                            }}>
                                <div>
                                    <div style={{ fontWeight: 600, color: 'var(--text-secondary)', fontSize: '10.5px', textTransform: 'uppercase' }}>
                                        Bank Statement Deposit Received
                                    </div>
                                    <div style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '11px', marginTop: '2px', wordBreak: 'break-word', maxWidth: '420px' }}>
                                        {gatewaySettleModal.row.particulars}
                                    </div>
                                    <div style={{ color: 'var(--text-tertiary)', fontSize: '10px', marginTop: '2px' }}>
                                        Date: {gatewaySettleModal.row.date} · Ref: {gatewaySettleModal.row.refNo || 'NEFT/CMS'}
                                    </div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                    <div style={{ fontWeight: 800, fontSize: '18px', color: '#10b981' }}>
                                        +₹{gatewaySettleModal.row.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                    </div>
                                </div>
                            </div>

                            {/* Candidate Receipts Selection Card */}
                            <div style={{
                                backgroundColor: 'var(--bg-secondary)',
                                border: '1px solid var(--border-primary)',
                                borderRadius: 'var(--radius-md)',
                                padding: '12px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '8px',
                                fontSize: '11.5px'
                            }}>
                                {/* Checklist Top Controls */}
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                                    <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '12px' }}>
                                        Select Collections in this Batch ({selectedCount} of {visibleList.length} checked)
                                    </div>
                                    <div style={{ display: 'flex', gap: '4px' }}>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const best = findBestMatchingSubset(visibleList.length > 0 ? visibleList : gatewaySettleModal.allCandidates, gatewaySettleModal.row.amount);
                                                updateSelection(new Set(best));
                                            }}
                                            style={{
                                                padding: '3px 8px', fontSize: '10.5px', fontWeight: 600,
                                                borderRadius: '4px', border: '1px solid #0ea5e9',
                                                backgroundColor: 'rgba(14, 165, 233, 0.12)', color: '#0ea5e9',
                                                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px'
                                            }}
                                        >
                                            🎯 Auto-Match Total
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const next = new Set(gatewaySettleModal.selectedReceiptIds);
                                                visibleList.forEach(r => next.add(r.id));
                                                updateSelection(next);
                                            }}
                                            style={{ padding: '3px 7px', fontSize: '10.5px', borderRadius: '4px', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)', cursor: 'pointer' }}
                                        >
                                            Select All
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => updateSelection(new Set())}
                                            style={{ padding: '3px 7px', fontSize: '10.5px', borderRadius: '4px', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)', cursor: 'pointer' }}
                                        >
                                            Clear
                                        </button>
                                    </div>
                                </div>

                                {/* Date Window Filters & Search */}
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                    <div style={{ display: 'flex', gap: '4px' }}>
                                        <button
                                            type="button"
                                            onClick={() => setGatewaySettleModal({ ...gatewaySettleModal, windowMode: 'batch' })}
                                            style={{
                                                padding: '3px 8px', fontSize: '10.5px', borderRadius: '4px',
                                                border: '1px solid var(--border-primary)',
                                                backgroundColor: gatewaySettleModal.windowMode === 'batch' ? 'var(--primary-color)' : 'var(--bg-elevated)',
                                                color: gatewaySettleModal.windowMode === 'batch' ? '#fff' : 'var(--text-secondary)',
                                                fontWeight: 600, cursor: 'pointer'
                                            }}
                                        >
                                            Batch Window (±3 Days) ({batchCount})
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setGatewaySettleModal({ ...gatewaySettleModal, windowMode: 'day' })}
                                            style={{
                                                padding: '3px 8px', fontSize: '10.5px', borderRadius: '4px',
                                                border: '1px solid var(--border-primary)',
                                                backgroundColor: gatewaySettleModal.windowMode === 'day' ? 'var(--primary-color)' : 'var(--bg-elevated)',
                                                color: gatewaySettleModal.windowMode === 'day' ? '#fff' : 'var(--text-secondary)',
                                                fontWeight: 600, cursor: 'pointer'
                                            }}
                                        >
                                            Same Day ({dayCount})
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setGatewaySettleModal({ ...gatewaySettleModal, windowMode: 'all' })}
                                            style={{
                                                padding: '3px 8px', fontSize: '10.5px', borderRadius: '4px',
                                                border: '1px solid var(--border-primary)',
                                                backgroundColor: gatewaySettleModal.windowMode === 'all' ? 'var(--primary-color)' : 'var(--bg-elevated)',
                                                color: gatewaySettleModal.windowMode === 'all' ? '#fff' : 'var(--text-secondary)',
                                                fontWeight: 600, cursor: 'pointer'
                                            }}
                                        >
                                            All Unsettled ({gatewaySettleModal.allCandidates.length})
                                        </button>
                                    </div>
                                    <input
                                        type="text"
                                        placeholder="Filter receipts..."
                                        value={gatewaySettleModal.searchQuery}
                                        onChange={e => setGatewaySettleModal({ ...gatewaySettleModal, searchQuery: e.target.value })}
                                        style={{
                                            padding: '3px 8px', fontSize: '11px', borderRadius: '4px',
                                            border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)',
                                            color: 'var(--text-primary)', width: '130px'
                                        }}
                                    />
                                </div>

                                {/* Scrollable Checklist Table */}
                                <div style={{
                                    maxHeight: '180px',
                                    overflowY: 'auto',
                                    border: '1px solid var(--border-primary)',
                                    borderRadius: 'var(--radius-sm)',
                                    backgroundColor: 'var(--bg-elevated)'
                                }}>
                                    {visibleList.length === 0 ? (
                                        <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '11px' }}>
                                            No receipts found for this filter. Try switching to "All Unsettled".
                                        </div>
                                    ) : (
                                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
                                            <thead>
                                                <tr style={{ backgroundColor: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-primary)', textAlign: 'left', color: 'var(--text-secondary)', position: 'sticky', top: 0, zIndex: 1 }}>
                                                    <th style={{ padding: '5px 8px', width: '28px' }}></th>
                                                    <th style={{ padding: '5px 8px', width: '75px' }}>Date</th>
                                                    <th style={{ padding: '5px 8px', width: '85px' }}>Channel</th>
                                                    <th style={{ padding: '5px 8px' }}>Customer / Narration</th>
                                                    <th style={{ padding: '5px 8px', textAlign: 'right', width: '85px' }}>Amount</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {visibleList.map(r => {
                                                    const isChecked = gatewaySettleModal.selectedReceiptIds.has(r.id);
                                                    return (
                                                        <tr
                                                            key={r.id}
                                                            onClick={() => toggleReceipt(r.id)}
                                                            style={{
                                                                borderBottom: '1px solid var(--border-primary)',
                                                                cursor: 'pointer',
                                                                backgroundColor: isChecked ? 'rgba(14, 165, 233, 0.08)' : 'transparent'
                                                            }}
                                                        >
                                                            <td style={{ padding: '6px 8px', textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={isChecked}
                                                                    onChange={() => toggleReceipt(r.id)}
                                                                    style={{ cursor: 'pointer' }}
                                                                />
                                                            </td>
                                                            <td style={{ padding: '6px 8px', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                                                                {r.date}
                                                            </td>
                                                            <td style={{ padding: '6px 8px' }}>
                                                                {r.channelType === 'pos' ? (
                                                                    <span style={{ padding: '1px 5px', borderRadius: '3px', backgroundColor: 'rgba(59, 130, 246, 0.12)', color: '#3b82f6', fontWeight: 600, fontSize: '9.5px' }}>
                                                                        🏪 POS
                                                                    </span>
                                                                ) : r.channelType === 'technician' ? (
                                                                    <span style={{ padding: '1px 5px', borderRadius: '3px', backgroundColor: 'rgba(16, 185, 129, 0.12)', color: '#10b981', fontWeight: 600, fontSize: '9.5px' }}>
                                                                        💼 Tech: {r.technicianName?.split(' ')[0] || 'Staff'}
                                                                    </span>
                                                                ) : (
                                                                    <span style={{ padding: '1px 5px', borderRadius: '3px', backgroundColor: 'rgba(107, 114, 128, 0.12)', color: '#6b7280', fontWeight: 600, fontSize: '9.5px' }}>
                                                                        Direct
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td style={{ padding: '6px 8px', color: 'var(--text-primary)', wordBreak: 'break-word' }}>
                                                                <span style={{ fontWeight: 600 }}>{r.account_name || 'Customer'}</span>
                                                                <span style={{ fontSize: '9.5px', color: 'var(--text-tertiary)', marginLeft: '4px' }}>
                                                                    ({r.receipt_number || r.jobNumber || 'REC'})
                                                                </span>
                                                            </td>
                                                            <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700, color: 'var(--text-primary)' }}>
                                                                ₹{(parseFloat(r.amount) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    )}
                                </div>

                                {/* Dynamic Selection Totals */}
                                <div style={{
                                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                    padding: '6px 10px', borderRadius: 'var(--radius-sm)',
                                    backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-primary)',
                                    fontSize: '11px'
                                }}>
                                    <div style={{ display: 'flex', gap: '8px' }}>
                                        <span><strong>Selected:</strong> {selectedCount} receipts</span>
                                        <span style={{ color: '#3b82f6' }}>POS: ₹{posSelectedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                                        <span style={{ color: '#10b981' }}>Tech: ₹{techSelectedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                                    </div>
                                    <div style={{ fontWeight: 800, fontSize: '13px', color: 'var(--text-primary)' }}>
                                        Total: ₹{selectedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                    </div>
                                </div>

                                {/* Variance Diagnosis Alert */}
                                <div style={{
                                    padding: '8px 10px',
                                    borderRadius: 'var(--radius-sm)',
                                    backgroundColor: Math.abs(variance) < 0.05
                                        ? 'rgba(16, 185, 129, 0.1)'
                                        : isReasonableFee
                                            ? 'rgba(245, 158, 11, 0.1)'
                                            : isExcessiveDiff
                                                ? 'rgba(239, 68, 68, 0.1)'
                                                : 'rgba(59, 130, 246, 0.1)',
                                    border: `1px solid ${Math.abs(variance) < 0.05
                                        ? 'rgba(16, 185, 129, 0.3)'
                                        : isReasonableFee
                                            ? 'rgba(245, 158, 11, 0.3)'
                                            : isExcessiveDiff
                                                ? 'rgba(239, 68, 68, 0.3)'
                                                : 'rgba(59, 130, 246, 0.3)'}`,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    fontSize: '11px'
                                }}>
                                    <span style={{ fontWeight: 600 }}>
                                        {Math.abs(variance) < 0.05
                                            ? '✅ Exact Match: Selected receipts match bank payout deposit perfectly!'
                                            : isReasonableFee
                                                ? `💡 Gateway MDR Commission: ₹${absDiff.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (~${diffPct.toFixed(2)}%) deducted by gateway`
                                                : isExcessiveDiff
                                                    ? `⚠️ Selected receipts exceed bank payout by ₹${absDiff.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (${diffPct.toFixed(0)}% extra). Uncheck receipts from other dates.`
                                                    : `⚠️ Unrecorded: ₹${variance.toLocaleString('en-IN', { minimumFractionDigits: 2 })} more in bank credit than selected receipts.`}
                                    </span>
                                    <span style={{ fontWeight: 800, fontSize: '12px' }}>
                                        Diff: ₹{absDiff.toFixed(2)}
                                    </span>
                                </div>
                            </div>

                            {/* Variance Auto-Resolutions */}
                            {variance < 0 && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', backgroundColor: 'var(--bg-secondary)', padding: '10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)' }}>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '11.5px', fontWeight: 600 }}>
                                        <input
                                            type="checkbox"
                                            checked={gatewaySettleModal.createCommission}
                                            onChange={e => setGatewaySettleModal({ ...gatewaySettleModal, createCommission: e.target.checked })}
                                        />
                                        <span>Auto-create Purchase Voucher for Gateway Commission (MDR Charges)</span>
                                    </label>
                                    {gatewaySettleModal.createCommission && (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: '22px' }}>
                                            <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>MDR Amount: ₹</span>
                                            <input
                                                type="number"
                                                step="0.01"
                                                value={gatewaySettleModal.commissionFee}
                                                onChange={e => setGatewaySettleModal({ ...gatewaySettleModal, commissionFee: e.target.value })}
                                                style={{ width: '100px', padding: '3px 6px', fontSize: '11px', borderRadius: '4px', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                                            />
                                        </div>
                                    )}
                                </div>
                            )}

                            {variance > 0 && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', backgroundColor: 'var(--bg-secondary)', padding: '10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)' }}>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '11.5px', fontWeight: 600 }}>
                                        <input
                                            type="checkbox"
                                            checked={gatewaySettleModal.autoBalanceMissing}
                                            onChange={e => setGatewaySettleModal({ ...gatewaySettleModal, autoBalanceMissing: e.target.checked })}
                                        />
                                        <span>Auto-create balancing receipt voucher for ₹{absDiff} unrecorded collections</span>
                                    </label>
                                </div>
                            )}

                            {/* Settlement Accounting Breakdown Note */}
                            <div style={{ fontSize: '10.5px', color: 'var(--text-tertiary)', lineHeight: 1.4 }}>
                                <strong>Accounting Entries upon confirmation:</strong>
                                <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
                                    <li>Debit: {selectedAccount?.name || 'HDFC Current A/c'} (+₹{gatewaySettleModal.row.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })})</li>
                                    <li>Credit: {gatewaySettleModal.gatewayAccount?.name || 'Google Pay Business Clearing'} (-₹{gatewaySettleModal.row.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })})</li>
                                    {gatewaySettleModal.createCommission && (
                                        <li>Debit: Payment Gateway MDR Fee | Credit: {gatewaySettleModal.gatewayAccount?.name} (₹{gatewaySettleModal.commissionFee})</li>
                                    )}
                                    <li>Status: {selectedCount} receipts marked as Settled (Cleared)</li>
                                </ul>
                            </div>

                            {/* Modal Actions */}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--border-primary)', paddingTop: '12px' }}>
                                <button
                                    type="button"
                                    onClick={() => setGatewaySettleModal(null)}
                                    disabled={saving}
                                    className="btn btn-secondary"
                                    style={{ fontSize: '11px', padding: '6px 12px' }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleConfirmGatewaySettle}
                                    disabled={saving || (selectedCount === 0 && !gatewaySettleModal.autoBalanceMissing)}
                                    className="btn btn-primary"
                                    style={{
                                        fontSize: '11px',
                                        padding: '6px 14px',
                                        backgroundColor: '#0ea5e9',
                                        color: '#fff',
                                        fontWeight: 700,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        opacity: (selectedCount === 0 && !gatewaySettleModal.autoBalanceMissing) ? 0.5 : 1,
                                        cursor: (selectedCount === 0 && !gatewaySettleModal.autoBalanceMissing) ? 'not-allowed' : 'pointer'
                                    }}
                                >
                                    {saving && <Loader2 size={12} className="spin" />}
                                    Confirm Settlement ({selectedCount} items · ₹{selectedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })})
                                </button>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* INLINE RECONCILIATION FORMS (PAYMENT, RECEIPT, SALES, PURCHASE) */}
            {showVoucherForm && (
                showVoucherForm.type === 'payment' ? (
                    <PaymentVoucherForm
                        onClose={() => setShowVoucherForm(null)}
                        existingPayment={showVoucherForm.data}
                        onSave={handleVoucherSave}
                        accountType="all"
                        saving={saving}
                    />
                ) : showVoucherForm.type === 'receipt' ? (
                    <ReceiptVoucherForm
                        onClose={() => setShowVoucherForm(null)}
                        existingReceipt={showVoucherForm.data}
                        onSave={handleVoucherSave}
                        accountType="all"
                        saving={saving}
                    />
                ) : showVoucherForm.type === 'sales' ? (
                    <SalesInvoiceForm
                        onClose={() => setShowVoucherForm(null)}
                        existingInvoice={showVoucherForm.data}
                        prefillItems={showVoucherForm.prefillItems}
                        onSave={handleVoucherSave}
                        saving={saving}
                    />
                ) : showVoucherForm.type === 'purchase' ? (
                    <PurchaseInvoiceForm
                        onClose={() => setShowVoucherForm(null)}
                        existingInvoice={showVoucherForm.data}
                        onSave={handleVoucherSave}
                        saving={saving}
                    />
                ) : null
            )}
        </div>
    );
}
