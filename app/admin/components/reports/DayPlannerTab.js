'use client'

import { useState, useEffect, useMemo, useCallback } from 'react';
import {
    ChevronLeft,
    ChevronRight,
    Plus,
    DollarSign,
    MapPin,
    CheckSquare,
    Clock,
    Search,
    Trash2,
    Edit2,
    Phone,
    Navigation,
    CalendarCheck,
    CheckCircle2,
    Circle,
    List,
    Grid,
    CalendarDays,
    X,
    Filter,
    Repeat,
    Building2,
    Wrench,
    ExternalLink,
    Landmark,
    Package,
    Receipt,
    ArrowUpRight,
    ArrowDownLeft,
    CalendarPlus,
    XCircle,
    Image as ImageIcon,
    Camera,
    Upload
} from 'lucide-react';
import DayPlanModal from './DayPlanModal';
import PaymentProofModal from './PaymentProofModal';
import PaidProofsAuditModal from './PaidProofsAuditModal';
import RentReceiptsModal from './RentReceiptsModal';
import ExtendRentalModal from './ExtendRentalModal';
import TerminationModal from './TerminationModal';
import { rentalsAPI } from '@/lib/adminAPI';
import { formatCurrency } from '@/lib/utils/accountingHelpers';

// Helper to format Date to 'YYYY-MM-DD'
function toDateStr(d) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// Helper to format short Indian currency for mobile day cards
function formatMobileAmount(num) {
    if (num == null || isNaN(num)) return '';
    const val = Math.abs(Number(num));
    if (val >= 10000000) {
        return '₹' + (val / 10000000).toFixed(val % 10000000 === 0 ? 0 : 1) + 'Cr';
    }
    if (val >= 100000) {
        return '₹' + (val / 100000).toFixed(val % 100000 === 0 ? 0 : 1) + 'L';
    }
    return '₹' + Math.round(val).toLocaleString('en-IN');
}

// Helper to compute visual styling for day-card activity badges (New Era style)
function getMiniCardProps(item) {
    const isCompleted = item.status === 'completed';
    const type = item.reminder_type || 'task';
    const direction = item.metadata?.direction || (type === 'payment' ? 'payable' : undefined);
    const isNewEra = Boolean(item.metadata?.is_newera || item.source === 'newera');
    const isRental = Boolean(item.metadata?.is_rental || item.source === 'rental' || item.source === 'rental_contract_end');
    const isContractEndCall = Boolean(item.metadata?.is_contract_end_call || item.source === 'rental_contract_end');

    if (isContractEndCall) {
        return {
            borderColor: isCompleted ? 'rgba(16, 185, 129, 0.45)' : 'rgba(245, 158, 11, 0.55)',
            bgColor: isCompleted ? 'rgba(16, 185, 129, 0.08)' : 'rgba(245, 158, 11, 0.14)',
            titleColor: isCompleted ? '#a7f3d0' : '#fcd34d',
            subColor: isCompleted ? 'rgba(255, 255, 255, 0.5)' : '#fef3c7',
            title: item.title || item.contact_name || 'Call CX - Contract End',
            sub: 'Action: Extend / Terminate',
            prefix: isCompleted ? '✓ ' : '📞 ',
            isNewEra: false,
            isRental: true,
            isContractEndCall: true
        };
    }

    if (type === 'payment') {
        if (direction === 'payable') {
            // Payment to make (Payable) - Red card when unpaid, green when paid (matching New Era)
            return {
                borderColor: isCompleted ? 'rgba(16, 185, 129, 0.45)' : 'rgba(239, 68, 68, 0.45)',
                bgColor: isCompleted ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.12)',
                titleColor: isCompleted ? '#6ee7b7' : '#fca5a5',
                subColor: isCompleted ? 'rgba(255, 255, 255, 0.6)' : '#ffffff',
                title: item.title || item.contact_name || 'Payment',
                sub: item.amount ? `₹${Math.round(Number(item.amount)).toLocaleString('en-IN')}` : undefined,
                prefix: isCompleted ? '✓ ' : '',
                isNewEra,
                isRental: false
            };
        } else {
            // Payment to collect (Receivable) - Green card, or purple accent for rentals
            return {
                borderColor: isRental
                    ? (isCompleted ? 'rgba(16, 185, 129, 0.45)' : 'rgba(139, 92, 246, 0.45)')
                    : 'rgba(16, 185, 129, 0.45)',
                bgColor: isRental
                    ? (isCompleted ? 'rgba(16, 185, 129, 0.08)' : 'rgba(139, 92, 246, 0.12)')
                    : (isCompleted ? 'rgba(16, 185, 129, 0.05)' : 'rgba(16, 185, 129, 0.12)'),
                titleColor: isRental
                    ? (isCompleted ? '#a7f3d0' : '#c4b5fd')
                    : (isCompleted ? 'rgba(16, 185, 129, 0.6)' : '#6ee7b7'),
                subColor: isCompleted ? 'rgba(255, 255, 255, 0.5)' : '#ffffff',
                title: item.title || item.contact_name || 'Rent',
                sub: item.amount ? `+₹${Math.round(Number(item.amount)).toLocaleString('en-IN')}` : undefined,
                prefix: isCompleted ? '✓ ' : (isRental ? '🏢 ' : '+'),
                isNewEra: false,
                isRental
            };
        }
    } else if (type === 'visit') {
        // Visit - Purple card
        const techOrLoc = item.metadata?.assigned_to || item.location || item.contact_name || item.due_time;
        return {
            borderColor: 'rgba(139, 92, 246, 0.45)',
            bgColor: isCompleted ? 'rgba(139, 92, 246, 0.05)' : 'rgba(139, 92, 246, 0.12)',
            titleColor: isCompleted ? 'rgba(139, 92, 246, 0.6)' : '#c4b5fd',
            subColor: isCompleted ? 'rgba(255, 255, 255, 0.5)' : '#ddd6fe',
            title: item.title || item.contact_name || 'Site Visit',
            sub: techOrLoc,
            prefix: isCompleted ? '✓ ' : '📍 ',
            isNewEra: false
        };
    } else {
        // Task / General - Blue card
        return {
            borderColor: 'rgba(59, 130, 246, 0.45)',
            bgColor: isCompleted ? 'rgba(59, 130, 246, 0.05)' : 'rgba(59, 130, 246, 0.12)',
            titleColor: isCompleted ? 'rgba(59, 130, 246, 0.6)' : '#93c5fd',
            subColor: isCompleted ? 'rgba(255, 255, 255, 0.5)' : '#bfdbfe',
            title: item.title || 'Task',
            sub: item.due_time || (item.priority && item.priority !== 'medium' ? `${item.priority.toUpperCase()}` : undefined),
            prefix: isCompleted ? '✓ ' : '☑ ',
            isNewEra: false
        };
    }
}

export default function DayPlannerTab() {
    // Current date reference
    const todayStr = useMemo(() => toDateStr(new Date()), []);

    // Current navigation month/year
    const [currentDate, setCurrentDate] = useState(new Date());
    const [selectedDate, setSelectedDate] = useState(todayStr);

    // View mode: 'month' | 'agenda'
    const [viewMode, setViewMode] = useState('month');

    // Data state
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Filter & Search states
    const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'payable' | 'receivable' | 'rental' | 'visit' | 'task'
    const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'pending' | 'completed'
    const [searchQuery, setSearchQuery] = useState('');
    const [showSearch, setShowSearch] = useState(false);

    // Modal state
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalInitialDate, setModalInitialDate] = useState(todayStr);
    const [editingItem, setEditingItem] = useState(null);
    const [selectedRentalForReceipts, setSelectedRentalForReceipts] = useState(null);
    const [selectedRentalForExtend, setSelectedRentalForExtend] = useState(null);
    const [selectedRentalForTerminate, setSelectedRentalForTerminate] = useState(null);
    const [proofModalState, setProofModalState] = useState({ isOpen: false, item: null, mode: 'mark_paid', onAfterSave: null });
    const [showAuditModal, setShowAuditModal] = useState(false);
    const [missingProofCount, setMissingProofCount] = useState(0);

    // Fetch count of historical already-paid entries still missing screenshots
    const fetchMissingProofCount = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/planner?mode=paid_audit');
            const data = await res.json();
            if (res.ok && data.success) {
                setMissingProofCount(data.missingCount || 0);
            }
        } catch (err) {
            console.warn('Could not fetch missing proof count:', err);
        }
    }, []);

    // Fetch planner items for visible date window
    const fetchItems = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);

            // Fetch a 3-month window around currentDate
            const year = currentDate.getFullYear();
            const month = currentDate.getMonth();

            const startWindow = new Date(year, month - 1, 1);
            const endWindow = new Date(year, month + 2, 0);

            const startStr = toDateStr(startWindow);
            const endStr = toDateStr(endWindow);

            const res = await fetch(`/api/admin/planner?start_date=${startStr}&end_date=${endStr}`);
            const data = await res.json();

            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Failed to load planner data');
            }

            setItems(data.data || []);
        } catch (err) {
            console.error('Error fetching planner items:', err);
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, [currentDate]);

    useEffect(() => {
        fetchItems();
    }, [fetchItems]);

    useEffect(() => {
        fetchMissingProofCount();
    }, [fetchMissingProofCount]);

    // Navigation handlers
    const handlePrevMonth = () => {
        setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
    };

    const handleNextMonth = () => {
        setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
    };

    const handleToday = () => {
        const now = new Date();
        setCurrentDate(now);
        setSelectedDate(toDateStr(now));
    };

    // Open modal to add plan on a specific day
    const handleOpenAdd = (dateStr) => {
        setEditingItem(null);
        setModalInitialDate(dateStr || selectedDate || todayStr);
        setIsModalOpen(true);
    };

    const handleOpenEdit = (item) => {
        setEditingItem(item);
        setIsModalOpen(true);
    };

    // Open Payment Settlement / Proof modal directly (for marking paid or uploading proof for already-paid items)
    const handleOpenProofModal = (item, onAfterSave = null) => {
        setProofModalState({
            isOpen: true,
            item,
            mode: item.status === 'completed' ? 'edit_proof' : 'mark_paid',
            onAfterSave
        });
    };

    // Persist payment proof, description, and adjusted amount
    const handleSavePaymentProof = async (payload) => {
        const res = await fetch('/api/admin/planner', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await res.json();
        if (!res.ok || !result.success) {
            throw new Error(result.error || 'Failed to save payment details');
        }
        await Promise.all([fetchItems(), fetchMissingProofCount()]);
        if (typeof proofModalState.onAfterSave === 'function') {
            await proofModalState.onAfterSave();
        }
    };

    // Save item (Create or Update)
    const handleSavePlan = async (payload) => {
        const isEdit = !!payload.id;
        const res = await fetch('/api/admin/planner', {
            method: isEdit ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await res.json();
        if (!res.ok || !result.success) {
            throw new Error(result.error || 'Failed to save plan');
        }

        // Refresh items
        fetchItems();
        fetchMissingProofCount();
    };

    // Save rental receipts from RentReceiptsModal
    const handleSaveRentReceipts = async (paymentData) => {
        try {
            setLoading(true);
            await rentalsAPI.updateActive(paymentData.rentalId, {
                rent_receipts: paymentData.rent_receipts,
                deposit_receipt_id: paymentData.deposit_receipt_id,
                rents_paid: paymentData.rents_paid,
                rents_remaining: paymentData.rents_remaining,
                next_rent_due_date: paymentData.next_rent_due_date || null
            });

            await Promise.all([fetchItems(), fetchMissingProofCount()]);
            setSelectedRentalForReceipts(null);
        } catch (err) {
            console.error('Failed to link rental receipts:', err);
            alert('Failed to save receipt linkages: ' + (err.message || err));
        } finally {
            setLoading(false);
        }
    };

    // Toggle complete status (Payment items open PaymentProofModal for screenshot + description + amount adjustment)
    const handleToggleComplete = async (item, e) => {
        if (e) e.stopPropagation();

        if (item.reminder_type === 'payment') {
            handleOpenProofModal(item);
            return;
        }

        const nextStatus = item.status === 'completed' ? 'pending' : 'completed';

        // Optimistic update for non-payment items (tasks, visits, calls)
        setItems(prev => prev.map(it => it.id === item.id ? { ...it, status: nextStatus } : it));

        try {
            const res = await fetch('/api/admin/planner', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: item.id, status: nextStatus })
            });
            const result = await res.json();
            if (!res.ok || !result.success) {
                throw new Error(result.error || 'Failed to toggle status');
            }
        } catch (err) {
            console.error('Error toggling status:', err);
            // Revert
            fetchItems();
        }
    };

    // Delete item
    const handleDeleteItem = async (itemId, e) => {
        if (e) e.stopPropagation();
        if (!window.confirm('Are you sure you want to remove this scheduled item?')) return;

        // Optimistic delete
        setItems(prev => prev.filter(it => it.id !== itemId));

        try {
            const res = await fetch(`/api/admin/planner?id=${itemId}`, {
                method: 'DELETE'
            });
            const result = await res.json();
            if (!res.ok || !result.success) {
                throw new Error(result.error || 'Failed to delete item');
            }
        } catch (err) {
            console.error('Error deleting item:', err);
            fetchItems();
        }
    };

    // Filtered items based on search, type, and status
    const filteredItems = useMemo(() => {
        return items.filter(item => {
            const isRental = Boolean(item.metadata?.is_rental || item.source === 'rental' || item.source === 'rental_contract_end');
            const isReceivable = (item.metadata?.direction === 'receivable' || (isRental && item.reminder_type === 'payment'));
            const isPayable = (item.reminder_type === 'payment' || item.source === 'newera') && !isReceivable;

            if (typeFilter === 'payable' || typeFilter === 'payment') {
                if (!isPayable) return false;
            } else if (typeFilter === 'receivable') {
                if (!isReceivable) return false;
            } else if (typeFilter === 'rental') {
                if (!isRental) return false;
            } else if (typeFilter === 'visit') {
                if (item.reminder_type !== 'visit') return false;
            } else if (typeFilter === 'task') {
                if (item.reminder_type !== 'task' && item.reminder_type !== 'general') return false;
            }

            if (statusFilter !== 'all' && item.status !== statusFilter) return false;

            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase();
                const matchTitle = item.title?.toLowerCase().includes(q);
                const matchContact = item.contact_name?.toLowerCase().includes(q);
                const matchLocation = item.location?.toLowerCase().includes(q);
                const matchDesc = item.description?.toLowerCase().includes(q);
                if (!matchTitle && !matchContact && !matchLocation && !matchDesc) return false;
            }

            return true;
        });
    }, [items, typeFilter, statusFilter, searchQuery]);

    // Items grouped by due_date
    const itemsByDate = useMemo(() => {
        const map = {};
        for (const item of filteredItems) {
            const d = item.due_date;
            if (!map[d]) map[d] = [];
            map[d].push(item);
        }
        return map;
    }, [filteredItems]);

    // Selected day's items
    const selectedDateItems = useMemo(() => {
        return itemsByDate[selectedDate] || [];
    }, [itemsByDate, selectedDate]);

    // Selected day's totals separated by payables and receivables
    const selectedDateTotals = useMemo(() => {
        let payable = 0;
        let receivable = 0;
        for (const it of selectedDateItems) {
            const amt = Math.abs(Number(it.amount) || 0);
            if (!amt) continue;
            const isRental = Boolean(it.metadata?.is_rental || it.source === 'rental' || it.source === 'rental_contract_end');
            const isRec = it.metadata?.direction === 'receivable' || (isRental && it.reminder_type === 'payment');
            if (isRec) {
                receivable += amt;
            } else if (it.reminder_type === 'payment' || it.source === 'newera') {
                payable += amt;
            }
        }
        return { payable, receivable };
    }, [selectedDateItems]);

    // Counts & amount totals for filter pills (scoped to currently viewed month)
    const counts = useMemo(() => {
        let payables = 0;
        let payableAmount = 0;
        let receivables = 0;
        let receivableAmount = 0;
        let rentals = 0;
        let rentalAmount = 0;
        let visits = 0;
        let tasks = 0;
        let all = 0;

        const year = currentDate.getFullYear();
        const month = currentDate.getMonth() + 1;
        const currentMonthPrefix = `${year}-${String(month).padStart(2, '0')}`;

        for (const it of items) {
            // Only count items that fall in the currently viewed month
            if (!it.due_date || !it.due_date.startsWith(currentMonthPrefix)) continue;

            if (statusFilter !== 'all' && it.status !== statusFilter) continue;
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase();
                const matchTitle = it.title?.toLowerCase().includes(q);
                const matchContact = it.contact_name?.toLowerCase().includes(q);
                const matchLocation = it.location?.toLowerCase().includes(q);
                const matchDesc = it.description?.toLowerCase().includes(q);
                if (!matchTitle && !matchContact && !matchLocation && !matchDesc) continue;
            }

            all++;

            const isRental = Boolean(it.metadata?.is_rental || it.source === 'rental' || it.source === 'rental_contract_end');
            const isPaymentType = it.reminder_type === 'payment' || it.source === 'newera' || (isRental && it.reminder_type === 'payment');
            const isRec = (it.metadata?.direction === 'receivable' || (isRental && it.reminder_type === 'payment')) && isPaymentType;
            const isPay = isPaymentType && !isRec;
            const amt = Math.abs(Number(it.amount) || 0);

            if (isPay) {
                payables++;
                if (amt) payableAmount += amt;
            }
            if (isRec) {
                receivables++;
                if (amt) receivableAmount += amt;
            }
            if (isRental) {
                rentals++;
                if (amt) rentalAmount += amt;
            }
            if (it.reminder_type === 'visit') {
                visits++;
            } else if (it.reminder_type === 'task' || it.reminder_type === 'general') {
                tasks++;
            }
        }
        return {
            all,
            payables,
            payableAmount,
            receivables,
            receivableAmount,
            rentals,
            rentalAmount,
            visits,
            tasks,
            // Backwards compatibility alias
            payments: payables,
            paymentAmount: payableAmount
        };
    }, [items, currentDate, statusFilter, searchQuery]);

    // Agenda dates within the currently viewed month
    const agendaDates = useMemo(() => {
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth() + 1;
        const currentMonthPrefix = `${year}-${String(month).padStart(2, '0')}`;
        return Object.keys(itemsByDate).filter(d => d.startsWith(currentMonthPrefix)).sort();
    }, [itemsByDate, currentDate]);

    // Calendar grid computation (matches New Era Sunday-first format with empty cards)
    const calendarDays = useMemo(() => {
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth();

        // First day of month (0 = Sun, 1 = Mon ... 6 = Sat)
        const firstDayOfMonth = new Date(year, month, 1);
        const lastDayOfMonth = new Date(year, month + 1, 0);

        // Sunday is 0, Monday is 1 ... Saturday is 6
        const startDayIndex = firstDayOfMonth.getDay();

        const days = [];

        // Previous month padding (empty cells)
        for (let i = 0; i < startDayIndex; i++) {
            days.push(null);
        }

        // Current month days
        for (let i = 1; i <= lastDayOfMonth.getDate(); i++) {
            const d = new Date(year, month, i);
            days.push({
                date: d,
                dateStr: toDateStr(d),
                isCurrentMonth: true,
                dayNumber: i
            });
        }

        // Next month padding to fill grid to multiple of 7
        const remaining = 7 - (days.length % 7);
        if (remaining < 7) {
            for (let i = 0; i < remaining; i++) {
                days.push(null);
            }
        }

        return days;
    }, [currentDate]);

    // Format header title (e.g., September 2026)
    const monthYearTitle = currentDate.toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric'
    });

    // Format full header title (e.g., October 2026)
    const monthYearLongTitle = currentDate.toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric'
    });

    // Format human readable selected date
    const selectedDateHeader = useMemo(() => {
        if (!selectedDate) return '';
        const d = new Date(selectedDate + 'T00:00:00');
        const isToday = selectedDate === todayStr;
        const formatted = d.toLocaleDateString('en-US', {
            weekday: 'short',
            day: 'numeric',
            month: 'short'
        });
        return isToday ? `Today • ${formatted}` : formatted;
    }, [selectedDate, todayStr]);

    return (
        <div className="planner-container">
            <style jsx>{`
                .planner-container {
                    display: flex;
                    flex-direction: column;
                    gap: 12px;
                    padding: 10px;
                    max-width: 100%;
                    box-sizing: border-box;
                }
                .planner-header-bar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    background: var(--bg-elevated);
                    border: 1px solid var(--border-primary);
                    border-radius: 12px;
                    padding: 8px 12px;
                    gap: 8px;
                    flex-wrap: wrap;
                }
                .month-nav {
                    display: flex;
                    align-items: center;
                    gap: 4px;
                }
                .month-title {
                    font-size: 15px;
                    font-weight: 700;
                    min-width: 120px;
                    text-align: center;
                    color: var(--text-primary);
                }
                .nav-btn {
                    padding: 6px;
                    border-radius: 6px;
                    border: 1px solid var(--border-primary);
                    background: var(--bg-secondary);
                    color: var(--text-primary);
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .nav-btn:hover {
                    background: var(--bg-hover);
                }
                .today-btn {
                    padding: 4px 10px;
                    font-size: 11px;
                    font-weight: 600;
                    border-radius: 6px;
                    border: 1px solid var(--border-primary);
                    background: var(--bg-secondary);
                    color: var(--text-primary);
                    cursor: pointer;
                }
                .view-toggle {
                    display: flex;
                    background: var(--bg-secondary);
                    border: 1px solid var(--border-primary);
                    border-radius: 8px;
                    padding: 2px;
                }
                .toggle-btn {
                    padding: 5px 10px;
                    font-size: 12px;
                    font-weight: 600;
                    border: none;
                    border-radius: 6px;
                    cursor: pointer;
                    background: transparent;
                    color: var(--text-secondary);
                    display: flex;
                    align-items: center;
                    gap: 4px;
                }
                .toggle-btn.active {
                    background: var(--bg-elevated);
                    color: var(--color-primary);
                    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
                }
                .add-action-btn {
                    padding: 7px 12px;
                    font-size: 12px;
                    font-weight: 600;
                    border-radius: 8px;
                    border: none;
                    background: #6366f1;
                    color: #ffffff;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 4px;
                    margin-left: auto;
                }
                .filter-pills-bar {
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    overflow-x: auto;
                    padding-bottom: 2px;
                    -webkit-overflow-scrolling: touch;
                }
                .filter-pills-bar::-webkit-scrollbar {
                    display: none;
                }
                .pill {
                    padding: 5px 10px;
                    border-radius: 20px;
                    font-size: 11px;
                    font-weight: 600;
                    border: 1px solid var(--border-primary);
                    background: var(--bg-secondary);
                    color: var(--text-secondary);
                    cursor: pointer;
                    white-space: nowrap;
                    display: flex;
                    align-items: center;
                    gap: 4px;
                    flex-shrink: 0;
                }
                .pill.active {
                    background: var(--color-primary);
                    border-color: var(--color-primary);
                    color: #ffffff;
                }
                .search-input-mobile {
                    width: 100%;
                    padding: 7px 10px 7px 30px;
                    font-size: 12px;
                    border-radius: 8px;
                    border: 1px solid var(--border-primary);
                    background: var(--bg-secondary);
                    color: var(--text-primary);
                    box-sizing: border-box;
                }
                .calendar-card {
                    background: var(--bg-elevated);
                    border: 1px solid var(--border-primary);
                    border-radius: 12px;
                    overflow: hidden;
                    width: 100%;
                    box-sizing: border-box;
                    padding: 12px;
                }
                .calendar-card-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding: 2px 4px 10px;
                    border-bottom: 1px solid var(--border-primary);
                    margin-bottom: 8px;
                }
                .calendar-nav-title {
                    font-size: 16px;
                    font-weight: 700;
                    color: var(--text-primary);
                    margin: 0;
                }
                .calendar-sub-hint {
                    font-size: 11px;
                    color: var(--text-secondary);
                }
                .weekdays-header {
                    display: grid;
                    grid-template-columns: repeat(7, minmax(0, 1fr));
                    gap: 6px;
                    text-align: center;
                    padding: 4px 0 8px;
                    font-size: 11px;
                    font-weight: 700;
                    color: #94a3b8;
                    text-transform: uppercase;
                    letter-spacing: 0.04em;
                }
                .calendar-grid {
                    display: grid;
                    grid-template-columns: repeat(7, minmax(0, 1fr));
                    gap: 6px;
                    width: 100%;
                    box-sizing: border-box;
                }
                .empty-day-cell {
                    background: rgba(255, 255, 255, 0.01);
                    min-height: 95px;
                    border-radius: 8px;
                    border: 1px dashed rgba(255, 255, 255, 0.04);
                    box-sizing: border-box;
                }
                .day-cell {
                    background: rgba(15, 23, 42, 0.35);
                    border: 1px solid rgba(255, 255, 255, 0.06);
                    border-radius: 8px;
                    min-height: 95px;
                    padding: 6px;
                    display: flex;
                    flex-direction: column;
                    justify-content: flex-start;
                    gap: 4px;
                    cursor: pointer;
                    user-select: none;
                    transition: all 0.15s ease;
                    box-sizing: border-box;
                    overflow: hidden;
                    position: relative;
                }
                .day-cell:hover {
                    background: rgba(255, 255, 255, 0.04);
                    border-color: rgba(255, 255, 255, 0.12);
                }
                .day-cell.selected {
                    border-color: #6366f1 !important;
                    background: rgba(99, 102, 241, 0.12) !important;
                    box-shadow: 0 0 0 1px #6366f1, 0 4px 14px rgba(99, 102, 241, 0.18);
                }
                .day-cell.today {
                    border-color: rgba(99, 102, 241, 0.4);
                }
                .day-cell-top {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    width: 100%;
                }
                .day-num-label {
                    font-size: 13px;
                    font-weight: 700;
                    color: #f8fafc;
                }
                .day-num-label.today {
                    color: #818cf8;
                    font-weight: 800;
                }
                .day-num-label.selected {
                    color: #ffffff;
                    font-weight: 800;
                }
                .day-item-count {
                    font-size: 9px;
                    font-weight: 800;
                    color: #94a3b8;
                    background: rgba(255, 255, 255, 0.08);
                    padding: 1px 4px;
                    border-radius: 10px;
                }
                .day-content {
                    display: flex;
                    flex-direction: column;
                    gap: 3px;
                    overflow-y: auto;
                    max-height: 140px;
                    width: 100%;
                    scrollbar-width: thin;
                }
                .mini-activity-card {
                    padding: 3px 5px;
                    border-radius: 4px;
                    border: 1px solid;
                    display: block;
                    text-align: left;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    min-width: 0;
                    max-width: 100%;
                    box-sizing: border-box;
                    transition: transform 0.1s;
                }
                .mini-card-title {
                    font-size: 10.5px;
                    font-weight: 800;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                    line-height: 1.2;
                }
                .mini-card-sub {
                    font-size: 9.5px;
                    font-weight: 600;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                    opacity: 0.9;
                    margin-top: 1px;
                }
                .mini-more-pill {
                    font-size: 9px;
                    font-weight: 700;
                    color: #94a3b8;
                    background: rgba(255, 255, 255, 0.06);
                    border-radius: 3px;
                    padding: 1px 4px;
                    text-align: center;
                    margin-top: 1px;
                }
                .mobile-dot-container {
                    display: none;
                }
                .mobile-dot {
                    width: 5px;
                    height: 5px;
                    border-radius: 50%;
                }
                .dot-payment { background: #10b981; }
                .dot-payable { background: #ef4444; }
                .dot-visit { background: #8b5cf6; }
                .dot-task { background: #3b82f6; }
                .schedule-card {
                    background: var(--bg-elevated);
                    border: 1px solid var(--border-primary);
                    border-radius: 12px;
                    padding: 14px;
                    display: flex;
                    flex-direction: column;
                    gap: 12px;
                    width: 100%;
                    box-sizing: border-box;
                }
                .schedule-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    border-bottom: 1px solid var(--border-primary);
                    padding-bottom: 10px;
                }
                .schedule-title {
                    font-size: 15px;
                    font-weight: 700;
                    margin: 0;
                    color: var(--text-primary);
                }
                .schedule-count {
                    font-size: 11px;
                    color: var(--text-secondary);
                }
                .activity-list {
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                }
                .planner-main-content {
                    display: flex;
                    flex-direction: column;
                    gap: 16px;
                    width: 100%;
                }

                .mobile-day-amounts {
                    display: none;
                }

                /* Mobile Viewport */
                @media (max-width: 640px) {
                    .calendar-card {
                        padding: 8px 4px;
                    }
                    .calendar-grid {
                        gap: 3px;
                    }
                    .weekdays-header {
                        gap: 3px;
                        font-size: 10px;
                        padding-bottom: 4px;
                    }
                    .empty-day-cell {
                        min-height: 52px;
                        border-radius: 6px;
                    }
                    .day-cell {
                        min-height: 52px;
                        max-height: none;
                        padding: 3px 2px;
                        border-radius: 6px;
                        align-items: stretch;
                        justifyContent: flex-start;
                        gap: 2px;
                    }
                    .day-cell-top {
                        justify-content: space-between;
                        padding: 0 1px;
                        line-height: 1;
                    }
                    .day-num-label {
                        font-size: 11px;
                        font-weight: 700;
                    }
                    .day-item-count {
                        display: none !important;
                    }
                    .day-content {
                        display: none !important;
                    }
                    .mobile-dot-container {
                        display: none !important;
                    }

                    /* Mobile Amount Badges */
                    .mobile-day-amounts {
                        display: flex !important;
                        flex-direction: column;
                        gap: 2px;
                        width: 100%;
                        margin-top: 1px;
                    }
                    .mobile-amount-pill {
                        font-size: 9px;
                        font-weight: 700;
                        line-height: 1.15;
                        padding: 1.5px 2px;
                        border-radius: 3px;
                        border: 1px solid;
                        text-align: center;
                        white-space: nowrap;
                        overflow: hidden;
                        text-overflow: ellipsis;
                        max-width: 100%;
                        box-sizing: border-box;
                        letter-spacing: -0.02em;
                    }
                    .mobile-amount-pill.pill-visit {
                        background-color: rgba(139, 92, 246, 0.18);
                        border-color: rgba(139, 92, 246, 0.35);
                        color: #c4b5fd;
                    }
                    .mobile-amount-pill.pill-task {
                        background-color: rgba(59, 130, 246, 0.18);
                        border-color: rgba(59, 130, 246, 0.35);
                        color: #93c5fd;
                    }
                    .mobile-amount-more {
                        font-size: 8px;
                        font-weight: 700;
                        color: #94a3b8;
                        background: rgba(255, 255, 255, 0.08);
                        border-radius: 2px;
                        padding: 1px 2px;
                        text-align: center;
                        line-height: 1;
                    }
                }
            `}</style>

            {/* Header: Month Navigator + View Switcher + Primary Add Button */}
            <div className="planner-header-bar">
                {/* Month Navigator */}
                <div className="month-nav">
                    <button onClick={handlePrevMonth} className="nav-btn" title="Previous Month">
                        <ChevronLeft size={16} />
                    </button>
                    <span className="month-title">{monthYearTitle}</span>
                    <button onClick={handleNextMonth} className="nav-btn" title="Next Month">
                        <ChevronRight size={16} />
                    </button>
                    <button onClick={handleToday} className="today-btn">
                        Today
                    </button>
                </div>

                {/* View Mode Toggle */}
                <div className="view-toggle">
                    <button
                        onClick={() => setViewMode('month')}
                        className={`toggle-btn ${viewMode === 'month' ? 'active' : ''}`}
                    >
                        <Grid size={13} />
                        Month
                    </button>
                    <button
                        onClick={() => setViewMode('agenda')}
                        className={`toggle-btn ${viewMode === 'agenda' ? 'active' : ''}`}
                    >
                        <List size={13} />
                        Agenda
                    </button>
                </div>

                {/* Quick Action Group: Paid Proofs Audit + Plan Day */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginLeft: 'auto' }}>
                    <button
                        type="button"
                        onClick={() => setShowAuditModal(true)}
                        style={{
                            padding: '6px 10px',
                            fontSize: '11px',
                            fontWeight: 700,
                            borderRadius: '8px',
                            border: `1px solid ${missingProofCount > 0 ? 'rgba(245, 158, 11, 0.45)' : 'rgba(16, 185, 129, 0.35)'}`,
                            backgroundColor: missingProofCount > 0 ? 'rgba(245, 158, 11, 0.14)' : 'rgba(16, 185, 129, 0.1)',
                            color: missingProofCount > 0 ? '#fbbf24' : '#34d399',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            whiteSpace: 'nowrap'
                        }}
                        title="View all already-paid payments and upload missing screenshots"
                    >
                        <Camera size={13} />
                        <span>{missingProofCount > 0 ? `Upload Proofs (${missingProofCount})` : 'Paid Proofs'}</span>
                    </button>

                    <button onClick={() => handleOpenAdd(selectedDate)} className="add-action-btn" style={{ marginLeft: 0 }}>
                        <Plus size={15} />
                        <span>Plan Day</span>
                    </button>
                </div>
            </div>

            {/* Filter Pills & Search Bar (Mobile Friendly Scrollable Row) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div className="filter-pills-bar">
                    <button
                        onClick={() => setTypeFilter('all')}
                        className={`pill ${typeFilter === 'all' ? 'active' : ''}`}
                    >
                        All ({counts.all})
                    </button>
                    {/* Payables Pill (Renamed from Payments) */}
                    <button
                        onClick={() => setTypeFilter('payable')}
                        className={`pill ${typeFilter === 'payable' ? 'active' : ''}`}
                        style={{ color: typeFilter === 'payable' ? '#ffffff' : '#f87171' }}
                        title={counts.payableAmount > 0 ? `Total ${monthYearTitle} Payables: ₹${Math.round(counts.payableAmount).toLocaleString('en-IN')}` : undefined}
                    >
                        <ArrowUpRight size={12} />
                        Payables ({counts.payables}{counts.payableAmount > 0 ? ` - ₹${Math.round(counts.payableAmount).toLocaleString('en-IN')}` : ''})
                    </button>

                    {/* Receivables Pill */}
                    <button
                        onClick={() => setTypeFilter('receivable')}
                        className={`pill ${typeFilter === 'receivable' ? 'active' : ''}`}
                        style={{ color: typeFilter === 'receivable' ? '#ffffff' : '#10b981' }}
                        title={counts.receivableAmount > 0 ? `Total ${monthYearTitle} Receivables: ₹${Math.round(counts.receivableAmount).toLocaleString('en-IN')}` : undefined}
                    >
                        <ArrowDownLeft size={12} />
                        Receivables ({counts.receivables}{counts.receivableAmount > 0 ? ` - ₹${Math.round(counts.receivableAmount).toLocaleString('en-IN')}` : ''})
                    </button>

                    {/* Rentals Pill */}
                    <button
                        onClick={() => setTypeFilter('rental')}
                        className={`pill ${typeFilter === 'rental' ? 'active' : ''}`}
                        style={{ color: typeFilter === 'rental' ? '#ffffff' : '#c084fc' }}
                        title={counts.rentalAmount > 0 ? `Total ${monthYearTitle} Rentals: ₹${Math.round(counts.rentalAmount).toLocaleString('en-IN')}` : undefined}
                    >
                        <Package size={12} />
                        Rentals ({counts.rentals}{counts.rentalAmount > 0 ? ` - ₹${Math.round(counts.rentalAmount).toLocaleString('en-IN')}` : ''})
                    </button>
                    <button
                        onClick={() => setTypeFilter('visit')}
                        className={`pill ${typeFilter === 'visit' ? 'active' : ''}`}
                        style={{ color: typeFilter === 'visit' ? '#ffffff' : '#8b5cf6' }}
                    >
                        <MapPin size={12} />
                        Visits ({counts.visits})
                    </button>
                    <button
                        onClick={() => setTypeFilter('task')}
                        className={`pill ${typeFilter === 'task' ? 'active' : ''}`}
                        style={{ color: typeFilter === 'task' ? '#ffffff' : '#3b82f6' }}
                    >
                        <CheckSquare size={12} />
                        Tasks ({counts.tasks})
                    </button>

                    {/* Status Toggle Pill */}
                    <button
                        onClick={() => setStatusFilter(prev => prev === 'all' ? 'pending' : prev === 'pending' ? 'completed' : 'all')}
                        className="pill"
                        style={{
                            borderColor: statusFilter !== 'all' ? 'var(--color-primary)' : 'var(--border-primary)',
                            color: statusFilter !== 'all' ? 'var(--color-primary)' : 'var(--text-secondary)'
                        }}
                    >
                        <Filter size={11} />
                        {statusFilter === 'all' ? 'Status: All' : statusFilter === 'pending' ? 'Pending Only' : 'Completed Only'}
                    </button>

                    {/* Search Toggle Pill */}
                    <button
                        onClick={() => setShowSearch(prev => !prev)}
                        className="pill"
                        style={{ color: showSearch ? 'var(--color-primary)' : 'var(--text-secondary)' }}
                        title="Search plans"
                    >
                        <Search size={12} />
                    </button>
                </div>

                {/* Collapsible Search Input */}
                {showSearch && (
                    <div style={{ position: 'relative', width: '100%' }}>
                        <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                        <input
                            type="text"
                            placeholder="Search by title, contact, address..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="search-input-mobile"
                            autoFocus
                        />
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery('')}
                                style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '2px' }}
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* Main Content Area */}
            <div className="planner-main-content">

                {/* View 1: Month Calendar Grid */}
                {viewMode === 'month' && (
                    <div className="calendar-card">
                        {/* Month header & subtitle like New Era */}
                        <div className="calendar-card-header">
                            <h3 className="calendar-nav-title">
                                {monthYearLongTitle}
                            </h3>
                            <span className="calendar-sub-hint">
                                Click any date to inspect details
                            </span>
                        </div>

                        {/* Weekday headers: SUN MON TUE WED THU FRI SAT */}
                        <div className="weekdays-header">
                            {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map(w => (
                                <span key={w}>{w}</span>
                            ))}
                        </div>

                        {/* 7-column calendar grid with New Era activity cards */}
                        <div className="calendar-grid">
                            {calendarDays.map((cell, idx) => {
                                if (!cell) {
                                    return <div key={`empty-${idx}`} className="empty-day-cell" />;
                                }

                                const isSelected = cell.dateStr === selectedDate;
                                const isToday = cell.dateStr === todayStr;
                                const dayItems = itemsByDate[cell.dateStr] || [];

                                const hasPayable = dayItems.some(i => i.reminder_type === 'payment' && (i.metadata?.direction === 'payable' || !i.metadata?.direction));
                                const hasReceivable = dayItems.some(i => i.reminder_type === 'payment' && i.metadata?.direction === 'receivable');
                                const hasVisit = dayItems.some(i => i.reminder_type === 'visit');
                                const hasTask = dayItems.some(i => i.reminder_type === 'task' || i.reminder_type === 'general');

                                return (
                                    <div
                                        key={cell.dateStr}
                                        onClick={() => setSelectedDate(cell.dateStr)}
                                        className={`day-cell ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''}`}
                                    >
                                        <div className="day-cell-top">
                                            <span className={`day-num-label ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''}`}>
                                                {cell.dayNumber}
                                            </span>

                                            {dayItems.length > 3 && (
                                                <span className="day-item-count" title={`${dayItems.length} activities`}>
                                                    {dayItems.length}
                                                </span>
                                            )}
                                        </div>

                                        {/* Desktop / Tablet: Activity Cards Stack (New Era style) */}
                                        <div className="day-content">
                                            {dayItems.slice(0, 3).map((item) => {
                                                const card = getMiniCardProps(item);
                                                const isNewEraItem = Boolean(item.metadata?.is_newera || item.source === 'newera');
                                                const isRentalItem = Boolean(item.metadata?.is_rental || item.source === 'rental');
                                                return (
                                                    <div
                                                        key={item.id}
                                                        className="mini-activity-card"
                                                        onClick={(e) => {
                                                            if (isRentalItem) {
                                                                e.stopPropagation();
                                                                setSelectedDate(cell.dateStr);
                                                                setSelectedRentalForReceipts(item.metadata?.rental);
                                                            } else if (isNewEraItem) {
                                                                e.stopPropagation();
                                                                setSelectedDate(cell.dateStr);
                                                                const loanId = item.metadata?.loan_id || '';
                                                                let url = `/newera?tab=schedule&day=${cell.dateStr}`;
                                                                if (loanId) url += `&loan_id=${loanId}`;
                                                                window.open(url, '_blank');
                                                            }
                                                        }}
                                                        style={{
                                                            borderColor: card.borderColor,
                                                            backgroundColor: card.bgColor,
                                                            cursor: (isRentalItem || isNewEraItem) ? 'pointer' : 'default'
                                                        }}
                                                        title={
                                                            isRentalItem
                                                                ? `Rental Income: ${item.title} (${item.contact_name}) • Month ${item.metadata?.month_index}/${item.metadata?.total_months} (${item.amount ? `+₹${Number(item.amount).toLocaleString('en-IN')}` : ''}) — Click to open Rent Receipts`
                                                                : isNewEraItem
                                                                    ? `New Era Liability: ${item.title} (${item.amount ? `₹${Number(item.amount).toLocaleString('en-IN')}` : ''}) — Click to open in Liabilities Tracker (new tab)`
                                                                    : `${item.title || item.contact_name} ${item.amount ? `(₹${Number(item.amount).toLocaleString('en-IN')})` : ''}`
                                                        }
                                                    >
                                                        <div className="mini-card-title" style={{ color: card.titleColor, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '2px' }}>
                                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                {card.prefix}{card.title}
                                                            </span>
                                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}>
                                                                {item.reminder_type === 'payment' && item.status === 'completed' && (
                                                                    item.payment_screenshot_url
                                                                        ? <Camera size={9} style={{ color: '#10b981', opacity: 0.9 }} title="Screenshot attached" />
                                                                        : <Camera size={9} style={{ color: '#f59e0b', opacity: 0.9 }} title="Screenshot missing" />
                                                                )}
                                                                {isNewEraItem && <ExternalLink size={9} style={{ opacity: 0.7, flexShrink: 0 }} />}
                                                                {isRentalItem && <Receipt size={9} style={{ opacity: 0.85, flexShrink: 0 }} />}
                                                            </span>
                                                        </div>
                                                        {card.sub && (
                                                            <div className="mini-card-sub" style={{ color: card.subColor }}>
                                                                {card.sub}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}

                                            {dayItems.length > 3 && (
                                                <div className="mini-more-pill">
                                                    +{dayItems.length - 3} more
                                                </div>
                                            )}
                                        </div>

                                        {/* Mobile View: Clean, Compact Amount Badges */}
                                        {dayItems.length > 0 && (
                                            <div className="mobile-day-amounts">
                                                {dayItems.slice(0, 3).map((item) => {
                                                    const isCompleted = item.status === 'completed';
                                                    const isPay = item.reminder_type === 'payment';
                                                    const direction = item.metadata?.direction || 'payable';
                                                    const isRentalItem = Boolean(item.metadata?.is_rental || item.source === 'rental');

                                                    if (isPay && item.amount) {
                                                        const formattedAmt = formatMobileAmount(item.amount);
                                                        const isPayable = direction === 'payable';

                                                        let badgeBg = isRentalItem
                                                            ? (isCompleted ? 'rgba(16, 185, 129, 0.12)' : 'rgba(139, 92, 246, 0.22)')
                                                            : (isPayable ? 'rgba(239, 68, 68, 0.22)' : 'rgba(16, 185, 129, 0.22)');
                                                        let badgeBorder = isRentalItem
                                                            ? (isCompleted ? 'rgba(16, 185, 129, 0.3)' : 'rgba(139, 92, 246, 0.45)')
                                                            : (isPayable ? 'rgba(239, 68, 68, 0.45)' : 'rgba(16, 185, 129, 0.45)');
                                                        let badgeColor = isRentalItem
                                                            ? (isCompleted ? '#a7f3d0' : '#c4b5fd')
                                                            : (isPayable ? '#fca5a5' : '#6ee7b7');

                                                        if (isCompleted && !isRentalItem) {
                                                            badgeBg = 'rgba(16, 185, 129, 0.12)';
                                                            badgeBorder = 'rgba(16, 185, 129, 0.3)';
                                                            badgeColor = '#a7f3d0';
                                                        }

                                                        return (
                                                            <div
                                                                key={`mob-${item.id}`}
                                                                className="mobile-amount-pill"
                                                                onClick={isRentalItem ? (e) => {
                                                                    e.stopPropagation();
                                                                    setSelectedDate(cell.dateStr);
                                                                    setSelectedRentalForReceipts(item.metadata?.rental);
                                                                } : undefined}
                                                                style={{
                                                                    backgroundColor: badgeBg,
                                                                    borderColor: badgeBorder,
                                                                    color: badgeColor,
                                                                    textDecoration: isCompleted ? 'line-through' : 'none',
                                                                    cursor: isRentalItem ? 'pointer' : 'default'
                                                                }}
                                                                title={
                                                                    isRentalItem
                                                                        ? `Rental: ${item.title} (${item.contact_name}): +${formatCurrency(item.amount)} — Tap to open Rent Receipts`
                                                                        : `${item.title || item.contact_name}: ${isPayable ? '-' : '+'}${formatCurrency(item.amount)}`
                                                                }
                                                            >
                                                                {isCompleted ? '✓' : isRentalItem ? '🏢+' : isPayable ? '' : '+'}{formattedAmt}
                                                            </div>
                                                        );
                                                    }

                                                    if (item.reminder_type === 'visit') {
                                                        return (
                                                            <div
                                                                key={`mob-${item.id}`}
                                                                className="mobile-amount-pill pill-visit"
                                                                title={`Visit: ${item.title}`}
                                                            >
                                                                📍 {item.due_time || 'Visit'}
                                                            </div>
                                                        );
                                                    }

                                                    return (
                                                        <div
                                                            key={`mob-${item.id}`}
                                                            className="mobile-amount-pill pill-task"
                                                            title={`Task: ${item.title}`}
                                                        >
                                                            ☑ {item.title ? item.title.slice(0, 5) : 'Task'}
                                                        </div>
                                                    );
                                                })}

                                                {dayItems.length > 3 && (
                                                    <div className="mobile-amount-more">
                                                        +{dayItems.length - 3}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* View 2: Agenda View */}
                {viewMode === 'agenda' && (
                    <div className="schedule-card">
                        <div className="schedule-header">
                            <h4 className="schedule-title">Upcoming Agenda</h4>
                            <button
                                onClick={() => handleOpenAdd(selectedDate)}
                                className="add-action-btn"
                                style={{ padding: '5px 10px', fontSize: '11px' }}
                            >
                                <Plus size={13} />
                                Add
                            </button>
                        </div>

                        {agendaDates.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '30px 10px', color: 'var(--text-secondary)' }}>
                                <CalendarCheck size={32} style={{ opacity: 0.3, marginBottom: '6px' }} />
                                <p style={{ margin: 0, fontSize: '13px' }}>No scheduled plans found for {monthYearTitle}.</p>
                            </div>
                        ) : (
                            agendaDates.map((dateStr) => {
                                const dItems = itemsByDate[dateStr];
                                const isCurrent = dateStr === todayStr;

                                return (
                                    <div key={dateStr} style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '8px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <span style={{ fontSize: '12px', fontWeight: 700, color: isCurrent ? 'var(--color-primary)' : 'var(--text-primary)' }}>
                                                {new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                                            </span>
                                            {isCurrent && (
                                                <span style={{ fontSize: '9px', padding: '1px 5px', borderRadius: '4px', backgroundColor: 'var(--color-primary)', color: '#ffffff', fontWeight: 700 }}>
                                                    TODAY
                                                </span>
                                            )}
                                        </div>

                                        <div className="activity-list">
                                            {dItems.map(item => (
                                                <MobilePlanCardItem
                                                    key={item.id}
                                                    item={item}
                                                    onToggleComplete={handleToggleComplete}
                                                    onOpenProofModal={handleOpenProofModal}
                                                    onEdit={handleOpenEdit}
                                                    onDelete={handleDeleteItem}
                                                    onOpenRentReceipts={setSelectedRentalForReceipts}
                                                    onOpenExtendRental={setSelectedRentalForExtend}
                                                    onOpenTerminateRental={setSelectedRentalForTerminate}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                )}

                {/* Selected Date Schedule Card (In Month View: Sits below the calendar on mobile, side-by-side on desktop) */}
                {viewMode === 'month' && (
                    <div className="schedule-card">
                        <div className="schedule-header">
                            <div>
                                <h4 className="schedule-title">{selectedDateHeader}</h4>
                                <span className="schedule-count">
                                    {selectedDateItems.length} {selectedDateItems.length === 1 ? 'activity' : 'activities'} scheduled
                                    {selectedDateTotals.payable > 0 && selectedDateTotals.receivable > 0 ? (
                                        ` • Pay: ₹${Math.round(selectedDateTotals.payable).toLocaleString('en-IN')} | Rec: +₹${Math.round(selectedDateTotals.receivable).toLocaleString('en-IN')}`
                                    ) : selectedDateTotals.payable > 0 ? (
                                        ` • ₹${Math.round(selectedDateTotals.payable).toLocaleString('en-IN')}`
                                    ) : selectedDateTotals.receivable > 0 ? (
                                        ` • +₹${Math.round(selectedDateTotals.receivable).toLocaleString('en-IN')}`
                                    ) : null}
                                </span>
                            </div>

                            <button
                                onClick={() => handleOpenAdd(selectedDate)}
                                className="add-action-btn"
                                style={{ padding: '6px 12px', fontSize: '12px' }}
                            >
                                <Plus size={14} />
                                Add Plan
                            </button>
                        </div>

                        {/* List of items on selected date */}
                        <div className="activity-list">
                            {selectedDateItems.length === 0 ? (
                                <div
                                    style={{
                                        textAlign: 'center',
                                        padding: '24px 12px',
                                        color: 'var(--text-secondary)',
                                        border: '1px dashed var(--border-primary)',
                                        borderRadius: '8px'
                                    }}
                                >
                                    <CalendarCheck size={28} style={{ opacity: 0.3, marginBottom: '6px' }} />
                                    <p style={{ margin: '0 0 6px 0', fontSize: '13px' }}>
                                        No activities for this day
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => handleOpenAdd(selectedDate)}
                                        style={{
                                            border: 'none',
                                            background: 'transparent',
                                            color: '#6366f1',
                                            fontWeight: 600,
                                            fontSize: '12px',
                                            cursor: 'pointer'
                                        }}
                                    >
                                        + Schedule a payment, visit, or task
                                    </button>
                                </div>
                            ) : (
                                selectedDateItems.map((item) => (
                                    <MobilePlanCardItem
                                        key={item.id}
                                        item={item}
                                        onToggleComplete={handleToggleComplete}
                                        onOpenProofModal={handleOpenProofModal}
                                        onEdit={handleOpenEdit}
                                        onDelete={handleDeleteItem}
                                        onOpenRentReceipts={setSelectedRentalForReceipts}
                                        onOpenExtendRental={setSelectedRentalForExtend}
                                        onOpenTerminateRental={setSelectedRentalForTerminate}
                                    />
                                ))
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Creation / Edit Modal */}
            {isModalOpen && (
                <DayPlanModal
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                    onSave={handleSavePlan}
                    initialDate={modalInitialDate}
                    editItem={editingItem}
                />
            )}

            {/* Payment Settlement / Proof Upload Modal */}
            {proofModalState.isOpen && (
                <PaymentProofModal
                    isOpen={proofModalState.isOpen}
                    item={proofModalState.item}
                    mode={proofModalState.mode}
                    onClose={() => setProofModalState({ isOpen: false, item: null, mode: 'mark_paid', onAfterSave: null })}
                    onSave={handleSavePaymentProof}
                />
            )}

            {/* Historical Paid Payments & Missing Screenshot Audit Modal */}
            {showAuditModal && (
                <PaidProofsAuditModal
                    isOpen={showAuditModal}
                    onClose={() => setShowAuditModal(false)}
                    onOpenProofModal={(auditItem, refreshAuditFn) => {
                        handleOpenProofModal(auditItem, refreshAuditFn);
                    }}
                    onRefreshParent={() => {
                        fetchItems();
                        fetchMissingProofCount();
                    }}
                />
            )}

            {/* Rent Receipts Modal */}
            {selectedRentalForReceipts && (
                <RentReceiptsModal
                    rental={selectedRentalForReceipts}
                    onClose={() => setSelectedRentalForReceipts(null)}
                    onSave={handleSaveRentReceipts}
                />
            )}

            {/* Extend Rental Modal */}
            {selectedRentalForExtend && (
                <ExtendRentalModal
                    rental={selectedRentalForExtend}
                    onClose={() => setSelectedRentalForExtend(null)}
                    onSuccess={() => {
                        setSelectedRentalForExtend(null);
                        fetchItems();
                    }}
                />
            )}

            {/* Terminate Rental Modal */}
            {selectedRentalForTerminate && (
                <TerminationModal
                    type="rental"
                    record={selectedRentalForTerminate}
                    customerId={selectedRentalForTerminate.customer_id}
                    onClose={() => setSelectedRentalForTerminate(null)}
                    onSuccess={() => {
                        setSelectedRentalForTerminate(null);
                        fetchItems();
                    }}
                />
            )}
        </div>
    );
}

// Compact Mobile-First Card for Each Planned Item
function MobilePlanCardItem({ item, onToggleComplete, onOpenProofModal, onEdit, onDelete, onOpenRentReceipts, onOpenExtendRental, onOpenTerminateRental }) {
    const isPayment = item.reminder_type === 'payment';
    const isVisit = item.reminder_type === 'visit';
    const isCompleted = item.status === 'completed';
    const isNewEra = Boolean(item.metadata?.is_newera || item.source === 'newera');
    const isRental = Boolean(item.metadata?.is_rental || item.source === 'rental' || item.source === 'rental_contract_end');
    const isContractEndCall = Boolean(item.metadata?.is_contract_end_call || item.source === 'rental_contract_end');

    const direction = item.metadata?.direction || 'payable';
    const expectedAmt = Number(item.expected_amount ?? item.metadata?.expected_amount ?? item.amount ?? 0);
    const actualAmt = Number(item.paid_amount ?? item.amount ?? 0);
    const hasAmountDiff = isPayment && isCompleted && expectedAmt > 0 && Math.abs(actualAmt - expectedAmt) >= 0.01;
    const hasScreenshot = Boolean(item.payment_screenshot_url);

    const typeColor = isContractEndCall
        ? '#f59e0b'
        : (isRental ? '#c084fc' : (isPayment ? '#10b981' : (isVisit ? '#8b5cf6' : '#3b82f6')));
    const typeBg = isContractEndCall
        ? 'rgba(245, 158, 11, 0.15)'
        : (isRental ? 'rgba(168, 85, 247, 0.14)' : (isPayment ? 'rgba(16, 185, 129, 0.12)' : (isVisit ? 'rgba(139, 92, 246, 0.12)' : 'rgba(59, 130, 246, 0.12)')));

    const openInNewEra = (e) => {
        if (e) e.stopPropagation();
        const dayStr = item.due_date || '';
        const loanId = item.metadata?.loan_id || '';
        let url = `/newera?tab=schedule`;
        if (dayStr) url += `&day=${dayStr}`;
        if (loanId) url += `&loan_id=${loanId}`;
        window.open(url, '_blank');
    };

    const openRentalReceipts = (e) => {
        if (e) e.stopPropagation();
        if (item.metadata?.rental && onOpenRentReceipts) {
            onOpenRentReceipts(item.metadata.rental);
        }
    };

    const handleCardClick = (e) => {
        if (isContractEndCall && item.metadata?.rental && onOpenExtendRental) {
            onOpenExtendRental(item.metadata.rental);
        } else if (isRental && !isContractEndCall) {
            openRentalReceipts(e);
        } else if (isNewEra) {
            openInNewEra(e);
        }
    };

    return (
        <div
            onClick={handleCardClick}
            style={{
                backgroundColor: 'var(--bg-secondary)',
                border: isContractEndCall
                    ? (isCompleted ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid rgba(245, 158, 11, 0.45)')
                    : (isRental
                        ? (isCompleted ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid rgba(168, 85, 247, 0.4)')
                        : isNewEra
                            ? (isCompleted ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(99, 102, 241, 0.35)')
                            : '1px solid var(--border-primary)'),
                borderRadius: '8px',
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                opacity: isCompleted ? (isPayment && !hasScreenshot ? 0.96 : 0.84) : 1,
                boxSizing: 'border-box',
                cursor: (isContractEndCall || isRental || isNewEra) ? 'pointer' : 'default',
                transition: 'border-color 0.15s ease, background-color 0.15s ease'
            }}
            title={isContractEndCall ? "Contract End Action — Click to extend or terminate" : (isRental ? "Rental Agreement Payment — Click to view/link rent receipts" : (isNewEra ? "New Era Liability Installment — Click to open in New Era Tracker (new tab)" : undefined))}
        >
            {/* Top Row: Type Pill, Time, Status, Actions */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    {/* One-Tap Complete Checkbox */}
                    <button
                        type="button"
                        onClick={(e) => onToggleComplete(item, e)}
                        title={isRental ? (isCompleted ? 'Receipt Linked — Click to view receipts' : 'Receipt Pending — Click to link receipt') : (isCompleted ? (isNewEra ? 'Mark Unpaid' : 'Mark Pending') : (isNewEra ? 'Mark Paid' : 'Mark Completed'))}
                        style={{
                            background: 'transparent',
                            border: 'none',
                            cursor: 'pointer',
                            padding: 0,
                            color: isCompleted ? '#10b981' : 'var(--text-tertiary)',
                            display: 'flex',
                            alignItems: 'center'
                        }}
                    >
                        {isCompleted ? <CheckCircle2 size={17} /> : <Circle size={17} />}
                    </button>

                    {/* Type Badge */}
                    <span
                        style={{
                            fontSize: '10px',
                            fontWeight: 700,
                            padding: '2px 6px',
                            borderRadius: '4px',
                            backgroundColor: typeBg,
                            color: typeColor,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px'
                        }}
                    >
                        {isContractEndCall ? <Phone size={10} /> : (isRental ? <Building2 size={10} /> : (isPayment ? <DollarSign size={10} /> : (isVisit ? <MapPin size={10} /> : <CheckSquare size={10} />)))}
                        {isContractEndCall ? 'Call CX' : (isRental ? 'Rent' : (isPayment ? (direction === 'payable' ? 'Payable' : 'Receivable') : (isVisit ? 'Visit' : 'Task')))}
                    </span>

                    {/* Contract End Warning Pill */}
                    {isContractEndCall && (
                        <span
                            style={{
                                fontSize: '10px',
                                fontWeight: 700,
                                padding: '2px 6px',
                                borderRadius: '4px',
                                backgroundColor: 'rgba(245, 158, 11, 0.16)',
                                color: '#f59e0b',
                                border: '1px solid rgba(245, 158, 11, 0.35)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px'
                            }}
                        >
                            <span>End of Contract</span>
                        </span>
                    )}

                    {/* Rental Badge */}
                    {isRental && !isContractEndCall && (
                        <span
                            onClick={openRentalReceipts}
                            style={{
                                fontSize: '10px',
                                fontWeight: 700,
                                padding: '2px 6px',
                                borderRadius: '4px',
                                backgroundColor: 'rgba(168, 85, 247, 0.16)',
                                color: '#c084fc',
                                border: '1px solid rgba(168, 85, 247, 0.3)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                cursor: 'pointer'
                            }}
                            title="Rental Agreement — Click to manage rent receipts"
                        >
                            <Package size={10} />
                            Rental
                        </span>
                    )}

                    {/* Rental Month Index Badge */}
                    {isRental && item.metadata?.month_index && (
                        <span
                            style={{
                                fontSize: '9px',
                                fontWeight: 600,
                                padding: '1px 5px',
                                borderRadius: '3px',
                                backgroundColor: 'rgba(255, 255, 255, 0.08)',
                                color: 'var(--text-secondary)',
                                display: 'inline-flex',
                                alignItems: 'center'
                            }}
                        >
                            Month {item.metadata.month_index}/{item.metadata?.total_months || '?'}
                        </span>
                    )}

                    {/* New Era Liability Badge */}
                    {isNewEra && (
                        <span
                            onClick={openInNewEra}
                            style={{
                                fontSize: '10px',
                                fontWeight: 700,
                                padding: '2px 6px',
                                borderRadius: '4px',
                                backgroundColor: 'rgba(99, 102, 241, 0.16)',
                                color: '#a5b4fc',
                                border: '1px solid rgba(99, 102, 241, 0.3)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                cursor: 'pointer'
                            }}
                            title="Synced from New Era Liabilities Tracker — Click to open in new tab"
                        >
                            <Landmark size={10} />
                            New Era
                        </span>
                    )}

                    {/* Installment Number Badge */}
                    {item.metadata?.installment_number && (
                        <span
                            style={{
                                fontSize: '9px',
                                fontWeight: 600,
                                padding: '1px 5px',
                                borderRadius: '3px',
                                backgroundColor: 'rgba(255, 255, 255, 0.08)',
                                color: 'var(--text-secondary)',
                                display: 'inline-flex',
                                alignItems: 'center'
                            }}
                        >
                            Inst #{item.metadata.installment_number}
                        </span>
                    )}

                    {/* Recurring Badge */}
                    {item.is_recurring && (
                        <span
                            style={{
                                fontSize: '10px',
                                fontWeight: 700,
                                padding: '2px 5px',
                                borderRadius: '4px',
                                backgroundColor: 'rgba(99, 102, 241, 0.15)',
                                color: '#6366f1',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px'
                            }}
                            title="Repeats automatically"
                        >
                            <Repeat size={10} />
                            {item.recurrence_pattern?.frequency === 'weekly' ? 'Weekly' : item.recurrence_pattern?.frequency === 'daily' ? 'Daily' : 'Monthly'}
                        </span>
                    )}

                    {/* Account DB Link Badge */}
                    {item.account_id && !isRental && (
                        <span
                            style={{
                                fontSize: '9px',
                                fontWeight: 600,
                                padding: '1px 5px',
                                borderRadius: '3px',
                                backgroundColor: 'rgba(16, 185, 129, 0.12)',
                                color: '#10b981',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '2px'
                            }}
                            title="Linked to Account DB"
                        >
                            <Building2 size={9} />
                            Account
                        </span>
                    )}

                    {/* Time Slot */}
                    {item.due_time && (
                        <span style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                            <Clock size={10} />
                            {item.due_time}
                        </span>
                    )}
                </div>

                {/* Actions: Extend/Terminate for Contract End Call, Rent Receipts for Rental, Tracker link for New Era, Edit & Delete for standard items */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    {isContractEndCall ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            {item.metadata?.rental && onOpenExtendRental && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onOpenExtendRental(item.metadata.rental);
                                    }}
                                    style={{
                                        border: '1px solid rgba(16, 185, 129, 0.4)',
                                        backgroundColor: 'rgba(16, 185, 129, 0.15)',
                                        color: '#10b981',
                                        borderRadius: '5px',
                                        cursor: 'pointer',
                                        padding: '3px 8px',
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px'
                                    }}
                                    title="Extend rental contract"
                                >
                                    <CalendarPlus size={11} />
                                    <span>Extend</span>
                                </button>
                            )}
                            {item.metadata?.rental && onOpenTerminateRental && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onOpenTerminateRental(item.metadata.rental);
                                    }}
                                    style={{
                                        border: '1px solid rgba(239, 68, 68, 0.4)',
                                        backgroundColor: 'rgba(239, 68, 68, 0.12)',
                                        color: '#ef4444',
                                        borderRadius: '5px',
                                        cursor: 'pointer',
                                        padding: '3px 8px',
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px'
                                    }}
                                    title="Terminate rental contract"
                                >
                                    <XCircle size={11} />
                                    <span>Terminate</span>
                                </button>
                            )}
                        </div>
                    ) : isRental ? (
                        <button
                            type="button"
                            onClick={openRentalReceipts}
                            style={{
                                border: '1px solid rgba(168, 85, 247, 0.35)',
                                backgroundColor: 'rgba(168, 85, 247, 0.12)',
                                color: '#c084fc',
                                borderRadius: '5px',
                                cursor: 'pointer',
                                padding: '3px 8px',
                                fontSize: '11px',
                                fontWeight: 600,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                            }}
                            title="Open and manage rent receipts for this rental"
                        >
                            <span>Receipts</span>
                            <Receipt size={11} />
                        </button>
                    ) : isNewEra ? (
                        <button
                            type="button"
                            onClick={openInNewEra}
                            style={{
                                border: '1px solid rgba(99, 102, 241, 0.35)',
                                backgroundColor: 'rgba(99, 102, 241, 0.12)',
                                color: '#a5b4fc',
                                borderRadius: '5px',
                                cursor: 'pointer',
                                padding: '3px 8px',
                                fontSize: '11px',
                                fontWeight: 600,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                            }}
                            title="Open installment in New Era Liabilities Tracker (new tab)"
                        >
                            <span>Tracker</span>
                            <ExternalLink size={11} />
                        </button>
                    ) : (
                        <>
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onEdit(item);
                                }}
                                style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: '3px', color: 'var(--text-secondary)' }}
                                title="Edit"
                            >
                                <Edit2 size={13} />
                            </button>
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onDelete(item.id, e);
                                }}
                                style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: '3px', color: '#ef4444' }}
                                title="Delete"
                            >
                                <Trash2 size={13} />
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Title & Amount / Payee */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                <div style={{ flex: 1 }}>
                    <div style={{
                        fontSize: '13px',
                        fontWeight: 600,
                        color: 'var(--text-primary)',
                        textDecoration: isCompleted ? 'line-through' : 'none',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px'
                    }}>
                        <span>{item.title}</span>
                        {isContractEndCall ? <Phone size={11} style={{ opacity: 0.8, color: '#f59e0b' }} /> : (isRental ? <Receipt size={11} style={{ opacity: 0.7, color: '#c084fc' }} /> : isNewEra ? <ExternalLink size={11} style={{ opacity: 0.6 }} /> : null)}
                    </div>

                    {item.contact_name && (
                        <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                            {isContractEndCall ? `Customer: ${item.contact_name}` : (isRental ? `Renter: ${item.contact_name}` : (isNewEra ? `Lender: ${item.contact_name}` : (isPayment ? `To: ${item.contact_name}` : `Contact: ${item.contact_name}`)))}
                        </div>
                    )}

                    {isContractEndCall && item.contact_phone && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                            <a
                                href={`tel:${item.contact_phone}`}
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                    fontSize: '11px',
                                    color: '#f59e0b',
                                    backgroundColor: 'rgba(245, 158, 11, 0.12)',
                                    border: '1px solid rgba(245, 158, 11, 0.3)',
                                    borderRadius: '4px',
                                    padding: '2px 8px',
                                    textDecoration: 'none',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    fontWeight: 600
                                }}
                            >
                                <Phone size={11} />
                                Call CX ({item.contact_phone})
                            </a>
                        </div>
                    )}
                </div>

                {/* Prominent Payment Amount (+ Adjusted Scheduled indicator if paid less or more) */}
                {isPayment && (
                    <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{
                            fontSize: '14px',
                            fontWeight: 700,
                            color: isCompleted ? '#10b981' : (direction === 'payable' ? '#ef4444' : '#10b981')
                        }}>
                            {isCompleted ? '✓ ' : (direction === 'payable' ? '-' : '+')}{formatCurrency(item.amount)}
                        </div>
                        {hasAmountDiff && (
                            <div style={{ fontSize: '10px', color: '#fbbf24', fontWeight: 600 }}>
                                Sch: {formatCurrency(expectedAmt)}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Visit Details: Quick Phone & Map Actions */}
            {isVisit && (item.contact_phone || item.location || item.metadata?.assigned_to) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '2px', flexWrap: 'wrap' }}>
                    {item.metadata?.assigned_to && (
                        <span style={{ fontSize: '11px', color: '#8b5cf6', display: 'inline-flex', alignItems: 'center', gap: '3px', fontWeight: 600 }}>
                            <Wrench size={11} />
                            {item.metadata.assigned_to}
                        </span>
                    )}
                    {item.contact_phone && (
                        <a
                            href={`tel:${item.contact_phone}`}
                            style={{
                                fontSize: '11px',
                                color: 'var(--color-primary)',
                                textDecoration: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                fontWeight: 600
                            }}
                        >
                            <Phone size={11} />
                            Call
                        </a>
                    )}
                    {item.location && (
                        <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.location)}`}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                                fontSize: '11px',
                                color: '#8b5cf6',
                                textDecoration: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                fontWeight: 600
                            }}
                        >
                            <Navigation size={11} />
                            {item.location.length > 25 ? `${item.location.substring(0, 25)}...` : item.location}
                        </a>
                    )}
                </div>
            )}

            {/* Description Notes */}
            {item.description && (
                <div style={{ fontSize: '11px', color: 'var(--text-secondary)', fontStyle: 'italic', marginTop: '2px' }}>
                    "{item.description}"
                </div>
            )}

            {/* Paid Settlement Details: Description & Screenshot Proof Bar */}
            {isPayment && isCompleted && (
                <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                        marginTop: '4px',
                        paddingTop: '6px',
                        borderTop: '1px dashed rgba(255, 255, 255, 0.1)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px'
                    }}
                >
                    {item.payment_description && (
                        <div style={{
                            fontSize: '11px',
                            color: '#a7f3d0',
                            backgroundColor: 'rgba(16, 185, 129, 0.08)',
                            border: '1px solid rgba(16, 185, 129, 0.2)',
                            borderRadius: '5px',
                            padding: '4px 8px',
                            lineHeight: 1.35
                        }}>
                            <strong>Payment Note:</strong> {item.payment_description}
                        </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
                        {hasScreenshot ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                {!item.payment_screenshot_url.toLowerCase().includes('.pdf') && (
                                    <a
                                        href={item.payment_screenshot_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        style={{ display: 'inline-flex', alignItems: 'center' }}
                                        title="View full screenshot"
                                    >
                                        <img
                                            src={item.payment_screenshot_url}
                                            alt="Proof"
                                            style={{
                                                width: '26px',
                                                height: '26px',
                                                objectFit: 'cover',
                                                borderRadius: '4px',
                                                border: '1px solid rgba(16, 185, 129, 0.4)'
                                            }}
                                        />
                                    </a>
                                )}
                                <a
                                    href={item.payment_screenshot_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{
                                        fontSize: '11px',
                                        color: '#10b981',
                                        fontWeight: 600,
                                        textDecoration: 'none',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '3px',
                                        padding: '2px 7px',
                                        borderRadius: '4px',
                                        backgroundColor: 'rgba(16, 185, 129, 0.12)',
                                        border: '1px solid rgba(16, 185, 129, 0.3)'
                                    }}
                                >
                                    <ImageIcon size={11} />
                                    View Screenshot
                                    <ExternalLink size={9} />
                                </a>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenProofModal && onOpenProofModal(item);
                                }}
                                style={{
                                    fontSize: '11px',
                                    color: '#fbbf24',
                                    fontWeight: 700,
                                    backgroundColor: 'rgba(245, 158, 11, 0.14)',
                                    border: '1px solid rgba(245, 158, 11, 0.4)',
                                    borderRadius: '5px',
                                    padding: '3px 8px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                }}
                            >
                                <Upload size={11} />
                                + Upload Screenshot
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onOpenProofModal && onOpenProofModal(item);
                            }}
                            style={{
                                fontSize: '11px',
                                color: 'var(--text-secondary)',
                                fontWeight: 600,
                                backgroundColor: 'var(--bg-elevated)',
                                border: '1px solid var(--border-primary)',
                                borderRadius: '5px',
                                padding: '3px 8px',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                marginLeft: 'auto'
                            }}
                        >
                            <Edit2 size={10} />
                            {hasScreenshot ? 'Edit Proof / Amt' : 'Add Details / Amt'}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
