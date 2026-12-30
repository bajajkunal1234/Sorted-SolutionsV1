import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { resolveCustomerDisplayName } from '@/lib/v2/customerNameResolver';
import {
    normalizeGeoEntry,
    normalizeIp,
    resolveLocationsForIps,
} from '@/lib/v2/ipLocation';

export const dynamic = 'force-dynamic';

const IST_OFFSET_MS = 330 * 60 * 1000;
const INTERNAL_IPS = ['49.36.123.66', '152.58.'];

function isInternalIp(rawIp = '') {
    if (!rawIp || rawIp === 'unknown') return false;
    const ip = String(rawIp).split(',')[0].trim();
    if (ip === '::1' || ip === '127.0.0.1') return true;
    return INTERNAL_IPS.some(rule => (rule.endsWith('.') ? ip.startsWith(rule) : ip === rule));
}

function isBotUa(ua = '') {
    return /bot|crawl|spider|headlesschrome|meta-webindexer|facebookexternalhit|lighthouse|bingpreview|slurp|yandex|duckduckbot|google-inspectiontool|adsbot/i.test(ua || '');
}

function detectDevice(ua = '') {
    if (isBotUa(ua)) return 'Bot';
    if (/ipad|tablet|playbook|silk/i.test(ua)) return 'Tablet';
    if (/mobile|iphone|ipod|android/i.test(ua)) return 'Mobile';
    return 'Desktop';
}

function classifyAppArea(path = '') {
    const p = String(path || '/').toLowerCase();
    if (p.startsWith('/customer')) return 'Customer App';
    if (p.startsWith('/technician') || p === '/tech') return 'Technician App';
    if (p.startsWith('/admin') || p.startsWith('/newera')) return 'Admin Portal';
    if (p.startsWith('/login')) return 'Auth / Login';
    return 'Website';
}

function extractLandingUtm(rawUrl = '') {
    const str = String(rawUrl || '');
    const qIdx = str.indexOf('?');
    if (qIdx === -1) return {};
    try {
        const sp = new URLSearchParams(str.slice(qIdx + 1));
        return {
            utm_source: sp.get('utm_source') || null,
            utm_medium: sp.get('utm_medium') || null,
            utm_campaign: sp.get('utm_campaign') || null,
            gclid: sp.get('gclid') || null,
        };
    } catch {
        return {};
    }
}

function resolveSessionAttribution(session, fallbackUrl = '') {
    const urlAttr = extractLandingUtm(session.landing_url || fallbackUrl);
    return {
        utm_source: session.utm_source || urlAttr.utm_source || null,
        utm_medium: session.utm_medium || urlAttr.utm_medium || null,
        utm_campaign: session.utm_campaign || urlAttr.utm_campaign || null,
        gclid: session.gclid || urlAttr.gclid || null,
        referrer: session.referrer || '',
    };
}

function formatSource(attribution) {
    if (attribution.gclid) return 'Google Ads';
    if (attribution.utm_source) {
        const src = attribution.utm_source;
        const med = attribution.utm_medium ? ` / ${attribution.utm_medium}` : '';
        return `${src}${med}`;
    }
    const ref = (attribution.referrer || '').trim();
    if (!ref) return 'Direct';
    try {
        const host = new URL(ref).hostname.replace(/^www\./, '');
        if (host.includes('sortedsolutions.in')) return 'Internal Nav';
        if (host.includes('google.')) return 'Google Search';
        if (host.includes('instagram.')) return 'Instagram';
        if (host.includes('facebook.') || host.includes('fb.')) return 'Facebook';
        return host || 'Referral';
    } catch {
        return ref.slice(0, 32);
    }
}

function getDateWindow(range = '7d') {
    const nowMs = Date.now();
    const nowIst = new Date(nowMs + IST_OFFSET_MS);
    const todayIstMidnightUtc =
        Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate()) - IST_OFFSET_MS;

    switch (range) {
        case 'today':
            return { sinceIso: new Date(todayIstMidnightUtc).toISOString(), untilIso: null };
        case 'yesterday':
            return {
                sinceIso: new Date(todayIstMidnightUtc - 24 * 60 * 60 * 1000).toISOString(),
                untilIso: new Date(todayIstMidnightUtc).toISOString(),
            };
        case '24h':
            return { sinceIso: new Date(nowMs - 24 * 60 * 60 * 1000).toISOString(), untilIso: null };
        case '30d':
            return { sinceIso: new Date(nowMs - 30 * 24 * 60 * 60 * 1000).toISOString(), untilIso: null };
        case 'all':
            return { sinceIso: null, untilIso: null };
        case '7d':
        default:
            return { sinceIso: new Date(nowMs - 7 * 24 * 60 * 60 * 1000).toISOString(), untilIso: null };
    }
}

async function fetchInChunks(supabase, table, column, ids, selectCols, limitPerChunk = 1000) {
    if (!ids.length) return [];
    const results = [];
    const chunkSize = 80;
    for (let i = 0; i < ids.length; i += chunkSize) {
        const chunk = ids.slice(i, i + chunkSize);
        const { data, error } = await supabase
            .from(table)
            .select(selectCols)
            .in(column, chunk)
            .order('created_at', { ascending: true })
            .limit(limitPerChunk);
        if (!error && data) {
            results.push(...data);
        }
    }
    return results;
}

export async function GET(request) {
    try {
        const supabase = createServerSupabase();
        if (!supabase) {
            return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 503 });
        }

        const { searchParams } = new URL(request.url);
        const range = searchParams.get('range') || '7d';
        const includeBots = searchParams.get('includeBots') === 'true';
        const includeInternal = searchParams.get('includeInternal') === 'true';
        const appAreaFilter = searchParams.get('appArea') || 'all';
        const activityFilter = searchParams.get('activity') || 'all';
        const searchQuery = (searchParams.get('q') || '').trim().toLowerCase();
        const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '300', 10) || 300, 10), 800);

        const { sinceIso, untilIso } = getDateWindow(range);

        let sessionsQuery = supabase
            .from('visitor_sessions')
            .select('id, visitor_id, ip_address, user_agent, referrer, utm_source, utm_medium, utm_campaign, gclid, landing_url, last_path, app_area, user_id, user_name, user_phone, user_role, device_type, is_bot, is_internal, last_seen_at, created_at')
            .order('created_at', { ascending: false })
            .limit(limit);

        if (sinceIso) sessionsQuery = sessionsQuery.gte('created_at', sinceIso);
        if (untilIso) sessionsQuery = sessionsQuery.lt('created_at', untilIso);

        const { data: rawSessions, error: sessionsErr } = await sessionsQuery;

        if (sessionsErr) {
            return NextResponse.json({ success: false, error: sessionsErr.message }, { status: 500 });
        }

        const sessionsList = rawSessions || [];
        const sessionIds = sessionsList.map(s => s.id).filter(Boolean);

        const [eventsRows, pageViewRows, clickRows] = await Promise.all([
            fetchInChunks(
                supabase,
                'visitor_events',
                'session_id',
                sessionIds,
                'id, session_id, visitor_id, event_type, app_area, page_path, full_url, label, metadata, user_id, user_name, user_phone, user_role, created_at'
            ),
            fetchInChunks(
                supabase,
                'page_views',
                'session_id',
                sessionIds,
                'id, session_id, page_path, duration_seconds, created_at'
            ),
            fetchInChunks(
                supabase,
                'visitor_clicks',
                'session_id',
                sessionIds,
                'id, session_id, click_type, page_path, created_at'
            ),
        ]);

        // Group child rows by session_id
        const eventsBySession = new Map();
        for (const ev of eventsRows) {
            if (!eventsBySession.has(ev.session_id)) eventsBySession.set(ev.session_id, []);
            eventsBySession.get(ev.session_id).push(ev);
        }

        const pvsBySession = new Map();
        for (const pv of pageViewRows) {
            if (!pvsBySession.has(pv.session_id)) pvsBySession.set(pv.session_id, []);
            pvsBySession.get(pv.session_id).push(pv);
        }

        const clicksBySession = new Map();
        for (const cl of clickRows) {
            if (!clicksBySession.has(cl.session_id)) clicksBySession.set(cl.session_id, []);
            clicksBySession.get(cl.session_id).push(cl);
        }

        // Batch resolve customer names for identified phones missing a real name
        const phonesNeedingName = new Set();
        for (const s of sessionsList) {
            const evs = eventsBySession.get(s.id) || [];
            const phone = s.user_phone || evs.find(e => e.user_phone)?.user_phone || null;
            const name = s.user_name || evs.find(e => e.user_name)?.user_name || null;
            if (phone && (!name || /^customer\s+\d{4}$/i.test(name))) {
                phonesNeedingName.add(String(phone).replace(/\D/g, '').slice(-10));
            }
        }

        const customerNameByPhone = new Map();
        if (phonesNeedingName.size > 0) {
            const { data: customerMatches } = await supabase
                .from('customers')
                .select('id, phone, full_name, name')
                .in('phone', Array.from(phonesNeedingName).slice(0, 60));
            for (const c of customerMatches || []) {
                const digits = String(c.phone || '').replace(/\D/g, '').slice(-10);
                if (!digits) continue;
                const resolved = resolveCustomerDisplayName(c);
                if (resolved) customerNameByPhone.set(digits, resolved);
            }
        }

        // Collect proxy/header geo hints and resolve IP locations for non-filtered sessions
        const sessionGeoHintById = new Map();
        const hintsByIp = new Map();
        const candidateIps = [];

        for (const s of sessionsList) {
            const isBot = Boolean(s.is_bot || isBotUa(s.user_agent));
            const isInternal = Boolean(s.is_internal || isInternalIp(s.ip_address));
            if (!includeBots && isBot) continue;
            if (!includeInternal && isInternal) continue;

            const normIp = normalizeIp(s.ip_address);
            if (normIp) candidateIps.push(normIp);

            const evs = eventsBySession.get(s.id) || [];
            const geoHintRaw = evs.find(e => e?.metadata?.ip_geo)?.metadata?.ip_geo;
            const geoHint = geoHintRaw ? normalizeGeoEntry(geoHintRaw) : null;
            if (geoHint) {
                sessionGeoHintById.set(s.id, geoHint);
                if (normIp && !hintsByIp.has(normIp)) {
                    hintsByIp.set(normIp, geoHint);
                }
            }
        }

        const geoByIp = await resolveLocationsForIps(candidateIps, { supabase, hintsByIp });

        const enrichedSessions = [];
        const allFeedEvents = [];
        const pageVisitTally = new Map();
        const appAreaTally = new Map();

        for (const session of sessionsList) {
            const rawEvents = eventsBySession.get(session.id) || [];
            const rawPvs = pvsBySession.get(session.id) || [];
            const rawClicks = clicksBySession.get(session.id) || [];

            const isBot = Boolean(session.is_bot || isBotUa(session.user_agent));
            const isInternal = Boolean(session.is_internal || isInternalIp(session.ip_address));

            if (!includeBots && isBot) continue;
            if (!includeInternal && isInternal) continue;

            // Merge visitor_events + page_views + visitor_clicks into one chronological timeline
            const timeline = rawEvents.map(ev => ({
                id: ev.id,
                sessionId: ev.session_id,
                type: ev.event_type,
                label: ev.label || ev.event_type,
                url: ev.full_url || ev.page_path || '/',
                path: ev.page_path || '/',
                appArea: ev.app_area || classifyAppArea(ev.page_path),
                metadata: ev.metadata || {},
                sections: Array.isArray(ev.metadata?.sections) ? ev.metadata.sections : [],
                sectionName: ev.metadata?.section || null,
                durationSeconds: 0,
                userId: ev.user_id || null,
                userName: ev.user_name || null,
                userPhone: ev.user_phone || null,
                userRole: ev.user_role || null,
                createdAt: ev.created_at,
            }));

            // Attach page_view durations & backfill any legacy page_views without visitor_events
            for (const pv of rawPvs) {
                const pvTs = new Date(pv.created_at).getTime();
                const matchingEv = timeline.find(
                    t =>
                        t.type === 'page_view' &&
                        t.path === (pv.page_path || '/') &&
                        Math.abs(new Date(t.createdAt).getTime() - pvTs) <= 6000 &&
                        !t._pvMatched
                );
                if (matchingEv) {
                    matchingEv._pvMatched = true;
                    matchingEv.durationSeconds = Math.max(matchingEv.durationSeconds || 0, pv.duration_seconds || 0);
                } else {
                    timeline.push({
                        id: `pv-${pv.id}`,
                        sessionId: session.id,
                        type: 'page_view',
                        label: pv.page_path || '/',
                        url: pv.page_path || '/',
                        path: pv.page_path || '/',
                        appArea: classifyAppArea(pv.page_path),
                        metadata: {},
                        durationSeconds: pv.duration_seconds || 0,
                        userId: null,
                        userName: null,
                        userPhone: null,
                        userRole: null,
                        createdAt: pv.created_at,
                    });
                }
            }

            // Backfill legacy visitor_clicks
            for (const cl of rawClicks) {
                const clTs = new Date(cl.created_at).getTime();
                const evType = cl.click_type === 'whatsapp' ? 'whatsapp_click' : 'call_click';
                const alreadyExists = timeline.some(
                    t => t.type === evType && Math.abs(new Date(t.createdAt).getTime() - clTs) <= 6000
                );
                if (!alreadyExists) {
                    timeline.push({
                        id: `cl-${cl.id}`,
                        sessionId: session.id,
                        type: evType,
                        label: cl.click_type === 'whatsapp' ? 'Clicked WhatsApp Button' : 'Clicked Call Button',
                        url: cl.page_path || '/',
                        path: cl.page_path || '/',
                        appArea: classifyAppArea(cl.page_path),
                        metadata: { clickType: cl.click_type },
                        durationSeconds: 0,
                        userId: null,
                        userName: null,
                        userPhone: null,
                        userRole: null,
                        createdAt: cl.created_at,
                    });
                }
            }

            // Clean helper keys and sort chronologically
            timeline.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
            for (const item of timeline) delete item._pvMatched;

            // Identity resolution across session + events
            const latestIdentified = [...timeline].reverse().find(t => t.userPhone || t.userName || t.userId);
            const rawPhone = session.user_phone || latestIdentified?.userPhone || null;
            const phoneDigits = rawPhone ? String(rawPhone).replace(/\D/g, '').slice(-10) : null;
            let resolvedName = session.user_name || latestIdentified?.userName || null;
            if ((!resolvedName || /^customer\s+\d{4}$/i.test(resolvedName)) && phoneDigits && customerNameByPhone.has(phoneDigits)) {
                resolvedName = customerNameByPhone.get(phoneDigits);
            }
            const resolvedId = session.user_id || latestIdentified?.userId || null;
            const resolvedRole =
                session.user_role && session.user_role !== 'visitor'
                    ? session.user_role
                    : latestIdentified?.userRole || (phoneDigits || resolvedId ? 'customer' : 'visitor');

            const counts = {
                pageViews: 0,
                buttonClicks: 0,
                serviceViews: 0,
                cartEvents: 0,
                searches: 0,
                otpEvents: 0,
                logins: 0,
                bookings: 0,
                calls: 0,
                whatsapp: 0,
                clientErrors: 0,
            };

            const visitedAppsSet = new Set();
            if (session.app_area) visitedAppsSet.add(session.app_area);

            let lastActiveMs = new Date(session.created_at).getTime();
            const firstPage = timeline.find(t => t.type === 'page_view');
            const landingUrl = session.landing_url || firstPage?.url || '/';
            let lastPath = session.last_path || landingUrl;

            for (const item of timeline) {
                const ts = new Date(item.createdAt).getTime();
                if (ts > lastActiveMs) lastActiveMs = ts;
                if (item.appArea) visitedAppsSet.add(item.appArea);

                if (item.type === 'page_view') {
                    counts.pageViews += 1;
                    lastPath = item.url || item.path || lastPath;
                    const key = item.path || '/';
                    pageVisitTally.set(key, (pageVisitTally.get(key) || 0) + 1);
                } else if (item.type === 'call_click') {
                    counts.calls += 1;
                } else if (item.type === 'whatsapp_click') {
                    counts.whatsapp += 1;
                } else if (item.type === 'service_view') {
                    counts.serviceViews += 1;
                } else if (item.type === 'cart_add' || item.type === 'cart_remove' || item.type === 'cart_open') {
                    counts.cartEvents += 1;
                } else if (item.type === 'search' || item.type === 'location_select') {
                    counts.searches += 1;
                } else if (item.type === 'otp_requested' || item.type === 'otp_verified') {
                    counts.otpEvents += 1;
                } else if (item.type === 'login' || item.type === 'logout' || item.type === 'customer_signup') {
                    counts.logins += 1;
                } else if (
                    item.type === 'checkout_started' ||
                    item.type === 'booking_submitted' ||
                    item.type === 'payment_success' ||
                    item.type === 'callback_requested'
                ) {
                    counts.bookings += 1;
                } else if (item.type === 'client_error') {
                    counts.clientErrors += 1;
                } else {
                    counts.buttonClicks += 1;
                }
            }

            if (visitedAppsSet.size === 0) visitedAppsSet.add(classifyAppArea(landingUrl));
            const appAreas = Array.from(visitedAppsSet);
            const primaryAppArea =
                session.app_area ||
                appAreas.find(a => a !== 'Website') ||
                appAreas[0] ||
                'Website';

            const totalDurationSeconds = rawPvs.length > 0
                ? rawPvs.reduce((acc, pv) => acc + (pv.duration_seconds || 0), 0)
                : timeline.reduce((acc, t) => acc + (t.durationSeconds || 0), 0);

            const totalActions =
                counts.buttonClicks +
                counts.serviceViews +
                counts.cartEvents +
                counts.searches +
                counts.otpEvents +
                counts.logins +
                counts.bookings +
                counts.calls +
                counts.whatsapp;

            const attribution = resolveSessionAttribution(session, firstPage?.url);
            const isPaidAd = Boolean(attribution.gclid || (attribution.utm_medium || '').toLowerCase() === 'cpc');
            const sourceLabel = formatSource(attribution);
            const ipLocation =
                sessionGeoHintById.get(session.id) ||
                geoByIp.get(normalizeIp(session.ip_address)) ||
                null;

            // Apply optional request filters
            if (appAreaFilter !== 'all' && !appAreas.includes(appAreaFilter)) continue;

            if (activityFilter === 'identified' && !phoneDigits && !resolvedId) continue;
            if (activityFilter === 'bookings' && counts.bookings === 0) continue;
            if (activityFilter === 'cart' && counts.cartEvents === 0) continue;
            if (activityFilter === 'otp' && counts.otpEvents === 0 && counts.logins === 0) continue;
            if (activityFilter === 'calls' && counts.calls === 0 && counts.whatsapp === 0) continue;
            if (activityFilter === 'google_ads' && !isPaidAd) continue;
            if (activityFilter === 'errors' && counts.clientErrors === 0) continue;

            if (searchQuery) {
                const haystack = [
                    session.id,
                    session.visitor_id,
                    session.ip_address,
                    ipLocation?.shortLabel,
                    ipLocation?.label,
                    ipLocation?.city,
                    ipLocation?.region,
                    ipLocation?.country,
                    ipLocation?.isp,
                    rawPhone,
                    resolvedName,
                    resolvedRole,
                    landingUrl,
                    lastPath,
                    sourceLabel,
                    attribution.utm_campaign,
                    session.referrer,
                    ...appAreas,
                    ...timeline.map(t => [
                        t.type,
                        t.label,
                        t.url,
                        t.sectionName,
                        ...(t.sections || []).map(sec => sec.name),
                    ].filter(Boolean).join(' ')),
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!haystack.includes(searchQuery)) continue;
            }

            for (const area of appAreas) {
                appAreaTally.set(area, (appAreaTally.get(area) || 0) + 1);
            }

            const enriched = {
                id: session.id,
                visitorId: session.visitor_id || session.id,
                ipAddress: session.ip_address || 'unknown',
                ipLocation,
                locationLabel: ipLocation?.shortLabel || '',
                deviceType: session.device_type || detectDevice(session.user_agent),
                userAgent: session.user_agent || '',
                isBot,
                isInternal,
                userId: resolvedId,
                userName: resolvedName,
                userPhone: phoneDigits || rawPhone,
                userRole: resolvedRole,
                isIdentified: Boolean(phoneDigits || resolvedId),
                appArea: primaryAppArea,
                appAreas,
                landingUrl,
                lastPath,
                sourceLabel,
                referrer: session.referrer || '',
                utmSource: attribution.utm_source,
                utmMedium: attribution.utm_medium,
                utmCampaign: attribution.utm_campaign,
                gclid: attribution.gclid,
                isPaidAd,
                createdAt: session.created_at,
                lastActiveAt: new Date(lastActiveMs).toISOString(),
                totalDurationSeconds,
                pagesCount: counts.pageViews || rawPvs.length || 1,
                totalActions,
                counts,
                timeline,
            };

            enrichedSessions.push(enriched);

            for (const ev of timeline) {
                allFeedEvents.push({
                    ...ev,
                    visitorPhone: enriched.userPhone,
                    visitorName: enriched.userName,
                    visitorRole: enriched.userRole,
                    ipAddress: enriched.ipAddress,
                    ipLocation: enriched.ipLocation,
                    locationLabel: enriched.locationLabel,
                    sourceLabel: enriched.sourceLabel,
                    deviceType: enriched.deviceType,
                });
            }
        }

        // Default sort: most recently active first
        enrichedSessions.sort(
            (a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime()
        );
        allFeedEvents.sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );

        const summary = {
            totalSessions: enrichedSessions.length,
            identifiedVisitors: enrichedSessions.filter(s => s.isIdentified).length,
            totalPageViews: enrichedSessions.reduce((acc, s) => acc + s.pagesCount, 0),
            totalActions: enrichedSessions.reduce((acc, s) => acc + s.totalActions, 0),
            totalCallsWhatsapp: enrichedSessions.reduce((acc, s) => acc + s.counts.calls + s.counts.whatsapp, 0),
            totalCartEvents: enrichedSessions.reduce((acc, s) => acc + s.counts.cartEvents, 0),
            totalOtpLogins: enrichedSessions.reduce((acc, s) => acc + s.counts.otpEvents + s.counts.logins, 0),
            totalBookings: enrichedSessions.reduce((acc, s) => acc + s.counts.bookings, 0),
            googleAdsSessions: enrichedSessions.filter(s => s.isPaidAd).length,
            appBreakdown: Array.from(appAreaTally.entries())
                .map(([appArea, count]) => ({ appArea, count }))
                .sort((a, b) => b.count - a.count),
            topPages: Array.from(pageVisitTally.entries())
                .map(([path, count]) => ({ path, count }))
                .sort((a, b) => b.count - a.count)
                .slice(0, 12),
        };

        return NextResponse.json({
            success: true,
            range,
            summary,
            sessions: enrichedSessions,
            recentEvents: allFeedEvents.slice(0, 350),
        });
    } catch (error) {
        console.error('[api/v2/analytics GET error]:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
