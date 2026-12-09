/**
 * Shared helpers for active_rentals status classification, end-date derivation,
 * payment progress, and follow-up eligibility.
 */

const INACTIVE_RENTAL_STATUSES = new Set(['terminated', 'cancelled', 'archived', 'completed']);

export function isRentalTerminated(rental) {
    return (rental?.status || '').toLowerCase() === 'terminated';
}

export function isRentalActive(rental) {
    const status = (rental?.status || 'active').toLowerCase();
    return !INACTIVE_RENTAL_STATUSES.has(status);
}

/**
 * Format a Date as YYYY-MM-DD in Asia/Kolkata (IST).
 */
export function getISTDateString(date = new Date()) {
    try {
        const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).formatToParts(date);
        const y = parts.find(p => p.type === 'year')?.value;
        const m = parts.find(p => p.type === 'month')?.value;
        const d = parts.find(p => p.type === 'day')?.value;
        if (y && m && d) return `${y}-${m}-${d}`;
    } catch {
        // Fallback below
    }
    return date.toISOString().split('T')[0];
}

/**
 * Compute day difference (targetYYYYMMDD - baseYYYYMMDD) in whole calendar days.
 */
export function diffCalendarDays(targetDateStr, baseDateStr) {
    if (!targetDateStr || !baseDateStr) return null;
    const t = new Date(`${String(targetDateStr).slice(0, 10)}T00:00:00Z`);
    const b = new Date(`${String(baseDateStr).slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(t.getTime()) || Number.isNaN(b.getTime())) return null;
    return Math.round((t.getTime() - b.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * Derive normalized dates, payment state, and contract-end flags for a rental row.
 */
export function getRentalDerivedState(rental, now = new Date()) {
    const duration = Number(rental?.tenure?.duration || 1);
    const unit = rental?.tenure?.unit || 'month';
    const totalMonths = unit.includes('year') ? duration * 12 : duration;
    const rentsPaid = Number(rental?.rents_paid || 0);
    const rentsRemaining = Number(
        rental?.rents_remaining != null
            ? rental.rents_remaining
            : Math.max(0, totalMonths - rentsPaid)
    );

    let endDateStr = rental?.end_date ? String(rental.end_date).slice(0, 10) : null;
    let endDateObj = null;

    if (endDateStr) {
        endDateObj = new Date(`${endDateStr}T23:59:59`);
    } else if (rental?.start_date) {
        const [origY, origM, origD] = String(rental.start_date).slice(0, 10).split('-').map(Number);
        if (origY && origM && origD) {
            const targetEndM = origM + totalMonths;
            const endY = origY + Math.floor((targetEndM - 1) / 12);
            const endMonth = ((targetEndM - 1) % 12) + 1;
            const maxDays = new Date(endY, endMonth, 0).getDate();
            const endD = Math.min(origD, maxDays);
            endDateStr = `${endY}-${String(endMonth).padStart(2, '0')}-${String(endD).padStart(2, '0')}`;
            endDateObj = new Date(endY, endMonth - 1, endD, 23, 59, 59);
        }
    }

    const active = isRentalActive(rental);
    const terminated = isRentalTerminated(rental);
    const isAllPaid = rentsRemaining === 0 && rentsPaid >= totalMonths;

    const todayStr = getISTDateString(now);
    const nextDueStr = rental?.next_rent_due_date ? String(rental.next_rent_due_date).slice(0, 10) : null;
    const dueDiffDays = nextDueStr ? diffCalendarDays(nextDueStr, todayStr) : null;
    const isOverdue = active && !isAllPaid && Boolean(nextDueStr && new Date(nextDueStr) < now);

    const endDiffDays = endDateStr ? diffCalendarDays(endDateStr, todayStr) : null;
    const isContractEnded = rental?.status === 'active' && Boolean(endDateObj && endDateObj < now);
    const isLastMonth = Boolean(
        rental?.status === 'active' &&
        !isContractEnded &&
        endDiffDays !== null &&
        endDiffDays <= 35 &&
        endDiffDays >= 0
    );

    const isContractEndCallDone = Boolean(
        rental?.notes && String(rental.notes).includes('[Contract End Call Done')
    );

    return {
        totalMonths,
        rentsPaid,
        rentsRemaining,
        endDateStr,
        endDateObj,
        endDiffDays,
        nextDueStr,
        dueDiffDays,
        active,
        terminated,
        isAllPaid,
        isOverdue,
        isContractEnded,
        isLastMonth,
        isContractEndCallDone,
    };
}
