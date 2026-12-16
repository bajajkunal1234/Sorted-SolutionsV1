'use client';

import { useState, useEffect, useRef } from 'react';
import {
    Sparkles,
    Upload,
    Film,
    Image as ImageIcon,
    Trash2,
    Plus,
    ArrowUp,
    ArrowDown,
    Check,
    ExternalLink,
    Eye,
    RefreshCw,
    AlertCircle,
    Info,
    ArrowRight,
    ArrowLeft,
    Sliders,
    Search,
    ShieldCheck,
    Wrench,
    Clock,
    Star,
    HelpCircle,
    MessageSquare,
    X,
    Layers,
    FileText,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Pencil,
    RotateCcw,
    Layout,
    Link2,
    Monitor,
    Smartphone
} from 'lucide-react';
import { ALL_SERVICES_PAGE_SLUG, V2_CATEGORIES, getCategoryOrHubBySlug } from '@/lib/v2/catalogConfig';
import SlidingThumbnail from '@/components/v2/SlidingThumbnail';
import { uploadClientMedia } from '@/lib/v2/clientUpload';
import {
    sanitizeCategoryBlockOrder,
    sanitizeWhyChooseUsSection,
    sanitizeCategoryFaqs,
    sanitizeCategoryTrustedReviews,
    sanitizeCategoryServingAreas,
    sanitizeCategorySections
} from '@/lib/v2/homepageSectionsConfig';
import EcomV2RateCardEditor from './EcomV2RateCardEditor';
import EcomV2HomepageSectionsBuilder from './EcomV2HomepageSectionsBuilder';
import EcomV2HomepageFaqsTab from './EcomV2HomepageFaqsTab';
import EcomV2HomepageReviewsSeoTab from './EcomV2HomepageReviewsSeoTab';
import EcomV2CategoryWhyChooseUsTab from './EcomV2CategoryWhyChooseUsTab';

const CATEGORY_TABS = [
    { id: 'hero', label: 'Top Media & Hero', icon: Film },
    { id: 'applianceType', label: 'Subcategories', icon: Smartphone },
    { id: 'services', label: 'Services Carousel', icon: Wrench },
    { id: 'sections', label: 'Page Sections', icon: Layers },
    { id: 'whyChooseUs', label: 'Why Choose Us', icon: ShieldCheck },
    { id: 'faqs', label: 'FAQs', icon: HelpCircle },
    { id: 'reviews', label: 'Reviews & Areas', icon: Star },
    { id: 'rateCard', label: 'Rate Card', icon: FileText }
];

const MODULAR_BLOCK_META = {
    sections: {
        label: 'Custom Content Sections (Images, GIFs, Videos & Carousels)',
        desc: 'Any Image / GIF banners, video spotlights, or extra service carousels built below.',
        targetTab: null
    },
    whyChooseUs: {
        label: 'Why Choose Us',
        desc: 'Trust cards highlighting verified technicians, warranty & upfront pricing.',
        targetTab: 'whyChooseUs'
    },
    process: {
        label: 'Our Process (How It Works)',
        desc: 'Step-by-step repair timeline powered by your Process Templates.',
        targetTab: null
    },
    coverPromise: {
        label: 'Sorted Cover Promise',
        desc: 'Full-width service guarantee & up to ₹10,000 damage protection strip.',
        targetTab: null
    },
    trustedReviews: {
        label: 'Customer Reviews Carousel (Trusted in Mumbai)',
        desc: 'Verified Google & customer testimonials horizontally scrolled on the page.',
        targetTab: 'reviews'
    },
    servingAreas: {
        label: 'Service Areas (Serving Across Mumbai)',
        desc: 'Local SEO area badges shown near the bottom of the category page.',
        targetTab: 'reviews'
    },
    faqs: {
        label: 'FAQs Section',
        desc: 'Expandable category questions with Google FAQPage schema.',
        targetTab: 'faqs'
    }
};

export default function EcomV2CategorySettings({ onBack, onOpenProcessTemplates }) {
    // List state
    const [pages, setPages] = useState([]);
    const [loadingPages, setLoadingPages] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');

    // Our Process Templates state
    const [processTemplates, setProcessTemplates] = useState([]);
    const [loadingProcessTemplates, setLoadingProcessTemplates] = useState(false);

    // Active editing page
    const [activePage, setActivePage] = useState(null); // { categorySlug, categoryName, ... }
    const [pageConfig, setPageConfig] = useState(null);
    const [loadingConfig, setLoadingConfig] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveSuccess, setSaveSuccess] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
    const [activeTab, setActiveTab] = useState('hero');

    // Subcategory management states
    const [isAddingSubcategory, setIsAddingSubcategory] = useState(false);
    const [newSubcatForm, setNewSubcatForm] = useState({
        name: '',
        slug: '',
        shortDesc: '',
        icon: '',
        thumbnailSlides: []
    });
    const subcatFileInputRef = useRef(null);
    const [subcatUploadTarget, setSubcatUploadTarget] = useState(null); // { subIdx: number | 'new', slideIdx?: number }

    // Media upload
    const [uploading, setUploading] = useState(false);
    const heroFileInputRef = useRef(null);
    const slideFileInputRef = useRef(null);
    const desktopSlideFileInputRef = useRef(null);
    const techFileInputRef = useRef(null);
    const stepFileInputRef = useRef(null);
    const [uploadingStepIdx, setUploadingStepIdx] = useState(null);
    const [uploadingSlideIdx, setUploadingSlideIdx] = useState(null);
    const [uploadingDesktopSlideIdx, setUploadingDesktopSlideIdx] = useState(null);
    const [compressingHeroTarget, setCompressingHeroTarget] = useState(null); // { idx, variant: 'mobile' | 'desktop' }
    const [heroCompressionStats, setHeroCompressionStats] = useState({}); // { [`${idx}-${variant}`]: string }
    const [adminPreviewIdx, setAdminPreviewIdx] = useState(0);

    // Fetch all category pages & Our Process templates on mount
    useEffect(() => {
        fetchCategoryPages();
        fetchProcessTemplates();
    }, []);

    const fetchProcessTemplates = async () => {
        setLoadingProcessTemplates(true);
        try {
            const res = await fetch('/api/v2/process-templates');
            const json = await res.json();
            if (json.success && Array.isArray(json.data?.templates)) {
                setProcessTemplates(json.data.templates);
            }
        } catch (err) {
            console.error('Failed to fetch process templates:', err);
        } finally {
            setLoadingProcessTemplates(false);
        }
    };

    const fetchCategoryPages = async () => {
        setLoadingPages(true);
        setErrorMessage('');
        try {
            const res = await fetch('/api/v2/category-pages');
            const json = await res.json();
            if (json.success && Array.isArray(json.pages)) {
                setPages(json.pages);
            } else {
                setErrorMessage(json.error || 'Failed to load category pages');
            }
        } catch (err) {
            setErrorMessage('Network error fetching category pages: ' + err.message);
        } finally {
            setLoadingPages(false);
        }
    };

    // Open category page for editing
    const handleSelectPage = async (page) => {
        setActivePage(page);
        setLoadingConfig(true);
        setErrorMessage('');
        setSaveSuccess(false);
        setActiveTab('hero');
        setAdminPreviewIdx(0);
        try {
            const res = await fetch(`/api/v2/category-pages/${page.categorySlug}`);
            const json = await res.json();
            if (json.success && json.data) {
                const catInfo = getCategoryOrHubBySlug(page.categorySlug);
                const defaultSubs = (catInfo?.subcategories || []).map(s => ({
                    slug: s.slug,
                    name: s.name,
                    shortDesc: s.shortDesc || '',
                    icon: s.icon || catInfo?.icon || '/images/services/ac_3d.png',
                    thumbnailSlides: Array.isArray(s.thumbnailSlides) && s.thumbnailSlides.length > 0
                        ? s.thumbnailSlides
                        : (s.icon ? [{ id: '1', url: s.icon, title: s.name }] : []),
                    enabled: s.enabled !== false
                }));
                const loadedSubcats = Array.isArray(json.data.subcategories) && json.data.subcategories.length > 0
                    ? json.data.subcategories
                    : defaultSubs;

                setPageConfig({
                    ...json.data,
                    subcategories: loadedSubcats,
                    sections: sanitizeCategorySections(json.data.sections),
                    whyChooseUs: sanitizeWhyChooseUsSection(json.data.whyChooseUs),
                    faqs: sanitizeCategoryFaqs(json.data.faqs, null, page.categoryName),
                    trustedReviews: sanitizeCategoryTrustedReviews(json.data.trustedReviews, json.data.reviews, page.categoryName),
                    servingAreas: sanitizeCategoryServingAreas(json.data.servingAreas),
                    blockOrder: sanitizeCategoryBlockOrder(json.data.blockOrder),
                    process: {
                        ...(json.data.process || {}),
                        showOnCategory: json.data.process?.showOnCategory === true
                    },
                    coverPromise: {
                        ...(json.data.coverPromise || {}),
                        showOnCategory: json.data.coverPromise?.showOnCategory === true
                    }
                });
            } else {
                setErrorMessage(json.error || 'Failed to load category page config');
            }
        } catch (err) {
            setErrorMessage('Network error loading category config: ' + err.message);
        } finally {
            setLoadingConfig(false);
        }
    };

    // Subcategory Action Handlers
    const handleAddSubcategorySubmit = () => {
        const name = newSubcatForm.name.trim();
        if (!name) {
            setErrorMessage('Subcategory Name is required');
            return;
        }
        const rawSlug = newSubcatForm.slug.trim() || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        const slug = rawSlug.toLowerCase();

        const currentSubs = pageConfig?.subcategories || [];
        if (currentSubs.some(s => s.slug === slug)) {
            setErrorMessage(`A subcategory with slug "${slug}" already exists.`);
            return;
        }

        const fallbackIcon = activeCatData?.icon || '/images/services/ac_3d.png';
        const finalIcon = newSubcatForm.icon || fallbackIcon;
        const slides = Array.isArray(newSubcatForm.thumbnailSlides) && newSubcatForm.thumbnailSlides.length > 0
            ? newSubcatForm.thumbnailSlides
            : [{ id: '1', url: finalIcon, title: name }];

        const newSub = {
            slug,
            name,
            shortDesc: newSubcatForm.shortDesc || '',
            icon: finalIcon,
            thumbnailSlides: slides,
            enabled: true,
            isCustomCreated: true
        };

        setPageConfig(prev => ({
            ...prev,
            subcategories: [...(prev.subcategories || []), newSub]
        }));

        setIsAddingSubcategory(false);
        setNewSubcatForm({
            name: '',
            slug: '',
            shortDesc: '',
            icon: '',
            thumbnailSlides: []
        });
    };

    const handleAddSlideToNewSubcat = () => {
        setNewSubcatForm(prev => {
            const nextSlides = [...(prev.thumbnailSlides || [])];
            if (nextSlides.length >= 3) {
                setErrorMessage('Maximum 3 slides allowed per subcategory thumbnail');
                return prev;
            }
            nextSlides.push({
                id: `slide-${nextSlides.length + 1}`,
                url: prev.icon || activeCatData?.icon || '/images/services/ac_3d.png',
                title: prev.name || 'Slide'
            });
            return { ...prev, thumbnailSlides: nextSlides };
        });
    };

    const handleRemoveSlideFromNewSubcat = (slideIdx) => {
        setNewSubcatForm(prev => {
            const nextSlides = (prev.thumbnailSlides || []).filter((_, i) => i !== slideIdx);
            return {
                ...prev,
                thumbnailSlides: nextSlides,
                icon: slideIdx === 0 && nextSlides[0]?.url ? nextSlides[0].url : prev.icon
            };
        });
    };

    const handleUpdateSlideInNewSubcat = (slideIdx, url) => {
        setNewSubcatForm(prev => {
            const nextSlides = [...(prev.thumbnailSlides || [])];
            if (nextSlides[slideIdx]) {
                nextSlides[slideIdx] = { ...nextSlides[slideIdx], url };
            }
            return {
                ...prev,
                thumbnailSlides: nextSlides,
                icon: slideIdx === 0 ? url : prev.icon
            };
        });
    };

    const handleUpdateSubcategory = (idx, field, value) => {
        setPageConfig(prev => {
            const nextSubs = [...(prev.subcategories || [])];
            nextSubs[idx] = { ...nextSubs[idx], [field]: value };
            return { ...prev, subcategories: nextSubs };
        });
    };

    const handleMoveSubcategory = (idx, direction) => {
        setPageConfig(prev => {
            const nextSubs = [...(prev.subcategories || [])];
            const targetIdx = idx + direction;
            if (targetIdx < 0 || targetIdx >= nextSubs.length) return prev;
            const temp = nextSubs[idx];
            nextSubs[idx] = nextSubs[targetIdx];
            nextSubs[targetIdx] = temp;
            return { ...prev, subcategories: nextSubs };
        });
    };

    const handleDeleteSubcategory = (idx) => {
        const sub = pageConfig?.subcategories?.[idx];
        if (!window.confirm(`Delete subcategory "${sub?.name || 'this subcategory'}"? It will no longer display on the website.`)) {
            return;
        }
        setPageConfig(prev => ({
            ...prev,
            subcategories: (prev.subcategories || []).filter((_, i) => i !== idx)
        }));
    };

    const handleAddSlideToSubcategory = (subIdx) => {
        setPageConfig(prev => {
            const nextSubs = [...(prev.subcategories || [])];
            const targetSub = { ...nextSubs[subIdx] };
            const currentSlides = Array.isArray(targetSub.thumbnailSlides) && targetSub.thumbnailSlides.length > 0
                ? [...targetSub.thumbnailSlides]
                : (targetSub.icon ? [{ id: 'slide-1', url: targetSub.icon, title: targetSub.name || 'Slide' }] : []);
            if (currentSlides.length >= 3) {
                setErrorMessage('Maximum 3 slides allowed per subcategory thumbnail');
                return prev;
            }
            currentSlides.push({
                id: `slide-${currentSlides.length + 1}`,
                url: targetSub.icon || activeCatData?.icon || '/images/services/ac_3d.png',
                title: targetSub.name || 'Slide'
            });
            targetSub.thumbnailSlides = currentSlides;
            nextSubs[subIdx] = targetSub;
            return { ...prev, subcategories: nextSubs };
        });
    };

    const handleRemoveSlideFromSubcategory = (subIdx, slideIdx) => {
        setPageConfig(prev => {
            const nextSubs = [...(prev.subcategories || [])];
            const targetSub = { ...nextSubs[subIdx] };
            const currentSlides = (targetSub.thumbnailSlides || []).filter((_, i) => i !== slideIdx);
            targetSub.thumbnailSlides = currentSlides;
            if (slideIdx === 0 && currentSlides[0]?.url) {
                targetSub.icon = currentSlides[0].url;
            }
            nextSubs[subIdx] = targetSub;
            return { ...prev, subcategories: nextSubs };
        });
    };

    const handleUpdateSubcategorySlide = (subIdx, slideIdx, url) => {
        setPageConfig(prev => {
            const nextSubs = [...(prev.subcategories || [])];
            const targetSub = { ...nextSubs[subIdx] };
            const nextSlides = Array.isArray(targetSub.thumbnailSlides) && targetSub.thumbnailSlides.length > 0
                ? [...targetSub.thumbnailSlides]
                : (targetSub.icon ? [{ id: 'slide-1', url: targetSub.icon, title: targetSub.name || 'Slide' }] : []);
            while (nextSlides.length <= slideIdx) {
                nextSlides.push({ id: `slide-${nextSlides.length + 1}`, url: '', title: targetSub.name || 'Slide' });
            }
            nextSlides[slideIdx] = { ...nextSlides[slideIdx], url };
            targetSub.thumbnailSlides = nextSlides;
            if (slideIdx === 0) {
                targetSub.icon = url;
            }
            nextSubs[subIdx] = targetSub;
            return { ...prev, subcategories: nextSubs };
        });
    };

    const handleSubcatImageSelect = async (e) => {
        const file = e.target.files?.[0];
        if (!file || !subcatUploadTarget) return;

        setUploading(true);
        setErrorMessage('');
        try {
            const url = await uploadFile(file, 'ecom-v2/subcategories');
            const { subIdx, slideIdx } = subcatUploadTarget;

            if (subIdx === 'new') {
                if (typeof slideIdx === 'number') {
                    setNewSubcatForm(prev => {
                        const nextSlides = [...(prev.thumbnailSlides || [])];
                        while (nextSlides.length <= slideIdx) {
                            nextSlides.push({ id: `slide-${nextSlides.length + 1}`, url: '', title: prev.name || 'Slide' });
                        }
                        nextSlides[slideIdx] = { id: `slide-${slideIdx + 1}`, url, title: prev.name || 'Slide' };
                        return { ...prev, thumbnailSlides: nextSlides, icon: prev.icon || url };
                    });
                } else {
                    setNewSubcatForm(prev => ({
                        ...prev,
                        icon: url,
                        thumbnailSlides: prev.thumbnailSlides?.length > 0 ? prev.thumbnailSlides : [{ id: 'slide-1', url, title: prev.name || 'Slide' }]
                    }));
                }
            } else {
                setPageConfig(prev => {
                    const nextSubs = [...(prev.subcategories || [])];
                    const targetSub = { ...nextSubs[subIdx] };

                    if (typeof slideIdx === 'number') {
                        const nextSlides = Array.isArray(targetSub.thumbnailSlides) && targetSub.thumbnailSlides.length > 0
                            ? [...targetSub.thumbnailSlides]
                            : (targetSub.icon ? [{ id: 'slide-1', url: targetSub.icon, title: targetSub.name || 'Slide' }] : []);
                        
                        while (nextSlides.length <= slideIdx) {
                            nextSlides.push({ id: `slide-${nextSlides.length + 1}`, url: '', title: targetSub.name || 'Slide' });
                        }
                        nextSlides[slideIdx] = { id: `slide-${slideIdx + 1}`, url, title: targetSub.name || 'Slide' };
                        targetSub.thumbnailSlides = nextSlides;
                        if (!targetSub.icon || slideIdx === 0) targetSub.icon = url;
                    } else {
                        targetSub.icon = url;
                        if (!targetSub.thumbnailSlides || targetSub.thumbnailSlides.length === 0) {
                            targetSub.thumbnailSlides = [{ id: 'slide-1', url, title: targetSub.name || 'Slide' }];
                        } else {
                            const nextSlides = [...targetSub.thumbnailSlides];
                            nextSlides[0] = { ...nextSlides[0], url };
                            targetSub.thumbnailSlides = nextSlides;
                        }
                    }

                    nextSubs[subIdx] = targetSub;
                    return { ...prev, subcategories: nextSubs };
                });
            }
        } catch (err) {
            setErrorMessage('Failed to upload subcategory image: ' + err.message);
        } finally {
            setUploading(false);
            setSubcatUploadTarget(null);
            if (subcatFileInputRef.current) subcatFileInputRef.current.value = '';
        }
    };

    // Save category page changes
    const handleSaveConfig = async () => {
        if (!activePage || !pageConfig) return;
        setSaving(true);
        setErrorMessage('');
        setSaveSuccess(false);
        try {
            const res = await fetch(`/api/v2/category-pages/${activePage.categorySlug}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(pageConfig)
            });
            const json = await res.json();
            if (json.success) {
                setSaveSuccess(true);
                setTimeout(() => setSaveSuccess(false), 3500);
                fetchCategoryPages();
            } else {
                setErrorMessage(json.error || 'Failed to save category page');
            }
        } catch (err) {
            setErrorMessage('Network error saving category page: ' + err.message);
        } finally {
            setSaving(false);
        }
    };

    const formatBytes = (bytes) => {
        const n = Number(bytes) || 0;
        if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
        return `${Math.max(1, Math.round(n / 1024))} KB`;
    };

    // Generic upload handler for small transparent icons/thumbnails (preserves PNG alpha)
    const uploadFile = async (file, folder = 'ecom-v2/categories') => {
        return await uploadClientMedia(file, {
            folder,
            bucket: 'website-assets',
            preserveFormat: true
        });
    };

    // Fast compressed hero slide upload handler (converts PNG/JPG to ~150-250 KB WebP, GIFs to animated WebP)
    const handleHeroSlideFileUpload = async (file, slideIdx, variant = 'mobile') => {
        if (!file || slideIdx === null || !pageConfig?.hero?.slides) return;
        const isDesktop = variant === 'desktop';
        const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name || '');
        const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name || '');

        setUploading(true);
        setErrorMessage('');
        try {
            let capturedStats = null;
            const url = await uploadClientMedia(file, {
                folder: isDesktop ? 'ecom-v2/categories/hero/desktop' : 'ecom-v2/categories/hero',
                bucket: 'website-assets',
                preserveFormat: false,
                compressGif: true,
                maxSizeMB: 0.22,
                maxWidthOrHeight: isDesktop ? 1400 : 1200,
                onStats: (stats) => {
                    capturedStats = stats;
                }
            });

            const detectedType = isVideo ? 'video' : (isGif ? 'gif' : 'image');
            setPageConfig(prev => {
                const newSlides = [...(prev?.hero?.slides || [])];
                if (!newSlides[slideIdx]) return prev;
                newSlides[slideIdx] = isDesktop
                    ? { ...newSlides[slideIdx], desktopMediaUrl: url, desktopMediaType: detectedType }
                    : { ...newSlides[slideIdx], mediaUrl: url, mediaType: detectedType };
                return { ...prev, hero: { ...prev.hero, slides: newSlides } };
            });

            if (capturedStats?.originalBytes) {
                setHeroCompressionStats(prev => ({
                    ...prev,
                    [`${slideIdx}-${variant}`]: `Compressed: ${formatBytes(capturedStats.originalBytes)} → ${formatBytes(capturedStats.compressedBytes)} (${capturedStats.savedPercent > 0 ? `-${capturedStats.savedPercent}%` : 'optimized'})`
                }));
            }
        } catch (err) {
            setErrorMessage(`${isDesktop ? 'Desktop' : 'Mobile'} slide upload failed: ${err.message}`);
        } finally {
            setUploading(false);
            setUploadingSlideIdx(null);
            setUploadingDesktopSlideIdx(null);
        }
    };

    const handleOptimizeHeroSlide = async (slideIdx, variant = 'mobile') => {
        const slide = pageConfig?.hero?.slides?.[slideIdx];
        if (!slide) return;
        const isDesktop = variant === 'desktop';
        const urlField = isDesktop ? 'desktopMediaUrl' : 'mediaUrl';
        const typeField = isDesktop ? 'desktopMediaType' : 'mediaType';
        const targetUrl = slide[urlField];
        const targetType = slide[typeField] || 'image';
        if (!targetUrl || targetType === 'video') return;

        setCompressingHeroTarget({ idx: slideIdx, variant });
        setErrorMessage('');
        try {
            const res = await fetch('/api/upload/optimize', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    url: targetUrl,
                    folder: isDesktop ? 'ecom-v2/categories/hero/desktop' : 'ecom-v2/categories/hero',
                    bucket: 'website-assets',
                    maxDimension: isDesktop ? 1400 : 1200,
                    quality: targetType === 'gif' ? 70 : 78
                })
            });
            const json = await res.json();
            if (!json.success) throw new Error(json.error || 'Compression failed');

            if (json.url && json.url !== targetUrl) {
                setPageConfig(prev => {
                    const newSlides = [...(prev?.hero?.slides || [])];
                    if (!newSlides[slideIdx]) return prev;
                    newSlides[slideIdx] = { ...newSlides[slideIdx], [urlField]: json.url };
                    return { ...prev, hero: { ...prev.hero, slides: newSlides } };
                });
            }

            setHeroCompressionStats(prev => ({
                ...prev,
                [`${slideIdx}-${variant}`]: json.optimized
                    ? `Compressed: ${formatBytes(json.originalBytes)} → ${formatBytes(json.compressedBytes)} (-${json.savedPercent}%) — click Save Category Changes!`
                    : `Already optimal (${formatBytes(json.originalBytes)})`
            }));
        } catch (err) {
            setErrorMessage(`Compression failed: ${err.message}`);
        } finally {
            setCompressingHeroTarget(null);
        }
    };

    // Filter pages by search query
    const filteredPages = pages.filter(p => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
            p.categoryName?.toLowerCase().includes(q) ||
            p.categorySlug?.toLowerCase().includes(q)
        );
    });

    const activeCatData = getCategoryOrHubBySlug(activePage?.categorySlug) || null;
    const activePageLiveUrl = activePage ? (activePage.url || `/services/${activePage.categorySlug}`) : '';
    const activeSectionDefaultSlug = activePage?.categorySlug === ALL_SERVICES_PAGE_SLUG ? 'all' : activePage?.categorySlug;

    return (
        <div style={{ padding: 'var(--spacing-md)', maxWidth: 1280, margin: '0 auto' }}>
            {/* Top Back & Header */}
            <div className="ecom-v2-header-container">
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-md)', flexWrap: 'wrap' }}>
                    <button
                        onClick={() => {
                            if (activePage) {
                                setActivePage(null);
                                setPageConfig(null);
                            } else if (onBack) {
                                onBack();
                            }
                        }}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '8px 14px',
                            border: '1px solid var(--border-primary)',
                            borderRadius: 'var(--radius-md)',
                            backgroundColor: 'var(--bg-elevated)',
                            cursor: 'pointer',
                            fontSize: 'var(--font-size-sm)',
                            color: 'var(--text-secondary)'
                        }}
                    >
                        <ArrowLeft size={16} />
                        {activePage ? 'Back to Categories List' : 'Back to Ecom V2'}
                    </button>

                    <div>
                        <h1 style={{
                            fontSize: 'clamp(18px, 4vw, 24px)',
                            fontWeight: 800,
                            margin: 0,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            flexWrap: 'wrap'
                        }}>
                            <span>{activePage ? `${activePage.categoryName} Page Designer` : 'Category Pages (Storefront UI)'}</span>
                            <span style={{
                                fontSize: 11,
                                fontWeight: 700,
                                textTransform: 'uppercase',
                                padding: '3px 8px',
                                borderRadius: 6,
                                backgroundColor: 'var(--exec-accent-soft)',
                                color: 'var(--exec-accent-muted)',
                                border: '1px solid var(--border-primary)'
                            }}>
                                {pages.length || 7} Pages
                            </span>
                        </h1>
                        <p style={{ margin: '3px 0 0 0', fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)' }}>
                            {activePage
                                ? `Live URL: ${activePageLiveUrl}`
                                : 'Configure /services and the main category pages with hero banners, services carousel, sections, FAQs & reviews.'}
                        </p>
                    </div>
                </div>

                {activePage && (
                    <div className="ecom-v2-header-actions">
                        <a
                            href={activePageLiveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '9px 15px',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--border-primary)',
                                backgroundColor: 'var(--bg-elevated)',
                                color: 'var(--text-secondary)',
                                fontSize: 'var(--font-size-sm)',
                                fontWeight: 600,
                                textDecoration: 'none'
                            }}
                        >
                            <Eye size={15} /> Preview Live Page
                        </a>

                        <button
                            onClick={handleSaveConfig}
                            disabled={saving || loadingConfig}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 8,
                                padding: '9px 20px',
                                borderRadius: 'var(--radius-md)',
                                backgroundColor: saveSuccess ? '#059669' : 'var(--exec-accent-bg)',
                                color: saveSuccess ? '#ffffff' : 'var(--exec-accent-text)',
                                fontSize: 'var(--font-size-sm)',
                                fontWeight: 700,
                                border: saveSuccess ? '1px solid #059669' : '1px solid var(--exec-accent-border)',
                                cursor: (saving || loadingConfig) ? 'not-allowed' : 'pointer',
                                opacity: (saving || loadingConfig) ? 0.7 : 1
                            }}
                        >
                            {saving ? (
                                <>
                                    <RefreshCw size={15} className="spin" /> Saving...
                                </>
                            ) : saveSuccess ? (
                                <>
                                    <Check size={16} /> Saved Successfully!
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 size={16} /> Save Category Changes
                                </>
                            )}
                        </button>
                    </div>
                )}
            </div>

            {/* Error & Success Alerts */}
            {errorMessage && (
                <div style={{
                    padding: '12px 16px',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'rgba(239,68,68,0.12)',
                    border: '1px solid #ef4444',
                    color: '#ef4444',
                    fontSize: 'var(--font-size-sm)',
                    marginBottom: 20,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8
                }}>
                    <AlertCircle size={18} /> {errorMessage}
                </div>
            )}

            {saveSuccess && (
                <div style={{
                    padding: '12px 16px',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'rgba(16,185,129,0.12)',
                    border: '1px solid #10b981',
                    color: '#10b981',
                    fontSize: 'var(--font-size-sm)',
                    marginBottom: 20,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8
                }}>
                    <CheckCircle2 size={18} /> Category page saved! Changes are live on {activePageLiveUrl}.
                </div>
            )}

            {/* ══════════════════════════════════════════════════════════════════ */}
            {/* VIEW A: LIST OF 6 CATEGORY PAGES                                    */}
            {/* ══════════════════════════════════════════════════════════════════ */}
            {!activePage && (
                <div>
                    {/* Search Bar */}
                    <div style={{ marginBottom: 20, maxWidth: 440 }}>
                        <div style={{ position: 'relative' }}>
                            <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                            <input
                                type="text"
                                placeholder="Search category pages..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                style={{
                                    width: '100%',
                                    padding: '9px 12px 9px 36px',
                                    borderRadius: 'var(--radius-md)',
                                    border: '1px solid var(--border-primary)',
                                    backgroundColor: 'var(--bg-elevated)',
                                    color: 'var(--text-primary)',
                                    fontSize: 'var(--font-size-sm)'
                                }}
                            />
                        </div>
                    </div>

                    {/* Category Cards Grid */}
                    {loadingPages ? (
                        <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>
                            <RefreshCw size={24} className="spin" style={{ marginBottom: 8 }} />
                            <div>Loading category pages...</div>
                        </div>
                    ) : (
                        <div style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
                            gap: 16
                        }}>
                            {filteredPages.map(page => {
                                const catMeta = getCategoryOrHubBySlug(page.categorySlug);
                                const cardLiveUrl = page.url || `/services/${page.categorySlug}`;

                                return (
                                    <div
                                        key={page.categorySlug}
                                        className="card"
                                        style={{
                                            padding: 20,
                                            backgroundColor: 'var(--bg-elevated)',
                                            borderRadius: 'var(--radius-lg)',
                                            border: '1px solid var(--border-primary)',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            justifyContent: 'space-between',
                                            gap: 16,
                                            transition: 'transform 0.15s ease, border-color 0.15s ease'
                                        }}
                                    >
                                        <div>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                                                <span style={{
                                                    fontSize: 10.5,
                                                    fontWeight: 800,
                                                    textTransform: 'uppercase',
                                                    padding: '3px 8px',
                                                    borderRadius: 4,
                                                    backgroundColor: 'var(--exec-accent-soft)',
                                                    color: 'var(--exec-accent-ink)',
                                                    border: '1px solid var(--border-primary)'
                                                }}>
                                                    {page.categorySlug}
                                                </span>

                                                <span style={{
                                                    fontSize: 10.5,
                                                    fontWeight: 700,
                                                    color: page.isCustomized ? '#10b981' : 'var(--text-tertiary)',
                                                    backgroundColor: page.isCustomized ? 'rgba(16,185,129,0.12)' : 'var(--bg-secondary)',
                                                    padding: '2px 8px',
                                                    borderRadius: 4
                                                }}>
                                                    {page.isCustomized ? '✓ Customized' : 'Default Template'}
                                                </span>
                                            </div>

                                            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                                                <div style={{
                                                    width: 52,
                                                    height: 52,
                                                    borderRadius: 12,
                                                    backgroundColor: page.accent || 'var(--bg-secondary)',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    overflow: 'hidden',
                                                    flexShrink: 0
                                                }}>
                                                    <img
                                                        src={page.icon}
                                                        alt={page.categoryName}
                                                        style={{ width: '80%', height: '80%', objectFit: 'contain' }}
                                                    />
                                                </div>

                                                <div style={{ minWidth: 0, flex: 1 }}>
                                                    <h3 style={{ margin: '0 0 2px 0', fontSize: 'var(--font-size-base)', fontWeight: 800, color: 'var(--text-primary)' }}>
                                                        {page.categoryName}
                                                    </h3>
                                                    <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                        {catMeta?.tagline || `Expert ${page.categoryName} repair services`}
                                                    </div>
                                                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4, fontWeight: 600 }}>
                                                        {page.isHubPage
                                                            ? (page.subcategoriesCount > 0
                                                                ? `Includes ${page.subcategoriesCount} appliance filter cards`
                                                                : `Live URL: ${cardLiveUrl} · All appliances & custom sections`)
                                                            : `Includes ${page.subcategoriesCount ?? catMeta?.subcategories?.length ?? 3} subcategories`}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        <div style={{ display: 'flex', gap: 8, paddingTop: 12, borderTop: '1px solid var(--border-primary)' }}>
                                            <button
                                                type="button"
                                                onClick={() => handleSelectPage(page)}
                                                style={{
                                                    flex: 1,
                                                    padding: '8px 12px',
                                                    borderRadius: 'var(--radius-md)',
                                                    backgroundColor: 'var(--exec-accent-bg)',
                                                    color: 'var(--exec-accent-text)',
                                                    border: '1px solid var(--exec-accent-border)',
                                                    fontSize: 'var(--font-size-xs)',
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    gap: 6
                                                }}
                                            >
                                                <Sliders size={13} /> Edit Page UI
                                            </button>

                                            <a
                                                href={cardLiveUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                style={{
                                                    padding: '8px 12px',
                                                    borderRadius: 'var(--radius-md)',
                                                    border: '1px solid var(--border-primary)',
                                                    backgroundColor: 'var(--bg-secondary)',
                                                    color: 'var(--text-secondary)',
                                                    fontSize: 'var(--font-size-xs)',
                                                    fontWeight: 600,
                                                    textDecoration: 'none',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: 4
                                                }}
                                            >
                                                <Eye size={13} /> Live
                                            </a>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* ══════════════════════════════════════════════════════════════════ */}
            {/* VIEW B: CATEGORY PAGE DESIGNER (9+ TABS)                           */}
            {/* ══════════════════════════════════════════════════════════════════ */}
            {activePage && pageConfig && (
                <div>
                    {/* Tabs Navigation */}
                    <div style={{
                        display: 'flex',
                        gap: 8,
                        overflowX: 'auto',
                        padding: 6,
                        marginBottom: 20,
                        backgroundColor: 'var(--bg-elevated)',
                        borderRadius: 'var(--radius-lg)',
                        border: '1px solid var(--border-primary)',
                        scrollbarWidth: 'none'
                    }}>
                        {CATEGORY_TABS.map((tab) => {
                            const IconComp = tab.icon;
                            const isSelected = activeTab === tab.id;
                            const badgeCount =
                                tab.id === 'sections' ? (pageConfig.sections || []).length
                                : tab.id === 'faqs' ? (pageConfig.faqs?.items || []).length
                                : null;
                            const isLiveBadge =
                                (tab.id === 'whyChooseUs' && pageConfig.whyChooseUs?.enabled === true) ||
                                (tab.id === 'faqs' && pageConfig.faqs?.enabled === true) ||
                                (tab.id === 'reviews' && (pageConfig.trustedReviews?.enabled === true || pageConfig.servingAreas?.enabled === true));
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveTab(tab.id)}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 7,
                                        padding: '8px 14px',
                                        border: isSelected ? '1px solid var(--exec-accent-border)' : '1px solid transparent',
                                        backgroundColor: isSelected ? 'var(--exec-accent-bg)' : 'transparent',
                                        color: isSelected ? 'var(--exec-accent-text)' : 'var(--text-secondary)',
                                        fontSize: 12.5,
                                        fontWeight: isSelected ? 700 : 600,
                                        cursor: 'pointer',
                                        whiteSpace: 'nowrap',
                                        flexShrink: 0,
                                        borderRadius: 'var(--radius-md)',
                                        transition: 'all 0.15s ease'
                                    }}
                                >
                                    <IconComp size={14} />
                                    <span>{tab.label}</span>
                                    {badgeCount !== null && (
                                        <span style={{
                                            fontSize: 10.5,
                                            fontWeight: 700,
                                            padding: '1px 6px',
                                            borderRadius: 999,
                                            backgroundColor: isSelected ? 'rgba(15,23,42,0.14)' : 'var(--bg-secondary)',
                                            color: isSelected ? 'var(--exec-accent-text)' : 'var(--text-secondary)'
                                        }}>
                                            {badgeCount}
                                        </span>
                                    )}
                                    {isLiveBadge && (
                                        <span style={{
                                            width: 6,
                                            height: 6,
                                            borderRadius: '50%',
                                            backgroundColor: '#10b981',
                                            flexShrink: 0
                                        }} title="Enabled on live page" />
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {/* TAB 1: HERO SECTION */}
                    {activeTab === 'hero' && (
                        <div className="card" style={{ padding: 24, backgroundColor: 'var(--bg-elevated)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-primary)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
                                <div>
                                    <h2 style={{ margin: '0 0 4px 0', fontSize: 'var(--font-size-base)', fontWeight: 800 }}>
                                        Top Media & Hero Header Section
                                    </h2>
                                    <p style={{ margin: 0, fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)' }}>
                                        Configure multi-slide auto-scrolling images/videos, main headline, star ratings, and rate card banner.
                                    </p>
                                </div>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={pageConfig.hero?.enabled !== false}
                                        onChange={(e) => setPageConfig(prev => ({
                                            ...prev,
                                            hero: { ...prev.hero, enabled: e.target.checked }
                                        }))}
                                    />
                                    Section Visible
                                </label>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, marginBottom: 20 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                                        Category Page Title *
                                    </label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        value={pageConfig.hero?.title || ''}
                                        onChange={(e) => setPageConfig(prev => ({
                                            ...prev,
                                            hero: { ...prev.hero, title: e.target.value }
                                        }))}
                                        style={{ width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                    />
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                                        Star Rating & Review Count
                                    </label>
                                    <div style={{ display: 'flex', gap: 8 }}>
                                        <input
                                            type="text"
                                            placeholder="4.86"
                                            value={pageConfig.hero?.rating || ''}
                                            onChange={(e) => setPageConfig(prev => ({
                                                ...prev,
                                                hero: { ...prev.hero, rating: e.target.value }
                                            }))}
                                            style={{ width: '35%', padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                        />
                                        <input
                                            type="text"
                                            placeholder="85K reviews"
                                            value={pageConfig.hero?.reviewsCount || ''}
                                            onChange={(e) => setPageConfig(prev => ({
                                                ...prev,
                                                hero: { ...prev.hero, reviewsCount: e.target.value }
                                            }))}
                                            style={{ flex: 1, padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                                        Rate Card Badge &amp; Text
                                    </label>
                                    <div style={{ display: 'flex', gap: 8 }}>
                                        <input
                                            type="text"
                                            placeholder="sorted cover"
                                            value={pageConfig.hero?.rateCardBadge || ''}
                                            onChange={(e) => setPageConfig(prev => ({
                                                ...prev,
                                                hero: { ...prev.hero, rateCardBadge: e.target.value }
                                            }))}
                                            style={{ width: '40%', padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                        />
                                        <input
                                            type="text"
                                            placeholder="Standard rate card"
                                            value={pageConfig.hero?.rateCardText || ''}
                                            onChange={(e) => setPageConfig(prev => ({
                                                ...prev,
                                                hero: { ...prev.hero, rateCardText: e.target.value }
                                            }))}
                                            style={{ flex: 1, padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                                        Auto-Scroll Slide Behavior
                                    </label>
                                    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                                        <select
                                            value={Number(pageConfig.hero?.autoSlideSeconds) || 5}
                                            onChange={(e) => setPageConfig(prev => ({
                                                ...prev,
                                                hero: { ...prev.hero, autoSlideSeconds: Number(e.target.value) }
                                            }))}
                                            style={{ padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: 12.5, fontWeight: 600 }}
                                        >
                                            <option value={3}>3 seconds</option>
                                            <option value={5}>5 seconds</option>
                                            <option value={7}>7 seconds</option>
                                            <option value={10}>10 seconds</option>
                                            <option value={12}>12 seconds</option>
                                            <option value={15}>15 seconds</option>
                                        </select>
                                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                                            <input
                                                type="checkbox"
                                                checked={pageConfig.hero?.enableVideoAdvance !== false}
                                                onChange={(e) => setPageConfig(prev => ({
                                                    ...prev,
                                                    hero: { ...prev.hero, enableVideoAdvance: e.target.checked }
                                                }))}
                                                style={{ accentColor: 'var(--exec-accent-muted)' }}
                                            />
                                            <span>Advance after video ends</span>
                                        </label>
                                    </div>
                                </div>
                            </div>

                            {/* Slides Management */}
                            <div style={{ paddingTop: 16, borderTop: '1px solid var(--border-primary)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                                    <label style={{ fontSize: 13, fontWeight: 800, margin: 0 }}>
                                        Hero Slides (Multi-Slide Auto Scroll Stories)
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const newSlides = [...(pageConfig.hero?.slides || [])];
                                            newSlides.push({
                                                id: `slide-${Date.now()}`,
                                                mediaType: 'image',
                                                mediaUrl: '/images/banners/banner_speed_90_mins.png',
                                                title: 'New Slide',
                                                active: true
                                            });
                                            setPageConfig(prev => ({
                                                ...prev,
                                                hero: { ...prev.hero, slides: newSlides }
                                            }));
                                        }}
                                        style={{
                                            padding: '6px 12px',
                                            borderRadius: 6,
                                            backgroundColor: 'var(--exec-accent-bg)',
                                            color: 'var(--exec-accent-text)',
                                            border: '1px solid var(--exec-accent-border)',
                                            fontSize: 11.5,
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 4
                                        }}
                                    >
                                        <Plus size={13} /> Add Slide
                                    </button>
                                </div>

                                <div style={{
                                    padding: '10px 14px',
                                    borderRadius: 10,
                                    backgroundColor: 'var(--exec-accent-subtle-bg)',
                                    border: '1px solid var(--exec-accent-subtle-border)',
                                    marginBottom: 14
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: 'var(--text-primary)', fontSize: 12, marginBottom: 4 }}>
                                        <Info size={14} color="var(--exec-accent-muted)" />
                                        <span>Category Top Media &amp; GIF Banner Guidelines</span>
                                    </div>
                                    <ul style={{ margin: '4px 0 0 16px', padding: 0, color: 'var(--text-secondary)', fontSize: 11.5, lineHeight: 1.5 }}>
                                        <li><strong>Mobile Canvas (<code>3:2</code>):</strong> <code>1200 × 800 px</code> or <code>1080 × 720 px</code> — keep top <strong>~24% (190 px)</strong> clean for floating Back arrow, Logo, Locality &amp; Call row, sides <strong>~7% (80 px)</strong> &amp; bottom <strong>~8% (65 px)</strong> clear for story bars.</li>
                                        <li><strong>Desktop Canvas (<code>2:1</code> / <code>16:9</code>):</strong> <code>1600 × 800 px</code> (<code>2:1</code>) or <code>1280 × 720 px</code> — spans Center + Right columns with <strong>no top 24% safe-zone padding needed</strong> (header sits above the 3-column grid).</li>
                                        <li><strong>Auto-Compression:</strong> Images &amp; animated GIFs are automatically compressed to fast WebP (~120–300 KB) on upload for instant desktop &amp; mobile loading. Use <strong>Compress</strong> on older slides if needed.</li>
                                    </ul>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                                    {(pageConfig.hero?.slides || []).map((slide, idx) => (
                                        <div
                                            key={slide.id || idx}
                                            style={{
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: 12,
                                                padding: 14,
                                                borderRadius: 12,
                                                backgroundColor: 'var(--bg-secondary)',
                                                border: '1px solid var(--border-primary)'
                                            }}
                                        >
                                            {/* Slide Card Header */}
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                                                <span style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--text-primary)' }}>
                                                    Slide #{idx + 1}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const newSlides = pageConfig.hero.slides.filter((_, i) => i !== idx);
                                                        setPageConfig(prev => ({ ...prev, hero: { ...prev.hero, slides: newSlides } }));
                                                    }}
                                                    style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 5,
                                                        padding: '5px 10px',
                                                        borderRadius: 6,
                                                        border: '1px solid rgba(239,68,68,0.3)',
                                                        backgroundColor: 'rgba(239,68,68,0.08)',
                                                        color: '#ef4444',
                                                        fontSize: 11.5,
                                                        fontWeight: 600,
                                                        cursor: 'pointer'
                                                    }}
                                                    title="Delete slide"
                                                >
                                                    <Trash2 size={13} /> Delete Slide
                                                </button>
                                            </div>

                                            {/* 1. MOBILE BANNER SECTION */}
                                            <div style={{
                                                padding: 12,
                                                borderRadius: 10,
                                                backgroundColor: 'var(--bg-elevated)',
                                                border: '1px solid var(--border-primary)',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: 8
                                            }}>
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--text-primary)' }}>
                                                        <Smartphone size={14} color="var(--exec-accent-muted)" /> Mobile Hero Media
                                                    </span>
                                                    <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                                                        1200 × 800 px (3:2) • Keep top ~24% clean for floating header
                                                    </span>
                                                </div>

                                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                                    <div style={{ width: 64, height: 42, borderRadius: 6, backgroundColor: '#000', overflow: 'hidden', flexShrink: 0, border: '1px solid var(--border-primary)' }}>
                                                        {slide.mediaType === 'video' ? (
                                                            <video src={slide.mediaUrl} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                        ) : (
                                                            <img src={slide.mediaUrl} alt={`Mobile slide ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                        )}
                                                    </div>

                                                    <select
                                                        value={slide.mediaType || 'image'}
                                                        onChange={(e) => {
                                                            const newSlides = [...pageConfig.hero.slides];
                                                            newSlides[idx].mediaType = e.target.value;
                                                            setPageConfig(prev => ({ ...prev, hero: { ...prev.hero, slides: newSlides } }));
                                                        }}
                                                        style={{
                                                            padding: '7px 10px',
                                                            borderRadius: 6,
                                                            border: '1px solid var(--border-primary)',
                                                            backgroundColor: 'var(--bg-secondary)',
                                                            color: 'var(--text-primary)',
                                                            fontSize: 12,
                                                            flexShrink: 0
                                                        }}
                                                    >
                                                        <option value="image">Image / GIF</option>
                                                        <option value="video">Video (MP4/WebM)</option>
                                                    </select>

                                                    <input
                                                        type="text"
                                                        placeholder="Mobile Media URL (1200×800 px)"
                                                        value={slide.mediaUrl || ''}
                                                        onChange={(e) => {
                                                            const newSlides = [...pageConfig.hero.slides];
                                                            newSlides[idx].mediaUrl = e.target.value;
                                                            setPageConfig(prev => ({ ...prev, hero: { ...prev.hero, slides: newSlides } }));
                                                        }}
                                                        style={{
                                                            flex: '1 1 200px',
                                                            minWidth: 0,
                                                            padding: '7px 10px',
                                                            borderRadius: 6,
                                                            border: '1px solid var(--border-primary)',
                                                            backgroundColor: 'var(--bg-secondary)',
                                                            color: 'var(--text-primary)',
                                                            fontSize: 12
                                                        }}
                                                    />

                                                    <button
                                                        type="button"
                                                        disabled={uploading}
                                                        onClick={() => {
                                                            setUploadingSlideIdx(idx);
                                                            slideFileInputRef.current?.click();
                                                        }}
                                                        style={{
                                                            padding: '7px 13px',
                                                            borderRadius: 6,
                                                            border: '1px solid var(--exec-accent-border)',
                                                            backgroundColor: 'var(--exec-accent-bg)',
                                                            color: 'var(--exec-accent-text)',
                                                            cursor: uploading ? 'not-allowed' : 'pointer',
                                                            fontSize: 11.5,
                                                            fontWeight: 700,
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: 5,
                                                            flexShrink: 0,
                                                            opacity: uploading ? 0.7 : 1
                                                        }}
                                                    >
                                                        {uploading && uploadingSlideIdx === idx ? (
                                                            <RefreshCw size={12} className="spin" />
                                                        ) : (
                                                            <Upload size={12} />
                                                        )}
                                                        {uploading && uploadingSlideIdx === idx ? 'Compressing...' : 'Upload Mobile'}
                                                    </button>

                                                    {slide.mediaUrl && slide.mediaType !== 'video' && (
                                                        <button
                                                            type="button"
                                                            disabled={Boolean(compressingHeroTarget)}
                                                            onClick={() => handleOptimizeHeroSlide(idx, 'mobile')}
                                                            style={{
                                                                padding: '7px 10px',
                                                                borderRadius: 6,
                                                                border: '1px solid rgba(16,185,129,0.45)',
                                                                backgroundColor: 'rgba(16,185,129,0.1)',
                                                                color: '#10b981',
                                                                cursor: compressingHeroTarget ? 'not-allowed' : 'pointer',
                                                                fontSize: 11.5,
                                                                fontWeight: 700,
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: 4,
                                                                flexShrink: 0
                                                            }}
                                                            title="Compress existing mobile image/GIF into fast WebP"
                                                        >
                                                            {compressingHeroTarget?.idx === idx && compressingHeroTarget?.variant === 'mobile' ? (
                                                                <RefreshCw size={12} className="spin" />
                                                            ) : (
                                                                <Sparkles size={12} />
                                                            )}
                                                            <span>Compress</span>
                                                        </button>
                                                    )}
                                                </div>
                                                {heroCompressionStats[`${idx}-mobile`] && (
                                                    <div style={{ fontSize: 11, fontWeight: 700, color: '#10b981' }}>
                                                        ✓ {heroCompressionStats[`${idx}-mobile`]}
                                                    </div>
                                                )}
                                            </div>

                                            {/* 2. DESKTOP BANNER SECTION */}
                                            <div style={{
                                                padding: 12,
                                                borderRadius: 10,
                                                backgroundColor: 'var(--bg-elevated)',
                                                border: '1px solid rgba(14,165,233,0.32)',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: 8
                                            }}>
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--text-primary)' }}>
                                                        <Monitor size={14} color="var(--exec-accent-muted)" /> Desktop Hero Media (Optional — defaults to Mobile)
                                                    </span>
                                                    <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                                                        1600 × 800 px (2:1) or 1280 × 720 px • No top padding needed
                                                    </span>
                                                </div>

                                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                                    <div style={{
                                                        width: 72,
                                                        height: 38,
                                                        borderRadius: 6,
                                                        backgroundColor: slide.desktopMediaUrl ? '#000' : 'var(--bg-secondary)',
                                                        overflow: 'hidden',
                                                        flexShrink: 0,
                                                        border: '1px solid var(--border-primary)',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        fontSize: 9.5,
                                                        color: 'var(--text-tertiary)',
                                                        textAlign: 'center'
                                                    }}>
                                                        {slide.desktopMediaUrl ? (
                                                            (slide.desktopMediaType || 'image') === 'video' ? (
                                                                <video src={slide.desktopMediaUrl} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                            ) : (
                                                                <img src={slide.desktopMediaUrl} alt={`Desktop slide ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                            )
                                                        ) : (
                                                            <span>Same as Mobile</span>
                                                        )}
                                                    </div>

                                                    <select
                                                        value={slide.desktopMediaType || 'image'}
                                                        onChange={(e) => {
                                                            const newSlides = [...pageConfig.hero.slides];
                                                            newSlides[idx].desktopMediaType = e.target.value;
                                                            setPageConfig(prev => ({ ...prev, hero: { ...prev.hero, slides: newSlides } }));
                                                        }}
                                                        style={{
                                                            padding: '7px 10px',
                                                            borderRadius: 6,
                                                            border: '1px solid var(--border-primary)',
                                                            backgroundColor: 'var(--bg-secondary)',
                                                            color: 'var(--text-primary)',
                                                            fontSize: 12,
                                                            flexShrink: 0
                                                        }}
                                                    >
                                                        <option value="image">Image / GIF</option>
                                                        <option value="video">Video (MP4/WebM)</option>
                                                    </select>

                                                    <input
                                                        type="text"
                                                        placeholder="Desktop Media URL (1600×800 or 1280×720 — leave blank to reuse Mobile)"
                                                        value={slide.desktopMediaUrl || ''}
                                                        onChange={(e) => {
                                                            const newSlides = [...pageConfig.hero.slides];
                                                            newSlides[idx].desktopMediaUrl = e.target.value;
                                                            setPageConfig(prev => ({ ...prev, hero: { ...prev.hero, slides: newSlides } }));
                                                        }}
                                                        style={{
                                                            flex: '1 1 200px',
                                                            minWidth: 0,
                                                            padding: '7px 10px',
                                                            borderRadius: 6,
                                                            border: '1px solid var(--border-primary)',
                                                            backgroundColor: 'var(--bg-secondary)',
                                                            color: 'var(--text-primary)',
                                                            fontSize: 12
                                                        }}
                                                    />

                                                    <button
                                                        type="button"
                                                        disabled={uploading}
                                                        onClick={() => {
                                                            setUploadingDesktopSlideIdx(idx);
                                                            desktopSlideFileInputRef.current?.click();
                                                        }}
                                                        style={{
                                                            padding: '7px 13px',
                                                            borderRadius: 6,
                                                            border: '1px solid var(--exec-accent-border)',
                                                            backgroundColor: 'var(--exec-accent-bg)',
                                                            color: 'var(--exec-accent-text)',
                                                            cursor: uploading ? 'not-allowed' : 'pointer',
                                                            fontSize: 11.5,
                                                            fontWeight: 700,
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: 5,
                                                            flexShrink: 0,
                                                            opacity: uploading ? 0.7 : 1
                                                        }}
                                                    >
                                                        {uploading && uploadingDesktopSlideIdx === idx ? (
                                                            <RefreshCw size={12} className="spin" />
                                                        ) : (
                                                            <Upload size={12} />
                                                        )}
                                                        {uploading && uploadingDesktopSlideIdx === idx ? 'Compressing...' : 'Upload Desktop'}
                                                    </button>

                                                    {slide.desktopMediaUrl && (slide.desktopMediaType || 'image') !== 'video' && (
                                                        <button
                                                            type="button"
                                                            disabled={Boolean(compressingHeroTarget)}
                                                            onClick={() => handleOptimizeHeroSlide(idx, 'desktop')}
                                                            style={{
                                                                padding: '7px 10px',
                                                                borderRadius: 6,
                                                                border: '1px solid rgba(16,185,129,0.45)',
                                                                backgroundColor: 'rgba(16,185,129,0.1)',
                                                                color: '#10b981',
                                                                cursor: compressingHeroTarget ? 'not-allowed' : 'pointer',
                                                                fontSize: 11.5,
                                                                fontWeight: 700,
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: 4,
                                                                flexShrink: 0
                                                            }}
                                                            title="Compress existing desktop image/GIF into fast WebP"
                                                        >
                                                            {compressingHeroTarget?.idx === idx && compressingHeroTarget?.variant === 'desktop' ? (
                                                                <RefreshCw size={12} className="spin" />
                                                            ) : (
                                                                <Sparkles size={12} />
                                                            )}
                                                            <span>Compress</span>
                                                        </button>
                                                    )}

                                                    {slide.desktopMediaUrl && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                const newSlides = [...pageConfig.hero.slides];
                                                                newSlides[idx].desktopMediaUrl = '';
                                                                setPageConfig(prev => ({ ...prev, hero: { ...prev.hero, slides: newSlides } }));
                                                            }}
                                                            style={{
                                                                padding: '7px 10px',
                                                                borderRadius: 6,
                                                                border: '1px solid var(--border-primary)',
                                                                background: 'transparent',
                                                                color: 'var(--text-secondary)',
                                                                fontSize: 11.5,
                                                                cursor: 'pointer'
                                                            }}
                                                        >
                                                            Clear
                                                        </button>
                                                    )}
                                                </div>
                                                {heroCompressionStats[`${idx}-desktop`] && (
                                                    <div style={{ fontSize: 11, fontWeight: 700, color: '#10b981' }}>
                                                        ✓ {heroCompressionStats[`${idx}-desktop`]}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* TAB 2: SERVICES CAROUSEL */}
                    {activeTab === 'services' && (
                        <div className="card" style={{ padding: 24, backgroundColor: 'var(--bg-elevated)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-primary)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                                <div>
                                    <h2 style={{ margin: '0 0 4px 0', fontSize: 'var(--font-size-base)', fontWeight: 800 }}>
                                        Horizontal Services / Issues Carousel
                                    </h2>
                                    <p style={{ margin: 0, fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)' }}>
                                        Displays all active published web services belonging to {activePage.categoryName} on a smooth horizontal swipe track.
                                    </p>
                                </div>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={pageConfig.servicesSection?.enabled !== false}
                                        onChange={(e) => setPageConfig(prev => ({
                                            ...prev,
                                            servicesSection: { ...prev.servicesSection, enabled: e.target.checked }
                                        }))}
                                    />
                                    Section Visible
                                </label>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, marginBottom: 20 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                                        Section Title
                                    </label>
                                    <input
                                        type="text"
                                        value={pageConfig.servicesSection?.title || ''}
                                        onChange={(e) => setPageConfig(prev => ({
                                            ...prev,
                                            servicesSection: { ...prev.servicesSection, title: e.target.value }
                                        }))}
                                        style={{ width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                    />
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                                        Subtitle / Description
                                    </label>
                                    <input
                                        type="text"
                                        value={pageConfig.servicesSection?.subtitle || ''}
                                        onChange={(e) => setPageConfig(prev => ({
                                            ...prev,
                                            servicesSection: { ...prev.servicesSection, subtitle: e.target.value }
                                        }))}
                                        style={{ width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                    />
                                </div>
                            </div>

                            <div style={{ padding: 14, borderRadius: 10, backgroundColor: 'var(--exec-accent-subtle-bg)', border: '1px solid var(--exec-accent-subtle-border)', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                                <strong style={{ color: 'var(--text-primary)' }}>Dynamic Service Loading:</strong> Services are pulled automatically from your <strong>Inventory Tab</strong> where Item Subtype = 'Web' and Category matches '{activePage.categoryName}'. Each card includes price, rating, duration and an <strong>Add</strong> button that links directly to the customer checkout cart.
                            </div>
                        </div>
                    )}

                    {/* TAB 3: SELECT YOUR APPLIANCE TYPE SECTION (NEW) */}
                    {activeTab === 'applianceType' && (
                        <div className="card" style={{ padding: 24, backgroundColor: 'var(--bg-elevated)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-primary)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                                <div>
                                    <h2 style={{ margin: '0 0 4px 0', fontSize: 'var(--font-size-base)', fontWeight: 800 }}>
                                        "Select your appliance type" Section
                                    </h2>
                                    <p style={{ margin: 0, fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)' }}>
                                        Displayed below the service carousel, allowing customers to choose their exact appliance model (e.g. Front Load, Top Load, Split AC, Double Door).
                                    </p>
                                </div>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={pageConfig.applianceType?.enabled !== false}
                                        onChange={(e) => setPageConfig(prev => ({
                                            ...prev,
                                            applianceType: { ...prev.applianceType, enabled: e.target.checked }
                                        }))}
                                    />
                                    Section Visible
                                </label>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, marginBottom: 24 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                                        Section Title
                                    </label>
                                    <input
                                        type="text"
                                        value={pageConfig.applianceType?.title || 'Select your appliance type'}
                                        onChange={(e) => setPageConfig(prev => ({
                                            ...prev,
                                            applianceType: { ...prev.applianceType, title: e.target.value }
                                        }))}
                                        style={{ width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                    />
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                                        Subtitle / Caption
                                    </label>
                                    <input
                                        type="text"
                                        value={pageConfig.applianceType?.subtitle || ''}
                                        onChange={(e) => setPageConfig(prev => ({
                                            ...prev,
                                            applianceType: { ...prev.applianceType, subtitle: e.target.value }
                                        }))}
                                        style={{ width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                    />
                                </div>
                            </div>

                            {/* ══════════════ Subcategories Management ══════════════ */}
                            <div>
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    flexWrap: 'wrap',
                                    gap: 12,
                                    padding: '14px 18px',
                                    borderRadius: 'var(--radius-md)',
                                    backgroundColor: 'var(--bg-secondary)',
                                    border: '1px solid var(--border-primary)',
                                    marginBottom: 20
                                }}>
                                    <div>
                                        <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
                                            <span>Subcategories / Appliance Types</span>
                                            <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 10, backgroundColor: 'var(--exec-accent-soft)', color: 'var(--exec-accent-ink)', border: '1px solid var(--border-primary)', fontWeight: 700 }}>
                                                {(pageConfig.subcategories || []).length} Types
                                            </span>
                                        </div>
                                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                                            Manage subcategories for <strong>{activePage.categoryName}</strong>. Configure up to 3 animated sliding thumbnails, rename, reorder, or add new appliance types.
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setIsAddingSubcategory(prev => !prev)}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            padding: '8px 14px',
                                            borderRadius: 'var(--radius-md)',
                                            backgroundColor: isAddingSubcategory ? 'var(--bg-elevated)' : 'var(--exec-accent-bg)',
                                            color: isAddingSubcategory ? 'var(--text-primary)' : 'var(--exec-accent-text)',
                                            border: isAddingSubcategory ? '1px solid var(--border-primary)' : '1px solid var(--exec-accent-border)',
                                            fontSize: 12,
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                            transition: 'all 0.15s ease'
                                        }}
                                    >
                                        {isAddingSubcategory ? <X size={14} /> : <Plus size={14} />}
                                        {isAddingSubcategory ? 'Cancel' : 'Add Subcategory'}
                                    </button>
                                </div>

                                {/* ── Add Subcategory Form ── */}
                                {isAddingSubcategory && (
                                    <div style={{
                                        padding: 20,
                                        borderRadius: 'var(--radius-lg)',
                                        backgroundColor: 'var(--exec-accent-subtle-bg)',
                                        border: '1.5px solid var(--exec-accent-border)',
                                        marginBottom: 24
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                                            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                                                <Plus size={16} color="var(--exec-accent-muted)" /> Add New Subcategory to {activePage.categoryName}
                                            </h3>
                                            <button
                                                type="button"
                                                onClick={() => setIsAddingSubcategory(false)}
                                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', padding: 4 }}
                                            >
                                                <X size={16} />
                                            </button>
                                        </div>

                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, marginBottom: 16 }}>
                                            <div>
                                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5 }}>
                                                    Subcategory Name *
                                                </label>
                                                <input
                                                    type="text"
                                                    placeholder="e.g. Cassette AC, Double Door, Tower AC"
                                                    value={newSubcatForm.name}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        const autoSlug = val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
                                                        setNewSubcatForm(prev => ({
                                                            ...prev,
                                                            name: val,
                                                            slug: prev.slug === '' || prev.slug === prev.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
                                                                ? autoSlug
                                                                : prev.slug
                                                        }));
                                                    }}
                                                    style={{ width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                                />
                                            </div>

                                            <div>
                                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5 }}>
                                                    Slug (Inventory Subcategory Match) *
                                                </label>
                                                <input
                                                    type="text"
                                                    placeholder="e.g. cassette-ac"
                                                    value={newSubcatForm.slug}
                                                    onChange={(e) => setNewSubcatForm(prev => ({ ...prev, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-_]/g, '') }))}
                                                    style={{ width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)', fontFamily: 'monospace' }}
                                                />
                                                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 3 }}>
                                                    Must match the subcategory in Inventory to tag services.
                                                </div>
                                            </div>

                                            <div style={{ gridColumn: '1 / -1' }}>
                                                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5 }}>
                                                    Short Description / Subtitle
                                                </label>
                                                <input
                                                    type="text"
                                                    placeholder="e.g. Complete chemical wash, fan motor & gas refill"
                                                    value={newSubcatForm.shortDesc}
                                                    onChange={(e) => setNewSubcatForm(prev => ({ ...prev, shortDesc: e.target.value }))}
                                                    style={{ width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                                />
                                            </div>
                                        </div>

                                        {/* Primary Icon / Thumbnail Upload */}
                                        <div style={{ marginBottom: 16 }}>
                                            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5 }}>
                                                Primary Icon / Thumbnail URL
                                            </label>
                                            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                                                <div style={{ width: 48, height: 48, borderRadius: 8, backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
                                                    <img
                                                        src={newSubcatForm.icon || activeCatData?.icon || '/images/services/ac_3d.png'}
                                                        alt="Preview"
                                                        style={{ width: '80%', height: '80%', objectFit: 'contain' }}
                                                    />
                                                </div>
                                                <input
                                                    type="text"
                                                    placeholder="https://... or /images/services/..."
                                                    value={newSubcatForm.icon}
                                                    onChange={(e) => setNewSubcatForm(prev => ({ ...prev, icon: e.target.value }))}
                                                    style={{ flex: 1, padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setSubcatUploadTarget({ subIdx: 'new' });
                                                        if (subcatFileInputRef.current) subcatFileInputRef.current.click();
                                                    }}
                                                    style={{ padding: '8px 14px', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--exec-accent-bg)', color: 'var(--exec-accent-text)', border: '1px solid var(--exec-accent-border)', cursor: 'pointer', fontSize: 12, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}
                                                >
                                                    <Upload size={13} /> Upload Image
                                                </button>
                                            </div>
                                        </div>

                                        {/* Up to 3 Slide Animations */}
                                        <div style={{ padding: 14, borderRadius: 'var(--radius-md)', backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-primary)', marginBottom: 18 }}>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                                                <div>
                                                    <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-primary)' }}>
                                                        Animated 3-Slide Thumbnails (Optional)
                                                    </div>
                                                    <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                                                        Images automatically slide in from top, bottom, left and right like homepage tiles.
                                                    </div>
                                                </div>
                                                {(newSubcatForm.thumbnailSlides || []).length < 3 && (
                                                    <button
                                                        type="button"
                                                        onClick={handleAddSlideToNewSubcat}
                                                        style={{ padding: '5px 10px', borderRadius: 6, backgroundColor: 'var(--exec-accent-bg)', color: 'var(--exec-accent-text)', border: '1px solid var(--exec-accent-border)', fontSize: 11, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                                    >
                                                        <Plus size={11} /> Add Slide ({3 - (newSubcatForm.thumbnailSlides || []).length} left)
                                                    </button>
                                                )}
                                            </div>

                                            {(newSubcatForm.thumbnailSlides || []).length === 0 ? (
                                                <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontStyle: 'italic', padding: '6px 0' }}>
                                                    No extra slides added yet. The primary icon above will be used as the single thumbnail. Click "Add Slide" to enable animated sliding.
                                                </div>
                                            ) : (
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                                    {newSubcatForm.thumbnailSlides.map((slide, sIdx) => (
                                                        <div key={sIdx} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                            <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--exec-accent-ink)', width: 55, flexShrink: 0 }}>
                                                                Slide #{sIdx + 1}
                                                            </span>
                                                            <div style={{ width: 34, height: 34, borderRadius: 6, backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
                                                                <img src={slide.url || newSubcatForm.icon || activeCatData?.icon} alt={`Slide ${sIdx + 1}`} style={{ width: '85%', height: '85%', objectFit: 'contain' }} />
                                                            </div>
                                                            <input
                                                                type="text"
                                                                placeholder="Slide image URL"
                                                                value={slide.url || ''}
                                                                onChange={(e) => handleUpdateSlideInNewSubcat(sIdx, e.target.value)}
                                                                style={{ flex: 1, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 11 }}
                                                            />
                                                            <button
                                                                type="button"
                                                                disabled={uploading}
                                                                onClick={() => {
                                                                    setSubcatUploadTarget({ subIdx: 'new', slideIdx: sIdx });
                                                                    if (subcatFileInputRef.current) subcatFileInputRef.current.click();
                                                                }}
                                                                style={{ padding: '6px 10px', borderRadius: 6, backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)', border: '1px solid var(--border-primary)', cursor: uploading ? 'not-allowed' : 'pointer', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4, opacity: uploading ? 0.7 : 1 }}
                                                            >
                                                                {uploading && subcatUploadTarget?.subIdx === 'new' && subcatUploadTarget?.slideIdx === sIdx ? (
                                                                    <RefreshCw size={11} className="spin" />
                                                                ) : (
                                                                    <Upload size={11} />
                                                                )}
                                                                {uploading && subcatUploadTarget?.subIdx === 'new' && subcatUploadTarget?.slideIdx === sIdx ? 'Uploading...' : 'Upload'}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRemoveSlideFromNewSubcat(sIdx)}
                                                                style={{ padding: '6px', borderRadius: 6, backgroundColor: 'rgba(239,68,68,0.1)', color: '#ef4444', border: 'none', cursor: 'pointer' }}
                                                                title="Remove Slide"
                                                            >
                                                                <Trash2 size={13} />
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                                            <button
                                                type="button"
                                                onClick={() => setIsAddingSubcategory(false)}
                                                style={{ padding: '8px 16px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', backgroundColor: 'transparent', color: 'var(--text-secondary)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleAddSubcategorySubmit}
                                                style={{ padding: '8px 18px', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--exec-accent-bg)', color: 'var(--exec-accent-text)', border: '1px solid var(--exec-accent-border)', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                                            >
                                                <Check size={14} /> Add Subcategory
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* ── Subcategories List ── */}
                                {(!pageConfig.subcategories || pageConfig.subcategories.length === 0) ? (
                                    <div style={{ padding: 32, textAlign: 'center', backgroundColor: 'var(--bg-secondary)', borderRadius: 'var(--radius-lg)', border: '1px dashed var(--border-primary)', color: 'var(--text-secondary)' }}>
                                        <p style={{ margin: '0 0 12px 0', fontSize: 13 }}>No subcategories configured for this category yet.</p>
                                        <button
                                            type="button"
                                            onClick={() => setIsAddingSubcategory(true)}
                                            style={{ padding: '8px 16px', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--exec-accent-bg)', color: 'var(--exec-accent-text)', border: '1px solid var(--exec-accent-border)', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                                        >
                                            <Plus size={14} /> Add First Subcategory
                                        </button>
                                    </div>
                                ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                                        {pageConfig.subcategories.map((sub, idx) => {
                                            const slides = Array.isArray(sub.thumbnailSlides) && sub.thumbnailSlides.length > 0
                                                ? sub.thumbnailSlides
                                                : (sub.icon ? [{ id: '1', url: sub.icon, title: sub.name }] : []);

                                            return (
                                                <div
                                                    key={sub.slug || idx}
                                                    style={{
                                                        padding: 18,
                                                        borderRadius: 'var(--radius-lg)',
                                                        backgroundColor: 'var(--bg-secondary)',
                                                        border: '1px solid var(--border-primary)',
                                                        boxShadow: '0 2px 6px rgba(0,0,0,0.02)'
                                                    }}
                                                >
                                                    {/* Card Top Action Bar */}
                                                    <div style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'space-between',
                                                        flexWrap: 'wrap',
                                                        gap: 10,
                                                        marginBottom: 14,
                                                        paddingBottom: 10,
                                                        borderBottom: '1px solid var(--border-primary)'
                                                    }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                            {/* Reorder Buttons */}
                                                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                                                                <button
                                                                    type="button"
                                                                    disabled={idx === 0}
                                                                    onClick={() => handleMoveSubcategory(idx, -1)}
                                                                    title="Move Up"
                                                                    style={{
                                                                        padding: 4,
                                                                        borderRadius: 4,
                                                                        border: '1px solid var(--border-primary)',
                                                                        backgroundColor: 'var(--bg-elevated)',
                                                                        color: idx === 0 ? 'var(--text-tertiary)' : 'var(--text-primary)',
                                                                        cursor: idx === 0 ? 'not-allowed' : 'pointer'
                                                                    }}
                                                                >
                                                                    <ArrowUp size={12} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    disabled={idx === pageConfig.subcategories.length - 1}
                                                                    onClick={() => handleMoveSubcategory(idx, 1)}
                                                                    title="Move Down"
                                                                    style={{
                                                                        padding: 4,
                                                                        borderRadius: 4,
                                                                        border: '1px solid var(--border-primary)',
                                                                        backgroundColor: 'var(--bg-elevated)',
                                                                        color: idx === pageConfig.subcategories.length - 1 ? 'var(--text-tertiary)' : 'var(--text-primary)',
                                                                        cursor: idx === pageConfig.subcategories.length - 1 ? 'not-allowed' : 'pointer'
                                                                    }}
                                                                >
                                                                    <ArrowDown size={12} />
                                                                </button>
                                                            </div>

                                                            <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 6px', borderRadius: 4, backgroundColor: 'var(--bg-elevated)', color: 'var(--text-tertiary)' }}>
                                                                #{idx + 1}
                                                            </span>

                                                            <strong style={{ fontSize: 14, color: 'var(--text-primary)' }}>
                                                                {sub.name || 'Untitled Subcategory'}
                                                            </strong>

                                                            <span style={{
                                                                fontSize: 11,
                                                                fontFamily: 'monospace',
                                                                padding: '2px 8px',
                                                                borderRadius: 6,
                                                                backgroundColor: 'var(--exec-accent-soft)',
                                                                color: 'var(--text-secondary)',
                                                                fontWeight: 700
                                                            }}>
                                                                /{sub.slug}
                                                            </span>
                                                        </div>

                                                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, cursor: 'pointer', fontWeight: 600 }}>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={sub.enabled !== false}
                                                                    onChange={(e) => handleUpdateSubcategory(idx, 'enabled', e.target.checked)}
                                                                />
                                                                Visible
                                                            </label>

                                                            <button
                                                                type="button"
                                                                onClick={() => handleDeleteSubcategory(idx)}
                                                                style={{
                                                                    padding: '4px 10px',
                                                                    borderRadius: 6,
                                                                    border: '1px solid rgba(239, 68, 68, 0.3)',
                                                                    backgroundColor: 'rgba(239, 68, 68, 0.08)',
                                                                    color: '#ef4444',
                                                                    fontSize: 11,
                                                                    fontWeight: 600,
                                                                    cursor: 'pointer',
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: 4
                                                                }}
                                                                title="Delete Subcategory"
                                                            >
                                                                <Trash2 size={12} /> Delete
                                                            </button>
                                                        </div>
                                                    </div>

                                                    {/* Card Body Grid (Left: Details, Right: Thumbnails & 3-Slide Manager) */}
                                                    <div style={{
                                                        display: 'grid',
                                                        gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                                                        gap: 20
                                                    }}>
                                                        {/* Left: Info Inputs */}
                                                        <div>
                                                            <div style={{ marginBottom: 12 }}>
                                                                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 4 }}>
                                                                    Subcategory Name *
                                                                </label>
                                                                <input
                                                                    type="text"
                                                                    value={sub.name || ''}
                                                                    onChange={(e) => handleUpdateSubcategory(idx, 'name', e.target.value)}
                                                                    style={{ width: '100%', padding: '7px 10px', borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 13 }}
                                                                />
                                                            </div>

                                                            <div style={{ marginBottom: 12 }}>
                                                                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 4 }}>
                                                                    Subcategory Slug (Inventory Match) *
                                                                </label>
                                                                <input
                                                                    type="text"
                                                                    value={sub.slug || ''}
                                                                    onChange={(e) => handleUpdateSubcategory(idx, 'slug', e.target.value.toLowerCase().replace(/[^a-z0-9-_]/g, ''))}
                                                                    style={{ width: '100%', padding: '7px 10px', borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12, fontFamily: 'monospace' }}
                                                                />
                                                            </div>

                                                            <div>
                                                                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 4 }}>
                                                                    Short Description / Subtitle
                                                                </label>
                                                                <input
                                                                    type="text"
                                                                    value={sub.shortDesc || ''}
                                                                    placeholder="e.g. Foam-jet deep cleaning, cooling fix & genuine parts"
                                                                    onChange={(e) => handleUpdateSubcategory(idx, 'shortDesc', e.target.value)}
                                                                    style={{ width: '100%', padding: '7px 10px', borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12 }}
                                                                />
                                                            </div>

                                                            <div style={{
                                                                marginTop: 14,
                                                                padding: '8px 12px',
                                                                borderRadius: 6,
                                                                backgroundColor: 'var(--bg-elevated)',
                                                                border: '1px solid var(--border-primary)',
                                                                fontSize: 11,
                                                                color: 'var(--text-secondary)',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                gap: 6
                                                            }}>
                                                                <Info size={13} color="var(--exec-accent-muted)" style={{ flexShrink: 0 }} />
                                                                <span>
                                                                    Services created in <strong>Inventory</strong> with Subcategory <strong>"{sub.slug}"</strong> automatically filter under this card on the website.
                                                                </span>
                                                            </div>
                                                        </div>

                                                        {/* Right: Thumbnails & 3-Slide Animated Images */}
                                                        <div style={{
                                                            padding: 14,
                                                            borderRadius: 8,
                                                            backgroundColor: 'var(--bg-elevated)',
                                                            border: '1px solid var(--border-primary)'
                                                        }}>
                                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                                                                <div>
                                                                    <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                                                                        <ImageIcon size={14} color="var(--exec-accent-muted)" />
                                                                        <span>Thumbnails & 3-Slide Animation</span>
                                                                    </div>
                                                                    <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                                                                        Slides in from top, bottom, left & right
                                                                    </div>
                                                                </div>

                                                                {slides.length < 3 && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleAddSlideToSubcategory(idx)}
                                                                        style={{
                                                                            padding: '4px 10px',
                                                                            borderRadius: 6,
                                                                            backgroundColor: 'var(--exec-accent-bg)',
                                                                            color: 'var(--exec-accent-text)',
                                                                            border: '1px solid var(--exec-accent-border)',
                                                                            fontSize: 11,
                                                                            fontWeight: 700,
                                                                            cursor: 'pointer',
                                                                            display: 'inline-flex',
                                                                            alignItems: 'center',
                                                                            gap: 4
                                                                        }}
                                                                    >
                                                                        <Plus size={11} /> Add Slide ({3 - slides.length} left)
                                                                    </button>
                                                                )}
                                                            </div>

                                                            {/* Animated Preview + Slides List */}
                                                            <div className="ecom-v2-tile-slide-row">
                                                                {/* Animated Live Preview Box */}
                                                                <div style={{
                                                                    width: 84,
                                                                    height: 84,
                                                                    borderRadius: 12,
                                                                    backgroundColor: slides.length > 0 ? 'transparent' : (activeCatData?.accent || '#f8fafc'),
                                                                    border: '1px solid var(--border-primary)',
                                                                    display: 'flex',
                                                                    flexDirection: 'column',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'center',
                                                                    overflow: 'hidden',
                                                                    flexShrink: 0,
                                                                    position: 'relative',
                                                                    padding: slides.length > 0 ? 0 : 4
                                                                }}>
                                                                    {slides.length > 0 ? (
                                                                        <SlidingThumbnail
                                                                            slides={slides}
                                                                            fallbackUrl={sub.icon || activeCatData?.icon || '/images/services/ac_3d.png'}
                                                                            alt={sub.name}
                                                                            interval={2500}
                                                                            width="100%"
                                                                            height="100%"
                                                                            aspectRatio="auto"
                                                                            objectFit="cover"
                                                                        />
                                                                    ) : (
                                                                        <img
                                                                            src={sub.icon || activeCatData?.icon || '/images/services/ac_3d.png'}
                                                                            alt={sub.name}
                                                                            style={{ width: '90%', height: '90%', objectFit: 'contain' }}
                                                                        />
                                                                    )}
                                                                </div>

                                                                {/* Slides Inputs */}
                                                                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                                                                    {slides.map((slide, sIdx) => (
                                                                        <div key={sIdx} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                                                            <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--exec-accent-ink)', width: 48, flexShrink: 0 }}>
                                                                                #{sIdx + 1}
                                                                            </span>
                                                                            <input
                                                                                type="text"
                                                                                value={slide.url || ''}
                                                                                onChange={(e) => handleUpdateSubcategorySlide(idx, sIdx, e.target.value)}
                                                                                placeholder="Slide image URL"
                                                                                style={{
                                                                                    flex: 1,
                                                                                    minWidth: 0,
                                                                                    padding: '5px 8px',
                                                                                    borderRadius: 6,
                                                                                    border: '1px solid var(--border-primary)',
                                                                                    backgroundColor: 'var(--bg-secondary)',
                                                                                    color: 'var(--text-primary)',
                                                                                    fontSize: 11
                                                                                }}
                                                                            />
                                                                            <button
                                                                                type="button"
                                                                                disabled={uploading}
                                                                                onClick={() => {
                                                                                    setSubcatUploadTarget({ subIdx: idx, slideIdx: sIdx });
                                                                                    if (subcatFileInputRef.current) subcatFileInputRef.current.click();
                                                                                }}
                                                                                style={{
                                                                                    padding: '5px 8px',
                                                                                    borderRadius: 6,
                                                                                    backgroundColor: 'var(--bg-secondary)',
                                                                                    color: uploading && subcatUploadTarget?.subIdx === idx && subcatUploadTarget?.slideIdx === sIdx ? 'var(--exec-accent-ink)' : 'var(--text-secondary)',
                                                                                    border: '1px solid var(--border-primary)',
                                                                                    fontSize: 11,
                                                                                    cursor: uploading ? 'not-allowed' : 'pointer',
                                                                                    display: 'inline-flex',
                                                                                    alignItems: 'center',
                                                                                    gap: 4,
                                                                                    opacity: uploading ? 0.7 : 1
                                                                                }}
                                                                                title={uploading && subcatUploadTarget?.subIdx === idx && subcatUploadTarget?.slideIdx === sIdx ? 'Uploading...' : 'Upload Image'}
                                                                            >
                                                                                {uploading && subcatUploadTarget?.subIdx === idx && subcatUploadTarget?.slideIdx === sIdx ? (
                                                                                    <RefreshCw size={11} className="spin" />
                                                                                ) : (
                                                                                    <Upload size={11} />
                                                                                )}
                                                                            </button>
                                                                            {slides.length > 1 && (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => handleRemoveSlideFromSubcategory(idx, sIdx)}
                                                                                    style={{
                                                                                        padding: '5px',
                                                                                        borderRadius: 6,
                                                                                        backgroundColor: 'rgba(239,68,68,0.1)',
                                                                                        color: '#ef4444',
                                                                                        border: 'none',
                                                                                        cursor: 'pointer'
                                                                                    }}
                                                                                    title="Delete Slide"
                                                                                >
                                                                                    <Trash2 size={11} />
                                                                                </button>
                                                                            )}
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* TAB 4: PAGE SECTIONS (CUSTOM BANNERS / VIDEOS / CAROUSELS + BLOCK ORDERING) */}
                    {activeTab === 'sections' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                            {/* Category Page Flow & Structured Blocks Control */}
                            <div style={{
                                padding: 18,
                                borderRadius: 14,
                                backgroundColor: 'var(--bg-elevated)',
                                border: '1px solid var(--border-primary)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 12
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                                    <div>
                                        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 7 }}>
                                            <Layout size={16} color="var(--exec-accent-muted)" />
                                            <span>Modular Sections &amp; Display Sequence</span>
                                        </h2>
                                        <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                                            Enable, configure, and reorder optional trust blocks shown below the booking grid on <code>/services/{activePage.categorySlug}</code>.
                                        </p>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    {sanitizeCategoryBlockOrder(pageConfig.blockOrder).map((blockKey, bIdx, arr) => {
                                        const meta = MODULAR_BLOCK_META[blockKey];
                                        if (!meta) return null;

                                        const moveBlock = (toIdx) => {
                                            if (toIdx < 0 || toIdx >= arr.length) return;
                                            const next = [...arr];
                                            const [moved] = next.splice(bIdx, 1);
                                            next.splice(toIdx, 0, moved);
                                            setPageConfig(prev => ({ ...prev, blockOrder: next }));
                                        };

                                        const isBlockEnabled =
                                            blockKey === 'sections' ? (pageConfig.sections || []).some(s => s && s.enabled !== false)
                                            : blockKey === 'whyChooseUs' ? pageConfig.whyChooseUs?.enabled === true
                                            : blockKey === 'process' ? pageConfig.process?.showOnCategory === true
                                            : blockKey === 'coverPromise' ? pageConfig.coverPromise?.showOnCategory === true
                                            : blockKey === 'trustedReviews' ? pageConfig.trustedReviews?.enabled === true
                                            : blockKey === 'servingAreas' ? pageConfig.servingAreas?.enabled === true
                                            : blockKey === 'faqs' ? pageConfig.faqs?.enabled === true
                                            : false;

                                        const toggleBlock = (checked) => {
                                            setPageConfig(prev => {
                                                if (blockKey === 'whyChooseUs') return { ...prev, whyChooseUs: { ...(prev.whyChooseUs || {}), enabled: checked } };
                                                if (blockKey === 'process') return { ...prev, process: { ...(prev.process || {}), showOnCategory: checked } };
                                                if (blockKey === 'coverPromise') return { ...prev, coverPromise: { ...(prev.coverPromise || {}), showOnCategory: checked } };
                                                if (blockKey === 'trustedReviews') return { ...prev, trustedReviews: { ...(prev.trustedReviews || {}), enabled: checked } };
                                                if (blockKey === 'servingAreas') return { ...prev, servingAreas: { ...(prev.servingAreas || {}), enabled: checked } };
                                                if (blockKey === 'faqs') return { ...prev, faqs: { ...(prev.faqs || {}), enabled: checked } };
                                                return prev;
                                            });
                                        };

                                        return (
                                            <div
                                                key={blockKey}
                                                style={{
                                                    padding: '11px 14px',
                                                    borderRadius: 10,
                                                    border: isBlockEnabled ? '1px solid var(--exec-accent-border)' : '1px solid var(--border-primary)',
                                                    backgroundColor: isBlockEnabled ? 'var(--exec-accent-subtle-bg)' : 'var(--bg-primary)',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: 8
                                                }}
                                            >
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                                                    <div style={{ minWidth: 0, flex: '1 1 240px' }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                                            <span style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--text-secondary)', padding: '2px 7px', borderRadius: 4, backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-primary)' }}>
                                                                #{bIdx + 1}
                                                            </span>
                                                            <strong style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                                                                {meta.label}
                                                            </strong>
                                                            <span style={{
                                                                fontSize: 10,
                                                                fontWeight: 700,
                                                                padding: '2px 7px',
                                                                borderRadius: 999,
                                                                backgroundColor: isBlockEnabled ? 'rgba(16,185,129,0.14)' : 'var(--bg-elevated)',
                                                                color: isBlockEnabled ? '#10b981' : 'var(--text-tertiary)'
                                                            }}>
                                                                {blockKey === 'sections'
                                                                    ? `${(pageConfig.sections || []).length} Added`
                                                                    : (isBlockEnabled ? 'Visible' : 'Hidden')}
                                                            </span>
                                                        </div>
                                                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                                                            {meta.desc}
                                                        </div>
                                                    </div>

                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                                        {blockKey !== 'sections' && (
                                                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, cursor: 'pointer', color: isBlockEnabled ? '#10b981' : 'var(--text-secondary)' }}>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={isBlockEnabled}
                                                                    onChange={(e) => toggleBlock(e.target.checked)}
                                                                    style={{ accentColor: '#10b981', width: 15, height: 15 }}
                                                                />
                                                                <span>{isBlockEnabled ? 'On' : 'Off'}</span>
                                                            </label>
                                                        )}

                                                        {meta.targetTab && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setActiveTab(meta.targetTab)}
                                                                style={{
                                                                    padding: '5px 10px',
                                                                    borderRadius: 7,
                                                                    border: '1px solid var(--border-primary)',
                                                                    backgroundColor: 'var(--bg-elevated)',
                                                                    color: 'var(--text-primary)',
                                                                    fontSize: 11.5,
                                                                    fontWeight: 600,
                                                                    cursor: 'pointer'
                                                                }}
                                                            >
                                                                Configure &rarr;
                                                            </button>
                                                        )}

                                                        <button
                                                            type="button"
                                                            title="Move section up"
                                                            disabled={bIdx === 0}
                                                            onClick={() => moveBlock(bIdx - 1)}
                                                            style={{ padding: 5, borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', cursor: bIdx === 0 ? 'not-allowed' : 'pointer', opacity: bIdx === 0 ? 0.4 : 1 }}
                                                        >
                                                            <ArrowUp size={12} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            title="Move section down"
                                                            disabled={bIdx === arr.length - 1}
                                                            onClick={() => moveBlock(bIdx + 1)}
                                                            style={{ padding: 5, borderRadius: 6, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', cursor: bIdx === arr.length - 1 ? 'not-allowed' : 'pointer', opacity: bIdx === arr.length - 1 ? 0.4 : 1 }}
                                                        >
                                                            <ArrowDown size={12} />
                                                        </button>
                                                    </div>
                                                </div>

                                                {/* Inline template selector for Our Process */}
                                                {blockKey === 'process' && isBlockEnabled && (
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', paddingTop: 8, borderTop: '1px solid var(--border-primary)' }}>
                                                        <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                                                            Process Template:
                                                        </span>
                                                        <select
                                                            value={pageConfig.process?.templateId || ''}
                                                            onChange={(e) => setPageConfig(prev => ({
                                                                ...prev,
                                                                process: { ...(prev.process || {}), templateId: e.target.value, enabled: true, showOnCategory: true }
                                                            }))}
                                                            style={{ padding: '5px 10px', borderRadius: 7, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12 }}
                                                        >
                                                            {loadingProcessTemplates && <option value="">Loading templates...</option>}
                                                            {processTemplates.map(t => (
                                                                <option key={t.id} value={t.id}>{t.name || t.title}</option>
                                                            ))}
                                                        </select>
                                                        {onOpenProcessTemplates && (
                                                            <button
                                                                type="button"
                                                                onClick={onOpenProcessTemplates}
                                                                style={{ padding: '5px 10px', borderRadius: 7, border: '1px solid var(--border-primary)', backgroundColor: 'transparent', color: 'var(--text-secondary)', fontSize: 11.5, fontWeight: 600, cursor: 'pointer' }}
                                                            >
                                                                Edit Process Templates
                                                            </button>
                                                        )}
                                                    </div>
                                                )}

                                                {/* Inline editor for Sorted Cover Promise */}
                                                {blockKey === 'coverPromise' && isBlockEnabled && (
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 8, borderTop: '1px solid var(--border-primary)' }}>
                                                        <div className="ecom-v2-form-grid-2col">
                                                            <input
                                                                type="text"
                                                                value={pageConfig.coverPromise?.title || ''}
                                                                onChange={(e) => setPageConfig(prev => ({ ...prev, coverPromise: { ...(prev.coverPromise || {}), title: e.target.value, showOnCategory: true } }))}
                                                                placeholder="Promise Heading (e.g. Sorted Cover Promise)"
                                                                style={{ padding: '6px 10px', borderRadius: 7, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12 }}
                                                            />
                                                            <input
                                                                type="text"
                                                                value={pageConfig.coverPromise?.badge || ''}
                                                                onChange={(e) => setPageConfig(prev => ({ ...prev, coverPromise: { ...(prev.coverPromise || {}), badge: e.target.value, showOnCategory: true } }))}
                                                                placeholder="Badge (e.g. sorted cover)"
                                                                style={{ padding: '6px 10px', borderRadius: 7, border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12 }}
                                                            />
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Custom Content Sections Builder (Images, GIFs, Videos, Carousels) */}
                            <EcomV2HomepageSectionsBuilder
                                sections={pageConfig.sections || []}
                                onChange={(nextSections) => setPageConfig(prev => ({ ...prev, sections: nextSections }))}
                                entityLabel={`${activePage.categoryName}`}
                                basePath={activePageLiveUrl}
                                defaultCategorySlug={activeSectionDefaultSlug}
                                emptyDescription={`Add custom Image / GIF Banners, Video Showcases, or Service Carousels tailored for ${activePage.categoryName}. They appear on ${activePageLiveUrl} directly below the main booking grid.`}
                            />
                        </div>
                    )}

                    {/* TAB 5: WHY CHOOSE US */}
                    {activeTab === 'whyChooseUs' && (
                        <EcomV2CategoryWhyChooseUsTab
                            whyChooseUs={pageConfig.whyChooseUs}
                            onChange={(nextWcu) => setPageConfig(prev => ({ ...prev, whyChooseUs: nextWcu }))}
                            categoryName={activePage.categoryName}
                            basePath={activePageLiveUrl}
                        />
                    )}

                    {/* TAB 6: FAQS */}
                    {activeTab === 'faqs' && (
                        <EcomV2HomepageFaqsTab
                            homepageFaqs={pageConfig.faqs}
                            onChange={(nextFaqs) => setPageConfig(prev => ({ ...prev, faqs: nextFaqs }))}
                            entityLabel={`${activePage.categoryName}`}
                            basePath={activePageLiveUrl}
                            strictOptIn={true}
                            descriptionText={`Displayed on ${activePageLiveUrl} in your configured section order with Google FAQPage SEO schema.`}
                        />
                    )}

                    {/* TAB 7: REVIEWS & SERVICE AREAS */}
                    {activeTab === 'reviews' && (
                        <EcomV2HomepageReviewsSeoTab
                            trustedReviews={pageConfig.trustedReviews}
                            onChangeTrustedReviews={(nextRev) => setPageConfig(prev => ({ ...prev, trustedReviews: nextRev }))}
                            servingAreas={pageConfig.servingAreas}
                            onChangeServingAreas={(nextAreas) => setPageConfig(prev => ({ ...prev, servingAreas: nextAreas }))}
                            entityLabel={`${activePage.categoryName}`}
                            basePath={activePageLiveUrl}
                            strictOptIn={true}
                        />
                    )}

                    {/* TAB 8: RATE CARD */}
                    {activeTab === 'rateCard' && (
                        <EcomV2RateCardEditor
                            categorySlug={activePage?.categorySlug}
                            categoryName={activePage?.categoryName}
                            rateCard={pageConfig?.rateCard}
                            onChange={(nextRateCard) => setPageConfig(prev => ({ ...prev, rateCard: nextRateCard }))}
                            onSave={handleSaveConfig}
                            saving={saving}
                        />
                    )}
                </div>
            )}

            {/* Hidden Slide File Inputs (Mobile & Desktop) */}
            <input
                ref={slideFileInputRef}
                type="file"
                accept="image/*,video/*"
                style={{ display: 'none' }}
                onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file && uploadingSlideIdx !== null) {
                        await handleHeroSlideFileUpload(file, uploadingSlideIdx, 'mobile');
                    }
                    e.target.value = '';
                }}
            />
            <input
                ref={desktopSlideFileInputRef}
                type="file"
                accept="image/*,video/*"
                style={{ display: 'none' }}
                onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file && uploadingDesktopSlideIdx !== null) {
                        await handleHeroSlideFileUpload(file, uploadingDesktopSlideIdx, 'desktop');
                    }
                    e.target.value = '';
                }}
            />
            {/* Hidden Subcategory Thumbnail & Slide File Input */}
            <input
                ref={subcatFileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                style={{ display: 'none' }}
                onChange={handleSubcatImageSelect}
            />
        </div>
    );
}
