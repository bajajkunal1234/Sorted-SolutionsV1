import { createServerSupabase } from '@/lib/supabase-server'
import { NextResponse } from 'next/server'
import { logInteractionServer } from '@/lib/log-interaction-server'
import { generateAccountSKU } from '@/lib/generateAccountSKU'
import { cleanPhone10, trackLeadAttribution } from '@/lib/lead-tracker'
import { resolveLedgerWorkerRole } from '@/lib/accountRoleResolver'

export const dynamic = 'force-dynamic'

// Helper to build robust search conditions across account fields
function buildAccountSearchConditions(search) {
    if (!search) return null;
    const cleanSearch = search.replace(/[(),]/g, ' ').trim();
    if (!cleanSearch) return null;

    const digits = cleanSearch.replace(/\D/g, '');
    const last10 = digits.length >= 10 ? digits.slice(-10) : digits;

    const conditions = new Set();
    conditions.add(`name.ilike.%${cleanSearch}%`);
    conditions.add(`sku.ilike.%${cleanSearch}%`);
    conditions.add(`email.ilike.%${cleanSearch}%`);
    conditions.add(`contact_person.ilike.%${cleanSearch}%`);
    conditions.add(`mobile.ilike.%${cleanSearch}%`);
    conditions.add(`phone.ilike.%${cleanSearch}%`);
    conditions.add(`alternate_mobile.ilike.%${cleanSearch}%`);

    if (digits.length >= 3) {
        conditions.add(`mobile.ilike.%${digits}%`);
        conditions.add(`phone.ilike.%${digits}%`);
        conditions.add(`alternate_mobile.ilike.%${digits}%`);
    }
    if (last10 && last10.length >= 6) {
        conditions.add(`mobile.ilike.%${last10}%`);
        conditions.add(`phone.ilike.%${last10}%`);
        conditions.add(`alternate_mobile.ilike.%${last10}%`);
    }

    return Array.from(conditions).join(',');
}

async function fetchAllRows(queryBuilder, limit = null) {
    if (limit) {
        const { data, error } = await queryBuilder.limit(limit);
        if (error) throw error;
        return data || [];
    }

    const CHUNK_SIZE = 1000;
    let allData = [];
    let page = 0;
    let keepFetching = true;

    while (keepFetching) {
        const from = page * CHUNK_SIZE;
        const to = from + CHUNK_SIZE - 1;
        const { data, error } = await queryBuilder.range(from, to);
        if (error) throw error;
        if (data && data.length > 0) {
            allData.push(...data);
            if (data.length < CHUNK_SIZE) {
                keepFetching = false;
            } else {
                page++;
            }
        } else {
            keepFetching = false;
        }
    }
    return allData;
}

function applyAccountTypeFilter(query, type) {
    if (!type || type === 'all') return query;
    if (type === 'customer') {
        return query.or('type.eq.customer,under.ilike.%customer%,under.ilike.%debtor%');
    } else if (type === 'sales' || type === 'sales_party') {
        return query.or('type.eq.customer,under.ilike.%customer%,under.ilike.%debtor%,type.eq.cash,under.ilike.%cash%,type.eq.bank,under.ilike.%bank%');
    } else if (type === 'supplier' || type === 'vendor') {
        return query.or('type.eq.supplier,type.eq.vendor,under.ilike.%supplier%,under.ilike.%vendor%,under.ilike.%creditor%,type.eq.technician,under.ilike.%technician%,type.eq.service_partner,under.ilike.%service-partner%');
    } else if (type === 'purchase' || type === 'purchase_party') {
        return query.or('type.eq.supplier,type.eq.vendor,under.ilike.%supplier%,under.ilike.%vendor%,under.ilike.%creditor%,type.eq.technician,under.ilike.%technician%,type.eq.service_partner,under.ilike.%service-partner%,type.eq.cash,under.ilike.%cash%,type.eq.bank,under.ilike.%bank%');
    } else if (type === 'service_partner') {
        return query.or('type.eq.service_partner,under.ilike.%service-partner%,under.ilike.%service partner%');
    } else if (type === 'technician') {
        return query.or('type.eq.technician,under.ilike.%technician%,under.ilike.%creditor%');
    } else if (type === 'payment_method') {
        return query.or('type.eq.bank,type.eq.cash,under.ilike.%bank%,under.ilike.%cash%');
    } else if (type === 'payment' || type === 'payment_party') {
        return query.or('type.eq.supplier,type.eq.vendor,under.ilike.%supplier%,under.ilike.%vendor%,under.ilike.%creditor%,type.eq.technician,under.ilike.%technician%,type.eq.service_partner,under.ilike.%service-partner%,type.eq.expense,under.ilike.%expense%,type.eq.equity,under.ilike.%drawings%,under.ilike.%capital%,type.eq.liability,type.eq.liabilities,under.ilike.%liability%,under.ilike.%tax%,type.eq.customer,under.ilike.%customer%');
    } else if (type === 'receipt' || type === 'receipt_party') {
        return query.or('type.eq.customer,under.ilike.%customer%,under.ilike.%debtor%,type.eq.supplier,under.ilike.%supplier%,under.ilike.%creditor%,type.eq.income,under.ilike.%income%,type.eq.equity,under.ilike.%capital%,under.ilike.%drawings%,type.eq.liability,under.ilike.%liability%');
    } else if (type === 'expense') {
        return query.or('type.eq.expense,under.ilike.%expense%');
    } else if (type === 'equity' || type === 'drawings') {
        return query.or('type.eq.equity,under.ilike.%drawings%,under.ilike.%capital%');
    }
    return query.eq('type', type);
}

// GET - Fetch all accounts
export async function GET(request) {
    try {
        const supabase = createServerSupabase()
        const { searchParams } = new URL(request.url)
        const type = searchParams.get('type')
        const id = searchParams.get('id')
        const search = (searchParams.get('search') || '').trim()
        const limitParam = searchParams.get('limit')
        const limit = limitParam ? parseInt(limitParam, 10) : (search ? 500 : null)

        if (id) {
            const { data, error } = await supabase
                .from('accounts')
                .select('*, customers:customers(password_hash, image_url)')
                .eq('id', id)
                .single()
            if (error) throw error
            
            if (data.customers && data.customers[0]) {
                data.accountImage = data.customers[0].image_url;
                data.is_claimed = !!data.customers[0].password_hash;
            }
            delete data.customers;
            
            return NextResponse.json({ success: true, data })
        }

        // ── Fast dropdown path: scalar fields needed for autocomplete & voucher forms ──
        const purpose = searchParams.get('purpose');
        if (purpose === 'dropdown') {
            let dropdownQuery = supabase
                .from('accounts')
                .select('id, name, mobile, phone, alternate_mobile, email, sku, type, under, gstin, state_name, gst_applicable, tax_rate, closing_balance')
                .neq('status', 'archived')
                .order('name', { ascending: true });

            dropdownQuery = applyAccountTypeFilter(dropdownQuery, type);

            if (search) {
                const sCond = buildAccountSearchConditions(search);
                if (sCond) {
                    dropdownQuery = dropdownQuery.or(sCond);
                }
            }

            const dropData = await fetchAllRows(dropdownQuery, limit);
            return NextResponse.json({ success: true, data: dropData });
        }

        let query = supabase
            .from('accounts')
            .select('*, jobs:jobs(count), customers:customers(password_hash, image_url)')
            .order('name', { ascending: true });

        query = applyAccountTypeFilter(query, type);

        const includeArchived = searchParams.get('include_archived') === '1' || searchParams.get('include_archived') === 'true';
        if (!includeArchived) {
            query = query.neq('status', 'archived');
        }

        if (search) {
            const sCond = buildAccountSearchConditions(search);
            if (sCond) {
                query = query.or(sCond);
            }
        }

        const data = await fetchAllRows(query, limit);

        const enrichedData = data.map(account => {
            const customerData = account.customers && account.customers[0];
            const isOrganicCustomer = !!customerData?.password_hash;
            const strictSource = isOrganicCustomer ? 'Customer Signup' : 'Admin';

            // Keep the raw acquisition source intact for marketing purposes, but decouple it from the Created By metric
            const acqSource = account.acquisition_source || account.source || '';

            // Don't leak the password hash to the frontend
            delete account.customers;

            return {
                ...account,
                accountImage: customerData?.image_url || null,
                jobs_done: account.jobs?.[0]?.count || 0,
                jobs: undefined, // Clean up the raw relational object before sending to client
                acquisition_source: acqSource,
                source: strictSource,
                is_claimed: isOrganicCustomer
            };
        });

        return NextResponse.json({ success: true, data: enrichedData }, {
            headers: {
                'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
                'Pragma': 'no-cache',
                'Expires': '0',
            }
        })
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }
}

// List of allowed database columns in the accounts table
const ALLOWED_COLUMNS = [
    'id', 'name', 'type', 'under', 'gstin', 'address', 'opening_balance', 'closing_balance',
    'active', 'created_at', 'updated_at', 'sku', 'alias', 'contact_person', 'mobile', 'alternate_mobile',
    'email', 'mailing_name', 'mailing_address', 'billing_address', 'shipping_address',
    'pan', 'state_name', 'country', 'credit_limit', 'credit_period', 'bank_name',
    'account_number', 'ifsc_code', 'branch', 'tax_rate', 'acquisition_source',
    'referred_by', 'properties', 'as_on_date', 'balance_type', 'asset_category',
    'purchase_date', 'purchase_value', 'depreciation_method', 'depreciation_rate',
    'useful_life', 'status', 'micr_code', 'account_type', 'enable_cheque_printing',
    'rounding_method', 'currency', 'gst_applicable'
];

// POST - Create new account
export async function POST(request) {
    try {
        const supabase = createServerSupabase()
        const body = await request.json()

        // Normalize mobile phone number to raw 10 digits
        if (body.mobile) {
            body.mobile = body.mobile.replace(/\D/g, '').slice(-10);
        }
        if (body.alternate_mobile) {
            body.alternate_mobile = body.alternate_mobile.replace(/\D/g, '').slice(-10);
        }

        const isCustomer = body.type === 'customer' ||
            (body.under_name || '').toLowerCase().includes('customer') ||
            (body.under_name || '').toLowerCase().includes('debtor');

        // ── Parallel duplicate checks (name + mobile + customer phone) ───────────
        const trimmedName = body.name ? body.name.trim() : '';
        const [nameCheckRes, accMobileCheckRes, custPhoneCheckRes] = await Promise.all([
            trimmedName
                ? supabase.from('accounts').select('id, name').ilike('name', trimmedName).limit(1)
                : Promise.resolve({ data: null }),
            isCustomer && body.mobile
                ? supabase.from('accounts').select('id, name').eq('mobile', body.mobile).neq('status', 'archived').limit(1)
                : Promise.resolve({ data: null }),
            isCustomer && body.mobile
                ? supabase.from('customers').select('id, full_name, name, ledger_id').or(`phone.eq.${body.mobile},phone.eq.+91${body.mobile}`).limit(5)
                : Promise.resolve({ data: null }),
        ]);

        if (nameCheckRes?.data?.[0]) {
            return NextResponse.json({
                success: false,
                error: `An account/ledger with the name "${trimmedName}" already exists. Please choose a unique name.`
            }, { status: 409 });
        }

        if (accMobileCheckRes?.data?.[0]) {
            return NextResponse.json({
                success: false,
                error: `An account with mobile number ${body.mobile} already exists ("${accMobileCheckRes.data[0].name}"). Please use the existing account.`
            }, { status: 409 });
        }

        let adoptCustomerId = null;
        const existingCustomersByPhone = custPhoneCheckRes?.data;
        if (existingCustomersByPhone?.length > 0) {
            const linkedLedgerIds = [...new Set(existingCustomersByPhone.map(c => c.ledger_id).filter(Boolean))];
            let activeLedgerMap = new Map();
            if (linkedLedgerIds.length > 0) {
                const { data: linkedAccounts } = await supabase
                    .from('accounts')
                    .select('id, name, status')
                    .in('id', linkedLedgerIds);
                for (const acc of linkedAccounts || []) {
                    if (acc.status !== 'archived') {
                        activeLedgerMap.set(acc.id, acc);
                    }
                }
            }

            const blockingCustomer = existingCustomersByPhone.find(
                c => c.ledger_id && activeLedgerMap.has(c.ledger_id)
            );

            if (blockingCustomer) {
                const linkedAcc = activeLedgerMap.get(blockingCustomer.ledger_id);
                return NextResponse.json({
                    success: false,
                    error: `A customer with mobile number ${body.mobile} already exists (${linkedAcc?.name || blockingCustomer.name || blockingCustomer.full_name || 'Unknown'}). Please use the existing account.`
                }, { status: 409 });
            }

            // Adopt the unlinked/archived customer row in place
            adoptCustomerId = existingCustomersByPhone[0].id;
        }

        // ── Generate SKU & resolve worker role in parallel ──────────────────────
        const [generatedSku, workerRole] = await Promise.all([
            !body.sku || body.sku === ''
                ? generateAccountSKU(body.type || '', body.under || '')
                : Promise.resolve(body.sku),
            isCustomer
                ? Promise.resolve(null)
                : resolveLedgerWorkerRole(supabase, {
                    type: body.type,
                    under: body.under,
                    under_name: body.under_name
                }),
        ]);
        body.sku = generatedSku;

        // ── Clean payload to only include actual DB schema columns ──────────────
        const cleanBody = {};
        for (const key of ALLOWED_COLUMNS) {
            if (body[key] !== undefined) {
                if ((key === 'purchase_date' || key === 'as_on_date') && body[key] === '') {
                    cleanBody[key] = null;
                } else {
                    cleanBody[key] = body[key];
                }
            }
        }

        const { data, error } = await supabase
            .from('accounts')
            .insert([cleanBody])
            .select()
            .single()

        if (error) throw error

        const isTechnician = !isCustomer && Boolean(workerRole);
        const imageUrl = body.image_url || body.accountImage || null;
        const postInsertTasks = [];

        if (isCustomer) {
            const formattedAddress = body.mailing_address
                ? (typeof body.mailing_address === 'string' ? { text: body.mailing_address } : body.mailing_address)
                : {};
            const customerSyncPayload = {
                name: body.name,
                full_name: body.name,
                phone: body.mobile || '',
                alternate_mobile: body.alternate_mobile || '',
                email: body.email || '',
                gstin: body.gstin || '',
                address: formattedAddress,
                properties: body.properties || [],
                ...(imageUrl ? { image_url: imageUrl } : {}),
                ledger_id: data.id
            };

            postInsertTasks.push((async () => {
                const { error: customerError } = adoptCustomerId
                    ? await supabase
                        .from('customers')
                        .update({
                            ...customerSyncPayload,
                            profile_complete: true,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', adoptCustomerId)
                    : await supabase
                        .from('customers')
                        .upsert(customerSyncPayload, { onConflict: 'ledger_id' });
                if (customerError) throw customerError;
            })());

            const resolvedSource = body.acquisition_source || body.acquisitionSource || '';
            const hasChannel = body.leadChannel === 'call' || body.leadChannel === 'whatsapp';
            const rawPhone = cleanPhone10(body.mobile);
            if (rawPhone) {
                const conversionType = hasChannel
                    ? (body.leadChannel === 'whatsapp' ? 'manual_whatsapp' : 'manual_call')
                    : 'manual_account';
                const leadNotes = body.mailing_address || body.customerDescription || 'Logged automatically during account creation.';
                const referrerName = body.referred_by || body.referredBy || null;
                const tipAmount = parseFloat(body.tip_amount || body.tipAmount || '0');
                const campaignCategory = body.campaign_category || body.campaignCategory || null;

                postInsertTasks.push(
                    trackLeadAttribution(supabase, {
                        phone: rawPhone,
                        conversion_type: conversionType,
                        name: body.name,
                        status: 'converted',
                        notes: leadNotes,
                        lead_source: resolvedSource || 'direct',
                        referrer_name: referrerName,
                        tip_amount: tipAmount,
                        campaign_category: campaignCategory,
                        first_contact_at: body.leadArrivalDate ? new Date(`${body.leadArrivalDate}T12:00:00Z`).toISOString() : new Date().toISOString()
                    }).catch(leadError => {
                        console.error('[accounts POST] Lead tracking failed:', leadError.message);
                    })
                );
            }
        } else if (isTechnician) {
            postInsertTasks.push((async () => {
                const techPayload = {
                    name: body.name,
                    phone: body.mobile || '',
                    email: body.email || '',
                    ledger_id: data.id,
                    app_access: workerRole || 'technician',
                    status: 'available'
                };
                let { error: techError } = await supabase.from('technicians').upsert(techPayload, { onConflict: 'ledger_id' });
                if (techError && String(techError.message || '').includes('app_access')) {
                    const { app_access: _omit, ...fallback } = techPayload;
                    ({ error: techError } = await supabase.from('technicians').upsert(fallback, { onConflict: 'ledger_id' }));
                }
                if (techError) throw techError;
            })());
        }

        // ── Batch Native Property Insertion ────────────────────────────────────
        if (Array.isArray(body.properties) && body.properties.length > 0) {
            const propPayloads = body.properties
                .filter(p => Boolean(p.address?.trim()))
                .map(p => {
                    const lat = p.latitude ?? p.lat ?? null;
                    const lng = p.longitude ?? p.lng ?? null;
                    return {
                        address: p.address.trim(),
                        flat_number: p.flat_number?.trim() || null,
                        building_name: p.building_name?.trim() || null,
                        locality: p.locality || '',
                        city: p.city || 'Mumbai',
                        pincode: p.pincode || '',
                        property_type: p.property_type || 'residential',
                        latitude: lat !== '' && lat !== undefined ? lat : null,
                        longitude: lng !== '' && lng !== undefined ? lng : null,
                        created_by: 'Admin'
                    };
                });

            if (propPayloads.length > 0) {
                postInsertTasks.push((async () => {
                    const { data: insertedProps, error: propInsertErr } = await supabase
                        .from('properties')
                        .insert(propPayloads)
                        .select('id');

                    if (propInsertErr) {
                        console.error('[accounts POST] Property insert failed:', propInsertErr.message);
                        return;
                    }

                    if (insertedProps && insertedProps.length > 0) {
                        const nowIso = new Date().toISOString();
                        await supabase.from('customer_properties').insert(
                            insertedProps.map(np => ({
                                property_id: np.id,
                                account_id: data.id,
                                linked_at: nowIso,
                                is_active: true
                            }))
                        );
                    }
                })());
            }
        }

        // ── Rich creation log ──────────────────────────────────────────────────
        const creationDetails = [
            `SKU: ${data.sku}`,
            `Type: ${body.type || 'N/A'}`,
            body.mobile   ? `Phone: ${body.mobile}`   : null,
            body.email    ? `Email: ${body.email}`     : null,
            body.gstin    ? `GSTIN: ${body.gstin}`     : null,
            body.status   ? `Status: ${body.status}`   : null,
        ].filter(Boolean).join(' · ');

        postInsertTasks.push(
            logInteractionServer({
                type: 'account-created',
                category: 'account',
                customerId: data.id,
                customerName: data.name,
                performedByName: 'Admin',
                description: `Account created — ${data.name} · ${creationDetails}`,
                source: 'Admin App'
            })
        );

        await Promise.all(postInsertTasks);

        const responsePayload = {
            ...data,
            accountImage: imageUrl || null,
            jobs_done: 0,
            acquisition_source: data.acquisition_source || '',
            source: 'Admin',
            is_claimed: false,
        };

        return NextResponse.json({ success: true, data: responsePayload }, {
            headers: {
                'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
                'Pragma': 'no-cache',
                'Expires': '0',
            }
        })
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }
}

// PUT - Update account
export async function PUT(request) {
    try {
        const supabase = createServerSupabase()
        const body = await request.json()
        const { id, ...updates } = body

        // Normalize mobile phone number to raw 10 digits
        if (updates.mobile) {
            updates.mobile = updates.mobile.replace(/\D/g, '').slice(-10);
        }
        if (updates.alternate_mobile) {
            updates.alternate_mobile = updates.alternate_mobile.replace(/\D/g, '').slice(-10);
        }

        // Fetch duplicate name check + current state BEFORE updating in parallel
        const trimmedName = updates.name ? updates.name.trim() : '';
        const [nameCheckRes, beforeRes] = await Promise.all([
            trimmedName
                ? supabase.from('accounts').select('id, name').ilike('name', trimmedName).neq('id', id).limit(1)
                : Promise.resolve({ data: null }),
            supabase.from('accounts').select('*').eq('id', id).single(),
        ]);

        if (nameCheckRes?.data?.[0]) {
            return NextResponse.json({
                success: false,
                error: `Another account/ledger with the name "${trimmedName}" already exists. Please choose a unique name.`
            }, { status: 409 });
        }

        const before = beforeRes?.data;

        // ── Prevent Duplicate Mobile Numbers on Update ──────────────────────────
        const isCustomerAcc = (before?.type === 'customer' || updates.type === 'customer') ||
            ((before?.under || '').toLowerCase().includes('customer')) ||
            ((before?.under || '').toLowerCase().includes('debtor'));

        if (isCustomerAcc && updates.mobile && updates.mobile !== before?.mobile) {
            const { data: existingAccountsByMobile } = await supabase
                .from('accounts')
                .select('id, name')
                .eq('mobile', updates.mobile)
                .neq('id', id)
                .neq('status', 'archived')
                .limit(1);

            const existingAccount = existingAccountsByMobile?.[0];
            if (existingAccount) {
                return NextResponse.json({
                    success: false,
                    error: `An account with mobile number ${updates.mobile} already exists ("${existingAccount.name}").`
                }, { status: 409 });
            }
        }

        // ── Clean updates to only include actual DB schema columns ──────────────
        const cleanUpdates = {};
        for (const key of ALLOWED_COLUMNS) {
            if (updates[key] !== undefined) {
                if ((key === 'purchase_date' || key === 'as_on_date') && updates[key] === '') {
                    cleanUpdates[key] = null;
                } else {
                    cleanUpdates[key] = updates[key];
                }
            }
        }

        // Auto-sync type if under was updated
        if (cleanUpdates.under && (!updates.type || updates.type === before?.type)) {
            const u = cleanUpdates.under.toLowerCase();
            if (u === 'bank-accounts' || u.includes('bank')) cleanUpdates.type = 'bank';
            else if (u === 'cash-in-hand' || u.includes('cash')) cleanUpdates.type = 'cash';
            else if (u.includes('customer') || u.includes('debtor')) cleanUpdates.type = 'customer';
            else if (u.includes('service-partner') || u.includes('service partner') || u.includes('service_partner')) cleanUpdates.type = 'service_partner';
            else if (u.includes('technician')) cleanUpdates.type = 'technician';
            else if (u.includes('supplier') || u.includes('vendor') || u.includes('creditor')) cleanUpdates.type = 'vendor';
            else if (u.includes('expense')) cleanUpdates.type = 'expense';
            else if (u.includes('income') || u.includes('sales')) cleanUpdates.type = 'income';
        }

        const { data, error } = await supabase
            .from('accounts')
            .update(cleanUpdates)
            .eq('id', id)
            .select()
            .single()

        if (error) throw error

        // Sync with customers/technicians tables
        const isCustomer = (updates.type === 'customer' || data.type === 'customer') ||
            ((updates.under_name || data.under_name || '').toLowerCase().includes('customer')) ||
            ((updates.under_name || data.under_name || '').toLowerCase().includes('debtor'));

        const workerRole = isCustomer ? null : await resolveLedgerWorkerRole(supabase, {
            type: updates.type || data.type,
            under: updates.under || data.under,
            under_name: updates.under_name || data.under_name,
        });
        const isTechnician = Boolean(workerRole);

        const postUpdateTasks = [];

        if (isCustomer) {
            const rawAddress = updates.mailing_address !== undefined ? updates.mailing_address : data.mailing_address;
            const formattedAddress = rawAddress
                ? (typeof rawAddress === 'string' ? { text: rawAddress } : rawAddress)
                : {};
            const hasImageUpdate = updates.image_url !== undefined || updates.accountImage !== undefined;
            const resolvedImage = updates.image_url !== undefined ? updates.image_url : updates.accountImage;

            postUpdateTasks.push((async () => {
                const { error: customerError } = await supabase.from('customers').upsert({
                    name: updates.name || data.name,
                    phone: updates.mobile || data.mobile,
                    alternate_mobile: updates.alternate_mobile !== undefined ? updates.alternate_mobile : data.alternate_mobile,
                    email: updates.email || data.email,
                    gstin: updates.gstin || data.gstin,
                    address: formattedAddress,
                    properties: updates.properties || data.properties,
                    ...(hasImageUpdate ? { image_url: resolvedImage || null } : {}),
                    ledger_id: id
                }, { onConflict: 'ledger_id' });
                if (customerError) throw customerError;
            })());

            // Sync updated name directly to all existing jobs for real-time consistency
            if (updates.name) {
                const newCustomerName = updates.name || data.name;
                postUpdateTasks.push((async () => {
                    try {
                        const { data: authCustomers } = await supabase.from('customers').select('id').eq('ledger_id', id);
                        const allCustomerIds = [id, ...(authCustomers || []).map(c => c.id)];
                        await supabase.from('jobs').update({ customer_name: newCustomerName }).in('customer_id', allCustomerIds);
                    } catch (jobSyncErr) {
                        console.error('[accounts PUT] Failed to sync customer name to jobs:', jobSyncErr.message);
                    }
                })());
            }

            // Sync/update lead attribution on customer update
            const resolvedSource = updates.acquisition_source || data.acquisition_source || '';
            const rawPhone = cleanPhone10(updates.mobile || data.mobile);
            if (rawPhone) {
                postUpdateTasks.push(
                    trackLeadAttribution(supabase, {
                        phone: rawPhone,
                        name: updates.name || data.name,
                        conversion_type: 'manual_account',
                        status: 'converted',
                        notes: 'Updated during customer account edit.',
                        lead_source: resolvedSource || 'direct',
                        ...(updates.referred_by || updates.referredBy ? { referrer_name: updates.referred_by || updates.referredBy } : {}),
                        ...(updates.tip_amount !== undefined || updates.tipAmount !== undefined ? { tip_amount: parseFloat(updates.tip_amount || updates.tipAmount || 0) } : {}),
                        ...(updates.campaign_category || updates.campaignCategory ? { campaign_category: updates.campaign_category || updates.campaignCategory } : {}),
                        ...(updates.leadArrivalDate ? { first_contact_at: new Date(`${updates.leadArrivalDate}T12:00:00Z`).toISOString() } : {})
                    }).catch(leadError => {
                        console.error('[accounts PUT] Lead tracking failed:', leadError.message);
                    })
                );
            }
        } else if (isTechnician) {
            postUpdateTasks.push((async () => {
                const techPayload = {
                    name: updates.name || data.name,
                    phone: updates.mobile || data.mobile,
                    email: updates.email || data.email,
                    ledger_id: id,
                    app_access: workerRole || 'technician',
                    status: 'available'
                };
                let { error: techError } = await supabase.from('technicians').upsert(techPayload, { onConflict: 'ledger_id' });
                if (techError && String(techError.message || '').includes('app_access')) {
                    const { app_access: _omit, ...fallback } = techPayload;
                    ({ error: techError } = await supabase.from('technicians').upsert(fallback, { onConflict: 'ledger_id' }));
                }
                if (techError) throw techError;
            })());
        }

        // ── Build a per-field diff log ─────────────────────────────────────
        const TRACKED_FIELDS = {
            name:            'Name',
            mobile:          'Phone',
            email:           'Email',
            status:          'Status',
            type:            'Type',
            gstin:           'GSTIN',
            pan:             'PAN',
            credit_limit:    'Credit Limit',
            credit_period:   'Credit Period',
            opening_balance: 'Opening Balance',
            balance_type:    'Balance Type',
            under:           'Group',
            mailing_address: 'Address',
        };

        const changed = [];
        if (before) {
            Object.entries(TRACKED_FIELDS).forEach(([field, label]) => {
                const oldVal = before[field];
                const newVal = updates[field];
                if (newVal !== undefined) {
                    const oldStr = typeof oldVal === 'object' ? JSON.stringify(oldVal) : String(oldVal ?? '');
                    const newStr = typeof newVal === 'object' ? JSON.stringify(newVal) : String(newVal ?? '');
                    if (oldStr !== newStr) {
                        changed.push(`${label}: "${oldStr}" → "${newStr}"`);
                    }
                }
            });
        }

        const diffSummary = changed.length > 0
            ? `Changed: ${changed.join(' | ')}`
            : 'No tracked fields changed (internal fields updated)';

        postUpdateTasks.push(
            logInteractionServer({
                type: 'account-edited',
                category: 'account',
                customerId: id,
                customerName: data.name,
                performedByName: 'Admin',
                description: `Account edited — ${data.name} (${data.sku || ''}) · ${diffSummary}`,
                source: 'Admin App'
            })
        );

        await Promise.all(postUpdateTasks);

        return NextResponse.json({ success: true, data }, {
            headers: {
                'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
                'Pragma': 'no-cache',
                'Expires': '0',
            }
        })
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }
}

// DELETE - Delete account
export async function DELETE(request) {
    try {
        const supabase = createServerSupabase()
        const { searchParams } = new URL(request.url)
        const id = searchParams.get('id')

        if (!id) {
            return NextResponse.json({ success: false, error: 'Account ID is required' }, { status: 400 })
        }

        // Check ALL dependencies in parallel
        const [
            technicianRows,
            jobRows,
            salesRows,
            purchaseRows,
            quotationRows,
            receiptRows,
            paymentRows,
        ] = await Promise.all([
            supabase.from('technicians').select('id, name').eq('ledger_id', id),
            supabase.from('jobs').select('id, job_number').eq('customer_id', id).limit(5),
            supabase.from('sales_invoices').select('id, invoice_number').eq('account_id', id).limit(5),
            supabase.from('purchase_invoices').select('id, invoice_number').eq('account_id', id).limit(5),
            supabase.from('quotations').select('id, quote_number').eq('account_id', id).limit(5),
            supabase.from('receipt_vouchers').select('id, receipt_number').eq('account_id', id).limit(5),
            supabase.from('payment_vouchers').select('id, payment_number').eq('account_id', id).limit(5),
        ])

        // Build a clear dependency list
        const blocking = []

        if (technicianRows.data?.length > 0) {
            blocking.push({
                type: 'Technician Profile',
                records: technicianRows.data.map(r => r.name),
            })
        }
        if (jobRows.data?.length > 0) {
            blocking.push({
                type: 'Jobs',
                records: jobRows.data.map(r => r.job_number || r.id),
            })
        }
        if (salesRows.data?.length > 0) {
            blocking.push({
                type: 'Sales Invoices',
                records: salesRows.data.map(r => r.invoice_number || r.id),
                action: 'Delete or reassign these sales invoices under Accounts → Sales tab first.'
            })
        }
        if (purchaseRows.data?.length > 0) {
            blocking.push({
                type: 'Purchase Invoices',
                records: purchaseRows.data.map(r => r.invoice_number || r.id),
                action: 'Delete or reassign these purchase invoices under Accounts → Purchases tab first.'
            })
        }
        if (quotationRows.data?.length > 0) {
            blocking.push({
                type: 'Quotations',
                records: quotationRows.data.map(r => r.quote_number || r.id),
                action: 'Delete or reassign these quotations under Accounts → Quotations tab first.'
            })
        }
        if (receiptRows.data?.length > 0) {
            blocking.push({
                type: 'Receipt Vouchers',
                records: receiptRows.data.map(r => r.receipt_number || r.id),
                action: 'Delete these receipts under Accounts → Receipts tab first.'
            })
        }
        if (paymentRows.data?.length > 0) {
            blocking.push({
                type: 'Payment Vouchers',
                records: paymentRows.data.map(r => r.payment_number || r.id),
                action: 'Delete these payments under Accounts → Payments tab first.'
            })
        }

        if (blocking.length > 0) {
            const summary = blocking
                .map(b => `${b.records.length} ${b.type}`)
                .join(', ')

            return NextResponse.json({
                success: false,
                error: `Cannot delete — this account has active dependencies: ${summary}`,
                blocking,
            }, { status: 400 })
        }

        // No dependencies — safe to delete. Capture account details BEFORE deletion.
        const { data: accountToDelete } = await supabase
            .from('accounts')
            .select('name, sku, mobile, type, email')
            .eq('id', id)
            .single()

        // ── Log deletion BEFORE removing the record ────────────────────────
        logInteractionServer({
            type: 'account-deleted',
            category: 'account',
            customerId: id,
            customerName: accountToDelete?.name || id,
            performedByName: 'Admin',
            description: `Account deleted — ${accountToDelete?.name || 'Unknown'} (SKU: ${accountToDelete?.sku || 'N/A'}, Type: ${accountToDelete?.type || 'N/A'}${accountToDelete?.mobile ? `, Phone: ${accountToDelete.mobile}` : ''})`,
            source: 'Admin App'
        });

        const { error } = await supabase
            .from('accounts')
            .delete()
            .eq('id', id)

        if (error) throw error

        // If this was a customer account, also remove from the customers table
        // so the phone number is freed up for future signups
        if (accountToDelete?.type === 'customer' && accountToDelete?.mobile) {
            const mobile = accountToDelete.mobile.replace(/\D/g, '').slice(-10)
            await supabase
                .from('customers')
                .delete()
                .or(`phone.eq.${mobile},phone.eq.+91${mobile}`)
        }

        return NextResponse.json({ success: true })
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }
}

