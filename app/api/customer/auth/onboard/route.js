import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';
import { generateAccountSKU } from '@/lib/generateAccountSKU';
import { logInteractionServer } from '@/lib/log-interaction-server';
import { trackLeadAttribution } from '@/lib/lead-tracker';
import { getLocalityForPincode } from '@/lib/data/mumbaiLocalities';
import { fireNotification } from '@/lib/fire-notification';

export const dynamic = 'force-dynamic';

const GOOGLE_KEY = process.env.GOOGLE_GEOCODING_API_KEY;

async function geocodeAddress({ flat_number, building_name, street, locality, city, pincode }) {
    if (!GOOGLE_KEY) return null;
    const cityVal = city || 'Mumbai';
    const queries = [
        [building_name, street, locality, cityVal, 'India'].filter(Boolean).join(', '),
        [street, locality, cityVal, 'India'].filter(Boolean).join(', '),
        [locality, cityVal, 'India'].filter(Boolean).join(', '),
        pincode ? `${pincode}, India` : '',
    ].filter(q => q.length >= 4);

    for (const q of queries) {
        try {
            const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(q)}&key=${GOOGLE_KEY}&region=in&components=country:IN`;
            const res = await fetch(url);
            if (!res.ok) continue;
            const data = await res.json();
            if (data.status === 'OK' && data.results?.[0]?.geometry?.location) {
                return data.results[0].geometry.location;
            }
        } catch (_) {}
    }
    return null;
}

/**
 * POST /api/customer/auth/onboard
 *
 * Completes onboarding for an OTP-verified visitor who did not yet have an
 * account (or only had an incomplete placeholder row): creates an Admin ledger
 * entry (`accounts`), links/updates `customers`, creates a `properties` row
 * linked via `customer_properties`, logs an interaction & notifies Admin.
 */
export async function POST(request) {
    try {
        const supabase = createServerSupabase();
        if (!supabase) {
            return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 503 });
        }

        const body = await request.json();
        const phone10 = String(body.phone || '').replace(/\D/g, '').slice(-10);
        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const addressInput = body.address || {};

        const flat_number = String(addressInput.flat_number || '').trim();
        const building_name = String(addressInput.building_name || '').trim();
        const street = String(addressInput.street || '').trim();
        const rawLocality =
            addressInput.locality && addressInput.locality !== '__other__'
                ? String(addressInput.locality).trim()
                : String(addressInput.area || '').trim();
        const pincode = String(addressInput.pincode || '').replace(/\D/g, '').slice(0, 6);
        const locality = rawLocality || getLocalityForPincode(pincode) || '';
        const city = String(addressInput.city || 'Mumbai').trim() || 'Mumbai';
        const property_type = addressInput.property_type === 'commercial' ? 'commercial' : 'residential';

        if (phone10.length !== 10) {
            return NextResponse.json({ success: false, error: 'Valid 10-digit verified phone number is required.' }, { status: 400 });
        }
        if (name.length < 2) {
            return NextResponse.json({ success: false, error: 'Please enter your full name.' }, { status: 400 });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return NextResponse.json({ success: false, error: 'Please enter a valid email address.' }, { status: 400 });
        }
        if (!street || (!locality && pincode.length !== 6)) {
            return NextResponse.json(
                { success: false, error: 'Please provide your street address and Mumbai locality or 6-digit pincode.' },
                { status: 400 }
            );
        }

        const formattedFullAddress = [flat_number, building_name, street, locality, pincode]
            .filter(Boolean)
            .join(', ');

        // 1. Resolve or create Admin Ledger Account (`accounts`)
        const loosePattern = '%' + phone10.split('').join('%') + '%';
        const { data: accCandidates } = await supabase
            .from('accounts')
            .select('id, name, email, mobile, phone, sku, properties')
            .or(`mobile.ilike.${loosePattern},phone.ilike.${loosePattern}`)
            .neq('status', 'archived')
            .limit(20);

        const existingAccount = (accCandidates || []).find(acc => {
            const m10 = String(acc?.mobile || '').replace(/\D/g, '').slice(-10);
            const p10 = String(acc?.phone || '').replace(/\D/g, '').slice(-10);
            return m10 === phone10 || p10 === phone10;
        }) || null;

        const inlinePropertySnapshot = {
            id: Date.now(),
            name: property_type === 'commercial' ? 'Office / Commercial' : 'Home',
            property_type,
            flat_number,
            building_name,
            address: street,
            locality,
            city,
            pincode,
            contactPhone: phone10,
            contactPerson: name,
        };

        let ledgerId = existingAccount?.id || null;
        let accountCreatedNow = false;

        if (!ledgerId) {
            let newSKU = null;
            try {
                newSKU = await generateAccountSKU('customer', 'customers');
            } catch (_) {}

            const accountPayload = {
                name,
                email,
                mobile: phone10,
                contact_person: name,
                type: 'customer',
                under: 'customers',
                acquisition_source: 'Customer OTP Signup',
                opening_balance: 0,
                balance_type: 'debit',
                status: 'active',
                mailing_address: formattedFullAddress,
                billing_address: formattedFullAddress,
                properties: [inlinePropertySnapshot],
                ...(newSKU ? { sku: newSKU } : {}),
            };

            const { data: insertedAcc, error: accErr } = await supabase
                .from('accounts')
                .insert([accountPayload])
                .select('id')
                .single();

            if (accErr) {
                if (accErr.code === '23505') {
                    // Handle duplicate name edge case gracefully by appending last 4 digits of phone
                    const fallbackPayload = { ...accountPayload, name: `${name} (${phone10.slice(-4)})` };
                    const { data: retryAcc, error: retryErr } = await supabase
                        .from('accounts')
                        .insert([fallbackPayload])
                        .select('id')
                        .single();
                    if (retryErr) {
                        throw new Error(`Could not create Admin account: ${retryErr.message}`);
                    }
                    ledgerId = retryAcc?.id || null;
                    accountCreatedNow = true;
                } else {
                    throw new Error(`Could not create Admin account: ${accErr.message}`);
                }
            } else {
                ledgerId = insertedAcc?.id || null;
                accountCreatedNow = true;
            }
        } else {
            const existingPropsJson = Array.isArray(existingAccount.properties) ? existingAccount.properties : [];
            const accPatch = {
                updated_at: new Date().toISOString(),
                properties: existingPropsJson.length > 0 ? existingPropsJson : [inlinePropertySnapshot],
            };
            if (!existingAccount.email && email) accPatch.email = email;
            if (!existingAccount.name || /^customer\s+\d{4}$/i.test(existingAccount.name)) accPatch.name = name;
            await supabase.from('accounts').update(accPatch).eq('id', ledgerId);
        }

        // 2. Resolve or create / update `customers` row
        const { data: custCandidates } = await supabase
            .from('customers')
            .select('id, phone, ledger_id, username')
            .ilike('phone', loosePattern)
            .limit(20);

        const existingCustomer = (custCandidates || []).find(
            c => c.phone && c.phone.replace(/\D/g, '').slice(-10) === phone10
        ) || null;

        const structuredAddress = {
            flat_number,
            building_name,
            street,
            locality,
            city,
            pincode,
            property_type,
        };

        let customerRecord = null;
        try {
            if (existingCustomer) {
                const { data: updatedCx, error: updErr } = await supabase
                    .from('customers')
                    .update({
                        name,
                        full_name: name,
                        email,
                        ledger_id: existingCustomer.ledger_id || ledgerId,
                        source: 'Customer OTP Signup',
                        profile_complete: true,
                        address: structuredAddress,
                        properties: [inlinePropertySnapshot],
                        updated_at: new Date().toISOString(),
                    })
                    .eq('id', existingCustomer.id)
                    .select('id, phone, name, full_name, email, ledger_id, profile_complete')
                    .single();

                if (updErr) throw updErr;
                customerRecord = updatedCx;
            } else {
                const autoUsername = `customer_${phone10}`;
                const { data: createdCx, error: insErr } = await supabase
                    .from('customers')
                    .upsert(
                        {
                            phone: phone10,
                            name,
                            full_name: name,
                            email,
                            username: autoUsername,
                            source: 'Customer OTP Signup',
                            profile_complete: true,
                            ledger_id: ledgerId,
                            address: structuredAddress,
                            properties: [inlinePropertySnapshot],
                        },
                        { onConflict: 'username', ignoreDuplicates: false }
                    )
                    .select('id, phone, name, full_name, email, ledger_id, profile_complete')
                    .single();

                if (insErr) throw insErr;
                customerRecord = createdCx;
            }
        } catch (cxErr) {
            if (accountCreatedNow && ledgerId) {
                await supabase.from('accounts').delete().eq('id', ledgerId).catch(() => {});
            }
            throw cxErr;
        }

        // 3. Create native Property (`properties`) & link (`customer_properties`)
        let createdProperty = null;
        try {
            const coords = await geocodeAddress({ flat_number, building_name, street, locality, city, pincode });
            const { data: newProp, error: propErr } = await supabase
                .from('properties')
                .insert({
                    flat_number: flat_number || null,
                    building_name: building_name || null,
                    address: street,
                    locality: locality || null,
                    city,
                    pincode: pincode || null,
                    property_type,
                    latitude: coords?.lat || null,
                    longitude: coords?.lng || null,
                    created_by: 'Customer OTP Signup',
                })
                .select()
                .single();

            if (!propErr && newProp) {
                createdProperty = newProp;
                await supabase.from('customer_properties').insert({
                    account_id: ledgerId,
                    customer_id: customerRecord.id,
                    property_id: newProp.id,
                    linked_at: new Date().toISOString(),
                    is_active: true,
                });
            }
        } catch (propErr) {
            console.error('[onboard] Property creation warning:', propErr.message);
        }

        // 4. Admin visibility: interaction log, lead attribution, and push notification
        if (ledgerId) {
            logInteractionServer({
                type: accountCreatedNow ? 'account-created' : 'account-updated',
                category: 'account',
                customerId: ledgerId,
                customerName: name,
                performedByName: name,
                description: `Customer registered via OTP login (${phone10}, ${email}) with property: ${formattedFullAddress}`,
                source: 'Customer App',
            });
        }

        await Promise.allSettled([
            trackLeadAttribution(supabase, {
                phone: phone10,
                conversion_type: 'manual_account',
                name,
                status: 'converted',
                notes: `OTP signup (${email}) · ${formattedFullAddress}`,
                lead_source: 'website_otp_signup',
                first_contact_at: new Date().toISOString(),
            }),
            fireNotification('new_customer_signup', {
                customer_id: ledgerId ? String(ledgerId) : undefined,
                customer_name: name,
                customer_phone: phone10,
                locality: locality || city,
            }),
        ]);

        return NextResponse.json({
            success: true,
            customer: {
                id: customerRecord.id,
                phone: phone10,
                name: customerRecord.name || name,
                email: customerRecord.email || email,
                ledger_id: customerRecord.ledger_id || ledgerId,
                profile_complete: true,
            },
            property: createdProperty,
        });
    } catch (error) {
        console.error('[api/customer/auth/onboard error]:', error);
        return NextResponse.json(
            { success: false, error: error.message || 'Could not complete registration.' },
            { status: 500 }
        );
    }
}
