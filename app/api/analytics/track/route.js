import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import {
    extractClientIp,
    extractProxyGeo,
    isCloudflareProxyIp,
    isPrivateOrLoopbackIp,
} from '@/lib/v2/ipLocation';

// Owner/internal IP prefixes & addresses (tagged as is_internal in Analytics V2)
const EXCLUDED_IPS = [
    '49.36.123.66',
    '152.58.',
];

function isInternalIp(rawIp) {
    if (!rawIp || rawIp === 'unknown') return false;
    const clientIp = rawIp.split(',')[0].trim();
    if (clientIp === '::1' || clientIp === '127.0.0.1') return true;
    return EXCLUDED_IPS.some(rule =>
        rule.endsWith('.') ? clientIp.startsWith(rule) : clientIp === rule
    );
}

function classifyAppArea(pathname = '') {
    const p = String(pathname || '/').toLowerCase();
    if (p.startsWith('/customer')) return 'Customer App';
    if (p.startsWith('/technician') || p === '/tech') return 'Technician App';
    if (p.startsWith('/admin') || p.startsWith('/newera')) return 'Admin Portal';
    if (p.startsWith('/login')) return 'Auth / Login';
    return 'Website';
}

function isBotUserAgent(ua = '') {
    return /bot|crawl|spider|headlesschrome|meta-webindexer|facebookexternalhit|lighthouse|bingpreview|slurp|yandex|duckduckbot|google-inspectiontool|adsbot/i.test(ua);
}

function detectDeviceType(ua = '') {
    if (isBotUserAgent(ua)) return 'Bot';
    if (/ipad|tablet|playbook|silk/i.test(ua)) return 'Tablet';
    if (/mobile|iphone|ipod|android/i.test(ua)) return 'Mobile';
    return 'Desktop';
}

function extractAttributionFromUrl(rawUrl = '') {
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

async function ensureSession(supabase, {
    session_id,
    visitor_id,
    ip_address,
    user_agent,
    referrer,
    utm_source,
    utm_medium,
    utm_campaign,
    gclid,
    pathname,
    full_url,
    app_area,
    user_id,
    user_name,
    user_phone,
    user_role,
    is_internal,
    is_bot,
    device_type,
}) {
    if (!session_id) return;
    const nowIso = new Date().toISOString();
    const urlAttr = extractAttributionFromUrl(full_url || pathname);
    const effectiveUtmSource = utm_source || urlAttr.utm_source || null;
    const effectiveUtmMedium = utm_medium || urlAttr.utm_medium || null;
    const effectiveUtmCampaign = utm_campaign || urlAttr.utm_campaign || null;
    const effectiveGclid = gclid || urlAttr.gclid || null;

    const { data: existingSession } = await supabase
        .from('visitor_sessions')
        .select('id, ip_address, referrer, utm_source, utm_medium, utm_campaign, gclid, user_id, user_name, user_phone, user_role, app_area, is_internal')
        .eq('id', session_id)
        .maybeSingle();

    if (!existingSession) {
        await supabase
            .from('visitor_sessions')
            .insert({
                id: session_id,
                visitor_id: visitor_id || session_id,
                ip_address: ip_address || 'unknown',
                user_agent: user_agent || 'unknown',
                referrer: referrer || '',
                utm_source: effectiveUtmSource,
                utm_medium: effectiveUtmMedium,
                utm_campaign: effectiveUtmCampaign,
                ...(effectiveGclid ? { gclid: effectiveGclid } : {}),
                landing_url: full_url || pathname || '/',
                last_path: full_url || pathname || '/',
                app_area: app_area || classifyAppArea(pathname),
                user_id: user_id || null,
                user_name: user_name || null,
                user_phone: user_phone || null,
                user_role: user_role || (user_phone || user_id ? 'customer' : 'visitor'),
                device_type: device_type || detectDeviceType(user_agent),
                is_bot: Boolean(is_bot),
                is_internal: Boolean(is_internal),
                last_seen_at: nowIso,
            });
    } else {
        const shouldUpgradeIp =
            ip_address &&
            ip_address !== 'unknown' &&
            !isPrivateOrLoopbackIp(ip_address) &&
            !isCloudflareProxyIp(ip_address) &&
            (!existingSession.ip_address ||
                existingSession.ip_address === 'unknown' ||
                isPrivateOrLoopbackIp(existingSession.ip_address) ||
                isCloudflareProxyIp(existingSession.ip_address));

        const patch = {
            last_seen_at: nowIso,
            ...(shouldUpgradeIp ? { ip_address } : {}),
            ...(referrer && !existingSession.referrer ? { referrer } : {}),
            ...(effectiveUtmSource && !existingSession.utm_source ? { utm_source: effectiveUtmSource } : {}),
            ...(effectiveUtmMedium && !existingSession.utm_medium ? { utm_medium: effectiveUtmMedium } : {}),
            ...(effectiveUtmCampaign && !existingSession.utm_campaign ? { utm_campaign: effectiveUtmCampaign } : {}),
            ...(effectiveGclid && !existingSession.gclid ? { gclid: effectiveGclid } : {}),
            ...(is_internal && !existingSession.is_internal ? { is_internal: true } : {}),
            ...(full_url || pathname ? { last_path: full_url || pathname } : {}),
            ...(app_area && (!existingSession.app_area || app_area !== 'Website') ? { app_area } : {}),
            ...(user_id && !existingSession.user_id ? { user_id } : {}),
            ...(user_name && (!existingSession.user_name || /^customer\s+\d{4}$/i.test(existingSession.user_name)) ? { user_name } : {}),
            ...(user_phone && !existingSession.user_phone ? { user_phone } : {}),
            ...(user_role && (!existingSession.user_role || existingSession.user_role === 'visitor') ? { user_role } : {}),
        };
        await supabase
            .from('visitor_sessions')
            .update(patch)
            .eq('id', session_id);
    }
}

export async function POST(request) {
    try {
        const body = await request.json();
        const {
            visitor_id,
            pathname: rawPathname,
            page_path: rawPagePath,
            full_url,
            referrer,
            type, // 'pageview' | 'duration_update' | 'event' | 'identify'
            session_id,
            utm_source,
            utm_medium,
            utm_campaign,
            gclid,
            app_area,
            user_id,
            user_name,
            user_phone,
            user_role,
            event_type,
            label,
            metadata,
        } = body;
        const pathname = rawPathname || rawPagePath || '/';

        const supabase = createServerSupabase();
        if (!supabase) return NextResponse.json({ error: 'DB unavailable' }, { status: 503 });

        const ip_address = extractClientIp(request);
        const proxyGeo = extractProxyGeo(request);
        const user_agent = request.headers.get('user-agent') || 'unknown';
        const resolvedArea = app_area || classifyAppArea(pathname || '/');
        const is_bot = isBotUserAgent(user_agent);
        const is_internal = isInternalIp(ip_address) || resolvedArea === 'Admin Portal' || resolvedArea === 'Technician App';
        const device_type = detectDeviceType(user_agent);

        if (type === 'pageview') {
            if (!visitor_id || !session_id) {
                return NextResponse.json({ success: false, error: 'Missing visitor_id or session_id' }, { status: 400 });
            }

            await ensureSession(supabase, {
                session_id,
                visitor_id,
                ip_address,
                user_agent,
                referrer,
                utm_source,
                utm_medium,
                utm_campaign,
                gclid,
                pathname: pathname || '/',
                full_url: full_url || pathname || '/',
                app_area: resolvedArea,
                user_id,
                user_name,
                user_phone,
                user_role,
                is_internal,
                is_bot,
                device_type,
            });

            const [{ data: pageView, error: pvError }, { data: pvEvent }] = await Promise.all([
                supabase
                    .from('page_views')
                    .insert({
                        session_id,
                        page_path: pathname || '/',
                        duration_seconds: 0,
                    })
                    .select('id')
                    .single(),
                supabase
                    .from('visitor_events')
                    .insert({
                        session_id,
                        visitor_id,
                        event_type: 'page_view',
                        app_area: resolvedArea,
                        page_path: pathname || '/',
                        full_url: full_url || pathname || '/',
                        label: full_url || pathname || '/',
                        metadata: {
                            ...(referrer ? { referrer } : {}),
                            ...(gclid ? { gclid } : {}),
                            ...(utm_source ? { utm_source } : {}),
                            ...(utm_medium ? { utm_medium } : {}),
                            ...(utm_campaign ? { utm_campaign } : {}),
                            ...(proxyGeo ? { ip_geo: proxyGeo } : {}),
                        },
                        user_id: user_id || null,
                        user_name: user_name || null,
                        user_phone: user_phone || null,
                        user_role: user_role || null,
                    })
                    .select('id')
                    .single(),
            ]);

            if (pvError) {
                console.error('[tracker] PV error:', pvError.message);
            }

            return NextResponse.json({
                success: true,
                page_view_id: pageView?.id,
                visitor_event_id: pvEvent?.id || null,
            });
        }

        if (type === 'duration_update') {
            const { page_view_id, visitor_event_id, duration_seconds, sections_viewed } = body;
            const tasks = [];
            if (page_view_id && typeof duration_seconds === 'number') {
                tasks.push(
                    supabase
                        .from('page_views')
                        .update({ duration_seconds: Math.max(0, Math.round(duration_seconds)) })
                        .eq('id', page_view_id)
                );
            }

            if (Array.isArray(sections_viewed) && sections_viewed.length > 0 && (visitor_event_id || (session_id && pathname))) {
                const cleanSections = sections_viewed
                    .slice(0, 30)
                    .map(sec => ({
                        name: String(sec?.name || '').trim().slice(0, 80),
                        seconds: Math.max(0, Math.round(Number(sec?.seconds || 0))),
                    }))
                    .filter(sec => sec.name);

                if (cleanSections.length > 0) {
                    tasks.push((async () => {
                        let targetQuery = supabase
                            .from('visitor_events')
                            .select('id, metadata');

                        if (visitor_event_id) {
                            targetQuery = targetQuery.eq('id', visitor_event_id).limit(1);
                        } else {
                            targetQuery = targetQuery
                                .eq('session_id', session_id)
                                .eq('event_type', 'page_view')
                                .eq('page_path', pathname || '/')
                                .order('created_at', { ascending: false })
                                .limit(1);
                        }

                        const { data: rows } = await targetQuery;
                        const evRow = rows?.[0];
                        if (evRow) {
                            const prevMeta = evRow.metadata && typeof evRow.metadata === 'object' ? evRow.metadata : {};
                            await supabase
                                .from('visitor_events')
                                .update({
                                    metadata: {
                                        ...prevMeta,
                                        sections: cleanSections,
                                    },
                                })
                                .eq('id', evRow.id);
                        }
                    })());
                }
            }

            if (session_id) {
                tasks.push(
                    supabase
                        .from('visitor_sessions')
                        .update({ last_seen_at: new Date().toISOString() })
                        .eq('id', session_id)
                );
            }
            await Promise.all(tasks);
            return NextResponse.json({ success: true });
        }

        if (type === 'event') {
            if (!session_id || !event_type) {
                return NextResponse.json({ success: false, error: 'Missing session_id or event_type' }, { status: 400 });
            }

            await ensureSession(supabase, {
                session_id,
                visitor_id,
                ip_address,
                user_agent,
                pathname: pathname || '/',
                full_url: full_url || pathname || '/',
                app_area: resolvedArea,
                user_id,
                user_name,
                user_phone,
                user_role,
                is_internal,
                is_bot,
                device_type,
            });

            await supabase.from('visitor_events').insert({
                session_id,
                visitor_id: visitor_id || session_id,
                event_type: String(event_type).slice(0, 64),
                app_area: resolvedArea,
                page_path: pathname || '/',
                full_url: full_url || pathname || '/',
                label: String(label || event_type).slice(0, 180),
                metadata: metadata && typeof metadata === 'object' ? metadata : {},
                user_id: user_id || null,
                user_name: user_name || null,
                user_phone: user_phone || null,
                user_role: user_role || null,
            });

            return NextResponse.json({ success: true });
        }

        if (type === 'identify') {
            if (!session_id) {
                return NextResponse.json({ success: false, error: 'Missing session_id' }, { status: 400 });
            }

            await ensureSession(supabase, {
                session_id,
                visitor_id,
                ip_address,
                user_agent,
                pathname: pathname || '/',
                app_area: resolvedArea,
                user_id,
                user_name,
                user_phone,
                user_role,
                is_internal,
                is_bot,
                device_type,
            });

            const patch = {
                last_seen_at: new Date().toISOString(),
                ...(user_id ? { user_id } : {}),
                ...(user_name ? { user_name } : {}),
                ...(user_phone ? { user_phone } : {}),
                ...(user_role ? { user_role } : {}),
            };
            await supabase
                .from('visitor_sessions')
                .update(patch)
                .eq('id', session_id);

            return NextResponse.json({ success: true });
        }

        return NextResponse.json({ success: false, error: 'Invalid type' }, { status: 400 });
    } catch (error) {
        console.error('[analytics/track error]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
