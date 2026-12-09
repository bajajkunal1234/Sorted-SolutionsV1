'use client';

import { useState, useMemo } from 'react';
import dynamic from 'next/dynamic';
import {
    Camera, ChevronLeft, ChevronRight, Loader2,
    MapPin, CheckCircle2, AlertCircle, Sparkles,
    Plus, Trash2, Briefcase, PhoneCall
} from 'lucide-react';
import { CORE_APPLIANCE_OPTIONS, SKILL_DEPTH_OPTIONS, INITIAL_ONBOARDING_STEP_IDS } from '@/lib/partnerConfig';

const PincodeCoverageMap = dynamic(() => import('./PincodeCoverageMap'), {
    ssr: false,
    loading: () => (
        <div style={{ height: 280, borderRadius: 14, backgroundColor: '#f1f5f9', border: '1px dashed #cbd5e1', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', fontSize: 13 }}>
            Loading Mumbai Pincode Map...
        </div>
    ),
});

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
    const req = obSettings.requiredFields || {};

    const enabledSteps = useMemo(() => {
        const allowed = new Set(INITIAL_ONBOARDING_STEP_IDS);
        const list = (obSettings.steps || []).filter(s => s.enabled !== false && allowed.has(s.id));
        return list.length > 0 ? list : [
            { id: 'identity', title: 'Profile Details' },
            { id: 'skills', title: 'Appliances & Experience' },
            { id: 'coverage', title: 'Pincode Map & Hours' },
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
        bio: existing.bio || partner?.bio || '',

        appliances: Array.isArray(existing.appliances) ? existing.appliances : [],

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
    });

    const activeStep = enabledSteps[stepIdx] || enabledSteps[0];

    const handleFileUpload = async (fieldKey, file, folder) => {
        if (!file) return;
        setError('');
        setUploadingKey(fieldKey);
        try {
            const url = await uploadFileToServer(file, folder);
            setForm(prev => ({ ...prev, [fieldKey]: url }));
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

    const validateStepById = (sid) => {
        if (sid === 'identity') {
            if (!form.fullName.trim()) return 'Please enter your full name.';
            if (req.selfie && !form.selfieUrl) return 'Please upload your live selfie / profile photo.';
            if (req.email && !form.email.trim()) return 'Please enter your email address.';
        }
        if (sid === 'skills') {
            if ((form.appliances || []).length === 0) return 'Select at least one appliance category you can service.';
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
        if (sid === 'coverage') {
            const minPins = Number(req.minPincodes ?? 1);
            if ((form.included_pincodes || []).length < minPins) {
                return `Please select at least ${minPins} service pincode(s) on the map.`;
            }
        }
        return '';
    };

    const validateCurrentStep = (isSubmit = false) => {
        if (isSubmit) {
            for (const step of enabledSteps) {
                const err = validateStepById(step.id);
                if (err) return err;
            }
            return '';
        }
        return validateStepById(activeStep?.id);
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

    const progressPct = Math.round(((stepIdx + 1) / enabledSteps.length) * 100);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', maxWidth: '100%', minWidth: 0 }}>
            {/* Top Progress Header */}
            <div style={{ ...cardStyle, background: 'linear-gradient(135deg, #fffbeb 0%, #ffffff 100%)', borderColor: '#fde68a', minWidth: 0, overflow: 'hidden' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <div>
                        <span style={{ fontSize: 11, fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: 0.4 }}>
                            Step {stepIdx + 1} of {enabledSteps.length}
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
                <div style={{ height: 6, borderRadius: 999, backgroundColor: '#e2e8f0', overflow: 'hidden' }}>
                    <div style={{ width: `${progressPct}%`, height: '100%', backgroundColor: '#0f172a', transition: 'width 0.25s ease' }} />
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
                                border: idx < stepIdx ? '1px solid #bbf7d0' : 'none',
                                fontSize: 11,
                                fontWeight: 700,
                                whiteSpace: 'nowrap',
                                cursor: idx <= stepIdx ? 'pointer' : 'default',
                                backgroundColor: idx === stepIdx ? '#0f172a' : idx < stepIdx ? '#f0fdf4' : '#f1f5f9',
                                color: idx === stepIdx ? '#ffffff' : idx < stepIdx ? '#166534' : '#64748b',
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
                                            border: `1px solid ${on ? '#0f172a' : '#cbd5e1'}`,
                                            backgroundColor: on ? '#0f172a' : '#ffffff',
                                            color: on ? '#ffffff' : '#475569',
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
                                    <div key={app.id} style={{ border: `1.5px solid ${selected ? '#0f172a' : '#e2e8f0'}`, borderRadius: 12, padding: 10, backgroundColor: selected ? '#f8fafc' : '#ffffff' }}>
                                        <div
                                            onClick={() => toggleAppliance(app)}
                                            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
                                        >
                                            <span style={{ fontWeight: 700, fontSize: 13.5, color: '#0f172a' }}>{app.name}</span>
                                            <span style={{
                                                width: 22, height: 22, borderRadius: 6,
                                                backgroundColor: selected ? '#0f172a' : '#f1f5f9',
                                                color: selected ? '#ffffff' : '#94a3b8',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800,
                                            }}>
                                                {selected ? '✓' : '+'}
                                            </span>
                                        </div>

                                        {selected && (
                                            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 8 }}>
                                                <div>
                                                    <div style={{ fontSize: 11, fontWeight: 700, color: '#334155', marginBottom: 4 }}>What can you do?</div>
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
                                                                        border: `1px solid ${has ? '#0f172a' : '#cbd5e1'}`,
                                                                        backgroundColor: has ? '#0f172a' : '#ffffff',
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
                            <Briefcase size={15} color="#334155" /> Work Experience *
                        </div>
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

                        {form.experienceType === 'fresher' && (
                            <div style={{ padding: '10px 12px', borderRadius: 10, backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', fontSize: 12, color: '#047857', fontWeight: 600 }}>
                                Fresher selected — 0 years prior experience recorded. Save & Continue to the next step below.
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
                                            border: '1px dashed #94a3b8',
                                            backgroundColor: '#f8fafc',
                                            color: '#0f172a',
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
                    </div>
                </div>
            )}

            {/* STEP 3: GOOGLE ADS STYLE PINCODE MAP & WORKING HOURS */}
            {activeStep?.id === 'coverage' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={cardStyle}>
                        <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                            <MapPin size={16} color="#334155" /> Target Your Work Pincodes (Live Map)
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

                    <div style={{ padding: 12, borderRadius: 12, backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                        <PhoneCall size={17} color="#1d4ed8" style={{ flexShrink: 0, marginTop: 2 }} />
                        <div style={{ fontSize: 12, color: '#1e3a8a', lineHeight: 1.45 }}>
                            <strong>What happens after you submit?</strong><br />
                            Our onboarding team will review your application and <strong>call you for an interview</strong> and further process. Onboarding agreement signing happens after interview approval.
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
                        <span>Submit Application for Interview</span>
                    </button>
                )}
            </div>
        </div>
    );
}
