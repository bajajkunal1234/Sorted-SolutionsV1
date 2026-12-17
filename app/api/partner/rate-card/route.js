import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { authenticatePartnerRequest } from '@/lib/partnerAuth';
import { PARTNER_SETTINGS_KEY, mergePartnerSettings } from '@/lib/partnerConfig';
import { fetchPartnerRateCardCatalog, resolveJobInspectionFee } from '@/lib/partnerRateCardService';

export const dynamic = 'force-dynamic';

export async function GET(request) {
    try {
        const supabase = createServerSupabase();
        const authResult = await authenticatePartnerRequest(supabase, request);
        if (authResult.error) {
            return NextResponse.json({ success: false, error: authResult.error }, { status: authResult.status });
        }

        const { searchParams } = new URL(request.url);
        const category = searchParams.get('category');

        const [{ categories }, settingsRes] = await Promise.all([
            fetchPartnerRateCardCatalog(supabase, category || null),
            supabase.from('website_settings').select('value').eq('key', PARTNER_SETTINGS_KEY).maybeSingle(),
        ]);

        const settings = mergePartnerSettings(settingsRes.data?.value || {});
        const inspectionFee = resolveJobInspectionFee(settings.finance, category || 'ac');

        return NextResponse.json({
            success: true,
            categories,
            inspectionFee,
            financeSettings: settings.finance,
        });
    } catch (error) {
        console.error('[GET /api/partner/rate-card]', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
