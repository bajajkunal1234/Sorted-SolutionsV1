import { createServerSupabase } from '@/lib/supabase-server';
import { NextResponse } from 'next/server';

export async function POST(request) {
    try {
        const body = await request.json();
        const { session_id, click_type, page_path, app_area, user_id, user_name, user_phone, user_role } = body;

        if (!session_id || !click_type) {
            return NextResponse.json({ success: false, error: 'Missing session_id or click_type' }, { status: 400 });
        }

        if (click_type !== 'call' && click_type !== 'whatsapp') {
            return NextResponse.json({ success: false, error: 'Invalid click_type' }, { status: 400 });
        }

        const supabase = createServerSupabase();
        if (!supabase) return NextResponse.json({ error: 'DB unavailable' }, { status: 503 });

        const cleanPath = page_path || '/';
        const eventType = click_type === 'whatsapp' ? 'whatsapp_click' : 'call_click';
        const label = click_type === 'whatsapp' ? 'Clicked WhatsApp Button' : 'Clicked Call Button';

        const [{ error }] = await Promise.all([
            supabase
                .from('visitor_clicks')
                .insert({
                    session_id,
                    click_type,
                    page_path: cleanPath,
                }),
            supabase
                .from('visitor_events')
                .insert({
                    session_id,
                    event_type: eventType,
                    app_area: app_area || 'Website',
                    page_path: cleanPath,
                    full_url: cleanPath,
                    label,
                    user_id: user_id || null,
                    user_name: user_name || null,
                    user_phone: user_phone || null,
                    user_role: user_role || null,
                }),
            supabase
                .from('visitor_sessions')
                .update({ last_seen_at: new Date().toISOString() })
                .eq('id', session_id),
        ]);

        if (error) {
            console.error('[visitor_clicks track error]:', error);
            return NextResponse.json({ success: false, error: error.message }, { status: 500 });
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('[analytics/track/click error]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
