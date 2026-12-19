import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'
import { logInteractionServer } from '@/lib/log-interaction-server'
import { fireNotification } from '@/lib/fire-notification'
import { STATUS_TO_EVENT, TECH_SETTABLE_STATUSES } from '@/lib/jobStatuses'

export async function GET(request, { params }) {
    try {
        const { id } = params
        const includeDetails = new URL(request.url).searchParams.get('includeDetails') === '1'
        // Do NOT join active_rentals / active_amcs inline — they are views that may not exist
        // in all environments; a failed join returns error=truthy and causes a blanket 404.
        const { data: job, error } = await supabase
            .from('jobs')
            .select(`
                *,
                customer:accounts(id, name, phone, mobile, email, properties),
                assigned_technician:technicians!jobs_technician_id_fkey(id, name, phone)
            `)
            .eq('id', id)
            .single()

        if (error || !job) {
            return NextResponse.json({ error: 'Job not found', details: error?.message, hint: error?.hint, code: error?.code }, { status: 404 })
        }

        // Validate active session (bypass if requested by Admin via cookie)
        if (job.technician_id) {
            const isAdmin = request.cookies.get('admin_auth')?.value === '1';
            if (!isAdmin) {
                const sessionToken = request.headers.get('x-session-token')
                const { data: tech } = await supabase
                    .from('technicians')
                    .select('current_session_token')
                    .eq('id', job.technician_id)
                    .single()

                if (!tech || !tech.current_session_token || tech.current_session_token !== sessionToken) {
                    return NextResponse.json({ error: 'Unauthorized session' }, { status: 401 })
                }
            }
        }

        // Fetch rental, AMC, property, and (optionally) full job details in parallel
        const hasDbProperty = job.property_id && !String(job.property_id).startsWith('inline');
        const [rentalRes, amcRes, propRes, intRes, jobIntRes, quotaRes, invRes] = await Promise.all([
            job.rental_id
                ? supabase.from('active_rentals').select('*').eq('id', job.rental_id).maybeSingle()
                : Promise.resolve({ data: null }),
            job.amc_id
                ? supabase.from('active_amcs').select('*').eq('id', job.amc_id).maybeSingle()
                : Promise.resolve({ data: null }),
            hasDbProperty
                ? supabase.from('properties').select('latitude, longitude, location_verified_by, location_verified_at').eq('id', job.property_id).maybeSingle()
                : Promise.resolve({ data: null }),
            includeDetails
                ? supabase.from('interactions').select('*').eq('job_id', id).order('timestamp', { ascending: false }).limit(200)
                : Promise.resolve(null),
            includeDetails
                ? supabase.from('job_interactions').select('*').eq('job_id', id).order('created_at', { ascending: false })
                : Promise.resolve(null),
            includeDetails
                ? supabase.from('quotations').select('*').eq('job_id', id).order('created_at', { ascending: false })
                : Promise.resolve(null),
            includeDetails
                ? supabase.from('sales_invoices').select('*').eq('job_id', id).order('created_at', { ascending: false })
                : Promise.resolve(null),
        ]);

        const rentalData = rentalRes?.data || null
        const amcData = amcRes?.data || null
        const dbProp = propRes?.data || null

        if (dbProp) {
            job.property = {
                ...(job.property || {}),
                latitude: dbProp.latitude || job.property?.latitude || null,
                longitude: dbProp.longitude || job.property?.longitude || null,
                location_verified_by: dbProp.location_verified_by || job.property?.location_verified_by || null,
                location_verified_at: dbProp.location_verified_at || job.property?.location_verified_at || null,
            };
        }

        // Resolve property JSONB blob into normalised address fields
        const resolveProperty = (prop) => {
            if (!prop) return {};
            if (prop.address && typeof prop.address === 'object' && prop.address.line1) {
                const parts = [
                    prop.address.apartment || prop.address.flat || '',
                    prop.address.building || prop.address.line2 || '',
                    prop.address.line1 || prop.address.street || '',
                ].filter(Boolean);
                return {
                    address: parts.join(', '),
                    locality: prop.address.locality || '',
                    city: prop.address.city || '',
                    pincode: prop.address.pincode || '',
                    latitude: prop.latitude || prop.address.latitude || null,
                    longitude: prop.longitude || prop.address.longitude || null,
                };
            }
            if (prop.flat_number || prop.building_name) {
                const parts = [prop.flat_number || '', prop.building_name || '', prop.address || ''].filter(Boolean);
                return {
                    address: parts.join(', '),
                    locality: prop.locality || '',
                    city: prop.city || '',
                    pincode: prop.pincode || '',
                    latitude: prop.latitude || null,
                    longitude: prop.longitude || null,
                };
            }
            return {
                address: typeof prop.address === 'string' ? prop.address : '',
                locality: prop.locality || '',
                city: prop.city || '',
                pincode: prop.pincode || '',
                latitude: prop.latitude || null,
                longitude: prop.longitude || null,
            };
        };

        const customerObj = job.customer || {};

        // Enrich property from full account data if available
        const enrichPropertyFromAccount = (storedProp, accountProps) => {
            if (!storedProp || !Array.isArray(accountProps)) return storedProp;
            const match = accountProps.find(p => p.id && storedProp.id && String(p.id) === String(storedProp.id));
            if (!match) return storedProp;
            return { ...storedProp, ...match };
        };

        const enrichedProp = enrichPropertyFromAccount(job.property, customerObj.properties);
        const propData = resolveProperty(enrichedProp);

        let bookingData = {};
        if (typeof job.notes === 'string' && job.notes.startsWith('{')) {
            try { bookingData = JSON.parse(job.notes); } catch (e) { }
        }

        const displayPhone = customerObj.phone || customerObj.mobile || bookingData.customer?.phone || job.customer_phone || 'N/A';
        const rawAddr = bookingData.customer?.address || {};
        const bookingAddr = rawAddr.locality
            ? `${rawAddr.apartment || ''}, ${rawAddr.street || ''}, ${rawAddr.locality}, ${rawAddr.city}`.replace(/^, /, '')
            : null;

        const jobAddress = propData.address
            ? [propData.address, propData.locality, propData.city].filter(Boolean).join(', ')
            : (bookingAddr || 'No address');

        const transformedJob = {
            id: job.id,
            job_number: job.job_number,
            customerId: job.customer_id,
            customerName: customerObj.name || job.customer_name || 'Customer',
            mobile: displayPhone,
            email: customerObj.email,
            address: jobAddress,
            locality: propData.locality || '',
            city: propData.city || '',
            location: { lat: propData.latitude, lng: propData.longitude },
            product: {
                type: job.category || '',
                name: job.appliance || job.subcategory || '',
                brand: job.brand || '',
                model: job.model || '',
                warranty: job.warranty_status || 'Out of Warranty'
            },
            defect: job.issue || '',
            issueCategory: job.category || '',
            priority: job.priority || 'normal',
            status: job.status || 'new_job_request',
            source: job.source || null,
            assignedTo: job.technician_id,
            technician_name: job.technician_name || job.assigned_technician?.name || null,
            assigned_technician: job.assigned_technician || null,
            assignedAt: job.created_at,
            dueDate: job.scheduled_date || job.due_date,
            confirmedVisitTime: job.scheduled_time || job.confirmed_visit_time,
            startedAt: job.started_at,
            completedAt: job.completed_at,
            createdAt: job.created_at,
            notes: typeof job.notes === 'string' && !job.notes.startsWith('{') ? job.notes : job.description_notes,
            internalNotes: job.internal_notes,
            description: job.description || '',
            thumbnail: job.thumbnail || null,
            rental_id: job.rental_id || null,
            rental: rentalData,
            amc_id: job.amc_id || null,
            amc: amcData,
            // Lifecycle timestamps
            on_way_at: job.on_way_at || null,
            arrived_at: job.arrived_at || null,
            quotation_approved_at: job.quotation_approved_at || null,
            repair_note_added_at: job.repair_note_added_at || null,
            _raw_property: job.property
        }

        return NextResponse.json({
            success: true,
            job: transformedJob,
            ...(includeDetails ? {
                interactions: intRes?.data || [],
                jobInteractions: jobIntRes?.data || [],
                quotations: quotaRes?.data || [],
                invoices: invRes?.data || []
            } : {})
        })

    } catch (error) {
        console.error('Error in job detail API:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}

export async function PUT(request, { params }) {
    try {
        const { id } = params;
        const body = await request.json();
        const { _changeLog, updated_by_name, action, ...updates } = body;

        // Fetch current job state
        const { data: existing } = await supabase
            .from('jobs')
            .select('status, customer_id, customer_name, job_number, technician_id, technician_name, repair_note_added_at, on_way_at, arrived_at, property, property_id')
            .eq('id', id)
            .single();

        if (!existing) {
            return NextResponse.json({ error: 'Job not found' }, { status: 404 })
        }

        // Validate active session (bypass if requested by Admin via cookie)
        if (existing.technician_id) {
            const isAdmin = request.cookies.get('admin_auth')?.value === '1';
            if (!isAdmin) {
                const sessionToken = request.headers.get('x-session-token')
                const { data: tech } = await supabase
                    .from('technicians')
                    .select('current_session_token')
                    .eq('id', existing.technician_id)
                    .single()

                if (!tech || !tech.current_session_token || tech.current_session_token !== sessionToken) {
                    return NextResponse.json({ error: 'Unauthorized session' }, { status: 401 })
                }
            }
        }

        const customerId = existing?.customer_id ? String(existing.customer_id) : null;
        const customerName = existing?.customer_name || null;
        const jobRef = existing?.job_number || id;
        const techName = updated_by_name || existing?.technician_name || 'Technician';

        // ── Special action: mark_on_way ────────────────────────────────────
        // Tech clicked "Start Job & Share Location" — locks cx from cancel/reschedule
        if (action === 'mark_on_way') {
            const { error } = await supabase
                .from('jobs')
                .update({ on_way_at: new Date().toISOString() })
                .eq('id', id);
            if (error) return NextResponse.json({ error: 'Failed to record on_way_at' }, { status: 500 });

            supabase.from('job_interactions').insert([{
                job_id: id, type: 'on-way', message: `Technician is on the way`, user_name: techName
            }]).then(null, () => {});

            logInteractionServer({
                type: 'job-started',
                category: 'job',
                jobId: String(id),
                customerId,
                customerName,
                performedBy: existing?.technician_id || null,
                performedByName: techName,
                description: `Technician started job #${jobRef} and shared location`,
                metadata: { latitude: body.latitude || null, longitude: body.longitude || null },
                source: 'Technician App'
            });

            return NextResponse.json({ success: true, message: 'on_way_at recorded' });
        }

        // ── Special action: mark_arrived ───────────────────────────────────
        // Tech clicked "Mark as Arrived" — auto-advances to diagnosing_quoting if scheduled
        if (action === 'mark_arrived') {
            const now = new Date().toISOString();
            const newStatus = 
                existing?.status === 'scheduled' ? 'diagnosing_quoting' : 
                existing?.status === 'parts_ordered' ? 'work_in_progress' : 
                existing?.status;
                
            const { data: job, error } = await supabase
                .from('jobs')
                .update({ arrived_at: now, status: newStatus })
                .eq('id', id)
                .select()
                .single();
            if (error) return NextResponse.json({ error: 'Failed to record arrival' }, { status: 500 });

            const statusMsg = newStatus !== existing?.status 
                ? `Status changed: ${existing?.status} → ${newStatus} by ${techName} (arrived)`
                : null;

            if (statusMsg) {
                supabase.from('job_interactions').insert([{
                    job_id: id, type: 'status-changed', message: statusMsg, user_name: techName
                }]).then(null, () => {});
            }

            logInteractionServer({
                type: `job-status-${newStatus}`, category: 'job', jobId: String(id),
                customerId, customerName,
                performedBy: existing?.technician_id || null,
                performedByName: techName,
                description: `Job #${jobRef} — Arrived at customer location${statusMsg ? `. ${statusMsg}` : ''}`,
                metadata: { latitude: body.latitude || null, longitude: body.longitude || null },
                source: 'Technician App'
            });
            await fireNotification('job_diagnosing', {
                job_id: String(id), job_number: existing?.job_number,
                customer_id: customerId || undefined,
                technician_id: existing?.technician_id ? String(existing.technician_id) : undefined,
                customer_name: customerName || undefined, technician_name: techName,
            }).catch(() => {});

            return NextResponse.json({ success: true, job, message: `Arrived — status set to ${newStatus}` });
        }

        // ── Special action: verify_location ────────────────────────────────
        if (action === 'verify_location') {
            const lat = parseFloat(body.latitude);
            const lng = parseFloat(body.longitude);
            if (isNaN(lat) || isNaN(lng)) {
                return NextResponse.json({ error: 'Valid latitude and longitude are required' }, { status: 400 });
            }

            const verifiedBy = body.location_verified_by || techName || 'Technician';
            const verifiedAt = new Date().toISOString();

            // 1. Prepare updated property field
            const existingProp = existing?.property || {};
            const updatedProp = {
                ...existingProp,
                latitude: lat,
                longitude: lng,
                location_verified_by: verifiedBy,
                location_verified_at: verifiedAt
            };

            // 2. Update jobs table
            const { data: updatedJob, error: jobUpdateError } = await supabase
                .from('jobs')
                .update({ property: updatedProp })
                .eq('id', id)
                .select()
                .single();

            if (jobUpdateError) {
                console.error('[verify_location] jobs update failed:', jobUpdateError);
                return NextResponse.json({ error: 'Failed to update job property' }, { status: 500 });
            }

            // 3. Update properties table if property_id is set
            if (existing?.property_id && !String(existing.property_id).startsWith('inline')) {
                await supabase
                    .from('properties')
                    .update({
                        latitude: lat,
                        longitude: lng,
                        location_verified_by: verifiedBy,
                        location_verified_at: verifiedAt
                    })
                    .eq('id', existing.property_id);
            }

            // 4. Log to interactions
            const { error: intError } = await supabase.from('interactions').insert([{
                job_id: id,
                property_id: existing?.property_id && !String(existing.property_id).startsWith('inline') ? existing.property_id : null,
                customer_id: customerId,
                customer_name: customerName,
                type: 'location-updated',
                category: 'property',
                description: `Customer pin location updated and verified by ${verifiedBy} (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
                performed_by_name: verifiedBy,
                performed_by: existing?.technician_id || null,
                source: 'Technician App',
                timestamp: verifiedAt
            }]);
            if (intError) {
                console.error('[verify_location] interaction log failed:', intError.message);
            }

            return NextResponse.json({ success: true, job: updatedJob });
        }

        // ── Special action: add_repair_note ────────────────────────────────
        // Sets repair_note_added_at timestamp — gates Collect Payment button
        if (action === 'add_repair_note') {
            const now = new Date().toISOString();
            const { error } = await supabase
                .from('jobs')
                .update({ repair_note_added_at: now })
                .eq('id', id);
            if (error) return NextResponse.json({ error: 'Failed to record repair note' }, { status: 500 });

            const noteText = updates.note_text || body.note_text || body.repair_note || '';
            const attachments = body.attachments || body.metadata?.attachments || [];
            const partsAction = body.parts_action || body.metadata?.parts_action || null;

            supabase.from('job_interactions').insert([{
                job_id: id, type: 'repair-note-added',
                message: noteText ? `Repair note added: ${noteText}` : 'Repair note added',
                user_name: techName
            }]).then(null, () => {});

            logInteractionServer({
                type: 'repair-note-added',
                category: 'job',
                jobId: String(id),
                customerId,
                customerName,
                performedBy: existing?.technician_id || null,
                performedByName: techName,
                description: body.description || (noteText ? `Technician added repair/parts note: ${noteText}` : 'Technician added repair note'),
                metadata: {
                    note_text: noteText,
                    latitude: body.latitude || null,
                    longitude: body.longitude || null,
                    attachments: attachments,
                    ...(partsAction ? { parts_action: partsAction } : {}),
                    ...(body.metadata || {})
                },
                source: 'Technician App'
            });

            return NextResponse.json({ success: true, message: 'Repair note recorded' });
        }

        // ── Special action: approve_quotation (tech manual confirmation) ────
        if (action === 'approve_quotation') {
            const now = new Date().toISOString();
            const { data: job, error } = await supabase
                .from('jobs')
                .update({ quotation_approved_at: now, status: 'work_in_progress' })
                .eq('id', id)
                .select()
                .single();
            if (error) return NextResponse.json({ error: 'Failed to approve quotation' }, { status: 500 });

            const statusMsg = `Quotation approved by customer (confirmed by ${techName}) — status: work_in_progress`;
            supabase.from('job_interactions').insert([{
                job_id: id, type: 'quotation-approved', message: statusMsg, user_name: techName
            }]).then(null, () => {});
            logInteractionServer({
                type: 'quotation-approved', category: 'job', jobId: String(id),
                customerId, customerName, performedByName: techName,
                description: `Job #${jobRef} — ${statusMsg}`, source: 'Technician App'
            });
            await fireNotification('quotation_approved', {
                job_id: String(id), job_number: existing?.job_number,
                customer_id: customerId || undefined,
                technician_id: existing?.technician_id ? String(existing.technician_id) : undefined,
                customer_name: customerName || undefined, technician_name: techName,
            }).catch(() => {});

            return NextResponse.json({ success: true, job, message: 'Quotation approved — status set to Work In Progress' });
        }

        // ── Special action: full_payment_collected ─────────────────────────
        // Full payment received → auto-close job
        if (action === 'full_payment_collected') {
            const { data: job, error } = await supabase
                .from('jobs')
                .update({ status: 'closed', completed_at: new Date().toISOString() })
                .eq('id', id)
                .select()
                .single();
            if (error) return NextResponse.json({ error: 'Failed to close job' }, { status: 500 });

            const statusMsg = `Full payment collected by ${techName} — status: closed`;
            supabase.from('job_interactions').insert([{
                job_id: id, type: 'status-changed', message: statusMsg, user_name: techName
            }]).then(null, () => {});
            logInteractionServer({
                type: 'job-status-closed', category: 'job', jobId: String(id),
                customerId, customerName, performedByName: techName,
                description: `Job #${jobRef} — ${statusMsg}`, source: 'Technician App'
            });
            await fireNotification('job_closed', {
                job_id: String(id), job_number: existing?.job_number,
                customer_id: customerId || undefined,
                technician_id: existing?.technician_id ? String(existing.technician_id) : undefined,
                customer_name: customerName || undefined, technician_name: techName,
            }).catch(() => {});

            return NextResponse.json({ success: true, job, message: 'Job closed successfully' });
        }

        // ── Special action: close_job ──────────────────────────────────────
        // Technicians closing job with notes post-payment
        if (action === 'close_job') {
            const { data: job, error } = await supabase
                .from('jobs')
                .update({ 
                    status: 'closed', 
                    completed_at: new Date().toISOString(),
                    notes: updates.notes
                })
                .eq('id', id)
                .select()
                .single();
            if (error) {
                console.error('[technician/jobs PUT close_job] DB Error:', error.message);
                return NextResponse.json({ error: 'Failed to close job: ' + error.message }, { status: 500 });
            }

            const statusMsg = `Job closed by ${techName} with call closure notes`;
            supabase.from('job_interactions').insert([{
                job_id: id, type: 'status-changed', message: statusMsg, user_name: techName
            }]).then(null, () => {});
            logInteractionServer({
                type: 'job-status-closed', category: 'job', jobId: String(id),
                customerId, customerName, performedByName: techName,
                description: `Job #${jobRef} — ${statusMsg}`, source: 'Technician App'
            });
            await fireNotification('job_closed', {
                job_id: String(id), job_number: existing?.job_number,
                customer_id: customerId || undefined,
                technician_id: existing?.technician_id ? String(existing.technician_id) : undefined,
                customer_name: customerName || undefined, technician_name: techName,
            }).catch(() => {});

            return NextResponse.json({ success: true, job, message: 'Job closed successfully' });
        }

        // ── Standard field update ──────────────────────────────────────────

        // Gate: parts_ordered requires repair_note_added_at to be set
        if (updates.status === 'parts_ordered' && !existing?.repair_note_added_at && !updates.repair_note_added_at) {
            return NextResponse.json(
                { error: 'Please add a repair note describing the parts needed before setting Parts Ordered.' },
                { status: 400 }
            );
        }

        // Gate: only allow TECH_SETTABLE_STATUSES from technician endpoint
        if (updates.status && !TECH_SETTABLE_STATUSES.includes(updates.status)) {
            return NextResponse.json(
                { error: `Technicians cannot set status to "${updates.status}"` },
                { status: 403 }
            );
        }

        // Sanitize: only pass known DB columns to Supabase
        const ALLOWED = [
            'status', 'priority', 'technician_id', 'technician_name',
            'description', 'notes', 'scheduled_date', 'scheduled_time',
            'category', 'subcategory', 'appliance', 'brand', 'issue', 'model',
            'amount', 'property', 'property_id', 'rental_id', 'amc_id', 'source',
            'on_way_at', 'arrived_at', 'quotation_approved_at', 'repair_note_added_at',
            'completed_at', 'started_at', 'customer_id', 'customer_name',
            'warranty', 'warranty_proof', 'customer_rating', 'rating_note', 'rated_at', 'priority_note'
        ];
        const sanitizedUpdates = Object.fromEntries(
            Object.entries(updates).filter(([k]) => ALLOWED.includes(k))
        );

        const { data: job, error } = await supabase
            .from('jobs')
            .update(sanitizedUpdates)
            .eq('id', id)
            .select()
            .single();

        if (error) {
            console.error('[technician/jobs PUT] DB error:', error.message);
            return NextResponse.json({ error: 'Failed to update job' }, { status: 500 });
        }

        // Log UI field changes
        if (Array.isArray(_changeLog) && _changeLog.length > 0) {
            const changesWithoutStatus = _changeLog.filter(c => !c.toLowerCase().includes('status changed'));
            if (changesWithoutStatus.length > 0) {
                logInteractionServer({
                    type: 'job-edited', category: 'job', jobId: String(id),
                    customerId, customerName, performedByName: techName,
                    description: `Job updated: ${changesWithoutStatus.join('; ')}`,
                    source: 'Technician App'
                });
            }
        }

        // Log status change
        if (updates.status && existing && updates.status !== existing.status) {
            const statusMsg = `Status changed: ${existing.status} → ${updates.status} by ${techName}`;
            supabase.from('job_interactions').insert([{
                job_id: id, type: 'status-changed', message: statusMsg, user_name: techName
            }]).then(null, () => {});
            logInteractionServer({
                type: `job-status-${updates.status}`, category: 'job', jobId: String(id),
                customerId, customerName, performedByName: techName,
                description: `Job #${jobRef} — ${statusMsg}`, source: 'Technician App'
            });

            const notifEvent = STATUS_TO_EVENT[updates.status];
            if (notifEvent) {
                await fireNotification(notifEvent, {
                    job_id: String(id), job_number: existing?.job_number,
                    customer_id: customerId || undefined,
                    technician_id: existing?.technician_id ? String(existing.technician_id) : undefined,
                    customer_name: customerName || undefined, technician_name: techName,
                }).catch(err => console.error('[technician/jobs PUT] notification error:', err.message));
            }
        }

        return NextResponse.json({ success: true, job, message: 'Job updated successfully' });

    } catch (error) {
        console.error('Error in job update API:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
