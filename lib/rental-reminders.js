import { createServerSupabase } from './supabase-server';
import { fireNotification } from './fire-notification';
import { getRentalDerivedState, getISTDateString, isRentalActive } from './utils/rentalHelpers';

const DISPATCH_LOG_KEY = 'rental_reminder_dispatch_log';

function formatHumanDate(dateStr) {
    if (!dateStr) return 'N/A';
    try {
        return new Date(`${String(dateStr).slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        });
    } catch {
        return String(dateStr);
    }
}

function shouldTriggerAutoDueMilestone(dueDiffDays) {
    if (dueDiffDays === null) return false;
    if (dueDiffDays === 3 || dueDiffDays === 1 || dueDiffDays === 0) return true;
    if (dueDiffDays === -1 || dueDiffDays === -3) return true;
    if (dueDiffDays < 0 && Math.abs(dueDiffDays) % 7 === 0) return true;
    return false;
}

function shouldTriggerAutoExpiringMilestone(endDiffDays) {
    if (endDiffDays === null) return false;
    return [30, 15, 7, 3, 1, 0].includes(endDiffDays);
}

function shouldTriggerAutoEndedMilestone(endDiffDays) {
    if (endDiffDays === null || endDiffDays >= 0) return false;
    if (endDiffDays === -1 || endDiffDays === -3) return true;
    return Math.abs(endDiffDays) % 7 === 0;
}

/**
 * Evaluate active rentals and find all rent-due, final-month (call CX), and
 * contract-ended follow-up notifications.
 */
export async function evaluateRentalFollowups(supabase, { includeAllDue = false, now = new Date() } = {}) {
    const todayStr = getISTDateString(now);

    const { data: rentals, error } = await supabase
        .from('active_rentals')
        .select('*, rental_plans(product_name)')
        .eq('status', 'active')
        .order('next_rent_due_date', { ascending: true });

    if (error) throw error;

    const activeRentals = (rentals || []).filter(isRentalActive);

    // Enrich customer names/phones from accounts
    const customerIds = [...new Set(activeRentals.map(r => r.customer_id).filter(Boolean))];
    let accountMap = {};
    if (customerIds.length > 0) {
        const { data: accounts } = await supabase
            .from('accounts')
            .select('id, name, mobile, phone')
            .in('id', customerIds);
        accountMap = Object.fromEntries((accounts || []).map(a => [a.id, a]));
    }

    const items = [];

    for (const rental of activeRentals) {
        const account = accountMap[rental.customer_id] || null;
        const customerName = rental.customer_name || account?.name || 'Customer';
        const customerPhone = account?.mobile || account?.phone || '';
        const productName = rental.product_name || rental.rental_plans?.product_name || 'Rental Item';
        const monthlyRent = Number(rental.monthly_rent) || 0;
        const derived = getRentalDerivedState(rental, now);

        // 1. Rent Due / Overdue Follow-up
        if (!derived.isAllPaid && derived.nextDueStr && derived.dueDiffDays !== null && derived.dueDiffDays <= 3) {
            const matches = includeAllDue || shouldTriggerAutoDueMilestone(derived.dueDiffDays);
            if (matches) {
                const statusLabel =
                    derived.dueDiffDays > 0
                        ? `Due in ${derived.dueDiffDays} day${derived.dueDiffDays === 1 ? '' : 's'}`
                        : derived.dueDiffDays === 0
                            ? 'Due Today'
                            : `Overdue by ${Math.abs(derived.dueDiffDays)} day${Math.abs(derived.dueDiffDays) === 1 ? '' : 's'}`;

                items.push({
                    event_type: 'rent_due_reminder',
                    rental_id: String(rental.id),
                    dedup_key: `rent_due_reminder:${rental.id}:${derived.nextDueStr}:${todayStr}`,
                    category: derived.dueDiffDays < 0 ? 'Overdue Rent' : 'Rent Due',
                    status_label: statusLabel,
                    due_date: derived.nextDueStr,
                    customer_name: customerName,
                    product_name: productName,
                    amount: monthlyRent,
                    context: {
                        customer_id: rental.customer_id ? String(rental.customer_id) : undefined,
                        customer_name: customerName,
                        customer_phone: customerPhone,
                        rental_id: String(rental.id),
                        product_name: productName,
                        serial_number: rental.serial_number || 'N/A',
                        monthly_rent: monthlyRent,
                        amount: monthlyRent,
                        due_date: formatHumanDate(derived.nextDueStr),
                        end_date: formatHumanDate(derived.endDateStr),
                        days_remaining: derived.dueDiffDays,
                        notes: statusLabel,
                        tag: `rent-due-${rental.id}-${todayStr}`,
                        fallback_message: `${customerName} · ${productName} (₹${monthlyRent.toLocaleString('en-IN')} — ${statusLabel}, due ${formatHumanDate(derived.nextDueStr)})`,
                    },
                });
            }
        }

        // 2. Final Month of Contract (Call CX to Extend or Terminate)
        if (derived.isLastMonth && !derived.isContractEndCallDone && derived.endDiffDays !== null) {
            const matches = includeAllDue || shouldTriggerAutoExpiringMilestone(derived.endDiffDays);
            if (matches) {
                const statusLabel = `${derived.endDiffDays} day${derived.endDiffDays === 1 ? '' : 's'} left — Call CX`;
                items.push({
                    event_type: 'rental_contract_expiring',
                    rental_id: String(rental.id),
                    dedup_key: `rental_contract_expiring:${rental.id}:${derived.endDateStr}:${todayStr}`,
                    category: 'Final Month Follow-up',
                    status_label: statusLabel,
                    end_date: derived.endDateStr,
                    customer_name: customerName,
                    product_name: productName,
                    amount: monthlyRent,
                    context: {
                        customer_id: rental.customer_id ? String(rental.customer_id) : undefined,
                        customer_name: customerName,
                        customer_phone: customerPhone,
                        rental_id: String(rental.id),
                        product_name: productName,
                        serial_number: rental.serial_number || 'N/A',
                        monthly_rent: monthlyRent,
                        amount: monthlyRent,
                        due_date: formatHumanDate(derived.nextDueStr),
                        end_date: formatHumanDate(derived.endDateStr),
                        days_remaining: derived.endDiffDays,
                        notes: statusLabel,
                        tag: `rental-expiring-${rental.id}-${todayStr}`,
                        fallback_message: `Call ${customerName} (${productName}) — contract ends ${formatHumanDate(derived.endDateStr)} (${derived.endDiffDays}d left). Extend or terminate.`,
                    },
                });
            }
        }

        // 3. Contract Ended (Action Required: Extend or Terminate)
        if (derived.isContractEnded && derived.endDiffDays !== null) {
            const matches = includeAllDue || shouldTriggerAutoEndedMilestone(derived.endDiffDays);
            if (matches) {
                const daysPast = Math.abs(derived.endDiffDays);
                const statusLabel = `Ended ${daysPast} day${daysPast === 1 ? '' : 's'} ago — Extend/Terminate`;
                items.push({
                    event_type: 'rental_contract_ended',
                    rental_id: String(rental.id),
                    dedup_key: `rental_contract_ended:${rental.id}:${derived.endDateStr}:${todayStr}`,
                    category: 'Contract Ended',
                    status_label: statusLabel,
                    end_date: derived.endDateStr,
                    customer_name: customerName,
                    product_name: productName,
                    amount: monthlyRent,
                    context: {
                        customer_id: rental.customer_id ? String(rental.customer_id) : undefined,
                        customer_name: customerName,
                        customer_phone: customerPhone,
                        rental_id: String(rental.id),
                        product_name: productName,
                        serial_number: rental.serial_number || 'N/A',
                        monthly_rent: monthlyRent,
                        amount: monthlyRent,
                        due_date: formatHumanDate(derived.nextDueStr),
                        end_date: formatHumanDate(derived.endDateStr),
                        days_remaining: derived.endDiffDays,
                        notes: statusLabel,
                        tag: `rental-ended-${rental.id}-${todayStr}`,
                        fallback_message: `${customerName} · ${productName} contract ended ${formatHumanDate(derived.endDateStr)}. Action required: Extend or Terminate.`,
                    },
                });
            }
        }
    }

    return {
        todayStr,
        evaluated: activeRentals.length,
        items,
    };
}

/**
 * Run rental follow-up reminders with same-day deduplication.
 */
export async function runRentalReminders({ dryRun = false, includeAllDue = false, ignoreDailyDedup = false } = {}) {
    const supabase = createServerSupabase();
    if (!supabase) {
        throw new Error('Supabase client unavailable');
    }

    const { todayStr, evaluated, items } = await evaluateRentalFollowups(supabase, { includeAllDue });

    // Load previous dispatch log to prevent duplicate same-day sends
    let sentMap = {};
    try {
        const { data: settingRow } = await supabase
            .from('website_settings')
            .select('value')
            .eq('key', DISPATCH_LOG_KEY)
            .maybeSingle();
        if (settingRow?.value && typeof settingRow.value === 'object') {
            sentMap = { ...settingRow.value };
        }
    } catch {
        sentMap = {};
    }

    // Prune entries older than 45 days
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 45);
    const cutoffStr = getISTDateString(cutoff);
    for (const [k, ts] of Object.entries(sentMap)) {
        const datePart = String(ts || '').slice(0, 10);
        if (datePart && datePart < cutoffStr) {
            delete sentMap[k];
        }
    }

    const results = [];
    let dispatchedCount = 0;
    let skippedDuplicateCount = 0;
    let totalSent = 0;
    let totalFailed = 0;

    for (const item of items) {
        const alreadySentToday = Boolean(sentMap[item.dedup_key]);
        if (!ignoreDailyDedup && alreadySentToday) {
            skippedDuplicateCount++;
            results.push({
                event_type: item.event_type,
                rental_id: item.rental_id,
                customer_name: item.customer_name,
                product_name: item.product_name,
                status_label: item.status_label,
                status: 'already_sent_today',
            });
            continue;
        }

        if (dryRun) {
            results.push({
                event_type: item.event_type,
                rental_id: item.rental_id,
                customer_name: item.customer_name,
                product_name: item.product_name,
                status_label: item.status_label,
                status: 'preview',
            });
            continue;
        }

        const summary = await fireNotification(item.event_type, item.context);
        dispatchedCount++;
        totalSent += summary.sent || 0;
        totalFailed += summary.failed || 0;
        sentMap[item.dedup_key] = new Date().toISOString();

        results.push({
            event_type: item.event_type,
            rental_id: item.rental_id,
            customer_name: item.customer_name,
            product_name: item.product_name,
            status_label: item.status_label,
            status: 'dispatched',
            pushSent: summary.sent,
            pushFailed: summary.failed,
        });
    }

    if (!dryRun && dispatchedCount > 0) {
        await supabase
            .from('website_settings')
            .upsert({
                key: DISPATCH_LOG_KEY,
                value: sentMap,
                description: 'Deduplication log for daily rental reminder notifications',
                updated_at: new Date().toISOString(),
            }, { onConflict: 'key' })
            .catch(err => console.warn('[rental-reminders] Failed to persist dispatch log:', err.message));
    }

    return {
        todayStr,
        evaluated,
        eligibleCount: items.length,
        dispatchedCount,
        skippedDuplicateCount,
        totalSent,
        totalFailed,
        items,
        results,
    };
}

const DEFAULT_ADMIN_RENTAL_RULES = [
    {
        event_type: 'rent_due_reminder',
        sound: 'money',
        templateName: 'Rent Due / Overdue Alert (Admin)',
        templateType: 'rental_followup',
        content: '💰 Rent Follow-up: {customer_name} — {product_name} (₹{amount} due {due_date}). {notes}',
        variables: ['customer_name', 'product_name', 'amount', 'due_date', 'notes'],
    },
    {
        event_type: 'rental_contract_expiring',
        sound: 'complete',
        templateName: 'Rental Final Month Follow-up (Admin)',
        templateType: 'rental_followup',
        content: '📞 Call CX (Final Month): {customer_name} — {product_name} contract ends {end_date} ({days_remaining}d left). Follow up to extend or terminate.',
        variables: ['customer_name', 'product_name', 'end_date', 'days_remaining'],
    },
    {
        event_type: 'rental_contract_ended',
        sound: 'alerta_breaking_bad',
        templateName: 'Rental Contract Ended Alert (Admin)',
        templateType: 'rental_followup',
        content: '⚠️ Contract Ended: {customer_name} — {product_name} tenure ended on {end_date}. Extend or terminate contract.',
        variables: ['customer_name', 'product_name', 'end_date'],
    },
    {
        event_type: 'rental_terminated',
        sound: 'default',
        templateName: 'Rental Terminated Alert (Admin)',
        templateType: 'rental_followup',
        content: '🚫 Rental Terminated: {customer_name} — {product_name}. {notes}',
        variables: ['customer_name', 'product_name', 'notes'],
    },
    {
        event_type: 'rental_contract_created',
        sound: 'money',
        templateName: 'New Rental Created (Admin)',
        templateType: 'rental_followup',
        content: '📋 New Rental: {customer_name} rented {product_name} (₹{monthly_rent}/mo).',
        variables: ['customer_name', 'product_name', 'monthly_rent'],
    },
];

/**
 * Idempotently ensure Admin push templates & triggers exist for all rental follow-up events.
 */
export async function ensureAdminRentalTriggers(supabaseClient) {
    const supabase = supabaseClient || createServerSupabase();
    if (!supabase) throw new Error('Supabase client unavailable');

    const { data: existingTriggers } = await supabase
        .from('notification_triggers')
        .select('id, event_type, channel, audience');

    const { data: existingTemplates } = await supabase
        .from('notification_templates')
        .select('id, name, channel');

    const created = [];

    for (const rule of DEFAULT_ADMIN_RENTAL_RULES) {
        const hasAdminTrigger = (existingTriggers || []).some(t =>
            t.event_type === rule.event_type &&
            t.channel === 'push' &&
            Array.isArray(t.audience) &&
            t.audience.includes('admins')
        );

        if (hasAdminTrigger) continue;

        let tmpl = (existingTemplates || []).find(
            t => t.name === rule.templateName && t.channel === 'push'
        );

        if (!tmpl) {
            const { data: insertedTmpl, error: tmplErr } = await supabase
                .from('notification_templates')
                .insert({
                    name: rule.templateName,
                    channel: 'push',
                    type: rule.templateType,
                    content: rule.content,
                    variables: rule.variables,
                    is_default: false,
                })
                .select()
                .single();
            if (tmplErr) throw tmplErr;
            tmpl = insertedTmpl;
        }

        const { data: insertedTrigger, error: trigErr } = await supabase
            .from('notification_triggers')
            .insert({
                event_type: rule.event_type,
                channel: 'push',
                template_id: tmpl.id,
                audience: ['admins'],
                delay_minutes: 0,
                is_active: true,
                sound: rule.sound,
            })
            .select()
            .single();

        if (trigErr) throw trigErr;
        created.push(insertedTrigger);
    }

    return { createdCount: created.length, created };
}
