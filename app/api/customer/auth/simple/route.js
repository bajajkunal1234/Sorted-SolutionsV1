import { createServerSupabase } from '@/lib/supabase-server';
import { supabase as fallbackClient } from '@/lib/supabase';
import { NextResponse } from 'next/server';
import { resolveAccountForPhone, resolveCustomerDisplayName } from '@/lib/v2/customerNameResolver';

export async function POST(request) {
    try {
        const { phoneNumber } = await request.json();

        if (!phoneNumber) {
            return NextResponse.json(
                { error: 'Phone number is required' },
                { status: 400 }
            );
        }

        const cleanPhone = phoneNumber.replace(/\D/g, '').slice(-10);
        if (cleanPhone.length !== 10) {
            return NextResponse.json(
                { error: 'Valid 10-digit phone number is required' },
                { status: 400 }
            );
        }

        const supabase = createServerSupabase() || fallbackClient;

        // Fuzzy phone match handles both 10-digit and +91 formatted phone entries
        const loosePattern = '%' + cleanPhone.split('').join('%') + '%';
        const { data: candidates } = await supabase
            .from('customers')
            .select('*')
            .ilike('phone', loosePattern)
            .limit(20);

        let customer = (candidates || []).find(
            (c) => c.phone && c.phone.replace(/\D/g, '').slice(-10) === cleanPhone
        ) || null;

        // If customer doesn't exist, check linked accounts ledger first before creating
        if (!customer) {
            const matchedAcc = await resolveAccountForPhone(supabase, cleanPhone, null).catch(() => null);

            const { data: newCustomer, error: createError } = await supabase
                .from('customers')
                .insert({
                    phone: cleanPhone,
                    name: matchedAcc?.name || `Customer ${cleanPhone.slice(-4)}`,
                    ...(matchedAcc?.id ? { ledger_id: matchedAcc.id } : {}),
                })
                .select()
                .single();

            if (createError) {
                console.error('Error creating customer:', createError);
                return NextResponse.json(
                    { error: 'Failed to create customer: ' + createError.message },
                    { status: 500 }
                );
            }

            customer = newCustomer;
        } else {
            const resolved = await resolveCustomerDisplayName(supabase, customer);
            customer = {
                ...customer,
                name: resolved.name || customer.name,
                ...(resolved.ledgerId && !customer.ledger_id ? { ledger_id: resolved.ledgerId } : {}),
            };
        }

        if (customer.password_hash) {
            delete customer.password_hash;
        }

        return NextResponse.json({
            success: true,
            customer,
            message: 'Login successful',
        });
    } catch (error) {
        console.error('Error in customer simple auth API:', error);
        return NextResponse.json(
            { error: 'Internal server error: ' + error.message },
            { status: 500 }
        );
    }
}
