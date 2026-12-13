const IP_GEO_CACHE_SECTION_ID = 'ip-geo-cache';
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PERSISTED_IPS = 1000;
const MAX_LOOKUP_PER_REQUEST = 80;

// In-memory cache scoped to the server process
const memoryGeoCache = new Map();

// Official Cloudflare IPv4 CIDR ranges (https://www.cloudflare.com/ips-v4)
const CLOUDFLARE_IPV4_CIDRS = [
    '173.245.48.0/20',
    '103.21.244.0/22',
    '103.22.200.0/22',
    '103.31.4.0/22',
    '141.101.64.0/18',
    '108.162.192.0/18',
    '190.93.240.0/20',
    '188.114.96.0/20',
    '197.234.240.0/22',
    '198.41.128.0/17',
    '162.158.0.0/15',
    '104.16.0.0/13',
    '104.24.0.0/14',
    '172.64.0.0/13',
    '131.0.72.0/22',
];

const PRIVATE_IPV4_CIDRS = [
    '127.0.0.0/8',
    '10.0.0.0/8',
    '172.16.0.0/12',
    '192.168.0.0/16',
    '169.254.0.0/16',
    '100.64.0.0/10',
    '0.0.0.0/8',
];

function ipv4ToInt(ip) {
    const parts = String(ip || '').trim().split('.');
    if (parts.length !== 4) return null;
    let out = 0;
    for (const p of parts) {
        if (!/^\d{1,3}$/.test(p)) return null;
        const n = Number(p);
        if (n < 0 || n > 255) return null;
        out = (out << 8) | n;
    }
    return out >>> 0;
}

function parseCidr(cidr) {
    const [base, bitsStr] = cidr.split('/');
    const baseInt = ipv4ToInt(base);
    const bits = Number(bitsStr);
    if (baseInt === null || Number.isNaN(bits)) return null;
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return { network: (baseInt & mask) >>> 0, mask };
}

const PARSED_CF_V4 = CLOUDFLARE_IPV4_CIDRS.map(parseCidr).filter(Boolean);
const PARSED_PRIVATE_V4 = PRIVATE_IPV4_CIDRS.map(parseCidr).filter(Boolean);

export function normalizeIp(raw = '') {
    let ip = String(raw || '').trim();
    if (!ip) return '';
    // Strip IPv6-mapped IPv4 prefix (::ffff:1.2.3.4)
    if (ip.toLowerCase().startsWith('::ffff:')) {
        ip = ip.slice(7);
    }
    // Strip port from IPv4:port if present
    if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(ip)) {
        ip = ip.split(':')[0];
    }
    return ip;
}

export function isCloudflareProxyIp(raw = '') {
    const ip = normalizeIp(raw);
    if (!ip) return false;
    const ipInt = ipv4ToInt(ip);
    if (ipInt !== null) {
        return PARSED_CF_V4.some(({ network, mask }) => ((ipInt & mask) >>> 0) === network);
    }
    const lower = ip.toLowerCase();
    return (
        lower.startsWith('2400:cb00:') ||
        lower.startsWith('2606:4700:') ||
        lower.startsWith('2803:f800:') ||
        lower.startsWith('2405:b500:') ||
        lower.startsWith('2405:8100:') ||
        lower.startsWith('2a06:98c0:') ||
        lower.startsWith('2c0f:f248:')
    );
}

export function isPrivateOrLoopbackIp(raw = '') {
    const ip = normalizeIp(raw);
    if (!ip || ip === 'unknown') return true;
    const ipInt = ipv4ToInt(ip);
    if (ipInt !== null) {
        return PARSED_PRIVATE_V4.some(({ network, mask }) => ((ipInt & mask) >>> 0) === network);
    }
    const lower = ip.toLowerCase();
    return (
        lower === '::1' ||
        lower === '::' ||
        lower.startsWith('fc') ||
        lower.startsWith('fd') ||
        lower.startsWith('fe80:')
    );
}

/**
 * Extract the best visitor IP from request headers.
 * Prioritizes Cloudflare/CDN real-IP headers before x-forwarded-for / x-real-ip,
 * and skips known proxy/private hops in multi-hop chains when a public client IP exists.
 */
export function extractClientIp(request) {
    if (!request?.headers) return 'unknown';

    const candidates = [];
    const pushRaw = (val) => {
        if (!val) return;
        for (const part of String(val).split(',')) {
            const cleaned = normalizeIp(part);
            if (cleaned && cleaned !== 'unknown') {
                candidates.push(cleaned);
            }
        }
    };

    pushRaw(request.headers.get('cf-connecting-ip'));
    pushRaw(request.headers.get('true-client-ip'));
    pushRaw(request.headers.get('x-vercel-forwarded-for'));
    pushRaw(request.headers.get('x-forwarded-for'));
    pushRaw(request.headers.get('x-real-ip'));

    if (candidates.length === 0) return 'unknown';

    // Prefer first candidate that is neither private/loopback nor a Cloudflare proxy IP
    const realPublicIp = candidates.find(
        (ip) => !isPrivateOrLoopbackIp(ip) && !isCloudflareProxyIp(ip)
    );
    if (realPublicIp) return realPublicIp;

    // Next prefer any non-private IP (even if proxy)
    const anyPublicIp = candidates.find((ip) => !isPrivateOrLoopbackIp(ip));
    return anyPublicIp || candidates[0];
}

function decodeHeaderVal(val = '') {
    const trimmed = String(val || '').trim();
    if (!trimmed || trimmed === 'XX' || trimmed === 'T1' || trimmed === 'unknown') return '';
    try {
        return decodeURIComponent(trimmed);
    } catch {
        return trimmed;
    }
}

export function extractProxyGeo(request) {
    if (!request?.headers) return null;

    const city = decodeHeaderVal(
        request.headers.get('cf-ipcity') ||
        request.headers.get('x-vercel-ip-city')
    );
    const region = decodeHeaderVal(
        request.headers.get('cf-region') ||
        request.headers.get('cf-region-code') ||
        request.headers.get('x-vercel-ip-country-region')
    );
    const country = decodeHeaderVal(
        request.headers.get('cf-ipcountry') ||
        request.headers.get('x-vercel-ip-country')
    );

    if (!city && !region && !country) return null;

    return normalizeGeoEntry({
        city,
        region,
        country,
        source: 'proxy_header',
    });
}

export function formatLocationStrings({ city = '', region = '', country = '' } = {}) {
    const cleanCity = String(city || '').trim();
    const cleanRegion = String(region || '').trim();
    const cleanCountry = String(country || '').trim();

    const shortParts = [];
    if (cleanCity) shortParts.push(cleanCity);
    if (cleanRegion && cleanRegion.toLowerCase() !== cleanCity.toLowerCase()) {
        shortParts.push(cleanRegion);
    }
    if (shortParts.length === 0 && cleanCountry) {
        shortParts.push(cleanCountry);
    }

    const fullParts = [];
    if (cleanCity) fullParts.push(cleanCity);
    if (cleanRegion && cleanRegion.toLowerCase() !== cleanCity.toLowerCase()) {
        fullParts.push(cleanRegion);
    }
    if (cleanCountry && cleanCountry.toLowerCase() !== cleanRegion.toLowerCase()) {
        fullParts.push(cleanCountry);
    }

    return {
        shortLabel: shortParts.join(', '),
        label: fullParts.join(', '),
    };
}

export function normalizeGeoEntry(raw = {}) {
    if (!raw || typeof raw !== 'object') return null;
    const city = String(raw.city || '').trim();
    const region = String(raw.region || '').trim();
    const country = String(raw.country || '').trim();
    const isp = String(raw.isp || '').trim();
    const { shortLabel, label } = formatLocationStrings({ city, region, country });
    if (!shortLabel && !label) return null;
    return {
        city,
        region,
        country,
        isp,
        shortLabel: shortLabel || label,
        label: label || shortLabel,
        isProxy: false,
        isPrivate: false,
        source: raw.source || 'ip_lookup',
        updatedAt: raw.updatedAt || new Date().toISOString(),
    };
}

function isFreshCacheEntry(entry) {
    if (!entry || !entry.updatedAt) return false;
    const ts = new Date(entry.updatedAt).getTime();
    if (Number.isNaN(ts)) return false;
    return Date.now() - ts < CACHE_TTL_MS;
}

async function lookupBatchIpApi(ips) {
    if (!ips.length) return {};
    const out = {};
    try {
        const res = await fetch(
            'http://ip-api.com/batch?fields=status,country,countryCode,regionName,city,isp,query',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(ips.slice(0, 100)),
                signal: AbortSignal.timeout(2500),
            }
        );
        if (!res.ok) return out;
        const rows = await res.json();
        if (!Array.isArray(rows)) return out;
        for (const row of rows) {
            if (row?.status !== 'success' || !row?.query) continue;
            const entry = normalizeGeoEntry({
                city: row.city || '',
                region: row.regionName || '',
                country: row.country || row.countryCode || '',
                isp: row.isp || '',
                source: 'ip-api',
            });
            if (entry) {
                out[normalizeIp(row.query)] = entry;
            }
        }
    } catch {
        // Silent fallback handled by caller
    }
    return out;
}

async function lookupSingleIpWhoIs(ip) {
    try {
        const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
            signal: AbortSignal.timeout(2000),
        });
        if (!res.ok) return null;
        const data = await res.json();
        if (!data?.success) return null;
        return normalizeGeoEntry({
            city: data.city || '',
            region: data.region || '',
            country: data.country || data.country_code || '',
            isp: data.connection?.isp || data.connection?.org || '',
            source: 'ipwhois',
        });
    } catch {
        return null;
    }
}

async function readPersistedGeoCache(supabase) {
    if (!supabase) return {};
    try {
        const { data } = await supabase
            .from('website_section_configs')
            .select('extra_config')
            .eq('section_id', IP_GEO_CACHE_SECTION_ID)
            .maybeSingle();
        const cache = data?.extra_config?.cache;
        return cache && typeof cache === 'object' ? cache : {};
    } catch {
        return {};
    }
}

async function writePersistedGeoCache(supabase, cacheObj) {
    if (!supabase || !cacheObj || typeof cacheObj !== 'object') return;
    try {
        const entries = Object.entries(cacheObj)
            .filter(([, val]) => val && isFreshCacheEntry(val))
            .sort((a, b) => new Date(b[1].updatedAt).getTime() - new Date(a[1].updatedAt).getTime())
            .slice(0, MAX_PERSISTED_IPS);

        const trimmed = Object.fromEntries(entries);
        await supabase
            .from('website_section_configs')
            .upsert(
                {
                    section_id: IP_GEO_CACHE_SECTION_ID,
                    extra_config: { cache: trimmed },
                    updated_at: new Date().toISOString(),
                },
                { onConflict: 'section_id' }
            );
    } catch {
        // Non-fatal cache write error
    }
}

function finalizeIpGeoEntry(ip, entry) {
    if (!entry) return null;
    if (isCloudflareProxyIp(ip) && entry.source !== 'proxy_header') {
        return {
            ...entry,
            isProxy: true,
            label: `${entry.label || entry.shortLabel} (Cloudflare Proxy)`,
        };
    }
    return {
        ...entry,
        isProxy: false,
    };
}

/**
 * Resolve approximate geo location for a list of IP addresses.
 * Returns a Map<normalizedIp, GeoResult>.
 */
export async function resolveLocationsForIps(rawIps = [], { supabase = null, hintsByIp = null } = {}) {
    const result = new Map();
    const lookupQueue = [];

    const uniqueIps = Array.from(
        new Set(
            rawIps
                .map(normalizeIp)
                .filter(Boolean)
        )
    );

    if (uniqueIps.length === 0) return result;

    // Pass 1: Classify private IPs and read memory cache / proxy headers
    const pendingCacheCheck = [];
    for (const ip of uniqueIps) {
        if (ip === 'unknown' || isPrivateOrLoopbackIp(ip)) {
            result.set(ip, {
                city: '',
                region: '',
                country: '',
                isp: '',
                shortLabel: 'Local / Unknown',
                label: 'Local / Private Network',
                isProxy: false,
                isPrivate: true,
                source: 'local',
            });
            continue;
        }

        const hint = hintsByIp?.get?.(ip);
        if (hint?.shortLabel) {
            memoryGeoCache.set(ip, hint);
            result.set(ip, finalizeIpGeoEntry(ip, hint));
            continue;
        }

        const memCached = memoryGeoCache.get(ip);
        if (memCached && isFreshCacheEntry(memCached) && memCached.shortLabel) {
            result.set(ip, finalizeIpGeoEntry(ip, memCached));
            continue;
        }

        pendingCacheCheck.push(ip);
    }

    if (pendingCacheCheck.length === 0) return result;

    // Pass 2: Read persisted cache from Supabase
    const persisted = await readPersistedGeoCache(supabase);
    for (const ip of pendingCacheCheck) {
        const saved = persisted[ip];
        if (saved && isFreshCacheEntry(saved) && saved.shortLabel) {
            memoryGeoCache.set(ip, saved);
            result.set(ip, finalizeIpGeoEntry(ip, saved));
        } else {
            lookupQueue.push(ip);
        }
    }

    if (lookupQueue.length === 0) return result;

    // Pass 3: External lookup for uncached IPs (including Cloudflare edge IPs)
    const batchTargets = lookupQueue.slice(0, MAX_LOOKUP_PER_REQUEST);
    const batchResults = await lookupBatchIpApi(batchTargets);

    const newlyResolved = {};
    const fallbackTargets = [];

    for (const ip of batchTargets) {
        if (batchResults[ip]) {
            const finalized = finalizeIpGeoEntry(ip, batchResults[ip]);
            memoryGeoCache.set(ip, finalized);
            result.set(ip, finalized);
            newlyResolved[ip] = finalized;
        } else {
            fallbackTargets.push(ip);
        }
    }

    if (fallbackTargets.length > 0 && fallbackTargets.length <= 5) {
        const fallbackEntries = await Promise.all(
            fallbackTargets.map(async (ip) => [ip, await lookupSingleIpWhoIs(ip)])
        );
        for (const [ip, entry] of fallbackEntries) {
            if (entry) {
                const finalized = finalizeIpGeoEntry(ip, entry);
                memoryGeoCache.set(ip, finalized);
                result.set(ip, finalized);
                newlyResolved[ip] = finalized;
            }
        }
    }

    // Fallback label for any Cloudflare IP if external geo lookup failed/timed out
    for (const ip of batchTargets) {
        if (!result.has(ip) && isCloudflareProxyIp(ip)) {
            result.set(ip, {
                city: '',
                region: '',
                country: '',
                isp: 'Cloudflare Proxy',
                shortLabel: 'Proxy IP (Cloudflare)',
                label: 'Cloudflare Edge Proxy',
                isProxy: true,
                isPrivate: false,
                source: 'proxy_detection',
            });
        }
    }

    if (Object.keys(newlyResolved).length > 0 && supabase) {
        await writePersistedGeoCache(supabase, {
            ...persisted,
            ...newlyResolved,
        });
    }

    return result;
}
