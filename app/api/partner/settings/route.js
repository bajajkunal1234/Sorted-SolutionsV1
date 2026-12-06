import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import {
    PARTNER_SETTINGS_KEY,
    CORE_APPLIANCE_OPTIONS,
    mergePartnerSettings,
} from '@/lib/partnerConfig';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const supabase = createServerSupabase();
        if (!supabase) {
            return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 503 });
        }

        const [settingsRes, brandsRes, catsRes] = await Promise.all([
            supabase
                .from('website_settings')
                .select('value, updated_at')
                .eq('key', PARTNER_SETTINGS_KEY)
                .maybeSingle(),
            supabase
                .from('brands')
                .select('id, name, active')
                .eq('active', true)
                .order('name'),
            supabase
                .from('booking_categories')
                .select('id, name, slug')
                .order('name'),
        ]);

        const settings = mergePartnerSettings(settingsRes.data?.value || {});
        const dbBrands = (brandsRes.data || []).map(b => b.name).filter(Boolean);
        const dbCategories = catsRes.data || [];

        return NextResponse.json({
            success: true,
            settings,
            appliances: CORE_APPLIANCE_OPTIONS,
            dbCategories,
            dbBrands,
            updatedAt: settingsRes.data?.updated_at || null,
        });
    } catch (error) {
        console.error('[GET /api/partner/settings]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
