import { format, formatDistanceToNow } from 'date-fns';

/**
 * Format date for display
 */
export const formatDate = (date, formatStr = 'dd/MM/yyyy') => {
    if (!date) return '';
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    return format(dateObj, formatStr);
};

/**
 * Format date with time
 */
export const formatDateTime = (date) => {
    return formatDate(date, 'dd/MM/yyyy hh:mm a');
};

/**
 * Format relative time (e.g., "2 hours ago")
 */
export const formatRelativeTime = (date) => {
    if (!date) return '';
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    return formatDistanceToNow(dateObj, { addSuffix: true });
};

/**
 * Extract locality from full address
 * Handles both string addresses and JSONB address objects
 */
export const getLocalityFromAddress = (address) => {
    if (!address) return '';

    // Handle JSONB address object (Supabase)
    if (typeof address === 'object') {
        return address.locality || address.city || '';
    }

    // Handle string address
    const parts = address.split(',').map(p => p.trim());
    // Return the third part (Locality) if available, otherwise return first part
    return parts[2] || parts[0] || '';
};

/**
 * Generate pre-visit checklist based on product, brand, and issue
 */
export const generatePreVisitChecklist = (job) => {
    const checklist = [];

    // Add repaired part if job is in part-repairing stage
    if (job.status === 'part-repairing') {
        checklist.push({
            id: 'repaired-part',
            item: `Repaired ${job.product?.name || 'part'} for customer`,
            checked: false,
            priority: 'high'
        });
    }

    // Basic tools
    checklist.push(
        { id: 'multimeter', item: 'Multimeter', checked: false },
        { id: 'screwdriver-set', item: 'Screwdriver Set', checked: false }
    );

    // Product-specific tools
    const productName = job.product?.name?.toLowerCase() || '';
    const issueName = job.issue?.name?.toLowerCase() || '';

    if (productName.includes('washing machine') || productName.includes('wm')) {
        checklist.push(
            { id: 'drain-pump', item: 'Drain Pump (if needed)', checked: false },
            { id: 'inlet-valve', item: 'Inlet Valve', checked: false },
            { id: 'belt', item: 'Drive Belt', checked: false }
        );
    }

    if (productName.includes('ac') || productName.includes('air conditioner')) {
        checklist.push(
            { id: 'gas-cylinder', item: 'Refrigerant Gas Cylinder', checked: false },
            { id: 'pressure-gauge', item: 'Pressure Gauge', checked: false },
            { id: 'vacuum-pump', item: 'Vacuum Pump', checked: false }
        );
    }

    if (productName.includes('microwave')) {
        checklist.push(
            { id: 'magnetron', item: 'Magnetron (if needed)', checked: false },
            { id: 'capacitor', item: 'High Voltage Capacitor', checked: false }
        );
    }

    if (productName.includes('refrigerator') || productName.includes('fridge')) {
        checklist.push(
            { id: 'compressor', item: 'Compressor (if needed)', checked: false },
            { id: 'thermostat', item: 'Thermostat', checked: false },
            { id: 'gas-leak-detector', item: 'Gas Leak Detector', checked: false }
        );
    }

    // Issue-specific items
    if (issueName.includes('leak')) {
        checklist.push(
            { id: 'sealant', item: 'Sealant/Gasket', checked: false }
        );
    }

    if (issueName.includes('noise')) {
        checklist.push(
            { id: 'lubricant', item: 'Lubricant Oil', checked: false }
        );
    }

    // Brand-specific parts (if LG)
    if (job.brand?.name === 'LG') {
        checklist.push(
            { id: 'lg-parts', item: 'LG Genuine Parts Catalog', checked: false }
        );
    }

    // General items
    checklist.push(
        { id: 'safety-gear', item: 'Safety Gear (Gloves, Goggles)', checked: false },
        { id: 'cleaning-cloth', item: 'Cleaning Cloth', checked: false },
        { id: 'invoice-book', item: 'Invoice Book', checked: false }
    );

    return checklist;
};

/**
 * Group jobs by different criteria
 */
export const groupJobsBy = (jobs, groupBy) => {
    const grouped = {};

    jobs.forEach(job => {
        let key;

        switch (groupBy) {
            case 'assignee':
                key = job.technician?.name || job.technician_name || job.assignedToName || 'Unassigned';
                break;
            case 'status':
                key = job.status ? job.status.replace(/_/g, ' ').replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : 'Unknown';
                break;
            case 'dueDate':
                const dueDateVal = job.scheduled_date || job.dueDate;
                if (!dueDateVal) {
                    key = 'No Due Date';
                } else {
                    const dueDate = new Date(dueDateVal);
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const tomorrow = new Date(today);
                    tomorrow.setDate(tomorrow.getDate() + 1);
                    const dueDateOnly = new Date(dueDate);
                    dueDateOnly.setHours(0, 0, 0, 0);

                    if (dueDateOnly < today) {
                        key = 'Overdue';
                    } else if (dueDateOnly.getTime() === today.getTime()) {
                        key = 'Today';
                    } else if (dueDateOnly.getTime() === tomorrow.getTime()) {
                        key = 'Tomorrow';
                    } else {
                        key = formatDate(dueDate);
                    }
                }
                break;
            case 'locality':
                key = getLocalityFromAddress(job.property?.address) || job.locality || 'Unknown Area';
                break;
            case 'priority':
                const priorityMap = { urgent: 'Urgent', high: 'High', normal: 'Normal', low: 'Low' };
                key = priorityMap[job.priority] || 'Normal';
                break;
            case 'customer':
                key = job.customer?.name || job.customerName || 'Walk-in';
                break;
            case 'createdDate':
                const createdVal = job.created_at || job.createdAt;
                if (!createdVal) { key = 'Unknown Date'; }
                else {
                    const createdDate = new Date(createdVal);
                    const todayC = new Date();
                    todayC.setHours(0, 0, 0, 0);
                    const yesterdayC = new Date(todayC);
                    yesterdayC.setDate(yesterdayC.getDate() - 1);
                    const createdOnly = new Date(createdDate);
                    createdOnly.setHours(0, 0, 0, 0);
                    if (createdOnly.getTime() === todayC.getTime()) key = 'Today';
                    else if (createdOnly.getTime() === yesterdayC.getTime()) key = 'Yesterday';
                    else key = formatDate(createdDate);
                }
                break;
            default:
                key = 'All';
        }

        if (!grouped[key]) {
            grouped[key] = [];
        }
        grouped[key].push(job);
    });

    return grouped;
};

/**
 * Filter jobs based on search and filters
 */
export const filterJobs = (jobs, { searchTerm, status, dateRange, assignee, priority, locality, customer }) => {
    let filtered = [...jobs];

    // Search filter
    if (searchTerm) {
        const term = searchTerm.toLowerCase();
        filtered = filtered.filter(job =>
            (job.description || job.jobName || '').toLowerCase().includes(term) ||
            (job.job_number || '').toLowerCase().includes(term) ||
            (job.customer?.name || job.customerName || '').toLowerCase().includes(term) ||
            getLocalityFromAddress(job.property?.address).toLowerCase().includes(term) ||
            (job.locality || '').toLowerCase().includes(term) ||
            (job.technician?.name || job.assignedToName || '').toLowerCase().includes(term)
        );
    }

    // Status filter
    if (status && status !== 'all') {
        filtered = filtered.filter(job => job.status === status);
    }

    // Assignee filter
    if (assignee && assignee !== 'all') {
        filtered = filtered.filter(job =>
            (job.technician_id === assignee) ||
            (job.technician?.name === assignee) ||
            (job.assignedToName === assignee)
        );
    }

    // Priority filter
    if (priority && priority !== 'all') {
        filtered = filtered.filter(job => (job.priority || 'normal') === priority);
    }

    // Locality filter
    if (locality && locality !== 'all') {
        filtered = filtered.filter(job => {
            const jobLocality = getLocalityFromAddress(job.property?.address) || job.locality || '';
            return jobLocality.toLowerCase() === locality.toLowerCase();
        });
    }

    // Customer filter
    if (customer && customer !== 'all') {
        filtered = filtered.filter(job =>
            (job.customer?.name || job.customerName || '') === customer
        );
    }

    // Date range filter
    if (dateRange?.start && dateRange?.end) {
        filtered = filtered.filter(job => {
            const dateStr = job.scheduled_date || job.dueDate;
            if (!dateStr) return false;
            const jobDate = new Date(dateStr);
            return jobDate >= dateRange.start && jobDate <= dateRange.end;
        });
    }

    return filtered;
};

/**
 * Sort jobs
 */
export const sortJobs = (jobs, sortBy, sortOrder = 'asc') => {
    const sorted = [...jobs];

    sorted.sort((a, b) => {
        let aVal, bVal;

        switch (sortBy) {
            case 'dueDate':
                aVal = new Date(a.scheduled_date || a.dueDate || 0);
                bVal = new Date(b.scheduled_date || b.dueDate || 0);
                break;
            case 'scheduledTime': {
                const parseTime = (j) => {
                    let bd = {};
                    if (j.status === 'booking_request' || j.status === 'new_job_request' || j.status === 'enquiry') {
                        try { bd = JSON.parse(j.notes || '{}'); } catch(e){}
                    }
                    return (bd.schedule?.slot || j.scheduled_time || '').toLowerCase().trim();
                };
                const tA = parseTime(a);
                const tB = parseTime(b);
                if (!tA && tB) return 1;
                if (tA && !tB) return -1;
                aVal = tA;
                bVal = tB;
                break;
            }
            case 'createdAt':
                aVal = new Date(a.created_at || a.createdAt || 0);
                bVal = new Date(b.created_at || b.createdAt || 0);
                break;
            case 'jobName':
                aVal = (a.description || a.jobName || '').toLowerCase();
                bVal = (b.description || b.jobName || '').toLowerCase();
                break;
            case 'customer':
                aVal = (a.customer?.name || a.customerName || '').toLowerCase();
                bVal = (b.customer?.name || b.customerName || '').toLowerCase();
                break;
            case 'priority': {
                const order = { urgent: 0, high: 1, normal: 2, low: 3 };
                aVal = order[a.priority] ?? 2;
                bVal = order[b.priority] ?? 2;
                break;
            }
            case 'locality':
                aVal = (getLocalityFromAddress(a.property?.address) || a.locality || '').toLowerCase();
                bVal = (getLocalityFromAddress(b.property?.address) || b.locality || '').toLowerCase();
                break;
            case 'assignee':
                aVal = (a.technician?.name || a.assignedToName || '').toLowerCase();
                bVal = (b.technician?.name || b.assignedToName || '').toLowerCase();
                break;
            case 'brand':
                aVal = (a.brand?.name || a.brand || '').toLowerCase();
                bVal = (b.brand?.name || b.brand || '').toLowerCase();
                break;
            case 'status':
                aVal = (a.status || '').toLowerCase();
                bVal = (b.status || '').toLowerCase();
                break;
            case 'visited':
                aVal = a.arrived_at ? 1 : 0;
                bVal = b.arrived_at ? 1 : 0;
                break;
            case 'quotation':
                aVal = parseFloat(a.quotations?.[0]?.total_amount || 0);
                bVal = parseFloat(b.quotations?.[0]?.total_amount || 0);
                break;
            case 'invoice':
                aVal = parseFloat(a.sales_invoices?.[0]?.total_amount || 0);
                bVal = parseFloat(b.sales_invoices?.[0]?.total_amount || 0);
                break;
            case 'appliance':
                aVal = (a.appliance || '').toLowerCase();
                bVal = (b.appliance || '').toLowerCase();
                break;
            case 'applianceType':
                aVal = (a.subcategory || '').toLowerCase();
                bVal = (b.subcategory || '').toLowerCase();
                break;
            default:
                return 0;
        }

        if (aVal < bVal) return sortOrder === 'asc' ? -1 : 1;
        if (aVal > bVal) return sortOrder === 'asc' ? 1 : -1;
        return 0;
    });

    return sorted;
};

/**
 * Get initials from name
 */
export const getInitials = (name) => {
    if (!name) return '?';
    const cleanName = name.toLowerCase().trim();
    if (cleanName.includes('v.d') || cleanName.includes('vd') || cleanName.includes('sakinaka') || cleanName.includes('v d gupta')) {
        return 'VD';
    }
    return name
        .split(' ')
        .map(n => n[0])
        .join('')
        .toUpperCase()
        .substring(0, 2);
};

/**
 * Canonical kanban column order for 9-status lifecycle.
 * Import this wherever columns need to be sorted in the correct flow sequence.
 */
export const STATUS_ORDER = [
    'enquiry',
    'new_job_request',
    'scheduled',
    'diagnosing_quoting',
    'awaiting_company_approval',
    'quotation_sent',
    'parts_ordered',
    'work_in_progress',
    'cx_reschedule',
    'cancelled',
    'closed',
    // legacy — map to nearest canonical slot for display
    'booking_request',
    'assigned',
    'in-progress',
    'quotation-sent',
];

/**
 * Get status color — updated for 9-status lifecycle.
 */
export const getStatusColor = (status) => {
    const colors = {
        // ── Canonical 9-status values ──
        'enquiry':            '#94a3b8',
        'new_job_request':    '#f59e0b',
        'scheduled':          '#38bdf8',
        'diagnosing_quoting': '#8b5cf6',
        'awaiting_company_approval': '#f59e0b',
        'quotation_sent':     '#a78bfa',
        'parts_ordered':      '#f97316',
        'work_in_progress':   '#10b981',
        'cx_reschedule':      '#06b6d4',
        'cancelled':          '#ef4444',
        'closed':             '#10b981',
        // ── Legacy fallbacks ──
        'pending':            '#f59e0b',
        'booking_request':    '#f59e0b',
        'assigned':           '#3b82f6',
        'in-progress':        '#8b5cf6',
        'completed':          '#10b981',
    };
    return colors[status] || '#6b7280';
};

/**
 * Check if date is overdue
 */
export const isOverdue = (dueDate) => {
    if (!dueDate) return false;
    const dateObj = new Date(dueDate);
    const today = new Date();
    // Only count as overdue if it's strictly before today (yesterday or earlier)
    // If it is today, it's not overdue yet usually, but strict inequality < today includes earlier today.
    // Let's use start of day comparison to be safe, or just raw formatting.
    // Simple comparison:
    return dateObj < today;
};

/**
 * Get background gradient color for technician badge
 */
export const getTechnicianColor = (name) => {
    if (!name || name === 'Unassigned') {
        return 'linear-gradient(135deg, #64748b, #475569)';
    }
    const cleanName = name.toLowerCase().trim();
    if (cleanName.includes('kunal') || cleanName.includes('bajaj') || cleanName === 'kb') {
        return 'linear-gradient(135deg, #3b82f6, #1d4ed8)';
    }
    if (cleanName.includes('v.d') || cleanName.includes('vd') || cleanName.includes('sakinaka')) {
        return 'linear-gradient(135deg, #f59e0b, #b45309)'; // Golden yellow/amber gradient
    }
    if (cleanName.includes('vinod') || cleanName.includes('gupta') || cleanName === 'vg') {
        return 'linear-gradient(135deg, #ec4899, #be185d)';
    }
    if (cleanName.includes('sandeep') || cleanName.includes('yadav')) {
        return 'linear-gradient(135deg, #10b981, #047857)';
    }
    if (cleanName.includes('arjun') || cleanName.includes('ruby')) {
        return 'linear-gradient(135deg, #f97316, #c2410c)';
    }
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
        hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = Math.abs(hash) % 360;
    return `linear-gradient(135deg, hsl(${hue}, 65%, 45%), hsl(${(hue + 35) % 360}, 70%, 35%))`;
};
