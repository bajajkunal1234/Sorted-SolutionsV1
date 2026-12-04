import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import {
    isPlaceholderCustomerName,
    resolveAccountForPhone,
    resolveCustomerDisplayName,
} from '@/lib/v2/customerNameResolver';

export const dynamic = 'force-dynamic';

/**
 * GET /api/auth/customer/lookup?phone=9876543210
 *
 * Looks up a customer by phone number across `customers` and `accounts`.
 * If an Admin `accounts` entry exists without a `customers` row yet, returns
 * `hasAccountOnly: true` so the portal can link cleanly without treating them as brand new.
 */
export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const rawPhone = (searchParams.get('phone') || '').replace(/\D/g, '').slice(-10);

        if (rawPhone.length !== 10) {
            return NextResponse.json({ success: false, error: 'Invalid phone number' }, { status: 400 });
        }

        const supabase = createServerSupabase();
        if (!supabase) {
            return NextResponse.json({ success: false, error: 'Service unavailable' }, { status: 503 });
        }

        const loosePattern = '%' + rawPhone.split('').join('%') + '%';
        const { data: candidates, error } = await supabase
            .from('customers')
            .select('id, phone, profile_complete, full_name, name, email, ledger_id')
            .ilike('phone', loosePattern)
            .limit(20);

        if (error) {
            console.error('[customer/lookup] DB error:', error.message);
            return NextResponse.json({ success: false, error: error.message }, { status: 500 });
        }

        const customer = (candidates || []).find(
            c => c.phone && c.phone.replace(/\D/g, '').slice(-10) === rawPhone
        );

        if (!customer) {
            const matchedAcc = await resolveAccountForPhone(supabase, rawPhone, null).catch(() => null);
            if (matchedAcc?.id) {
                return NextResponse.json({
                    success: true,
                    hasAccountOnly: true,
                    accountId: matchedAcc.id,
                    name: matchedAcc.name || '',
                    profile_complete: Boolean(matchedAcc.name),
                });
            }
            return NextResponse.json({ success: false, error: 'Customer not found' });
        }

        const resolved = await resolveCustomerDisplayName(supabase, customer);
        const displayName = resolved.name || customer.name || customer.full_name || '';
        const ledgerId = resolved.ledgerId || customer.ledger_id || null;

        return NextResponse.json({
            success: true,
            customerId: customer.id,
            ledger_id: ledgerId,
            email: customer.email || '',
            profile_complete: Boolean(customer.profile_complete) && !isPlaceholderCustomerName(displayName),
            is_placeholder: isPlaceholderCustomerName(displayName),
            name: displayName,
        });
    } catch (err) {
        console.error('[customer/lookup] error:', err.message);
        return NextResponse.json({ success: false, error: 'Internal error' }, { status: 500 });
    }
}
