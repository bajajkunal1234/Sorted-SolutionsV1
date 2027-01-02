/**
 * lib/offlineSync.js
 *
 * Provides offline caching for GET requests, durable IndexedDB storage for media files,
 * and a persistent background sync queue for mutative requests (POST, PUT, DELETE)
 * so technicians on 4G or intermittent networks experience 0ms UI wait with reliable uploads.
 */

const CACHE_PREFIX = 'offline_cache_';
const QUEUE_KEY = 'offline_sync_queue';
const ERROR_KEY = 'offline_sync_error';
const SYNC_LOCK_NAME = 'sorted_offline_sync_lock';

// Safe check for browser environment
const isBrowser = typeof window !== 'undefined';

// Memory fallback store for when localStorage is full or disabled
const memoryStore = {};
const safeStorage = {
    getItem: (key) => {
        try {
            return isBrowser ? localStorage.getItem(key) : null;
        } catch (e) {
            return memoryStore[key] || null;
        }
    },
    setItem: (key, value) => {
        try {
            if (isBrowser) {
                localStorage.setItem(key, value);
                return;
            }
        } catch (e) {
            if (e.name === 'QuotaExceededError' || e.code === 22) {
                console.warn('[Offline] LocalStorage quota exceeded. Pruning GET cache...');
                clearOfflineCache();
                try {
                    if (isBrowser) {
                        localStorage.setItem(key, value);
                        return;
                    }
                } catch (retryErr) {
                    console.warn('[Offline] Pruning cache was insufficient:', retryErr.message);
                }
            }
            console.warn('[Offline] safeStorage.setItem failed, using in-memory store:', e.message);
        }
        memoryStore[key] = value;
    },
    removeItem: (key) => {
        try {
            if (isBrowser) localStorage.removeItem(key);
        } catch (e) {
            delete memoryStore[key];
        }
    },
    get length() {
        try {
            return isBrowser ? localStorage.length : 0;
        } catch (e) {
            return Object.keys(memoryStore).length;
        }
    },
    key: (index) => {
        try {
            return isBrowser ? localStorage.key(index) : null;
        } catch (e) {
            return Object.keys(memoryStore)[index] || null;
        }
    }
};

// Keep track of active/recent mutative requests to prevent duplicate submissions (e.g. double clicks)
const recentRequests = new Map();

/**
 * Strips dynamic parameters like random receipt numbers or random UUIDs from JSON bodies for robust deduplication.
 */
function getNormalizedBody(body) {
    if (!body || typeof body !== 'string') return body || '';
    try {
        const parsed = JSON.parse(body);
        delete parsed.receipt_number;
        delete parsed.id;
        delete parsed.created_at;
        delete parsed.updated_at;
        return JSON.stringify(parsed);
    } catch (e) {
        return body;
    }
}

function readQueue() {
    try {
        const parsed = JSON.parse(safeStorage.getItem(QUEUE_KEY) || '[]');
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function writeQueue(queue) {
    safeStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

function updateQueueItem(itemId, updater) {
    const queue = readQueue();
    let changed = false;
    const next = queue.map((item) => {
        if (item.id !== itemId) return item;
        changed = true;
        return updater(item);
    });
    if (changed) {
        writeQueue(next);
    }
    return next;
}

function removeQueueItemFromDisk(itemId) {
    const queue = readQueue();
    const next = queue.filter((item) => item.id !== itemId);
    writeQueue(next);
    return next;
}

function extractPlaceholderIds(body) {
    if (typeof body !== 'string' || !body.includes('/offline-file-placeholder?id=')) {
        return [];
    }
    const regex = /\/offline-file-placeholder\?id=([a-zA-Z0-9\-.]+)/g;
    const ids = new Set();
    let match;
    while ((match = regex.exec(body)) !== null) {
        ids.add(match[1]);
    }
    return Array.from(ids);
}

function collectReferencedFileIds(queue) {
    const ids = new Set();
    for (const item of queue) {
        for (const id of extractPlaceholderIds(item.body)) {
            ids.add(id);
        }
    }
    return ids;
}

function emitQueueEvents(queue) {
    if (!isBrowser) return;
    if (queue.length === 0) {
        safeStorage.removeItem(ERROR_KEY);
    }
    window.dispatchEvent(new CustomEvent('offline-queue-changed', { detail: { count: queue.length } }));
    if (queue.length === 0) {
        window.dispatchEvent(new CustomEvent('offline-sync-complete'));
    }
}

/**
 * Check if the device is currently online.
 */
export function isOnline() {
    if (!isBrowser) return true;
    return navigator.onLine;
}

/**
 * Clear all cached GET requests from local storage.
 */
export function clearOfflineCache() {
    if (!isBrowser) return;
    try {
        const keys = [];
        for (let i = 0; i < safeStorage.length; i++) {
            const key = safeStorage.key(i);
            if (key && key.startsWith(CACHE_PREFIX)) {
                keys.push(key);
            }
        }
        keys.forEach(key => safeStorage.removeItem(key));
        console.log(`[Offline] Cleared ${keys.length} cached GET responses to free up localStorage quota.`);
    } catch (e) {
        console.error('[Offline] Failed to clear offline cache:', e);
    }
}

function getActiveSessionToken(requestUrl = '') {
    try {
        const isPartnerCtx =
            (typeof window !== 'undefined' && window.location?.pathname?.startsWith('/partner')) ||
            String(requestUrl || '').includes('/api/partner/');
        const raw = isPartnerCtx
            ? (safeStorage.getItem('partnerSession') || safeStorage.getItem('technicianSession') || safeStorage.getItem('user_session'))
            : (safeStorage.getItem('technicianSession') || safeStorage.getItem('partnerSession') || safeStorage.getItem('user_session'));
        if (!raw) return null;
        const sessionData = JSON.parse(raw);
        return sessionData.session_token || sessionData.token || null;
    } catch (_) {
        return null;
    }
}

/**
 * Wrap fetch requests to support offline caching and optimistic queuing.
 * Supports `options.queueFirst = true` for instant 0ms local queuing even when online.
 */
export async function apiCall(url, options = {}) {
    const { queueFirst = false, ...fetchOptions } = options;

    if (!isBrowser) {
        return fetch(url, fetchOptions);
    }

    const sessionToken = getActiveSessionToken(url);

    const headers = {
        ...fetchOptions.headers,
        ...(sessionToken ? { 'x-session-token': sessionToken } : {})
    };
    const reqOptions = { ...fetchOptions, headers };

    const method = (reqOptions.method || 'GET').toUpperCase();

    // ── Handle GET Requests (Read Cache) ─────────────────────────────────────
    if (method === 'GET') {
        if (isOnline()) {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 30000);
            try {
                const res = await fetch(url, { ...reqOptions, signal: controller.signal });
                clearTimeout(timeoutId);
                if (res.status === 401) {
                    if (typeof window !== 'undefined' && !window.__techUnauthorizedLogoutTriggered) {
                        window.dispatchEvent(new CustomEvent('unauthorized-session-logout'));
                    }
                }
                if (res.ok) {
                    const clonedRes = res.clone();
                    clonedRes.text().then(rawText => {
                        try {
                            const cacheKey = CACHE_PREFIX + normalizeUrlForCache(url);
                            // Avoid filling localStorage (5MB limit) and triggering QuotaExceeded cache wipes on huge lists
                            if (rawText.length > 512 * 1024) {
                                memoryStore[cacheKey] = rawText;
                                return;
                            }
                            safeStorage.setItem(cacheKey, rawText);
                        } catch (e) {
                            console.warn('[Offline] Failed to save GET cache:', e);
                        }
                    }).catch(() => {});
                }
                return res;
            } catch (err) {
                clearTimeout(timeoutId);
                console.warn('[Offline] Network fetch failed, falling back to cache:', err);
                return getCachedResponse(url);
            }
        } else {
            console.log('[Offline] Device offline, loading from cache:', url);
            return getCachedResponse(url);
        }
    }

    // ── Handle Mutative Requests (Queue Fallback / Queue-First) ──────────────
    const normalizedBody = getNormalizedBody(reqOptions.body);
    const reqKey = `${method}:${url}:${normalizedBody}`;
    const lastTime = recentRequests.get(reqKey);
    const isCreation = method === 'POST' && (url.includes('/jobs') || url.includes('/transactions') || url.includes('/accounts'));
    const debounceWindow = isCreation ? 30000 : 5000;
    if (lastTime && Date.now() - lastTime < debounceWindow) {
        console.warn(`[Offline] Blocking duplicate API call within ${debounceWindow / 1000}s:`, method, url);
        return new Response(JSON.stringify({ success: true, duplicated: true, message: 'Request already in progress' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });
    }
    recentRequests.set(reqKey, Date.now());

    // Prune Map if it gets large to keep memory usage minimal
    if (recentRequests.size > 100) {
        const now = Date.now();
        for (const [k, t] of recentRequests.entries()) {
            if (now - t > 60000) recentRequests.delete(k);
        }
    }

    const hasPlaceholder = reqOptions.body && typeof reqOptions.body === 'string' && reqOptions.body.includes('/offline-file-placeholder?id=');

    if (isOnline() && !hasPlaceholder && !queueFirst) {
        const controller = new AbortController();
        const timeoutMs = isCreation ? 45000 : 15000;
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const res = await fetch(url, { ...reqOptions, signal: controller.signal });
            clearTimeout(timeoutId);
            if (res.status === 401) {
                if (typeof window !== 'undefined' && !window.__techUnauthorizedLogoutTriggered) {
                    window.dispatchEvent(new CustomEvent('unauthorized-session-logout'));
                }
            }
            // Queue transient gateway errors for non-creation endpoints so updates aren't lost
            if (!isCreation && (res.status === 502 || res.status === 503 || res.status === 504)) {
                console.warn(`[Offline] Transient server error (${res.status}) for ${url}, queuing for retry.`);
                return queueRequest(url, reqOptions);
            }
            return res;
        } catch (err) {
            clearTimeout(timeoutId);
            recentRequests.delete(reqKey);
            console.warn('[Offline] Mutative request failed:', url, err);
            // Critical entity creation requests (like new jobs or invoices) must NOT be blindly queued
            // upon a network timeout, because the server may have already received and committed it.
            if (isCreation) {
                console.warn('[Offline] Network error/timeout for creation request. Raising error to caller instead of queuing duplicate.');
                const entityName = url.includes('/jobs') ? 'jobs list' : (url.includes('/transactions') ? 'invoices / transactions list' : 'system');
                throw new Error(`Network timeout or connection error while communicating with server. Please verify the ${entityName} before retrying.`);
            }
            return queueRequest(url, reqOptions);
        }
    } else {
        if (hasPlaceholder) {
            console.log('[Offline] Request contains offline file placeholders, forcing queue for background resolution:', url);
        } else if (queueFirst) {
            console.log('[Offline] Queue-first enabled, queuing mutative request for background sync:', url);
        } else {
            console.log('[Offline] Device offline, queuing mutative request:', url);
        }
        return queueRequest(url, reqOptions);
    }
}

/**
 * Normalizes a URL for caching by removing cache-busting search parameters (e.g. 't' or '_').
 */
function normalizeUrlForCache(url) {
    try {
        const parsed = new URL(url, 'http://localhost');
        parsed.searchParams.delete('t');
        parsed.searchParams.delete('_');
        if (url.startsWith('/') || url.startsWith('http://localhost/')) {
            return parsed.pathname + parsed.search;
        }
        return parsed.toString();
    } catch (e) {
        return url;
    }
}

/**
 * Synchronously read cached JSON for a GET URL (stale-while-revalidate startup).
 */
export function getCachedJson(url) {
    if (!isBrowser || !url) return null;
    try {
        const cached = safeStorage.getItem(CACHE_PREFIX + normalizeUrlForCache(url));
        return cached ? JSON.parse(cached) : null;
    } catch {
        return null;
    }
}

/**
 * Return a mock Response object wrapping cached data.
 */
function getCachedResponse(url) {
    const normalized = normalizeUrlForCache(url);
    const cached = safeStorage.getItem(CACHE_PREFIX + normalized);
    if (cached) {
        return new Response(cached, {
            status: 200,
            headers: { 'Content-Type': 'application/json', 'x-offline-cached': 'true' }
        });
    }
    // Return empty array or object as a safe fallback depending on common endpoint structures
    let fallback = { success: true };
    if (normalized.includes('/jobs')) {
        fallback = { data: [], jobs: [], success: true };
    } else if (
        normalized.includes('/accounts') ||
        normalized.includes('/qrcodes') ||
        normalized.includes('/transactions') ||
        normalized.includes('/interactions') ||
        normalized.includes('/products') ||
        normalized.includes('/technicians') ||
        normalized.includes('/leaves') ||
        normalized.includes('/expenses') ||
        normalized.includes('/expense-categories') ||
        normalized.includes('/stock')
    ) {
        fallback = { data: [], success: true };
    }
    return new Response(JSON.stringify(fallback), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'x-offline-fallback': 'true' }
    });
}

/**
 * Add a mutative request to the local persistent queue.
 */
function queueRequest(url, options) {
    try {
        const queue = readQueue();

        // Prevent accidental double-click submissions within 10 seconds
        const normBody = getNormalizedBody(options.body);
        const isDuplicate = queue.some(item =>
            item.url === url &&
            getNormalizedBody(item.body) === normBody &&
            (Date.now() - (item.timestamp || 0)) < 10000
        );
        if (isDuplicate) {
            console.warn('[Offline] Identical operation already pending in offline sync queue within 10s, skipping duplicate push:', url);
            return new Response(JSON.stringify({ ok: true, queued: true, duplicate: true }), {
                status: 202,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const hasMedia = extractPlaceholderIds(options.body).length > 0;
        queue.push({
            id: `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 9)}`,
            url,
            method: options.method || 'POST',
            headers: options.headers || {},
            body: options.body || null,
            persistentMedia: hasMedia,
            timestamp: Date.now()
        });

        writeQueue(queue);

        if (isSyncInProgress) {
            resyncRequested = true;
        } else if (isOnline()) {
            setTimeout(() => {
                syncOfflineQueue({ includeFailed: false }).catch(err => console.warn('[Offline] Background sync error:', err));
            }, 100);
        }

        if (isBrowser) {
            window.dispatchEvent(new CustomEvent('offline-queue-changed', { detail: { count: queue.length } }));
        }

        return new Response(JSON.stringify({ ok: true, queued: true, offline: true }), {
            status: 202,
            headers: { 'Content-Type': 'application/json' }
        });
    } catch (e) {
        console.error('[Offline] Error queuing request:', e);
        return new Response(JSON.stringify({ ok: false, error: 'Failed to write queue: ' + e.message }), { status: 500 });
    }
}

let isSyncInProgress = false;
let resyncRequested = false;

async function fetchWithTimeout(url, options, timeoutMs) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
        return await fetch(url, {
            ...options,
            ...(controller ? { signal: controller.signal } : {})
        });
    } finally {
        if (timeoutId) clearTimeout(timeoutId);
    }
}

/**
 * Upload a single queued File/Blob to Supabase Storage.
 * Uses `/api/upload` (with server-side WebP compression) when <= 4 MB, and falls back
 * directly to Supabase via `/api/upload/signed-url` on 413/timeout/5xx/large files.
 */
async function uploadQueuedBlob(rawFile) {
    let fileToUpload = rawFile;
    if (fileToUpload?.type?.startsWith('image/') && fileToUpload.size > 400 * 1024) {
        try {
            fileToUpload = await compressImageClient(fileToUpload);
        } catch (compErr) {
            console.warn('[Offline] Re-compression before upload skipped:', compErr);
        }
    }

    if (!fileToUpload || fileToUpload.size === 0) {
        return { ok: false, transient: false, error: 'Image file is empty (0 bytes).' };
    }

    const fileName = fileToUpload.name || 'upload.jpg';
    const contentType = fileToUpload.type || 'image/jpeg';

    // Strategy 1: `/api/upload` (auto-converts to WebP on server) for payloads safely under Vercel 4.5MB limit
    let primaryError = null;
    if (fileToUpload.size <= 4 * 1024 * 1024) {
        try {
            const formData = new FormData();
            formData.append('file', fileToUpload, fileName);

            const uploadRes = await fetchWithTimeout('/api/upload', {
                method: 'POST',
                body: formData
            }, 45000);

            if (uploadRes.ok) {
                const uploadData = await uploadRes.json();
                if (uploadData.success && uploadData.url) {
                    return { ok: true, url: uploadData.url };
                }
                primaryError = uploadData.error || 'Upload response missing URL';
            } else {
                let errBody = '';
                try {
                    const parsed = await uploadRes.json();
                    errBody = parsed?.error || '';
                } catch {
                    // non-JSON response (e.g. Vercel 413)
                }
                primaryError = errBody || `Upload failed (${uploadRes.status})`;

                // Permanent empty/invalid file error
                if (uploadRes.status === 400 && errBody.toLowerCase().includes('empty')) {
                    return { ok: false, transient: false, error: primaryError };
                }
                console.warn(`[Offline] /api/upload returned ${uploadRes.status} (${primaryError}), trying direct signed upload...`);
            }
        } catch (err) {
            primaryError = err.message || 'Network error during upload';
            console.warn('[Offline] /api/upload failed, trying direct signed upload:', primaryError);
        }
    }

    // Strategy 2: Direct signed upload straight to Supabase Storage (bypasses Vercel 4.5MB body limit)
    try {
        const targetBucket = fileToUpload.size > 4.8 * 1024 * 1024 ? 'website-assets' : 'media';
        const signRes = await fetchWithTimeout('/api/upload/signed-url', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: fileName,
                type: contentType,
                folder: 'uploads',
                bucket: targetBucket
            })
        }, 20000);

        if (!signRes.ok) {
            const isTransient = signRes.status === 408 || signRes.status === 429 || signRes.status >= 500;
            return {
                ok: false,
                transient: isTransient,
                error: primaryError || `Signed URL failed (${signRes.status})`
            };
        }

        const signData = await signRes.json();
        if (!signData.success || !signData.signedUrl || !signData.publicUrl) {
            return {
                ok: false,
                transient: true,
                error: signData.error || primaryError || 'Invalid signed URL response'
            };
        }

        const putRes = await fetchWithTimeout(signData.signedUrl, {
            method: 'PUT',
            headers: { 'Content-Type': contentType },
            body: fileToUpload
        }, 60000);

        if (putRes.ok) {
            return { ok: true, url: signData.publicUrl };
        }

        const isTransient = putRes.status === 408 || putRes.status === 429 || putRes.status >= 500;
        return {
            ok: false,
            transient: isTransient,
            error: `Storage upload rejected (${putRes.status})`
        };
    } catch (err) {
        return {
            ok: false,
            transient: true,
            error: err.message || primaryError || 'Network error during upload'
        };
    }
}

/**
 * Clean up any IndexedDB files older than 1 hour that are no longer referenced by the queue.
 */
async function pruneOrphanedOfflineFiles() {
    if (!isBrowser) return;
    try {
        const referencedIds = collectReferencedFileIds(readQueue());
        const db = await getDB();
        const cutoff = Date.now() - 60 * 60 * 1000;
        const staleIds = await new Promise((resolve) => {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const store = tx.objectStore(STORE_NAME);
            if (typeof store.openCursor !== 'function') {
                resolve([]);
                return;
            }
            const toDelete = [];
            const req = store.openCursor();
            req.onsuccess = (e) => {
                const cursor = e.target.result;
                if (!cursor) {
                    resolve(toDelete);
                    return;
                }
                const key = cursor.key;
                const val = cursor.value;
                const storedAt = val?.storedAt || 0;
                if (!referencedIds.has(key) && storedAt > 0 && storedAt < cutoff) {
                    toDelete.push(key);
                }
                cursor.continue();
            };
            req.onerror = () => resolve([]);
        });

        for (const id of staleIds) {
            await deleteOfflineFile(id).catch(() => {});
        }
    } catch (e) {
        console.warn('[Offline] Orphan file cleanup skipped:', e?.message);
    }
}

async function runSyncPass({ includeFailed = true } = {}) {
    if (!isBrowser || !isOnline()) return;
    if (isSyncInProgress) {
        resyncRequested = true;
        return;
    }

    isSyncInProgress = true;
    resyncRequested = false;

    try {
        const snapshot = readQueue();
        if (snapshot.length === 0) return;

        console.log(`[Offline] Syncing ${snapshot.length} pending offline operations...`);
        const uploadedUrls = {};
        const filesToDelete = new Set();
        let haltPass = false;

        for (const queuedItem of snapshot) {
            if (haltPass || !isOnline()) break;

            // Skip items previously marked permanently failed during background auto-sync
            // (they are retried when user triggers manual Sync Now or reconnects online).
            if (queuedItem.failed && !includeFailed) {
                continue;
            }

            // Re-read the freshest version of this item from disk
            const currentItem = readQueue().find((q) => q.id === queuedItem.id);
            if (!currentItem) continue;

            let workingItem = { ...currentItem };

            // 1. Upload any queued offline media placeholders and persist each resolved URL incrementally
            const placeholderIds = extractPlaceholderIds(workingItem.body);
            if (placeholderIds.length > 0) {
                let mediaFailed = false;
                for (const placeholderId of placeholderIds) {
                    const placeholderToken = `/offline-file-placeholder?id=${placeholderId}`;

                    if (uploadedUrls[placeholderId]) {
                        workingItem.body = workingItem.body.replaceAll(placeholderToken, uploadedUrls[placeholderId]);
                        updateQueueItem(workingItem.id, (prev) => ({
                            ...prev,
                            body: typeof prev.body === 'string' ? prev.body.replaceAll(placeholderToken, uploadedUrls[placeholderId]) : prev.body
                        }));
                        continue;
                    }

                    let rawFile = null;
                    try {
                        rawFile = await getOfflineFile(placeholderId);
                    } catch (dbErr) {
                        console.warn(`[Offline] Error reading ${placeholderId} from IndexedDB:`, dbErr);
                    }

                    const isValidFile = rawFile && (
                        (rawFile instanceof Blob && rawFile.size > 0) ||
                        (typeof File !== 'undefined' && rawFile instanceof File && rawFile.size > 0)
                    );

                    if (!isValidFile) {
                        const msg = 'Photo data missing from device storage. Please re-take or remove this item.';
                        console.error(`[Offline] Queued file ${placeholderId} not found or empty in IndexedDB. Refusing to send placeholder error URL.`);
                        updateQueueItem(workingItem.id, (prev) => ({
                            ...prev,
                            failed: true,
                            lastError: msg
                        }));
                        safeStorage.setItem(ERROR_KEY, msg);
                        window.dispatchEvent(new CustomEvent('offline-sync-error', {
                            detail: { status: 0, error: msg, url: workingItem.url, itemId: workingItem.id }
                        }));
                        mediaFailed = true;
                        break;
                    }

                    console.log(`[Offline] Uploading queued file ${placeholderId} (${(rawFile.size / 1024).toFixed(0)}KB)...`);
                    const uploadResult = await uploadQueuedBlob(rawFile);

                    if (uploadResult.ok && uploadResult.url) {
                        uploadedUrls[placeholderId] = uploadResult.url;
                        filesToDelete.add(placeholderId);
                        workingItem.body = workingItem.body.replaceAll(placeholderToken, uploadResult.url);
                        // Persist resolved URL immediately so subsequent retries never re-upload this photo
                        updateQueueItem(workingItem.id, (prev) => ({
                            ...prev,
                            body: typeof prev.body === 'string' ? prev.body.replaceAll(placeholderToken, uploadResult.url) : prev.body,
                            failed: false,
                            lastError: null
                        }));
                        console.log(`[Offline] Uploaded queued file successfully: ${uploadResult.url}`);
                    } else if (uploadResult.transient) {
                        const msg = `Photo upload pending (retrying on signal): ${uploadResult.error}`;
                        console.warn(`[Offline] Transient upload failure for ${placeholderId}:`, uploadResult.error);
                        updateQueueItem(workingItem.id, (prev) => ({
                            ...prev,
                            retryCount: isOnline() ? (prev.retryCount || 0) + 1 : (prev.retryCount || 0),
                            lastError: msg
                        }));
                        safeStorage.setItem(ERROR_KEY, msg);
                        if (!isOnline()) haltPass = true;
                        mediaFailed = true;
                        break;
                    } else {
                        const msg = `Photo upload rejected: ${uploadResult.error}`;
                        console.error(`[Offline] Permanent upload failure for ${placeholderId}:`, uploadResult.error);
                        updateQueueItem(workingItem.id, (prev) => ({
                            ...prev,
                            failed: true,
                            lastError: msg
                        }));
                        safeStorage.setItem(ERROR_KEY, msg);
                        window.dispatchEvent(new CustomEvent('offline-sync-error', {
                            detail: { status: 400, error: msg, url: workingItem.url, itemId: workingItem.id }
                        }));
                        mediaFailed = true;
                        break;
                    }
                }

                if (mediaFailed) {
                    continue;
                }
            }

            // 2. Inject latest active session token dynamically
            const headersToSend = { ...(workingItem.headers || {}) };
            const currentToken = getActiveSessionToken(workingItem.url);
            if (currentToken) {
                headersToSend['x-session-token'] = currentToken;
            }

            // 3. Replay the mutative API request
            try {
                const res = await fetchWithTimeout(workingItem.url, {
                    method: workingItem.method,
                    headers: headersToSend,
                    body: workingItem.body
                }, 25000);

                if (res.ok) {
                    console.log(`[Offline] Synced operation successfully: ${workingItem.method} ${workingItem.url}`);
                    removeQueueItemFromDisk(workingItem.id);
                } else {
                    let errorMessage = '';
                    try {
                        const data = await res.json();
                        errorMessage = data.error || data.message || '';
                    } catch (_) {}
                    const displayMsg = errorMessage
                        ? `Server error (${res.status}): ${errorMessage}`
                        : `Server error (${res.status}): ${workingItem.method} ${workingItem.url}`;
                    console.warn(`[Offline] Operation failed on server (${res.status}): ${workingItem.method} ${workingItem.url}`);
                    safeStorage.setItem(ERROR_KEY, displayMsg);

                    if (res.status === 401) {
                        safeStorage.setItem(ERROR_KEY, 'Session expired. Please log in to sync pending submissions.');
                        window.dispatchEvent(new CustomEvent('offline-sync-error', { detail: { status: 401, error: 'Session expired' } }));
                        haltPass = true;
                    } else if (res.status >= 500 || res.status === 408 || res.status === 429) {
                        const nextRetry = isOnline() ? (workingItem.retryCount || 0) + 1 : (workingItem.retryCount || 0);
                        updateQueueItem(workingItem.id, (prev) => ({
                            ...prev,
                            retryCount: nextRetry,
                            lastError: displayMsg
                        }));
                        if (!isOnline()) haltPass = true;
                    } else {
                        // Permanent 4xx client error: mark failed visibly so it doesn't silently drop or block other items
                        updateQueueItem(workingItem.id, (prev) => ({
                            ...prev,
                            failed: true,
                            lastError: displayMsg
                        }));
                        window.dispatchEvent(new CustomEvent('offline-sync-error', {
                            detail: {
                                status: res.status,
                                error: errorMessage || displayMsg,
                                url: workingItem.url,
                                itemId: workingItem.id
                            }
                        }));
                    }
                }
            } catch (err) {
                console.error('[Offline] Network error replaying operation, preserving in queue:', err);
                const hasMediaPlaceholder = extractPlaceholderIds(workingItem.body).length > 0;
                const msg = hasMediaPlaceholder
                    ? 'Photos queued offline — will upload once signal returns'
                    : `Network error: ${err.message}`;
                safeStorage.setItem(ERROR_KEY, msg);
                updateQueueItem(workingItem.id, (prev) => ({
                    ...prev,
                    retryCount: isOnline() ? (prev.retryCount || 0) + 1 : (prev.retryCount || 0),
                    lastError: msg
                }));
                if (!isOnline()) {
                    haltPass = true;
                }
            }
        }

        // Clean up IndexedDB files that are no longer referenced by any item on disk
        const latestQueue = readQueue();
        const stillReferenced = collectReferencedFileIds(latestQueue);
        for (const placeholderId of filesToDelete) {
            if (!stillReferenced.has(placeholderId)) {
                await deleteOfflineFile(placeholderId).catch(err => console.error('[Offline] Error deleting file:', err));
            }
        }

        if (latestQueue.length === 0) {
            await pruneOrphanedOfflineFiles();
        } else if (latestQueue.every(item => !item.failed && !item.lastError)) {
            safeStorage.removeItem(ERROR_KEY);
        }

        emitQueueEvents(latestQueue);
    } finally {
        isSyncInProgress = false;
        if (resyncRequested && isOnline()) {
            resyncRequested = false;
            setTimeout(() => {
                syncOfflineQueue({ includeFailed: false }).catch(err => console.warn('[Offline] Follow-up sync error:', err));
            }, 100);
        }
    }
}

/**
 * Replay all queued mutative requests to the server in order.
 * Uses Web Locks API when available so multiple open tabs never race on the queue.
 */
export async function syncOfflineQueue(options = {}) {
    if (!isBrowser || !isOnline()) return;
    const { includeFailed = true } = options;

    if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
        return navigator.locks.request(SYNC_LOCK_NAME, { ifAvailable: true }, async (lock) => {
            if (!lock) {
                resyncRequested = true;
                return;
            }
            await runSyncPass({ includeFailed });
        });
    }

    return runSyncPass({ includeFailed });
}

// Automatically register online/offline listeners
if (isBrowser) {
    window.addEventListener('online', () => {
        console.log('[Offline] Device came online. Starting sync...');
        syncOfflineQueue({ includeFailed: true });
    });
    setTimeout(() => syncOfflineQueue({ includeFailed: false }), 2000);
    setInterval(() => {
        if (isOnline() && !isSyncInProgress) {
            const queue = readQueue();
            if (queue.some(item => !item.failed)) {
                syncOfflineQueue({ includeFailed: false }).catch(err => console.warn('[Offline] Periodic sync error:', err));
            }
        }
    }, 25000);
}

// ── IndexedDB Storage for Offline Binary Files ────────────────────────────
const DB_NAME = 'sorted_offline_files';
const STORE_NAME = 'files';

function getDB() {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
            reject(new Error('IndexedDB not supported'));
            return;
        }
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME);
            }
        };
        request.onsuccess = (e) => resolve(e.target.result);
        request.onerror = (e) => reject(e.target.error);
    });
}

async function readFileAsArrayBuffer(file) {
    let arrayBuffer = null;
    let fileName = (file && file.name) || 'upload.jpg';
    let fileType = (file && file.type) || 'image/jpeg';

    if (file instanceof Blob || (typeof File !== 'undefined' && file instanceof File)) {
        fileName = file.name || fileName;
        fileType = file.type || fileType;
        if (typeof file.arrayBuffer === 'function') {
            arrayBuffer = await file.arrayBuffer();
        } else {
            arrayBuffer = await new Promise((res, rej) => {
                const reader = new FileReader();
                reader.onload = () => res(reader.result);
                reader.onerror = () => rej(reader.error || new Error('FileReader failed'));
                reader.readAsArrayBuffer(file);
            });
        }
    } else if (file instanceof ArrayBuffer) {
        arrayBuffer = file;
    } else if (file && file.buffer instanceof ArrayBuffer) {
        arrayBuffer = file.buffer;
        fileName = file.name || fileName;
        fileType = file.type || fileType;
    } else if (typeof file === 'string' && file.startsWith('data:')) {
        const res = await fetch(file);
        const blob = await res.blob();
        arrayBuffer = await blob.arrayBuffer();
        fileType = blob.type || fileType;
    }

    return { arrayBuffer, fileName, fileType };
}

function writeRecordToDB(db, id, record) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(record, id);
        tx.oncomplete = () => resolve(id);
        tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
        tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    });
}

export async function storeOfflineFile(id, file, customFileName = null) {
    const { arrayBuffer, fileName, fileType } = await readFileAsArrayBuffer(file);
    const resolvedName = customFileName || fileName || 'upload.jpg';

    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
        throw new Error('Selected file is empty or unreadable (0 bytes).');
    }

    const db = await getDB();
    const record = {
        id,
        name: resolvedName,
        type: fileType,
        buffer: arrayBuffer,
        size: arrayBuffer.byteLength,
        storedAt: Date.now()
    };

    try {
        return await writeRecordToDB(db, id, record);
    } catch (err) {
        if (err && (err.name === 'QuotaExceededError' || err.code === 22)) {
            console.warn('[Offline] IndexedDB quota exceeded, pruning orphaned files and retrying...');
            await pruneOrphanedOfflineFiles();
            return await writeRecordToDB(db, id, record);
        }
        throw err;
    }
}

export async function getOfflineFile(id) {
    const db = await getDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(id);
        req.onsuccess = () => {
            const result = req.result;
            if (!result) {
                resolve(null);
                return;
            }

            // Structured format: ArrayBuffer record
            if (result.buffer && result.buffer instanceof ArrayBuffer && result.buffer.byteLength > 0) {
                try {
                    const blob = new Blob([result.buffer], { type: result.type || 'image/jpeg' });
                    const file = new File([blob], result.name || 'upload.jpg', { type: result.type || 'image/jpeg' });
                    resolve(file);
                    return;
                } catch (e) {
                    console.error('[Offline] Error reconstructing File from ArrayBuffer:', e);
                    resolve(null);
                    return;
                }
            }

            // Legacy format: raw File or Blob (Chrome/Firefox)
            if ((result instanceof Blob || (typeof File !== 'undefined' && result instanceof File)) && result.size > 0) {
                resolve(result);
                return;
            }

            // Corrupted or empty object (e.g. {} from Safari WebKit bug)
            console.warn(`[Offline] Stored file ${id} is invalid or has 0 bytes:`, result);
            resolve(null);
        };
        req.onerror = () => reject(req.error);
    });
}

export async function deleteOfflineFile(id) {
    const db = await getDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    });
}

/**
 * Client-side image compressor using HTML5 canvas.
 * Shrinks heavy mobile camera photos (10-20MB) to lightweight ~80-150KB JPEGs.
 * Preserves aspect ratio, fits within maxDimension (default 1280px) at 0.8 JPEG quality.
 */
export async function compressImageClient(file, maxDimension = 1280, quality = 0.8) {
    if (!isBrowser || !(file instanceof Blob || (typeof File !== 'undefined' && file instanceof File))) {
        return file;
    }
    // Only compress raster images; pass through non-images (PDFs) or SVGs
    if (!file.type || !file.type.startsWith('image/') || file.type === 'image/svg+xml') {
        return file;
    }

    let objectUrl = null;
    try {
        let bitmap;
        if (typeof createImageBitmap === 'function') {
            bitmap = await createImageBitmap(file);
        } else {
            bitmap = await new Promise((resolve, reject) => {
                const img = new Image();
                objectUrl = URL.createObjectURL(file);
                img.onload = () => {
                    if (objectUrl) {
                        URL.revokeObjectURL(objectUrl);
                        objectUrl = null;
                    }
                    resolve(img);
                };
                img.onerror = (e) => {
                    if (objectUrl) {
                        URL.revokeObjectURL(objectUrl);
                        objectUrl = null;
                    }
                    reject(e);
                };
                img.src = objectUrl;
            });
        }

        let { width, height } = bitmap;
        // If already reasonably small, avoid unnecessary recompression
        if (width <= maxDimension && height <= maxDimension && file.size < 400 * 1024) {
            if (typeof bitmap.close === 'function') bitmap.close();
            return file;
        }

        // Calculate aspect ratio
        if (width > height) {
            if (width > maxDimension) {
                height = Math.round((height * maxDimension) / width);
                width = maxDimension;
            }
        } else {
            if (height > maxDimension) {
                width = Math.round((width * maxDimension) / height);
                height = maxDimension;
            }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            if (typeof bitmap.close === 'function') bitmap.close();
            return file;
        }

        ctx.drawImage(bitmap, 0, 0, width, height);
        if (typeof bitmap.close === 'function') bitmap.close();

        const compressedBlob = await new Promise((resolve) => {
            canvas.toBlob(resolve, 'image/jpeg', quality);
        });

        if (compressedBlob && compressedBlob.size > 0 && compressedBlob.size < file.size) {
            const originalName = file.name || 'upload.jpg';
            const baseName = originalName.replace(/\.[^/.]+$/, '');
            const newFile = new File([compressedBlob], `${baseName}.jpg`, { type: 'image/jpeg' });
            console.log(`[Offline] Compressed image from ${(file.size / 1024).toFixed(0)}KB to ${(newFile.size / 1024).toFixed(0)}KB`);
            return newFile;
        }
        return file;
    } catch (err) {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        console.warn('[Offline] Client image compression failed, using original file:', err);
        return file;
    }
}

/**
 * Instantly stores a file into IndexedDB as an ArrayBuffer and returns an offline placeholder URL.
 * Automatically compresses raw camera photos before saving to avoid device quota and upload timeouts.
 * NEVER executes synchronous foreground network uploads unless IndexedDB itself is unavailable,
 * so technicians on 4G / low speed networks get instant UI transitions.
 */
export async function uploadOrQueueFile(file, customFileName) {
    if (!isBrowser) {
        throw new Error('uploadOrQueueFile can only run in the browser');
    }
    if (!file) {
        throw new Error('No file provided to uploadOrQueueFile');
    }

    let fileToStore = file;
    try {
        fileToStore = await compressImageClient(file);
    } catch (e) {
        console.warn('[Offline] Image compression before queuing skipped:', e);
    }

    const fileName = customFileName || fileToStore?.name || file?.name || 'upload.jpg';
    const fileId = `offline-file-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;

    try {
        await storeOfflineFile(fileId, fileToStore, fileName);
        return `/offline-file-placeholder?id=${fileId}`;
    } catch (err) {
        console.error('[Offline] Failed to store file in IndexedDB:', err);
        // Emergency fallback only if IndexedDB itself is blocked/broken and device is online
        if (isOnline()) {
            const direct = await uploadQueuedBlob(fileToStore);
            if (direct.ok && direct.url) {
                return direct.url;
            }
        }
        throw new Error(err?.message || 'Unable to save photo locally. Please try capturing the photo again.');
    }
}

/**
 * Upload any `/offline-file-placeholder?id=...` entries immediately while online so server
 * validation (e.g. OTP / geofence checks) executes synchronously instead of silently queuing.
 */
export async function resolveOfflineMediaUrls(urls = []) {
    if (!isBrowser || !Array.isArray(urls) || urls.length === 0) {
        return { urls: Array.isArray(urls) ? urls : [], allResolved: true };
    }
    if (!isOnline()) {
        return { urls, allResolved: false };
    }

    const out = [];
    let allResolved = true;
    for (const rawUrl of urls) {
        const match = typeof rawUrl === 'string' && rawUrl.match(/\/offline-file-placeholder\?id=([a-zA-Z0-9\-.]+)/);
        if (!match) {
            out.push(rawUrl);
            continue;
        }
        const fileId = match[1];
        let file = null;
        try {
            file = await getOfflineFile(fileId);
        } catch {
            file = null;
        }
        if (!file) {
            allResolved = false;
            out.push(rawUrl);
            continue;
        }
        const uploadRes = await uploadQueuedBlob(file);
        if (uploadRes.ok && uploadRes.url) {
            await deleteOfflineFile(fileId).catch(() => {});
            out.push(uploadRes.url);
        } else {
            allResolved = false;
            out.push(rawUrl);
        }
    }
    return { urls: out, allResolved };
}

/**
 * Discard queued operations that permanently failed with a client error (e.g. 400 OTP/geofence)
 * so dismissed errors do not remain stuck in the offline sync banner.
 */
export function discardFailedOfflineItems() {
    if (!isBrowser) return;
    const prevQueue = readQueue();
    const kept = prevQueue.filter(item => !item.failed);
    const removed = prevQueue.filter(item => item.failed);
    writeQueue(kept);
    safeStorage.removeItem(ERROR_KEY);
    if (removed.length > 0) {
        const stillNeeded = collectReferencedFileIds(kept);
        for (const item of removed) {
            for (const fileId of extractPlaceholderIds(item.body)) {
                if (!stillNeeded.has(fileId)) {
                    deleteOfflineFile(fileId).catch(() => {});
                }
            }
        }
    }
    emitQueueEvents(kept);
}

/**
 * Clear the entire offline mutative queue and any sync errors, and delete orphaned local files.
 */
export function clearOfflineQueue() {
    if (!isBrowser) return;
    const prevQueue = readQueue();
    safeStorage.removeItem(QUEUE_KEY);
    safeStorage.removeItem(ERROR_KEY);
    for (const id of collectReferencedFileIds(prevQueue)) {
        deleteOfflineFile(id).catch(() => {});
    }
    emitQueueEvents([]);
}

/**
 * Remove a specific item from the offline sync queue by ID, and delete any unreferenced local files.
 */
export function removeQueueItem(id) {
    if (!isBrowser) return;
    const prevQueue = readQueue();
    const removedItem = prevQueue.find(item => item.id === id);
    const updated = removeQueueItemFromDisk(id);

    if (removedItem) {
        const stillNeeded = collectReferencedFileIds(updated);
        for (const fileId of extractPlaceholderIds(removedItem.body)) {
            if (!stillNeeded.has(fileId)) {
                deleteOfflineFile(fileId).catch(() => {});
            }
        }
    }

    emitQueueEvents(updated);
}

/**
 * Inspect pending offline queue & IndexedDB photo count for UI badges.
 */
export async function getPendingOfflineSummary() {
    if (!isBrowser) return { queueCount: 0, photoCount: 0, failedCount: 0, lastError: null };
    try {
        const queue = readQueue();
        const photoIds = collectReferencedFileIds(queue);
        const failedCount = queue.filter(i => i.failed).length;
        return {
            queueCount: queue.length,
            photoCount: photoIds.size,
            failedCount,
            lastError: safeStorage.getItem(ERROR_KEY) || null,
        };
    } catch {
        return { queueCount: 0, photoCount: 0, failedCount: 0, lastError: null };
    }
}

/**
 * Resolve an `/offline-file-placeholder?id=...` URL back to an object URL for local preview offline.
 */
export async function getOfflineFileObjectUrl(placeholderUrl) {
    if (!isBrowser || !placeholderUrl) return null;
    try {
        const match = String(placeholderUrl).match(/\/offline-file-placeholder\?id=([a-zA-Z0-9\-.]+)/);
        const fileId = match ? match[1] : String(placeholderUrl);
        const file = await getOfflineFile(fileId);
        if (!file) return null;
        return URL.createObjectURL(file);
    } catch {
        return null;
    }
}
