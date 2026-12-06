/**
 * fire-notification.js
 *
 * Direct (non-HTTP) notification dispatch helper.
 * Use this instead of fetch('/api/notifications/send') from server-side code.
 * Calling your own API routes via HTTP is unreliable on Vercel serverless.
 *
 * FALLBACK BEHAVIOUR
 * ──────────────────
 * After processing all admin-configured triggers, if the event involves a
 * customer or technician who was NOT reached by any trigger, we still insert
 * a direct in-app notification so their bell icon always shows relevant events.
 * Push notifications (FCM) still require admin-configured triggers + templates.
 */
import { createServerSupabase } from './supabase-server';

// ── Default title / body for fallback (trigger-less) in-app notifications ──
const FALLBACK_COPY = {
    // ── Job lifecycle events ─────────────────────────────────────────────────
    job_created_admin:        { title: 'Booking Confirmed',             body: 'Your service request has been received. We\'ll be in touch soon.' },
    booking_created_website:  { title: 'Booking Received',              body: 'Your booking request has been received. We\'ll call to confirm.' },
    job_assigned:             { title: 'Job Assigned to You',            body: 'A new job has been assigned to you. Open the app to view details.' },
    job_scheduled:            { title: 'Appointment Scheduled ✅',       body: 'Your appointment is confirmed. Our technician will visit you soon.' },
    job_diagnosing:           { title: 'Technician Arrived',             body: 'Our technician has arrived and is diagnosing the issue.' },
    quotation_sent:           { title: 'Quotation Ready 📋',             body: 'Your repair estimate is ready. Please review and approve it in the app.' },
    quotation_approved:       { title: 'Quotation Approved ✅',          body: 'The quotation has been approved. Repair work will begin shortly.' },
    parts_ordered:            { title: 'Parts Ordered 🔩',               body: 'Parts have been ordered for your repair. We\'ll update you when they arrive.' },
    work_in_progress:         { title: 'Repair In Progress 🔧',          body: 'Our technician is actively working on your appliance.' },
    job_rescheduled_cx:       { title: 'Appointment Rescheduled',        body: 'A customer has rescheduled their appointment. Please review the new slot.' },
    job_closed:               { title: 'Service Completed ✅',           body: 'Your service job is complete. Thank you for choosing Sorted!' },
    job_cancelled:            { title: 'Job Cancelled',                  body: 'Your service request has been cancelled. Contact us if this was a mistake.' },
    repair_note_added:        { title: 'Repair Note Added',              body: 'The technician has logged a repair note for this job.' },
    // ── Legacy events (kept for backward compat) ────────────────────────────
    job_started:              { title: 'Technician On The Way',          body: 'Your technician has started. They\'ll arrive shortly.' },
    job_completed:            { title: 'Service Completed ✅',           body: 'Your service job has been marked complete. Thank you!' },
    // ── Financial events ─────────────────────────────────────────────────────
    sales_invoice_created:    { title: 'Invoice Generated',              body: 'A new invoice has been created for your account.' },
    payment_received_online:  { title: 'Payment Received 💳',            body: 'Your online payment has been successfully received. Thank you!' },
    payment_received_cash:    { title: 'Payment Received 💵',            body: 'Cash payment has been recorded for your job. Thank you!' },
    // ── Rental events ────────────────────────────────────────────────────────
    rental_contract_created:  { title: 'Rental Contract Created',        body: 'Your rental agreement has been set up successfully.' },
    rental_contract_expiring: { title: 'Rental Expiring Soon ⏰',         body: 'Your rental contract is expiring in 30 days. Contact us to renew.' },
    rent_due_reminder:        { title: 'Rent Due Reminder 💰',            body: 'A rent payment is due. Please arrange payment at your earliest.' },
    rental_terminated:        { title: 'Rental Terminated',              body: 'Your rental contract has been terminated.' },
};

function getFallbackCopy(event_type) {
    return FALLBACK_COPY[event_type] || { title: 'Notification', body: 'You have a new update.' };
}

/** Build the app deep-link URL for a given recipient type + event. */
function buildLink(baseUrl, event_type, recipientType, job_id, customer_id) {
    if (recipientType === 'customer') {
        const jobEvents = [
            'job_created_admin', 'job_assigned', 'job_started', 'job_completed',
            'job_cancelled', 'sales_invoice_created', 'quotation_sent', 'booking_created_website',
            'job_diagnosing', 'quotation_approved', 'parts_ordered', 'work_in_progress',
            'job_rescheduled_cx', 'job_closed', 'job_scheduled'
        ];
        if (jobEvents.includes(event_type) && job_id) return `${baseUrl}/customer/dashboard?tab=services&jobId=${encodeURIComponent(job_id)}`;
        if (event_type.startsWith('rental_') || event_type === 'rent_due_reminder') return `${baseUrl}/customer/dashboard?tab=plans`;
        return `${baseUrl}/customer/dashboard`;
    }
    if (recipientType === 'technician') {
        if (job_id) return `${baseUrl}/technician/dashboard?jobId=${encodeURIComponent(job_id)}`;
        if (event_type.includes('leave')) return `${baseUrl}/technician/dashboard?tab=leaves`;
        return `${baseUrl}/technician/dashboard`;
    }
    // Admin deep-links
    if (job_id) return `${baseUrl}/admin?tab=jobs&jobId=${encodeURIComponent(job_id)}`;
    if (event_type.startsWith('rental_') || event_type === 'rent_due_reminder') return `${baseUrl}/admin?tab=reports&section=rentals`;
    if (event_type.startsWith('payment_') || event_type === 'sales_invoice_created' || event_type === 'invoice_generated') return `${baseUrl}/admin?tab=reports&section=customer-payments`;
    if (event_type.includes('leave')) return `${baseUrl}/admin?tab=reports&section=technicians&subTab=leaves`;
    if (customer_id) return `${baseUrl}/admin?tab=accounts&customerId=${encodeURIComponent(customer_id)}`;
    return `${baseUrl}/admin`;
}

/**
 * Fire a notification for a given event_type.
 * Loads active triggers, resolves recipients, saves to app_notifications and notification_logs.
 *
 * @param {string} event_type - e.g. 'job_completed', 'job_assigned'
 * @param {object} context - { job_id, job_number, customer_id, technician_id, customer_name, technician_name }
 */
export async function fireNotification(event_type, context = {}) {
    const { job_id, job_number, customer_id, technician_id, customer_name, technician_name } = context;

    try {
        const supabase = createServerSupabase();
        if (!supabase) {
            console.error('[fireNotification] Supabase client not initialized');
            return;
        }

        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://sortedsolutions.in';

        // Track which audiences were covered by triggers (used for fallback logic)
        const coveredCustomers   = new Set();
        const coveredTechnicians = new Set();
        let coveredAdmins        = false;

        // ── 1. Load active triggers for this event ─────────────────────────────
        const { data: triggers, error: triggerErr } = await supabase
            .from('notification_triggers')
            .select('*, notification_templates(id, name, channel, type, content, variables)')
            .eq('event_type', event_type)
            .eq('is_active', true);

        if (triggerErr) {
            console.error('[fireNotification] trigger fetch error:', triggerErr.message);
            // Don't return — still run fallback logic below
        }

        if (triggers && triggers.length > 0) {
            for (const trigger of triggers) {
                const template = trigger.notification_templates;
                if (!template) continue;

                const audience = trigger.audience || [];
                const recipientSets = [];

                // Resolve customer recipients
                if (audience.includes('customers') && customer_id) {
                    const { data: customer } = await supabase
                        .from('accounts')
                        .select('id, name, phone, mobile')
                        .eq('id', customer_id)
                        .maybeSingle();
                    recipientSets.push({
                        ...(customer || { id: customer_id, name: customer_name || 'Customer' }),
                        phone: customer?.mobile || customer?.phone || null,
                        fcm_token: null,
                        recipientType: 'customer'
                    });
                    coveredCustomers.add(String(customer_id));
                }

                // Resolve technician recipients
                if (audience.includes('technicians') && technician_id) {
                    const { data: tech } = await supabase
                        .from('technicians')
                        .select('id, name, phone, fcm_token')
                        .eq('id', technician_id)
                        .single();
                    if (tech) {
                        recipientSets.push({ ...tech, recipientType: 'technician' });
                        coveredTechnicians.add(String(technician_id));
                    }
                }

                // Resolve admin recipients — deduplicate tokens & always ensure at least one entry
                if (audience.includes('admins')) {
                    coveredAdmins = true;
                    const { data: admins } = await supabase
                        .from('admin_recipients')
                        .select('id, name, fcm_token');

                    if (admins && admins.length > 0) {
                        const seenAdminTokens = new Set();
                        for (const a of admins) {
                            if (a.fcm_token) {
                                if (seenAdminTokens.has(a.fcm_token)) continue;
                                seenAdminTokens.add(a.fcm_token);
                            }
                            recipientSets.push({ ...a, recipientType: 'admin' });
                        }
                    } else {
                        // Fallback: generic admin (matches the bell's recipient_id='admin')
                        recipientSets.push({ id: 'admin', name: 'Admin', fcm_token: null, recipientType: 'admin' });
                    }
                }

                const { sendFCMPush } = trigger.channel === 'push'
                    ? await import('./send-notification-server')
                    : { sendFCMPush: null };

                const appNotifRows = [];
                const logRows = [];
                const staleAdminIds = [];

                await Promise.all(recipientSets.map(async (recipient) => {
                    const message = (template.content || '')
                        .replace(/{customer_name}/g, customer_name || recipient.name || 'Customer')
                        .replace(/{technician_name}/g, technician_name || 'Technician')
                        .replace(/{job_id}/g, job_number || job_id || '')
                        .replace(/{recipient_name}/g, recipient.name || '')
                        .replace(/{event_type}/g, event_type);

                    const targetLink = buildLink(baseUrl, event_type, recipient.recipientType, job_id, customer_id);
                    let status = 'skipped';
                    let errorMsg = null;

                    try {
                        if (trigger.channel === 'push' && recipient.fcm_token && sendFCMPush) {
                            await sendFCMPush(recipient.fcm_token, {
                                title: template.name,
                                body: message,
                                data: {
                                    link: targetLink,
                                    job_id: job_id || '',
                                    jobId: job_id || '',
                                    job_number: job_number || '',
                                    event_type: event_type || '',
                                    recipient_type: recipient.recipientType || ''
                                },
                                sound: trigger.sound
                            });
                            status = 'sent';
                        } else if (trigger.channel === 'whatsapp' && recipient.phone) {
                            console.log(`[fireNotification] WhatsApp → ${recipient.phone}: ${message}`);
                            status = 'sent';
                        } else {
                            status = 'skipped';
                            errorMsg = `No ${trigger.channel} token/phone for recipient`;
                        }
                    } catch (sendErr) {
                        status = 'failed';
                        errorMsg = sendErr.message;
                        console.error(`[fireNotification] Push failed for ${recipient.id}:`, sendErr.message);

                        const code = sendErr?.code || '';
                        const isDeadToken =
                            code === 'messaging/registration-token-not-registered' ||
                            code === 'messaging/invalid-registration-token' ||
                            /unregistered|not.?registered|requested entity was not found/i.test(errorMsg || '');
                        if (isDeadToken && recipient.recipientType === 'admin' && recipient.id !== 'admin') {
                            staleAdminIds.push(recipient.id);
                        }
                    }

                    appNotifRows.push({
                        recipient_type: recipient.recipientType,
                        recipient_id: String(recipient.id),
                        title: template.name || 'Notification',
                        message,
                        link: targetLink,
                        is_read: false,
                    });

                    logRows.push({
                        trigger_id: trigger.id,
                        channel: trigger.channel,
                        recipient_type: recipient.recipientType,
                        recipient_id: String(recipient.id),
                        recipient_name: recipient.name,
                        event_type,
                        status,
                        error: errorMsg,
                        sent_at: new Date().toISOString(),
                    });
                }));

                const batchOps = [];
                if (appNotifRows.length > 0) {
                    batchOps.push(
                        supabase.from('app_notifications').insert(appNotifRows).then(({ error }) => {
                            if (error) console.error('[fireNotification] Failed to save in-app notifications:', error.message);
                        })
                    );
                }
                if (logRows.length > 0) {
                    batchOps.push(
                        supabase.from('notification_logs').insert(logRows).then(({ error }) => {
                            if (error) console.error('[fireNotification] Log insert error:', error.message);
                        })
                    );
                }
                if (staleAdminIds.length > 0) {
                    batchOps.push(
                        supabase.from('admin_recipients').delete().in('id', staleAdminIds).then(({ error }) => {
                            if (error) console.warn('[fireNotification] Stale admin token prune failed:', error.message);
                            else console.log(`[fireNotification] Pruned ${staleAdminIds.length} unregistered admin FCM tokens`);
                        })
                    );
                }
                await Promise.all(batchOps);
            }
        } else {
            console.log(`[fireNotification] No active triggers for event: ${event_type} — running fallback only`);
        }

        // ── 2. FALLBACK: directly notify customer/technician if no trigger covered them ──
        // Guarantees the bell icon always works even without admin-configured triggers.
        // In-app only (no push/WhatsApp, no log entry written — no trigger to reference).
        const fallback = getFallbackCopy(event_type);

        const fallbackPromises = [];
        if (customer_id && !coveredCustomers.has(String(customer_id))) {
            const targetLink = buildLink(baseUrl, event_type, 'customer', job_id, customer_id);
            fallbackPromises.push(
                supabase.from('app_notifications').insert({
                    recipient_type: 'customer',
                    recipient_id: String(customer_id),
                    title: fallback.title,
                    message: fallback.body,
                    link: targetLink,
                    is_read: false,
                })
            );
        }

        // Only fire technician fallback for events that are relevant to them
        const TECH_EVENTS = [
            'job_assigned', 'job_scheduled', 'job_diagnosing',
            'quotation_approved', 'parts_ordered', 'work_in_progress',
            'job_rescheduled_cx', 'job_closed', 'job_cancelled',
            // legacy
            'job_started', 'job_completed',
        ];
        if (technician_id && !coveredTechnicians.has(String(technician_id)) && TECH_EVENTS.includes(event_type)) {
            const targetLink = buildLink(baseUrl, event_type, 'technician', job_id, customer_id);
            fallbackPromises.push(
                supabase.from('app_notifications').insert({
                    recipient_type: 'technician',
                    recipient_id: String(technician_id),
                    title: fallback.title,
                    message: fallback.body,
                    link: targetLink,
                    is_read: false,
                })
            );
        }

        const ADMIN_EVENTS = [
            'booking_created_website', 'booking_enquiry_captured',
            'payment_received_online', 'payment_received_cash',
            'job_rescheduled_cx', 'quotation_approved', 'customer_note_added',
            'new_customer_signup',
        ];
        if (!coveredAdmins && ADMIN_EVENTS.includes(event_type)) {
            const targetLink = buildLink(baseUrl, event_type, 'admin', job_id, customer_id);
            fallbackPromises.push(
                supabase.from('app_notifications').insert({
                    recipient_type: 'admin',
                    recipient_id: 'admin',
                    title: event_type === 'booking_created_website'
                        ? `New Website Booking (${job_number || 'New'})`
                        : fallback.title,
                    message: customer_name
                        ? `${customer_name}${job_number ? ` · ${job_number}` : ''}`
                        : fallback.body,
                    link: targetLink,
                    is_read: false,
                })
            );
        }

        if (fallbackPromises.length > 0) {
            await Promise.all(fallbackPromises).catch(e => console.error('[fireNotification] Fallback insert failed:', e.message));
        }

    } catch (err) {
        console.error('[fireNotification] Unexpected error:', err.message);
    }
}
