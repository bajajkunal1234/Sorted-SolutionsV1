'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Plus, Grid, Columns, Table as TableIcon, List, Settings, Map, Loader2 } from 'lucide-react';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import dynamic from 'next/dynamic';
import JobCard from './JobCard';
import JobDetailModal from './JobDetailModal';
import CreateJobForm from './CreateJobForm';
import JobsCardView from './jobs/JobsCardView';
import JobsTableView from './jobs/JobsTableView';
import JobsListView from './jobs/JobsListView';

const JobsMapView = dynamic(() => import('./jobs/JobsMapView'), { ssr: false });
import BookingReviewModal from './jobs/BookingReviewModal';
import { jobsAPI } from '@/lib/adminAPI';
import { supabase } from '@/lib/supabase';
import { sortJobs, groupJobsBy, STATUS_ORDER } from '@/lib/utils/helpers';
import RepairCalculator from '@/components/common/RepairCalculator';
import JobsSearchPanel from '@/components/shared/JobsSearchPanel';

// ─── Helpers ──────────────────────────────────────────────────────
const VIEWS_API = '/api/admin/job-views';

const DEFAULTS = { viewType: 'kanban', groupBy: 'none', sortBy: 'dueDate', sortOrder: 'asc', activeTags: [] };

const DEFAULT_VISIBLE_COLUMNS = {
    job: true,
    customer: true,
    locality: true,
    brand: true,
    appliance: true,
    applianceType: true,
    technician: true,
    dueDate: true,
    scheduledTime: true,
    visited: true,
    quotation: true,
    invoice: true,
    status: true
};

const COLUMN_LABELS = {
    job: 'Job',
    customer: 'Customer',
    locality: 'Locality',
    brand: 'Brand',
    appliance: 'Appliance',
    applianceType: 'Appliance Type',
    technician: 'Technician',
    dueDate: 'Due Date',
    scheduledTime: 'Scheduled Time',
    visited: 'Visited?',
    quotation: 'Quotation',
    invoice: 'Invoice',
    status: 'Status'
};

/** Generate a random short id */
const uid = () => Math.random().toString(36).slice(2, 9);

/** Returns true only when active filter tags explicitly exclude both closed and cancelled jobs. */
function doesViewExcludeClosedAndCancelled(tags = []) {
    if (!Array.isArray(tags) || tags.length === 0) return false;
    let excludesClosed = false;
    let excludesCancelled = false;
    for (const tag of tags) {
        if (tag?.type === 'custom' && Array.isArray(tag.conditions)) {
            for (const cond of tag.conditions) {
                const val = String(cond?.value || '').toLowerCase();
                if (cond?.field === 'status' && cond?.operator === 'is_not') {
                    if (val === 'closed') excludesClosed = true;
                    if (val === 'cancelled') excludesCancelled = true;
                } else if (cond?.field === 'status' && cond?.operator === 'is' && val && val !== 'closed' && val !== 'cancelled') {
                    excludesClosed = true;
                    excludesCancelled = true;
                }
            }
        } else if (tag?.type === 'preset' && tag.filter?.status) {
            const st = String(tag.filter.status).toLowerCase();
            if (st !== 'closed' && st !== 'cancelled') {
                excludesClosed = true;
                excludesCancelled = true;
            }
        }
    }
    return excludesClosed && excludesCancelled;
}

/** Apply tag-based filters + search to job list */
function applyTags(jobs, tags, searchTerm) {
    const safeJobs = Array.isArray(jobs) ? jobs : [];
    let result = [...safeJobs];
    if (searchTerm) {
        const term = searchTerm.toLowerCase();
        result = result.filter(j => {
            const prop = j.property || {};
            const propStr = typeof prop === 'string'
                ? prop
                : `${prop.flat_number || ''} ${prop.building_name || ''} ${prop.address || ''} ${prop.locality || ''} ${prop.pincode || ''} ${prop.property_name || ''}`;
            
            return (
                (j.description || j.jobName || '').toLowerCase().includes(term) ||
                (j.job_number || '').toLowerCase().includes(term) ||
                (j.customer?.name || '').toLowerCase().includes(term) ||
                (j.customer?.mobile || j.customer?.phone || '').toLowerCase().includes(term) ||
                (j.technician?.name || j.assignedToName || '').toLowerCase().includes(term) ||
                (j.locality || '').toLowerCase().includes(term) ||
                propStr.toLowerCase().includes(term)
            );
        });
    }
    const safeTags = Array.isArray(tags) ? tags : [];
    for (const tag of safeTags) {
        if (tag.type === 'preset') {
            const f = tag.filter;
            if (f._preset === 'dueToday') {
                result = result.filter(j => new Date(j.scheduled_date || j.dueDate).toDateString() === new Date().toDateString());
            } else if (f._preset === 'overdue') {
                result = result.filter(j => {
                    const d = new Date(j.scheduled_date || j.dueDate); d.setHours(0, 0, 0, 0);
                    const today = new Date(); today.setHours(0, 0, 0, 0);
                    return d < today;
                });
            } else {
                if (f.status)   result = result.filter(j => j.status === f.status);
                if (f.priority) result = result.filter(j => (j.priority || 'normal') === f.priority);
            }
        } else if (tag.type === 'custom' && tag.conditions) {
            for (const cond of tag.conditions) {
                result = result.filter(j => {
                    let fv = '';
                    switch (cond.field) {
                        case 'status':      fv = j.status || ''; break;
                        case 'priority':    fv = j.priority || 'normal'; break;
                        case 'locality':    fv = j.locality || j.property?.address?.locality || ''; break;
                        case 'customer':    fv = j.customer?.name || ''; break;
                        case 'assignee':    fv = j.technician?.name || j.assignedToName || ''; break;
                        case 'dueDate':     fv = j.scheduled_date || j.dueDate || ''; break;
                        case 'scheduledTime': {
                            let bd = {};
                            if (j.status === 'booking_request' || j.status === 'new_job_request' || j.status === 'enquiry') {
                                try { bd = JSON.parse(j.notes || '{}'); } catch(e){}
                            }
                            fv = bd.schedule?.slot || j.scheduled_time || '';
                            break;
                        }
                        case 'createdDate': fv = j.created_at || ''; break;
                    }
                    const v = cond.value.toLowerCase(), val = (fv || '').toLowerCase();
                    switch (cond.operator) {
                        case 'is':           return val === v;
                        case 'is_not':       return val !== v;
                        case 'contains':     return val.includes(v);
                        case 'not_contains': return !val.includes(v);
                        case 'before':       return fv && new Date(fv) < new Date(cond.value);
                        case 'after':        return fv && new Date(fv) > new Date(cond.value);
                        default:             return true;
                    }
                });
            }
        }
    }
    return result;
}

// ─── Component ────────────────────────────────────────────────────
function JobsTab({ jobToOpen, onJobOpened, initialViewType, initialActiveTags, initialViewNameToOpen, headerRight = null, onClearInitial }) {
    const [jobs, setJobs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isSyncing, setIsSyncing] = useState(false);
    const jobsCountRef = useRef(0);
    useEffect(() => {
        jobsCountRef.current = jobs.length;
    }, [jobs.length]);
    const [error, setError] = useState(null);
    const [selectedJob, setSelectedJob] = useState(null);
    const [editJobFormJob, setEditJobFormJob] = useState(null);
    const [calculatorJob, setCalculatorJob] = useState(null);
    const [showCreateForm, setShowCreateForm] = useState(false);
    const [reviewBooking, setReviewBooking] = useState(null);
    const [saveStatus, setSaveStatus] = useState(null);
    const [jobSaveToast, setJobSaveToast] = useState(null);
    const toastTimerRef = useRef(null);

    const showJobToast = (msg) => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setJobSaveToast(msg);
        toastTimerRef.current = setTimeout(() => {
            setJobSaveToast(null);
            toastTimerRef.current = null;
        }, 2500);
    };

    useEffect(() => () => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    }, []);

    // Active view state
    const [viewType, setViewType] = useState(DEFAULTS.viewType);
    const [groupBy, setGroupBy] = useState(DEFAULTS.groupBy);
    const [sortBy, setSortBy] = useState(DEFAULTS.sortBy);
    const [sortOrder, setSortOrder] = useState(DEFAULTS.sortOrder);
    const [searchTerm, setSearchTerm] = useState('');
    const [activeTags, setActiveTags] = useState([]);

    // Column visibility for Table View with robust hydration & localStorage persistence
    const [visibleColumns, setVisibleColumns] = useState(() => {
        if (typeof window !== 'undefined') {
            try {
                const saved = localStorage.getItem('admin_jobs_visible_columns');
                if (saved) {
                    const parsed = JSON.parse(saved);
                    if (typeof parsed === 'object' && parsed !== null) {
                        return { ...DEFAULT_VISIBLE_COLUMNS, ...parsed };
                    }
                }
            } catch (e) {
                console.error('Failed to load visible columns from localStorage', e);
            }
        }
        return DEFAULT_VISIBLE_COLUMNS;
    });

    const isColumnsLoadedRef = useRef(false);

    // Guaranteed client-side load on mount (runs after SSR hydration to prevent default overwrites)
    useEffect(() => {
        if (typeof window !== 'undefined') {
            try {
                const saved = localStorage.getItem('admin_jobs_visible_columns');
                if (saved) {
                    const parsed = JSON.parse(saved);
                    if (typeof parsed === 'object' && parsed !== null) {
                        setVisibleColumns(prev => ({ ...DEFAULT_VISIBLE_COLUMNS, ...parsed }));
                    }
                }
            } catch (e) {
                console.error('Failed to load visible columns from localStorage on mount', e);
            } finally {
                isColumnsLoadedRef.current = true;
            }
        }
    }, []);

    // Save column visibility to localStorage whenever it changes, but ONLY after initial load completes
    useEffect(() => {
        if (!isColumnsLoadedRef.current) return;
        if (typeof window !== 'undefined') {
            try {
                localStorage.setItem('admin_jobs_visible_columns', JSON.stringify(visibleColumns));
            } catch (e) {
                console.error('Failed to save visible columns to localStorage', e);
            }
        }
    }, [visibleColumns]);

    // Direct toggle helper that saves synchronously to localStorage immediately upon click
    const toggleColumnVisibility = (col) => {
        setVisibleColumns(prev => {
            const currentVal = prev[col] !== undefined ? prev[col] : (DEFAULT_VISIBLE_COLUMNS[col] !== false);
            const updated = {
                ...DEFAULT_VISIBLE_COLUMNS,
                ...prev,
                [col]: !currentVal
            };
            if (typeof window !== 'undefined') {
                try {
                    localStorage.setItem('admin_jobs_visible_columns', JSON.stringify(updated));
                } catch (e) {
                    console.error('Failed to immediately save column toggle to localStorage', e);
                }
            }
            return updated;
        });
    };

    const [showColumnDropdown, setShowColumnDropdown] = useState(false);

    // Close column dropdown on click outside
    useEffect(() => {
        if (!showColumnDropdown) return;
        const handleOutsideClick = (e) => {
            if (!e.target.closest('.column-toggler-container-admin')) {
                setShowColumnDropdown(false);
            }
        };
        document.addEventListener('click', handleOutsideClick);
        return () => document.removeEventListener('click', handleOutsideClick);
    }, [showColumnDropdown]);

    // Named saved views
    const [savedViews, setSavedViews] = useState([]);
    const [viewsLoaded, setViewsLoaded] = useState(false);
    
    // Store whether we mounted with deep link overrides to prevent default views fetch overriding them
    const hasDeepLinkRef = useRef(!!(initialViewType || initialActiveTags || initialViewNameToOpen));
    const activeTagsRef = useRef(activeTags);
    const searchTermRef = useRef(searchTerm);
    const loadedScopeRef = useRef(null); // 'active' | 'all' | null
    const viewsResolvedRef = useRef(hasDeepLinkRef.current);
    const lastFetchAtRef = useRef(0);
    const realtimeSyncTimerRef = useRef(null);

    useEffect(() => {
        activeTagsRef.current = activeTags;
        searchTermRef.current = searchTerm;
    }, [activeTags, searchTerm]);

    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

    // ── Load saved views from Supabase on mount ───────────────────
    useEffect(() => {
        let isCancelled = false;
        const load = async () => {
            try {
                const res = await fetch(VIEWS_API);
                const json = await res.json();
                if (isCancelled) return;
                if (json.success && Array.isArray(json.data)) {
                    setSavedViews(json.data);
                    // auto-apply default view ONLY if not overridden by a deep-link navigation shortcut
                    if (!hasDeepLinkRef.current) {
                        const def = json.data.find(v => v.isDefault);
                        if (def?.config) {
                            applyViewConfig(def.config);
                            activeTagsRef.current = def.config.activeTags || [];
                        }
                    }
                }
            } catch { /* silently fail */ }
            finally {
                viewsResolvedRef.current = true;
                if (!isCancelled) setViewsLoaded(true);
            }
        };
        load();
        return () => { isCancelled = true; };
    }, []);

    const applyViewConfig = (config) => {
        if (!config) return;
        if (config.viewType)   setViewType(config.viewType);
        if (config.groupBy)    setGroupBy(config.groupBy);
        if (config.sortBy)     setSortBy(config.sortBy);
        if (config.sortOrder)  setSortOrder(config.sortOrder);
        if (config.activeTags) setActiveTags(config.activeTags);
        if (config.visibleColumns) setVisibleColumns(prev => ({ ...prev, ...config.visibleColumns }));
    };

    // ── Save helpers ──────────────────────────────────────────────
    const persistViews = async (views) => {
        setSavedViews(views);
        try {
            await fetch(VIEWS_API, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ views }),
            });
        } catch (e) { console.error('persist views failed', e); }
    };

    const handleSaveNamedView = async (name) => {
        setSaveStatus('saving');
        const config = { viewType, groupBy, sortBy, sortOrder, activeTags, visibleColumns };
        const existing = savedViews.find(v => v.name.toLowerCase() === name.toLowerCase());
        let updated;
        if (existing) {
            // overwrite same-name view
            updated = savedViews.map(v => v.name.toLowerCase() === name.toLowerCase() ? { ...v, config } : v);
        } else {
            const isFirst = savedViews.length === 0;
            updated = [...savedViews, { id: uid(), name, isDefault: isFirst, config }];
        }
        await persistViews(updated);
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus(null), 2000);
    };

    const handleApplyView = (view) => applyViewConfig(view.config);

    const handleDeleteView = async (id) => {
        const updated = savedViews.filter(v => v.id !== id);
        // if we deleted the default, make the first one default
        if (savedViews.find(v => v.id === id)?.isDefault && updated.length > 0) {
            updated[0] = { ...updated[0], isDefault: true };
        }
        await persistViews(updated);
    };

    const handleSetDefaultView = async (id) => {
        const updated = savedViews.map(v => ({ ...v, isDefault: v.id === id }));
        await persistViews(updated);
    };

    // ── Fetch jobs ────────────────────────────────────────────────
    const fetchJobs = useCallback(async (force = false, isBackground = false, opts = {}) => {
        try {
            if (!isBackground && jobsCountRef.current === 0) {
                setLoading(true);
            } else if (isBackground) {
                setIsSyncing(true);
            }
            const wantAll = Boolean(
                opts.includeAll ||
                (viewsResolvedRef.current && !doesViewExcludeClosedAndCancelled(activeTagsRef.current))
            );
            const useActiveOnly = opts.excludeStatuses !== undefined
                ? opts.excludeStatuses
                : (!wantAll ? 'closed,cancelled' : '');

            const filters = {
                ...(force ? { _t: Date.now() } : {}),
                ...(useActiveOnly ? { exclude_statuses: useActiveOnly } : {}),
            };
            const data = await jobsAPI.getAll(filters);
            loadedScopeRef.current = useActiveOnly ? 'active' : 'all';
            lastFetchAtRef.current = Date.now();
            setJobs(data || []);
            setError(null);
        } catch (err) {
            if (jobsCountRef.current === 0) {
                setError(`Failed to load jobs: ${err.message || 'Unknown error'}`);
            } else {
                console.warn('[JobsTab] Background jobs sync failed:', err);
            }
        } finally {
            setLoading(false);
            setIsSyncing(false);
        }
    }, []);

    const scheduleBackgroundSync = useCallback((delayMs = 1500) => {
        if (realtimeSyncTimerRef.current) {
            clearTimeout(realtimeSyncTimerRef.current);
        }
        realtimeSyncTimerRef.current = setTimeout(() => {
            realtimeSyncTimerRef.current = null;
            fetchJobs(true, true);
        }, delayMs);
    }, [fetchJobs]);

    useEffect(() => {
        // Initial load: when no deep-link view overrides, fetch active jobs immediately (~8 KB instead of 4.66 MB)
        const deepLinkExcludesClosed = doesViewExcludeClosedAndCancelled(initialActiveTags || []);
        if (!hasDeepLinkRef.current || deepLinkExcludesClosed) {
            fetchJobs(false, false, { excludeStatuses: 'closed,cancelled' });
        } else {
            fetchJobs(false, false, { includeAll: true });
        }
    }, [fetchJobs]);

    // If user clears Kunal View / adds Closed/Cancelled filter / default view needs full history, upgrade cleanly to all jobs
    useEffect(() => {
        if (!viewsLoaded && !viewsResolvedRef.current) return;
        const needsClosedOrCancelled = !doesViewExcludeClosedAndCancelled(activeTags);
        if (needsClosedOrCancelled && loadedScopeRef.current !== 'all') {
            fetchJobs(false, jobsCountRef.current > 0, { includeAll: true });
        }
    }, [activeTags, savedViews, viewsLoaded, fetchJobs]);

    // Real-time synchronization & auto-refresh for Admin (debounced, silent in background)
    useEffect(() => {
        if (typeof window === 'undefined') return;

        // 1. Supabase Postgres changes for instantaneous updates (debounced background update)
        const channel = supabase
            .channel('admin:jobs-realtime-feed')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'jobs' },
                () => {
                    scheduleBackgroundSync(1500);
                }
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'accounts' },
                () => {
                    scheduleBackgroundSync(2000);
                }
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'properties' },
                () => {
                    scheduleBackgroundSync(2000);
                }
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'customer_properties' },
                () => {
                    scheduleBackgroundSync(2000);
                }
            )
            .subscribe();

        // 2. 60-second polling safety net (only while tab is visible)
        const pollInterval = setInterval(() => {
            if (typeof document === 'undefined' || document.visibilityState === 'visible') {
                fetchJobs(true, true);
            }
        }, 60000);

        // 3. Tab resume / focus refresh (throttled to avoid redundant reloads)
        const handleRefresh = () => {
            if (Date.now() - lastFetchAtRef.current < 8000) return;
            scheduleBackgroundSync(300);
        };
        const handleAccountOrPropUpdated = () => {
            scheduleBackgroundSync(500);
        };
        window.addEventListener('refresh-active-tab', handleRefresh);
        window.addEventListener('account-updated', handleAccountOrPropUpdated);
        window.addEventListener('property-updated', handleAccountOrPropUpdated);

        return () => {
            if (realtimeSyncTimerRef.current) clearTimeout(realtimeSyncTimerRef.current);
            supabase.removeChannel(channel);
            clearInterval(pollInterval);
            window.removeEventListener('refresh-active-tab', handleRefresh);
            window.removeEventListener('account-updated', handleAccountOrPropUpdated);
            window.removeEventListener('property-updated', handleAccountOrPropUpdated);
        };
    }, [fetchJobs, scheduleBackgroundSync]);

    // Reliable job opener for notifications and deep links
    useEffect(() => {
        if (!jobToOpen) return;

        let isMounted = true;
        const targetId = typeof jobToOpen === 'string' ? jobToOpen.trim() : (jobToOpen.id || jobToOpen.job_number);
        if (!targetId) return;

        const findAndOpen = async () => {
            const strTarget = String(targetId).trim();
            const cleanTarget = strTarget.toLowerCase().replace(/^(job-?)/, '');

            const matchJob = (list) => (list || []).find(job => 
                String(job.id) === strTarget || 
                String(job.job_number) === strTarget ||
                (job.job_number && String(job.job_number).toLowerCase() === strTarget.toLowerCase()) ||
                (job.job_number && String(job.job_number).toLowerCase().replace(/^(job-?)/, '') === cleanTarget)
            );

            // 1. Try currently loaded jobs
            let j = matchJob(jobs);

            // 2. If not found in local memory, fetch the single job directly (~5 KB instead of full jobs list)
            if (!j) {
                try {
                    const directJob = await jobsAPI.getById(strTarget);
                    if (isMounted && directJob?.id) {
                        j = directJob;
                    }
                } catch {
                    // Fallback to refreshing full jobs list only if direct lookup failed
                    try {
                        const freshJobs = await jobsAPI.getAll({ _t: Date.now(), exclude_statuses: '' });
                        if (isMounted && Array.isArray(freshJobs)) {
                            loadedScopeRef.current = 'all';
                            setJobs(freshJobs);
                            j = matchJob(freshJobs);
                        }
                    } catch (fetchErr) {
                        console.warn('[JobsTab] Failed to fetch fresh jobs for jobToOpen:', fetchErr);
                    }
                }
            }

            if (isMounted) {
                if (j) {
                    if (j.status === 'booking_request' || j.status === 'new_job_request' || j.status === 'enquiry') {
                        setReviewBooking(j);
                    } else {
                        setSelectedJob(j);
                    }
                } else {
                    console.warn('[JobsTab] Could not locate job to open with ID:', targetId);
                }
                if (onJobOpened) onJobOpened();
            }
        };

        findAndOpen();

        return () => { isMounted = false; };
    }, [jobToOpen, jobs, onJobOpened]);

    // Handle cross-tab deep-linking for map view, tag filters, or saved view loading
    useEffect(() => {
        if (initialViewNameToOpen) {
            if (savedViews.length > 0) {
                const view = savedViews.find(v => v.name.toLowerCase() === initialViewNameToOpen.toLowerCase());
                if (view) {
                    applyViewConfig(view.config);
                    if (initialViewType) {
                        setViewType(initialViewType);
                    }
                }
                if (onClearInitial) onClearInitial();
            }
            // Do not run the fallback logic or clear initial parameters if savedViews is still loading
            return;
        }

        // Normal deep linking when view name is not specified
        if (initialViewType) {
            setViewType(initialViewType);
        }
        if (initialActiveTags) {
            setActiveTags(initialActiveTags);
        }
        if (initialViewType || initialActiveTags) {
            if (onClearInitial) onClearInitial();
        }
    }, [initialViewNameToOpen, savedViews, initialViewType, initialActiveTags, onClearInitial]);

    // ── Processing ────────────────────────────────────────────────
    const processedJobs = useMemo(() => {
        const filtered = applyTags(jobs, activeTags, searchTerm);
        return sortJobs(filtered, sortBy, sortOrder);
    }, [jobs, activeTags, searchTerm, sortBy, sortOrder]);

    const filterKey = useMemo(() => {
        return `${searchTerm}_${activeTags.join(',')}_${sortBy}_${sortOrder}`;
    }, [searchTerm, activeTags, sortBy, sortOrder]);

    const effectiveGroupBy = viewType === 'kanban' && (groupBy === 'none' || !groupBy) ? 'status' : (groupBy || 'none');

    const groupedJobs = useMemo(() => {
        const raw = groupJobsBy(processedJobs, effectiveGroupBy);
        if (effectiveGroupBy !== 'status') return raw;
        // Sort columns in canonical 9-status lifecycle order
        const ordered = {};
        STATUS_ORDER.forEach(statusKey => {
            // groupJobsBy title-cases the status key for the group name
            const groupName = statusKey.replace(/_/g, ' ').replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
            if (raw[groupName]) ordered[groupName] = raw[groupName];
        });
        // Append any remaining groups not in STATUS_ORDER (safety net)
        Object.keys(raw).forEach(k => { if (!ordered[k]) ordered[k] = raw[k]; });
        return ordered;
    }, [processedJobs, effectiveGroupBy]);

    // ── Sorting callback for Table View headers ──
    const handleSort = (key) => {
        if (sortBy === key) {
            setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
        } else {
            setSortBy(key);
            setSortOrder('asc');
        }
    };

    // ── Tag management ────────────────────────────────────────────
    const handleAddTag = (tag) => setActiveTags(prev => [...prev.filter(t => t.id !== tag.id), tag]);
    const handleRemoveTag = (id) => setActiveTags(prev => prev.filter(t => t.id !== id));

    const handleResetView = () => {
        setViewType(DEFAULTS.viewType); setGroupBy(DEFAULTS.groupBy);
        setSortBy(DEFAULTS.sortBy); setSortOrder(DEFAULTS.sortOrder);
        setActiveTags([]); setSearchTerm('');
    };

    // ── Drag & Drop ───────────────────────────────────────────────
    const handleDragEnd = async ({ active, over }) => {
        if (!over) return;
        if (groupBy !== 'status') {
            alert('Drag & drop is only supported when grouped by Status.');
            return;
        }

        let targetStatus = over.id;
        
        // If dropped over a job card, get the status of that job
        const overJob = jobs.find(j => j.id === over.id);
        if (overJob) {
            targetStatus = overJob.status;
        } else {
            // Normalise: column group names are title-cased — convert back to snake_case status value
            targetStatus = targetStatus.toLowerCase().replace(/ /g, '_');
        }

        if (active.id === over.id || !targetStatus) return;

        const prev = [...jobs];
        setJobs(j => j.map(jj => jj.id === active.id ? { ...jj, status: targetStatus } : jj));
        try { await jobsAPI.update(active.id, { status: targetStatus }); }
        catch { setJobs(prev); alert('Failed to update job status.'); }
    };

    // ── CRUD ──────────────────────────────────────────────────────
    const handleCreateJob   = async (newJob) => {
        try {
            const created = await jobsAPI.create(newJob);
            if (created?.id) {
                setJobs(prev => [created, ...prev.filter(j => j.id !== created.id)]);
            }
            setShowCreateForm(false);
            scheduleBackgroundSync(500);
        } catch (err) {
            alert('Failed to create job: ' + err.message);
        }
    };
    const handleUpdateJob   = async (updated, keepOpen = false) => {
        if (updated === 'deleted') {
            setJobs(prev => prev.filter(j => j.id !== selectedJob?.id));
            setSelectedJob(null);
            showJobToast('Job deleted');
            scheduleBackgroundSync(500);
            return true;
        }
        try {
            const saved = await jobsAPI.update(updated.id, updated);
            setJobs(prev => prev.map(j => j.id === updated.id ? { ...j, ...updated, ...(saved || {}) } : j));
            if (keepOpen) {
                setSelectedJob(prev => prev ? { ...prev, ...updated, ...(saved || {}) } : updated);
            } else {
                setSelectedJob(null);
            }
            showJobToast('Job changes saved');
            scheduleBackgroundSync(1200);
            return true;
        } catch (err) {
            alert('Failed to update job: ' + err.message);
            return false;
        }
    };
    const handleUpdateJobFromForm = async (updated) => {
        try {
            const targetId = editJobFormJob.id;
            const saved = await jobsAPI.update(targetId, updated);
            setJobs(prev => prev.map(j => j.id === targetId ? { ...j, ...updated, ...(saved || {}) } : j));
            setEditJobFormJob(null);
            scheduleBackgroundSync(800);
        } catch (err) {
            alert('Failed to update job: ' + err.message);
        }
    };

    const handleJobClick    = (job) => { 
        if ((job.status === 'booking_request' || job.status === 'new_job_request' || job.status === 'enquiry') && job.source !== 'customer_app') {
            setReviewBooking(job); 
        } else if ((job.status === 'booking_request' || job.status === 'new_job_request') && job.source === 'customer_app') {
            setEditJobFormJob(job);
        } else {
            setSelectedJob(job); 
        }
    };

    return (
        <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>

            {/* ── Row 1: Title + Search ── */}
            <div className="tab-header-row" style={{ padding: '8px 12px', backgroundColor: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-primary)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="tab-title" style={{ fontSize: 'var(--font-size-lg)', fontWeight: 600, color: 'var(--text-primary)', flexShrink: 0 }}>Jobs</span>
                <JobsSearchPanel
                    searchTerm={searchTerm} onSearchChange={setSearchTerm}
                    groupBy={groupBy} onGroupByChange={setGroupBy}
                    sortBy={sortBy} onSortByChange={setSortBy}
                    sortOrder={sortOrder} onSortOrderChange={setSortOrder}
                    activeTags={activeTags} onAddTag={handleAddTag} onRemoveTag={handleRemoveTag}
                    savedViews={savedViews}
                    onSaveNamedView={handleSaveNamedView}
                    onApplyView={handleApplyView}
                    onDeleteView={handleDeleteView}
                    onSetDefaultView={handleSetDefaultView}
                    saveStatus={saveStatus}
                    onResetView={handleResetView}
                    showAssignee={true}
                    hideSortGroup={viewType === 'map'}
                />
                {headerRight && (
                    <div className="tab-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: 'auto', flexShrink: 0 }}>
                        {headerRight}
                    </div>
                )}
            </div>

            {/* ── Row 2: View Types + Refresh + Count + Create ── */}
            <div className="tab-controls-row" style={{ padding: '6px 12px', backgroundColor: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                {/* View Type toggles */}
                <div style={{ display: 'flex', gap: '4px' }}>
                    {[{ type: 'kanban', Icon: Columns, label: 'Kanban' }, { type: 'card', Icon: Grid, label: 'Cards' }, { type: 'table', Icon: TableIcon, label: 'Table' }, { type: 'list', Icon: List, label: 'List' }, { type: 'map', Icon: Map, label: 'Map' }].map(({ type, Icon, label }) => (
                        <button key={type} onClick={() => setViewType(type)} title={label}
                            style={{ padding: '5px 10px', border: '1px solid var(--border-primary)', borderRadius: '6px', backgroundColor: viewType === type ? '#6366f1' : 'transparent', color: viewType === type ? 'white' : '#94a3b8', display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer', fontSize: '12px', transition: 'all 0.15s' }}>
                            <Icon size={13} />{label}
                        </button>
                    ))}
                </div>

                <div style={{ flex: 1 }} />

                {/* Refresh + Count */}
                <button
                    onClick={() => fetchJobs(true, false)}
                    title="Refresh jobs"
                    style={{ padding: '4px 10px', fontSize: '12px', cursor: 'pointer', border: '1px solid var(--border-primary)', borderRadius: '6px', backgroundColor: 'transparent', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '5px' }}
                >
                    {isSyncing ? <Loader2 size={12} className="animate-spin" /> : '↻'} Refresh
                </button>

                {/* Columns Selection Dropdown (Table View only) */}
                {viewType === 'table' && (
                    <div className="column-toggler-container-admin" style={{ position: 'relative' }}>
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                setShowColumnDropdown(!showColumnDropdown);
                            }}
                            style={{
                                padding: '5px 10px',
                                backgroundColor: 'transparent',
                                border: '1px solid var(--border-primary)',
                                borderRadius: '6px',
                                color: '#94a3b8',
                                cursor: 'pointer',
                                fontSize: '12px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '5px',
                                transition: 'all 0.15s'
                            }}
                        >
                            <Settings size={13} />
                            <span>Columns</span>
                        </button>
                        {showColumnDropdown && (
                            <div style={{
                                position: 'absolute',
                                top: '100%',
                                right: 0,
                                marginTop: '4px',
                                backgroundColor: 'var(--bg-secondary)',
                                border: '1px solid var(--border-primary)',
                                borderRadius: 'var(--radius-md)',
                                boxShadow: 'var(--shadow-lg)',
                                padding: '8px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '4px',
                                minWidth: '160px',
                                zIndex: 110
                            }}>
                                <div style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-tertiary)', padding: '2px 8px', borderBottom: '1px solid var(--border-primary)', marginBottom: '4px' }}>
                                    Toggle Columns
                                </div>
                                {Object.keys(DEFAULT_VISIBLE_COLUMNS).map(col => (
                                    <label
                                        key={col}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '8px',
                                            fontSize: 'var(--font-size-xs)',
                                            color: 'var(--text-primary)',
                                            cursor: 'pointer',
                                            padding: '4px 8px',
                                            borderRadius: '4px',
                                            transition: 'background-color 0.2s'
                                        }}
                                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--bg-elevated)'}
                                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={visibleColumns[col] !== false}
                                            onChange={() => toggleColumnVisibility(col)}
                                            style={{ cursor: 'pointer' }}
                                        />
                                        <span>
                                            {COLUMN_LABELS[col] || col}
                                        </span>
                                    </label>
                                ))}
                            </div>
                        )}
                    </div>
                )}
                <span style={{ fontSize: '12px', color: '#64748b', whiteSpace: 'nowrap' }}>
                    {processedJobs.length} / {jobs.length} jobs
                </span>

                {/* Create */}
                <button className="btn btn-primary" onClick={() => setShowCreateForm(true)} style={{ padding: '6px 14px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                    <Plus size={14} /> Create
                </button>
            </div>

            {/* Off-Rate-Card Company Quote Approval Alert Bar */}
            {jobs.some(j => j.status === 'awaiting_company_approval') && (() => {
                const pendingApprovals = jobs.filter(j => j.status === 'awaiting_company_approval');
                return (
                    <div style={{
                        padding: '8px 14px',
                        backgroundColor: 'rgba(245, 158, 11, 0.14)',
                        borderBottom: '1px solid rgba(245, 158, 11, 0.35)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        flexWrap: 'wrap',
                        fontSize: '12.5px',
                    }}>
                        <span style={{ color: '#fbbf24', fontWeight: 700 }}>
                            {pendingApprovals.length} Job{pendingApprovals.length > 1 ? 's' : ''} awaiting Company off-catalog quote approval
                        </span>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {pendingApprovals.slice(0, 4).map(pj => (
                                <button
                                    key={pj.id}
                                    type="button"
                                    onClick={() => handleJobClick(pj)}
                                    style={{
                                        padding: '4px 10px',
                                        borderRadius: 6,
                                        border: '1px solid rgba(245, 158, 11, 0.5)',
                                        backgroundColor: 'rgba(245, 158, 11, 0.2)',
                                        color: '#fef3c7',
                                        fontSize: '11.5px',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                    }}
                                >
                                    Review #{pj.job_number || pj.id?.slice(0, 6)}
                                </button>
                            ))}
                        </div>
                    </div>
                );
            })()}

            {/* ── Content ── */}
            <div style={{ flex: 1, overflow: 'auto' }}>
                {loading && jobs.length === 0 && <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>Loading jobs...</div>}
                {!loading && error && jobs.length === 0 && <div style={{ textAlign: 'center', padding: '3rem', color: '#ef4444' }}>{error}</div>}
                {(!loading || jobs.length > 0) && (
                    <>
                        {viewType === 'card' && <JobsCardView jobs={processedJobs} onJobClick={handleJobClick} />}
                        {viewType === 'kanban' && (
                            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                                <div className="kanban-container">
                                    <div className="kanban-board">
                                        {Object.entries(groupedJobs).map(([groupName, groupJobsList]) => (
                                            <div key={groupName} className="kanban-column">
                                                <div className="kanban-column-header">
                                                    <h3 className="kanban-column-title">{groupName}</h3>
                                                    <span className="kanban-column-count">{groupJobsList.length}</span>
                                                </div>
                                                <SortableContext items={groupJobsList.map(j => j.id)} strategy={verticalListSortingStrategy} id={groupName}>
                                                    <div className="kanban-cards">
                                                        {groupJobsList.map(job => (
                                                            <JobCard key={job.id} job={job} onClick={() => handleJobClick(job)} onCalculate={j => setCalculatorJob(j)} />
                                                        ))}
                                                    </div>
                                                </SortableContext>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </DndContext>
                        )}
                        {viewType === 'table' && (
                            <JobsTableView 
                                jobs={processedJobs} 
                                onJobClick={handleJobClick} 
                                visibleColumns={visibleColumns} 
                                groupBy={effectiveGroupBy} 
                                groupedJobs={groupedJobs}
                                sortBy={sortBy}
                                sortOrder={sortOrder}
                                onSort={handleSort}
                            />
                        )}
                        {viewType === 'list'  && <JobsListView  jobs={processedJobs} onJobClick={handleJobClick} />}
                        {viewType === 'map'   && (
                            <JobsMapView 
                                jobs={processedJobs} 
                                filterKey={filterKey}
                                onUpdateJob={handleUpdateJob} 
                                onJobClick={handleJobClick} 
                            />
                        )}
                    </>
                )}
            </div>

            {/* ── Modals ── */}
            {reviewBooking && <BookingReviewModal booking={reviewBooking} onClose={() => setReviewBooking(null)} onConverted={async () => { setReviewBooking(null); await fetchJobs(true); }} onDismissed={async () => { setReviewBooking(null); await fetchJobs(true); }} />}
            {selectedJob   && <JobDetailModal job={selectedJob} onClose={() => setSelectedJob(null)} onUpdate={handleUpdateJob} />}
            {showCreateForm && <CreateJobForm existingJobs={jobs} onClose={() => setShowCreateForm(false)} onCreate={handleCreateJob} />}
            {editJobFormJob && <CreateJobForm existingJob={editJobFormJob} onClose={() => setEditJobFormJob(null)} onCreate={handleUpdateJobFromForm} />}
            {calculatorJob && <RepairCalculator job={calculatorJob} onClose={() => setCalculatorJob(null)} onCreateQuotation={(items) => { const j = calculatorJob; setCalculatorJob(null); setSelectedJob({ ...j, _calculatorItems: items }); }} />}

            {jobSaveToast && (
                <div style={{
                    position: 'fixed',
                    bottom: 'calc(76px + env(safe-area-inset-bottom, 0px))',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    zIndex: 10500,
                    backgroundColor: '#10b981',
                    color: '#ffffff',
                    padding: '10px 18px',
                    borderRadius: '9999px',
                    fontSize: '13px',
                    fontWeight: 700,
                    boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    whiteSpace: 'nowrap',
                    pointerEvents: 'none'
                }}>
                    ✓ {jobSaveToast}
                </div>
            )}
        </div>
    );
}

export default JobsTab;
