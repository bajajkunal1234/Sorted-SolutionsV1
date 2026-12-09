import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import {
    THEME_SECTION_ID,
    DEFAULT_THEME_CONFIG,
    sanitizeThemeConfig,
} from '@/lib/v2/themeConfig';
import {
    fetchHomepageThemeConfig,
    invalidateServerCatalogCache,
} from '@/lib/v2/serverCatalog';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const theme = await fetchHomepageThemeConfig();
        return NextResponse.json({
            success: true,
            data: theme || DEFAULT_THEME_CONFIG,
        });
    } catch (err) {
        console.error('[API theme-config] GET error:', err);
        return NextResponse.json({
            success: true,
            data: DEFAULT_THEME_CONFIG,
            isFallback: true,
        });
    }
}

export async function POST(request) {
    try {
        const supabase = createServerSupabase();
        if (!supabase) {
            return NextResponse.json(
                { success: false, error: 'Database connection failed' },
                { status: 500 }
            );
        }

        const body = await request.json();
        const rawTheme = body?.theme && typeof body.theme === 'object' ? body.theme : body;
        const nowIso = new Date().toISOString();
        const sanitized = sanitizeThemeConfig({
            ...rawTheme,
            updatedAt: nowIso,
        });

        const { error } = await supabase
            .from('website_section_configs')
            .upsert(
                {
                    section_id: THEME_SECTION_ID,
                    extra_config: sanitized,
                    updated_at: nowIso,
                },
                { onConflict: 'section_id' }
            );

        if (error) throw error;

        invalidateServerCatalogCache();

        return NextResponse.json({
            success: true,
            message: 'Website V2 theme settings saved successfully',
            data: sanitized,
            updatedAt: nowIso,
        });
    } catch (err) {
        console.error('[API theme-config] POST error:', err);
        return NextResponse.json(
            { success: false, error: err.message || 'Failed to save theme settings' },
            { status: 500 }
        );
    }
}
