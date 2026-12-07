import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

const SECTION_ID = 'technician-join-applications';
const ALLOWED_STATUSES = ['new', 'contacted', 'interviewed', 'hired', 'rejected'];

function normalizePhone(raw = '') {
    return String(raw || '').replace(/[^\d+]/g, '').trim();
}

function buildCounts(applications) {
    const counts = {
        all: applications.length,
        new: 0,
        contacted: 0,
        interviewed: 0,
        hired: 0,
        rejected: 0,
    };
    for (const app of applications) {
        const status = ALLOWED_STATUSES.includes(app?.status) ? app.status : 'new';
        counts[status] += 1;
    }
    return counts;
}

async function readApplications(supabase) {
    const { data, error } = await supabase
        .from('website_section_configs')
        .select('extra_config')
        .eq('section_id', SECTION_ID)
        .maybeSingle();

    if (error) throw error;

    const list = Array.isArray(data?.extra_config?.applications)
        ? data.extra_config.applications
        : [];

    return [...list].sort((a, b) => {
        const ta = new Date(a?.submittedAt || 0).getTime();
        const tb = new Date(b?.submittedAt || 0).getTime();
        return tb - ta;
    });
}

async function writeApplications(supabase, applications) {
    const { error } = await supabase
        .from('website_section_configs')
        .upsert(
            {
                section_id: SECTION_ID,
                extra_config: { applications },
                updated_at: new Date().toISOString(),
            },
            { onConflict: 'section_id' }
        );

    if (error) throw error;
}

export async function GET() {
    try {
        const supabase = createServerSupabase();
        const applications = await readApplications(supabase);
        return NextResponse.json({
            success: true,
            applications,
            counts: buildCounts(applications),
        });
    } catch (err) {
        console.error('Error fetching technician applications:', err);
        return NextResponse.json(
            { success: false, error: err.message || 'Failed to load technician applications' },
            { status: 500 }
        );
    }
}

export async function POST(request) {
    try {
        const body = await request.json();
        const name = String(body?.name || '').trim();
        const phone = normalizePhone(body?.phone);
        const email = String(body?.email || '').trim();
        const location = String(body?.location || '').trim();
        const experience = String(body?.experience || '').trim();
        const specialty = String(body?.specialty || 'All Appliances').trim() || 'All Appliances';
        const source = body?.source === 'footer_legacy' ? 'footer_legacy' : 'footer_v2';

        if (!name) {
            return NextResponse.json(
                { success: false, error: 'Please enter your full name.' },
                { status: 400 }
            );
        }

        const digitCount = phone.replace(/\D/g, '').length;
        if (digitCount < 10 && !email) {
            return NextResponse.json(
                { success: false, error: 'Please enter a valid 10-digit mobile number.' },
                { status: 400 }
            );
        }

        const now = new Date().toISOString();
        const application = {
            id: `techapp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name,
            phone,
            email,
            location,
            experience,
            specialty,
            source,
            status: 'new',
            notes: '',
            submittedAt: now,
            updatedAt: now,
        };

        const supabase = createServerSupabase();
        const existing = await readApplications(supabase);
        const updated = [application, ...existing];
        await writeApplications(supabase, updated);

        return NextResponse.json({
            success: true,
            application,
        });
    } catch (err) {
        console.error('Error saving technician application:', err);
        return NextResponse.json(
            { success: false, error: err.message || 'Failed to submit application' },
            { status: 500 }
        );
    }
}

export async function PATCH(request) {
    try {
        const body = await request.json();
        const id = String(body?.id || '').trim();
        if (!id) {
            return NextResponse.json({ success: false, error: 'Application ID is required' }, { status: 400 });
        }

        const supabase = createServerSupabase();
        const existing = await readApplications(supabase);
        const idx = existing.findIndex((item) => item?.id === id);

        if (idx === -1) {
            return NextResponse.json({ success: false, error: 'Application not found' }, { status: 404 });
        }

        const nextStatus = ALLOWED_STATUSES.includes(body?.status)
            ? body.status
            : existing[idx].status || 'new';
        const nextNotes = body?.notes !== undefined
            ? String(body.notes)
            : existing[idx].notes || '';

        const updatedItem = {
            ...existing[idx],
            status: nextStatus,
            notes: nextNotes,
            updatedAt: new Date().toISOString(),
        };

        const updated = [...existing];
        updated[idx] = updatedItem;
        await writeApplications(supabase, updated);

        return NextResponse.json({
            success: true,
            application: updatedItem,
            counts: buildCounts(updated),
        });
    } catch (err) {
        console.error('Error updating technician application:', err);
        return NextResponse.json(
            { success: false, error: err.message || 'Failed to update application' },
            { status: 500 }
        );
    }
}

export async function DELETE(request) {
    try {
        const { searchParams } = new URL(request.url);
        let id = String(searchParams.get('id') || '').trim();
        if (!id) {
            try {
                const body = await request.json();
                id = String(body?.id || '').trim();
            } catch {
                // Ignore empty JSON body
            }
        }

        if (!id) {
            return NextResponse.json({ success: false, error: 'Application ID is required' }, { status: 400 });
        }

        const supabase = createServerSupabase();
        const existing = await readApplications(supabase);
        const filtered = existing.filter((item) => item?.id !== id);

        if (filtered.length === existing.length) {
            return NextResponse.json({ success: false, error: 'Application not found' }, { status: 404 });
        }

        await writeApplications(supabase, filtered);

        return NextResponse.json({
            success: true,
            counts: buildCounts(filtered),
        });
    } catch (err) {
        console.error('Error deleting technician application:', err);
        return NextResponse.json(
            { success: false, error: err.message || 'Failed to delete application' },
            { status: 500 }
        );
    }
}
