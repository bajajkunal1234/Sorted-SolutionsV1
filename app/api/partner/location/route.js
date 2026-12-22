import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { getClientIp, safeSupabaseCall } from '@/lib/partnerAuth';

export const dynamic = 'force-dynamic';

/**
 * POST /api/partner/location
 * Receives foreground & native BackgroundLocationService GPS/heartbeat pings
 * for Service Partners (`app_access = 'service_partner'`), updates
 * `technician_live_locations`, and appends to `technician_location_logs`.
 */
export async function POST(request) {
    try {
        const supabase = createServerSupabase();
        const body = await request.json();

        const partnerId = body.technician_id || body.technicianId;
        if (!partnerId) {
            return NextResponse.json({ ok: false, error: 'Partner ID is required' }, { status: 400 });
        }

        const headerToken = request.headers.get('x-session-token');
        const finalToken = body.session_token || headerToken;

        const { data: partner, error: partnerErr } = await supabase
            .from('technicians')
            .select('id, current_session_token, is_active, is_blocked, is_fired, onboarding_status, app_access')
            .eq('id', partnerId)
            .maybeSingle();

        if (partnerErr || !partner || !partner.current_session_token || partner.current_session_token !== finalToken) {
            return NextResponse.json({ ok: false, error: 'Unauthorized session' }, { status: 401 });
        }

        if ('app_access' in partner && partner.app_access !== 'service_partner') {
            return NextResponse.json({ ok: false, error: 'Not a Service Partner account' }, { status: 403 });
        }

        if (partner.is_fired || partner.is_blocked || partner.is_active !== true || (partner.onboarding_status || 'approved') !== 'approved') {
            return NextResponse.json({ ok: false, error: 'Partner location tracking disabled' }, { status: 403 });
        }

        const {
            latitude,
            longitude,
            is_on_job,
            tracking_source,
            is_online,
            duty_status,
            location_precision,
            battery_level,
            connectivity_status,
            is_mocked,
        } = body;

        const clientIp = getClientIp(request);
        const serverTime = new Date().toISOString();
        const finalIsOnline = is_online !== false;
        const finalPrecision = location_precision || 'precise';
        const hasCoords =
            latitude != null &&
            longitude != null &&
            !isNaN(Number(latitude)) &&
            !isNaN(Number(longitude));

        const updatePayload = {
            technician_id: partner.id,
            is_on_job: Boolean(is_on_job),
            tracking_source: tracking_source || 'native_partner',
            is_online: finalIsOnline,
            location_precision: finalPrecision,
            ip_address: clientIp,
            updated_at: serverTime,
        };

        if (hasCoords) {
            updatePayload.latitude = Number(latitude);
            updatePayload.longitude = Number(longitude);
        }

        if (duty_status) {
            updatePayload.duty_status = duty_status;
        } else if (finalIsOnline) {
            updatePayload.duty_status = is_on_job ? 'on_job' : 'on_duty';
        }

        if (battery_level !== undefined && battery_level !== null && !isNaN(Number(battery_level))) {
            updatePayload.battery_level = Number(battery_level);
        }
        if (connectivity_status) {
            updatePayload.connectivity_status = connectivity_status;
        }
        if (is_mocked !== undefined) {
            updatePayload.is_mocked = Boolean(is_mocked);
        }

        if (!hasCoords) {
            const { data: existingLoc } = await supabase
                .from('technician_live_locations')
                .select('latitude, longitude')
                .eq('technician_id', partner.id)
                .maybeSingle();

            if (existingLoc && existingLoc.latitude != null && existingLoc.longitude != null) {
                updatePayload.latitude = existingLoc.latitude;
                updatePayload.longitude = existingLoc.longitude;
            }
        }

        if (updatePayload.latitude != null && updatePayload.longitude != null) {
            const { error } = await supabase
                .from('technician_live_locations')
                .upsert(updatePayload, { onConflict: 'technician_id' });
            if (error) throw error;
        } else {
            const { error } = await supabase
                .from('technician_live_locations')
                .update(updatePayload)
                .eq('technician_id', partner.id);
            if (error) throw error;
        }

        if (hasCoords) {
            await safeSupabaseCall(
                supabase
                    .from('technician_location_logs')
                    .insert({
                        technician_id: partner.id,
                        latitude: Number(latitude),
                        longitude: Number(longitude),
                        is_on_job: Boolean(is_on_job),
                        tracking_source: tracking_source || 'native_partner',
                        is_online: finalIsOnline,
                        location_precision: finalPrecision,
                        battery_level: battery_level !== undefined && battery_level !== null ? Number(battery_level) : null,
                        connectivity_status: connectivity_status || null,
                        is_mocked: Boolean(is_mocked),
                        created_at: serverTime,
                    })
            );
        }

        return NextResponse.json({ ok: true });
    } catch (err) {
        console.error('[POST /api/partner/location]', err);
        return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
    }
}
