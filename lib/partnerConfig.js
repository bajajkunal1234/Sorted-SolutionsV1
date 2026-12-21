/**
 * Shared Partner App configuration, 3-tier economics, and default Onboarding Settings.
 * Stored in `website_settings` under key `'partner-app-settings'` and merged at runtime.
 */

export const PARTNER_SETTINGS_KEY = 'partner-app-settings';

export const DEFAULT_BLOCK_REASONS = [
    { id: 'personal_payment', label: 'Asked Customer for Personal Payment', severity: 'critical', showToPartner: true, active: true },
    { id: 'direct_solicitation', label: 'Shared Personal Number / Solicited Direct Business', severity: 'critical', showToPartner: true, active: true },
    { id: 'inflated_pricing', label: 'Quoted Inflated Price / Unauthorised Extra Charges', severity: 'high', showToPartner: true, active: true },
    { id: 'part_substitution', label: 'Unauthorised Spare-Part Substitution', severity: 'critical', showToPartner: true, active: true },
    { id: 'unreconciled_cash', label: 'Cash Collected Not Recorded / Revenue Leakage', severity: 'critical', showToPartner: true, active: true },
    { id: 'fake_completion', label: 'Fake Job Completion / GPS Spoofing', severity: 'critical', showToPartner: true, active: true },
    { id: 'unprofessional_behaviour', label: 'Unprofessional Behaviour / Customer Escalation', severity: 'high', showToPartner: true, active: true },
    { id: 'repeated_cancellations', label: 'Repeated Cancellations or No-Shows', severity: 'medium', showToPartner: true, active: true },
    { id: 'fake_kyc_docs', label: 'Invalid / Fraudulent KYC or Identity Documents', severity: 'critical', showToPartner: true, active: true },
    { id: 'low_quality_repeats', label: 'Excessive Workmanship Repeat Calls / Low FTFR', severity: 'medium', showToPartner: true, active: true },
    { id: 'compliance_hold', label: 'Documentation / T-Shirt / Toolkit Compliance Hold', severity: 'low', showToPartner: true, active: true },
    { id: 'other', label: 'Other Policy / Operations Reason', severity: 'medium', showToPartner: true, active: true },
];

/**
 * Single source of truth determining whether a partner can view/accept jobs and toggle availability.
 * Requires: not fired, not blocked, onboarding_status === 'approved', and is_active === true.
 */
export function getPartnerAccessState(partner) {
    if (!partner) {
        return {
            eligibleForJobs: false,
            gate: 'unauthenticated',
            title: '',
            subtitle: '',
            canEditOnboarding: false,
            canEditCoverage: false,
        };
    }

    if (partner.is_fired) {
        return {
            eligibleForJobs: false,
            gate: 'terminated',
            title: 'Partner Account Terminated',
            subtitle: 'Your partner account has been terminated. Please contact Sorted Partner Desk for queries.',
            canEditOnboarding: false,
            canEditCoverage: false,
        };
    }

    if (partner.is_blocked) {
        const showReason = partner.show_block_reason_to_partner !== false;
        const reasonText = showReason && partner.blocked_reason_label
            ? partner.blocked_reason_label
            : 'Your Sorted Partner ID is temporarily blocked by Operations. Contact Sorted Support.';
        return {
            eligibleForJobs: false,
            gate: 'blocked',
            title: 'Partner ID Blocked',
            subtitle: reasonText,
            notes: showReason ? (partner.blocked_notes || '') : '',
            blockedAt: partner.blocked_at || null,
            canEditOnboarding: false,
            canEditCoverage: false,
        };
    }

    const obStatus = partner.onboarding_status || 'approved';
    if (obStatus !== 'approved') {
        const isSubmitted = obStatus === 'submitted';
        const isRevision = obStatus === 'revision_requested';
        const isRejected = obStatus === 'rejected';
        return {
            eligibleForJobs: false,
            gate: isSubmitted ? 'under_review' : isRevision ? 'revision_requested' : isRejected ? 'rejected' : 'onboarding',
            title: isSubmitted
                ? 'Application Received — Interview Call Next'
                : isRevision
                ? 'Action Needed on Onboarding'
                : isRejected
                ? 'Onboarding Application Declined'
                : 'Complete Onboarding to Unlock Jobs',
            subtitle: isSubmitted
                ? 'Thank you for applying! Our team will call you for an interview, and onboarding agreement signing will happen after interview approval.'
                : isRejected
                ? 'Your onboarding application was not approved. Please contact Sorted Partner Desk.'
                : 'Finish all 3 onboarding steps. Next, our team will call you for an interview and further onboarding process.',
            canEditOnboarding: !isRejected,
            canEditCoverage: !isRejected,
        };
    }

    if (partner.is_active !== true) {
        return {
            eligibleForJobs: false,
            gate: 'inactive',
            title: 'Partner ID Not Active Yet',
            subtitle: 'Your onboarding is approved, and Admin will mark your Partner ID Active when you are ready for dispatch.',
            canEditOnboarding: false,
            canEditCoverage: true,
        };
    }

    return {
        eligibleForJobs: true,
        gate: 'active',
        title: 'Partner Active',
        subtitle: "Let's help you finish your workday",
        canEditOnboarding: false,
        canEditCoverage: true,
    };
}

export const SKILL_DEPTH_OPTIONS = [
    { id: 'service', label: 'Routine Service / Cleaning' },
    { id: 'install', label: 'Install / Uninstall' },
    { id: 'repair', label: 'Component / Mechanical Repair' },
    { id: 'deep_tech', label: 'PCB / Sealed System / Gas Charging' },
];

export const CORE_APPLIANCE_OPTIONS = [
    { id: 'ac', name: 'Air Conditioner (AC)', brands: ['Daikin', 'Voltas', 'LG', 'Samsung', 'Blue Star', 'Hitachi', 'Carrier', 'Panasonic', 'Lloyd', 'O General', 'Godrej', 'Whirlpool'] },
    { id: 'washing_machine', name: 'Washing Machine', brands: ['LG', 'Samsung', 'IFB', 'Bosch', 'Whirlpool', 'Godrej', 'Haier', 'Siemens', 'Panasonic'] },
    { id: 'refrigerator', name: 'Refrigerator', brands: ['LG', 'Samsung', 'Whirlpool', 'Godrej', 'Haier', 'Bosch', 'Liebherr', 'Panasonic'] },
    { id: 'oven', name: 'Microwave / Oven / OTG', brands: ['LG', 'Samsung', 'IFB', 'Morphy Richards', 'Bajaj', 'Whirlpool', 'Bosch'] },
    { id: 'water_purifier', name: 'Water Purifier (RO / UV)', brands: ['Kent', 'Aquaguard / Eureka Forbes', 'Pureit', 'Livpure', 'AO Smith', 'LG', 'Blue Star'] },
    { id: 'hob', name: 'Gas Stove / Built-in HOB', brands: ['Faber', 'Elica', 'Glen', 'Prestige', 'Sunflame', 'Hindware', 'Kaff'] },
];

export const TIER_ORDER = ['freelance', 'hybrid', 'salaried'];

export function normalizeTierKey(tierKey) {
    const raw = String(tierKey || '').trim().toLowerCase();
    if (raw === 'flex' || raw === 'freelance' || raw === 'l1') return 'freelance';
    if (raw === 'growth' || raw === 'hybrid' || raw === 'l2') return 'hybrid';
    if (raw === 'core' || raw === 'salaried' || raw === 'l3') return 'salaried';
    return 'freelance';
}

export const DEFAULT_TIER_POLICIES = {
    freelance: {
        id: 'freelance',
        code: 'flex',
        level: 1,
        label: 'Flex',
        shortLabel: 'L1 Flex',
        badgeColor: '#f59e0b',
        tagline: '₹2,000 onboarding fee • Job earnings up to 70% • ₹250/lead (4 free leads)',
        onboardingFee: 2000,
        onboardingRule: '₹2,000 Onboarding Fees',
        insuranceCovered: false,
        travelPaidBy: 'technician',
        leadFee: 250,
        freeLeadsIncluded: 4,
        minWalletBalance: 500,
        basicSalary: 0,
        salaryEligibilityJobs: 0,
        incentiveCap: 0,
        jobSharePercent: 70,
        tshirtPolicy: 'optional',
        toolkitPolicy: 'own',
        sparePartsPolicy: 'technician',
        locationsControl: 'technician',
        workingHours: 'Jobs between working hours',
        commissionCapPercent: 30,
        minJobsToPromote: 25,
        minRatingToPromote: 4.3,
        minFtfrToPromote: 75,
    },
    hybrid: {
        id: 'hybrid',
        code: 'growth',
        level: 2,
        label: 'Growth',
        shortLabel: 'L2 Growth',
        badgeColor: '#6366f1',
        tagline: '₹15,000 starting basic salary • Job earnings up to 40% • Incentives up to ₹45,000/mo',
        onboardingFee: 0,
        onboardingRule: 'Depending on Flex Jobs Performance',
        insuranceCovered: false,
        travelPaidBy: 'technician',
        leadFee: 200,
        freeLeadsIncluded: 0,
        minWalletBalance: 1000,
        basicSalary: 15000,
        salaryEligibilityJobs: 50,
        incentiveCap: 45000,
        jobSharePercent: 40,
        tshirtPolicy: 'compulsory',
        toolkitPolicy: 'own',
        sparePartsPolicy: 'technician',
        locationsControl: 'company',
        workingHours: 'Fixed Working Hours (9 AM – 7 PM) Mon–Sat',
        commissionCapPercent: 60,
        minJobsToPromote: 100,
        minRatingToPromote: 4.5,
        minFtfrToPromote: 82,
    },
    salaried: {
        id: 'salaried',
        code: 'core',
        level: 3,
        label: 'Core',
        shortLabel: 'L3 Core',
        badgeColor: '#10b981',
        tagline: '₹44,000 starting basic salary • Company paid leads & travel • Up to ₹1.5L/mo incentives',
        onboardingFee: 0,
        onboardingRule: 'Depending on Growth Jobs Performance',
        insuranceCovered: true,
        travelPaidBy: 'company',
        leadFee: 0,
        freeLeadsIncluded: 0,
        minWalletBalance: 0,
        basicSalary: 44000,
        salaryEligibilityJobs: 0,
        incentiveCap: 150000,
        jobSharePercent: 10,
        tshirtPolicy: 'compulsory',
        toolkitPolicy: 'company',
        sparePartsPolicy: 'company',
        locationsControl: 'company',
        workingHours: 'Fixed Working Hours (9 AM – 7 PM) Rotational Off',
        commissionCapPercent: 90,
        minJobsToPromote: 0,
        minRatingToPromote: 4.6,
        minFtfrToPromote: 85,
    },
};

export function resolveTierConfig(settings, tierKey) {
    const key = normalizeTierKey(tierKey);
    const defaults = DEFAULT_TIER_POLICIES[key] || DEFAULT_TIER_POLICIES.freelance;
    const saved = settings?.tiers?.[key] || {};
    return { ...defaults, ...saved };
}

export const INITIAL_ONBOARDING_STEP_IDS = ['identity', 'skills', 'coverage'];

export const DEFAULT_PARTNER_SETTINGS = {
    onboarding: {
        allowSelfOnboarding: true,
        requireOtpVerification: true,
        autoApproveL1: false,
        showOnboardingBannerOnHome: true,
        defaultStartingTier: 'freelance',
        welcomeHeadline: 'Join Sorted Solutions as a Service Partner',
        welcomeSubtitle: '',
        steps: [
            { id: 'identity', title: 'Profile Details', enabled: true },
            { id: 'skills', title: 'Appliances & Experience', enabled: true },
            { id: 'coverage', title: 'Pincode Map & Hours', enabled: true },
        ],
        requiredFields: {
            email: false,
            pastWorkplace: true,
            tshirtSize: false,
            selfie: true,
            aadhaar: true,
            pan: true,
            drivingLicence: false,
            policeVerification: false,
            bankDetails: true,
            cancelledCheque: false,
            toolkitPhoto: false,
            introVideo: false,
            emergencyContact: true,
            localReference: false,
            minPincodes: 2,
        },
        minPassScorePercent: 60,
        defaultRadiusKm: 6,
        toolkitOptions: [
            'Digital Multimeter / Clamp Meter',
            'Manifold Pressure Gauge',
            'Vacuum Pump',
            'High-Pressure Jet Pump',
            'Brazing / Welding Torch',
            'Refrigerant Weighing Scale',
            'Folding Aluminium Ladder',
            'PCB Soldering & Blower Kit',
            'AC Jacket & Drain Bag Kit',
        ],
        vehicleOptions: [
            { id: 'bike-petrol', label: 'Motorcycle (Petrol)' },
            { id: 'mopid-petrol', label: 'Scooter / Moped (Petrol)' },
            { id: 'ev-2w', label: 'Electric 2-Wheeler' },
            { id: 'public', label: 'Public Transport / Walk' },
        ],
        languageOptions: ['Hindi', 'Marathi', 'English', 'Gujarati', 'Tamil', 'Telugu'],
        agreementClauses: [
            {
                id: 'no_personal_payment',
                title: 'Zero Personal UPI / Cash Diversion',
                text: 'All customer payments must be recorded inside the Sorted Partner app and settled via Sorted Razorpay, Company UPI, or verified cash handover. Accepting money into personal accounts leads to immediate termination.',
                required: true,
            },
            {
                id: 'no_direct_soliciting',
                title: 'Non-Solicitation & Customer Privacy',
                text: 'Sharing personal phone numbers or soliciting Sorted customers for private/direct work during or after visits is strictly prohibited.',
                required: true,
            },
            {
                id: 'process_and_warranty',
                title: 'Transparent Quotes, GPS Check-In & Warranty',
                text: 'I will check in/out at the customer doorstep on GPS, share upfront rates before repairs, upload genuine before/after photos, and take accountability for repeat visits within warranty.',
                required: true,
            },
            {
                id: 'tier_terms',
                title: 'Partner Tier, Leads & Job Share Terms (Flex → Growth → Core)',
                text: 'I understand Flex partners pay a ₹2,000 onboarding fee, receive 4 free leads followed by ₹250/lead, earn up to 70% job share with ₹500 minimum wallet balance, and promotions to Growth/Core depend on job performance.',
                required: true,
            },
        ],
        quizQuestions: [
            {
                id: 'q_ac_1',
                category: 'ac',
                question: 'In a Split AC using R-32 refrigerant, what is the typical running suction pressure range at ~35°C ambient?',
                options: ['35–45 PSI', '60–75 PSI', '115–135 PSI', '220–260 PSI'],
                correctIndex: 2,
            },
            {
                id: 'q_ac_2',
                category: 'ac',
                question: 'If an AC indoor coil freezes over evenly with low airflow while suction pressure drops low, what are the primary suspects?',
                options: ['Oversized capacitor', 'Dirty blower/filter or low refrigerant', 'High voltage supply', 'Blocked drain pipe only'],
                correctIndex: 1,
            },
            {
                id: 'q_wm_1',
                category: 'washing_machine',
                question: 'A front-load washing machine stops before spinning and shows a drain error. What should you inspect first?',
                options: ['Coin trap / drain filter & drain pump', 'Inlet solenoid valve only', 'Door lock thermistor only', 'Detergent dispenser'],
                correctIndex: 0,
            },
            {
                id: 'q_ref_1',
                category: 'refrigerator',
                question: 'In a frost-free double-door refrigerator, cooling is fine in the freezer but weak in the fresh food compartment. Most likely cause?',
                options: ['Compressor burnout', 'Blocked air duct / defrost failure (heater/bimetal/fan)', 'Door gasket upside down', 'Condenser fan running too fast'],
                correctIndex: 1,
            },
            {
                id: 'q_policy_1',
                category: 'general',
                question: 'A customer asks to pay directly to your personal GPay to save invoice GST. What is the Sorted policy?',
                options: ['Accept and settle later', 'Politely refuse and collect only via the Sorted app invoice/payment flow', 'Take half in personal UPI', 'Skip generating the invoice'],
                correctIndex: 1,
            },
            {
                id: 'q_policy_2',
                category: 'general',
                question: 'Before starting any spare-part replacement during a repair job, what must you do inside the app?',
                options: ['Buy the part first and bill later', 'Share the upfront quotation and get customer approval', 'Ask customer verbally with no quote', 'Mark the job closed first'],
                correctIndex: 1,
            },
        ],
    },
    tiers: DEFAULT_TIER_POLICIES,
    appFeatures: {
        emergencyPhone: '+918928895590',
        helpWhatsapp: '+918928895590',
        homeAnnouncement: 'Flex Partners get 4 FREE leads on activation! Keep your wallet & availability updated.',
        bannerActive: true,
        enabledTabs: {
            home: true,
            new: true,
            ongoing: true,
            target: true,
            money: true,
        },
        showCoinsBadge: true,
        showEmergencyButton: true,
        showHelpPill: true,
        minAppVersion: '2.0.0',
        partnerApkUrl: '/downloads/partner-app.apk',
    },
    blockReasons: DEFAULT_BLOCK_REASONS,
    pipelineGates: {
        requireOnWayGps: true,
        requireStartOtp: true,
        requireGeofenceCheckin: true,
        maxGeofenceMeters: 300,
        requireBeforeAfterPhotos: true,
        requireQuoteOtp: true,
        requireCompanyApprovalOffCatalog: true,
        forceInspectionInvoiceOnDenial: true,
        requireVisit2CustomerConfirmation: true,
        requireEndOtp: true,
        overrideCodeTtlMinutes: 10,
    },
    finance: {
        weeklySettlementDay: 'tuesday',
        maxNegativeWalletBalance: -1000,
        maxAdvanceCapPercent: 50,
        inspectionFeeSortedPercent: 0,
        defaultInspectionFee: 299,
        categoryInspectionFees: {
            ac: 399,
            refrigerator: 299,
            washing_machine: 299,
            oven: 299,
            water_purifier: 249,
            hob: 299,
        },
    },
    warranty: {
        repairWarrantyDays: 90,
        serviceWarrantyDays: 0,
        installWarrantyDays: 0,
        enablePenaltyReworkTransfer: true,
        repeatReasonOptions: [
            { code: 'workmanship_issue', label: 'Improper Workmanship / Installation Error', faultOwner: 'original_partner_workmanship', active: true },
            { code: 'defective_spare_part', label: 'Partner-Sourced Defective Spare Part', faultOwner: 'original_partner_part', active: true },
            { code: 'incomplete_diagnosis', label: 'Missed Root Cause During First Visit', faultOwner: 'original_partner_workmanship', active: true },
            { code: 'new_unrelated_fault', label: 'New / Unrelated Issue Discovered', faultOwner: 'new_unrelated_issue', active: true },
            { code: 'customer_misuse', label: 'Customer Misuse / Voltage / External Damage', faultOwner: 'customer_misuse', active: true },
            { code: 'dispatch_error', label: 'Wrong Assignment / Dispatch Error', faultOwner: 'company_dispatch', active: true },
        ],
    },
    smartAssign: {
        dispatchMode: 'timed_cascade',
        offerTimeoutMinutes: 5,
        allowPartnerReject: true,
        weights: {
            distance: 30,
            onTime: 25,
            qualityRating: 25,
            conversionAndLoad: 20,
        },
        excludedPartnerIds: [],
        partnerPriorityOverrides: {},
        refundLeadOnCxCancel: true,
        refundLeadOnCxNoShow: true,
        refundLeadOnAdminReassign: true,
    },
    amcRental: {
        inHouseLeadFee: 0,
        collectFromCustomerOnCovered: false,
        payoutMatrix: [
            { contractType: 'amc', jobType: 'service', appliance: 'ac', payoutAmount: 350 },
            { contractType: 'amc', jobType: 'repair', appliance: 'ac', payoutAmount: 450 },
            { contractType: 'rental', jobType: 'service', appliance: 'ac', payoutAmount: 350 },
            { contractType: 'rental', jobType: 'repair', appliance: 'ac', payoutAmount: 450 },
            { contractType: 'rental', jobType: 'install', appliance: 'ac', payoutAmount: 700 },
            { contractType: 'rental', jobType: 'uninstall', appliance: 'ac', payoutAmount: 450 },
        ],
    },
};

export function mergePartnerSettings(saved = {}) {
    const raw = saved && typeof saved === 'object' ? saved : {};
    return {
        onboarding: {
            ...DEFAULT_PARTNER_SETTINGS.onboarding,
            ...(raw.onboarding || {}),
            requiredFields: {
                ...DEFAULT_PARTNER_SETTINGS.onboarding.requiredFields,
                ...(raw.onboarding?.requiredFields || {}),
            },
            steps: (() => {
                const rawSteps = Array.isArray(raw.onboarding?.steps) ? raw.onboarding.steps : [];
                const activeSteps = rawSteps.filter(s => INITIAL_ONBOARDING_STEP_IDS.includes(s?.id));
                return activeSteps.length > 0 ? activeSteps : DEFAULT_PARTNER_SETTINGS.onboarding.steps;
            })(),
            toolkitOptions: Array.isArray(raw.onboarding?.toolkitOptions) && raw.onboarding.toolkitOptions.length > 0
                ? raw.onboarding.toolkitOptions
                : DEFAULT_PARTNER_SETTINGS.onboarding.toolkitOptions,
            vehicleOptions: Array.isArray(raw.onboarding?.vehicleOptions) && raw.onboarding.vehicleOptions.length > 0
                ? raw.onboarding.vehicleOptions
                : DEFAULT_PARTNER_SETTINGS.onboarding.vehicleOptions,
            languageOptions: Array.isArray(raw.onboarding?.languageOptions) && raw.onboarding.languageOptions.length > 0
                ? raw.onboarding.languageOptions
                : DEFAULT_PARTNER_SETTINGS.onboarding.languageOptions,
            agreementClauses: Array.isArray(raw.onboarding?.agreementClauses) && raw.onboarding.agreementClauses.length > 0
                ? raw.onboarding.agreementClauses
                : DEFAULT_PARTNER_SETTINGS.onboarding.agreementClauses,
            quizQuestions: Array.isArray(raw.onboarding?.quizQuestions) && raw.onboarding.quizQuestions.length > 0
                ? raw.onboarding.quizQuestions
                : DEFAULT_PARTNER_SETTINGS.onboarding.quizQuestions,
        },
        tiers: {
            freelance: { ...DEFAULT_PARTNER_SETTINGS.tiers.freelance, ...(raw.tiers?.freelance || {}) },
            hybrid: { ...DEFAULT_PARTNER_SETTINGS.tiers.hybrid, ...(raw.tiers?.hybrid || {}) },
            salaried: { ...DEFAULT_PARTNER_SETTINGS.tiers.salaried, ...(raw.tiers?.salaried || {}) },
        },
        appFeatures: (() => {
            const rawApkUrl = raw.appFeatures?.partnerApkUrl;
            const normalizedApkUrl = !rawApkUrl || rawApkUrl === '/downloads/technician-app-v10.apk'
                ? DEFAULT_PARTNER_SETTINGS.appFeatures.partnerApkUrl
                : rawApkUrl;
            return {
                ...DEFAULT_PARTNER_SETTINGS.appFeatures,
                ...(raw.appFeatures || {}),
                partnerApkUrl: normalizedApkUrl,
                enabledTabs: {
                    ...DEFAULT_PARTNER_SETTINGS.appFeatures.enabledTabs,
                    ...(raw.appFeatures?.enabledTabs || {}),
                },
            };
        })(),
        blockReasons: Array.isArray(raw.blockReasons) && raw.blockReasons.length > 0
            ? raw.blockReasons
            : DEFAULT_BLOCK_REASONS,
        pipelineGates: {
            ...DEFAULT_PARTNER_SETTINGS.pipelineGates,
            ...(raw.pipelineGates || {}),
        },
        finance: {
            ...DEFAULT_PARTNER_SETTINGS.finance,
            ...(raw.finance || {}),
            categoryInspectionFees: {
                ...DEFAULT_PARTNER_SETTINGS.finance.categoryInspectionFees,
                ...(raw.finance?.categoryInspectionFees || {}),
            },
        },
        warranty: {
            ...DEFAULT_PARTNER_SETTINGS.warranty,
            ...(raw.warranty || {}),
            repeatReasonOptions: Array.isArray(raw.warranty?.repeatReasonOptions) && raw.warranty.repeatReasonOptions.length > 0
                ? raw.warranty.repeatReasonOptions
                : DEFAULT_PARTNER_SETTINGS.warranty.repeatReasonOptions,
        },
        smartAssign: {
            ...DEFAULT_PARTNER_SETTINGS.smartAssign,
            ...(raw.smartAssign || {}),
            weights: {
                ...DEFAULT_PARTNER_SETTINGS.smartAssign.weights,
                ...(raw.smartAssign?.weights || {}),
            },
            excludedPartnerIds: Array.isArray(raw.smartAssign?.excludedPartnerIds)
                ? raw.smartAssign.excludedPartnerIds
                : [],
            partnerPriorityOverrides: raw.smartAssign?.partnerPriorityOverrides && typeof raw.smartAssign.partnerPriorityOverrides === 'object'
                ? raw.smartAssign.partnerPriorityOverrides
                : {},
        },
        amcRental: {
            ...DEFAULT_PARTNER_SETTINGS.amcRental,
            ...(raw.amcRental || {}),
            payoutMatrix: Array.isArray(raw.amcRental?.payoutMatrix) && raw.amcRental.payoutMatrix.length > 0
                ? raw.amcRental.payoutMatrix
                : DEFAULT_PARTNER_SETTINGS.amcRental.payoutMatrix,
        },
    };
}

/** Compute IST YYYY-MM-DD shifted by `offsetDays` */
export function getISTDateYMD(offsetDays = 0) {
    const now = new Date();
    const utc = now.getTime() + now.getTimezoneOffset() * 60000;
    const ist = new Date(utc + 5.5 * 3600000 + offsetDays * 86400000);
    const y = ist.getFullYear();
    const m = String(ist.getMonth() + 1).padStart(2, '0');
    const d = String(ist.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function formatShortDayLabel(ymd) {
    if (!ymd) return '';
    const d = new Date(`${ymd}T00:00:00`);
    if (isNaN(d.getTime())) return ymd;
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: '2-digit' });
}

export function getGreetingByISTHour() {
    const now = new Date();
    const utc = now.getTime() + now.getTimezoneOffset() * 60000;
    const ist = new Date(utc + 5.5 * 3600000);
    const h = ist.getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
}

export function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos((lat1 * Math.PI) / 180) *
            Math.cos((lat2 * Math.PI) / 180) *
            Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
