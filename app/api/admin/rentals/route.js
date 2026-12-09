import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'
import { logInteractionServer } from '@/lib/log-interaction-server'
import { fireNotification } from '@/lib/fire-notification'

export const dynamic = 'force-dynamic';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url)
        const type = searchParams.get('type') // plans, active
        const customerId = searchParams.get('customer_id')
        const status = searchParams.get('status')

        if (type === 'plans') {
            const { data, error } = await supabase
                .from('rental_plans')
                .select('*')
                .eq('is_active', true)
                .order('product_name')
            if (error) throw error
            return NextResponse.json({ success: true, data })
        } else if (type === 'active') {
            let query = supabase
                .from('active_rentals')
                .select('*, rental_plans(product_name), jobs(id, job_number, description, status, priority, scheduled_date, scheduled_time, technician_name, created_at)')  // only join rental_plans (has FK) and jobs
                .order('created_at', { ascending: false })

            const rentalId = searchParams.get('id')
            if (rentalId) query = query.eq('id', rentalId)
            if (customerId) {
                let lookupIds = [customerId];
                const { data: authCustomers } = await supabase.from('customers').select('id').eq('ledger_id', customerId);
                if (authCustomers && authCustomers.length > 0) {
                    lookupIds = [...lookupIds, ...authCustomers.map(c => c.id)];
                }
                query = query.in('customer_id', lookupIds);
            }
            if (status) query = query.eq('status', status)

            const includeArchived = searchParams.get('include_archived') === '1' || searchParams.get('include_archived') === 'true';
            if (!includeArchived) query = query.neq('status', 'archived');

            const excludeTerminated = searchParams.get('exclude_terminated') === '1' || searchParams.get('exclude_terminated') === 'true';
            if (excludeTerminated) query = query.neq('status', 'terminated').neq('status', 'cancelled');

            const { data, error } = await query
            if (error) throw error

            // Enrich with account name if customer_id exists
            if (data && data.length > 0) {
                const customerIds = [...new Set(data.map(r => r.customer_id).filter(Boolean))]
                if (customerIds.length > 0) {
                    const { data: accounts } = await supabase
                        .from('accounts')
                        .select('id, name, mobile, phone, email, mailing_address')
                        .in('id', customerIds)

                    const { data: props } = await supabase
                        .from('customer_properties')
                        .select('customer_id, properties(flat_number, building_name, address, locality, city, pincode)')
                        .in('customer_id', customerIds)
                        
                    const accountMap = Object.fromEntries((accounts || []).map(a => [a.id, {...a, property: null}]))
                    
                    if (props) {
                        props.forEach(p => {
                            if (accountMap[p.customer_id] && p.properties) {
                                // Just pick the first property for display
                                if (!accountMap[p.customer_id].property) {
                                    accountMap[p.customer_id].property = p.properties;
                                }
                            }
                        })
                    }

                    // Fetch specific delivery properties
                    const deliveryIds = [...new Set(data.map(r => r.delivery_address_id).filter(Boolean))];
                    let deliveryProperties = [];
                    if (deliveryIds.length > 0) {
                        const { data: dProps } = await supabase.from('properties').select('id, flat_number, building_name, address, locality, city, pincode').in('id', deliveryIds);
                        deliveryProperties = dProps || [];
                    }

                    data.forEach(r => {
                        r.accounts = accountMap[r.customer_id] || null;
                        if (r.delivery_address_id) {
                            r.delivery_property = deliveryProperties.find(p => String(p.id) === String(r.delivery_address_id)) || null;
                        }
                    })
                }
            }

            return NextResponse.json({ success: true, data })
        } else {
            return NextResponse.json({ success: false, error: 'Invalid type' }, { status: 400 })
        }
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function resolveDeliveryAddressId(addressId, customerId, propertyObj = null) {
    if (!addressId && !propertyObj) return null;

    if (addressId && UUID_REGEX.test(addressId)) {
        return addressId;
    }

    const isInline = (typeof addressId === 'string' && addressId.startsWith('inline:')) || propertyObj?._source === 'inline';
    if (isInline || propertyObj) {
        try {
            let flat_number = propertyObj?.flat_number || '';
            let building_name = propertyObj?.building_name || '';
            let address = propertyObj?.address || '';
            let locality = propertyObj?.locality || '';
            let pincode = propertyObj?.pincode || '';

            if (typeof addressId === 'string' && addressId.startsWith('inline:')) {
                const parts = addressId.slice(7).split('|');
                flat_number = flat_number || parts[0] || '';
                building_name = building_name || parts[1] || '';
                address = address || parts[2] || '';
                locality = locality || parts[3] || '';
                pincode = pincode || parts[4] || '';
            }

            flat_number = (flat_number || '').trim();
            building_name = (building_name || '').trim();
            address = (address || '').trim();
            locality = (locality || '').trim();
            pincode = (pincode || '').trim();

            if (!address && !building_name && !locality) {
                return null;
            }

            // Check if this property already exists in the properties table
            let query = supabase.from('properties').select('id');
            if (pincode) query = query.eq('pincode', pincode);
            if (flat_number) query = query.eq('flat_number', flat_number);
            if (building_name) query = query.ilike('building_name', `%${building_name}%`);

            const { data: existing } = await query.limit(1);
            if (existing && existing.length > 0) {
                return existing[0].id;
            }

            // Create new property in properties table
            const { data: newProp, error: propErr } = await supabase
                .from('properties')
                .insert({
                    flat_number: flat_number || null,
                    building_name: building_name || null,
                    address: address || locality || building_name || 'Mumbai',
                    locality: locality || null,
                    city: 'Mumbai',
                    pincode: pincode || null,
                    property_type: 'residential',
                    created_by: 'Rental Setup',
                })
                .select('id')
                .single();

            if (!propErr && newProp?.id) {
                if (customerId && UUID_REGEX.test(customerId)) {
                    await supabase.from('customer_properties').insert({
                        account_id: customerId,
                        property_id: newProp.id,
                        linked_at: new Date().toISOString(),
                        is_active: true
                    }).then(() => {}).catch(() => {});
                }
                return newProp.id;
            }
        } catch (err) {
            console.warn('[rentals/resolveDeliveryAddressId] Failed to resolve inline address:', err.message);
        }
    }

    return null;
}

// POST - Create or manage rentals/plans
export async function POST(request) {
    try {
        const { searchParams } = new URL(request.url)
        const type = searchParams.get('type') // plan, rental
        const body = await request.json()

        const tableName = type === 'plan' ? 'rental_plans' : 'active_rentals'

        if (type === 'rental') {
            body.delivery_address_id = await resolveDeliveryAddressId(body.delivery_address_id, body.customer_id, body.property);
            delete body.property;
        }

        const { data, error } = await supabase
            .from(tableName)
            .insert([body])
            .select()
            .single()

        if (error) throw error

        // Fire notification trigger events so the Notification Center handles delivery
        if (type === 'rental' && data) {
            const customerId = data.customer_id ? String(data.customer_id) : undefined
            let customerName = data.customer_name
            if (!customerName && customerId) {
                const { data: acc } = await supabase.from('accounts').select('name').eq('id', customerId).maybeSingle()
                customerName = acc?.name
            }
            customerName = customerName || `Customer #${data.customer_id}`
            const productName = data.product_name || `Rental #${data.id}`

            // 1. Immediately: rental contract created — notifies customer + admins + logs
            await fireNotification('rental_contract_created', {
                customer_id: customerId,
                customer_name: customerName,
                rental_id: String(data.id),
                product_name: productName,
                serial_number: data.serial_number || undefined,
                monthly_rent: data.monthly_rent,
                amount: data.monthly_rent,
                due_date: data.next_rent_due_date || undefined,
                end_date: data.end_date || undefined,
            }).catch(err => console.error('[rentals/fireNotification] rental_contract_created:', err.message))

            // Also log to interactions for the activity feed
            logInteractionServer({
                type: 'rental_contract_created',
                category: 'rental',
                jobId: String(data.id),
                customerName,
                description: `New rental contract created for ${productName} — ${customerName}`,
                metadata: { rentalId: data.id, startDate: data.start_date, endDate: data.end_date, monthlyRent: data.monthly_rent },
                source: 'Admin',
            })
        }

        return NextResponse.json({ success: true, data })
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }
}

// PUT - Update rentals/plans
export async function PUT(request) {
    try {
        const { searchParams } = new URL(request.url)
        const type = searchParams.get('type') // plan, rental
        const body = await request.json()
        const { id, ...updates } = body

        const tableName = type === 'plan' ? 'rental_plans' : 'active_rentals'

        let existingRental = null
        if (type === 'rental' && id) {
            const { data: prev } = await supabase
                .from('active_rentals')
                .select('id, status, customer_id, customer_name, product_name, serial_number, monthly_rent')
                .eq('id', id)
                .maybeSingle()
            existingRental = prev
        }

        if (type === 'rental' && updates.delivery_address_id !== undefined) {
            updates.delivery_address_id = await resolveDeliveryAddressId(updates.delivery_address_id, updates.customer_id, updates.property);
            delete updates.property;
        }

        const { data, error } = await supabase
            .from(tableName)
            .update(updates)
            .eq('id', id)
            .select()
            .single()

        if (error) throw error

        // Fire rental_terminated notification if status transitioned to terminated
        if (type === 'rental' && data && updates.status === 'terminated' && existingRental?.status !== 'terminated') {
            const customerId = data.customer_id ? String(data.customer_id) : undefined
            let customerName = data.customer_name
            if (!customerName && customerId) {
                const { data: acc } = await supabase.from('accounts').select('name').eq('id', customerId).maybeSingle()
                customerName = acc?.name
            }
            customerName = customerName || `Customer #${data.customer_id || ''}`
            const productName = data.product_name || `Rental #${data.id}`

            await fireNotification('rental_terminated', {
                customer_id: customerId,
                customer_name: customerName,
                rental_id: String(data.id),
                product_name: productName,
                serial_number: data.serial_number || undefined,
                monthly_rent: data.monthly_rent,
                amount: updates.early_termination_amount ?? data.monthly_rent,
                notes: updates.termination_reason || '',
            }).catch(err => console.error('[rentals/fireNotification] rental_terminated:', err.message))

            logInteractionServer({
                type: 'rental_terminated',
                category: 'rental',
                jobId: String(data.id),
                customerName,
                description: `Rental contract terminated for ${productName} — ${customerName}${updates.termination_reason ? ` (${updates.termination_reason})` : ''}`,
                metadata: { rentalId: data.id, terminationType: updates.termination_type, reason: updates.termination_reason },
                source: 'Admin',
            })
        }

        return NextResponse.json({ success: true, data })
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }
}

// DELETE - Terminate a rental agreement (type=rental) or deactivate a plan (type=plan)
export async function DELETE(request) {
    try {
        const { searchParams } = new URL(request.url)
        const type = searchParams.get('type') // 'rental' or 'plan'
        const id = searchParams.get('id')

        if (!id) return NextResponse.json({ success: false, error: 'id is required' }, { status: 400 })

        if (type === 'plan') {
            // Dependency check: block if active agreements use this plan
            const { data: activeLinked } = await supabase
                .from('active_rentals')
                .select('id')
                .eq('plan_id', id)
                .eq('status', 'active')
            if (activeLinked?.length > 0) {
                return NextResponse.json({
                    success: false,
                    error: `Cannot delete — ${activeLinked.length} active rental agreement(s) still use this plan. Terminate those agreements first.`
                }, { status: 409 })
            }
            const { error } = await supabase.from('rental_plans').update({ is_active: false }).eq('id', id)
            if (error) throw error
            return NextResponse.json({ success: true })
        }

        // ── Dependency check ──────────────────────────────────────────────────
        if (type === 'rental') {
            const { data: jobDeps } = await supabase
                .from('jobs')
                .select('id, job_number')
                .eq('contract_id', id)
                .limit(5);

            if (jobDeps && jobDeps.length > 0) {
                return NextResponse.json({
                    success: false,
                    error: `Cannot delete rental — ${jobDeps.length} job(s) are dependent on it (e.g., ${jobDeps.map(j => j.job_number || j.id).join(', ')}).`,
                    blocking: [{ type: 'Jobs', records: jobDeps.map(j => j.job_number || j.id) }]
                }, { status: 400 });
            }
        }

        // Hard delete rental agreement (in case of mistakes)
        const { error } = await supabase
            .from('active_rentals')
            .delete()
            .eq('id', id)
        if (error) throw error
        return NextResponse.json({ success: true })
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }
}
