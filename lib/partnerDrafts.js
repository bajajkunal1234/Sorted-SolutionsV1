/**
 * Client-side draft & active-view persistence for Sorted Partner App.
 * Stores per-job photo placeholder/URL references, notes, payment modal drafts,
 * and open job/tab identifiers so browser refreshes never discard attached photos.
 */

const JOB_DRAFT_PREFIX = 'partner_job_draft_v1_';
const ACTIVE_VIEW_PREFIX = 'partner_active_view_v1_';

function isBrowserStorageAvailable(storageType = 'localStorage') {
    if (typeof window === 'undefined') return false;
    try {
        return Boolean(window[storageType]);
    } catch {
        return false;
    }
}

export function loadPartnerJobDraft(jobId) {
    if (!jobId || !isBrowserStorageAvailable('localStorage')) return {};
    try {
        const raw = window.localStorage.getItem(`${JOB_DRAFT_PREFIX}${jobId}`);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

function isEmptyDraftValue(val) {
    if (val === null || val === undefined || val === '') return true;
    if (Array.isArray(val) && val.length === 0) return true;
    if (typeof val === 'object' && !Array.isArray(val)) {
        return Object.values(val).every(isEmptyDraftValue);
    }
    return false;
}

export function savePartnerJobDraftPatch(jobId, patch = {}) {
    if (!jobId || !isBrowserStorageAvailable('localStorage')) return;
    try {
        const current = loadPartnerJobDraft(jobId);
        const next = { ...current };
        for (const [key, value] of Object.entries(patch || {})) {
            if (isEmptyDraftValue(value)) {
                delete next[key];
            } else {
                next[key] = value;
            }
        }
        const storageKey = `${JOB_DRAFT_PREFIX}${jobId}`;
        if (Object.keys(next).length === 0) {
            window.localStorage.removeItem(storageKey);
        } else {
            window.localStorage.setItem(storageKey, JSON.stringify(next));
        }
    } catch {
        // Ignore storage quota / private mode failures gracefully
    }
}

export function clearPartnerJobDraftKeys(jobId, keys = []) {
    if (!jobId || !isBrowserStorageAvailable('localStorage')) return;
    try {
        const current = loadPartnerJobDraft(jobId);
        for (const k of keys) {
            delete current[k];
        }
        const storageKey = `${JOB_DRAFT_PREFIX}${jobId}`;
        if (Object.keys(current).length === 0) {
            window.localStorage.removeItem(storageKey);
        } else {
            window.localStorage.setItem(storageKey, JSON.stringify(current));
        }
    } catch {
        // Ignore storage errors
    }
}

export function clearPartnerJobDraft(jobId) {
    if (!jobId || !isBrowserStorageAvailable('localStorage')) return;
    try {
        window.localStorage.removeItem(`${JOB_DRAFT_PREFIX}${jobId}`);
    } catch {
        // Ignore storage errors
    }
}

export function loadPartnerActiveView(technicianId) {
    if (!technicianId || !isBrowserStorageAvailable('sessionStorage')) return {};
    try {
        const raw = window.sessionStorage.getItem(`${ACTIVE_VIEW_PREFIX}${technicianId}`);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

export function savePartnerActiveView(technicianId, view = {}) {
    if (!technicianId || !isBrowserStorageAvailable('sessionStorage')) return;
    try {
        const storageKey = `${ACTIVE_VIEW_PREFIX}${technicianId}`;
        const next = {
            tab: view.tab || 'home',
            jobId: view.jobId ? String(view.jobId) : null,
        };
        window.sessionStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
        // Ignore storage errors
    }
}
