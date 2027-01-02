'use client'

import { useState, useEffect, useRef } from 'react';
import { X, Upload, Trash2, Plus, AlertCircle, UserPlus, Loader2 } from 'lucide-react';
import { coaFieldMappings } from '@/lib/data/accountingData';
import GroupCreationModal from './GroupCreationModal';
import { accountGroupsAPI } from '@/lib/adminAPI';
import ConfirmDialog from '@/app/admin/components/common/ConfirmDialog';
import SystemNumberField, { useVoucherPreview } from '@/app/admin/components/common/SystemNumberField';
import {
    checkDuplicateName,
    getRequiredFields,
    validateAccountData,
    generateInitialsAvatar,
    getGroupPath
} from '@/lib/utils/accountHelpers';
import { validateMobileNumber, validateEmail, validateGSTIN, validatePAN, validateIFSC, formatMobileNumber } from '@/lib/utils/validation';
import dynamic from 'next/dynamic';
import LocalityCombobox from '@/components/common/LocalityCombobox';
import { getLocalityForPincode } from '@/lib/data/mumbaiLocalities';

const getTodayLocalDate = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

const getDefaultFYStartDate = () => {
    const now = new Date();
    const fyYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    return `${fyYear}-04-01`;
};

const ClientPinDropMap = dynamic(() => import('@/components/common/PinDropMap'), {
    ssr: false,
    loading: () => <div style={{ height: '200px', borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px dashed rgba(99,102,241,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-tertiary)', fontSize: 13 }}>🗺️ Loading map...</div>
});

function NewAccountForm({ onClose, onSave, preselectedType = null, groups: propGroups = [], onGroupCreated, initialData = null, ledgers = [], saving = false }) {
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [imageUploading, setImageUploading] = useState(false);
    const submittingRef = useRef(false);
    const isBusy = Boolean(saving || isSubmitting || imageUploading);

    // Common fields
    const [formData, setFormData] = useState({
        sku: initialData?.sku || '',
        name: initialData?.name || '',
        alias: initialData?.alias || '',
        under: initialData?.under || preselectedType || '',
        openingBalance: initialData?.opening_balance || 0,
        balanceType: initialData?.balance_type || 'dr',
        asOnDate: initialData?.as_on_date || getDefaultFYStartDate(),

        // Dynamic fields will be added based on 'under' selection
        accountImage: initialData?.accountImage || initialData?.image_url || null,
        contactPerson: initialData?.contact_person || '',
        mobile: formatMobileNumber(initialData?.mobile || ''),
        alternateMobile: formatMobileNumber(initialData?.alternate_mobile || ''),
        email: initialData?.email || '',
        mailingName: initialData?.mailing_name || '',

        // GST Registration (Optional for all account types)
        gstRegistration: !!initialData?.gstin,
        gstin: initialData?.gstin || '',
        pan: initialData?.pan || '',
        stateName: initialData?.state_name || '',
        country: initialData?.country || 'India',

        // Customer description (stored in mailing_address DB column)
        customerDescription: initialData?.mailing_address || '',

        // Credit fields
        creditLimit: initialData?.credit_limit || 0,
        creditPeriod: initialData?.credit_period || 0,
        priceLevel: initialData?.price_level || 'default',

        // Bank fields
        accountNumber: initialData?.account_number || '',
        bankName: initialData?.bank_name || '',
        branch: initialData?.branch || '',
        ifscCode: initialData?.ifsc_code || '',
        micrCode: initialData?.micr_code || '',
        accountType: initialData?.account_type || 'savings',
        enableChequePrinting: initialData?.enable_cheque_printing || false,

        // Tax fields
        taxType: initialData?.tax_type || '',
        taxRate: initialData?.tax_rate || 0,
        roundingMethod: initialData?.rounding_method || 'normal',

        // Expense/Income fields with GST
        gstApplicable: initialData?.gst_applicable || false,
        costCenterAllocation: initialData?.cost_center_allocation || false,
        inventoryAffected: initialData?.inventory_affected || false,

        // Fixed Asset fields
        assetCategory: initialData?.asset_category || '',
        purchaseDate: initialData?.purchase_date || '',
        purchaseValue: initialData?.purchase_value || 0,
        depreciationMethod: initialData?.depreciation_method || 'slm',
        depreciationRate: initialData?.depreciation_rate || 0,
        usefulLife: initialData?.useful_life || 0,

        // Currency
        currency: initialData?.currency || 'INR',

        // Acquisition Source (How did you hear about us?)
        acquisitionSource: initialData?.acquisition_source || '',
        referredBy: initialData?.referred_by || '',
        tipAmount: initialData?.tip_amount || '',
        campaignCategory: initialData?.campaign_category || '',
        leadChannel: '',
        leadArrivalDate: getTodayLocalDate(),

        // Status
        status: initialData?.status || 'active'
    });

    const [errors, setErrors] = useState({});
    const [duplicateWarning, setDuplicateWarning] = useState(null);
    const [imagePreview, setImagePreview] = useState(initialData?.accountImage || initialData?.image_url || null);
    const [showGroupForm, setShowGroupForm] = useState(false);
    const [checkingLead, setCheckingLead] = useState(false);
    const [leadExists, setLeadExists] = useState(false);
    const [existingLeadInfo, setExistingLeadInfo] = useState(null);


    // Customer Properties (for Sundry Debtors/Creditors)
    const [properties, setProperties] = useState(initialData?.properties?.length > 0
        ? initialData.properties
        : []);

    // Sync and fetch groups
    const [groups, setGroups] = useState(propGroups);

    useEffect(() => {
        if (propGroups && propGroups.length > 0) {
            setGroups(propGroups);
        }
    }, [propGroups]);

    useEffect(() => {
        if (!propGroups || propGroups.length === 0) {
            accountGroupsAPI.getAll().then(data => {
                if (data && data.length > 0) {
                    setGroups(data);
                }
            }).catch(err => console.error('Failed to pre-fetch account groups in NewAccountForm:', err));
        }
    }, [propGroups]);

    // Check if the typed phone number is already in the leads directory
    useEffect(() => {
        const raw = formData.mobile || '';
        const digits = raw.replace(/\D/g, '');
        let clean = digits;
        if (clean.startsWith('91') && clean.length === 12) clean = clean.slice(2);
        else if (clean.startsWith('0') && clean.length === 11) clean = clean.slice(1);

        if (clean.length === 10 && /^[6-9]/.test(clean)) {
            let active = true;
            setCheckingLead(true);
            
            fetch(`/api/admin/leads?phone=${clean}`)
                .then(res => res.json())
                .then(data => {
                    if (active && data.success) {
                        setLeadExists(data.exists);
                        setExistingLeadInfo(data.exists ? data.lead : null);
                        if (data.exists) {
                            // Clear leadChannel if already exists
                            setFormData(prev => ({ ...prev, leadChannel: '' }));
                        }
                    }
                })
                .catch(err => {
                    console.error('Failed to check lead:', err);
                    if (active) {
                        setLeadExists(false);
                        setExistingLeadInfo(null);
                    }
                })
                .finally(() => {
                    if (active) setCheckingLead(false);
                });
                
            return () => { active = false; };
        } else {
            const todayLocal = getTodayLocalDate();
            setLeadExists(false);
            setExistingLeadInfo(null);
            setCheckingLead(false);
            if (formData.leadChannel || formData.leadArrivalDate !== todayLocal) {
                setFormData(prev => ({ 
                    ...prev, 
                    leadChannel: '',
                    leadArrivalDate: todayLocal
                }));
            }
        }
    }, [formData.mobile]);

    // Form dirty state tracking
    const [isFormDirty, setIsFormDirty] = useState(false);
    const [showConfirmClose, setShowConfirmClose] = useState(false);

    // Provide a fail-safe way to load ledgers if not passed in as a prop
    const [localLedgers, setLocalLedgers] = useState(ledgers);
    useEffect(() => {
        if (ledgers && ledgers.length > 0) {
            setLocalLedgers(ledgers);
        } else {
            import('@/lib/adminAPI').then(({ accountsAPI }) => {
                accountsAPI.getAll('all', false, '', { purpose: 'dropdown' }).then(data => {
                    if (data && data.length > 0) {
                        setLocalLedgers(data);
                    }
                }).catch(err => console.error('Failed to pre-fetch accounts for validation:', err));
            });
        }
    }, [ledgers]);

    const groupAncestors = (() => {
        const list = [];
        let currentId = formData.under;
        const visited = new Set();
        while (currentId && !visited.has(currentId)) {
            visited.add(currentId);
            const grp = groups.find(g => g.id === currentId);
            if (!grp) {
                list.push({ id: currentId, name: currentId });
                break;
            }
            list.push(grp);
            currentId = grp.parent;
        }
        return list;
    })();

    const matchesGroupToken = (tokens) => groupAncestors.some(g => {
        const idLow = (g.id || '').toLowerCase();
        const nameLow = (g.name || '').toLowerCase();
        return tokens.some(t => idLow.includes(t) || nameLow.includes(t));
    });

    const isServicePartnerGroup = matchesGroupToken(['service-partner', 'service partner']);
    const isSupplierGroup = !isServicePartnerGroup && matchesGroupToken(['creditor', 'supplier', 'vendor']);

    const accountVoucherType = matchesGroupToken(['customer', 'debtor'])
        ? 'account_customer'
        : isServicePartnerGroup
            ? 'account_service_partner'
            : matchesGroupToken(['supplier', 'vendor', 'creditor'])
                ? 'account_supplier'
                : 'account_general';
    const previewAccountSKU = useVoucherPreview(initialData?.id ? null : accountVoucherType, initialData?.sku, '');

    // Update 'under' if preselectedType or groups change
    useEffect(() => {
        if (!formData.under && preselectedType) {
            setFormData(prev => ({ ...prev, under: preselectedType }));
        }
    }, [preselectedType, groups]);

    // Check for duplicate names against live ledgers (only if name changed and not editing self)
    useEffect(() => {
        if (formData.name.trim() && formData.name !== initialData?.name) {
            const otherAccounts = localLedgers.filter(acc => acc.id !== initialData?.id);
            const duplicate = checkDuplicateName(formData.name, otherAccounts);
            setDuplicateWarning(duplicate);
        } else {
            setDuplicateWarning(null);
        }
    }, [formData.name, initialData, localLedgers]);

    // Track form dirty state
    useEffect(() => {
        const hasData = formData.name.trim() !== '' ||
            formData.mobile.trim() !== '' ||
            formData.email.trim() !== '' ||
            formData.contactPerson.trim() !== '' ||
            properties.some(p => (p.name || '').trim() !== '' || (p.address || '').trim() !== '');
        setIsFormDirty(hasData);
    }, [formData, properties]);

    // Get required fields for current account type (with inheritance)
    const requiredFields = getRequiredFields(formData.under, groups);
    const showField = (fieldName) => requiredFields.includes(fieldName);

    // Handle image upload (persists via /api/upload to Supabase Storage)
    const handleImageUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            setErrors(prev => ({ ...prev, accountImage: 'Please select a valid image file (JPG, PNG, or GIF)' }));
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            setErrors(prev => ({ ...prev, accountImage: 'Image size should be less than 2MB' }));
            return;
        }

        setErrors(prev => { const { accountImage, ...rest } = prev; return rest; });
        const localUrl = URL.createObjectURL(file);
        setImagePreview(localUrl);
        setImageUploading(true);

        try {
            const uploadForm = new FormData();
            uploadForm.append('file', file);
            uploadForm.append('bucket', 'media');
            uploadForm.append('folder', 'accounts');

            const res = await fetch('/api/upload', { method: 'POST', body: uploadForm });
            const json = await res.json();
            if (!res.ok || !json.success || !json.url) {
                throw new Error(json.error || 'Image upload failed');
            }

            setImagePreview(json.url);
            setFormData(prev => ({ ...prev, accountImage: json.url }));
        } catch (err) {
            console.error('Failed to upload account image:', err);
            setImagePreview(formData.accountImage || null);
            setErrors(prev => ({ ...prev, accountImage: `Image upload failed: ${err.message}` }));
        } finally {
            URL.revokeObjectURL(localUrl);
            setImageUploading(false);
        }
    };

    const handleImageDelete = () => {
        setImagePreview(null);
        setFormData(prev => ({ ...prev, accountImage: null }));
        setErrors(prev => { const { accountImage, ...rest } = prev; return rest; });
    };

    // Handle close with confirmation
    const handleClose = () => {
        if (isFormDirty) {
            setShowConfirmClose(true);
        } else {
            onClose();
        }
    };

    // Property management functions (immutable state updates)
    const addProperty = () => {
        setProperties(prev => [...prev, {
            id: Date.now(),
            name: '',
            flat_number: '',
            building_name: '',
            address: '',
            locality: '',
            pincode: '',
            city: 'Mumbai',
            property_type: 'residential',
            contactPerson: '',
            contactPhone: ''
        }]);
    };

    const deleteProperty = (index) => {
        setProperties(prev => prev.filter((_, i) => i !== index));
        setErrors(prev => {
            if (!prev.properties) return prev;
            const { properties: _, ...rest } = prev;
            return rest;
        });
    };

    const updatePropertyFields = (index, patch) => {
        setProperties(prev => prev.map((prop, i) => (i === index ? { ...prop, ...patch } : prop)));
        setErrors(prev => {
            if (!prev.properties) return prev;
            const { properties: _, ...rest } = prev;
            return rest;
        });
    };

    const updateProperty = (index, field, value) => {
        updatePropertyFields(index, { [field]: value });
    };

    // Email validation
    const handleEmailChange = (value) => {
        setFormData(prev => ({ ...prev, email: value }));
        if (errors.email) {
            setErrors(prev => { const { email, ...rest } = prev; return rest; });
        }
    };

    const handleEmailBlur = () => {
        const val = formData.email.trim();
        if (!val) {
            setErrors(prev => { const { email, ...rest } = prev; return rest; });
            return;
        }
        const validation = validateEmail(val);
        if (!validation.isValid) {
            setErrors(prev => ({ ...prev, email: validation.error }));
        } else {
            setErrors(prev => { const { email, ...rest } = prev; return rest; });
        }
    };

    // ── Mobile: format as +91-XXXXX XXXXX on blur ──────────────────────────
    const normalizeMobile = (raw) => {
        // Strip everything that isn't a digit
        let digits = raw.replace(/\D/g, '');
        // Remove leading country code: 0, 91, 091
        if (digits.startsWith('91') && digits.length === 12) digits = digits.slice(2);
        else if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);
        return digits;
    };

    const formatMobile = (raw) => {
        const digits = normalizeMobile(raw);
        if (digits.length !== 10) return raw; // don't mangle incomplete input
        return `+91-${digits.slice(0, 5)} ${digits.slice(5)}`;
    };

    const handleMobileChange = (value) => {
        // While typing — format in real-time
        const formatted = formatMobileNumber(value);
        setFormData(prev => ({ ...prev, mobile: formatted }));
        // Clear error while typing so it's not distracting
        setErrors(prev => { const { mobile, ...rest } = prev; return rest; });
    };

    const handleAlternateMobileChange = (value) => {
        const formatted = formatMobileNumber(value);
        setFormData(prev => ({ ...prev, alternateMobile: formatted }));
        // Clear error while typing so it's not distracting
        setErrors(prev => { const { alternateMobile, ...rest } = prev; return rest; });
    };

    const handleAlternateMobileBlur = () => {
        const raw = formData.alternateMobile.trim();
        if (!raw) {
            setErrors(prev => { const { alternateMobile, ...rest } = prev; return rest; });
            return;
        }
        const digits = normalizeMobile(raw);
        if (digits.length !== 10) {
            setErrors(prev => ({ ...prev, alternateMobile: 'Enter a valid 10-digit alternate mobile number' }));
            return;
        }
        if (!/^[6-9]/.test(digits)) {
            setErrors(prev => ({ ...prev, alternateMobile: 'Alternate mobile number must start with 6, 7, 8, or 9' }));
            return;
        }
        setErrors(prev => { const { alternateMobile, ...rest } = prev; return rest; });
        setFormData(prev => ({ ...prev, alternateMobile: formatMobileNumber(raw) }));
    };

    const handleMobileBlur = () => {
        const raw = formData.mobile.trim();
        if (!raw) {
            if (showField('mobile')) setErrors(prev => ({ ...prev, mobile: 'Mobile Number is required' }));
            return;
        }

        const digits = normalizeMobile(raw);

        // Must be 10 digits
        if (digits.length !== 10) {
            setErrors(prev => ({ ...prev, mobile: 'Enter a valid 10-digit mobile number' }));
            return;
        }

        // Must start with 6-9
        if (!/^[6-9]/.test(digits)) {
            setErrors(prev => ({ ...prev, mobile: 'Mobile number must start with 6, 7, 8, or 9' }));
            return;
        }

        // Duplicate check against existing non-archived accounts
        const formatted = formatMobileNumber(raw);
        const duplicate = localLedgers.find(acc =>
            acc.id !== initialData?.id &&
            acc.status !== 'archived' &&
            acc.mobile &&
            normalizeMobile(acc.mobile) === digits
        );

        if (duplicate) {
            setErrors(prev => ({ ...prev, mobile: `Number already used by account: ${duplicate.name}` }));
            setFormData(prev => ({ ...prev, mobile: formatted }));
            return;
        }

        // All good — apply formatted value and clear error
        setFormData(prev => ({ ...prev, mobile: formatted }));
        setErrors(prev => { const { mobile, ...rest } = prev; return rest; });
    };

    // GSTIN validation
    const handleGSTINChange = (value) => {
        const val = value.toUpperCase();
        setFormData(prev => ({ ...prev, gstin: val }));
        if (val.trim()) {
            const validation = validateGSTIN(val);
            if (!validation.isValid) {
                setErrors(prev => ({ ...prev, gstin: validation.error }));
            } else {
                setErrors(prev => { const { gstin, ...rest } = prev; return rest; });
            }
        } else {
            setErrors(prev => { const { gstin, ...rest } = prev; return rest; });
        }
    };

    // PAN validation
    const handlePANChange = (value) => {
        const val = value.toUpperCase();
        setFormData(prev => ({ ...prev, pan: val }));
        if (val.trim()) {
            const validation = validatePAN(val);
            if (!validation.isValid) {
                setErrors(prev => ({ ...prev, pan: validation.error }));
            } else {
                setErrors(prev => { const { pan, ...rest } = prev; return rest; });
            }
        } else {
            setErrors(prev => { const { pan, ...rest } = prev; return rest; });
        }
    };

    // IFSC validation
    const handleIFSCChange = (value) => {
        const val = value.toUpperCase();
        setFormData(prev => ({ ...prev, ifscCode: val }));
        if (val.trim()) {
            const validation = validateIFSC(val);
            if (!validation.isValid) {
                setErrors(prev => ({ ...prev, ifscCode: validation.error }));
            } else {
                setErrors(prev => { const { ifscCode, ...rest } = prev; return rest; });
            }
        } else {
            setErrors(prev => { const { ifscCode, ...rest } = prev; return rest; });
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        // Prevent multi-clicks / double submission
        if (submittingRef.current || isBusy) return;

        // Validate (with inheritance)
        const validationErrors = validateAccountData(formData, formData.under, groups);

        // Validate mobile number (normalise first — stored value may already be +91-XXXXX XXXXX)
        if (formData.mobile.trim()) {
            const digits = normalizeMobile(formData.mobile);
            if (digits.length !== 10 || !/^[6-9]/.test(digits)) {
                validationErrors.mobile = 'Enter a valid 10-digit mobile number';
            }
        } else if (showField('mobile') || formData.under === 'sundry-debtors' || groups.find(g => g.id === formData.under)?.name?.toLowerCase().includes('customer')) {
            validationErrors.mobile = 'Mobile Number is required';
        }

        // Validate alternate mobile number (optional)
        if (formData.alternateMobile.trim()) {
            const altDigits = normalizeMobile(formData.alternateMobile);
            if (altDigits.length !== 10 || !/^[6-9]/.test(altDigits)) {
                validationErrors.alternateMobile = 'Enter a valid 10-digit alternate mobile number';
            }
        }

        if (showField('customerDescription') && !formData.customerDescription?.trim()) {
            validationErrors.customerDescription = isServicePartnerGroup
                ? 'Service Partner Address / Notes is required'
                : isSupplierGroup
                    ? 'Supplier Address / Notes is required'
                    : 'Customer Description is required';
        }

        if (showField('acquisitionSource') && !formData.acquisitionSource) {
            validationErrors.acquisitionSource = 'Acquisition Source is required';
        }

        // ── Duplicate checks (direct, synchronous — don't rely on async state) ──
        // 1. Duplicate by name (case-insensitive across all accounts, excluding self when editing)
        const nameTrimmed = formData.name.trim().toLowerCase();
        const nameDupe = nameTrimmed
            ? localLedgers.find(acc => acc.id !== initialData?.id && acc.name?.trim().toLowerCase() === nameTrimmed)
            : null;
        if (nameDupe) {
            validationErrors.name = `Account name already exists: "${nameDupe.name}" (${nameDupe.sku || nameDupe.id})`;
        }

        // 2. Duplicate by mobile (non-archived accounts only, excluding self when editing)
        if (formData.mobile.trim() && !validationErrors.mobile) {
            const newDigits = normalizeMobile(formData.mobile);
            if (newDigits.length === 10) {
                const mobileDupe = localLedgers.find(acc =>
                    acc.id !== initialData?.id &&
                    acc.status !== 'archived' &&
                    acc.mobile &&
                    normalizeMobile(acc.mobile) === newDigits
                );
                if (mobileDupe) {
                    validationErrors.mobile = `Mobile already used by: "${mobileDupe.name}" (${mobileDupe.sku || mobileDupe.id})`;
                }
            }
        }

        // 3. Validate customer/supplier properties if any part is filled
        let preparedProperties;
        if (showField('properties')) {
            const invalidProp = properties.find(p => {
                const isNotEmpty = (p.name || '').trim() || (p.address || '').trim() || (p.flat_number || '').trim() || (p.building_name || '').trim() || (p.locality || '').trim() || (p.pincode || '').trim();
                if (!isNotEmpty) return false;
                const pin = (p.pincode || '').trim();
                return !(p.address || '').trim() || !(p.locality || '').trim() || !pin || !/^\d{6}$/.test(pin);
            });

            if (invalidProp) {
                validationErrors.properties = 'For each property added, please fill Street Address/Area, Locality, and a valid 6-digit Pincode.';
            } else {
                preparedProperties = properties
                    .filter(p => (p.name || '').trim() || (p.address || '').trim() || (p.flat_number || '').trim() || (p.building_name || '').trim())
                    .map(p => ({
                        ...p,
                        locality: (p.locality === '__other__' ? '' : (p.locality || '').trim()) || getLocalityForPincode(p.pincode) || '',
                    }));
            }
        }
        // ─────────────────────────────────────────────────────────────────────────

        if (Object.keys(validationErrors).length > 0) {
            setErrors(validationErrors);
            return;
        }

        // Map camelCase to snake_case for Supabase
        const account = {
            id: initialData?.id, // Include ID if editing
            name: formData.name.trim(),
            sku: initialData?.id ? formData.sku : '',
            alias: formData.alias,
            under: formData.under,
            type: (() => {
                let currentGroupId = formData.under;
                while (currentGroupId) {
                    const group = groups.find(g => g.id === currentGroupId);
                    if (!group) break;

                    const groupIdLower = (group.id || '').toLowerCase();
                    const groupNameLower = (group.name || '').toLowerCase();

                    if (groupIdLower.includes('customer') || groupIdLower.includes('debtor') || groupNameLower.includes('customer') || groupNameLower.includes('debtor')) {
                        return 'customer';
                    }
                    if (groupIdLower.includes('supplier') || groupIdLower.includes('creditor') || groupNameLower.includes('supplier') || groupNameLower.includes('creditor')) {
                        return 'supplier';
                    }
                    if (groupIdLower.includes('technician') || groupNameLower.includes('technician')) {
                        return 'technician';
                    }
                    if (groupIdLower.includes('bank') || groupNameLower.includes('bank')) {
                        return 'bank';
                    }
                    if (groupIdLower.includes('cash') || groupNameLower.includes('cash')) {
                        return 'cash';
                    }

                    currentGroupId = group.parent;
                }

                return groups.find(g => g.id === formData.under)?.nature || coaFieldMappings[formData.under]?.defaultNature || 'asset';
            })(),
            opening_balance: parseFloat(formData.openingBalance) || 0,
            balance_type: formData.balanceType,
            as_on_date: formData.asOnDate,
            image_url: formData.accountImage || null,
            accountImage: formData.accountImage || null,
            contact_person: formData.contactPerson,
            mobile: normalizeMobile(formData.mobile),
            alternate_mobile: normalizeMobile(formData.alternateMobile),
            email: formData.email.trim(),
            mailing_name: formData.mailingName,
            mailing_address: formData.customerDescription,
            gstin: formData.gstin,
            pan: formData.pan,
            state_name: formData.stateName,
            country: formData.country,
            credit_limit: parseFloat(formData.creditLimit) || 0,
            credit_period: parseInt(formData.creditPeriod, 10) || 0,
            bank_name: formData.bankName,
            account_number: formData.accountNumber,
            ifsc_code: formData.ifscCode,
            micr_code: formData.micrCode,
            branch: formData.branch,
            account_type: formData.accountType,
            enable_cheque_printing: Boolean(formData.enableChequePrinting),
            tax_rate: parseFloat(formData.taxRate) || 0,
            rounding_method: formData.roundingMethod,
            currency: formData.currency || 'INR',
            gst_applicable: Boolean(formData.gstApplicable),
            acquisition_source: formData.acquisitionSource,
            referred_by: formData.referredBy,
            tip_amount: parseFloat(formData.tipAmount || '0'),
            campaign_category: formData.campaignCategory || '',
            leadChannel: formData.leadChannel,
            leadArrivalDate: formData.leadArrivalDate,
            status: formData.status || initialData?.status || 'active',
            // Fixed Asset Fields
            asset_category: formData.assetCategory,
            purchase_date: formData.purchaseDate || null,
            purchase_value: parseFloat(formData.purchaseValue) || 0,
            depreciation_method: formData.depreciationMethod,
            depreciation_rate: parseFloat(formData.depreciationRate) || 0,
            useful_life: parseFloat(formData.usefulLife) || 0,
            // Do not inject a client timestamp on creation; let server / Postgres default it
            ...(initialData?.created_at ? { created_at: initialData.created_at } : {}),
            ...(initialData?.updated_at ? { updated_at: new Date().toISOString() } : {})
        };

        if (showField('properties')) {
            account.properties = preparedProperties || [];
        }

        try {
            submittingRef.current = true;
            setIsSubmitting(true);
            if (onSave) {
                await onSave(account);
            }
        } catch (err) {
            console.error('Error in NewAccountForm submit:', err);
        } finally {
            submittingRef.current = false;
            setIsSubmitting(false);
        }
    };

    // Render initials avatar if no image
    const renderAvatar = () => {
        if (imagePreview || formData.accountImage) {
            return (
                <div style={{ position: 'relative', width: '100px', height: '100px' }}>
                    <img
                        src={imagePreview || formData.accountImage}
                        alt="Account"
                        style={{
                            width: '100%',
                            height: '100%',
                            borderRadius: '50%',
                            objectFit: 'cover',
                            border: '2px solid var(--border-primary)'
                        }}
                    />
                    <button
                        type="button"
                        onClick={handleImageDelete}
                        style={{
                            position: 'absolute',
                            top: '-5px',
                            right: '-5px',
                            backgroundColor: '#ef4444',
                            color: 'white',
                            border: 'none',
                            borderRadius: '50%',
                            width: '24px',
                            height: '24px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer'
                        }}
                    >
                        <Trash2 size={14} />
                    </button>
                </div>
            );
        }

        if (formData.name) {
            const avatar = generateInitialsAvatar(formData.name);
            return (
                <div style={{
                    width: '100px',
                    height: '100px',
                    borderRadius: '50%',
                    backgroundColor: avatar.backgroundColor,
                    color: avatar.textColor,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '2rem',
                    fontWeight: 700,
                    border: '2px solid var(--border-primary)'
                }}>
                    {avatar.initials}
                </div>
            );
        }

        return null;
    };

    const handleImportFromContacts = async () => {
        if (typeof window === 'undefined' || !('contacts' in navigator)) {
            alert('Contact Picker is not supported on this device/browser.');
            return;
        }

        try {
            const props = ['name', 'tel', 'email'];
            const contacts = await navigator.contacts.select(props, { multiple: false });
            if (contacts && contacts.length > 0) {
                const contact = contacts[0];
                const name = contact.name?.[0] || '';
                const email = contact.email?.[0] || '';
                let tel = contact.tel?.[0] || '';
                
                // Clean the phone number (keep only digits)
                const digits = tel.replace(/\D/g, '');
                
                // Also format as +91-XXXXX XXXXX on blur / if 10 digits
                let finalMobile = digits;
                if (digits.length >= 10) {
                    const normalized = digits.slice(-10);
                    finalMobile = `+91-${normalized.slice(0, 5)} ${normalized.slice(5)}`;
                }

                setFormData(prev => ({
                    ...prev,
                    name: name || prev.name,
                    email: email || prev.email,
                    mobile: finalMobile || prev.mobile
                }));
            }
        } catch (err) {
            console.error('Failed to import contact:', err);
        }
    };

    return (
        <>
            <div className="modal-overlay" onClick={(e) => e.stopPropagation()}>
                <div
                    className="modal-container"
                    onClick={(e) => e.stopPropagation()}
                    style={{ maxWidth: '900px', maxHeight: '90vh' }}
                >
                    {/* Header */}
                    <div className="modal-header">
                        <h2 className="modal-title">{initialData?.id ? 'Edit Account' : 'Create New Account'}</h2>
                        <button className="btn-icon" onClick={handleClose} disabled={isBusy}>
                            <X size={20} />
                        </button>
                    </div>

                    <form onSubmit={handleSubmit}>
                        <div className="modal-content" style={{ padding: 'var(--spacing-lg)', maxHeight: '70vh', overflowY: 'auto', maxWidth: 'none' }}>

                            {/* Common Fields Section */}
                            <div style={{ marginBottom: 'var(--spacing-xl)' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-md)' }}>
                                    <h3 style={{ fontSize: 'var(--font-size-md)', fontWeight: 600, color: '#3b82f6', margin: 0 }}>
                                        Basic Information
                                    </h3>
                                    {typeof window !== 'undefined' && 'contacts' in navigator && (
                                        <button
                                            type="button"
                                            onClick={handleImportFromContacts}
                                            className="btn-secondary"
                                            style={{
                                                padding: '6px 12px',
                                                fontSize: 'var(--font-size-xs)',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '6px',
                                                backgroundColor: 'var(--bg-elevated)',
                                                border: '1px solid var(--border-primary)',
                                                borderRadius: '4px',
                                                color: 'var(--text-primary)',
                                                cursor: 'pointer'
                                            }}
                                        >
                                            <UserPlus size={14} />
                                            Import Contact
                                        </button>
                                    )}
                                </div>

                                <div className="form-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                                    {/* SKU */}
                                    <div className="form-group">
                                        <SystemNumberField
                                            label="Account Code *"
                                            value={initialData ? formData.sku : previewAccountSKU}
                                            placeholder="Auto-generated on save"
                                        />
                                    </div>

                                    {/* Account Name */}
                                    <div className="form-group">
                                        <label className="form-label">Account Name *</label>
                                        <input
                                            type="text"
                                            className="form-input"
                                            value={formData.name}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                setFormData(prev => ({ ...prev, name: val }));
                                                if (errors.name) setErrors(prev => { const { name: _, ...rest } = prev; return rest; });
                                            }}
                                            placeholder="Enter account name"
                                            required
                                            style={{ borderColor: (duplicateWarning || errors.name) ? '#ef4444' : undefined }}
                                        />
                                        {duplicateWarning && (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-xs)', marginTop: 'var(--spacing-xs)', color: '#ef4444', fontSize: 'var(--font-size-xs)' }}>
                                                <AlertCircle size={14} />
                                                <span>Account "{duplicateWarning.name}" already exists</span>
                                            </div>
                                        )}
                                        {errors.name && (
                                            <span style={{ color: '#ef4444', fontSize: 'var(--font-size-xs)', display: 'block', marginTop: 'var(--spacing-xs)' }}>{errors.name}</span>
                                        )}
                                    </div>
                                </div>

                                {/* Under (Account Group) */}
                                <div className="form-group">
                                    <label className="form-label">Under (Account Group) *</label>
                                    <div style={{ display: 'flex', gap: 'var(--spacing-sm)' }}>
                                        <select
                                            className="form-select"
                                            value={formData.under}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                setFormData(prev => ({ ...prev, under: val }));
                                                if (errors.under) setErrors(prev => { const { under: _, ...rest } = prev; return rest; });
                                            }}
                                            required
                                            style={{ flex: 1, borderColor: errors.under ? '#ef4444' : undefined }}
                                        >
                                            <option value="">Select Account Group</option>
                                            {groups.map(group => (
                                                <option key={group.id} value={group.id}>
                                                    {getGroupPath(group.id, groups)}
                                                </option>
                                            ))}
                                        </select>
                                        <button
                                            type="button"
                                            className="btn btn-secondary"
                                            onClick={() => setShowGroupForm(true)}
                                            title="Create new group"
                                        >
                                            <Plus size={16} />
                                            New Group
                                        </button>
                                    </div>
                                    {errors.under && (
                                        <span style={{ color: '#ef4444', fontSize: 'var(--font-size-xs)', display: 'block', marginTop: 'var(--spacing-xs)' }}>{errors.under}</span>
                                    )}
                                </div>

                                {/* Opening Balance */}
                                <div className="form-grid" style={{ gridTemplateColumns: '2fr 1fr 2fr' }}>
                                    <div className="form-group">
                                        <label className="form-label">Opening Balance</label>
                                        <input
                                            type="number"
                                            className="form-input"
                                            value={formData.openingBalance}
                                            onChange={(e) => setFormData({ ...formData, openingBalance: parseFloat(e.target.value) || 0 })}
                                            step="0.01"
                                            placeholder="0.00"
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Dr/Cr</label>
                                        <select
                                            className="form-select"
                                            value={formData.balanceType}
                                            onChange={(e) => setFormData({ ...formData, balanceType: e.target.value })}
                                        >
                                            <option value="dr">Dr</option>
                                            <option value="cr">Cr</option>
                                        </select>
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">As on Date</label>
                                        <input
                                            type="date"
                                            className="form-input"
                                            style={{ colorScheme: 'dark' }}
                                            value={formData.asOnDate || ''}
                                            onChange={e => setFormData({ ...formData, asOnDate: e.target.value })}
                                        />
                                    </div>
                                </div>

                                {/* Status Field */}
                                <div className="form-group">
                                    <label className="form-label">Status</label>
                                    <select
                                        className="form-select"
                                        value={formData.status}
                                        onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                                    >
                                        <option value="active">Active</option>
                                        <option value="inactive">Inactive</option>
                                    </select>
                                </div>
                            </div>

                            {/* Dynamic Fields Based on Account Type */}
                            {formData.under && (
                                <div style={{ marginBottom: 'var(--spacing-xl)' }}>
                                    <h3 style={{ fontSize: 'var(--font-size-md)', fontWeight: 600, marginBottom: 'var(--spacing-md)', color: '#3b82f6' }}>
                                        Additional Details
                                    </h3>

                                    {/* Account Image (for Sundry Debtors/Creditors/Technicians) */}
                                    {showField('accountImage') && (
                                        <div className="form-group" style={{ marginBottom: 'var(--spacing-lg)' }}>
                                            <label className="form-label">Account Image</label>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-md)' }}>
                                                {renderAvatar()}
                                                <div>
                                                    <input
                                                        type="file"
                                                        accept="image/*"
                                                        onChange={handleImageUpload}
                                                        disabled={imageUploading || isBusy}
                                                        style={{ display: 'none' }}
                                                        id="account-image-upload"
                                                    />
                                                    <label htmlFor="account-image-upload" className="btn btn-secondary" style={{ cursor: imageUploading ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 'var(--spacing-xs)', opacity: imageUploading ? 0.7 : 1 }}>
                                                        {imageUploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                                                        {imageUploading ? 'Uploading...' : 'Upload Image'}
                                                    </label>
                                                    <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)', marginTop: 'var(--spacing-xs)' }}>
                                                        Max 2MB. JPG, PNG, or GIF
                                                    </p>
                                                    {errors.accountImage && (
                                                        <span style={{ color: '#ef4444', fontSize: 'var(--font-size-xs)', display: 'block', marginTop: '4px' }}>
                                                            {errors.accountImage}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Contact Fields (for Sundry Debtors/Creditors) */}
                                    {(showField('contactPerson') || showField('mobile') || showField('email')) && (
                                        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                                            {showField('contactPerson') && (
                                                <div className="form-group">
                                                    <label className="form-label">Contact Person</label>
                                                    <input
                                                        type="text"
                                                        className="form-input"
                                                        value={formData.contactPerson}
                                                        onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                                                        placeholder="Contact name"
                                                    />
                                                </div>
                                            )}
                                            {showField('mobile') && (
                                                <div className="form-group">
                                                    <label className="form-label">Mobile Number *</label>
                                                    <input
                                                        type="tel"
                                                        className="form-input"
                                                        value={formData.mobile}
                                                        onChange={(e) => handleMobileChange(e.target.value)}
                                                        onBlur={handleMobileBlur}
                                                        placeholder="9876543210 or +91-98765 43210"
                                                        inputMode="tel"
                                                        title="Enter 10-digit mobile number — auto-formatted to +91-XXXXX XXXXX"
                                                        style={{ borderColor: errors.mobile ? '#ef4444' : undefined }}
                                                    />
                                                    {errors.mobile && (
                                                        <span style={{ color: '#ef4444', fontSize: 'var(--font-size-xs)', display: 'block', marginTop: 'var(--spacing-xs)' }}>
                                                            {errors.mobile}
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                            {showField('mobile') && (
                                                <div className="form-group">
                                                    <label className="form-label">Alternate Number (optional)</label>
                                                    <input
                                                        type="tel"
                                                        className="form-input"
                                                        value={formData.alternateMobile}
                                                        onChange={(e) => handleAlternateMobileChange(e.target.value)}
                                                        onBlur={handleAlternateMobileBlur}
                                                        placeholder="Alternate number"
                                                        inputMode="tel"
                                                        title="Enter 10-digit alternate number — auto-formatted to +91-XXXXX XXXXX"
                                                        style={{ borderColor: errors.alternateMobile ? '#ef4444' : undefined }}
                                                    />
                                                    {errors.alternateMobile && (
                                                        <span style={{ color: '#ef4444', fontSize: 'var(--font-size-xs)', display: 'block', marginTop: 'var(--spacing-xs)' }}>
                                                            {errors.alternateMobile}
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                            {showField('email') && (
                                                <div className="form-group">
                                                    <label className="form-label">Email</label>
                                                    <input
                                                        type="email"
                                                        className="form-input"
                                                        value={formData.email}
                                                        onChange={(e) => handleEmailChange(e.target.value)}
                                                        onBlur={handleEmailBlur}
                                                        placeholder="email@example.com"
                                                        style={{ borderColor: errors.email ? '#ef4444' : undefined }}
                                                    />
                                                    {errors.email && (
                                                        <span style={{ color: '#ef4444', fontSize: 'var(--font-size-xs)', display: 'block', marginTop: 'var(--spacing-xs)' }}>{errors.email}</span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}



                                    {/* GST Registration (Optional) */}
                                    {showField('gstRegistration') && (
                                        <div style={{
                                            padding: 'var(--spacing-md)',
                                            backgroundColor: 'var(--bg-secondary)',
                                            borderRadius: 'var(--radius-md)',
                                            border: '1px solid var(--border-primary)',
                                            marginBottom: 'var(--spacing-md)'
                                        }}>
                                            <div className="form-group" style={{ marginBottom: formData.gstRegistration ? 'var(--spacing-md)' : 0 }}>
                                                <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-sm)', cursor: 'pointer' }}>
                                                    <input
                                                        type="checkbox"
                                                        checked={formData.gstRegistration}
                                                        onChange={(e) => setFormData({ ...formData, gstRegistration: e.target.checked })}
                                                    />
                                                    <span style={{ fontWeight: 500 }}>Set/Alter GST Details</span>
                                                </label>
                                            </div>

                                            {formData.gstRegistration && (
                                                <div className="form-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                                                    <div className="form-group">
                                                        <label className="form-label">GSTIN</label>
                                                        <input
                                                            type="text"
                                                            className="form-input"
                                                            value={formData.gstin}
                                                            onChange={(e) => handleGSTINChange(e.target.value)}
                                                            placeholder="27AABCU9603R1ZM"
                                                            maxLength={15}
                                                            style={{ borderColor: errors.gstin ? '#ef4444' : undefined }}
                                                        />
                                                        {errors.gstin && (
                                                            <span style={{ color: '#ef4444', fontSize: 'var(--font-size-xs)' }}>{errors.gstin}</span>
                                                        )}
                                                    </div>
                                                    <div className="form-group">
                                                        <label className="form-label">PAN</label>
                                                        <input
                                                            type="text"
                                                            className="form-input"
                                                            value={formData.pan}
                                                            onChange={(e) => handlePANChange(e.target.value)}
                                                            placeholder="ABCDE1234F"
                                                            maxLength={10}
                                                            style={{ borderColor: errors.pan ? '#ef4444' : undefined }}
                                                        />
                                                        {errors.pan && (
                                                            <span style={{ color: '#ef4444', fontSize: 'var(--font-size-xs)' }}>{errors.pan}</span>
                                                        )}
                                                    </div>
                                                    <div className="form-group">
                                                        <label className="form-label">State</label>
                                                        <input
                                                            type="text"
                                                            className="form-input"
                                                            value={formData.stateName}
                                                            onChange={(e) => setFormData({ ...formData, stateName: e.target.value })}
                                                            placeholder="e.g., Maharashtra"
                                                        />
                                                    </div>
                                                    <div className="form-group">
                                                        <label className="form-label">Country</label>
                                                        <input
                                                            type="text"
                                                            className="form-input"
                                                            value={formData.country}
                                                            onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                                                            placeholder="India"
                                                        />
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Customer Properties Management (for Sundry Debtors) */}
                                    {showField('properties') && (
                                        <div style={{ marginBottom: 'var(--spacing-lg)' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-sm)' }}>
                                                <h4 style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600 }}>
                                                    Customer Properties
                                                </h4>
                                                <button
                                                    type="button"
                                                    className="btn btn-secondary"
                                                    onClick={addProperty}
                                                    style={{ fontSize: 'var(--font-size-xs)', padding: '4px 12px' }}
                                                >
                                                    <Plus size={14} style={{ marginRight: '4px' }} />
                                                    Add Property
                                                </button>
                                            </div>
                                            {errors.properties && (
                                                <div style={{
                                                    color: '#fca5a5',
                                                    fontSize: 'var(--font-size-sm)',
                                                    marginBottom: 'var(--spacing-md)',
                                                    padding: 'var(--spacing-sm)',
                                                    backgroundColor: 'rgba(239, 68, 68, 0.12)',
                                                    borderRadius: 'var(--radius-sm)',
                                                    border: '1px solid rgba(239, 68, 68, 0.4)'
                                                }}>
                                                    {errors.properties}
                                                </div>
                                            )}

                                            {properties.map((property, index) => (
                                                <div
                                                    key={property.id || index}
                                                    style={{
                                                        padding: 'var(--spacing-md)',
                                                        backgroundColor: 'var(--bg-secondary)',
                                                        borderRadius: 'var(--radius-md)',
                                                        border: '1px solid var(--border-primary)',
                                                        marginBottom: 'var(--spacing-sm)',
                                                        position: 'relative'
                                                    }}
                                                >
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--spacing-sm)' }}>
                                                        <span style={{ fontSize: 'var(--font-size-sm)', fontWeight: 500 }}>
                                                            Property {index + 1}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => deleteProperty(index)}
                                                            style={{
                                                                backgroundColor: '#ef4444',
                                                                color: 'white',
                                                                border: 'none',
                                                                borderRadius: '4px',
                                                                padding: '4px 8px',
                                                                cursor: 'pointer',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                gap: '4px',
                                                                fontSize: 'var(--font-size-xs)'
                                                            }}
                                                        >
                                                            <Trash2 size={12} />
                                                            Delete
                                                        </button>
                                                    </div>

                                                    <div className="form-group" style={{ marginBottom: 'var(--spacing-sm)' }}>
                                                        <label className="form-label">Property Name/Label</label>
                                                        <input
                                                            type="text"
                                                            className="form-input"
                                                            value={property.name}
                                                            onChange={(e) => updateProperty(index, 'name', e.target.value)}
                                                            placeholder="e.g., Head Office, Branch 1, Warehouse"
                                                        />
                                                    </div>



                                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--spacing-sm)', marginBottom: 'var(--spacing-sm)' }}>
                                                        <div className="form-group" style={{ marginBottom: 0 }}>
                                                            <label className="form-label">Flat / Wing</label>
                                                            <input
                                                                type="text"
                                                                className="form-input"
                                                                value={property.flat_number || ''}
                                                                onChange={(e) => updateProperty(index, 'flat_number', e.target.value)}
                                                                placeholder="e.g. A-402"
                                                            />
                                                        </div>
                                                        <div className="form-group" style={{ marginBottom: 0 }}>
                                                            <label className="form-label">Building Name</label>
                                                            <input
                                                                type="text"
                                                                className="form-input"
                                                                value={property.building_name || ''}
                                                                onChange={(e) => updateProperty(index, 'building_name', e.target.value)}
                                                                placeholder="e.g. Sunrise Residency"
                                                            />
                                                        </div>
                                                    </div>

                                                    <div className="form-group" style={{ marginBottom: 'var(--spacing-sm)' }}>
                                                        <label className="form-label">Street Address / Area *</label>
                                                        <input
                                                            type="text"
                                                            className="form-input"
                                                            value={property.address}
                                                            onChange={(e) => updateProperty(index, 'address', e.target.value)}
                                                            placeholder="e.g. Opposite Bank of India, MG Road"
                                                        />
                                                    </div>

                                                    {/* Pin Drop Map */}
                                                    <div style={{ marginBottom: 'var(--spacing-sm)' }}>
                                                        <ClientPinDropMap
                                                            label="📍 Confirm location on map"
                                                            building={property.building_name || ''}
                                                            street={property.address || ''}
                                                            localityQuery={property.locality || ''}
                                                            pincodeQuery={property.pincode || ''}
                                                            initialLat={property.lat}
                                                            initialLng={property.lng}
                                                            onChange={({ lat, lng }) => {
                                                                updatePropertyFields(index, { lat, lng });
                                                            }}
                                                            onAddressSelected={(details) => {
                                                                updatePropertyFields(index, {
                                                                    building_name: details.building_name || property.building_name || '',
                                                                    address: details.address || property.address || '',
                                                                    locality: details.locality || property.locality || '',
                                                                    pincode: details.pincode || property.pincode || '',
                                                                    lat: details.lat,
                                                                    lng: details.lng,
                                                                });
                                                            }}
                                                            height="200px"
                                                        />
                                                    </div>

                                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 'var(--spacing-sm)', marginBottom: 'var(--spacing-sm)' }}>
                                                        <div className="form-group" style={{ marginBottom: 0 }}>
                                                            <label className="form-label">Locality *</label>
                                                            <LocalityCombobox
                                                                value={property.locality}
                                                                pincode={property.pincode}
                                                                showPincode={false}
                                                                onChange={(loc, pin) => {
                                                                    updatePropertyFields(index, {
                                                                        locality: loc,
                                                                        ...(pin ? { pincode: pin } : {})
                                                                    });
                                                                }}
                                                                inputClassName="form-input"
                                                                dropdownZIndex={1100}
                                                            />
                                                        </div>
                                                        <div className="form-group" style={{ marginBottom: 0 }}>
                                                            <label className="form-label">Pincode *</label>
                                                            <input
                                                                type="text"
                                                                className="form-input"
                                                                value={property.pincode}
                                                                onChange={(e) => updateProperty(index, 'pincode', e.target.value.replace(/\D/g, '').slice(0, 6))}
                                                                placeholder="e.g. 400053"
                                                                maxLength={6}
                                                                inputMode="numeric"
                                                            />
                                                        </div>
                                                    </div>

                                                    {/* Property Type */}
                                                    <div className="form-group" style={{ marginBottom: 0 }}>
                                                        <label className="form-label">Property Type</label>
                                                        <select
                                                            className="form-select"
                                                            value={property.property_type || 'residential'}
                                                            onChange={(e) => updateProperty(index, 'property_type', e.target.value)}
                                                        >
                                                            <option value="residential">Residential</option>
                                                            <option value="commercial">Commercial</option>
                                                            <option value="industrial">Industrial</option>
                                                        </select>
                                                    </div>
                                                </div>
                                            ))}

                                            <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)' }}>
                                                Add multiple properties for this customer (e.g., different branch locations, warehouses, etc.)
                                            </span>
                                        </div>
                                    )}

                                    {/* Customer / Supplier / Service Partner Description */}
                                    {showField('customerDescription') && (
                                        <div className="form-group" style={{ marginTop: 'var(--spacing-md)' }}>
                                            <label className="form-label">
                                                {isServicePartnerGroup
                                                    ? 'Service Partner Address / Notes *'
                                                    : isSupplierGroup
                                                        ? 'Supplier Address / Notes *'
                                                        : 'Customer Description *'}
                                            </label>
                                            <textarea
                                                className="form-input"
                                                value={formData.customerDescription || ''}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    setFormData(prev => ({ ...prev, customerDescription: val }));
                                                    if (errors.customerDescription) {
                                                        setErrors(prev => { const { customerDescription: _, ...rest } = prev; return rest; });
                                                    }
                                                }}
                                                onBlur={() => {
                                                    if (!formData.customerDescription?.trim()) {
                                                        setErrors(prev => ({
                                                            ...prev,
                                                            customerDescription: isServicePartnerGroup
                                                                ? 'Service Partner Address / Notes is required'
                                                                : isSupplierGroup
                                                                    ? 'Supplier Address / Notes is required'
                                                                    : 'Customer Description is required'
                                                        }));
                                                    } else {
                                                        setErrors(prev => { const e = {...prev}; delete e.customerDescription; return e; });
                                                    }
                                                }}
                                                rows="3"
                                                placeholder={isServicePartnerGroup
                                                    ? "Specific notes or address details about this service partner..."
                                                    : isSupplierGroup
                                                        ? "Specific notes or address details about this supplier..."
                                                        : "Specific notes or context about this customer..."}
                                                style={{ resize: 'vertical', borderColor: errors.customerDescription ? '#ef4444' : undefined }}
                                            />
                                            {errors.customerDescription && (
                                                <span style={{ color: '#ef4444', fontSize: 'var(--font-size-xs)', display: 'block', marginTop: 'var(--spacing-xs)' }}>{errors.customerDescription}</span>
                                            )}
                                        </div>
                                    )}

                                    {/* Credit Terms (Suppliers / Creditors) */}
                                    {showField('creditPeriod') && (
                                        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                                            <div className="form-group">
                                                <label className="form-label">Credit Period (Days)</label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    className="form-input"
                                                    value={formData.creditPeriod}
                                                    onChange={(e) => setFormData(prev => ({ ...prev, creditPeriod: parseInt(e.target.value, 10) || 0 }))}
                                                    placeholder="e.g. 30"
                                                />
                                            </div>
                                            <div className="form-group">
                                                <label className="form-label">Credit Limit (₹)</label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    className="form-input"
                                                    value={formData.creditLimit}
                                                    onChange={(e) => setFormData(prev => ({ ...prev, creditLimit: parseFloat(e.target.value) || 0 }))}
                                                    placeholder="0.00"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {/* Acquisition Fields */}
                                    {(showField('acquisitionSource') || showField('referredBy')) && (
                                        <div style={{
                                            padding: 'var(--spacing-md)',
                                            backgroundColor: 'var(--bg-secondary)',
                                            borderRadius: 'var(--radius-md)',
                                            border: '1px solid var(--border-primary)',
                                            marginBottom: 'var(--spacing-md)'
                                        }}>
                                            <h3 style={{ fontSize: 'var(--font-size-md)', fontWeight: 600, marginBottom: 'var(--spacing-md)', color: '#3b82f6' }}>
                                                Acquisition Details
                                            </h3>
                                            <div className="form-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                                                {showField('acquisitionSource') && (
                                                    <div className="form-group">
                                                        <label className="form-label">Attribution Source *</label>
                                                        <select
                                                            className="form-select"
                                                            value={formData.acquisitionSource}
                                                            onChange={(e) => {
                                                                const val = e.target.value;
                                                                setFormData(prev => ({ ...prev, acquisitionSource: val }));
                                                                if (errors.acquisitionSource) {
                                                                    setErrors(prev => { const { acquisitionSource: _, ...rest } = prev; return rest; });
                                                                }
                                                            }}
                                                            onBlur={() => { if (!formData.acquisitionSource) setErrors(prev => ({ ...prev, acquisitionSource: 'Attribution Source is required' })); else setErrors(prev => { const e = {...prev}; delete e.acquisitionSource; return e; }); }}
                                                            style={{ borderColor: errors.acquisitionSource ? '#ef4444' : undefined }}
                                                        >
                                                            <option value="">-- Select Source --</option>
                                                            <option value="google_ads">Google Ads (Paid)</option>
                                                            <option value="justdial">JustDial (Subscription)</option>
                                                            <option value="renit">Renit (Brand Partner)</option>
                                                            <option value="referral">Personal / Local Referral (Friend / Client Contact)</option>
                                                            <option value="google_organic">Google Search (Organic)</option>
                                                            <option value="direct">Direct / Walk-in</option>
                                                            <option value="social_media">Social Media</option>
                                                            <option value="other">Other / Custom Marketer</option>
                                                        </select>
                                                        {errors.acquisitionSource && (
                                                            <span style={{ color: '#ef4444', fontSize: 'var(--font-size-xs)' }}>{errors.acquisitionSource}</span>
                                                        )}
                                                    </div>
                                                )}
                                                {showField('referredBy') && (
                                                    <div className="form-group" style={{ marginBottom: 0 }}>
                                                        <label className="form-label">Referred By (Friend / Staff / Company)</label>
                                                        <input
                                                            type="text"
                                                            className="form-input"
                                                            value={formData.referredBy}
                                                            onChange={(e) => setFormData({ ...formData, referredBy: e.target.value })}
                                                            placeholder="Name, firm, or phone of referrer"
                                                        />
                                                    </div>
                                                )}
                                                {formData.acquisitionSource === 'referral' && (
                                                    <div className="form-group" style={{ marginBottom: 0 }}>
                                                        <label className="form-label">Tip / Commission Paid (₹)</label>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            step="1"
                                                            className="form-input"
                                                            value={formData.tipAmount || ''}
                                                            onChange={(e) => setFormData({ ...formData, tipAmount: e.target.value })}
                                                            placeholder="e.g. 200 (Leave 0 if free)"
                                                        />
                                                    </div>
                                                )}
                                                {formData.acquisitionSource === 'justdial' && (
                                                    <div className="form-group" style={{ marginBottom: 0 }}>
                                                        <label className="form-label">JustDial Category</label>
                                                        <input
                                                            type="text"
                                                            className="form-input"
                                                            value={formData.campaignCategory || ''}
                                                            onChange={(e) => setFormData({ ...formData, campaignCategory: e.target.value })}
                                                            placeholder="e.g. AC Repair, Washing Machine"
                                                        />
                                                    </div>
                                                )}
                                                {(!initialData || !initialData.id) && showField('acquisitionSource') && (
                                                    <>
                                                        <div className="form-group" style={{ marginBottom: 0 }}>
                                                            <label className="form-label">Log Call / WhatsApp Lead Channel</label>
                                                            <select
                                                                className="form-select"
                                                                value={formData.leadChannel || ''}
                                                                onChange={(e) => setFormData({ ...formData, leadChannel: e.target.value })}
                                                                disabled={leadExists || checkingLead}
                                                                style={{ borderColor: leadExists ? '#10b981' : undefined }}
                                                            >
                                                                <option value="">-- Select Channel --</option>
                                                                <option value="call">Call Received</option>
                                                                <option value="whatsapp">WhatsApp Message Received</option>
                                                            </select>
                                                            {checkingLead && (
                                                                <span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)', display: 'block', marginTop: 4 }}>Checking Leads Directory...</span>
                                                            )}
                                                            {leadExists && (
                                                                <span style={{ color: '#10b981', fontSize: 'var(--font-size-xs)', fontWeight: 600, display: 'block', marginTop: 4 }}>
                                                                    ✓ Already in Leads Directory
                                                                    {existingLeadInfo?.lead_source ? ` (${existingLeadInfo.lead_source.replace(/_/g, ' ').toUpperCase()})` : ''}
                                                                    {existingLeadInfo?.first_contact_at ? ` · ${new Date(existingLeadInfo.first_contact_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="form-group" style={{ marginBottom: 0 }}>
                                                            <label className="form-label">Lead Arrival Date</label>
                                                            <input
                                                                type="date"
                                                                className="form-input"
                                                                value={formData.leadArrivalDate || ''}
                                                                onChange={(e) => setFormData({ ...formData, leadArrivalDate: e.target.value })}
                                                                disabled={leadExists || checkingLead}
                                                            />
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    {/* Bank Account Fields */}
                                    {(showField('accountNumber') || showField('bankName')) && (
                                        <>
                                            <div className="form-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                                                {showField('accountNumber') && (
                                                    <div className="form-group">
                                                        <label className="form-label">Account Number</label>
                                                        <input
                                                            type="text"
                                                            className="form-input"
                                                            value={formData.accountNumber}
                                                            onChange={(e) => setFormData({ ...formData, accountNumber: e.target.value })}
                                                            placeholder="Account number"
                                                        />
                                                    </div>
                                                )}
                                                {showField('bankName') && (
                                                    <div className="form-group">
                                                        <label className="form-label">Bank Name</label>
                                                        <input
                                                            type="text"
                                                            className="form-input"
                                                            value={formData.bankName}
                                                            onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                                                            placeholder="Bank name"
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                            <div className="form-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                                                {showField('branch') && (
                                                    <div className="form-group">
                                                        <label className="form-label">Branch</label>
                                                        <input
                                                            type="text"
                                                            className="form-input"
                                                            value={formData.branch}
                                                            onChange={(e) => setFormData({ ...formData, branch: e.target.value })}
                                                            placeholder="Branch name"
                                                        />
                                                    </div>
                                                )}
                                                {showField('ifscCode') && (
                                                    <div className="form-group">
                                                        <label className="form-label">IFSC Code</label>
                                                        <input
                                                            type="text"
                                                            className="form-input"
                                                            value={formData.ifscCode}
                                                            onChange={(e) => handleIFSCChange(e.target.value)}
                                                            placeholder="SBIN0001234"
                                                            maxLength={11}
                                                            style={{ borderColor: errors.ifscCode ? '#ef4444' : undefined }}
                                                        />
                                                        {errors.ifscCode && (
                                                            <span style={{ color: '#ef4444', fontSize: 'var(--font-size-xs)', display: 'block', marginTop: 'var(--spacing-xs)' }}>{errors.ifscCode}</span>
                                                        )}
                                                    </div>
                                                )}
                                                {showField('accountType') && (
                                                    <div className="form-group">
                                                        <label className="form-label">Account Type</label>
                                                        <select
                                                            className="form-select"
                                                            value={formData.accountType}
                                                            onChange={(e) => setFormData(prev => ({ ...prev, accountType: e.target.value }))}
                                                        >
                                                            <option value="savings">Savings</option>
                                                            <option value="current">Current</option>
                                                            <option value="od">Overdraft</option>
                                                        </select>
                                                    </div>
                                                )}
                                            </div>
                                            {(showField('micrCode') || showField('enableChequePrinting')) && (
                                                <div className="form-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)', alignItems: 'center' }}>
                                                    {showField('micrCode') && (
                                                        <div className="form-group">
                                                            <label className="form-label">MICR Code</label>
                                                            <input
                                                                type="text"
                                                                className="form-input"
                                                                value={formData.micrCode}
                                                                onChange={(e) => setFormData(prev => ({ ...prev, micrCode: e.target.value }))}
                                                                placeholder="e.g. 400002001"
                                                                maxLength={9}
                                                            />
                                                        </div>
                                                    )}
                                                    {showField('enableChequePrinting') && (
                                                        <div className="form-group" style={{ marginTop: '20px' }}>
                                                            <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-sm)', cursor: 'pointer' }}>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={Boolean(formData.enableChequePrinting)}
                                                                    onChange={(e) => setFormData(prev => ({ ...prev, enableChequePrinting: e.target.checked }))}
                                                                />
                                                                <span style={{ fontWeight: 500 }}>Enable Cheque Printing</span>
                                                            </label>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </>
                                    )}

                                    {/* Cash in Hand Currency */}
                                    {showField('currency') && (
                                        <div className="form-group" style={{ maxWidth: '240px' }}>
                                            <label className="form-label">Currency</label>
                                            <select
                                                className="form-select"
                                                value={formData.currency}
                                                onChange={(e) => setFormData(prev => ({ ...prev, currency: e.target.value }))}
                                            >
                                                <option value="INR">INR (₹)</option>
                                                <option value="USD">USD ($)</option>
                                                <option value="EUR">EUR (€)</option>
                                                <option value="GBP">GBP (£)</option>
                                            </select>
                                        </div>
                                    )}

                                    {/* GST Applicable (for Income/Expense Accounts) */}
                                    {showField('gstApplicable') && (
                                        <div style={{
                                            padding: 'var(--spacing-md)',
                                            backgroundColor: 'var(--bg-secondary)',
                                            borderRadius: 'var(--radius-md)',
                                            border: '1px solid var(--border-primary)',
                                            marginBottom: 'var(--spacing-md)'
                                        }}>
                                            <div className="form-group" style={{ marginBottom: formData.gstApplicable ? 'var(--spacing-md)' : 0 }}>
                                                <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-sm)', cursor: 'pointer' }}>
                                                    <input
                                                        type="checkbox"
                                                        checked={formData.gstApplicable}
                                                        onChange={(e) => setFormData({ ...formData, gstApplicable: e.target.checked })}
                                                    />
                                                    <span style={{ fontWeight: 500 }}>Is GST Applicable?</span>
                                                </label>
                                                <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)', display: 'block', marginTop: 'var(--spacing-xs)' }}>
                                                    Enable if this account is used in GST calculations
                                                </span>
                                            </div>

                                            {formData.gstApplicable && showField('gstRegistration') && (
                                                <>
                                                    <div className="form-group" style={{ marginBottom: formData.gstRegistration ? 'var(--spacing-md)' : 0 }}>
                                                        <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-sm)', cursor: 'pointer' }}>
                                                            <input
                                                                type="checkbox"
                                                                checked={formData.gstRegistration}
                                                                onChange={(e) => setFormData({ ...formData, gstRegistration: e.target.checked })}
                                                            />
                                                            <span style={{ fontWeight: 500 }}>Set/Alter GST Details</span>
                                                        </label>
                                                    </div>

                                                    {formData.gstRegistration && (
                                                        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                                                            <div className="form-group">
                                                                <label className="form-label">GSTIN</label>
                                                                <input
                                                                    type="text"
                                                                    className="form-input"
                                                                    value={formData.gstin}
                                                                    onChange={(e) => handleGSTINChange(e.target.value)}
                                                                    placeholder="27AABCU9603R1ZM"
                                                                    maxLength={15}
                                                                    style={{ borderColor: errors.gstin ? '#ef4444' : undefined }}
                                                                />
                                                                {errors.gstin && (
                                                                    <span style={{ color: '#ef4444', fontSize: 'var(--font-size-xs)' }}>{errors.gstin}</span>
                                                                )}
                                                            </div>
                                                            <div className="form-group">
                                                                <label className="form-label">PAN</label>
                                                                <input
                                                                    type="text"
                                                                    className="form-input"
                                                                    value={formData.pan}
                                                                    onChange={(e) => handlePANChange(e.target.value)}
                                                                    placeholder="ABCDE1234F"
                                                                    maxLength={10}
                                                                    style={{ borderColor: errors.pan ? '#ef4444' : undefined }}
                                                                />
                                                                {errors.pan && (
                                                                    <span style={{ color: '#ef4444', fontSize: 'var(--font-size-xs)' }}>{errors.pan}</span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    )}

                                    {/* Tax Fields */}
                                    {(showField('taxRate') || showField('roundingMethod')) && (
                                        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                                            {showField('taxRate') && (
                                                <div className="form-group">
                                                    <label className="form-label">Tax Rate (%)</label>
                                                    <input
                                                        type="number"
                                                        className="form-input"
                                                        value={formData.taxRate}
                                                        onChange={(e) => setFormData({ ...formData, taxRate: parseFloat(e.target.value) || 0 })}
                                                        placeholder="0"
                                                        step="0.01"
                                                    />
                                                </div>
                                            )}
                                            {showField('roundingMethod') && (
                                                <div className="form-group">
                                                    <label className="form-label">Rounding Method</label>
                                                    <select
                                                        className="form-select"
                                                        value={formData.roundingMethod}
                                                        onChange={(e) => setFormData({ ...formData, roundingMethod: e.target.value })}
                                                    >
                                                        <option value="normal">Normal Rounding</option>
                                                        <option value="upward">Upward Rounding</option>
                                                        <option value="downward">Downward Rounding</option>
                                                    </select>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Fixed Asset Fields */}
                                    {showField('assetCategory') && (
                                        <>
                                            <div className="form-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                                                <div className="form-group">
                                                    <label className="form-label">Asset Category</label>
                                                    <input
                                                        type="text"
                                                        className="form-input"
                                                        value={formData.assetCategory}
                                                        onChange={(e) => setFormData({ ...formData, assetCategory: e.target.value })}
                                                        placeholder="e.g., Furniture, Equipment"
                                                    />
                                                </div>
                                                <div className="form-group">
                                                    <label className="form-label">Purchase Date</label>
                                                    <input
                                                        type="date"
                                                        className="form-input"
                                                        value={formData.purchaseDate}
                                                        onChange={(e) => setFormData({ ...formData, purchaseDate: e.target.value })}
                                                    />
                                                </div>
                                            </div>
                                            <div className="form-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                                                <div className="form-group">
                                                    <label className="form-label">Purchase Value (₹)</label>
                                                    <input
                                                        type="number"
                                                        className="form-input"
                                                        value={formData.purchaseValue}
                                                        onChange={(e) => setFormData(prev => ({ ...prev, purchaseValue: parseFloat(e.target.value) || 0 }))}
                                                        placeholder="0"
                                                        step="0.01"
                                                    />
                                                </div>
                                                <div className="form-group">
                                                    <label className="form-label">Depreciation Method</label>
                                                    <select
                                                        className="form-select"
                                                        value={formData.depreciationMethod}
                                                        onChange={(e) => setFormData(prev => ({ ...prev, depreciationMethod: e.target.value }))}
                                                    >
                                                        <option value="slm">Straight Line Method</option>
                                                        <option value="wdv">Written Down Value</option>
                                                    </select>
                                                </div>
                                                <div className="form-group">
                                                    <label className="form-label">Depreciation Rate (%)</label>
                                                    <input
                                                        type="number"
                                                        className="form-input"
                                                        value={formData.depreciationRate}
                                                        onChange={(e) => setFormData(prev => ({ ...prev, depreciationRate: parseFloat(e.target.value) || 0 }))}
                                                        placeholder="0"
                                                        step="0.01"
                                                    />
                                                </div>
                                                <div className="form-group">
                                                    <label className="form-label">Useful Life (Yrs)</label>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        className="form-input"
                                                        value={formData.usefulLife}
                                                        onChange={(e) => setFormData(prev => ({ ...prev, usefulLife: parseFloat(e.target.value) || 0 }))}
                                                        placeholder="0"
                                                        step="0.5"
                                                    />
                                                </div>
                                            </div>
                                        </>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Footer */}
                        <div className="modal-footer">
                            <button type="button" className="btn btn-secondary" onClick={handleClose} disabled={isBusy}>
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="btn btn-primary"
                                disabled={isBusy}
                                style={{ minWidth: '140px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                            >
                                {isBusy && <Loader2 size={16} className="animate-spin" />}
                                {imageUploading
                                    ? 'Uploading Image...'
                                    : isBusy
                                        ? (initialData?.id ? 'Saving...' : 'Creating...')
                                        : (initialData?.id ? 'Save Changes' : 'Create Account')}
                            </button>
                        </div>
                    </form>
                </div>

                {/* Group Creation Modal */}
                {showGroupForm && (
                    <GroupCreationModal
                        groups={groups}
                        onClose={() => setShowGroupForm(false)}
                        onSave={async (newGroupData) => {
                            try {
                                const result = await accountGroupsAPI.create(newGroupData);

                                // Auto-select the new group in the "Under" dropdown
                                setFormData(prev => ({ ...prev, under: result.id }));

                                // Refresh parental list
                                if (onGroupCreated) onGroupCreated();

                                setShowGroupForm(false);
                                alert(`Group "${result.name}" created successfully!`);
                            } catch (err) {
                                console.error('Error creating group:', err);
                                alert(`Failed to create group: ${err.message}`);
                                throw err;
                            }
                        }}
                    />
                )}
            </div>

            {/* Confirm Close Dialog */}
            <ConfirmDialog
                isOpen={showConfirmClose}
                onClose={() => setShowConfirmClose(false)}
                onConfirm={onClose}
                title="Discard Changes?"
                message="You have unsaved changes. Are you sure you want to close this form?"
                confirmText="Discard Changes"
                cancelText="Continue Editing"
                variant="warning"
            />
        </>
    );
}

export default NewAccountForm;
