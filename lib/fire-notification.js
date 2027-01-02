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
 * customer, technician, or admin who was NOT reached by any trigger, we still
 * insert a direct in-app notification so their bell icon always shows relevant
 * events. Push notifications (FCM) use admin-configured triggers + templates
 * (or can be configured in Reports > Notification Center).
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
    rental_contract_created:  { title: 'Rental Contract Created',        body: 'A new rental agreement has been set up successfully.' },
    rental_contract_expiring: { title: 'Rental Follow-up Needed ⏰',     body: 'A rental contract is in its final month. Call customer to extend or terminate.' },
    rental_contract_ended:    { title: 'Rental Contract Ended ⚠️',       body: 'A rental contract tenure has completed. Action required: Extend or Terminate.' },
    rent_due_reminder:        { title: 'Rent Due Reminder 💰',            body: 'A rent payment is due or overdue. Please follow up for collection.' },
    rental_terminated:        { title: 'Rental Terminated 🚫',           body: 'A rental contract has been terminated.' },
    // ── Partner onboarding events ─────────────────────────────────────────────
    partner_onboarding_started:    { title: 'New Partner Started Onboarding 🤝',            body: 'A technician has verified OTP and started partner onboarding.' },
    partner_application_submitted: { title: 'New Partner Application — Interview Needed 📋', body: 'A partner submitted their onboarding details and moved to the interview stage.' },
    // ── Support / Incoming email events ───────────────────────────────────────
    support_email_received:        { title: 'New Email Received 📧',                         body: 'A new email arrived in Support Inbox.' },
};

function getFallbackCopy(event_type) {
    return FALLBACK_COPY[event_type] || { title: 'Notification', body: 'You have a new update.' };
}

/** Build the app deep-link URL for a given recipient type + event. */
function buildLink(baseUrl, event_type, recipientType, job_id, customer_id, customLink, recipient = null) {
    if (customLink) return customLink;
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
        if (recipient?.app_access === 'service_partner') {
            if (job_id) return `${baseUrl}/partner?jobId=${encodeURIComponent(job_id)}`;
            return `${baseUrl}/partner`;
        }
        if (job_id) return `${baseUrl}/technician/dashboard?jobId=${encodeURIComponent(job_id)}`;
        if (event_type.includes('leave')) return `${baseUrl}/technician/dashboard?tab=leaves`;
        return `${baseUrl}/technician/dashboard`;
    }
    // Admin deep-links
    if (event_type === 'support_email_received' || customer_id === 'support_email') {
        // customer_id isn't used for email, use job_id/customLink when passed via context
    }
    if (event_type.startsWith('partner_')) return `${baseUrl}/admin?tab=reports&section=partner-app&subTab=applications`;
    if (event_type === 'support_email_received') return `${baseUrl}/admin?tab=reports&section=support-inbox`;
    if (job_id) return `${baseUrl}/admin?tab=jobs&jobId=${encodeURIComponent(job_id)}`;
    if (event_type.startsWith('rental_') || event_type === 'rent_due_reminder') return `${baseUrl}/admin?tab=reports&section=rentals`;
    if (event_type.startsWith('payment_') || event_type === 'sales_invoice_created' || event_type === 'invoice_generated') return `${baseUrl}/admin?tab=reports&section=customer-payments`;
    if (event_type.includes('leave')) return `${baseUrl}/admin?tab=reports&section=technicians&subTab=leaves`;
    if (customer_id) return `${baseUrl}/admin?tab=accounts&customerId=${encodeURIComponent(customer_id)}`;
    return `${baseUrl}/admin`;
}

function interpolateTemplate(templateContent, context, recipient) {
    const {
        job_id,
        job_number,
        customer_name,
        customer_phone,
        technician_name,
        event_type,
        product_name,
        serial_number,
        amount,
        monthly_rent,
        due_date,
        end_date,
        days_remaining,
        rental_id,
        partner_name,
        partner_phone,
        skills,
        pincodes,
        tier,
        experience,
        title,
        notes,
        sender_name,
        sender_email,
        email_subject,
        mailbox,
        email_id,
    } = context;

    const resolvedAmount = amount ?? monthly_rent ?? '';

    return (templateContent || '')
        .replace(/{customer_name}/g, customer_name || recipient?.name || 'Customer')
        .replace(/{customer_phone}/g, customer_phone || recipient?.phone || '')
        .replace(/{technician_name}/g, technician_name || partner_name || 'Technician')
        .replace(/{partner_name}/g, partner_name || technician_name || 'Partner')
        .replace(/{partner_phone}/g, partner_phone || customer_phone || '')
        .replace(/{skills}/g, skills || 'General Appliances')
        .replace(/{pincodes}/g, pincodes || 'N/A')
        .replace(/{tier}/g, tier || 'freelance')
        .replace(/{experience}/g, experience !== undefined && experience !== null ? String(experience) : '')
        .replace(/{job_id}/g, job_number || job_id || '')
        .replace(/{recipient_name}/g, recipient?.name || '')
        .replace(/{event_type}/g, event_type || '')
        .replace(/{product_name}/g, product_name || 'Rental Item')
        .replace(/{serial_number}/g, serial_number || 'N/A')
        .replace(/{amount}/g, resolvedAmount !== '' ? String(resolvedAmount) : '')
        .replace(/{monthly_rent}/g, monthly_rent !== undefined && monthly_rent !== null ? String(monthly_rent) : String(resolvedAmount))
        .replace(/{due_date}/g, due_date || '')
        .replace(/{end_date}/g, end_date || '')
        .replace(/{days_remaining}/g, days_remaining !== undefined && days_remaining !== null ? String(days_remaining) : '')
        .replace(/{rental_id}/g, rental_id || '')
        .replace(/{title}/g, title || '')
        .replace(/{notes}/g, notes || '')
        .replace(/{sender_name}/g, sender_name || sender_email || 'Sender')
        .replace(/{sender_email}/g, sender_email || '')
        .replace(/{email_subject}/g, email_subject || 'No Subject')
        .replace(/{mailbox}/g, mailbox || 'support@sortedsolutions.in')
        .replace(/{email_id}/g, email_id || '');
}

async function resolveCustomerRecipient(supabase, customer_id, customer_name) {
    const { data: account } = await supabase
        .from('accounts')
        .select('id, name, phone, mobile')
        .eq('id', customer_id)
        .maybeSingle();

    // Customer FCM tokens are stored on `customers` table (linked by `ledger_id` or `id`)
    let fcmToken = null;
    let custPhone = account?.mobile || account?.phone || null;

    const { data: custRows } = await supabase
        .from('customers')
        .select('id, name, phone, fcm_token')
        .or(`id.eq.${customer_id},ledger_id.eq.${customer_id}`)
        .limit(5);

    if (custRows && custRows.length > 0) {
        const withToken = custRows.find(c => Boolean(c.fcm_token));
        fcmToken = withToken?.fcm_token || null;
        if (!custPhone) custPhone = custRows[0]?.phone || null;
    }

    return {
        id: account?.id || customer_id,
        name: account?.name || customer_name || custRows?.[0]?.name || 'Customer',
        phone: custPhone,
        fcm_token: fcmToken,
        recipientType: 'customer',
    };
}

export async function getNotificationChannels(supabase) {
    try {
        const { data } = await supabase
            .from('website_settings')
            .select('value')
            .eq('key', 'notification_channels')
            .maybeSingle();
        return {
            push: data?.value?.push !== false,
            whatsapp: data?.value?.whatsapp !== false,
        };
    } catch {
        return { push: true, whatsapp: true };
    }
}

/**
 * Fire a notification for a given event_type.
 * Loads active triggers, resolves recipients, saves to app_notifications and notification_logs.
 *
 * @param {string} event_type - e.g. 'job_completed', 'rent_due_reminder'
 * @param {object} context - { job_id, job_number, customer_id, technician_id, customer_name, technician_name, rental_id, product_name, amount, due_date, end_date, days_remaining, ... }
 */
export async function fireNotification(event_type, context = {}) {
    const { job_id, job_number, customer_id, technician_id, customer_name, rental_id, link: customLink } = context;

    const summary = { sent: 0, skipped: 0, failed: 0, triggersMatched: 0 };

    try {
        const supabase = createServerSupabase();
        if (!supabase) {
            console.error('[fireNotification] Supabase client not initialized');
            return summary;
        }

        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://sortedsolutions.in';

        // Track which audiences were covered by triggers (used for fallback logic)
        const coveredCustomers   = new Set();
        const coveredTechnicians = new Set();
        let coveredAdmins        = false;

        // Load global channel toggles + active triggers in parallel
        const [channelSettings, triggersRes] = await Promise.all([
            getNotificationChannels(supabase),
            supabase
                .from('notification_triggers')
                .select('*, notification_templates(id, name, channel, type, content, variables)')
                .eq('event_type', event_type)
                .eq('is_active', true),
        ]);

        const { data: triggers, error: triggerErr } = triggersRes;

        if (triggerErr) {
            console.error('[fireNotification] trigger fetch error:', triggerErr.message);
        }

function isDeadFcmError(err) {
    const code = err?.code || '';
    const msg = err?.message || '';
    return (
        code === 'messaging/registration-token-not-registered' ||
        code === 'messaging/invalid-registration-token' ||
        /unregistered|not.?registered|requested entity was not found/i.test(msg)
    );
}

/**
 * Send push notifications using FCM multicast whenever multiple recipients share
 * the exact same payload (e.g., all admin devices), falling back to single send otherwise.
 */
async function dispatchPushRecipients(jobsList, sound, sendFn) {
    const { sendFCMPush, sendFCMMulticast } = sendFn;
    const grouped = new Map();

    for (const item of jobsList) {
        const key = JSON.stringify([item.titleText, item.message, item.targetLink, item.uniqueTag]);
        if (!grouped.has(key)) {
            grouped.set(key, {
                payload: {
                    title: item.titleText,
                    body: item.message,
                    data: item.data,
                    sound,
                },
                items: [],
            });
        }
        grouped.get(key).items.push(item);
    }

    const outcomes = new Map();

    await Promise.all(Array.from(grouped.values()).map(async ({ payload, items }) => {
        if (items.length === 1 && sendFCMPush) {
            const it = items[0];
            try {
                await sendFCMPush(it.recipient.fcm_token, payload);
                outcomes.set(it, { status: 'sent', errorMsg: null, isDead: false });
            } catch (sendErr) {
                outcomes.set(it, { status: 'failed', errorMsg: sendErr.message, isDead: isDeadFcmError(sendErr) });
            }
            return;
        }

        if (sendFCMMulticast) {
            try {
                const tokens = items.map(it => it.recipient.fcm_token);
                const res = await sendFCMMulticast(tokens, payload);
                const responses = res?.responses || [];
                items.forEach((it, idx) => {
                    const r = responses[idx];
                    if (r && r.success) {
                        outcomes.set(it, { status: 'sent', errorMsg: null, isDead: false });
                    } else {
                        const err = r?.error || { message: 'Multicast send failed' };
                        outcomes.set(it, { status: 'failed', errorMsg: err.message || 'Multicast send failed', isDead: isDeadFcmError(err) });
                    }
                });
            } catch (multicastErr) {
                const isDead = isDeadFcmError(multicastErr);
                items.forEach(it => {
                    outcomes.set(it, { status: 'failed', errorMsg: multicastErr.message, isDead });
                });
            }
        }
    }));

    return outcomes;
}

        if (triggers && triggers.length > 0) {
            summary.triggersMatched = triggers.length;

            const needsPushModule = channelSettings.push !== false && triggers.some(t => t.channel === 'push' && t.notification_templates);
            const pushSenders = needsPushModule ? await import('./send-notification-server') : null;

            await Promise.all(triggers.map(async (trigger) => {
                const template = trigger.notification_templates;
                if (!template) return;

                const channelEnabled = channelSettings[trigger.channel] !== false;
                const audience = trigger.audience || [];
                const recipientSets = [];

                const [custRecip, techRecip, admins] = await Promise.all([
                    audience.includes('customers') && customer_id
                        ? (coveredCustomers.add(String(customer_id)), resolveCustomerRecipient(supabase, customer_id, customer_name))
                        : Promise.resolve(null),
                    audience.includes('technicians') && technician_id
                        ? (coveredTechnicians.add(String(technician_id)), supabase
                            .from('technicians')
                            .select('id, name, phone, fcm_token, app_access')
                            .eq('id', technician_id)
                            .maybeSingle()
                            .then(r => r.data))
                        : Promise.resolve(null),
                    audience.includes('admins')
                        ? (coveredAdmins = true, supabase
                            .from('admin_recipients')
                            .select('id, name, fcm_token')
                            .then(r => r.data))
                        : Promise.resolve(null),
                ]);

                if (custRecip) recipientSets.push(custRecip);
                if (techRecip) recipientSets.push({ ...techRecip, recipientType: 'technician' });
                if (audience.includes('admins')) {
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
                        recipientSets.push({ id: 'admin', name: 'Admin', fcm_token: null, recipientType: 'admin' });
                    }
                }

                const prepared = recipientSets.map(recipient => {
                    const message = interpolateTemplate(template.content, { ...context, event_type }, recipient);
                    const titleText = context.title_override || interpolateTemplate(template.name || 'Notification', { ...context, event_type }, recipient);
                    const targetLink = buildLink(baseUrl, event_type, recipient.recipientType, job_id, customer_id, customLink, recipient);
                    const uniqueTag = context.tag || (rental_id ? `rental-${event_type}-${rental_id}` : (job_id ? `job-${job_id}` : `${event_type}-${Date.now()}`));
                    return {
                        recipient,
                        message,
                        titleText,
                        targetLink,
                        uniqueTag,
                        data: {
                            link: targetLink,
                            job_id: job_id || '',
                            jobId: job_id || '',
                            job_number: job_number || '',
                            rental_id: rental_id || '',
                            event_type: event_type || '',
                            recipient_type: recipient.recipientType || '',
                            tag: uniqueTag,
                        },
                    };
                });

                const pushTargets = (trigger.channel === 'push' && channelEnabled && pushSenders)
                    ? prepared.filter(p => Boolean(p.recipient.fcm_token))
                    : [];
                const pushOutcomes = pushTargets.length > 0
                    ? await dispatchPushRecipients(pushTargets, trigger.sound, pushSenders)
                    : new Map();

                const appNotifRows = [];
                const logRows = [];
                const staleAdminIds = [];
                let savedAdminBellForTrigger = false;

                for (const item of prepared) {
                    const { recipient, message, titleText, targetLink } = item;
                    let status = 'skipped';
                    let errorMsg = null;

                    if (!channelEnabled) {
                        status = 'skipped';
                        errorMsg = `${trigger.channel} channel is disabled in Notification Center`;
                    } else if (trigger.channel === 'push' && recipient.fcm_token && pushSenders) {
                        const out = pushOutcomes.get(item);
                        if (out) {
                            status = out.status;
                            errorMsg = out.errorMsg;
                            if (status === 'failed') {
                                console.error(`[fireNotification] Push failed for ${recipient.id}:`, errorMsg);
                                if (out.isDead && recipient.recipientType === 'admin' && recipient.id !== 'admin') {
                                    staleAdminIds.push(recipient.id);
                                }
                            }
                        }
                    } else if (trigger.channel === 'whatsapp' && recipient.phone) {
                        console.log(`[fireNotification] WhatsApp → ${recipient.phone}: ${message}`);
                        status = 'sent';
                    } else {
                        status = 'skipped';
                        errorMsg = `No ${trigger.channel} token/phone for recipient`;
                    }

                    if (status === 'sent') summary.sent++;
                    else if (status === 'failed') summary.failed++;
                    else summary.skipped++;

                    if (recipient.recipientType === 'admin') {
                        if (!savedAdminBellForTrigger) {
                            savedAdminBellForTrigger = true;
                            appNotifRows.push({
                                recipient_type: 'admin',
                                recipient_id: 'admin',
                                title: titleText || 'Notification',
                                message,
                                link: targetLink,
                                is_read: false,
                            });
                        }
                    } else {
                        appNotifRows.push({
                            recipient_type: recipient.recipientType,
                            recipient_id: String(recipient.id),
                            title: titleText || 'Notification',
                            message,
                            link: targetLink,
                            is_read: false,
                        });
                    }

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
                }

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
            }));
        } else {
            console.log(`[fireNotification] No active triggers for event: ${event_type} — running fallback only`);
        }

        // ── 2. FALLBACK: directly notify customer/technician/admin if no trigger covered them ──
        // Guarantees the bell icon always works even without admin-configured triggers.
        const fallback = getFallbackCopy(event_type);

        const fallbackPromises = [];
        if (customer_id && !coveredCustomers.has(String(customer_id))) {
            const targetLink = buildLink(baseUrl, event_type, 'customer', job_id, customer_id, customLink);
            fallbackPromises.push(
                supabase.from('app_notifications').insert({
                    recipient_type: 'customer',
                    recipient_id: String(customer_id),
                    title: context.title_override || fallback.title,
                    message: context.fallback_message || fallback.body,
                    link: targetLink,
                    is_read: false,
                })
            );
        }

        const TECH_EVENTS = [
            'job_assigned', 'job_scheduled', 'job_diagnosing',
            'quotation_approved', 'parts_ordered', 'work_in_progress',
            'job_rescheduled_cx', 'job_closed', 'job_cancelled',
            'job_started', 'job_completed',
        ];
        if (technician_id && !coveredTechnicians.has(String(technician_id)) && TECH_EVENTS.includes(event_type)) {
            const { data: techMeta } = await supabase
                .from('technicians')
                .select('app_access')
                .eq('id', technician_id)
                .maybeSingle();
            const targetLink = buildLink(baseUrl, event_type, 'technician', job_id, customer_id, customLink, techMeta);
            fallbackPromises.push(
                supabase.from('app_notifications').insert({
                    recipient_type: 'technician',
                    recipient_id: String(technician_id),
                    title: context.title_override || fallback.title,
                    message: context.fallback_message || fallback.body,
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
            'partner_onboarding_started', 'partner_application_submitted',
            'rental_contract_created', 'rent_due_reminder',
            'rental_contract_expiring', 'rental_contract_ended', 'rental_terminated',
            'support_email_received',
        ];
        if (!coveredAdmins && ADMIN_EVENTS.includes(event_type)) {
            const targetLink = buildLink(baseUrl, event_type, 'admin', job_id, customer_id, customLink);
            const fallbackTitle = context.title_override || (
                event_type === 'booking_created_website'
                    ? `New Website Booking (${job_number || 'New'})`
                    : fallback.title
            );
            const fallbackMsg = context.fallback_message || (
                customer_name
                    ? `${customer_name}${context.product_name ? ` · ${context.product_name}` : ''}${job_number ? ` · ${job_number}` : ''}`
                    : fallback.body
            );
            fallbackPromises.push(
                supabase.from('app_notifications').insert({
                    recipient_type: 'admin',
                    recipient_id: 'admin',
                    title: fallbackTitle,
                    message: fallbackMsg,
                    link: targetLink,
                    is_read: false,
                })
            );

            // Guarantee Native Android Admin APK & Web Admin Push even before a Notification Center trigger is added
            if (event_type === 'support_email_received' && channelSettings.push !== false && !context.skipFallbackPush) {
                fallbackPromises.push((async () => {
                    try {
                        const { data: admins } = await supabase
                            .from('admin_recipients')
                            .select('id, name, fcm_token');
                        if (!admins || admins.length === 0) return;

                        const pushSenders = await import('./send-notification-server');
                        const seenTokens = new Set();
                        const pushTargets = [];
                        for (const a of admins) {
                            if (!a.fcm_token || seenTokens.has(a.fcm_token)) continue;
                            seenTokens.add(a.fcm_token);
                            pushTargets.push(a);
                        }
                        if (pushTargets.length === 0) return;

                        const pushItems = pushTargets.map(recipient => ({
                            recipient,
                            titleText: fallbackTitle,
                            message: fallbackMsg,
                            targetLink,
                            uniqueTag: context.tag || `support-email-${context.email_id || Date.now()}`,
                            data: {
                                link: targetLink,
                                event_type,
                                email_id: context.email_id ? String(context.email_id) : '',
                                recipient_type: 'admin',
                                tag: context.tag || `support-email-${context.email_id || Date.now()}`,
                            },
                        }));

                        const pushOutcomes = await dispatchPushRecipients(pushItems, undefined, pushSenders);
                        const staleAdminIds = [];
                        const logRows = [];
                        const nowIso = new Date().toISOString();

                        for (const item of pushItems) {
                            const out = pushOutcomes.get(item) || { status: 'failed', errorMsg: 'Unknown multicast result', isDead: false };
                            if (out.status === 'sent') summary.sent++;
                            else summary.failed++;
                            if (out.status === 'failed' && out.isDead && item.recipient.id !== 'admin') {
                                staleAdminIds.push(item.recipient.id);
                            }
                            logRows.push({
                                trigger_id: null,
                                channel: 'push',
                                recipient_type: 'admin',
                                recipient_id: String(item.recipient.id),
                                recipient_name: item.recipient.name,
                                event_type,
                                status: out.status,
                                error: out.errorMsg,
                                sent_at: nowIso,
                            });
                        }

                        await Promise.all([
                            logRows.length > 0 ? supabase.from('notification_logs').insert(logRows) : Promise.resolve(),
                            staleAdminIds.length > 0 ? supabase.from('admin_recipients').delete().in('id', staleAdminIds) : Promise.resolve(),
                        ]);
                    } catch (pushErr) {
                        console.warn('[fireNotification] support_email_received push error:', pushErr.message);
                    }
                })());
            }
        }

        if (fallbackPromises.length > 0) {
            await Promise.all(fallbackPromises).catch(e => console.error('[fireNotification] Fallback insert failed:', e.message));
        }

        return summary;
    } catch (err) {
        console.error('[fireNotification] Unexpected error:', err.message);
        return summary;
    }
}

/**
 * Notify all Admin devices (Web + Native Android Push + Admin Bell) about a new incoming support email.
 */
export async function notifyAdminsNewEmail(emailRow, { skipPush = false } = {}) {
    if (!emailRow?.id) return null;
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://sortedsolutions.in';
    const senderDisplay = (emailRow.sender_name || '').trim() || emailRow.sender_email || 'Unknown Sender';
    const subjectDisplay = (emailRow.subject || 'No Subject').trim();
    const mailboxDisplay = emailRow.recipient_email || 'support@sortedsolutions.in';
    const deepLink = `${baseUrl}/admin?tab=reports&section=support-inbox&emailId=${encodeURIComponent(emailRow.id)}`;

    return fireNotification('support_email_received', {
        email_id: String(emailRow.id),
        sender_name: senderDisplay,
        sender_email: emailRow.sender_email || '',
        email_subject: subjectDisplay,
        mailbox: mailboxDisplay,
        link: deepLink,
        tag: `support-email-${emailRow.id}`,
        skipFallbackPush: skipPush,
        title_override: `New Email: ${senderDisplay}`,
        fallback_message: `${subjectDisplay} (${mailboxDisplay.split('@')[0]})`,
    });
}
