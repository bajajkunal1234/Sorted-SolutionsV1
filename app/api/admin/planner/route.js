import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

// Helper: Project monthly occurrences
function projectMonthly(originalDate, startStr, endStr) {
    const [origY, origM, origD] = originalDate.split('-').map(Number);
    const [startY, startM] = startStr.split('-').map(Number);
    const [endY, endM] = endStr.split('-').map(Number);
    const results = [];
    let curY = startY;
    let curM = startM;
    while (curY < endY || (curY === endY && curM <= endM)) {
        const maxDays = new Date(curY, curM, 0).getDate();
        const targetDay = Math.min(origD, maxDays);
        const occStr = `${curY}-${String(curM).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
        if (occStr >= originalDate && occStr >= startStr && occStr <= endStr) {
            results.push(occStr);
        }
        curM++;
        if (curM > 12) {
            curM = 1;
            curY++;
        }
    }
    return results;
}

// Helper: Project weekly occurrences
function projectWeekly(originalDate, startStr, endStr) {
    const orig = new Date(originalDate + 'T00:00:00');
    const start = new Date(startStr + 'T00:00:00');
    const end = new Date(endStr + 'T00:00:00');
    const results = [];
    let cur = new Date(orig);
    while (cur < start) {
        cur.setDate(cur.getDate() + 7);
    }
    while (cur <= end) {
        const y = cur.getFullYear();
        const m = String(cur.getMonth() + 1).padStart(2, '0');
        const d = String(cur.getDate()).padStart(2, '0');
        const occStr = `${y}-${m}-${d}`;
        if (occStr >= originalDate && occStr <= endStr) {
            results.push(occStr);
        }
        cur.setDate(cur.getDate() + 7);
    }
    return results;
}

// Helper: Project daily occurrences
function projectDaily(originalDate, startStr, endStr) {
    const orig = new Date(originalDate + 'T00:00:00');
    const start = new Date(startStr + 'T00:00:00');
    const end = new Date(endStr + 'T00:00:00');
    const results = [];
    let cur = new Date(orig);
    if (cur < start) cur = new Date(start);
    while (cur <= end) {
        const y = cur.getFullYear();
        const m = String(cur.getMonth() + 1).padStart(2, '0');
        const d = String(cur.getDate()).padStart(2, '0');
        const occStr = `${y}-${m}-${d}`;
        results.push(occStr);
        cur.setDate(cur.getDate() + 1);
    }
    return results;
}

// Helper: Decorate a reminder row (master or projected recurring occurrence) with resolved payment proof fields
function decorateReminderItem(item, occDate, isProjected = false) {
    const pattern = item.recurrence_pattern || {};
    const paymentDetailsMap = pattern.payment_details || {};
    const occProof = paymentDetailsMap[occDate] || null;
    const completedDates = new Set(Array.isArray(pattern.completed_dates) ? pattern.completed_dates : []);

    const isMasterOcc = !isProjected || occDate === item.due_date;
    const isDone = isMasterOcc
        ? (item.status === 'completed' || completedDates.has(occDate))
        : completedDates.has(occDate);

    const expectedAmt = parseFloat(item.amount || 0);
    const resolvedPaidAmt = isDone
        ? (occProof?.paid_amount != null
            ? parseFloat(occProof.paid_amount)
            : (isMasterOcc && item.paid_amount != null ? parseFloat(item.paid_amount) : expectedAmt))
        : null;

    const resolvedDesc = isDone
        ? (occProof?.description !== undefined
            ? (occProof.description || null)
            : (isMasterOcc ? (item.payment_description || null) : null))
        : null;

    const resolvedShotUrl = isDone
        ? (occProof?.screenshot_url !== undefined
            ? (occProof.screenshot_url || null)
            : (isMasterOcc ? (item.payment_screenshot_url || null) : null))
        : null;

    const resolvedShotName = isDone
        ? (occProof?.screenshot_name !== undefined
            ? (occProof.screenshot_name || null)
            : (isMasterOcc ? (item.payment_screenshot_name || null) : null))
        : null;

    const resolvedPaidAt = isDone
        ? (occProof?.paid_at || (isMasterOcc ? (item.paid_at || item.completed_at) : item.completed_at) || null)
        : null;

    const displayAmount = (isDone && resolvedPaidAmt != null && !isNaN(resolvedPaidAmt))
        ? resolvedPaidAmt
        : expectedAmt;

    return {
        ...item,
        id: isMasterOcc ? item.id : `${item.id}_${occDate}`,
        master_id: item.is_recurring ? item.id : undefined,
        is_projected: !isMasterOcc,
        due_date: occDate,
        status: isDone ? 'completed' : (isMasterOcc ? (item.status || 'pending') : 'pending'),
        expected_amount: expectedAmt,
        paid_amount: resolvedPaidAmt,
        amount: displayAmount,
        payment_description: resolvedDesc,
        payment_screenshot_url: resolvedShotUrl,
        payment_screenshot_name: resolvedShotName,
        paid_at: resolvedPaidAt,
        completed_at: isDone ? resolvedPaidAt : null,
        metadata: {
            ...(item.metadata || {}),
            expected_amount: expectedAmt,
            paid_amount: resolvedPaidAmt,
            payment_description: resolvedDesc,
            payment_screenshot_url: resolvedShotUrl,
            payment_screenshot_name: resolvedShotName
        }
    };
}

// Helper: Build unified planner item for a New Era Liabilities schedule row enriched with linked payment proof
function buildNewEraRepaymentItem(rep, paymentsByRepId) {
    const loan = rep.newera_loans;
    const loanName = loan?.name ? loan.name.trim() : 'Liability Loan';
    const lender = loan?.lender ? loan.lender.trim() : 'Liability';
    const instNumber = rep.installment_number;

    const linkedPays = paymentsByRepId.get(rep.id) || [];
    const totalPaidAmt = linkedPays.reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);
    const totalPrinPaid = linkedPays.reduce((sum, p) => sum + parseFloat(p.principal_portion || 0), 0);
    const totalIntrPaid = linkedPays.reduce((sum, p) => sum + parseFloat(p.interest_portion || 0), 0);
    const shotPay = linkedPays.find(p => p.screenshot_url) || null;
    const primaryPay = linkedPays[0] || null;

    const expAmt = parseFloat(rep.expected_amount || 0);
    const hasLinkedPayments = linkedPays.length > 0;
    const isCompleted = rep.status === 'paid';
    const displayAmt = (hasLinkedPayments && (isCompleted || rep.status === 'partially_paid'))
        ? totalPaidAmt
        : expAmt;

    return {
        id: `newera_${rep.id}`,
        source: 'newera',
        reminder_type: 'payment',
        title: loanName,
        amount: displayAmt,
        expected_amount: expAmt,
        paid_amount: hasLinkedPayments ? totalPaidAmt : (isCompleted ? expAmt : null),
        payment_description: primaryPay?.notes || null,
        payment_screenshot_url: shotPay?.screenshot_url || null,
        payment_screenshot_name: shotPay?.screenshot_name || null,
        payment_date: primaryPay?.payment_date || null,
        paid_at: primaryPay?.created_at || null,
        contact_name: lender,
        contact_phone: null,
        location: null,
        due_date: rep.due_date,
        due_time: null,
        status: isCompleted ? 'completed' : 'pending',
        priority: 'high',
        is_recurring: false,
        account_id: null,
        metadata: {
            direction: 'payable',
            is_newera: true,
            newera_repayment_id: rep.id,
            newera_payment_id: primaryPay?.id || null,
            loan_id: rep.loan_id,
            loan_name: loanName,
            lender: lender,
            installment_number: instNumber,
            expected_amount: expAmt,
            expected_principal: rep.expected_principal,
            expected_interest: rep.expected_interest,
            paid_amount: hasLinkedPayments ? totalPaidAmt : null,
            principal_portion: hasLinkedPayments ? totalPrinPaid : rep.expected_principal,
            interest_portion: hasLinkedPayments ? totalIntrPaid : rep.expected_interest,
            source_of_income: primaryPay?.source_of_income || 'Business',
            payment_description: primaryPay?.notes || null,
            payment_screenshot_url: shotPay?.screenshot_url || null,
            payment_screenshot_name: shotPay?.screenshot_name || null,
            payment_date: primaryPay?.payment_date || null,
            notes: rep.notes,
            repayment_status: rep.status
        },
        description: rep.notes || (instNumber ? `Installment #${instNumber} • Principal ₹${Math.round(rep.expected_principal || 0).toLocaleString('en-IN')}, Interest ₹${Math.round(rep.expected_interest || 0).toLocaleString('en-IN')}` : `Liability Repayment to ${lender}`)
    };
}

// Helper: Compute Principal / Interest split when New Era paid amount differs from expected
function computeNewEraSplit(paidAmount, expectedTotal, expectedPrincipal, expectedInterest) {
    const amt = parseFloat(paidAmount || 0);
    const expT = parseFloat(expectedTotal || 0);
    const expP = parseFloat(expectedPrincipal || 0);
    const expI = parseFloat(expectedInterest || 0);

    if (Math.abs(amt - expT) < 0.01) {
        return { principal: expP, interest: expI };
    }
    if (amt >= expI) {
        return { principal: Number((amt - expI).toFixed(2)), interest: expI };
    }
    return { principal: 0, interest: amt };
}

// GET: Fetch planned reminders with recurring projection, date filtering, type, status, search, or full paid_audit
export async function GET(request) {
    try {
        if (!supabase) {
            return NextResponse.json({ success: false, error: 'Database client unavailable' }, { status: 503 })
        }

        const { searchParams } = new URL(request.url)
        const mode = searchParams.get('mode')
        const startDate = searchParams.get('start_date')
        const endDate = searchParams.get('end_date')
        const date = searchParams.get('date')
        const reminderType = searchParams.get('type')
        const status = searchParams.get('status')
        const search = searchParams.get('search')
        const limit = parseInt(searchParams.get('limit') || '500', 10)

        // SPECIAL MODE: paid_audit — Return ALL paid payment entries across all dates (Admin + Liabilities + Rentals)
        // so users can upload missing screenshots & verify descriptions/amounts across historical paid items.
        if (mode === 'paid_audit') {
            const [remRes, repsRes, paysRes, rentalsRes] = await Promise.all([
                supabase
                    .from('reminders')
                    .select('*')
                    .eq('reminder_type', 'payment')
                    .order('due_date', { ascending: false }),
                supabase
                    .from('newera_repayments')
                    .select('id, loan_id, due_date, installment_number, expected_amount, expected_principal, expected_interest, status, notes, newera_loans(id, name, lender, loan_type, status)')
                    .in('status', ['paid', 'partially_paid'])
                    .order('due_date', { ascending: false }),
                supabase
                    .from('newera_payments')
                    .select('*, newera_loans(id, name, lender, loan_type, status)')
                    .order('payment_date', { ascending: false }),
                supabase
                    .from('active_rentals')
                    .select('*, rental_plans(product_name), accounts(name, mobile, phone)')
                    .neq('status', 'archived')
            ]);

            if (remRes.error) throw remRes.error;

            const auditItems = [];

            // 1. Paid Admin Planner Reminders (non-recurring + recurring completed occurrences)
            for (const item of (remRes.data || [])) {
                if (item.status === 'completed') {
                    auditItems.push(decorateReminderItem(item, item.due_date, false));
                }
                if (item.is_recurring && Array.isArray(item.recurrence_pattern?.completed_dates)) {
                    for (const occDate of item.recurrence_pattern.completed_dates) {
                        if (occDate !== item.due_date) {
                            auditItems.push(decorateReminderItem(item, occDate, true));
                        }
                    }
                }
            }

            // 2. Paid New Era Liabilities Installments + Direct/Unlinked Liabilities Payments
            const allNewEraPayments = paysRes.data || [];
            const paymentsByRepId = new Map();
            const unlinkedNewEraPayments = [];

            for (const p of allNewEraPayments) {
                if (p.repayment_id) {
                    if (!paymentsByRepId.has(p.repayment_id)) {
                        paymentsByRepId.set(p.repayment_id, []);
                    }
                    paymentsByRepId.get(p.repayment_id).push(p);
                } else {
                    unlinkedNewEraPayments.push(p);
                }
            }

            for (const rep of (repsRes.data || [])) {
                auditItems.push(buildNewEraRepaymentItem(rep, paymentsByRepId));
            }

            for (const p of unlinkedNewEraPayments) {
                const loan = p.newera_loans;
                const loanName = loan?.name ? loan.name.trim() : 'Liability Payment';
                const lender = loan?.lender ? loan.lender.trim() : 'Liability';
                auditItems.push({
                    id: `newera_pay_${p.id}`,
                    source: 'newera_payment',
                    reminder_type: 'payment',
                    title: loanName,
                    amount: parseFloat(p.amount || 0),
                    expected_amount: parseFloat(p.amount || 0),
                    paid_amount: parseFloat(p.amount || 0),
                    payment_description: p.notes || null,
                    payment_screenshot_url: p.screenshot_url || null,
                    payment_screenshot_name: p.screenshot_name || null,
                    payment_date: p.payment_date,
                    paid_at: p.created_at || null,
                    contact_name: lender,
                    contact_phone: null,
                    location: null,
                    due_date: p.payment_date,
                    due_time: null,
                    status: 'completed',
                    priority: 'high',
                    is_recurring: false,
                    account_id: null,
                    metadata: {
                        direction: 'payable',
                        is_newera: true,
                        is_direct_newera_payment: true,
                        newera_payment_id: p.id,
                        loan_id: p.loan_id,
                        loan_name: loanName,
                        lender: lender,
                        principal_portion: p.principal_portion,
                        interest_portion: p.interest_portion,
                        source_of_income: p.source_of_income || 'Business',
                        payment_description: p.notes || null,
                        payment_screenshot_url: p.screenshot_url || null,
                        payment_screenshot_name: p.screenshot_name || null,
                        payment_date: p.payment_date
                    },
                    description: p.notes || `Direct liability payment to ${lender}`
                });
            }

            // 3. Paid Rental Rent Months
            for (const rental of (rentalsRes.data || [])) {
                if (!rental.start_date) continue;
                const duration = Number(rental.tenure?.duration || 1);
                const unit = rental.tenure?.unit || 'month';
                const totalMonths = unit.includes('year') ? duration * 12 : duration;
                const [origY, origM, origD] = rental.start_date.split('-').map(Number);
                const customerName = rental.customer_name || rental.accounts?.name || 'Customer';
                const productName = rental.product_name || rental.rental_plans?.product_name || 'Rental Item';
                const monthlyRent = parseFloat(rental.monthly_rent || 0);
                const rawReceipts = rental.rent_receipts || {};
                const rawProofs = rental.rent_proofs || {};

                for (let i = 1; i <= totalMonths; i++) {
                    const monthReceipt = rawReceipts[i] || rawReceipts[String(i)];
                    const proof = rawProofs[String(i)] || null;
                    const isPaid = Boolean(
                        (Array.isArray(monthReceipt) && monthReceipt.length > 0) ||
                        (typeof monthReceipt === 'string' && monthReceipt.trim()) ||
                        (Number(rental.rents_paid || 0) >= i) ||
                        proof
                    );
                    if (!isPaid) continue;

                    const targetMonth = origM + (i - 1);
                    const y = origY + Math.floor((targetMonth - 1) / 12);
                    const m = ((targetMonth - 1) % 12) + 1;
                    const maxDays = new Date(y, m, 0).getDate();
                    const d = Math.min(origD, maxDays);
                    const dueDateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

                    const paidAmt = proof?.paid_amount != null ? parseFloat(proof.paid_amount) : monthlyRent;

                    auditItems.push({
                        id: `rental_${rental.id}_${i}`,
                        source: 'rental',
                        reminder_type: 'payment',
                        title: productName,
                        amount: paidAmt,
                        expected_amount: monthlyRent,
                        paid_amount: paidAmt,
                        payment_description: proof?.description || null,
                        payment_screenshot_url: proof?.screenshot_url || null,
                        payment_screenshot_name: proof?.screenshot_name || null,
                        payment_date: proof?.payment_date || dueDateStr,
                        paid_at: proof?.paid_at || null,
                        contact_name: customerName,
                        contact_phone: rental.accounts?.mobile || rental.accounts?.phone || null,
                        location: null,
                        due_date: dueDateStr,
                        due_time: null,
                        status: 'completed',
                        priority: 'high',
                        is_recurring: false,
                        account_id: rental.customer_id || null,
                        metadata: {
                            direction: 'receivable',
                            is_rental: true,
                            rental_id: rental.id,
                            month_index: i,
                            total_months: totalMonths,
                            product_name: productName,
                            customer_name: customerName,
                            serial_number: rental.serial_number,
                            receipt_ids: Array.isArray(monthReceipt) ? monthReceipt : (monthReceipt ? [monthReceipt] : []),
                            expected_amount: monthlyRent,
                            paid_amount: paidAmt,
                            payment_description: proof?.description || null,
                            payment_screenshot_url: proof?.screenshot_url || null,
                            payment_screenshot_name: proof?.screenshot_name || null,
                            rental: {
                                ...rental,
                                productName,
                                customerName,
                                monthlyRent,
                                securityDeposit: Number(rental.deposit_amount || rental.security_deposit || 0)
                            }
                        },
                        description: `Month ${i}/${totalMonths} Rent • ${customerName}${rental.serial_number ? ` • SN: ${rental.serial_number}` : ''}`
                    });
                }
            }

            // Sort newest first by payment_date / due_date
            auditItems.sort((a, b) => {
                const dateA = a.payment_date || a.due_date || '';
                const dateB = b.payment_date || b.due_date || '';
                return dateB.localeCompare(dateA);
            });

            const missingCount = auditItems.filter(it => !it.payment_screenshot_url).length;
            return NextResponse.json({
                success: true,
                data: auditItems,
                totalCount: auditItems.length,
                missingCount
            });
        }

        // 1. Fetch non-recurring items in date range
        let baseQuery = supabase
            .from('reminders')
            .select('*')
            .order('due_date', { ascending: true })
            .order('due_time', { ascending: true, nullsFirst: false })
            .limit(limit)

        if (date) {
            baseQuery = baseQuery.eq('due_date', date)
        } else {
            if (startDate) baseQuery = baseQuery.gte('due_date', startDate)
            if (endDate) baseQuery = baseQuery.lte('due_date', endDate)
        }

        if (reminderType && reminderType !== 'all') {
            if (reminderType === 'payable' || reminderType === 'receivable' || reminderType === 'payment') {
                baseQuery = baseQuery.eq('reminder_type', 'payment')
            } else if (reminderType === 'rental') {
                baseQuery = baseQuery.eq('reminder_type', '__none__')
            } else {
                baseQuery = baseQuery.eq('reminder_type', reminderType)
            }
        }

        if (status && status !== 'all') {
            baseQuery = baseQuery.eq('status', status)
        }

        if (search && search.trim()) {
            const s = search.trim()
            baseQuery = baseQuery.or(`title.ilike.%${s}%,description.ilike.%${s}%,payment_description.ilike.%${s}%,contact_name.ilike.%${s}%,location.ilike.%${s}%`)
        }

        // 2. Fetch recurring items (which may have originated before startDate)
        let recurringQuery = supabase
            .from('reminders')
            .select('*')
            .eq('is_recurring', true)

        if (endDate) {
            recurringQuery = recurringQuery.lte('due_date', endDate)
        }
        if (reminderType && reminderType !== 'all') {
            if (reminderType === 'payable' || reminderType === 'receivable' || reminderType === 'payment') {
                recurringQuery = recurringQuery.eq('reminder_type', 'payment')
            } else if (reminderType === 'rental') {
                recurringQuery = recurringQuery.eq('reminder_type', '__none__')
            } else {
                recurringQuery = recurringQuery.eq('reminder_type', reminderType)
            }
        }

        const [baseRes, recRes] = await Promise.all([baseQuery, recurringQuery])
        if (baseRes.error) throw baseRes.error

        const baseItems = baseRes.data || []
        const recurringItems = recRes.data || []

        // Map existing items by unique ID
        const itemsMap = new Map()
        for (const item of baseItems) {
            itemsMap.set(item.id, decorateReminderItem(item, item.due_date, false))
        }

        // Project recurring items if we have a date range or specific date
        const rangeStart = date || startDate
        const rangeEnd = date || endDate

        if (rangeStart && rangeEnd) {
            for (const item of recurringItems) {
                const freq = item.recurrence_pattern?.frequency || 'monthly'

                let occurrences = []
                if (freq === 'monthly') {
                    occurrences = projectMonthly(item.due_date, rangeStart, rangeEnd)
                } else if (freq === 'weekly') {
                    occurrences = projectWeekly(item.due_date, rangeStart, rangeEnd)
                } else if (freq === 'daily') {
                    occurrences = projectDaily(item.due_date, rangeStart, rangeEnd)
                }

                for (const occDate of occurrences) {
                    const isMasterOcc = occDate === item.due_date;
                    const decorated = decorateReminderItem(item, occDate, !isMasterOcc);
                    const isDone = decorated.status === 'completed';

                    if (status && status !== 'all') {
                        if (status === 'completed' && !isDone) continue
                        if (status === 'pending' && isDone) continue
                    }

                    if (search && search.trim()) {
                        const s = search.trim().toLowerCase();
                        const matchAny = (decorated.title || '').toLowerCase().includes(s) ||
                            (decorated.description || '').toLowerCase().includes(s) ||
                            (decorated.payment_description || '').toLowerCase().includes(s) ||
                            (decorated.contact_name || '').toLowerCase().includes(s) ||
                            (decorated.location || '').toLowerCase().includes(s);
                        if (!matchAny) continue;
                    }

                    if (isMasterOcc) {
                        if (!itemsMap.has(item.id)) {
                            itemsMap.set(item.id, decorated)
                        }
                    } else {
                        itemsMap.set(decorated.id, decorated)
                    }
                }
            }
        }

        // 3. Fetch New Era Liabilities repayment schedule entries if payables are included
        const includeNewEra = (!reminderType || reminderType === 'all' || reminderType === 'payment' || reminderType === 'payable');

        if (includeNewEra && rangeStart && rangeEnd) {
            let neweraQuery = supabase
                .from('newera_repayments')
                .select('id, loan_id, due_date, installment_number, expected_amount, expected_principal, expected_interest, status, notes, newera_loans(id, name, lender, loan_type, status)')
                .gte('due_date', rangeStart)
                .lte('due_date', rangeEnd)
                .order('due_date', { ascending: true });

            if (status && status !== 'all') {
                if (status === 'completed') {
                    neweraQuery = neweraQuery.eq('status', 'paid');
                } else if (status === 'pending') {
                    neweraQuery = neweraQuery.neq('status', 'paid');
                }
            }

            const { data: neweraData, error: neweraErr } = await neweraQuery;
            if (neweraErr) {
                console.warn('Failed to fetch newera repayments:', neweraErr);
            } else if (neweraData && neweraData.length > 0) {
                // Fetch linked payments to surface actual paid amount, description, and screenshot proof
                const repIds = neweraData.map(r => r.id);
                const { data: linkedPays } = await supabase
                    .from('newera_payments')
                    .select('*')
                    .in('repayment_id', repIds)
                    .order('created_at', { ascending: false });

                const paymentsByRepId = new Map();
                for (const p of (linkedPays || [])) {
                    if (!paymentsByRepId.has(p.repayment_id)) {
                        paymentsByRepId.set(p.repayment_id, []);
                    }
                    paymentsByRepId.get(p.repayment_id).push(p);
                }

                for (const rep of neweraData) {
                    const formatted = buildNewEraRepaymentItem(rep, paymentsByRepId);

                    // Search filter if provided
                    if (search && search.trim()) {
                        const s = search.trim().toLowerCase();
                        const matchTitle = formatted.title.toLowerCase().includes(s);
                        const matchLender = (formatted.contact_name || '').toLowerCase().includes(s);
                        const matchNotes = (formatted.description || '').toLowerCase().includes(s);
                        const matchPayDesc = (formatted.payment_description || '').toLowerCase().includes(s);
                        if (!matchTitle && !matchLender && !matchNotes && !matchPayDesc) continue;
                    }

                    itemsMap.set(formatted.id, formatted);
                }
            }
        }

        // 4. Fetch Active Rentals monthly rent schedules if receivables/rentals/tasks are included
        const includeRentals = (!reminderType || reminderType === 'all' || reminderType === 'receivable' || reminderType === 'rental' || reminderType === 'task');

        if (includeRentals && rangeStart && rangeEnd) {
            let rentalQuery = supabase
                .from('active_rentals')
                .select('*, rental_plans(product_name), accounts(name, mobile, phone)')
                .neq('status', 'archived');

            const { data: rentalsData, error: rentalsErr } = await rentalQuery;
            if (rentalsErr) {
                console.warn('Failed to fetch active rentals:', rentalsErr);
            } else if (rentalsData) {
                for (const rental of rentalsData) {
                    if (rental.status === 'terminated') continue;

                    const duration = Number(rental.tenure?.duration || 1);
                    const unit = rental.tenure?.unit || 'month';
                    const totalMonths = unit.includes('year') ? duration * 12 : duration;

                    if (!rental.start_date) continue;
                    const [origY, origM, origD] = rental.start_date.split('-').map(Number);
                    const customerName = rental.customer_name || rental.accounts?.name || 'Customer';
                    const productName = rental.product_name || rental.rental_plans?.product_name || 'Rental Item';
                    const monthlyRent = parseFloat(rental.monthly_rent || 0);

                    const rawReceipts = rental.rent_receipts || {};
                    const rawProofs = rental.rent_proofs || {};

                    // 4a. Monthly Rent Payment entries
                    const includeRentPayments = (!reminderType || reminderType === 'all' || reminderType === 'receivable' || reminderType === 'rental');
                    if (includeRentPayments) {
                        for (let i = 1; i <= totalMonths; i++) {
                            const targetMonth = origM + (i - 1);
                            const y = origY + Math.floor((targetMonth - 1) / 12);
                            const m = ((targetMonth - 1) % 12) + 1;
                            const maxDays = new Date(y, m, 0).getDate();
                            const d = Math.min(origD, maxDays);
                            const dueDateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

                            if (dueDateStr < rangeStart || dueDateStr > rangeEnd) continue;

                            const monthReceipt = rawReceipts[i] || rawReceipts[String(i)];
                            const proof = rawProofs[String(i)] || null;
                            const isPaid = Boolean(
                                (Array.isArray(monthReceipt) && monthReceipt.length > 0) ||
                                (typeof monthReceipt === 'string' && monthReceipt.trim()) ||
                                (Number(rental.rents_paid || 0) >= i) ||
                                proof
                            );

                            if (status && status !== 'all') {
                                if (status === 'completed' && !isPaid) continue;
                                if (status === 'pending' && isPaid) continue;
                            }

                            if (search && search.trim()) {
                                const s = search.trim().toLowerCase();
                                const matchTitle = productName.toLowerCase().includes(s);
                                const matchCustomer = customerName.toLowerCase().includes(s);
                                const matchSerial = (rental.serial_number || '').toLowerCase().includes(s);
                                const matchNotes = (rental.notes || '').toLowerCase().includes(s);
                                const matchProofDesc = (proof?.description || '').toLowerCase().includes(s);
                                if (!matchTitle && !matchCustomer && !matchSerial && !matchNotes && !matchProofDesc) continue;
                            }

                            const paidAmt = (isPaid && proof?.paid_amount != null) ? parseFloat(proof.paid_amount) : (isPaid ? monthlyRent : null);
                            const displayAmt = (isPaid && proof?.paid_amount != null) ? parseFloat(proof.paid_amount) : monthlyRent;

                            const occId = `rental_${rental.id}_${i}`;
                            itemsMap.set(occId, {
                                id: occId,
                                source: 'rental',
                                reminder_type: 'payment',
                                title: productName,
                                amount: displayAmt,
                                expected_amount: monthlyRent,
                                paid_amount: paidAmt,
                                payment_description: proof?.description || null,
                                payment_screenshot_url: proof?.screenshot_url || null,
                                payment_screenshot_name: proof?.screenshot_name || null,
                                payment_date: proof?.payment_date || null,
                                paid_at: proof?.paid_at || null,
                                contact_name: customerName,
                                contact_phone: rental.accounts?.mobile || rental.accounts?.phone || null,
                                location: null,
                                due_date: dueDateStr,
                                due_time: null,
                                status: isPaid ? 'completed' : 'pending',
                                priority: 'high',
                                is_recurring: false,
                                account_id: rental.customer_id || null,
                                metadata: {
                                    direction: 'receivable',
                                    is_rental: true,
                                    rental_id: rental.id,
                                    month_index: i,
                                    total_months: totalMonths,
                                    product_name: productName,
                                    customer_name: customerName,
                                    serial_number: rental.serial_number,
                                    receipt_ids: Array.isArray(monthReceipt) ? monthReceipt : (monthReceipt ? [monthReceipt] : []),
                                    expected_amount: monthlyRent,
                                    paid_amount: paidAmt,
                                    payment_description: proof?.description || null,
                                    payment_screenshot_url: proof?.screenshot_url || null,
                                    payment_screenshot_name: proof?.screenshot_name || null,
                                    rental: {
                                        ...rental,
                                        productName,
                                        customerName,
                                        monthlyRent,
                                        securityDeposit: Number(rental.deposit_amount || rental.security_deposit || 0)
                                    }
                                },
                                description: `Month ${i}/${totalMonths} Rent • ${customerName}${rental.serial_number ? ` • SN: ${rental.serial_number}` : ''}`
                            });
                        }
                    }

                    // 4b. Contract End Actions in the last month of contract
                    const includeContractEndCalls = (!reminderType || reminderType === 'all' || reminderType === 'rental' || reminderType === 'task');
                    if (includeContractEndCalls) {
                        const targetLastM = origM + (totalMonths - 1);
                        const lastY = origY + Math.floor((targetLastM - 1) / 12);
                        const lastM = ((targetLastM - 1) % 12) + 1;
                        const lastMaxDays = new Date(lastY, lastM, 0).getDate();
                        const lastD = Math.min(origD, lastMaxDays);
                        const lastMonthDueDate = `${lastY}-${String(lastM).padStart(2, '0')}-${String(lastD).padStart(2, '0')}`;

                        const targetEndM = origM + totalMonths;
                        const endY = origY + Math.floor((targetEndM - 1) / 12);
                        const endM = ((targetEndM - 1) % 12) + 1;
                        const endMaxDays = new Date(endY, endM, 0).getDate();
                        const endD = Math.min(origD, endMaxDays);
                        const contractEndDateStr = rental.end_date || `${endY}-${String(endM).padStart(2, '0')}-${String(endD).padStart(2, '0')}`;

                        const isCallDone = Boolean(rental.notes && rental.notes.includes('[Contract End Call Done'));

                        if (!status || status === 'all' || (status === 'completed' && isCallDone) || (status === 'pending' && !isCallDone)) {
                            const matchesSearch = !search || !search.trim() || 
                                productName.toLowerCase().includes(search.toLowerCase()) || 
                                customerName.toLowerCase().includes(search.toLowerCase()) || 
                                'call cx - end of contract'.includes(search.toLowerCase()) ||
                                (rental.notes || '').toLowerCase().includes(search.toLowerCase());

                            if (matchesSearch) {
                                // Final month installment date (start of last month)
                                if (lastMonthDueDate >= rangeStart && lastMonthDueDate <= rangeEnd) {
                                    const occId = `rental_callend_${rental.id}`;
                                    itemsMap.set(occId, {
                                        id: occId,
                                        source: 'rental_contract_end',
                                        reminder_type: 'task',
                                        title: `Call CX - End of Contract (${customerName})`,
                                        amount: 0,
                                        contact_name: customerName,
                                        contact_phone: rental.accounts?.mobile || rental.accounts?.phone || null,
                                        location: null,
                                        due_date: lastMonthDueDate,
                                        due_time: '10:00',
                                        status: isCallDone ? 'completed' : 'pending',
                                        priority: 'high',
                                        is_recurring: false,
                                        account_id: rental.customer_id || null,
                                        metadata: {
                                            is_contract_end_call: true,
                                            is_rental: true,
                                            direction: 'rental_task',
                                            rental_id: rental.id,
                                            customer_name: customerName,
                                            product_name: productName,
                                            customer_phone: rental.accounts?.mobile || rental.accounts?.phone || null,
                                            total_months: totalMonths,
                                            rental: {
                                                ...rental,
                                                productName,
                                                customerName,
                                                monthlyRent,
                                                securityDeposit: Number(rental.deposit_amount || rental.security_deposit || 0)
                                            }
                                        },
                                        description: `Final contract month started (${totalMonths} months). Call ${customerName} to discuss contract extension or termination.`
                                    });
                                }

                                // Contract expiration date
                                if (contractEndDateStr >= rangeStart && contractEndDateStr <= rangeEnd && contractEndDateStr !== lastMonthDueDate) {
                                    const occId = `rental_contractend_${rental.id}`;
                                    itemsMap.set(occId, {
                                        id: occId,
                                        source: 'rental_contract_end',
                                        reminder_type: 'task',
                                        title: `Call CX - Contract Expiry (${customerName})`,
                                        amount: 0,
                                        contact_name: customerName,
                                        contact_phone: rental.accounts?.mobile || rental.accounts?.phone || null,
                                        location: null,
                                        due_date: contractEndDateStr,
                                        due_time: '10:00',
                                        status: isCallDone ? 'completed' : 'pending',
                                        priority: 'high',
                                        is_recurring: false,
                                        account_id: rental.customer_id || null,
                                        metadata: {
                                            is_contract_end_call: true,
                                            is_rental: true,
                                            direction: 'rental_task',
                                            rental_id: rental.id,
                                            customer_name: customerName,
                                            product_name: productName,
                                            customer_phone: rental.accounts?.mobile || rental.accounts?.phone || null,
                                            total_months: totalMonths,
                                            rental: {
                                                ...rental,
                                                productName,
                                                customerName,
                                                monthlyRent,
                                                securityDeposit: Number(rental.deposit_amount || rental.security_deposit || 0)
                                            }
                                        },
                                        description: `Contract tenure of ${totalMonths} months completed on this date. Call ${customerName} to confirm extension or schedule termination.`
                                    });
                                }
                            }
                        }
                    }
                }
            }
        }

        let allItems = Array.from(itemsMap.values())

        if (reminderType && reminderType !== 'all') {
            if (reminderType === 'payable' || reminderType === 'payment') {
                allItems = allItems.filter(it => {
                    const isRental = Boolean(it.metadata?.is_rental || it.source === 'rental');
                    const isRec = it.metadata?.direction === 'receivable' || (isRental && it.reminder_type === 'payment');
                    return (it.reminder_type === 'payment' || it.source === 'newera') && !isRec;
                });
            } else if (reminderType === 'receivable') {
                allItems = allItems.filter(it => {
                    const isRental = Boolean(it.metadata?.is_rental || it.source === 'rental');
                    return it.metadata?.direction === 'receivable' || (isRental && it.reminder_type === 'payment');
                });
            } else if (reminderType === 'rental') {
                allItems = allItems.filter(it => Boolean(it.metadata?.is_rental || it.source === 'rental' || it.source === 'rental_contract_end'));
            } else if (reminderType === 'visit') {
                allItems = allItems.filter(it => it.reminder_type === 'visit');
            } else if (reminderType === 'task') {
                allItems = allItems.filter(it => it.reminder_type === 'task' || it.reminder_type === 'general');
            }
        }

        allItems.sort((a, b) => {
            if (a.due_date !== b.due_date) return a.due_date.localeCompare(b.due_date)
            const timeA = a.due_time || '99:99'
            const timeB = b.due_time || '99:99'
            return timeA.localeCompare(timeB)
        })

        return NextResponse.json({ success: true, data: allItems })
    } catch (error) {
        console.error('Error fetching planner items:', error)
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }
}

// POST: Create a new day plan / reminder item
export async function POST(request) {
    try {
        if (!supabase) {
            return NextResponse.json({ success: false, error: 'Database client unavailable' }, { status: 503 })
        }

        const body = await request.json()
        const {
            title,
            due_date,
            due_time,
            reminder_type = 'general',
            amount = 0,
            contact_name,
            contact_phone,
            location,
            description,
            priority = 'medium',
            status = 'pending',
            account_id = null,
            is_recurring = false,
            recurrence_pattern = {},
            metadata = {}
        } = body

        if (!title || !title.trim()) {
            return NextResponse.json({ success: false, error: 'Title is required' }, { status: 400 })
        }

        if (!due_date) {
            return NextResponse.json({ success: false, error: 'Due date is required' }, { status: 400 })
        }

        const payload = {
            title: title.trim(),
            due_date,
            due_time: due_time || null,
            reminder_type,
            amount: parseFloat(amount) || 0,
            contact_name: contact_name ? contact_name.trim() : null,
            contact_phone: contact_phone ? contact_phone.trim() : null,
            location: location ? location.trim() : null,
            description: description ? description.trim() : null,
            priority,
            status,
            account_id: account_id || null,
            is_recurring: Boolean(is_recurring),
            recurrence_pattern: recurrence_pattern || {},
            metadata: metadata || {}
        }

        const { data, error } = await supabase
            .from('reminders')
            .insert([payload])
            .select()
            .single()

        if (error) throw error

        return NextResponse.json({ success: true, data }, { status: 201 })
    } catch (error) {
        console.error('Error creating planner item:', error)
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }
}

// PATCH: Update a plan / toggle completion / save payment proof details
export async function PATCH(request) {
    try {
        if (!supabase) {
            return NextResponse.json({ success: false, error: 'Database client unavailable' }, { status: 503 })
        }

        const body = await request.json()
        const { id, ...updates } = body

        if (!id) {
            return NextResponse.json({ success: false, error: 'Item ID is required' }, { status: 400 })
        }

        const hasValidPaidAmt = updates.paid_amount !== undefined && updates.paid_amount !== null && updates.paid_amount !== '' && !isNaN(Number(updates.paid_amount));
        const parsedPaidAmt = hasValidPaidAmt ? parseFloat(updates.paid_amount) : null;
        const isProofOrComplete = updates.status === 'completed' || updates.proof_only === true;

        // Handle Direct New Era Payment proof / adjustment update (unlinked / market loan payments)
        if (typeof id === 'string' && id.startsWith('newera_pay_')) {
            const paymentId = id.replace('newera_pay_', '');
            const { data: payRow, error: payFetchErr } = await supabase
                .from('newera_payments')
                .select('*, newera_loans(name, lender)')
                .eq('id', paymentId)
                .maybeSingle();

            if (payFetchErr || !payRow) {
                return NextResponse.json({ success: false, error: 'Payment record not found' }, { status: 404 });
            }

            const finalAmt = parsedPaidAmt !== null ? parsedPaidAmt : parseFloat(payRow.amount || 0);
            let finalPrin = parseFloat(payRow.principal_portion || 0);
            let finalIntr = parseFloat(payRow.interest_portion || 0);

            if (updates.principal_portion !== undefined && updates.interest_portion !== undefined &&
                !isNaN(Number(updates.principal_portion)) && !isNaN(Number(updates.interest_portion))) {
                finalPrin = parseFloat(updates.principal_portion);
                finalIntr = parseFloat(updates.interest_portion);
            } else if (parsedPaidAmt !== null) {
                finalIntr = Math.min(finalAmt, parseFloat(payRow.interest_portion || 0));
                finalPrin = Number((finalAmt - finalIntr).toFixed(2));
            }

            const updatePayload = {
                amount: finalAmt,
                principal_portion: finalPrin,
                interest_portion: finalIntr,
                payment_date: updates.payment_date || payRow.payment_date,
                notes: updates.payment_description !== undefined ? (updates.payment_description || null) : payRow.notes,
                screenshot_url: updates.payment_screenshot_url !== undefined ? (updates.payment_screenshot_url || null) : payRow.screenshot_url,
                screenshot_name: updates.payment_screenshot_name !== undefined ? (updates.payment_screenshot_name || null) : payRow.screenshot_name
            };

            const { error: updErr } = await supabase
                .from('newera_payments')
                .update(updatePayload)
                .eq('id', paymentId);

            if (updErr) throw updErr;

            try {
                const loanName = payRow.newera_loans?.name || 'Liability';
                await supabase.from('newera_interactions').insert({
                    member_name: 'Admin (Day Planner)',
                    action_type: 'update_payment',
                    description: `Updated payment proof/details of ₹${finalAmt.toLocaleString('en-IN')} for "${loanName}"${updatePayload.screenshot_url ? ' [Screenshot Attached]' : ''}`
                });
            } catch (e) { /* non-blocking */ }

            return NextResponse.json({
                success: true,
                data: {
                    id,
                    source: 'newera_payment',
                    status: 'completed',
                    paid_amount: finalAmt,
                    amount: finalAmt,
                    payment_description: updatePayload.notes,
                    payment_screenshot_url: updatePayload.screenshot_url,
                    payment_screenshot_name: updatePayload.screenshot_name
                }
            });
        }

        // Handle New Era Liabilities repayment completion/payment sync
        if (typeof id === 'string' && id.startsWith('newera_')) {
            const repaymentId = id.replace('newera_', '');
            const isCompleted = isProofOrComplete;
            const newStatus = isCompleted ? 'paid' : 'unpaid';

            // Fetch repayment details to get loan_id and expected_amount
            const { data: rep, error: repFetchErr } = await supabase
                .from('newera_repayments')
                .select('*, newera_loans(id, name, lender)')
                .eq('id', repaymentId)
                .maybeSingle();

            if (repFetchErr || !rep) {
                return NextResponse.json({ success: false, error: 'Repayment record not found' }, { status: 404 });
            }

            // Update newera_repayments status
            const { error: repUpdErr } = await supabase
                .from('newera_repayments')
                .update({ status: newStatus })
                .eq('id', repaymentId);

            if (repUpdErr) throw repUpdErr;

            // Keep newera_payments in sync
            if (isCompleted) {
                const { data: existingPays } = await supabase
                    .from('newera_payments')
                    .select('*')
                    .eq('repayment_id', repaymentId)
                    .order('created_at', { ascending: false });

                const existingPay = existingPays?.[0] || null;
                const finalAmt = parsedPaidAmt !== null
                    ? parsedPaidAmt
                    : (existingPay ? parseFloat(existingPay.amount || 0) : parseFloat(rep.expected_amount || 0));

                let finalPrin, finalIntr;
                if (updates.principal_portion !== undefined && updates.interest_portion !== undefined &&
                    updates.principal_portion !== '' && updates.interest_portion !== '' &&
                    !isNaN(Number(updates.principal_portion)) && !isNaN(Number(updates.interest_portion))) {
                    finalPrin = parseFloat(updates.principal_portion);
                    finalIntr = parseFloat(updates.interest_portion);
                } else if (existingPay && parsedPaidAmt === null) {
                    finalPrin = parseFloat(existingPay.principal_portion || 0);
                    finalIntr = parseFloat(existingPay.interest_portion || 0);
                } else {
                    const split = computeNewEraSplit(
                        finalAmt,
                        rep.expected_amount,
                        rep.expected_principal,
                        rep.expected_interest
                    );
                    finalPrin = split.principal;
                    finalIntr = split.interest;
                }

                const resolvedNotes = updates.payment_description !== undefined
                    ? (updates.payment_description || null)
                    : (existingPay ? existingPay.notes : 'Marked paid from Admin Day Planner');

                const resolvedShotUrl = updates.payment_screenshot_url !== undefined
                    ? (updates.payment_screenshot_url || null)
                    : (existingPay?.screenshot_url || null);

                const resolvedShotName = updates.payment_screenshot_name !== undefined
                    ? (updates.payment_screenshot_name || null)
                    : (existingPay?.screenshot_name || null);

                const resolvedPayDate = updates.payment_date || existingPay?.payment_date || rep.due_date || new Date().toISOString().split('T')[0];

                if (existingPay) {
                    const { error: updPayErr } = await supabase
                        .from('newera_payments')
                        .update({
                            amount: finalAmt,
                            principal_portion: finalPrin,
                            interest_portion: finalIntr,
                            payment_date: resolvedPayDate,
                            notes: resolvedNotes,
                            screenshot_url: resolvedShotUrl,
                            screenshot_name: resolvedShotName
                        })
                        .eq('id', existingPay.id);
                    if (updPayErr) throw updPayErr;
                } else {
                    // Find active member Kunal or first member
                    const { data: members } = await supabase
                        .from('newera_members')
                        .select('id, name')
                        .order('id');
                    const memberId = members?.find(m => m.name.toLowerCase() === 'kunal')?.id || members?.[0]?.id || 1;

                    const { error: insPayErr } = await supabase.from('newera_payments').insert({
                        loan_id: rep.loan_id,
                        repayment_id: repaymentId,
                        member_id: memberId,
                        payment_date: resolvedPayDate,
                        amount: finalAmt,
                        principal_portion: finalPrin,
                        interest_portion: finalIntr,
                        source_of_income: updates.source_of_income || 'Business',
                        notes: resolvedNotes,
                        screenshot_url: resolvedShotUrl,
                        screenshot_name: resolvedShotName
                    });
                    if (insPayErr) throw insPayErr;
                }

                try {
                    const loanName = rep.newera_loans?.name || 'Liability';
                    await supabase.from('newera_interactions').insert({
                        member_name: 'Admin (Day Planner)',
                        action_type: existingPay ? 'update_payment' : 'log_payment',
                        description: `${existingPay ? 'Updated proof for' : 'Marked paid'} ₹${finalAmt.toLocaleString('en-IN')} (${rep.installment_number ? `Inst #${rep.installment_number}` : rep.due_date}) for "${loanName}"${resolvedShotUrl ? ' [Screenshot Attached]' : ''}`
                    });
                } catch (e) { /* non-blocking */ }
            } else {
                await supabase
                    .from('newera_payments')
                    .delete()
                    .eq('repayment_id', repaymentId);
            }

            return NextResponse.json({
                success: true,
                data: {
                    id,
                    source: 'newera',
                    status: isCompleted ? 'completed' : 'pending'
                }
            });
        }

        // Handle Active Rentals contract-end call activity completion sync
        if (typeof id === 'string' && (id.startsWith('rental_callend_') || id.startsWith('rental_contractend_'))) {
            const rentalId = id.replace('rental_callend_', '').replace('rental_contractend_', '');
            const isCompleted = updates.status === 'completed';

            const { data: rental, error: rFetchErr } = await supabase
                .from('active_rentals')
                .select('*')
                .eq('id', rentalId)
                .maybeSingle();

            if (rFetchErr || !rental) {
                return NextResponse.json({ success: false, error: 'Rental record not found' }, { status: 404 });
            }

            let notes = rental.notes || '';
            if (isCompleted) {
                if (!notes.includes('[Contract End Call Done')) {
                    const dateStamp = new Date().toLocaleDateString('en-GB');
                    notes = notes ? `${notes}\n[Contract End Call Done: ${dateStamp}]` : `[Contract End Call Done: ${dateStamp}]`;
                }
            } else {
                notes = notes.replace(/\n?\[Contract End Call Done:[^\]]*\]/g, '').trim();
            }

            const { error: updErr } = await supabase
                .from('active_rentals')
                .update({ notes })
                .eq('id', rentalId);

            if (updErr) throw updErr;

            return NextResponse.json({
                success: true,
                data: {
                    id,
                    source: 'rental_contract_end',
                    status: updates.status
                }
            });
        }

        // Handle Active Rentals rent payment completion sync
        if (typeof id === 'string' && id.startsWith('rental_')) {
            const parts = id.split('_');
            const rentalId = parts[1];
            const monthIndex = parts[2];
            const isCompleted = isProofOrComplete;

            // Fetch rental record
            const { data: rental, error: rFetchErr } = await supabase
                .from('active_rentals')
                .select('*')
                .eq('id', rentalId)
                .maybeSingle();

            if (rFetchErr || !rental) {
                return NextResponse.json({ success: false, error: 'Rental record not found' }, { status: 404 });
            }

            const currentReceipts = { ...(rental.rent_receipts || {}) };
            const currentProofs = { ...(rental.rent_proofs || {}) };
            const monthKey = String(monthIndex);

            if (isCompleted) {
                if (!currentReceipts[monthKey]) {
                    currentReceipts[monthKey] = 'marked_paid';
                }
                const existingProof = currentProofs[monthKey] || {};
                currentProofs[monthKey] = {
                    paid_amount: parsedPaidAmt !== null ? parsedPaidAmt : (existingProof.paid_amount ?? parseFloat(rental.monthly_rent || 0)),
                    description: updates.payment_description !== undefined ? (updates.payment_description || null) : (existingProof.description || null),
                    screenshot_url: updates.payment_screenshot_url !== undefined ? (updates.payment_screenshot_url || null) : (existingProof.screenshot_url || null),
                    screenshot_name: updates.payment_screenshot_name !== undefined ? (updates.payment_screenshot_name || null) : (existingProof.screenshot_name || null),
                    payment_date: updates.payment_date || existingProof.payment_date || new Date().toISOString().split('T')[0],
                    paid_at: existingProof.paid_at || new Date().toISOString()
                };
            } else {
                delete currentReceipts[monthKey];
                delete currentProofs[monthKey];
            }

            const duration = Number(rental.tenure?.duration || 1);
            const unit = rental.tenure?.unit || 'month';
            const totalMonths = unit.includes('year') ? duration * 12 : duration;

            let earliestUnpaid = 1;
            while (earliestUnpaid <= totalMonths && (currentReceipts[earliestUnpaid] || currentReceipts[String(earliestUnpaid)])) {
                earliestUnpaid++;
            }

            let rentsPaidCount = 0;
            for (let m = 1; m <= totalMonths; m++) {
                if (currentReceipts[m] || currentReceipts[String(m)]) rentsPaidCount++;
            }

            const [origY, origM, origD] = rental.start_date.split('-').map(Number);
            const targetM = origM + (earliestUnpaid - 1);
            const nextY = origY + Math.floor((targetM - 1) / 12);
            const nextM = ((targetM - 1) % 12) + 1;
            const maxD = new Date(nextY, nextM, 0).getDate();
            const nextD = Math.min(origD, maxD);
            const nextDueDateStr = earliestUnpaid <= totalMonths ? `${nextY}-${String(nextM).padStart(2, '0')}-${String(nextD).padStart(2, '0')}` : null;

            const { error: updErr } = await supabase
                .from('active_rentals')
                .update({
                    rent_receipts: currentReceipts,
                    rent_proofs: currentProofs,
                    rents_paid: rentsPaidCount,
                    rents_remaining: Math.max(0, totalMonths - rentsPaidCount),
                    next_rent_due_date: nextDueDateStr
                })
                .eq('id', rentalId);

            if (updErr) throw updErr;

            return NextResponse.json({
                success: true,
                data: {
                    id,
                    source: 'rental',
                    status: isCompleted ? 'completed' : 'pending'
                }
            });
        }

        // Handle projected recurring occurrence completion & per-occurrence proof
        if (typeof id === 'string' && id.includes('_')) {
            const [masterId, occDate] = id.split('_')
            const { data: master, error: fetchErr } = await supabase
                .from('reminders')
                .select('*')
                .eq('id', masterId)
                .single()

            if (fetchErr) throw fetchErr

            const pattern = master.recurrence_pattern || {}
            let completedDates = Array.isArray(pattern.completed_dates) ? [...pattern.completed_dates] : []
            const paymentDetails = { ...(pattern.payment_details || {}) }

            if (isProofOrComplete) {
                if (!completedDates.includes(occDate)) completedDates.push(occDate)
                const existingOccProof = paymentDetails[occDate] || {}
                paymentDetails[occDate] = {
                    paid_amount: parsedPaidAmt !== null ? parsedPaidAmt : (existingOccProof.paid_amount ?? parseFloat(master.amount || 0)),
                    description: updates.payment_description !== undefined ? (updates.payment_description || null) : (existingOccProof.description || null),
                    screenshot_url: updates.payment_screenshot_url !== undefined ? (updates.payment_screenshot_url || null) : (existingOccProof.screenshot_url || null),
                    screenshot_name: updates.payment_screenshot_name !== undefined ? (updates.payment_screenshot_name || null) : (existingOccProof.screenshot_name || null),
                    payment_date: updates.payment_date || existingOccProof.payment_date || new Date().toISOString().split('T')[0],
                    paid_at: existingOccProof.paid_at || new Date().toISOString()
                }
            } else if (updates.status === 'pending') {
                completedDates = completedDates.filter(d => d !== occDate)
                delete paymentDetails[occDate]
            }

            const { data: updatedMaster, error: updateErr } = await supabase
                .from('reminders')
                .update({
                    recurrence_pattern: { ...pattern, completed_dates: completedDates, payment_details: paymentDetails },
                    updated_at: new Date().toISOString()
                })
                .eq('id', masterId)
                .select()
                .single()

            if (updateErr) throw updateErr

            return NextResponse.json({
                success: true,
                data: decorateReminderItem(updatedMaster, occDate, true)
            })
        }

        // Standard reminder item update (or master occurrence of a recurring series)
        const { data: existingRem, error: exRemErr } = await supabase
            .from('reminders')
            .select('*')
            .eq('id', id)
            .single()

        if (exRemErr) throw exRemErr

        const ALLOWED_REMINDER_COLUMNS = [
            'account_id', 'title', 'description', 'due_date', 'priority', 'status',
            'related_to_type', 'related_to_id', 'is_recurring', 'recurrence_pattern',
            'completed_at', 'reminder_type', 'amount', 'due_time', 'contact_name',
            'contact_phone', 'location', 'metadata',
            'paid_amount', 'payment_description', 'payment_screenshot_url', 'payment_screenshot_name', 'paid_at'
        ];

        const cleanUpdates = {};
        for (const key of ALLOWED_REMINDER_COLUMNS) {
            if (key in updates) cleanUpdates[key] = updates[key];
        }

        // Preserve existing payment_details when DayPlanModal edits a recurring reminder
        if (cleanUpdates.recurrence_pattern && existingRem.recurrence_pattern?.payment_details && !cleanUpdates.recurrence_pattern.payment_details) {
            cleanUpdates.recurrence_pattern = {
                ...cleanUpdates.recurrence_pattern,
                payment_details: existingRem.recurrence_pattern.payment_details
            };
        }

        if (isProofOrComplete) {
            const paidAmtVal = parsedPaidAmt !== null
                ? parsedPaidAmt
                : (existingRem.paid_amount != null ? parseFloat(existingRem.paid_amount) : parseFloat(existingRem.amount || 0));
            const descVal = updates.payment_description !== undefined
                ? (updates.payment_description || null)
                : (existingRem.payment_description || null);
            const shotUrlVal = updates.payment_screenshot_url !== undefined
                ? (updates.payment_screenshot_url || null)
                : (existingRem.payment_screenshot_url || null);
            const shotNameVal = updates.payment_screenshot_name !== undefined
                ? (updates.payment_screenshot_name || null)
                : (existingRem.payment_screenshot_name || null);
            const paidAtVal = updates.payment_date
                ? new Date(`${updates.payment_date}T12:00:00Z`).toISOString()
                : (existingRem.paid_at || existingRem.completed_at || new Date().toISOString());

            cleanUpdates.status = 'completed';
            cleanUpdates.completed_at = existingRem.completed_at || paidAtVal;
            cleanUpdates.paid_at = paidAtVal;
            cleanUpdates.paid_amount = paidAmtVal;
            cleanUpdates.payment_description = descVal;
            cleanUpdates.payment_screenshot_url = shotUrlVal;
            cleanUpdates.payment_screenshot_name = shotNameVal;

            if (existingRem.is_recurring && existingRem.due_date) {
                const pattern = cleanUpdates.recurrence_pattern || existingRem.recurrence_pattern || {};
                const paymentDetails = { ...(pattern.payment_details || {}) };
                paymentDetails[existingRem.due_date] = {
                    paid_amount: paidAmtVal,
                    description: descVal,
                    screenshot_url: shotUrlVal,
                    screenshot_name: shotNameVal,
                    payment_date: updates.payment_date || existingRem.due_date,
                    paid_at: paidAtVal
                };
                cleanUpdates.recurrence_pattern = { ...pattern, payment_details: paymentDetails };
            }
        } else if (updates.status === 'pending') {
            cleanUpdates.status = 'pending';
            cleanUpdates.completed_at = null;
            cleanUpdates.paid_at = null;
            cleanUpdates.paid_amount = null;
            cleanUpdates.payment_description = null;
            cleanUpdates.payment_screenshot_url = null;
            cleanUpdates.payment_screenshot_name = null;

            if (existingRem.is_recurring && existingRem.due_date && existingRem.recurrence_pattern?.payment_details) {
                const pattern = { ...(existingRem.recurrence_pattern || {}) };
                const paymentDetails = { ...(pattern.payment_details || {}) };
                delete paymentDetails[existingRem.due_date];
                cleanUpdates.recurrence_pattern = { ...pattern, payment_details: paymentDetails };
            }
        }

        cleanUpdates.updated_at = new Date().toISOString()

        const { data, error } = await supabase
            .from('reminders')
            .update(cleanUpdates)
            .eq('id', id)
            .select()
            .single()

        if (error) throw error

        return NextResponse.json({ success: true, data: decorateReminderItem(data, data.due_date, false) })
    } catch (error) {
        console.error('Error updating planner item:', error)
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }
}

// DELETE: Delete a planner item
export async function DELETE(request) {
    try {
        if (!supabase) {
            return NextResponse.json({ success: false, error: 'Database client unavailable' }, { status: 503 })
        }

        const { searchParams } = new URL(request.url)
        let id = searchParams.get('id')

        if (!id) {
            return NextResponse.json({ success: false, error: 'Item ID is required' }, { status: 400 })
        }

        // New Era Liabilities installments cannot be deleted from Admin Day Planner
        if (typeof id === 'string' && id.startsWith('newera_')) {
            return NextResponse.json({
                success: false,
                error: 'New Era liabilities installments cannot be deleted from Admin Day Planner. Please manage them directly in the New Era Liabilities Tracker.'
            }, { status: 403 });
        }

        // Rental schedule entries cannot be deleted from Admin Day Planner
        if (typeof id === 'string' && id.startsWith('rental_')) {
            return NextResponse.json({
                success: false,
                error: 'Rental payment schedule entries and contract-end activities cannot be deleted from Admin Day Planner. Please manage or extend/terminate agreements in the Rentals tab.'
            }, { status: 403 });
        }

        // If deleting a projected recurring occurrence, delete the master record
        if (id.includes('_')) {
            id = id.split('_')[0]
        }

        const { error } = await supabase
            .from('reminders')
            .delete()
            .eq('id', id)

        if (error) throw error

        return NextResponse.json({ success: true, message: 'Item deleted successfully' })
    } catch (error) {
        console.error('Error deleting planner item:', error)
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }
}
