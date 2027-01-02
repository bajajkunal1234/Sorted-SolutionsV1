'use client'

import { useState, useEffect, useRef } from 'react';
import { X, Save, Upload, Plus, Loader2, Image as ImageIcon } from 'lucide-react';
import {
    techniciansAPI,
    propertiesAPI,
    accountGroupsAPI,
    accountsAPI,
    customersAPI,
    quickBookingAPI,
    bookingBrandsAPI,
    productsAPI,
    brandsAPI,
    issuesAPI,
    transactionsAPI,
    amcAPI,
    rentalsAPI
} from '@/lib/adminAPI';
import { getCachedJson } from '@/lib/offlineSync';
import NewAccountForm from './accounts/NewAccountForm';
import PropertyForm from './accounts/PropertyForm';
import AutocompleteSearch from '@/components/admin/AutocompleteSearch';
import SearchableSelect from '@/components/admin/SearchableSelect';
import { formatDateTime, formatRelativeTime } from '@/lib/utils/helpers';
import { formatMobileNumber } from '@/lib/utils/validation';
import SystemNumberField, { useVoucherPreview } from '@/app/admin/components/common/SystemNumberField';


const normalizeAddress = (p) => {
    if (!p) return '';
    // If it's a string, we can only normalize that string
    if (typeof p === 'string') return p.toLowerCase().replace(/[^a-z0-9]/g, '').trim();
    
    // Otherwise, it's a property object. Combine differentiating fields!
    const str = `${p.flat_number || ''} ${p.building_name || ''} ${p.address || p.line1 || p.name || ''} ${p.locality || ''} ${p.city || ''} ${p.pincode || ''}`;
    return str.toLowerCase().replace(/[^a-z0-9]/g, '').trim();
};

const getShortSubcategoryName = (name = '') => {
    if (!name) return '';
    let clean = name.replace(/\(.*?\)/g, '').trim();
    clean = clean.replace(/\b(Air Conditioner|Washing Machine|Refrigerator|Water Purifier|Water Filter|Microwave Oven|Oven)\b/gi, '').trim();
    clean = clean.replace(/\bSemi-Automatic\b/gi, 'Semi Auto');
    clean = clean.replace(/\bFully Automatic\b/gi, 'Fully Auto');
    clean = clean.replace(/\s+/g, ' ').trim();
    return clean || name;
};

// In-memory module cache across modal opens so dropdowns populate in 0ms without blocking on slow networks
const masterDataCache = {
    websiteSettings: null,
    brands: null,
    technicians: null,
    customers: null,
    customersFetchedAt: 0,
};

function parseQuickBookingCategories(settings) {
    const categoriesData = (settings?.categories || []).map(cat => ({
        ...cat,
        id: cat.id || `appliance-${String(cat.name || 'item').toLowerCase().replace(/\s+/g, '-')}`
    }));
    const flattenedIssues = categoriesData.flatMap(cat =>
        (cat.subcategories || []).flatMap(sub =>
            (sub.issues || []).map(iss => ({
                ...iss,
                id: iss.id || `issue-${cat.id}-${sub.id}-${(iss.name || iss.title || '').toLowerCase().replace(/\s+/g, '-')}`,
                categoryId: cat.id,
                subcategoryId: sub.id
            }))
        )
    );
    return { categoriesData, flattenedIssues };
}

function filterCustomerAccounts(allAccounts = []) {
    return (allAccounts || []).filter(a =>
        a.type === 'customer' ||
        (a.under || '').toLowerCase().includes('customer') ||
        (a.under || '').toLowerCase().includes('debtor')
    );
}

function normalizeApplianceNeedle(val = '') {
    const s = String(val || '').toLowerCase().trim();
    if (!s) return '';
    if (s === 'microwave & oven' || s.includes('microwave') || s.includes('oven')) return 'oven';
    if (s === 'hob & gas stove' || s.includes('hob') || s.includes('stove') || s.includes('chimney') || s.includes('himney')) return 'hob top stoves';
    if (s === 'ac' || s.includes('air condition')) return 'air conditioner';
    if (s.includes('washing') || s.includes('washer')) return 'washing machine';
    if (s.includes('refrigerator') || s.includes('fridge')) return 'refrigerator';
    if (s === 'ro' || s.includes('water purifier') || s.includes('ro water')) return 'water purifier';
    return s;
}

function normalizeSubcatNeedle(val = '') {
    const s = String(val || '').toLowerCase().trim();
    if (!s) return '';
    const ignored = ['popular services', 'servicing & check-up', 'repair & cooling fix', 'cooling & gas', 'repair & leakage'];
    if (ignored.includes(s)) return '';
    const aliases = {
        'ro purifier': 'domestic / ro water purifier',
        'uv / uf purifier': 'domestic / ro water purifier',
        'otg & built-in oven': 'otg oven',
        'built-in hob': 'in-built hobs',
        'front load repair': 'front load',
        'top load repair': 'top load',
    };
    return aliases[s] || s;
}

function CreateJobForm({ onClose, onCreate, existingJob, existingJobs = [] }) {
    const [submitting, setSubmitting] = useState(false);
    const isEdit = !!existingJob?.job_number;

    // Data States
    const [customers, setCustomers] = useState([]);
    const [technicians, setTechnicians] = useState([]);
    const [brands, setBrands] = useState([]);
    const [issues, setIssues] = useState([]);
    const [categories, setCategories] = useState([]); // Master categories from website settings
    const [allProducts, setAllProducts] = useState([]); // Merged list (Categories + Operational Products)
    const [properties, setProperties] = useState([]); // Fetched when customer is selected
    const [groups, setGroups] = useState([]); // Account groups for NewAccountForm
    const [bookingAddressHint, setBookingAddressHint] = useState(''); // Visitor's address from booking notes
    const [loadingStates, setLoadingStates] = useState({
        customers: true,
        technicians: true,
        brands: true,
        websiteSettings: true,
        groups: false,
        properties: false,
        warrantyData: false
    });

    const [warrantyOptions, setWarrantyOptions] = useState({
        invoices: [],
        amcs: [],
        rentals: []
    });

    const [availableSlots, setAvailableSlots] = useState([]);
    const [fetchingSlots, setFetchingSlots] = useState(false);
    const previewJobNumber = useVoucherPreview('job', existingJob?.job_number, 'Auto-generated on save');

    const [formData, setFormData] = useState({
        thumbnail: existingJob?.thumbnail || null,
        thumbnailPreview: existingJob?.thumbnail_preview || null,
        jobName: existingJob?.description || existingJob?.issue || '', // Mapping description to jobName for UI consistency, fallback to issue
        customer: (existingJob?.customer?.id || existingJob?.customer_id) ? { id: existingJob.customer_id || existingJob.customer.id, ...existingJob.customer } : null,
        property: existingJob?.property?.id ? { id: existingJob.property.id, ...existingJob.property } : null,
        product: existingJob?.product?.id ? { id: existingJob.product.id, ...existingJob.product } : null,
        subcategory: null, // Appliance Type — matched from notes
        brand: (existingJob?.brand && typeof existingJob.brand === 'object' && existingJob.brand.id) ? { id: existingJob.brand.id, ...existingJob.brand } : null,
        issue: (existingJob?.issue && typeof existingJob.issue === 'object' && existingJob.issue.id) ? { id: existingJob.issue.id, ...existingJob.issue } : null,
        warranty: existingJob?.warranty || false,
        warrantyProof: existingJob?.warranty_proof || '',
        notes: existingJob?.notes || '',
        dueDate: existingJob?.scheduled_date || new Date().toISOString().split('T')[0],
        dueTime: existingJob?.scheduled_time || '',
        assignedTo: existingJob?.technician_id || '',
        assignedToName: existingJob?.technician_name || '',
        jobType: existingJob?.job_type || 'repair',
        tags: existingJob?.tags || []
    });

    const [errors, setErrors] = useState({});
    const [showCreateModal, setShowCreateModal] = useState(null); // 'customer', 'property', 'product', 'brand', 'issue'
    const [quickFormData, setQuickFormData] = useState({}); // Data for quick creation forms
    
    const [customerSearchTerm, setCustomerSearchTerm] = useState('');

    useEffect(() => {
        if (formData.customer && formData.customer.name) {
            const phoneVal = formData.customer.phone || formData.customer.mobile;
            setCustomerSearchTerm(`${formData.customer.name} ${phoneVal ? `- ${formatMobileNumber(phoneVal)}` : ''}`);
        } else {
            setCustomerSearchTerm('');
        }
    }, [formData.customer]);

    // Track one-time auto-match per job signature so background refreshes never overwrite user edits
    const autoMatchedRef = useRef({ key: '', customer: false, settings: false, brand: false });

    // Hydrate cached dropdown data immediately (0ms) and refresh each endpoint independently in parallel
    useEffect(() => {
        let cancelled = false;

        // Synchronous hydration from memory cache or offlineSync localStorage
        const cachedSettings = masterDataCache.websiteSettings || getCachedJson('/api/settings/quick-booking')?.data;
        if (cachedSettings?.categories) {
            const { categoriesData, flattenedIssues } = parseQuickBookingCategories(cachedSettings);
            if (categoriesData.length > 0) {
                setCategories(categoriesData);
                setAllProducts(categoriesData);
                setIssues(flattenedIssues);
                setLoadingStates(prev => ({ ...prev, websiteSettings: false }));
            }
        }

        const cachedBrands = masterDataCache.brands || getCachedJson('/api/settings/booking-brands')?.data;
        if (Array.isArray(cachedBrands) && cachedBrands.length > 0) {
            setBrands(cachedBrands.filter(b => b.is_active !== false));
            setLoadingStates(prev => ({ ...prev, brands: false }));
        }

        const cachedTechs = masterDataCache.technicians || getCachedJson('/api/admin/technicians')?.data;
        if (Array.isArray(cachedTechs) && cachedTechs.length > 0) {
            setTechnicians(cachedTechs);
            setLoadingStates(prev => ({ ...prev, technicians: false }));
        }

        if (Array.isArray(masterDataCache.customers) && masterDataCache.customers.length > 0) {
            setCustomers(masterDataCache.customers);
            setLoadingStates(prev => ({ ...prev, customers: false }));
        }

        // Parse visitor's booking address hint immediately from existingJob
        if (existingJob) {
            let bookingNotes = {};
            try {
                bookingNotes = typeof existingJob.notes === 'string'
                    ? JSON.parse(existingJob.notes)
                    : (existingJob.notes || {});
            } catch {}
            const visitorAddr = bookingNotes.customer?.address;
            if (visitorAddr) {
                const addrStr = [visitorAddr.flat_number, visitorAddr.building_name, visitorAddr.street || visitorAddr.line1, visitorAddr.locality, visitorAddr.city, visitorAddr.pincode]
                    .filter(Boolean).join(', ');
                if (addrStr) setBookingAddressHint(addrStr);
            }
        }

        // Independent fetches — slow customer/technician endpoints NEVER block Appliances/Brands/Issues
        (async () => {
            try {
                const settings = await quickBookingAPI.getSettings();
                if (cancelled || !settings) return;
                masterDataCache.websiteSettings = settings;
                const { categoriesData, flattenedIssues } = parseQuickBookingCategories(settings);
                setCategories(categoriesData);
                setAllProducts(categoriesData);
                setIssues(flattenedIssues);
            } catch (err) {
                console.error('Error fetching quick booking settings:', err);
            } finally {
                if (!cancelled) setLoadingStates(prev => ({ ...prev, websiteSettings: false }));
            }
        })();

        (async () => {
            try {
                const brandList = await bookingBrandsAPI.getAll();
                if (cancelled) return;
                const list = Array.isArray(brandList) ? brandList : [];
                masterDataCache.brands = list;
                setBrands(list.filter(b => b.is_active !== false));
            } catch (err) {
                console.error('Error fetching booking brands:', err);
            } finally {
                if (!cancelled) setLoadingStates(prev => ({ ...prev, brands: false }));
            }
        })();

        (async () => {
            try {
                const techList = await techniciansAPI.getAll();
                if (cancelled) return;
                const list = Array.isArray(techList) ? techList : [];
                masterDataCache.technicians = list;
                setTechnicians(list);
            } catch (err) {
                console.error('Error fetching technicians:', err);
            } finally {
                if (!cancelled) setLoadingStates(prev => ({ ...prev, technicians: false }));
            }
        })();

        (async () => {
            const isCustomersCacheFresh = masterDataCache.customers && (Date.now() - masterDataCache.customersFetchedAt < 120000);
            if (isCustomersCacheFresh) {
                setLoadingStates(prev => ({ ...prev, customers: false }));
                return;
            }
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 12000);
            try {
                const res = await fetch('/api/admin/accounts?purpose=dropdown&type=customer', { signal: controller.signal });
                const json = await res.json();
                if (cancelled) return;
                const customersOnly = filterCustomerAccounts(json?.data || []);
                masterDataCache.customers = customersOnly;
                masterDataCache.customersFetchedAt = Date.now();
                setCustomers(customersOnly);
            } catch (err) {
                console.error('Error fetching customers:', err);
            } finally {
                clearTimeout(timeoutId);
                if (!cancelled) setLoadingStates(prev => ({ ...prev, customers: false }));
            }
        })();

        return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Auto-match existingJob text values to loaded Customer / Appliance / Type / Brand / Issue independently
    const existingJobSig = existingJob
        ? [
            existingJob.id || '',
            existingJob.job_number || '',
            existingJob.customer_id || '',
            existingJob.category || '',
            existingJob.subcategory || '',
            existingJob.brand?.name || existingJob.brand || '',
            existingJob.issue?.name || existingJob.issue || '',
        ].join(':')
        : '';
    useEffect(() => {
        if (!existingJob) return;
        if (autoMatchedRef.current.key !== existingJobSig) {
            autoMatchedRef.current = { key: existingJobSig, customer: false, settings: false, brand: false };
        }

        let bookingNotes = {};
        try {
            bookingNotes = typeof existingJob.notes === 'string'
                ? JSON.parse(existingJob.notes)
                : (existingJob.notes || {});
        } catch {}

        const updates = {};
        const clearErrorKeys = [];

        // 1. Customer match
        const targetCustId = existingJob.account_id || existingJob.customer_id;
        if (!autoMatchedRef.current.customer && targetCustId && customers.length > 0) {
            autoMatchedRef.current.customer = true;
            if (!formData.customer?.id) {
                const match = customers.find(c =>
                    String(c.id) === String(targetCustId) ||
                    (c.ledger_id && String(c.ledger_id) === String(targetCustId))
                );
                if (match) updates.customer = match;
            }
        }

        // 2. Appliance + Subcategory + Issue match (runs as soon as websiteSettings loads)
        if (!autoMatchedRef.current.settings && categories.length > 0) {
            autoMatchedRef.current.settings = true;

            const issueCheck = String(existingJob.issue || bookingNotes.issueName || '').toLowerCase().trim();
            const rawAppStr = typeof existingJob.appliance === 'string' ? existingJob.appliance : (existingJob.appliance?.name || '');
            const safeAppStr = rawAppStr && rawAppStr.toLowerCase().trim() !== issueCheck ? rawAppStr : '';
            const rawAppliance = existingJob.category || bookingNotes.applianceName || bookingNotes.categoryName || safeAppStr || rawAppStr || '';
            const rawLower = String(rawAppliance).toLowerCase().trim();
            const aliasLower = normalizeApplianceNeedle(rawLower);

            let matchedCategory = formData.product || null;
            if ((rawLower || aliasLower) && !formData.product?.id) {
                matchedCategory =
                    categories.find(c => (c.name || '').toLowerCase().trim() === aliasLower) ||
                    categories.find(c => (c.name || '').toLowerCase().trim() === rawLower) ||
                    categories.find(c => {
                        const cName = (c.name || '').toLowerCase().trim();
                        return (aliasLower && (cName.includes(aliasLower) || aliasLower.includes(cName))) ||
                            (rawLower && (cName.includes(rawLower) || rawLower.includes(cName)));
                    }) ||
                    null;
                if (matchedCategory) {
                    updates.product = matchedCategory;
                    clearErrorKeys.push('product');
                }
            }

            const rawSubcat =
                existingJob.subcategory ||
                bookingNotes.subcategoryName ||
                bookingNotes.items?.[0]?.applianceType ||
                bookingNotes.items?.[0]?.subcategory ||
                '';
            const subRawLower = (typeof rawSubcat === 'string' ? rawSubcat : rawSubcat?.name || '').toLowerCase().trim();
            const subAliasLower = normalizeSubcatNeedle(subRawLower);
            if ((subAliasLower || subRawLower) && !formData.subcategory?.id) {
                const searchIn = matchedCategory
                    ? (matchedCategory.subcategories || [])
                    : categories.flatMap(c => c.subcategories || []);
                const subcatMatch =
                    searchIn.find(s => (s.name || '').toLowerCase().trim() === subAliasLower) ||
                    searchIn.find(s => (s.name || '').toLowerCase().trim() === subRawLower) ||
                    searchIn.find(s => {
                        const sName = (s.name || '').toLowerCase().trim();
                        return (subAliasLower && (sName.includes(subAliasLower) || subAliasLower.includes(sName))) ||
                            (subRawLower && !['servicing & check-up', 'popular services'].includes(subRawLower) && (sName.includes(subRawLower) || subRawLower.includes(sName)));
                    }) ||
                    null;
                if (subcatMatch) {
                    updates.subcategory = subcatMatch;
                }
            }

            const rawIssue = (typeof existingJob.issue === 'string'
                ? existingJob.issue
                : (existingJob.issue?.name || bookingNotes.issueName || '')
            ).toLowerCase().trim();
            if (rawIssue && !formData.issue?.id) {
                const categoryIssues = matchedCategory
                    ? issues.filter(i => i.categoryId === matchedCategory.id)
                    : issues;
                const findIssue = (pool) =>
                    pool.find(i => (i.name || '').toLowerCase().trim() === rawIssue || (i.title || '').toLowerCase().trim() === rawIssue) ||
                    pool.find(i => (i.name || '').toLowerCase().trim() && rawIssue.includes((i.name || '').toLowerCase().trim()));

                const match = findIssue(categoryIssues) || (matchedCategory ? null : findIssue(issues));
                if (match) {
                    updates.issue = match;
                    clearErrorKeys.push('issue');
                    if (match.categoryId && !updates.product && !matchedCategory && !formData.product?.id) {
                        const catMatch = categories.find(c => c.id === match.categoryId);
                        if (catMatch) {
                            updates.product = catMatch;
                            clearErrorKeys.push('product');
                        }
                    }
                }
            }
        }

        // 3. Brand match (runs as soon as brands loads)
        if (!autoMatchedRef.current.brand && brands.length > 0) {
            autoMatchedRef.current.brand = true;
            const rawBrand = existingJob.brand;
            const brandStr = (typeof rawBrand === 'string' ? rawBrand
                : (rawBrand?.name || rawBrand?.title || bookingNotes.brandName || '')).toLowerCase().trim();
            if (brandStr && !formData.brand?.id) {
                const match =
                    brands.find(b => (b.name || '').toLowerCase().trim() === brandStr) ||
                    brands.find(b => {
                        const bName = (b.name || '').toLowerCase().trim();
                        return bName.includes(brandStr) || brandStr.includes(bName);
                    });
                if (match) {
                    updates.brand = match;
                    clearErrorKeys.push('brand');
                }
            }
        }

        if (Object.keys(updates).length > 0) {
            setFormData(prev => ({
                ...prev,
                ...updates,
                jobName: prev.jobName || existingJob.description || updates.issue?.name || existingJob.issue || ''
            }));
        }
        if (clearErrorKeys.length > 0) {
            setErrors(prev => {
                const next = { ...prev };
                clearErrorKeys.forEach(k => { delete next[k]; });
                return next;
            });
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [existingJobSig, categories, issues, brands, customers]);

    // Unified Property Fetching - Watch customer changes
    useEffect(() => {
        const loadProperties = async () => {
            const customer = formData.customer;
            if (!customer) {
                setProperties([]);
                return;
            }

            setLoadingStates(prev => ({ ...prev, properties: true }));
            try {
                // RESOLVE UUID if needed: The properties table uses UUIDs as customer_id.
                // Accounts/Ledger entries use integers.
                let resolvedCustomerId = customer.id;
                try {
                    const customerRecords = await customersAPI.getAll({ ledger_id: customer.id });
                    if (customerRecords && customerRecords.length > 0) {
                        resolvedCustomerId = customerRecords[0].id;
                        console.log('Resolved Ledger ID', customer.id, 'to Customer UUID for properties:', resolvedCustomerId);
                    }
                } catch (err) {
                    console.warn('Failed to resolve customer UUID for properties:', err.message);
                }

                // Combine Legacy DB properties and Ledger-based properties
                let dbProps = [];
                try {
                    // Fetch properties using the resolved UUID (legacy support)
                    const uuidProps = await propertiesAPI.getAll(resolvedCustomerId) || [];
                    
                    // Fetch properties using the integer ledger ID (current Account properties tab support)
                    let ledgerIdProps = [];
                    if (String(resolvedCustomerId) !== String(customer.id)) {
                        ledgerIdProps = await propertiesAPI.getAll(customer.id) || [];
                    }
                    
                    // Merge them
                    dbProps = [...uuidProps, ...ledgerIdProps];
                } catch (e) {
                    console.warn('Properties fetch failed:', e.message);
                }

                const ledgerProps = (customer.properties || [])
                    .map((p, index) => ({
                        id: p.id || `ledger-${customer.id}-${index}`, // STABLE ID
                        property_name: p.name || p.label || 'Home',
                        flat_number: p.flat_number || '',
                        building_name: p.building_name || '',
                        address: p.address,
                        locality: p.locality || '',
                        pincode: p.pincode || '',
                        city: p.city || '',
                        contactPerson: p.contactPerson || '',
                        contactPhone: p.contactPhone || '',
                        _source: 'ledger'
                    }));

                // Deduplicate properties by ID and normalized address
                const dbPropsMap = new Map();
                const allProps = [];
                
                for (const p of dbProps) {
                    if (dbPropsMap.has(String(p.id))) continue;
                    dbPropsMap.set(String(p.id), true);
                    
                    const normAddr = normalizeAddress(p);
                    if (normAddr) {
                        if (dbPropsMap.has(normAddr)) continue; // skip duplicates natively returning from DB if overlapping links exist
                        dbPropsMap.set(normAddr, p.id); 
                    }
                    
                    allProps.push(p);
                }
                
                for (const p of ledgerProps) {
                    const normAddr = normalizeAddress(p);
                    if (dbPropsMap.has(String(p.id))) {
                        // Already exists
                        const match = allProps.find(existing => String(existing.id) === String(p.id));
                        if (match && !match.property_name && p.property_name && p.property_name !== 'Home') {
                            match.property_name = p.property_name;
                        }
                    } else if (normAddr && dbPropsMap.has(normAddr)) {
                        // Address exactly matches an existing DB property
                        const matchId = dbPropsMap.get(normAddr);
                        const match = allProps.find(existing => String(existing.id) === String(matchId));
                        if (match && !match.property_name && p.property_name && p.property_name !== 'Home') {
                            match.property_name = p.property_name;
                        }
                    } else {
                        // Ignore generic labels like "Home" for ghost detection to prevent duplicates
                        const ignoreLabels = ['home', 'office', 'other'];
                        const propNameStr = ignoreLabels.includes((p.property_name || '').toLowerCase()) ? '' : (p.property_name || '');
                        const nameStr = ignoreLabels.includes((p.name || '').toLowerCase()) ? '' : (p.name || '');
                        
                        const legacyRawText = `${propNameStr} ${p.address || ''} ${nameStr}`.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim();
                        const legacyTokens = legacyRawText.split(/\s+/).filter(t => t.length > 0);
                        
                        let isJustAGhost = false;
                        if (legacyTokens.length > 0) {
                            // Does this completely exist inside any structured DB property?
                            isJustAGhost = dbProps.some(dbProp => {
                                const dbNormStr = normalizeAddress(dbProp);
                                return legacyTokens.every(token => dbNormStr.includes(token));
                            });
                        }

                        if (isJustAGhost) {
                            // It's a ghost, ignore it safely! (Or pass naming info if needed, but we can safely skip pushing)
                            continue;
                        }
                        
                        // Truly distinct brand new property from legacy ledger
                        dbPropsMap.set(String(p.id), true);
                        if (normAddr) dbPropsMap.set(normAddr, p.id);
                        allProps.push(p);
                    }
                }

                setProperties(allProps);
                console.log('Available properties for customer:', allProps.length, allProps.map(p => p.property_name || p.address));

                // Auto-match property for booking requests or existing jobs
                if (allProps.length > 0 && !formData.property?.id) {
                    const bookingAddrNormalized = normalizeAddress(existingJob?.property?.address || existingJob?.address);
                    console.log('Attempting property match for normalized address:', bookingAddrNormalized);

                    let match = allProps.find(p =>
                        (existingJob?.property?.id && String(p.id) === String(existingJob.property.id)) ||
                        (bookingAddrNormalized && normalizeAddress(p.address) === bookingAddrNormalized)
                    );

                    // Fallback: If only one property exists, auto-select it
                    if (!match && allProps.length === 1) {
                        console.log('Auto-selecting single available property:', allProps[0].property_name);
                        match = allProps[0];
                    }

                    if (match) {
                        console.log('Setting matched property:', match.property_name);
                        setFormData(prev => ({ ...prev, property: match }));
                        setErrors(prev => {
                            const newErr = { ...prev };
                            delete newErr.property;
                            return newErr;
                        });
                    }
                }
            } finally {
                setLoadingStates(prev => ({ ...prev, properties: false }));
            }
        };

        const fetchWarrantyData = async () => {
            const customer = formData.customer;
            if (!customer) {
                setWarrantyOptions({ invoices: [], amcs: [], rentals: [] });
                return;
            }

            setLoadingStates(prev => ({ ...prev, warrantyData: true }));
            try {
                let resolvedCustomerId = customer.id;
                try {
                    const customerRecords = await customersAPI.getAll({ ledger_id: customer.id });
                    if (customerRecords && customerRecords.length > 0) {
                        resolvedCustomerId = customerRecords[0].id;
                    }
                } catch (err) {}

                // Fetch invoices (last 90 days)
                const ninetyDaysAgo = new Date();
                ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
                const startDateStr = ninetyDaysAgo.toISOString().split('T')[0];

                const [invoices, amcs, rentals] = await Promise.allSettled([
                    transactionsAPI.getAll({ type: 'sales', customer_id: customer.id, start_date: startDateStr }),
                    amcAPI.getActive({ customer_id: customer.id, status: 'active' }),
                    rentalsAPI.getActive({ customer_id: customer.id, status: 'active' })
                ]);

                // Also try fetching invoices/AMCs/Rentals by UUID if it's different
                let invoicesUuid = { status: 'rejected' };
                let amcsUuid = { status: 'rejected' };
                let rentalsUuid = { status: 'rejected' };
                if (String(resolvedCustomerId) !== String(customer.id)) {
                    [invoicesUuid, amcsUuid, rentalsUuid] = await Promise.allSettled([
                        transactionsAPI.getAll({ type: 'sales', customer_id: resolvedCustomerId, start_date: startDateStr }),
                        amcAPI.getActive({ customer_id: resolvedCustomerId, status: 'active' }),
                        rentalsAPI.getActive({ customer_id: resolvedCustomerId, status: 'active' })
                    ]);
                }

                setWarrantyOptions({
                    invoices: [...(invoices.status === 'fulfilled' ? invoices.value : []), ...(invoicesUuid.status === 'fulfilled' ? invoicesUuid.value : [])],
                    amcs: [...(amcs.status === 'fulfilled' ? amcs.value : []), ...(amcsUuid.status === 'fulfilled' ? amcsUuid.value : [])],
                    rentals: [...(rentals.status === 'fulfilled' ? rentals.value : []), ...(rentalsUuid.status === 'fulfilled' ? rentalsUuid.value : [])]
                });
            } catch (e) {
                console.error("Failed to load warranty options", e);
            } finally {
                setLoadingStates(prev => ({ ...prev, warrantyData: false }));
            }
        };

        loadProperties();
        fetchWarrantyData();
    }, [formData.customer?.id, existingJob?.id, existingJob?.property?.id]);

    useEffect(() => {
        if (!formData.dueDate) {
            setAvailableSlots([]);
            return;
        }
        let cancelled = false;
        const fetchSlots = async () => {
            setFetchingSlots(true);
            try {
                const res = await fetch(`/api/booking/available-slots?days=1&startDate=${formData.dueDate}&bypassFilter=true`);
                const data = await res.json();
                if (cancelled) return;
                if (data.success && Array.isArray(data.data?.[formData.dueDate])) {
                    const slots = data.data[formData.dueDate];
                    setAvailableSlots(slots);
                    const slotLabels = slots.map(s => s.label || `${s.startTime}–${s.endTime}`);
                    setFormData(prev => {
                        if (!prev.dueTime) return prev;
                        if (slotLabels.includes(prev.dueTime)) return prev;
                        // Preserve legacy/existing slot value only when keeping the existing job's original date
                        if (existingJob?.scheduled_time === prev.dueTime && existingJob?.scheduled_date === prev.dueDate) {
                            return prev;
                        }
                        return { ...prev, dueTime: '' };
                    });
                } else {
                    setAvailableSlots([]);
                }
            } catch (err) {
                console.error(err);
                if (!cancelled) setAvailableSlots([]);
            } finally {
                if (!cancelled) setFetchingSlots(false);
            }
        };
        fetchSlots();
        return () => { cancelled = true; };
    }, [formData.dueDate, existingJob?.scheduled_date, existingJob?.scheduled_time]);

    // Lazy load account groups when customer creation modal is opened
    useEffect(() => {
        if (showCreateModal === 'customer' && groups.length === 0) {
            const fetchGroups = async () => {
                try {
                    setLoadingStates(prev => ({ ...prev, groups: true }));
                    const data = await accountGroupsAPI.getAll();
                    setGroups(data || []);
                } catch (err) {
                    console.error('Error fetching groups:', err);
                } finally {
                    setLoadingStates(prev => ({ ...prev, groups: false }));
                }
            };
            fetchGroups();
        }
    }, [showCreateModal]);

    // Auto-build job name: "[New/Repeat] [Appliance Type] [Issue] [Locality]"
    // e.g. "New Microwave Oven Not Heating Andheri W" or "Repeat Split AC Installation Malad W"
    const buildAutoJobName = (warranty, subcategory, product, issue, property) => {
        // Try many address fields in priority order
        const addr = property?.address || {};
        const locality =
            property?.locality ||
            addr.locality ||
            addr.area ||
            addr.neighbourhood ||
            addr.neighborhood ||
            addr.suburb ||
            addr.district ||
            (addr.line2 && !addr.line2.match(/^\d/) ? addr.line2 : null) ||
            (addr.line1 ? addr.line1.split(',').pop()?.trim() : null) ||
            property?.property_name ||
            '';
        const prefix = warranty ? 'Repeat Job' : '';
        const applianceType = subcategory?.name || product?.name || '';
        const issueName = issue?.name || '';
        const parts = [
            prefix,
            applianceType,
            issueName,
            locality.trim()
        ].map(s => s.trim()).filter(Boolean);
        return parts.join(' ');
    };

    const [jobNameManuallyEdited, setJobNameManuallyEdited] = useState(false);

    useEffect(() => {
        if (jobNameManuallyEdited) return; // Don't override if user has typed something
        const auto = buildAutoJobName(
            formData.warranty,
            formData.subcategory,
            formData.product,
            formData.issue,
            formData.property
        );
        if (auto) {
            setFormData(prev => ({ ...prev, jobName: auto }));
        }
    }, [formData.warranty, formData.subcategory?.id, formData.product?.id, formData.issue?.id, formData.property?.id, jobNameManuallyEdited]);

    const handleThumbnailChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                setFormData({
                    ...formData,
                    thumbnail: file,
                    thumbnailPreview: reader.result
                });
            };
            reader.readAsDataURL(file);
        }
    };

    const handleCustomerChange = async (customerId) => {
        const customer = customers.find(c => String(c.id) === String(customerId));
        setFormData(prev => ({
            ...prev,
            customer,
            property: null, // Reset property when customer changes
        }));
        
        if (customer && customer.id) {
            try {
                const res = await fetch(`/api/admin/jobs?customer_id=${customer.id}`);
                const data = await res.json();
                if (data.success && data.data) {
                    setFormData(prev => ({
                        ...prev,
                        customer: { ...prev.customer, jobs_done: data.data.length }
                    }));
                }
            } catch (err) {
                console.error("Failed to fetch jobs done for customer", err);
            }
        }
    };

    const handlePropertyChange = (propertyId) => {
        const selected = properties.find(p => String(p.id) === String(propertyId));
        console.log('Manual property selection:', propertyId, 'Found:', selected?.property_name);
        setFormData(prev => ({ ...prev, property: selected }));
        if (errors.property) {
            const newErrors = { ...errors };
            delete newErrors.property;
            setErrors(newErrors);
        }
    };

    const handleProductChange = (productId) => {
        if (!productId) {
            setFormData(prev => ({ ...prev, product: null, subcategory: null, issue: null }));
            return;
        }
        const selected = allProducts.find(p => String(p.id) === String(productId) || (p.name && p.name.toLowerCase() === String(productId).toLowerCase()));
        setFormData(prev => ({
            ...prev,
            product: selected || { id: productId, name: productId },
            subcategory: null,
            issue: null
        }));
        setErrors(errs => {
            const e = { ...errs };
            delete e.product;
            delete e.issue;
            return e;
        });
    };

    const handleSubcategoryChange = (subcategoryId) => {
        if (!subcategoryId) {
            setFormData(prev => ({ ...prev, subcategory: null, issue: null }));
            return;
        }
        const subcats = formData.product?.subcategories || [];
        const selected = subcats.find(s => String(s.id) === String(subcategoryId) || (s.name && s.name.toLowerCase() === String(subcategoryId).toLowerCase()));
        setFormData(prev => ({ ...prev, subcategory: selected || { id: subcategoryId, name: subcategoryId }, issue: null }));
    };

    const handleBrandChange = (brandId) => {
        if (!brandId) {
            setFormData(prev => ({ ...prev, brand: null }));
            return;
        }
        const selected = brands.find(b => String(b.id) === String(brandId) || (b.name && b.name.toLowerCase() === String(brandId).toLowerCase()));
        setFormData(prev => ({
            ...prev,
            brand: selected || { id: brandId, name: brandId }
        }));
        if (errors.brand) {
            const newErrors = { ...errors };
            delete newErrors.brand;
            setErrors(newErrors);
        }
    };

    const handleIssueChange = (issueId) => {
        if (!issueId) {
            setFormData(prev => ({ ...prev, issue: null }));
            return;
        }
        const availableIssues = issues.filter(i => !formData.product || i.categoryId === formData.product.id);
        let selected = availableIssues.find(i => String(i.id) === String(issueId) || (i.name && i.name.toLowerCase() === String(issueId).toLowerCase()));
        if (!selected) {
            selected = issues.find(i => String(i.id) === String(issueId) || (i.name && i.name.toLowerCase() === String(issueId).toLowerCase()));
        }
        setFormData(prev => ({
            ...prev,
            issue: selected || { id: issueId, name: issueId, categoryId: formData.product?.id || null }
        }));
        if (errors.issue) {
            const newErrors = { ...errors };
            delete newErrors.issue;
            setErrors(newErrors);
        }
    };

    // Quick Pick: Appliance
    const handleQuickAppliance = (type) => {
        let matched = null;
        if (type === 'AC') {
            matched = allProducts.find(p => /air\s*conditioner|\bac\b/i.test(p.name));
        } else if (type === 'Oven') {
            matched = allProducts.find(p => /\boven\b|\bmicrowave\b/i.test(p.name));
        } else if (type === 'Fridge') {
            matched = allProducts.find(p => /refrigerator|fridge/i.test(p.name));
        } else if (type === 'RO') {
            matched = allProducts.find(p => /water\s*filter|water\s*purifier|\bro\b/i.test(p.name));
        }

        if (matched) {
            handleProductChange(matched.id);
        } else {
            const fallbackNames = {
                AC: 'Air Conditioner',
                Oven: 'Oven',
                Fridge: 'Refrigerator',
                RO: 'Water Filter'
            };
            handleProductChange(fallbackNames[type] || type);
        }
    };

    // Quick Pick: Brand
    const handleQuickBrand = (name) => {
        if (name === 'LG') {
            const match = brands.find(b => /\blg\b/i.test(b.name));
            handleBrandChange(match ? match.id : 'LG');
        } else if (name === 'Samsung') {
            const match = brands.find(b => /samsung/i.test(b.name));
            handleBrandChange(match ? match.id : 'Samsung');
        } else if (name === 'Other') {
            const match = brands.find(b => /^other$/i.test(b.name));
            handleBrandChange(match ? match.id : 'Other');
        }
    };

    // Quick Pick: Appliance Type (Subcategory)
    const handleQuickSubcategory = (subIdOrName) => {
        // If an appliance is already selected, search within its subcategories
        if (formData.product && (formData.product.subcategories || []).length > 0) {
            const foundInProduct = (formData.product.subcategories || []).find(s =>
                String(s.id) === String(subIdOrName) ||
                (s.name && s.name.toLowerCase() === String(subIdOrName).toLowerCase()) ||
                getShortSubcategoryName(s.name).toLowerCase() === String(subIdOrName).toLowerCase()
            );
            handleSubcategoryChange(foundInProduct ? foundInProduct.id : subIdOrName);
            return;
        }

        // If no appliance selected yet, find which appliance category owns this subcategory!
        for (const cat of allProducts) {
            const foundSub = (cat.subcategories || []).find(s => 
                String(s.id) === String(subIdOrName) || 
                (s.name && s.name.toLowerCase() === String(subIdOrName).toLowerCase()) ||
                getShortSubcategoryName(s.name).toLowerCase() === String(subIdOrName).toLowerCase()
            );
            if (foundSub) {
                // Set both appliance and subcategory!
                setFormData(prev => ({
                    ...prev,
                    product: cat,
                    subcategory: foundSub,
                    issue: null
                }));
                setErrors(errs => {
                    const e = { ...errs };
                    delete e.product;
                    delete e.issue;
                    return e;
                });
                return;
            }
        }

        // Fallback: set subcategory directly
        handleSubcategoryChange(subIdOrName);
    };

    // Quick Pick: Issue / Complaint
    const handleQuickIssue = (issueName) => {
        const availableIssues = issues.filter(i => !formData.product || i.categoryId === formData.product.id);
        let match = availableIssues.find(i => (i.name || i.title || '').toLowerCase().includes(issueName.toLowerCase()));
        if (!match) {
            match = issues.find(i => (i.name || i.title || '').toLowerCase().includes(issueName.toLowerCase()));
        }

        if (match) {
            handleIssueChange(match.id);
        } else {
            handleIssueChange(issueName);
        }
    };

    const handleTechnicianChange = (techId) => {
        if (techId === '__SMART_ASSIGN__') {
            setFormData(prev => ({
                ...prev,
                assignedTo: '__SMART_ASSIGN__',
                assignedToName: 'Smart Assign Pool',
            }));
            return;
        }
        const tech = technicians.find(t => String(t.id) === String(techId));
        setFormData(prev => ({
            ...prev,
            assignedTo: tech?.id || '',
            assignedToName: tech?.name || ''
        }));
    };

    const toggleTag = (tag) => {
        const newTags = formData.tags.includes(tag)
            ? formData.tags.filter(t => t !== tag)
            : [...formData.tags, tag];
        setFormData(prev => ({ ...prev, tags: newTags }));
    };

    // Inline Creation Handlers
    const handleAccountSave = async (accountData) => {
        try {
            setSubmitting(true);
            let result;
            if (accountData.id) {
                result = await accountsAPI.update(accountData);
            } else {
                result = await accountsAPI.create(accountData);
            }

            // Optimistically sync created/updated account into form & cache without downloading full 2MB accounts payload
            if (result?.id) {
                setCustomers(prev => {
                    const filtered = (prev || []).filter(c => String(c.id) !== String(result.id));
                    const next = [result, ...filtered];
                    masterDataCache.customers = next;
                    masterDataCache.customersFetchedAt = Date.now();
                    return next;
                });
                setFormData(prev => ({ ...prev, customer: result }));
            }

            // Refresh lightweight dropdown list in background so search autocomplete stays current
            accountsAPI.getAll('customer', false, '', { purpose: 'dropdown' }).then(custData => {
                if (!Array.isArray(custData)) return;
                const customersOnly = filterCustomerAccounts(custData);
                masterDataCache.customers = customersOnly;
                masterDataCache.customersFetchedAt = Date.now();
                setCustomers(customersOnly);
            }).catch(() => {});
            setShowCreateModal(null);
            setQuickFormData({});
            alert(`Customer ${accountData.id ? 'updated' : 'created'} successfully!`);
        } catch (err) {
            console.error('Error saving customer account:', err);
            alert('Failed to save customer: ' + err.message);
        } finally {
            setSubmitting(false);
        }
    };


    const handlePropertySave = async (propertyData) => {
        try {
            setSubmitting(true);
            const newProperty = await propertiesAPI.create(propertyData);
            setProperties(prev => [...prev, newProperty]);
            setFormData(prev => ({ ...prev, property: newProperty }));
            setShowCreateModal(null);
            alert('Property added successfully!');
        } catch (err) {
            console.error('Error creating property:', err);
            alert('Failed to create property: ' + err.message);
        } finally {
            setSubmitting(false);
        }
    };

    const handleCreateProduct = async () => {
        try {
            const newProduct = await productsAPI.create(quickFormData);
            setAllProducts([...allProducts, newProduct]);
            setFormData({ ...formData, product: newProduct });
            setShowCreateModal(null);
            setQuickFormData({});
        } catch (err) {
            console.error('Error creating product:', err);
            alert('Failed to create product: ' + err.message);
        }
    };

    const handleCreateBrand = async () => {
        try {
            const newBrand = await brandsAPI.create(quickFormData);
            setBrands([...brands, newBrand]);
            setFormData({ ...formData, brand: newBrand });
            setShowCreateModal(null);
            setQuickFormData({});
        } catch (err) {
            console.error('Error creating brand:', err);
            alert('Failed to create brand: ' + err.message);
        }
    };

    const handleCreateIssue = async () => {
        try {
            const newIssue = await issuesAPI.create(quickFormData);
            setIssues([...issues, newIssue]);
            setFormData({ ...formData, issue: newIssue });
            setShowCreateModal(null);
            setQuickFormData({});
        } catch (err) {
            console.error('Error creating issue:', err);
            alert('Failed to create issue: ' + err.message);
        }
    };

    const validate = () => {
        const newErrors = {};

        if (!formData.jobName.trim()) newErrors.jobName = 'Job name/description is required';
        if (!formData.customer) newErrors.customer = 'Customer is required';
        if (!formData.property) newErrors.property = 'Property is required';
        if (!formData.product) newErrors.product = 'Appliance/Product is required';
        // Brand and Issue might be optional or "Other" could be used, but let's keep required for now
        if (!formData.brand) newErrors.brand = 'Brand is required';
        if (!formData.issue) newErrors.issue = 'Issue is required';
        if (!formData.dueDate) newErrors.dueDate = 'Scheduled Date is required';
        if (!formData.dueTime) newErrors.dueTime = 'Scheduled Time Slot is required';
        if (formData.warranty && !formData.warrantyProof) newErrors.warrantyProof = 'Warranty Proof is required when Under Warranty is checked';
        if (!formData.assignedTo) newErrors.assignedTo = 'Assigned Technician is required';

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async () => {
        if (!validate()) return;

        // Check for duplicate jobs (same customer, appliance, and scheduled date)
        if (!isEdit && Array.isArray(existingJobs) && existingJobs.length > 0) {
            const selectedCustId = formData.customer?.id;
            const selectedAppliance = (formData.product?.name || '').toLowerCase().trim();
            const selectedDate = formData.dueDate;
            
            const duplicate = existingJobs.find(j => {
                const jCustId = j.customer_id || j.customer?.id;
                const jAppliance = (j.appliance || j.category || '').toLowerCase().trim();
                const jDate = j.scheduled_date || j.dueDate;
                
                return String(jCustId) === String(selectedCustId) &&
                       jAppliance === selectedAppliance &&
                       jDate === selectedDate &&
                       j.status !== 'completed' &&
                       j.status !== 'cancelled';
            });
            
            if (duplicate) {
                const confirmMessage = `⚠️ A job (${duplicate.job_number}) for this customer for "${formData.product?.name || 'this appliance'}" is already scheduled on ${selectedDate}.\n\nDo you want to create another duplicate job?`;
                if (typeof window !== 'undefined' && !window.confirm(confirmMessage)) {
                    return; // Abort submission
                }
            }
        }

        setSubmitting(true);

        try {
            // customer_id is now the account id directly — no UUID resolution needed
            const resolvedCustomerId = formData.customer.id;

            // Map to Supabase Schema (snake_case)
            const isSmartAssign = formData.assignedTo === '__SMART_ASSIGN__';
            const assignedTech = technicians.find(t => String(t.id) === String(formData.assignedTo));
            const jobData = {
                // Generated fields will be added by the server if not present
                ...(existingJob?.job_number ? { job_number: existingJob.job_number } : {}),

                // References
                customer_id: resolvedCustomerId,
                customer_name: formData.customer.name,
                technician_id: isSmartAssign ? null : (formData.assignedTo || null),
                technician_name: isSmartAssign ? null : (formData.assignedToName || null),
                job_type: formData.jobType || 'repair',
                is_partner_job: Boolean(isSmartAssign || assignedTech?.app_access === 'service_partner' || existingJob?.is_partner_job),

                // Details
                description: formData.jobName,
                // New jobs created by admin start as 'new_job_request';
                // auto-advance to 'scheduled' when a technician is assigned
                status: (existingJob && existingJob.status) ? existingJob.status : (isSmartAssign ? 'new_job_request' : 'scheduled'),
                priority: 'normal',

                category: formData.product?.name || 'General',
                appliance: formData.product?.name,
                subcategory: formData.subcategory?.name || null,
                brand: formData.brand?.name,
                issue: formData.issue?.name,

                // Dates
                scheduled_date: formData.dueDate || null,
                scheduled_time: formData.dueTime || null,

                // Extra fields
                amount: 0,
                property: formData.property,
                notes: formData.warranty ? `Warranty Claim: ${formData.warrantyProof}\n\n${formData.notes || ''}`.trim() : (formData.notes || ''),
                warranty: formData.warranty,
                warranty_proof: formData.warrantyProof || null,
            };

            // If technician is assigned on a brand-new job, advance to scheduled
            if (jobData.technician_id && jobData.status === 'new_job_request') {
                jobData.status = 'scheduled';
            }

            await onCreate(jobData);
            onClose();
        } catch (err) {
            console.error('Error creating job:', err);
            // setErrors({ submit: err.message });
        } finally {
            setSubmitting(false);
        }
    };


    return (
        <div className="modal-overlay" onClick={onClose} style={{
            paddingTop: 'max(8px, env(safe-area-inset-top, 0px))',
            paddingBottom: 'max(8px, env(safe-area-inset-bottom, 0px))',
            paddingLeft: 'max(8px, env(safe-area-inset-left, 0px))',
            paddingRight: 'max(8px, env(safe-area-inset-right, 0px))'
        }}>
            <div className="modal" onClick={(e) => e.stopPropagation()} style={{
                maxWidth: '750px',
                maxHeight: '94dvh',
                display: 'flex',
                flexDirection: 'column'
            }}>
                {/* Header */}
                <div className="modal-header">
                    <div>
                        <h2 className="modal-title">{isEdit ? 'Edit Job' : 'Create New Job'}</h2>
                        {isEdit && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '4px' }}>
                                <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)' }}>
                                    Job #: {existingJob.job_number}
                                </p>
                                {existingJob.created_at && (
                                    <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-primary)', fontWeight: 500 }}>
                                        Booked: {formatDateTime(existingJob.created_at)} ({formatRelativeTime(existingJob.created_at)})
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                    <button className="btn-icon" onClick={onClose}>
                        <X size={20} />
                    </button>
                </div>

                {/* Body - Scrollable */}
                <div className="modal-body" style={{ flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain' }}>
                    {/* 0. Job ID / SKU (Auto-generated) */}
                    <div className="form-group" style={{ marginBottom: 'var(--spacing-md)' }}>
                        <SystemNumberField
                            label="Job ID / SKU"
                            value={previewJobNumber}
                            placeholder="Auto-generated on save"
                        />
                    </div>

                    {/* 2. Thumbnail Upload */}
                    <div className="form-group">
                        <label className="form-label">Job Thumbnail (Optional)</label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-md)' }}>
                            {formData.thumbnailPreview ? (
                                <img
                                    src={formData.thumbnailPreview}
                                    alt="Thumbnail preview"
                                    style={{
                                        width: '80px',
                                        height: '80px',
                                        objectFit: 'cover',
                                        borderRadius: 'var(--radius-md)',
                                        border: '1px solid var(--border-primary)'
                                    }}
                                />
                            ) : (
                                <div style={{
                                    width: '80px',
                                    height: '80px',
                                    borderRadius: 'var(--radius-md)',
                                    backgroundColor: 'var(--bg-secondary)',
                                    border: '1px dashed var(--border-primary)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: 'var(--text-tertiary)'
                                }}>
                                    <ImageIcon size={24} />
                                </div>
                            )}
                            <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
                                <Upload size={16} />
                                Upload Image
                                <input
                                    type="file"
                                    accept="image/*"
                                    onChange={handleThumbnailChange}
                                    style={{ display: 'none' }}
                                />
                            </label>
                        </div>
                    </div>

                    {/* 2. Customer Selection */}
                    <div className="form-group">
                        <label className="form-label">Customer *</label>
                        <div style={{ display: 'flex', gap: 'var(--spacing-sm)' }}>
                            <div style={{ flex: 1, border: errors.customer ? '1px solid var(--color-danger)' : undefined, borderRadius: 'var(--radius-md)' }}>
                                <AutocompleteSearch
                                    placeholder={loadingStates.customers ? 'Loading customers...' : 'Search customer by name or phone...'}
                                    value={customerSearchTerm}
                                    onChange={(val) => {
                                        setCustomerSearchTerm(val);
                                        if (!val && formData.customer) {
                                            setFormData(prev => ({ ...prev, customer: null, property: null }));
                                            if (errors.customer) {
                                                setErrors(prev => { const e = {...prev}; delete e.customer; return e; });
                                            }
                                        }
                                    }}
                                    suggestions={customers.map(c => ({
                                        ...c,
                                        displayText: `${c.name} ${c.phone || c.mobile ? `- ${formatMobileNumber(c.phone || c.mobile)}` : ''}`
                                    }))}
                                    searchKey="displayText"
                                    onSelect={(selected) => {
                                        setCustomerSearchTerm(selected.displayText);
                                        handleCustomerChange(selected.id);
                                        setErrors(prev => { const e = {...prev}; delete e.customer; return e; });
                                    }}
                                    loading={loadingStates.customers}
                                />
                            </div>
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => {
                                    setShowCreateModal('customer');
                                    setQuickFormData({});
                                }}
                                title="Create new customer"
                            >
                                <Plus size={16} />
                            </button>
                        </div>
                        {errors.customer && <span style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)' }}>{errors.customer}</span>}

                        {/* Full Customer (Account) Creation Form */}
                        {showCreateModal === 'customer' && (
                            <NewAccountForm
                                onClose={() => {
                                    setShowCreateModal(null);
                                    setQuickFormData({});
                                }}
                                onSave={handleAccountSave}
                                preselectedType="customers"
                                groups={groups}
                                onGroupCreated={async () => {
                                    const updatedGroups = await accountGroupsAPI.getAll();
                                    setGroups(updatedGroups);
                                }}
                            />
                        )}

                        {/* Customer Info Card */}
                        {formData.customer && (
                            <div style={{
                                marginTop: 'var(--spacing-sm)',
                                padding: 'var(--spacing-sm)',
                                backgroundColor: 'var(--bg-secondary)',
                                borderRadius: 'var(--radius-sm)',
                                fontSize: 'var(--font-size-sm)',
                                display: 'flex',
                                justifyContent: 'space-between'
                            }}>
                                <div>
                                    <div><strong>Phone:</strong> {formData.customer.mobile || formData.customer.phone ? formatMobileNumber(formData.customer.mobile || formData.customer.phone) : 'N/A'}</div>
                                    <div><strong>Email:</strong> {formData.customer.email || 'N/A'}</div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                    <div><strong>Jobs Done:</strong> {formData.customer.jobs_done !== undefined ? formData.customer.jobs_done : 'Loading...'}</div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* 3. Property Selection */}
                    <div className="form-group">
                        <label className="form-label">Property / Address *</label>
                        <div style={{ display: 'flex', gap: '8px' }}>
                            <div style={{ flex: 1 }}>
                                <select
                                    className="form-select"
                                    value={formData.property?.id || ''}
                                    onChange={(e) => handlePropertyChange(e.target.value)}
                                    onBlur={() => { if (!formData.property) setErrors(prev => ({ ...prev, property: 'Property is required' })); else setErrors(prev => { const e = {...prev}; delete e.property; return e; }); }}
                                    disabled={!formData.customer}
                                    style={{ borderColor: errors.property ? 'var(--color-danger)' : undefined }}
                                >
                                    <option value="">
                                        {!formData.customer ? 'Select customer first' : (loadingStates.properties ? 'Loading addresses...' : 'Select property...')}
                                    </option>
                                    {properties.map(property => {
                                        let addrStr = '';
                                        if (typeof property.address === 'string') {
                                            addrStr = property.address;
                                        } else if (property.address?.line1) {
                                            addrStr = property.address.line1;
                                        }
                                        const dbAddrStr = [property.flat_number, property.building_name, addrStr, property.locality].filter(Boolean).join(', ');
                                        const displayLabel = dbAddrStr || property.property_name || property.label || `Property #${String(property.id).slice(0, 6)}`;
                                        return (
                                            <option key={property.id} value={property.id}>
                                                {displayLabel}
                                            </option>
                                        );
                                    })}
                                </select>
                            </div>
                            {formData.customer && (
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => {
                                        setShowCreateModal('property');
                                    }}
                                    title="Create new property"
                                >
                                    <Plus size={16} />
                                </button>
                            )}
                        </div>
                        {!formData.property && formData.customer && properties.length === 0 && !loadingStates.properties && (
                            <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                                No properties found. Click the <strong>+</strong> button next to the dropdown to add a property.
                            </p>
                        )}
                        {errors.property && <span style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)' }}>{errors.property}</span>}

                        {showCreateModal === 'property' && (
                            <PropertyForm
                                customerId={formData.customer?.id}
                                onClose={() => setShowCreateModal(null)}
                                onSave={handlePropertySave}
                            />
                        )}



                        {formData.property && (
                            <div style={{ marginTop: 'var(--spacing-xs)', fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)' }}>
                                {formData.property.address?.line1 ?
                                    `${formData.property.address.line1}, ${formData.property.address.locality || ''}` :
                                    (formData.property.address || '')}
                            </div>
                        )}
                        {/* Show visitor's booking address as a hint when property not yet matched */}
                        {!formData.property && bookingAddressHint && (
                            <div style={{
                                marginTop: 'var(--spacing-xs)',
                                fontSize: 'var(--font-size-xs)',
                                color: 'var(--color-warning, #f59e0b)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px'
                            }}>
                                📍 Visitor’s address: {bookingAddressHint}
                            </div>
                        )}
                    </div>

                    <div style={{ height: '1px', backgroundColor: 'var(--border-primary)', margin: 'var(--spacing-md) 0' }} />

                    {/* Row 1: Appliance & Brand (Searchable + Quick Picks) */}
                    <div className="form-grid-2col" style={{ gap: 'var(--spacing-md)' }}>
                        {/* 4. Product/Appliance */}
                        <div className="form-group" style={{ marginBottom: 0 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-xs)' }}>
                                <label className="form-label" style={{ marginBottom: 0 }}>Appliance *</label>
                            </div>
                            <SearchableSelect
                                id="job-appliance-select"
                                placeholder={loadingStates.websiteSettings ? 'Loading appliances...' : 'Select or search appliance...'}
                                options={allProducts.map(cat => ({
                                    value: cat.id,
                                    label: cat.name,
                                    isOperational: cat.isOperational
                                }))}
                                value={formData.product?.id || ''}
                                onChange={(val) => handleProductChange(val)}
                                onBlur={() => {
                                    if (!formData.product) setErrors(prev => ({ ...prev, product: 'Appliance is required' }));
                                    else setErrors(prev => { const e = {...prev}; delete e.product; return e; });
                                }}
                                error={!!errors.product}
                            />

                            {/* Appliance Quick Picks */}
                            <div className="quick-picks-container">
                                <span className="quick-pick-label">Quick:</span>
                                {[
                                    { key: 'AC', label: 'AC', tip: 'Air Conditioner', isSel: formData.product && /air\s*conditioner|\bac\b/i.test(formData.product.name) },
                                    { key: 'Oven', label: 'Oven', tip: 'Oven / Microwave', isSel: formData.product && /\boven\b|\bmicrowave\b/i.test(formData.product.name) },
                                    { key: 'Fridge', label: 'Fridge', tip: 'Refrigerator', isSel: formData.product && /refrigerator|fridge/i.test(formData.product.name) },
                                    { key: 'RO', label: 'RO', tip: 'Water Filter / Purifier', isSel: formData.product && /water\s*filter|water\s*purifier|\bro\b/i.test(formData.product.name) }
                                ].map(qp => (
                                    <button
                                        key={qp.key}
                                        type="button"
                                        onClick={() => handleQuickAppliance(qp.key)}
                                        title={qp.tip}
                                        className={`quick-pick-btn ${qp.isSel ? 'active' : ''}`}
                                    >
                                        {qp.label}
                                    </button>
                                ))}
                            </div>
                            {errors.product && <span style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)', display: 'block', marginTop: '4px' }}>{errors.product}</span>}

                            {/* Inline Product Creation Form */}
                            {showCreateModal === 'product' && (
                                <div style={{
                                    marginTop: 'var(--spacing-sm)',
                                    padding: 'var(--spacing-md)',
                                    border: '2px solid var(--color-primary)',
                                    borderRadius: 'var(--radius-md)',
                                    backgroundColor: 'var(--bg-secondary)'
                                }}>
                                    <h4 style={{ fontSize: 'var(--font-size-base)', marginBottom: 'var(--spacing-sm)' }}>Add New Product</h4>
                                    <div style={{ display: 'grid', gap: 'var(--spacing-sm)' }}>
                                        <input
                                            type="text"
                                            className="form-input"
                                            placeholder="Product Name *"
                                            value={quickFormData.name || ''}
                                            onChange={(e) => setQuickFormData({ ...quickFormData, name: e.target.value })}
                                        />
                                        <input
                                            type="text"
                                            className="form-input"
                                            placeholder="Category (e.g., Washing Machine, AC) *"
                                            value={quickFormData.category || ''}
                                            onChange={(e) => setQuickFormData({ ...quickFormData, category: e.target.value })}
                                        />
                                        <div style={{ display: 'flex', gap: 'var(--spacing-sm)', marginTop: 'var(--spacing-xs)' }}>
                                            <button
                                                type="button"
                                                className="btn btn-primary"
                                                onClick={handleCreateProduct}
                                                disabled={!quickFormData.name || !quickFormData.category}
                                            >
                                                <Save size={16} />
                                                Create
                                            </button>
                                            <button
                                                type="button"
                                                className="btn btn-secondary"
                                                onClick={() => {
                                                    setShowCreateModal(null);
                                                    setQuickFormData({});
                                                }}
                                            >
                                                <X size={16} />
                                                Cancel
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* 5. Brand */}
                        <div className="form-group" style={{ marginBottom: 0 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-xs)' }}>
                                <label className="form-label" style={{ marginBottom: 0 }}>Brand *</label>
                            </div>
                            <SearchableSelect
                                id="job-brand-select"
                                placeholder={loadingStates.brands ? 'Loading brands...' : 'Select or search brand...'}
                                options={brands.map(brand => ({
                                    value: brand.id,
                                    label: brand.name
                                }))}
                                value={formData.brand?.id || formData.brand?.name || ''}
                                onChange={(val) => handleBrandChange(val)}
                                onBlur={() => {
                                    if (!formData.brand) setErrors(prev => ({ ...prev, brand: 'Brand is required' }));
                                    else setErrors(prev => { const e = {...prev}; delete e.brand; return e; });
                                }}
                                error={!!errors.brand}
                                allowCustom={true}
                            />

                            {/* Brand Quick Picks */}
                            <div className="quick-picks-container">
                                <span className="quick-pick-label">Quick:</span>
                                {[
                                    { key: 'LG', label: 'LG', isSel: formData.brand && /\blg\b/i.test(formData.brand.name) },
                                    { key: 'Samsung', label: 'Samsung', isSel: formData.brand && /samsung/i.test(formData.brand.name) },
                                    { key: 'Other', label: 'Other', isSel: formData.brand && /^other$/i.test(formData.brand.name) }
                                ].map(qp => (
                                    <button
                                        key={qp.key}
                                        type="button"
                                        onClick={() => handleQuickBrand(qp.key)}
                                        className={`quick-pick-btn ${qp.isSel ? 'active' : ''}`}
                                    >
                                        {qp.label}
                                    </button>
                                ))}
                            </div>
                            {errors.brand && <span style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)', display: 'block', marginTop: '4px' }}>{errors.brand}</span>}

                            {/* Inline Brand Creation Form */}
                            {showCreateModal === 'brand' && (
                                <div style={{
                                    marginTop: 'var(--spacing-sm)',
                                    padding: 'var(--spacing-md)',
                                    border: '2px solid var(--color-primary)',
                                    borderRadius: 'var(--radius-md)',
                                    backgroundColor: 'var(--bg-secondary)'
                                }}>
                                    <h4 style={{ fontSize: 'var(--font-size-base)', marginBottom: 'var(--spacing-sm)' }}>Add New Brand</h4>
                                    <div style={{ display: 'grid', gap: 'var(--spacing-sm)' }}>
                                        <input
                                            type="text"
                                            className="form-input"
                                            placeholder="Brand Name *"
                                            value={quickFormData.name || ''}
                                            onChange={(e) => setQuickFormData({ ...quickFormData, name: e.target.value })}
                                        />
                                        <div style={{ display: 'flex', gap: 'var(--spacing-sm)', marginTop: 'var(--spacing-xs)' }}>
                                            <button
                                                type="button"
                                                className="btn btn-primary"
                                                onClick={handleCreateBrand}
                                                disabled={!quickFormData.name}
                                            >
                                                <Save size={16} />
                                                Create
                                            </button>
                                            <button
                                                type="button"
                                                className="btn btn-secondary"
                                                onClick={() => {
                                                    setShowCreateModal(null);
                                                    setQuickFormData({});
                                                }}
                                            >
                                                <X size={16} />
                                                Cancel
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Row 2: Appliance Type & Issue / Complaint (Searchable + Quick Picks) */}
                    <div className="form-grid-2col" style={{ gap: 'var(--spacing-md)', marginTop: 'var(--spacing-md)' }}>
                        {/* 6. Appliance Type (subcategory) */}
                        <div className="form-group" style={{ marginBottom: 0 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-xs)' }}>
                                <label className="form-label" style={{ marginBottom: 0 }}>Appliance Type</label>
                            </div>
                            <SearchableSelect
                                id="job-subcategory-select"
                                placeholder={
                                    !formData.product 
                                        ? 'Select appliance first' 
                                        : (formData.product.subcategories || []).length === 0 
                                            ? 'Not applicable for this appliance' 
                                            : 'Select or search type...'
                                }
                                disabled={!formData.product || (formData.product.subcategories || []).length === 0}
                                options={(formData.product?.subcategories || []).map(sub => ({
                                    value: sub.id,
                                    label: sub.name,
                                    sublabel: getShortSubcategoryName(sub.name) !== sub.name ? getShortSubcategoryName(sub.name) : undefined
                                }))}
                                value={formData.subcategory?.id || formData.subcategory?.name || ''}
                                onChange={(val) => handleSubcategoryChange(val)}
                                allowCustom={true}
                            />

                            {/* Appliance Type Quick Picks (Shorter versions) */}
                            <div className="quick-picks-container">
                                <span className="quick-pick-label">Quick:</span>
                                {formData.product && (formData.product.subcategories || []).length > 0 ? (
                                    (formData.product.subcategories || []).map(sub => {
                                        const shortName = getShortSubcategoryName(sub.name);
                                        const isSel = String(formData.subcategory?.id) === String(sub.id) || formData.subcategory?.name === sub.name;
                                        return (
                                            <button
                                                key={sub.id}
                                                type="button"
                                                onClick={() => handleQuickSubcategory(sub.id)}
                                                title={sub.name}
                                                className={`quick-pick-btn ${isSel ? 'active' : ''}`}
                                            >
                                                {shortName}
                                            </button>
                                        );
                                    })
                                ) : formData.product ? (
                                    <span style={{ fontSize: '11px', color: 'var(--text-tertiary, #94a3b8)', fontStyle: 'italic' }}>
                                        None for this appliance
                                    </span>
                                ) : (
                                    [
                                        { label: 'Split AC', value: 'Split AC' },
                                        { label: 'Window AC', value: 'Window AC' },
                                        { label: 'Front Load', value: 'Front Load' },
                                        { label: 'Double Door', value: 'Double Door' },
                                        { label: 'RO', value: 'RO' }
                                    ].map(item => (
                                        <button
                                            key={item.label}
                                            type="button"
                                            onClick={() => handleQuickSubcategory(item.value)}
                                            className="quick-pick-btn"
                                        >
                                            {item.label}
                                        </button>
                                    ))
                                )}
                            </div>
                        </div>

                        {/* 7. Issue / Complaint */}
                        <div className="form-group" style={{ marginBottom: 0 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-xs)' }}>
                                <label className="form-label" style={{ marginBottom: 0 }}>Issue / Complaint *</label>
                            </div>
                            <SearchableSelect
                                id="job-issue-select"
                                placeholder={loadingStates.websiteSettings ? 'Loading issues...' : (formData.product ? 'Select or search issue...' : 'Select appliance first')}
                                options={issues.filter(i => !formData.product || i.categoryId === formData.product.id).map(issue => ({
                                    value: issue.id,
                                    label: issue.name || issue.title
                                }))}
                                value={formData.issue?.id || formData.issue?.name || ''}
                                onChange={(val) => handleIssueChange(val)}
                                onBlur={() => {
                                    if (!formData.issue) setErrors(prev => ({ ...prev, issue: 'Issue is required' }));
                                    else setErrors(prev => { const e = {...prev}; delete e.issue; return e; });
                                }}
                                error={!!errors.issue}
                                allowCustom={true}
                            />

                            {/* Issue Quick Picks */}
                            <div className="quick-picks-container">
                                <span className="quick-pick-label">Quick:</span>
                                {[
                                    { key: 'Not Cooling', label: 'Not Cooling', isSel: formData.issue && /not\s*cooling/i.test(formData.issue.name || formData.issue.title || '') },
                                    { key: 'Not Heating', label: 'Not Heating', isSel: formData.issue && /not\s*heating/i.test(formData.issue.name || formData.issue.title || '') },
                                    { key: 'Not Sure', label: 'Not Sure', isSel: formData.issue && /not\s*sure/i.test(formData.issue.name || formData.issue.title || '') }
                                ].map(qp => (
                                    <button
                                        key={qp.key}
                                        type="button"
                                        onClick={() => handleQuickIssue(qp.key)}
                                        className={`quick-pick-btn ${qp.isSel ? 'active' : ''}`}
                                    >
                                        {qp.label}
                                    </button>
                                ))}
                            </div>
                            {errors.issue && <span style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)', display: 'block', marginTop: '4px' }}>{errors.issue}</span>}

                            {/* Inline Issue Creation Form */}
                            {showCreateModal === 'issue' && (
                                <div style={{
                                    marginTop: 'var(--spacing-sm)',
                                    padding: 'var(--spacing-md)',
                                    border: '2px solid var(--color-primary)',
                                    borderRadius: 'var(--radius-md)',
                                    backgroundColor: 'var(--bg-secondary)'
                                }}>
                                    <h4 style={{ fontSize: 'var(--font-size-base)', marginBottom: 'var(--spacing-sm)' }}>Add New Issue</h4>
                                    <div style={{ display: 'grid', gap: 'var(--spacing-sm)' }}>
                                        <input
                                            type="text"
                                            className="form-input"
                                            placeholder="Issue Title *"
                                            value={quickFormData.title || ''}
                                            onChange={(e) => setQuickFormData({ ...quickFormData, title: e.target.value })}
                                        />
                                        <input
                                            type="text"
                                            className="form-input"
                                            placeholder="Category (Optional)"
                                            value={quickFormData.category || ''}
                                            onChange={(e) => setQuickFormData({ ...quickFormData, category: e.target.value })}
                                        />
                                        <div style={{ display: 'flex', gap: 'var(--spacing-sm)', marginTop: 'var(--spacing-xs)' }}>
                                            <button
                                                type="button"
                                                className="btn btn-primary"
                                                onClick={handleCreateIssue}
                                                disabled={!quickFormData.title}
                                            >
                                                <Save size={16} />
                                                Create
                                            </button>
                                            <button
                                                type="button"
                                                className="btn btn-secondary"
                                                onClick={() => {
                                                    setShowCreateModal(null);
                                                    setQuickFormData({});
                                                }}
                                            >
                                                <X size={16} />
                                                Cancel
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="form-group">
                        <label className="form-label">Job Notes / Description</label>
                        <textarea
                            className="form-input"
                            rows="3"
                            placeholder="Add any extra text, details, description, or notes related to the job..."
                            value={formData.notes || ''}
                            onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                        />
                    </div>

                    <div className="form-grid-2col" style={{ gap: 'var(--spacing-md)' }}>
                        {/* 8. Warranty */}
                        <div className="form-group">
                            <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-sm)', cursor: 'pointer', height: '100%', paddingTop: '24px' }}>
                                <input
                                    type="checkbox"
                                    checked={formData.warranty}
                                    onChange={(e) => setFormData({ ...formData, warranty: e.target.checked })}
                                    style={{ width: '18px', height: '18px' }}
                                />
                                <span className="form-label" style={{ marginBottom: 0 }}>Under Warranty</span>
                            </label>
                        </div>
                        {/* 9. Warranty Proof */}
                        {formData.warranty && (
                            <div className="form-group">
                                <label className="form-label">Warranty Proof (Invoice / AMC / Rental) *</label>
                                <select
                                    className="form-select"
                                    value={formData.warrantyProof}
                                    onChange={(e) => setFormData({ ...formData, warrantyProof: e.target.value })}
                                    style={{ borderColor: errors.warrantyProof ? 'var(--color-danger)' : undefined }}
                                >
                                    <option value="">{loadingStates.warrantyData ? 'Loading...' : 'Select Contract / Invoice'}</option>
                                    
                                    {warrantyOptions.invoices.length > 0 && (
                                        <optgroup label="Recent Invoices (90 Days)">
                                            {warrantyOptions.invoices.map(inv => {
                                                const invNum = inv.invoice_number || inv.transaction_number || inv.id;
                                                const invAmt = inv.total_amount || inv.amount || 0;
                                                return (
                                                    <option key={`inv-${inv.id}`} value={`Invoice #${invNum}`}>
                                                        Invoice #{invNum} ({new Date(inv.date || inv.created_at).toLocaleDateString()}) - ₹{invAmt}
                                                    </option>
                                                );
                                            })}
                                        </optgroup>
                                    )}

                                    {warrantyOptions.amcs.length > 0 && (
                                        <optgroup label="Active AMC Contracts">
                                            {warrantyOptions.amcs.map(amc => (
                                                <option key={`amc-${amc.id}`} value={`AMC: ${amc.plan_name || amc.category}`}>
                                                    AMC: {amc.plan_name || amc.category} (Ends {new Date(amc.end_date).toLocaleDateString()})
                                                </option>
                                            ))}
                                        </optgroup>
                                    )}

                                    {warrantyOptions.rentals.length > 0 && (
                                        <optgroup label="Active Rental Contracts">
                                            {warrantyOptions.rentals.map(rental => (
                                                <option key={`rental-${rental.id}`} value={`Rental: ${rental.product_name || rental.product_type}`}>
                                                    Rental: {rental.product_name || rental.product_type} (Ends {new Date(rental.end_date).toLocaleDateString()})
                                                </option>
                                            ))}
                                        </optgroup>
                                    )}

                                    {/* Fallback to allow custom text if existing job had a free text value not in the dropdown */}
                                    {formData.warrantyProof && 
                                     !warrantyOptions.invoices.find(i => `Invoice #${i.invoice_number || i.transaction_number || i.id}` === formData.warrantyProof) &&
                                     !warrantyOptions.amcs.find(a => `AMC: ${a.plan_name || a.category}` === formData.warrantyProof) &&
                                     !warrantyOptions.rentals.find(r => `Rental: ${r.product_name || r.product_type}` === formData.warrantyProof) &&
                                    (
                                        <optgroup label="Custom / Legacy">
                                            <option value={formData.warrantyProof}>{formData.warrantyProof}</option>
                                        </optgroup>
                                    )}
                                </select>
                                {errors.warrantyProof && <span style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)' }}>{errors.warrantyProof}</span>}
                            </div>
                        )}
                    </div>

                    <div style={{ height: '1px', backgroundColor: 'var(--border-primary)', margin: 'var(--spacing-md) 0' }} />

                    <div className="form-grid-2col" style={{ gap: 'var(--spacing-md)' }}>
                        {/* 10. Due Date & Time Slot */}
                        <div className="form-group">
                            <label className="form-label">Scheduled Date & Time *</label>
                            <div className="datetime-flex-container" style={{ display: 'flex', gap: 'var(--spacing-sm)' }}>
                                <input
                                    type="date"
                                    className="form-input custom-date-picker"
                                    value={formData.dueDate}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setFormData(prev => ({ ...prev, dueDate: val }));
                                        if (val) setErrors(prev => { const next = { ...prev }; delete next.dueDate; return next; });
                                    }}
                                    onBlur={() => { if (!formData.dueDate) setErrors(prev => ({ ...prev, dueDate: 'Scheduled Date is required' })); else setErrors(prev => { const e = {...prev}; delete e.dueDate; return e; }); }}
                                    style={{ flex: 1, minWidth: 0, colorScheme: 'dark', borderColor: errors.dueDate ? 'var(--color-danger)' : undefined }}
                                />

                                <select
                                    className="form-select"
                                    value={formData.dueTime}
                                    disabled={!formData.dueDate}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setFormData(prev => ({ ...prev, dueTime: val }));
                                        if (val) setErrors(prev => { const next = { ...prev }; delete next.dueTime; return next; });
                                    }}
                                    onBlur={() => { if (!formData.dueTime) setErrors(prev => ({ ...prev, dueTime: 'Time Slot is required' })); else setErrors(prev => { const e = {...prev}; delete e.dueTime; return e; }); }}
                                    style={{ flex: 1, minWidth: 0, colorScheme: 'dark', borderColor: errors.dueTime ? 'var(--color-danger)' : undefined }}
                                >
                                    <option value="">
                                        {!formData.dueDate
                                            ? 'Select date first'
                                            : fetchingSlots
                                                ? 'Loading slots...'
                                                : availableSlots.length === 0
                                                    ? 'No slots available'
                                                    : 'Select Time Slot'}
                                    </option>
                                    {formData.dueTime &&
                                     existingJob?.scheduled_time === formData.dueTime &&
                                     !availableSlots.some(s => (s.label || `${s.startTime}–${s.endTime}`) === formData.dueTime) && (
                                        <option value={formData.dueTime}>{formData.dueTime}</option>
                                    )}
                                    {availableSlots.map(slot => {
                                        const slotLabel = slot.label || `${slot.startTime}–${slot.endTime}`;
                                        return (
                                            <option key={slot.id || slotLabel} value={slotLabel}>
                                                {slotLabel}
                                            </option>
                                        );
                                    })}
                                </select>
                            </div>
                            {(errors.dueDate || errors.dueTime) && (
                                <span style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)' }}>
                                    {errors.dueDate || errors.dueTime}
                                </span>
                            )}
                        </div>

                        {/* 11. Job Classification & Assign Worker */}
                        <div className="form-group">
                            <label className="form-label">Job Classification (Warranty Policy)</label>
                            <select
                                className="form-select"
                                value={formData.jobType || 'repair'}
                                onChange={(e) => setFormData(prev => ({ ...prev, jobType: e.target.value }))}
                                style={{ marginBottom: '10px' }}
                            >
                                <option value="repair">Repair Job (90-Day Warranty)</option>
                                <option value="service">Service / Maintenance (No Warranty)</option>
                                <option value="install">Installation (No Warranty)</option>
                                <option value="uninstall">Uninstallation (No Warranty)</option>
                            </select>

                            <label className="form-label">Assign Technician / Service Partner *</label>
                            <select
                                className="form-select"
                                value={formData.assignedTo}
                                onChange={(e) => handleTechnicianChange(e.target.value)}
                                onBlur={() => { if (!formData.assignedTo) setErrors(prev => ({ ...prev, assignedTo: 'Technician is required' })); else setErrors(prev => { const e = {...prev}; delete e.assignedTo; return e; }); }}
                                style={{ borderColor: errors.assignedTo ? 'var(--color-danger)' : undefined }}
                            >
                                <option value="">{loadingStates.technicians ? 'Loading technicians...' : 'Select Worker or Smart Assign'}</option>
                                <option value="__SMART_ASSIGN__">⚡ Smart Assign / Partner Offer Pool (No Immediate Assignment)</option>
                                {technicians.filter(tech => (tech.is_active !== false && !tech.is_fired) || tech.id === formData.assignedTo).map(tech => (
                                    <option key={tech.id} value={tech.id}>
                                        {tech.name} {tech.app_access === 'service_partner' ? '[Service Partner]' : '[Tech]'} {tech.status === 'busy' ? '(Busy)' : ''}
                                    </option>
                                ))}
                            </select>
                            {errors.assignedTo && <span style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)' }}>{errors.assignedTo}</span>}
                        </div>
                    </div>

                    {/* Job Name — auto-filled last after all inputs are set */}
                    <div style={{ height: '1px', backgroundColor: 'var(--border-primary)', margin: 'var(--spacing-md) 0' }} />
                    <div className="form-group" style={{ marginBottom: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                            <div>
                                <label className="form-label" style={{ marginBottom: 0 }}>Job Name *</label>
                                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '2px' }}>Auto-generated from your selections above</div>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setJobNameManuallyEdited(false);
                                    const auto = buildAutoJobName(
                                        formData.warranty,
                                        formData.subcategory,
                                        formData.product,
                                        formData.issue,
                                        formData.property
                                    );
                                    if (auto) setFormData(prev => ({ ...prev, jobName: auto }));
                                }}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '11px', color: 'var(--color-primary)', display: 'flex', alignItems: 'center', gap: '3px', padding: '2px 6px', borderRadius: '4px', backgroundColor: 'rgba(99,102,241,0.1)', whiteSpace: 'nowrap' }}
                                title="Auto-fill: [Repeat Job] [Appliance Type] [Issue] [Locality]"
                            >
                                ✨ Re-generate
                            </button>
                        </div>
                        <input
                            type="text"
                            className="form-input"
                            placeholder="e.g., Split AC Not Cooling Andheri W"
                            value={formData.jobName}
                            onChange={(e) => {
                                setJobNameManuallyEdited(true);
                                setFormData(prev => ({ ...prev, jobName: e.target.value }));
                            }}
                            style={{ fontWeight: 600 }}
                        />
                        {!jobNameManuallyEdited && (formData.subcategory || formData.issue || formData.property) && (
                            <div style={{ fontSize: '11px', color: 'var(--color-success)', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                ✓ Auto-filled: <strong>{formData.warranty ? 'Repeat Job · ' : ''}</strong>Appliance Type · Issue · Locality
                            </div>
                        )}
                        {jobNameManuallyEdited && (
                            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '3px' }}>
                                Manually edited — click ✨ Re-generate to reset to auto format
                            </div>
                        )}
                        {errors.jobName && <span style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)' }}>{errors.jobName}</span>}
                    </div>
                </div >

                {/* Footer - Fixed */}
                <div className="modal-footer" style={{ 
                    borderTop: '1px solid var(--border-primary)', 
                    paddingTop: 'var(--spacing-md)',
                    paddingBottom: 'max(16px, env(safe-area-inset-bottom, 16px))'
                }}>
                    <button className="btn btn-secondary" onClick={onClose} disabled={submitting}>
                        Cancel
                    </button>
                    <button className="btn btn-primary" onClick={handleSubmit} disabled={submitting}>
                        {submitting ? (
                            <>
                                <Loader2 className="animate-spin" size={16} />
                                Creating...
                            </>
                        ) : (
                            <>
                                <Save size={16} />
                                {isEdit ? 'Update Job' : 'Create Job'}
                            </>
                        )}
                    </button>
                </div>

                <style jsx>{`
                    .quick-picks-container {
                        display: flex;
                        flex-wrap: wrap;
                        align-items: center;
                        gap: 6px;
                        margin-top: 6px;
                    }
                    .quick-pick-label {
                        font-size: 11px;
                        color: var(--text-tertiary, #94a3b8);
                        font-weight: 600;
                        user-select: none;
                        -webkit-user-select: none;
                        letter-spacing: 0.02em;
                        text-transform: uppercase;
                        margin-right: 2px;
                    }
                    .quick-pick-btn {
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        padding: 3px 9px;
                        font-size: 11.5px;
                        line-height: 16px;
                        font-weight: 500;
                        border-radius: 9999px;
                        border: 1px solid var(--border-secondary, rgba(255, 255, 255, 0.12));
                        background-color: var(--bg-secondary, rgba(255, 255, 255, 0.04));
                        color: var(--text-secondary, #cbd5e1);
                        cursor: pointer;
                        touch-action: manipulation;
                        -webkit-tap-highlight-color: transparent;
                        transition: all 0.15s ease;
                        white-space: nowrap;
                        user-select: none;
                        -webkit-user-select: none;
                    }
                    .quick-pick-btn:hover:not(.active) {
                        background-color: rgba(255, 255, 255, 0.08);
                        border-color: rgba(255, 255, 255, 0.22);
                        color: #ffffff;
                    }
                    .quick-pick-btn:active {
                        transform: scale(0.96);
                    }
                    .quick-pick-btn.active {
                        border-color: var(--color-primary, #38bdf8);
                        background-color: rgba(56, 189, 248, 0.16);
                        color: var(--color-primary, #38bdf8);
                        font-weight: 600;
                    }

                    @media (max-width: 768px) {
                        .quick-picks-container {
                            gap: 7px;
                            margin-top: 8px;
                        }
                        .quick-pick-btn {
                            min-height: 36px;
                            padding: 6px 13px;
                            font-size: 13px;
                            line-height: 20px;
                        }
                    }
                `}</style>
            </div>
        </div>
    );
}

export default CreateJobForm;
