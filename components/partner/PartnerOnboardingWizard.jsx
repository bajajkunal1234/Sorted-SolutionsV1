'use client';

import { useState, useMemo } from 'react';
import dynamic from 'next/dynamic';
import {
    Camera, Check, ChevronLeft, ChevronRight, Upload, Loader2,
    Wrench, MapPin, ShieldCheck, Award, Smartphone, CheckCircle2,
    AlertCircle, Video, Sparkles, Car, CreditCard, UserCheck,
    Plus, Trash2, Briefcase
} from 'lucide-react';
import { CORE_APPLIANCE_OPTIONS, SKILL_DEPTH_OPTIONS } from '@/lib/partnerConfig';

const PincodeCoverageMap = dynamic(() => import('./PincodeCoverageMap'), {
    ssr: false,
    loading: () => (
        <div style={{ height: 280, borderRadius: 14, backgroundColor: '#f1f5f9', border: '1px dashed #cbd5e1', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', fontSize: 13 }}>
            Loading Mumbai Pincode Map...
        </div>
    ),
});

const TSHIRT_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
const WORK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

async function uploadFileToServer(file, folder = 'partner-onboarding') {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('bucket', 'media');
    fd.append('folder', folder);
    const res = await fetch('/api/upload', { method: 'POST', body: fd });
    const data = await res.json();
    if (!res.ok || !data.success) {
        throw new Error(data.error || 'Upload failed');
    }
    return data.url;
}

function deriveInitialWorkHistory(existing, partner) {
    if (Array.isArray(existing.workHistory) && existing.workHistory.length > 0) {
        return existing.workHistory.map(w => ({
            company: String(w?.company || ''),
            years: w?.years !== undefined && w?.years !== null ? String(w.years) : '',
        }));
    }
    const rawPlace = String(existing.pastWorkplace || '').trim();
    const rawYears = existing.yearsExperience ?? partner?.years_experience ?? '';
    if (rawPlace && !['na', 'n/a', 'none', 'fresher'].includes(rawPlace.toLowerCase())) {
        return [{ company: rawPlace, years: rawYears !== '' && Number(rawYears) > 0 ? String(rawYears) : '' }];
    }
    return [{ company: '', years: '' }];
}

function deriveInitialExperienceType(existing, partner) {
    if (existing.experienceType === 'fresher' || existing.experienceType === 'experienced') {
        return existing.experienceType;
    }
    const rawPlace = String(existing.pastWorkplace || '').trim().toLowerCase();
    const rawYears = Number(existing.yearsExperience ?? partner?.years_experience ?? 0);
    if ((Array.isArray(existing.workHistory) && existing.workHistory.length > 0) || rawYears > 0) {
        return 'experienced';
    }
    if (rawPlace && ['na', 'n/a', 'none', 'fresher'].includes(rawPlace)) {
        return 'fresher';
    }
    if (rawPlace) return 'experienced';
    return '';
}

function buildExperiencePayload(experienceType, workHistory) {
    if (experienceType === 'fresher') {
        return {
            experienceType: 'fresher',
            yearsExperience: 0,
            pastWorkplace: 'Fresher',
            workHistory: [],
        };
    }
    const cleaned = (workHistory || [])
        .map(w => ({ company: String(w?.company || '').trim(), years: Number(w?.years || 0) }))
        .filter(w => w.company && w.years > 0);
    const totalYears = Number(cleaned.reduce((sum, w) => sum + w.years, 0).toFixed(1));
    const summary = cleaned.map(w => `${w.company} (${w.years} yr${w.years === 1 ? '' : 's'})`).join(', ');
    return {
        experienceType: 'experienced',
        yearsExperience: totalYears,
        pastWorkplace: summary,
        workHistory: cleaned,
    };
}

export default function PartnerOnboardingWizard({
    partner,
    sessionToken,
    settings,
    appliancesCatalog = CORE_APPLIANCE_OPTIONS,
    onSaved,
    onCompleted,
    onClose,
}) {
    const obSettings = settings?.onboarding || {};
    const tierCfg = settings?.tiers?.[partner?.partner_tier || 'freelance'] || settings?.tiers?.freelance || {};
    const req = obSettings.requiredFields || {};

    const enabledSteps = useMemo(() => {
        const list = (obSettings.steps || []).filter(s => s.enabled !== false);
        return list.length > 0 ? list : [
            { id: 'identity', title: 'Profile & Experience' },
            { id: 'skills', title: 'Appliances & Toolkit' },
            { id: 'coverage', title: 'Pincode Map & Hours' },
            { id: 'kyc', title: 'Vehicle, KYC & Bank' },
            { id: 'assessment', title: 'Trade Quiz & E-Sign' },
        ];
    }, [obSettings.steps]);

    const initialStepIdx = Math.min(
        Math.max(0, Number(partner?.onboarding_step || 1) - 1),
        enabledSteps.length - 1
    );

    const [stepIdx, setStepIdx] = useState(initialStepIdx);
    const [saving, setSaving] = useState(false);
    const [uploadingKey, setUploadingKey] = useState('');
    const [error, setError] = useState('');
    const [deviceCheck, setDeviceCheck] = useState(null);

    const existing = partner?.onboarding_data || {};
    const [form, setForm] = useState({
        fullName: existing.fullName || partner?.name || '',
        email: existing.email || partner?.email || '',
        selfieUrl: existing.selfieUrl || partner?.photo_url || '',
        languages: Array.isArray(existing.languages) ? existing.languages : ['Hindi', 'Marathi'],
        experienceType: deriveInitialExperienceType(existing, partner),
        workHistory: deriveInitialWorkHistory(existing, partner),
        yearsExperience: existing.yearsExperience ?? partner?.years_experience ?? '',
        pastWorkplace: existing.pastWorkplace || '',
        tshirtSize: existing.tshirtSize || 'L',
        bio: existing.bio || partner?.bio || '',

        appliances: Array.isArray(existing.appliances) ? existing.appliances : [],
        toolkitItems: Array.isArray(existing.toolkitItems) ? existing.toolkitItems : [],
        toolkitPhotoUrl: existing.toolkitPhotoUrl || '',
        hasHelper: Boolean(existing.hasHelper),
        hasRepairBench: Boolean(existing.hasRepairBench),

        included_pincodes: Array.isArray(existing.included_pincodes)
            ? existing.included_pincodes
            : (partner?.service_pincodes || []),
        excluded_pincodes: Array.isArray(existing.excluded_pincodes)
            ? existing.excluded_pincodes
            : (partner?.excluded_pincodes || []),
        baseLat: existing.baseLat ?? partner?.base_latitude ?? null,
        baseLng: existing.baseLng ?? partner?.base_longitude ?? null,
        coverageRadiusKm: existing.coverageRadiusKm ?? partner?.coverage_radius_km ?? obSettings.defaultRadiusKm ?? 6,

        workingDays: Array.isArray(existing.workingDays) ? existing.workingDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        shiftStart: existing.shiftStart || '09:00',
        shiftEnd: existing.shiftEnd || '19:00',
        weeklyOffDay: existing.weeklyOffDay || partner?.weekly_off_day || 'Sunday',
        emergencyOptIn: existing.emergencyOptIn ?? Boolean(partner?.emergency_opt_in),

        vehicleType: existing.vehicleType || 'bike-petrol',
        canCarryHeavyParts: Boolean(existing.canCarryHeavyParts),
        rcInsuranceUrl: existing.rcInsuranceUrl || '',
        aadhaarFrontUrl: existing.aadhaarFrontUrl || partner?.aadhaar_url || '',
        aadhaarBackUrl: existing.aadhaarBackUrl || '',
        panUrl: existing.panUrl || partner?.pan_url || '',
        drivingLicenceUrl: existing.drivingLicenceUrl || partner?.driving_licence_url || '',
        policeVerificationUrl: existing.policeVerificationUrl || '',
        emergencyContactName: existing.emergencyContactName || '',
        emergencyContactPhone: existing.emergencyContactPhone || '',
        referenceName: existing.referenceName || '',
        referencePhone: existing.referencePhone || '',

        bankDetails: {
            accountHolder: existing.bankDetails?.accountHolder || partner?.bank_details?.accountHolder || existing.fullName || partner?.name || '',
            accountNumber: existing.bankDetails?.accountNumber || partner?.bank_details?.accountNumber || '',
            ifsc: existing.bankDetails?.ifsc || partner?.bank_details?.ifsc || '',
            upiId: existing.bankDetails?.upiId || partner?.bank_details?.upiId || '',
            chequeUrl: existing.bankDetails?.chequeUrl || partner?.bank_details?.chequeUrl || '',
        },

        quizAnswers: existing.quizAnswers || {},
        introVideoUrl: existing.introVideoUrl || '',
        agreedClauses: existing.agreedClauses || {},
        signatureName: existing.signatureName || existing.fullName || partner?.name || '',
    });

    const activeStep = enabledSteps[stepIdx] || enabledSteps[0];

    // Relevant quiz questions based on selected appliances + general
    const relevantQuestions = useMemo(() => {
        const allQ = obSettings.quizQuestions || [];
        const chosenIds = new Set((form.appliances || []).map(a => a.id));
        const filtered = allQ.filter(q => q.category === 'general' || chosenIds.size === 0 || chosenIds.has(q.category));
        return filtered.length > 0 ? filtered : allQ;
    }, [obSettings.quizQuestions, form.appliances]);

    const computedQuizScore = useMemo(() => {
        if (relevantQuestions.length === 0) return 100;
        let correct = 0;
        relevantQuestions.forEach(q => {
            if (Number(form.quizAnswers[q.id]) === Number(q.correctIndex)) correct += 1;
        });
        return Math.round((correct / relevantQuestions.length) * 100);
    }, [relevantQuestions, form.quizAnswers]);

    const handleFileUpload = async (fieldKey, file, folder, nestedBank = false) => {
        if (!file) return;
        setError('');
        setUploadingKey(fieldKey);
        try {
            const url = await uploadFileToServer(file, folder);
            if (nestedBank) {
                setForm(prev => ({ ...prev, bankDetails: { ...prev.bankDetails, [fieldKey]: url } }));
            } else {
                setForm(prev => ({ ...prev, [fieldKey]: url }));
            }
        } catch (err) {
            setError(err.message || 'Upload failed. Please try a smaller file.');
        } finally {
            setUploadingKey('');
        }
    };

    const toggleArrayItem = (key, val) => {
        setForm(prev => {
            const arr = prev[key] || [];
            return {
                ...prev,
                [key]: arr.includes(val) ? arr.filter(x => x !== val) : [...arr, val],
            };
        });
    };

    const toggleAppliance = (app) => {
        setForm(prev => {
            const exists = prev.appliances.find(a => a.id === app.id);
            if (exists) {
                return { ...prev, appliances: prev.appliances.filter(a => a.id !== app.id) };
            }
            return {
                ...prev,
                appliances: [...prev.appliances, { id: app.id, name: app.name, brands: [], depths: ['service', 'repair'] }],
            };
        });
    };

    const toggleApplianceBrand = (appId, brand) => {
        setForm(prev => ({
            ...prev,
            appliances: prev.appliances.map(a => {
                if (a.id !== appId) return a;
                const brands = a.brands || [];
                return { ...a, brands: brands.includes(brand) ? brands.filter(b => b !== brand) : [...brands, brand] };
            }),
        }));
    };

    const toggleApplianceDepth = (appId, depthId) => {
        setForm(prev => ({
            ...prev,
            appliances: prev.appliances.map(a => {
                if (a.id !== appId) return a;
                const depths = a.depths || [];
                return { ...a, depths: depths.includes(depthId) ? depths.filter(d => d !== depthId) : [...depths, depthId] };
            }),
        }));
    };

    const runDeviceCheck = async () => {
        const res = {
            online: typeof navigator !== 'undefined' ? navigator.onLine : true,
            camera: typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia,
            notifications: typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
            gps: 'checking',
            checkedAt: new Date().toISOString(),
        };
        setDeviceCheck(res);

        if (typeof navigator !== 'undefined' && navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    setDeviceCheck(prev => ({
                        ...prev,
                        gps: `OK (±${Math.round(pos.coords.accuracy || 0)}m)`,
                    }));
                },
                (err) => {
                    setDeviceCheck(prev => ({
                        ...prev,
                        gps: err.code === 1 ? 'Permission Denied' : 'Unavailable',
                    }));
                },
                { enableHighAccuracy: true, timeout: 7000 }
            );
        } else {
            setDeviceCheck(prev => ({ ...prev, gps: 'Unsupported' }));
        }
    };

    const validateCurrentStep = (isSubmit = false) => {
        const sid = activeStep?.id;
        if (sid === 'identity') {
            if (!form.fullName.trim()) return 'Please enter your full name.';
            if (req.selfie && !form.selfieUrl) return 'Please upload your live selfie / profile photo.';
            if (req.email && !form.email.trim()) return 'Please enter your email address.';
            if (!form.experienceType) return 'Please select Experienced or Fresher.';
            if (form.experienceType === 'experienced') {
                const rows = form.workHistory || [];
                if (rows.length === 0) return 'Please add at least one company and years worked.';
                const invalidRow = rows.find(r => !String(r?.company || '').trim() || !(Number(r?.years) > 0));
                if (invalidRow) {
                    return 'Please enter company name and years worked (> 0) for each company, or switch to Fresher.';
                }
            }
        }
        if (sid === 'skills') {
            if ((form.appliances || []).length === 0) return 'Select at least one appliance category you can service.';
            if (req.toolkitPhoto && !form.toolkitPhotoUrl) return 'Please upload a photo of your toolkit.';
        }
        if (sid === 'coverage') {
            const minPins = Number(req.minPincodes ?? 1);
            if ((form.included_pincodes || []).length < minPins) {
                return `Please select at least ${minPins} service pincode(s) on the map.`;
            }
        }
        if (sid === 'kyc') {
            if (req.aadhaar && !form.aadhaarFrontUrl) return 'Please upload Aadhaar Card front photo.';
            if (req.pan && !form.panUrl) return 'Please upload PAN Card photo.';
            if (req.drivingLicence && !form.drivingLicenceUrl) return 'Please upload Driving Licence.';
            if (req.policeVerification && !form.policeVerificationUrl) return 'Please upload Police Verification document.';
            if (req.emergencyContact && (!form.emergencyContactName.trim() || !form.emergencyContactPhone.trim())) {
                return 'Please provide an emergency family contact name and phone.';
            }
            if (req.bankDetails && (!form.bankDetails.accountNumber.trim() || !form.bankDetails.ifsc.trim())) {
                return 'Please enter your bank account number and IFSC code for payouts.';
            }
            if (req.cancelledCheque && !form.bankDetails.chequeUrl) return 'Please upload Cancelled Cheque or Passbook photo.';
        }
        if (sid === 'assessment' && isSubmit) {
            if (relevantQuestions.some(q => form.quizAnswers[q.id] === undefined)) {
                return 'Please answer all screening questions before submitting.';
            }
            if (req.introVideo && !form.introVideoUrl) return 'Please upload a short 30-second intro video.';
            const requiredClauses = (obSettings.agreementClauses || []).filter(c => c.required !== false);
            const missingClause = requiredClauses.find(c => !form.agreedClauses[c.id]);
            if (missingClause) return `Please accept: "${missingClause.title}"`;
            if (!form.signatureName.trim()) return 'Please type your full name as your digital e-signature.';
        }
        return '';
    };

    const persistToServer = async (actionType, nextStepNumber) => {
        setSaving(true);
        setError('');
        try {
            const expFields = form.experienceType ? buildExperiencePayload(form.experienceType, form.workHistory) : {};
            const payload = {
                technicianId: partner.id,
                action: actionType,
                step: nextStepNumber,
                onboarding_data: {
                    ...form,
                    ...expFields,
                    quizScore: computedQuizScore,
                    deviceCheck: deviceCheck || form.deviceCheck || null,
                    signedAt: actionType === 'submit' ? new Date().toISOString() : undefined,
                },
            };

            const res = await fetch('/api/partner/onboarding', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'x-session-token': sessionToken,
                },
                body: JSON.stringify(payload),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Failed to save progress');
            }
            if (onSaved) onSaved(data.partner);
            if (actionType === 'submit' && onCompleted) onCompleted(data.partner, data.autoApproved);
            return true;
        } catch (err) {
            setError(err.message);
            return false;
        } finally {
            setSaving(false);
        }
    };

    const handleNext = async () => {
        const msg = validateCurrentStep(false);
        if (msg) {
            setError(msg);
            return;
        }
        const nextIdx = Math.min(stepIdx + 1, enabledSteps.length - 1);
        const ok = await persistToServer('save_draft', nextIdx + 1);
        if (ok) setStepIdx(nextIdx);
    };

    const handleSubmit = async () => {
        const msg = validateCurrentStep(true);
        if (msg) {
            setError(msg);
            return;
        }
        await persistToServer('submit', enabledSteps.length);
    };

    const cardStyle = {
        backgroundColor: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: 14,
        padding: 14,
    };

    const inputStyle = {
        width: '100%',
        padding: '10px 12px',
        borderRadius: 10,
        border: '1px solid #cbd5e1',
        backgroundColor: '#ffffff',
        color: '#0f172a',
        fontSize: 13.5,
        boxSizing: 'border-box',
        outline: 'none',
    };

    const labelStyle = {
        display: 'block',
        fontSize: 12,
        fontWeight: 600,
        color: '#334155',
        marginBottom: 5,
    };

    const renderUploadField = (fieldKey, label, value, accept = 'image/*', folder = 'partner-kyc', required = false, nestedBank = false, capture = undefined) => (
        <div style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: 10, backgroundColor: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>
                    {label} {required && <span style={{ color: '#ef4444' }}>*</span>}
                </div>
                <div style={{ fontSize: 11, color: value ? '#059669' : '#64748b', marginTop: 2 }}>
                    {uploadingKey === fieldKey ? 'Uploading...' : value ? 'Uploaded ✓' : 'Not uploaded yet'}
                </div>
            </div>
            {value && accept.startsWith('image') && (
                <img src={value} alt={label} style={{ width: 38, height: 38, borderRadius: 8, objectFit: 'cover', border: '1px solid #cbd5e1' }} />
            )}
            <label style={{
                padding: '7px 11px',
                borderRadius: 9,
                backgroundColor: value ? '#ecfdf5' : '#111827',
                color: value ? '#047857' : '#ffffff',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                flexShrink: 0,
            }}>
                {uploadingKey === fieldKey ? <Loader2 size={13} className="spin" /> : <Upload size={13} />}
                <span>{value ? 'Replace' : 'Upload'}</span>
                <input
                    type="file"
                    accept={accept}
                    capture={capture}
                    style={{ display: 'none' }}
                    onChange={(e) => handleFileUpload(fieldKey, e.target.files?.[0], folder, nestedBank)}
                />
            </label>
        </div>
    );

    const progressPct = Math.round(((stepIdx + 1) / enabledSteps.length) * 100);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* Top Progress Header */}
            <div style={{ ...cardStyle, background: 'linear-gradient(135deg, #fffbeb 0%, #ffffff 100%)', borderColor: '#fde68a' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <div>
                        <span style={{ fontSize: 11, fontWeight: 800, color: '#b45309', textTransform: 'uppercase', letterSpacing: 0.4 }}>
                            Step {stepIdx + 1} of {enabledSteps.length} • {tierCfg.label || 'Level 1 Freelancer'}
                        </span>
                        <h3 style={{ margin: '2px 0 0', fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
                            {activeStep?.title}
                        </h3>
                    </div>
                    {onClose && (
                        <button
                            type="button"
                            onClick={onClose}
                            style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #e2e8f0', backgroundColor: '#ffffff', color: '#475569', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                        >
                            Save & Exit
                        </button>
                    )}
                </div>
                <div style={{ height: 6, borderRadius: 999, backgroundColor: '#fef3c7', overflow: 'hidden' }}>
                    <div style={{ width: `${progressPct}%`, height: '100%', backgroundColor: '#f59e0b', transition: 'width 0.25s ease' }} />
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 8, overflowX: 'auto' }}>
                    {enabledSteps.map((s, idx) => (
                        <button
                            key={s.id}
                            type="button"
                            onClick={() => idx <= stepIdx && setStepIdx(idx)}
                            style={{
                                padding: '4px 8px',
                                borderRadius: 999,
                                border: 'none',
                                fontSize: 11,
                                fontWeight: 700,
                                whiteSpace: 'nowrap',
                                cursor: idx <= stepIdx ? 'pointer' : 'default',
                                backgroundColor: idx === stepIdx ? '#111827' : idx < stepIdx ? '#d1fae5' : '#f1f5f9',
                                color: idx === stepIdx ? '#ffffff' : idx < stepIdx ? '#047857' : '#64748b',
                            }}
                        >
                            {idx < stepIdx ? '✓ ' : `${idx + 1}. `}{s.title.split(' ')[0]}
                        </button>
                    ))}
                </div>
            </div>

            {partner?.onboarding_review_notes && partner?.onboarding_status === 'revision_requested' && (
                <div style={{ padding: 12, borderRadius: 12, backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: 12.5 }}>
                    <strong>Admin Revision Note:</strong> {partner.onboarding_review_notes}
                </div>
            )}

            {error && (
                <div style={{ padding: '10px 12px', borderRadius: 10, backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <AlertCircle size={16} style={{ flexShrink: 0 }} />
                    <span>{error}</span>
                </div>
            )}

            {/* STEP 1: IDENTITY */}
            {activeStep?.id === 'identity' && (
                <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div style={{ width: 68, height: 68, borderRadius: '50%', backgroundColor: '#f1f5f9', border: '2px solid #e2e8f0', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            {form.selfieUrl ? (
                                <img src={form.selfieUrl} alt="Selfie" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                                <Camera size={26} color="#94a3b8" />
                            )}
                        </div>
                        <div style={{ flex: 1 }}>
                            <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                                Live Profile Selfie {req.selfie && <span style={{ color: '#ef4444' }}>*</span>}
                            </div>
                            <div style={{ fontSize: 11.5, color: '#64748b', marginBottom: 6 }}>Clear face photo shown to customers on your arrival card.</div>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 9, backgroundColor: '#111827', color: '#ffffff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                                {uploadingKey === 'selfieUrl' ? <Loader2 size={13} className="spin" /> : <Camera size={13} />}
                                <span>{form.selfieUrl ? 'Retake Selfie' : 'Take / Upload Selfie'}</span>
                                <input type="file" accept="image/*" capture="user" style={{ display: 'none' }} onChange={(e) => handleFileUpload('selfieUrl', e.target.files?.[0], 'partner-selfies')} />
                            </label>
                        </div>
                    </div>

                    <div>
                        <label style={labelStyle}>Full Name (as per Aadhaar) *</label>
                        <input style={inputStyle} value={form.fullName} onChange={e => setForm(p => ({ ...p, fullName: e.target.value }))} placeholder="Enter your full name" />
                    </div>

                    {/* Experience Level Selector: Fresher vs Experienced */}
                    <div>
                        <label style={labelStyle}>Work Experience *</label>
                        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
                            {[
                                { id: 'experienced', title: 'Experienced', sub: 'Prior company / ASC' },
                                { id: 'fresher', title: 'Fresher', sub: '0 yrs experience' },
                            ].map(opt => {
                                const selected = form.experienceType === opt.id;
                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => {
                                            setError('');
                                            setForm(p => ({
                                                ...p,
                                                experienceType: opt.id,
                                                workHistory: opt.id === 'experienced' && (!p.workHistory || p.workHistory.length === 0)
                                                    ? [{ company: '', years: '' }]
                                                    : p.workHistory,
                                            }));
                                        }}
                                        style={{
                                            minWidth: 0,
                                            width: '100%',
                                            boxSizing: 'border-box',
                                            padding: '9px 8px',
                                            borderRadius: 11,
                                            border: `1.5px solid ${selected ? '#111827' : '#cbd5e1'}`,
                                            backgroundColor: selected ? '#111827' : '#ffffff',
                                            color: selected ? '#ffffff' : '#0f172a',
                                            textAlign: 'left',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: 2,
                                            overflow: 'hidden',
                                        }}
                                    >
                                        <span style={{ fontSize: 12, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
                                            {opt.id === 'experienced' ? <Briefcase size={13} style={{ flexShrink: 0 }} /> : <Sparkles size={13} style={{ flexShrink: 0 }} />}
                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{opt.title}</span>
                                        </span>
                                        <span style={{ fontSize: 10.5, color: selected ? '#cbd5e1' : '#64748b' }}>
                                            {opt.sub}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {form.experienceType === 'fresher' && (
                        <div style={{ padding: '10px 12px', borderRadius: 10, backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', fontSize: 12, color: '#047857', fontWeight: 600 }}>
                            Fresher selected — 0 years prior experience recorded. Continue with T-Shirt size and languages below.
                        </div>
                    )}

                    {form.experienceType === 'experienced' && (() => {
                        const rows = form.workHistory || [];
                        const totalYrs = Number(rows.reduce((s, r) => s + (Number(r?.years) || 0), 0).toFixed(1));
                        return (
                            <div style={{ padding: 12, borderRadius: 12, backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', display: 'flex', flexDirection: 'column', gap: 10 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                    <span style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
                                        Companies & Years Worked *
                                    </span>
                                    <span style={{ padding: '3px 9px', borderRadius: 999, backgroundColor: '#e0e7ff', color: '#3730a3', fontSize: 11, fontWeight: 800, whiteSpace: 'nowrap', flexShrink: 0 }}>
                                        Total: {totalYrs} yr{totalYrs === 1 ? '' : 's'}
                                    </span>
                                </div>

                                {rows.map((row, idx) => (
                                    <div key={idx} style={{ padding: 10, borderRadius: 10, backgroundColor: '#ffffff', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 8 }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <span style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.3 }}>
                                                Company #{idx + 1}
                                            </span>
                                            {rows.length > 1 && (
                                                <button
                                                    type="button"
                                                    aria-label={`Remove company ${idx + 1}`}
                                                    onClick={() => setForm(p => ({ ...p, workHistory: (p.workHistory || []).filter((_, i) => i !== idx) }))}
                                                    style={{ padding: '4px 8px', borderRadius: 7, border: '1px solid #fecaca', backgroundColor: '#fef2f2', color: '#dc2626', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}
                                                >
                                                    <Trash2 size={12} /> Remove
                                                </button>
                                            )}
                                        </div>
                                        <input
                                            style={inputStyle}
                                            value={row.company}
                                            onChange={e => {
                                                const val = e.target.value;
                                                setForm(p => {
                                                    const next = [...(p.workHistory || [])];
                                                    next[idx] = { ...next[idx], company: val };
                                                    return { ...p, workHistory: next };
                                                });
                                            }}
                                            placeholder="Company / Brand / ASC name (e.g. Urban Company)"
                                        />
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                                            <label style={{ fontSize: 12, fontWeight: 600, color: '#475569', whiteSpace: 'nowrap', flexShrink: 0 }}>
                                                Years *
                                            </label>
                                            <input
                                                type="number"
                                                min="0.5"
                                                max="45"
                                                step="0.5"
                                                style={{ ...inputStyle, flex: 1, minWidth: 0, maxWidth: 92 }}
                                                value={row.years}
                                                onChange={e => {
                                                    const val = e.target.value;
                                                    setForm(p => {
                                                        const next = [...(p.workHistory || [])];
                                                        next[idx] = { ...next[idx], years: val };
                                                        return { ...p, workHistory: next };
                                                    });
                                                }}
                                                placeholder="e.g. 2"
                                            />
                                            <span style={{ fontSize: 12, color: '#64748b', whiteSpace: 'nowrap', flexShrink: 0 }}>yrs</span>
                                        </div>
                                    </div>
                                ))}

                                <button
                                    type="button"
                                    onClick={() => setForm(p => ({ ...p, workHistory: [...(p.workHistory || []), { company: '', years: '' }] }))}
                                    style={{
                                        alignSelf: 'flex-start',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 5,
                                        padding: '7px 12px',
                                        borderRadius: 9,
                                        border: '1px dashed #2563eb',
                                        backgroundColor: '#eff6ff',
                                        color: '#1d4ed8',
                                        fontSize: 12,
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                    }}
                                >
                                    <Plus size={14} /> Add More Company
                                </button>
                            </div>
                        );
                    })()}

                    <div>
                        <label style={labelStyle}>T-Shirt Size</label>
                        <select style={inputStyle} value={form.tshirtSize} onChange={e => setForm(p => ({ ...p, tshirtSize: e.target.value }))}>
                            {TSHIRT_SIZES.map(sz => <option key={sz} value={sz}>{sz}</option>)}
                        </select>
                    </div>

                    <div>
                        <label style={labelStyle}>Email {req.email ? '*' : '(Optional)'}</label>
                        <input type="email" style={inputStyle} value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} placeholder="name@example.com" />
                    </div>

                    <div>
                        <label style={labelStyle}>Languages Spoken</label>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {(obSettings.languageOptions || ['Hindi', 'Marathi', 'English']).map(lang => {
                                const on = form.languages.includes(lang);
                                return (
                                    <button
                                        key={lang}
                                        type="button"
                                        onClick={() => toggleArrayItem('languages', lang)}
                                        style={{
                                            padding: '6px 11px',
                                            borderRadius: 999,
                                            border: `1px solid ${on ? '#2563eb' : '#cbd5e1'}`,
                                            backgroundColor: on ? '#eff6ff' : '#ffffff',
                                            color: on ? '#1d4ed8' : '#475569',
                                            fontSize: 12,
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        {on ? '✓ ' : ''}{lang}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            {/* STEP 2: SKILLS, BRANDS & TOOLKIT */}
            {activeStep?.id === 'skills' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={cardStyle}>
                        <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>
                            Select Appliances & Repair Depth *
                        </div>
                        <div style={{ fontSize: 11.5, color: '#64748b', marginBottom: 10 }}>
                            Choose every appliance you work on — this controls what leads and quizzes you receive.
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {appliancesCatalog.map(app => {
                                const selected = form.appliances.find(a => a.id === app.id);
                                return (
                                    <div key={app.id} style={{ border: `1.5px solid ${selected ? '#2563eb' : '#e2e8f0'}`, borderRadius: 12, padding: 10, backgroundColor: selected ? '#f8faff' : '#ffffff' }}>
                                        <div
                                            onClick={() => toggleAppliance(app)}
                                            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
                                        >
                                            <span style={{ fontWeight: 700, fontSize: 13.5, color: '#0f172a' }}>{app.name}</span>
                                            <span style={{
                                                width: 22, height: 22, borderRadius: 6,
                                                backgroundColor: selected ? '#2563eb' : '#f1f5f9',
                                                color: selected ? '#ffffff' : '#94a3b8',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800,
                                            }}>
                                                {selected ? '✓' : '+'}
                                            </span>
                                        </div>

                                        {selected && (
                                            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #dbeafe', display: 'flex', flexDirection: 'column', gap: 8 }}>
                                                <div>
                                                    <div style={{ fontSize: 11, fontWeight: 700, color: '#1e40af', marginBottom: 4 }}>What can you do?</div>
                                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                                                        {SKILL_DEPTH_OPTIONS.map(d => {
                                                            const has = (selected.depths || []).includes(d.id);
                                                            return (
                                                                <button
                                                                    key={d.id}
                                                                    type="button"
                                                                    onClick={() => toggleApplianceDepth(app.id, d.id)}
                                                                    style={{
                                                                        padding: '4px 8px',
                                                                        borderRadius: 7,
                                                                        border: `1px solid ${has ? '#2563eb' : '#cbd5e1'}`,
                                                                        backgroundColor: has ? '#2563eb' : '#ffffff',
                                                                        color: has ? '#ffffff' : '#475569',
                                                                        fontSize: 11,
                                                                        fontWeight: 600,
                                                                        cursor: 'pointer',
                                                                    }}
                                                                >
                                                                    {d.label}
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                                <div>
                                                    <div style={{ fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4 }}>Brands Experienced In</div>
                                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                                        {(app.brands || []).map(brand => {
                                                            const hasB = (selected.brands || []).includes(brand);
                                                            return (
                                                                <button
                                                                    key={brand}
                                                                    type="button"
                                                                    onClick={() => toggleApplianceBrand(app.id, brand)}
                                                                    style={{
                                                                        padding: '3px 8px',
                                                                        borderRadius: 999,
                                                                        border: `1px solid ${hasB ? '#0f172a' : '#e2e8f0'}`,
                                                                        backgroundColor: hasB ? '#0f172a' : '#ffffff',
                                                                        color: hasB ? '#ffffff' : '#475569',
                                                                        fontSize: 11,
                                                                        cursor: 'pointer',
                                                                    }}
                                                                >
                                                                    {brand}
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Wrench size={15} color="#f59e0b" /> Your Toolkit & Workshop Setup
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {(obSettings.toolkitOptions || []).map(tool => {
                                const on = form.toolkitItems.includes(tool);
                                return (
                                    <button
                                        key={tool}
                                        type="button"
                                        onClick={() => toggleArrayItem('toolkitItems', tool)}
                                        style={{
                                            padding: '6px 10px',
                                            borderRadius: 8,
                                            border: `1px solid ${on ? '#059669' : '#cbd5e1'}`,
                                            backgroundColor: on ? '#ecfdf5' : '#ffffff',
                                            color: on ? '#047857' : '#475569',
                                            fontSize: 11.5,
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        {on ? '✓ ' : ''}{tool}
                                    </button>
                                );
                            })}
                        </div>

                        {renderUploadField('toolkitPhotoUrl', 'Toolkit Photo', form.toolkitPhotoUrl, 'image/*', 'partner-toolkits', req.toolkitPhoto)}

                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: '#0f172a', cursor: 'pointer' }}>
                            <input type="checkbox" checked={form.hasHelper} onChange={e => setForm(p => ({ ...p, hasHelper: e.target.checked }))} />
                            <span>I have a helper available when 2-person heavy AC/WM jobs are assigned</span>
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: '#0f172a', cursor: 'pointer' }}>
                            <input type="checkbox" checked={form.hasRepairBench} onChange={e => setForm(p => ({ ...p, hasRepairBench: e.target.checked }))} />
                            <span>I have a workshop/testing bench for off-site PCB/motor repairs (2-visit jobs)</span>
                        </label>
                    </div>
                </div>
            )}

            {/* STEP 3: GOOGLE ADS STYLE PINCODE MAP & WORKING HOURS */}
            {activeStep?.id === 'coverage' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={cardStyle}>
                        <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                            <MapPin size={16} color="#2563eb" /> Target Your Work Pincodes (Live Map)
                        </div>
                        <div style={{ fontSize: 11.5, color: '#64748b', marginBottom: 10 }}>
                            Search pincodes, tap zones directly on the map, or drop your Home Pin + KM radius. Removing any chip updates the map live.
                        </div>
                        <PincodeCoverageMap
                            includedPincodes={form.included_pincodes}
                            excludedPincodes={form.excluded_pincodes}
                            baseLat={form.baseLat}
                            baseLng={form.baseLng}
                            radiusKm={form.coverageRadiusKm}
                            height="300px"
                            onChange={(patch) => setForm(prev => ({ ...prev, ...patch }))}
                        />
                    </div>

                    <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a' }}>Availability & Working Hours</div>
                        <div>
                            <label style={labelStyle}>Active Working Days</label>
                            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                                {WORK_DAYS.map(day => {
                                    const on = form.workingDays.includes(day);
                                    return (
                                        <button
                                            key={day}
                                            type="button"
                                            onClick={() => toggleArrayItem('workingDays', day)}
                                            style={{
                                                padding: '6px 10px',
                                                borderRadius: 8,
                                                border: `1px solid ${on ? '#111827' : '#cbd5e1'}`,
                                                backgroundColor: on ? '#111827' : '#ffffff',
                                                color: on ? '#ffffff' : '#475569',
                                                fontSize: 12,
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            {day}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                            <div>
                                <label style={labelStyle}>Start Time</label>
                                <input type="time" style={inputStyle} value={form.shiftStart} onChange={e => setForm(p => ({ ...p, shiftStart: e.target.value }))} />
                            </div>
                            <div>
                                <label style={labelStyle}>End Time</label>
                                <input type="time" style={inputStyle} value={form.shiftEnd} onChange={e => setForm(p => ({ ...p, shiftEnd: e.target.value }))} />
                            </div>
                            <div>
                                <label style={labelStyle}>Weekly Off</label>
                                <select style={inputStyle} value={form.weeklyOffDay} onChange={e => setForm(p => ({ ...p, weeklyOffDay: e.target.value }))}>
                                    {WEEKDAYS_FULL.map(d => <option key={d} value={d}>{d}</option>)}
                                </select>
                            </div>
                        </div>

                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, backgroundColor: '#fef3c7', color: '#92400e', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                            <input type="checkbox" checked={form.emergencyOptIn} onChange={e => setForm(p => ({ ...p, emergencyOptIn: e.target.checked }))} />
                            <span>Available for urgent / Emergency & same-day priority jobs</span>
                        </label>
                    </div>
                </div>
            )}

            {/* STEP 4: VEHICLE, KYC & BANK */}
            {activeStep?.id === 'kyc' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Car size={16} color="#2563eb" /> Vehicle & Transport
                        </div>
                        <select style={inputStyle} value={form.vehicleType} onChange={e => setForm(p => ({ ...p, vehicleType: e.target.value }))}>
                            {(obSettings.vehicleOptions || []).map(v => <option key={v.id} value={v.id}>{v.label}</option>)}
                        </select>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: '#0f172a', cursor: 'pointer' }}>
                            <input type="checkbox" checked={form.canCarryHeavyParts} onChange={e => setForm(p => ({ ...p, canCarryHeavyParts: e.target.checked }))} />
                            <span>Can safely transport spare motors, drums, or AC units for 2-visit workshop jobs</span>
                        </label>
                        {form.vehicleType !== 'public' && renderUploadField('rcInsuranceUrl', 'Two-Wheeler RC / Insurance', form.rcInsuranceUrl, 'image/*,.pdf', 'partner-kyc', false)}
                    </div>

                    <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <UserCheck size={16} color="#10b981" /> KYC & Verification Documents
                        </div>
                        {renderUploadField('aadhaarFrontUrl', 'Aadhaar Card (Front)', form.aadhaarFrontUrl, 'image/*,.pdf', 'partner-kyc', req.aadhaar)}
                        {renderUploadField('aadhaarBackUrl', 'Aadhaar Card (Back)', form.aadhaarBackUrl, 'image/*,.pdf', 'partner-kyc', false)}
                        {renderUploadField('panUrl', 'PAN Card', form.panUrl, 'image/*,.pdf', 'partner-kyc', req.pan)}
                        {renderUploadField('drivingLicenceUrl', 'Driving Licence', form.drivingLicenceUrl, 'image/*,.pdf', 'partner-kyc', req.drivingLicence)}
                        {renderUploadField('policeVerificationUrl', 'Police Verification Certificate', form.policeVerificationUrl, 'image/*,.pdf', 'partner-kyc', req.policeVerification)}
                    </div>

                    <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a' }}>Emergency Contact & Reference</div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                            <div>
                                <label style={labelStyle}>Family Contact Name {req.emergencyContact && '*'}</label>
                                <input style={inputStyle} value={form.emergencyContactName} onChange={e => setForm(p => ({ ...p, emergencyContactName: e.target.value }))} placeholder="Name" />
                            </div>
                            <div>
                                <label style={labelStyle}>Family Contact Phone {req.emergencyContact && '*'}</label>
                                <input type="tel" style={inputStyle} value={form.emergencyContactPhone} onChange={e => setForm(p => ({ ...p, emergencyContactPhone: e.target.value }))} placeholder="10-digit mobile" />
                            </div>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                            <div>
                                <label style={labelStyle}>Local Peer / Shop Reference</label>
                                <input style={inputStyle} value={form.referenceName} onChange={e => setForm(p => ({ ...p, referenceName: e.target.value }))} placeholder="Optional name" />
                            </div>
                            <div>
                                <label style={labelStyle}>Reference Phone</label>
                                <input type="tel" style={inputStyle} value={form.referencePhone} onChange={e => setForm(p => ({ ...p, referencePhone: e.target.value }))} placeholder="Optional mobile" />
                            </div>
                        </div>
                    </div>

                    <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <CreditCard size={16} color="#6366f1" /> Bank & Payout Details
                        </div>
                        <input style={inputStyle} value={form.bankDetails.accountHolder} onChange={e => setForm(p => ({ ...p, bankDetails: { ...p.bankDetails, accountHolder: e.target.value } }))} placeholder="Account Holder Name" />
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                            <input style={inputStyle} value={form.bankDetails.accountNumber} onChange={e => setForm(p => ({ ...p, bankDetails: { ...p.bankDetails, accountNumber: e.target.value } }))} placeholder={`Account Number ${req.bankDetails ? '*' : ''}`} />
                            <input style={inputStyle} value={form.bankDetails.ifsc} onChange={e => setForm(p => ({ ...p, bankDetails: { ...p.bankDetails, ifsc: e.target.value.toUpperCase() } }))} placeholder={`IFSC Code ${req.bankDetails ? '*' : ''}`} />
                        </div>
                        <input style={inputStyle} value={form.bankDetails.upiId} onChange={e => setForm(p => ({ ...p, bankDetails: { ...p.bankDetails, upiId: e.target.value } }))} placeholder="UPI ID (optional)" />
                        {renderUploadField('chequeUrl', 'Cancelled Cheque / Passbook', form.bankDetails.chequeUrl, 'image/*,.pdf', 'partner-bank', req.cancelledCheque, true)}
                    </div>
                </div>
            )}

            {/* STEP 5: TRADE QUIZ, VIDEO, CODE OF CONDUCT & DEVICE CHECK */}
            {activeStep?.id === 'assessment' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {/* Trade Quiz */}
                    <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                                <Award size={16} color="#f59e0b" /> Skill & Policy Check ({relevantQuestions.length} Qs)
                            </div>
                            <span style={{
                                padding: '3px 9px',
                                borderRadius: 999,
                                fontSize: 11,
                                fontWeight: 800,
                                backgroundColor: computedQuizScore >= (obSettings.minPassScorePercent ?? 60) ? '#d1fae5' : '#fef3c7',
                                color: computedQuizScore >= (obSettings.minPassScorePercent ?? 60) ? '#047857' : '#b45309',
                            }}>
                                Score: {computedQuizScore}%
                            </span>
                        </div>

                        {relevantQuestions.map((q, qIdx) => (
                            <div key={q.id} style={{ padding: 10, borderRadius: 10, backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a', marginBottom: 8 }}>
                                    {qIdx + 1}. {q.question}
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                                    {(q.options || []).map((opt, oIdx) => {
                                        const picked = Number(form.quizAnswers[q.id]) === oIdx;
                                        return (
                                            <label
                                                key={oIdx}
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: 8,
                                                    padding: '7px 10px',
                                                    borderRadius: 8,
                                                    border: `1px solid ${picked ? '#2563eb' : '#e2e8f0'}`,
                                                    backgroundColor: picked ? '#eff6ff' : '#ffffff',
                                                    color: '#0f172a',
                                                    fontSize: 12,
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                <input
                                                    type="radio"
                                                    name={`quiz-${q.id}`}
                                                    checked={picked}
                                                    onChange={() => setForm(p => ({ ...p, quizAnswers: { ...p.quizAnswers, [q.id]: oIdx } }))}
                                                />
                                                <span>{opt}</span>
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Optional 30s Intro Video */}
                    <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Video size={16} color="#8b5cf6" /> 30-Second Intro Video {req.introVideo ? '*' : '(Optional)'}
                        </div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>
                            Say your name, years of experience, and your strongest appliance skill. Boosts fast-track approval.
                        </div>
                        {renderUploadField('introVideoUrl', 'Intro Video Clip', form.introVideoUrl, 'video/*', 'partner-videos', req.introVideo, false, 'user')}
                    </div>

                    {/* Device Check */}
                    <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                                <Smartphone size={16} color="#0ea5e9" /> App & GPS Readiness Check
                            </div>
                            <button
                                type="button"
                                onClick={runDeviceCheck}
                                style={{ padding: '6px 10px', borderRadius: 8, border: 'none', backgroundColor: '#0ea5e9', color: '#ffffff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}
                            >
                                Run Check
                            </button>
                        </div>
                        {deviceCheck && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 11.5 }}>
                                <span style={{ padding: '4px 8px', borderRadius: 999, backgroundColor: deviceCheck.online ? '#ecfdf5' : '#fef2f2', color: deviceCheck.online ? '#047857' : '#dc2626', fontWeight: 600 }}>
                                    Network: {deviceCheck.online ? 'Online' : 'Offline'}
                                </span>
                                <span style={{ padding: '4px 8px', borderRadius: 999, backgroundColor: String(deviceCheck.gps).startsWith('OK') ? '#ecfdf5' : '#fef3c7', color: String(deviceCheck.gps).startsWith('OK') ? '#047857' : '#92400e', fontWeight: 600 }}>
                                    GPS: {deviceCheck.gps}
                                </span>
                                <span style={{ padding: '4px 8px', borderRadius: 999, backgroundColor: deviceCheck.camera ? '#ecfdf5' : '#fef3c7', color: deviceCheck.camera ? '#047857' : '#92400e', fontWeight: 600 }}>
                                    Camera: {deviceCheck.camera ? 'Ready' : 'Check Browser'}
                                </span>
                            </div>
                        )}
                    </div>

                    {/* Partner Agreement & E-Sign */}
                    <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <ShieldCheck size={16} color="#10b981" /> Partner Code of Conduct & Tier Agreement
                        </div>
                        {(obSettings.agreementClauses || []).map(cl => (
                            <label key={cl.id} style={{ display: 'flex', gap: 9, alignItems: 'flex-start', padding: 10, borderRadius: 10, backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', cursor: 'pointer' }}>
                                <input
                                    type="checkbox"
                                    checked={Boolean(form.agreedClauses[cl.id])}
                                    onChange={(e) => setForm(p => ({ ...p, agreedClauses: { ...p.agreedClauses, [cl.id]: e.target.checked } }))}
                                    style={{ marginTop: 3 }}
                                />
                                <div>
                                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>
                                        {cl.title} {cl.required !== false && <span style={{ color: '#ef4444' }}>*</span>}
                                    </div>
                                    <div style={{ fontSize: 11.5, color: '#475569', lineHeight: 1.45, marginTop: 2 }}>{cl.text}</div>
                                </div>
                            </label>
                        ))}
                        <div>
                            <label style={labelStyle}>Digital Signature (Type your full name) *</label>
                            <input style={inputStyle} value={form.signatureName} onChange={e => setForm(p => ({ ...p, signatureName: e.target.value }))} placeholder="Your full legal name" />
                        </div>
                    </div>
                </div>
            )}

            {/* Navigation Footer */}
            <div style={{ display: 'flex', gap: 8, paddingTop: 4 }}>
                {stepIdx > 0 && (
                    <button
                        type="button"
                        onClick={() => setStepIdx(i => Math.max(0, i - 1))}
                        disabled={saving}
                        style={{
                            padding: '12px 16px',
                            borderRadius: 12,
                            border: '1px solid #cbd5e1',
                            backgroundColor: '#ffffff',
                            color: '#0f172a',
                            fontWeight: 700,
                            fontSize: 13.5,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            cursor: 'pointer',
                        }}
                    >
                        <ChevronLeft size={16} /> Back
                    </button>
                )}

                {stepIdx < enabledSteps.length - 1 ? (
                    <button
                        type="button"
                        onClick={handleNext}
                        disabled={saving}
                        style={{
                            flex: 1,
                            padding: '12px 18px',
                            borderRadius: 12,
                            border: 'none',
                            backgroundColor: '#111827',
                            color: '#ffffff',
                            fontWeight: 700,
                            fontSize: 14,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 6,
                            cursor: 'pointer',
                        }}
                    >
                        {saving ? <Loader2 size={16} className="spin" /> : null}
                        <span>Save & Continue</span>
                        <ChevronRight size={16} />
                    </button>
                ) : (
                    <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={saving}
                        style={{
                            flex: 1,
                            padding: '13px 18px',
                            borderRadius: 12,
                            border: 'none',
                            backgroundColor: '#059669',
                            color: '#ffffff',
                            fontWeight: 800,
                            fontSize: 14,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 6,
                            cursor: 'pointer',
                        }}
                    >
                        {saving ? <Loader2 size={16} className="spin" /> : <CheckCircle2 size={17} />}
                        <span>Submit Onboarding Application</span>
                    </button>
                )}
            </div>
        </div>
    );
}
