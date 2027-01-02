/**
 * Shared selection projections and property enrichment helpers for `/api/admin/jobs`.
 * Keeps list responses lean while preserving all UI fields and full single-job detail.
 */

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const JOB_LIST_SELECT = `
    id, job_number, customer_id, customer_name, technician_id, technician_name,
    category, subcategory, appliance, brand, model, issue, status, priority,
    scheduled_date, scheduled_time, property, description, notes, amount,
    created_at, updated_at, source, property_id, rental_id, amc_id,
    arrived_at, on_way_at, started_at, completed_at, quotation_approved_at,
    repair_note_added_at, warranty, warranty_proof, warranty_days,
    warranty_expires_at, priority_note, is_partner_job, job_type,
    parent_job_id, settlement_status,
    customer:accounts(id, name, mobile, phone, alternate_mobile, email, sku, type, under, properties),
    technician:technicians!jobs_technician_id_fkey(id, name, phone, app_access, photo_url, is_active),
    rental:active_rentals(id, product_name, serial_number, status),
    amc:active_amcs(id, plan_name, status),
    quotations(id, quote_number, total_amount, status),
    sales_invoices(id, invoice_number, total_amount, status)
`;

export const JOB_DETAIL_SELECT = `
    *,
    customer:accounts(*),
    technician:technicians!jobs_technician_id_fkey(id, name, username, phone, is_active, photo_url, rating, app_access, partner_tier, ledger_id),
    rental:active_rentals(*),
    amc:active_amcs(*),
    quotations(id, quote_number, total_amount, status),
    sales_invoices(id, invoice_number, total_amount, status)
`;

/**
 * Enriches jobs with canonical property records from `properties` + legacy `customer.properties`.
 * Optionally trims large `customer.properties` arrays after merging when returning large lists.
 */
export async function enrichJobsWithProperties(supabase, jobs, { stripCustomerProperties = false } = {}) {
    if (!Array.isArray(jobs) || jobs.length === 0) return jobs || [];

    const propertyIds = [...new Set(
        jobs
            .map(j => j.property_id || (j.property && typeof j.property === 'object' && j.property.id))
            .filter(id => id && UUID_REGEX.test(String(id)))
    )];

    const propMap = {};
    if (propertyIds.length > 0) {
        const { data: propertiesList } = await supabase
            .from('properties')
            .select('id, flat_number, building_name, address, locality, city, pincode, property_name, latitude, longitude, location_verified_by, location_verified_at')
            .in('id', propertyIds);

        if (propertiesList && propertiesList.length > 0) {
            for (const p of propertiesList) {
                propMap[p.id] = p;
            }
        }
    }

    for (const j of jobs) {
        if (j.customer?.name) {
            j.customer_name = j.customer.name;
        }

        const propId = j.property_id || (j.property && typeof j.property === 'object' && j.property.id);
        const dbProp = propId && propMap[propId] ? propMap[propId] : null;

        const accountProps = Array.isArray(j.customer?.properties) ? j.customer.properties : [];
        let accountPropMatch = null;
        if (accountProps.length > 0) {
            if (propId) {
                accountPropMatch = accountProps.find(p => p.id && String(p.id) === String(propId));
            }
            if (!accountPropMatch && j.property && typeof j.property === 'object') {
                const bName = (j.property.building_name || '').trim().toLowerCase();
                const fNum = (j.property.flat_number || '').trim().toLowerCase();
                if (bName || fNum) {
                    accountPropMatch = accountProps.find(p => {
                        const pb = (p.building_name || '').trim().toLowerCase();
                        const pf = (p.flat_number || '').trim().toLowerCase();
                        if (bName && fNum) return pb === bName && pf === fNum;
                        if (bName) return pb === bName;
                        if (fNum) return pf === fNum;
                        return false;
                    });
                }
            }
            if (!accountPropMatch && accountProps.length === 1) {
                accountPropMatch = accountProps[0];
            }
        }

        if (dbProp || accountPropMatch || j.property) {
            const baseProp = typeof j.property === 'object' && j.property !== null ? j.property : {};
            const mergedProp = {
                ...baseProp,
                ...(accountPropMatch || {}),
                ...(dbProp || {}),
            };

            if (dbProp) {
                if (dbProp.flat_number !== undefined && dbProp.flat_number !== null) mergedProp.flat_number = dbProp.flat_number;
                if (dbProp.building_name) mergedProp.building_name = dbProp.building_name;
                if (dbProp.address) mergedProp.address = dbProp.address;
                if (dbProp.locality) mergedProp.locality = dbProp.locality;
                if (dbProp.city) mergedProp.city = dbProp.city;
                if (dbProp.pincode) mergedProp.pincode = dbProp.pincode;
                if (dbProp.latitude) mergedProp.latitude = dbProp.latitude;
                if (dbProp.longitude) mergedProp.longitude = dbProp.longitude;
            } else if (accountPropMatch) {
                if (accountPropMatch.flat_number !== undefined && accountPropMatch.flat_number !== null) mergedProp.flat_number = accountPropMatch.flat_number;
                if (accountPropMatch.building_name) mergedProp.building_name = accountPropMatch.building_name;
                if (accountPropMatch.address) mergedProp.address = accountPropMatch.address;
                if (accountPropMatch.locality) mergedProp.locality = accountPropMatch.locality;
                if (accountPropMatch.city) mergedProp.city = accountPropMatch.city;
                if (accountPropMatch.pincode) mergedProp.pincode = accountPropMatch.pincode;
                if (accountPropMatch.lat || accountPropMatch.latitude) mergedProp.latitude = accountPropMatch.lat || accountPropMatch.latitude;
                if (accountPropMatch.lng || accountPropMatch.longitude) mergedProp.longitude = accountPropMatch.lng || accountPropMatch.longitude;
            }

            // Preserve coordinate fallback from any customer property if still missing
            if (!mergedProp.latitude && !mergedProp.longitude && accountProps.length > 0) {
                const withCoords = accountProps.find(p => p.lat || p.latitude);
                if (withCoords) {
                    mergedProp.latitude = withCoords.lat || withCoords.latitude;
                    mergedProp.longitude = withCoords.lng || withCoords.longitude;
                }
            }

            mergedProp.name = accountPropMatch?.name || baseProp.name || dbProp?.property_name || 'Home';
            mergedProp.property_name = accountPropMatch?.property_name || dbProp?.property_name || mergedProp.name;
            mergedProp.latitude = mergedProp.latitude || dbProp?.latitude || accountPropMatch?.lat || accountPropMatch?.latitude || baseProp.latitude || null;
            mergedProp.longitude = mergedProp.longitude || dbProp?.longitude || accountPropMatch?.lng || accountPropMatch?.longitude || baseProp.longitude || null;
            mergedProp.location_verified_by = dbProp?.location_verified_by || baseProp.location_verified_by || null;
            mergedProp.location_verified_at = dbProp?.location_verified_at || baseProp.location_verified_at || null;

            j.property = mergedProp;
        }

        if (stripCustomerProperties && j.customer && typeof j.customer === 'object') {
            delete j.customer.properties;
        }
    }

    return jobs;
}
