import { createServerSupabase } from '@/lib/supabase-server'
import { NextResponse } from 'next/server'
import { logInteractionServer } from '@/lib/log-interaction-server'
import { generateJobNumber } from '@/lib/generateJobNumber'
import { trackLeadAttribution } from '@/lib/lead-tracker'
import { fireNotification } from '@/lib/fire-notification'

function findMatchingEnquiryByPhone(candidates = [], rawPhone) {
    return candidates.find((row) => {
        const nameDigits = String(row.customer_name || '').replace(/\D/g, '').slice(-10);
        if (nameDigits === rawPhone) return true;
        try {
            const parsed = JSON.parse(row.notes || '{}');
            const noteDigits = String(parsed?.customer?.phone || '').replace(/\D/g, '').slice(-10);
            return noteDigits === rawPhone;
        } catch {
            return false;
        }
    }) || null;
}

export async function POST(request) {
    const supabase = createServerSupabase()
    try {
        const body = await request.json()
        const {
            enquiryId = null,
            origin = 'booking_wizard',
            categoryId,
            categoryName,
            subcategoryId,
            subcategoryName,
            issueId,
            issueName,
            brand,
            brandName,
            pincode,
            locality,
            phone,
            session_id,
            name = '',
            email = '',
            address = null,
            items = null,
            totalAmount = null,
            schedule = null,
        } = body;

        if (!phone) {
            return NextResponse.json({ success: false, error: 'Phone required' }, { status: 400 })
        }

        const rawPhone = String(phone).replace(/\D/g, '').slice(-10);
        if (rawPhone.length !== 10) {
            return NextResponse.json({ success: false, error: 'Valid 10-digit phone required' }, { status: 400 });
        }

        const formattedPhone = `+91-${rawPhone.slice(0, 5)} ${rawPhone.slice(5)}`;
        const cleanName = String(name || '').trim();
        const cleanEmail = String(email || '').trim();

        const resolvedFlat = String(address?.flat_number || '').trim();
        const resolvedBuilding = String(address?.building_name || '').trim();
        const resolvedStreet = String(address?.street || '').trim();
        const resolvedLocality = String(address?.locality || locality || '').trim();
        const resolvedPincode = String(address?.pincode || address?.zip || pincode || '').trim();
        const resolvedCity = String(address?.city || (resolvedLocality || resolvedStreet || resolvedPincode ? 'Mumbai' : '')).trim();
        const resolvedApartment = [resolvedFlat, resolvedBuilding].filter(Boolean).join(', ');

        const cartItems = Array.isArray(items) && items.length > 0 ? items : null;
        const firstItem = cartItems ? cartItems[0] : null;

        const resolvedCategory = categoryName || categoryId || firstItem?.categoryName || 'Appliance Repair';
        const resolvedSubcategory = subcategoryName || subcategoryId || firstItem?.applianceType || '';
        const resolvedIssue = issueName || issueId || (cartItems
            ? cartItems.map((i) => `${i?.name || 'Service'}${Number(i?.qty) > 1 ? ` x${i.qty}` : ''}`).join(', ')
            : '');

        const parsedAmount = totalAmount !== null && totalAmount !== undefined && Number(totalAmount) > 0
            ? Number(totalAmount)
            : null;

        // Check for an existing unconverted enquiry (explicit enquiryId or recent 60m same-phone capture)
        let existingEnquiry = null;
        if (enquiryId) {
            const { data: byId } = await supabase
                .from('jobs')
                .select('id, job_number, status, source, customer_name, category, subcategory, issue, brand, amount, notes')
                .eq('id', enquiryId)
                .maybeSingle();
            if (byId && byId.status === 'new_job_request' && byId.source === 'Website Organic') {
                existingEnquiry = byId;
            }
        }

        if (!existingEnquiry) {
            const cutoffIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();
            const { data: recentCandidates } = await supabase
                .from('jobs')
                .select('id, job_number, status, source, customer_name, category, subcategory, issue, brand, amount, notes')
                .eq('status', 'new_job_request')
                .eq('source', 'Website Organic')
                .gte('created_at', cutoffIso)
                .order('created_at', { ascending: false })
                .limit(20);
            existingEnquiry = findMatchingEnquiryByPhone(recentCandidates || [], rawPhone);
        }

        let prevNotes = {};
        if (existingEnquiry?.notes) {
            try {
                prevNotes = JSON.parse(existingEnquiry.notes) || {};
            } catch {
                prevNotes = {};
            }
        }

        const prevCust = prevNotes.customer || {};
        const prevAddr = prevCust.address || {};

        const mergedAddress = {
            ...prevAddr,
            ...(resolvedFlat ? { flat_number: resolvedFlat } : {}),
            ...(resolvedBuilding ? { building_name: resolvedBuilding } : {}),
            ...(resolvedApartment ? { apartment: resolvedApartment } : {}),
            ...(resolvedStreet ? { street: resolvedStreet } : {}),
            ...(resolvedLocality ? { locality: resolvedLocality } : {}),
            ...(resolvedCity ? { city: resolvedCity } : {}),
            ...(resolvedPincode ? { pincode: resolvedPincode, zip: resolvedPincode } : {}),
        };

        // Store what we have in `notes` JSON so the Admin modal can read it cleanly:
        const bookingData = {
            ...prevNotes,
            origin: origin || prevNotes.origin || 'booking_wizard',
            categoryName: resolvedCategory || prevNotes.categoryName,
            subcategoryName: resolvedSubcategory || prevNotes.subcategoryName || '',
            issueName: resolvedIssue || prevNotes.issueName || '',
            brandName: brandName || brand || prevNotes.brandName || '',
            ...(schedule?.date || schedule?.slot ? { schedule } : {}),
            ...(cartItems ? {
                items: cartItems.map((i) => ({
                    id: i.id,
                    name: i.name || '',
                    appliance: i.categoryName || resolvedCategory,
                    applianceType: i.applianceType || '',
                    qty: Number(i.qty) || 1,
                    price: Number(i.price) || 0,
                })),
            } : {}),
            ...(parsedAmount !== null ? { estimatedTotal: parsedAmount } : {}),
            customer: {
                ...prevCust,
                ...(cleanName || prevCust.name ? { name: cleanName || prevCust.name } : {}),
                phone: formattedPhone,
                ...(cleanEmail || prevCust.email ? { email: cleanEmail || prevCust.email } : {}),
                address: mergedAddress,
            },
        };

        const effectiveCategory = resolvedCategory || existingEnquiry?.category || 'Appliance Repair';
        const effectiveSubcategory = resolvedSubcategory || existingEnquiry?.subcategory || '';
        const effectiveIssue = resolvedIssue || existingEnquiry?.issue || '';
        const effectiveName = cleanName
            || (existingEnquiry?.customer_name && existingEnquiry.customer_name !== rawPhone ? existingEnquiry.customer_name : '')
            || rawPhone;

        const hasPropertyDetails = Boolean(
            mergedAddress.flat_number || mergedAddress.building_name || mergedAddress.street || mergedAddress.locality || mergedAddress.pincode
        );
        const propertyObj = hasPropertyDetails ? {
            id: `enquiry:${mergedAddress.flat_number || ''}|${mergedAddress.building_name || ''}|${mergedAddress.street || ''}|${mergedAddress.locality || ''}|${mergedAddress.pincode || ''}`,
            flat_number: mergedAddress.flat_number || '',
            building_name: mergedAddress.building_name || '',
            address: mergedAddress.street || '',
            locality: mergedAddress.locality || '',
            city: mergedAddress.city || 'Mumbai',
            pincode: mergedAddress.pincode || '',
            property_type: 'residential',
            _source: 'enquiry',
        } : null;

        const descriptionText = effectiveIssue
            ? `${effectiveIssue}${mergedAddress.locality ? ` — ${mergedAddress.locality}` : ''}`
            : undefined;

        if (existingEnquiry) {
            const updatePayload = {
                customer_name: effectiveName,
                category: effectiveCategory,
                subcategory: effectiveSubcategory,
                issue: effectiveIssue,
                brand: brandName || brand || existingEnquiry.brand || '',
                notes: JSON.stringify(bookingData),
                ...(parsedAmount !== null ? { amount: parsedAmount } : {}),
                ...(descriptionText ? { description: descriptionText } : {}),
                ...(propertyObj ? { property: propertyObj } : {}),
            };

            const { error: updError } = await supabase
                .from('jobs')
                .update(updatePayload)
                .eq('id', existingEnquiry.id);

            if (updError) throw updError;

            await trackLeadAttribution(supabase, {
                phone: rawPhone,
                session_id,
                conversion_type: 'web_enquiry',
                status: 'interested',
            }).catch(err => console.error('[enquiry] trackLeadAttribution error:', err));

            return NextResponse.json({
                success: true,
                enquiryId: existingEnquiry.id,
                jobNumber: existingEnquiry.job_number,
                updated: true,
            });
        }

        const jobNumber = await generateJobNumber();

        const { data: enquiry, error } = await supabase.from('jobs').insert({
            job_number: jobNumber,
            status: 'new_job_request',      // 'enquiry' is not a valid DB status value
            customer_name: effectiveName,   // store name if provided, else phone so admin can see who enquired
            category: effectiveCategory,
            subcategory: effectiveSubcategory,
            issue: effectiveIssue,
            brand: brandName || brand || '',
            ...(parsedAmount !== null ? { amount: parsedAmount } : {}),
            ...(descriptionText ? { description: descriptionText } : {}),
            ...(propertyObj ? { property: propertyObj } : {}),
            notes: JSON.stringify(bookingData),
            source: 'Website Organic',      // this is what marks it as an enquiry in admin
        }).select('id').single();

        if (error) throw error;

        // Log interaction
        await supabase.from('job_interactions').insert([{
            job_id: enquiry.id,
            type: 'created',
            message: `New Website Enquiry captured for ${bookingData.categoryName}${bookingData.issueName ? ` (${bookingData.issueName})` : ''}. (Customer Phone: ${bookingData.customer.phone})`,
            user_name: 'System (Website)'
        }]);

        logInteractionServer({
            type: 'booking-enquiry-captured',
            category: 'job',
            jobId: String(enquiry.id),
            description: `Website Enquiry: ${bookingData.categoryName}${bookingData.issueName ? ` — ${bookingData.issueName}` : (bookingData.subcategoryName ? ` — ${bookingData.subcategoryName}` : '')}`,
            metadata: { origin, categoryId, subcategoryId, pincode: mergedAddress.pincode, phone: rawPhone },
            source: 'Website',
        });

        await trackLeadAttribution(supabase, {
            phone: rawPhone,
            session_id,
            conversion_type: 'web_enquiry',
            status: 'interested'
        }).catch(err => console.error('[enquiry] trackLeadAttribution error:', err));

        // Fire notification trigger
        await fireNotification('booking_enquiry_captured', {
            job_id: String(enquiry.id),
            job_number: bookingData.categoryName || 'General',
            customer_name: cleanName ? `${cleanName} (+91-${rawPhone})` : `+91-${rawPhone}`,
        }).catch(err => console.error('[enquiry/fireNotification] Error:', err.message));

        return NextResponse.json({ success: true, enquiryId: enquiry.id, jobNumber, updated: false });

    } catch (e) {
        console.error('Enquiry API Error:', e);
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
