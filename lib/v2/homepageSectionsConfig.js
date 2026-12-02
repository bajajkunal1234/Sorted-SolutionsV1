export const HOMEPAGE_SECTION_TYPES = [
    {
        id: 'horizontal_carousel',
        label: 'Horizontal Carousel',
        shortLabel: 'Horizontal Carousel',
        desc: 'Swipeable row or 3D showcase of services & media cards. Add as many as needed.'
    },
    {
        id: 'vertical_carousel',
        label: 'Vertical Carousel',
        shortLabel: 'Vertical Carousel',
        desc: 'Vertical reels-style snap stack, interactive deck, or vertical showcase feed.'
    },
    {
        id: 'media_banner',
        label: 'Image / GIF Banner',
        shortLabel: 'Image / GIF Banner',
        desc: 'Static image or animated GIF banner with optional title, description & CTA.'
    },
    {
        id: 'video_banner',
        label: 'Video Showcase',
        shortLabel: 'Video Section',
        desc: 'Autoplay reel, widescreen cinema video, or split video showcase with CTA.'
    }
];

export const SECTION_THEMES = [
    { id: 'light', label: 'Clean White', bg: '#ffffff', text: '#0f172a' },
    { id: 'soft', label: 'Soft Slate', bg: '#f6f7fb', text: '#0f172a' },
    { id: 'dark', label: 'Cinema Dark', bg: '#0f172a', text: '#ffffff' },
    { id: 'violet', label: 'Sorted Violet', bg: '#23144d', text: '#ffffff' }
];

export const HORIZONTAL_LAYOUTS = [
    {
        id: 'uc_snap_row',
        name: 'Classic Service Strip',
        badge: 'Popular',
        desc: 'Clean Urban Company style horizontal cards with thumbnail, price & +ADD button.',
        ratio: '1:1 Square or 4:3',
        pixels: '800 × 800 px (or 800 × 600 px)',
        maxSize: 'Image/GIF: 8 MB • Video: 15 MB'
    },
    {
        id: 'peek_center',
        name: 'Glide Peek Center Focus',
        badge: 'Ref #1',
        desc: 'Large centered active card with left & right neighbor cards peeking on the edges + dots.',
        ratio: '16:10 or 4:3 Landscape',
        pixels: '1000 × 640 px (or 960 × 720 px)',
        maxSize: 'Image/GIF: 8 MB • Video: 15 MB'
    },
    {
        id: 'spotlight_wide',
        name: 'Spotlight Wide + Side Cards',
        badge: 'Ref #2',
        desc: 'Expanded wide center spotlight card with bottom gradient title/description flanked by compact side cards.',
        ratio: '16:10 Center / 3:4 Sides',
        pixels: '1000 × 680 px (works cleanly for all)',
        maxSize: 'Image/GIF: 8 MB • Video: 15 MB'
    },
    {
        id: 'layered_pyramid',
        name: 'Layered Depth Pyramid',
        badge: 'Ref #3',
        desc: 'Symmetrical overlapping stepped cards where the active center card pops forward.',
        ratio: '3:4 Portrait or 4:5',
        pixels: '750 × 1000 px (or 800 × 1000 px)',
        maxSize: 'Image/GIF: 8 MB • Video: 15 MB'
    },
    {
        id: 'curved_arc',
        name: '3D Curved Panoramic Arc',
        badge: 'Ref #4',
        desc: 'Perspective-angled panoramic gallery arranged along a gentle 3D horizontal curve.',
        ratio: '4:5 or 1:1 Square',
        pixels: '800 × 1000 px (or 800 × 800 px)',
        maxSize: 'Image/GIF: 8 MB • Video: 15 MB'
    },
    {
        id: 'coverflow_deck',
        name: 'Coverflow Framed Deck',
        badge: 'Ref #5',
        desc: 'Framed focal card with fanned receding cards tucked behind on both left & right + arrows.',
        ratio: '4:3 Landscape',
        pixels: '960 × 720 px (with clean margins)',
        maxSize: 'Image/GIF: 8 MB • Video: 15 MB'
    },
    {
        id: 'diagonal_cascade',
        name: 'Diagonal Cascade Escalator',
        badge: 'Ref #6',
        desc: 'Staggered diagonal step-down card sequence with floating pill tags & quick action.',
        ratio: '3:4 Portrait',
        pixels: '750 × 1000 px',
        maxSize: 'Image/GIF: 8 MB • Video: 15 MB'
    },
    {
        id: 'poster_cards',
        name: 'Editorial Poster Cards',
        badge: 'Rich Visual',
        desc: 'Tall full-bleed portrait cards with bottom gradient overlay, badge, price & quick book.',
        ratio: '3:4 Portrait',
        pixels: '750 × 1000 px',
        maxSize: 'Image/GIF: 8 MB • Video: 15 MB'
    },
    {
        id: 'grid_2row',
        name: '2-Row Compact Shelf',
        badge: 'Dense Catalog',
        desc: 'Two-row horizontal scrollable grid ideal for showcasing 6–12 services compactly.',
        ratio: '1:1 Square',
        pixels: '600 × 600 px',
        maxSize: 'Image/GIF: 8 MB • Video: 15 MB'
    },
    {
        id: 'spotlight_split',
        name: 'Feature Card + Scroll Row',
        badge: 'Promo + Cards',
        desc: 'Highlighted intro card (or section banner) paired with horizontally scrolling service cards.',
        ratio: '4:3 or 1:1 Square',
        pixels: '800 × 600 px / 800 × 800 px',
        maxSize: 'Image/GIF: 8 MB • Video: 15 MB'
    }
];

export const VERTICAL_LAYOUTS = [
    {
        id: 'vertical_reels_peek',
        name: 'Vertical Reels Snap Stack',
        badge: 'Ref #7',
        desc: 'Tall vertical snap viewport with the active card centered and prev/next cards peeking top & bottom.',
        ratio: '9:16 Vertical or 4:5',
        pixels: '720 × 1280 px (or 800 × 1000 px)',
        maxSize: 'Image/GIF: 8 MB • Video: 15 MB'
    },
    {
        id: 'vertical_story_split',
        name: 'Vertical Media + Service Split',
        badge: 'Detailed',
        desc: 'Vertical showcase rows pairing tall card media alongside full highlights, pricing & +ADD.',
        ratio: '4:3 or 1:1 Square',
        pixels: '800 × 600 px (or 800 × 800 px)',
        maxSize: 'Image/GIF: 8 MB • Video: 15 MB'
    },
    {
        id: 'vertical_stacked_deck',
        name: 'Vertical Overlapping Deck',
        badge: 'Interactive',
        desc: 'Stacked 3D vertical deck with depth shadow and up/down step controls.',
        ratio: '16:10 or 4:3',
        pixels: '1000 × 650 px',
        maxSize: 'Image/GIF: 8 MB • Video: 15 MB'
    },
    {
        id: 'vertical_accordion_list',
        name: 'Interactive Spotlight List',
        badge: 'Compact',
        desc: 'Vertical list where clicking a service smoothly expands its rich media preview & booking CTA.',
        ratio: '16:9 or 4:3',
        pixels: '960 × 540 px (or 800 × 600 px)',
        maxSize: 'Image/GIF: 8 MB • Video: 15 MB'
    },
    {
        id: 'vertical_feed_cards',
        name: 'Full-Width Vertical Feed',
        badge: 'Editorial',
        desc: 'Clean vertical column of full-width visual cards with service pricing & quick add.',
        ratio: '16:9 Wide',
        pixels: '1200 × 675 px',
        maxSize: 'Image/GIF: 8 MB • Video: 15 MB'
    }
];

export const MEDIA_BANNER_LAYOUTS = [
    {
        id: 'contained_rounded',
        name: 'Contained Rounded Banner',
        badge: 'Classic',
        desc: 'Clean rounded banner card aligned to the page container.',
        ratio: '21:9 or 2:1 Wide',
        pixels: '1280 × 540 px (or 1200 × 600 px)',
        maxSize: 'PNG/WebP/JPG/GIF: Max 8 MB'
    },
    {
        id: 'full_bleed',
        name: 'Full-Bleed Edge-to-Edge',
        badge: 'Impact',
        desc: 'Edge-to-edge full-width banner spanning the entire screen width.',
        ratio: '21:9 Ultra-Wide or 16:9',
        pixels: '1440 × 600 px (Mobile safe 1200 × 600 px)',
        maxSize: 'PNG/WebP/JPG/GIF: Max 8 MB'
    },
    {
        id: 'split_left_media',
        name: 'Split Card (Media Left)',
        badge: '2-Column',
        desc: 'Image/GIF on the left with Title, Description box & CTA button on the right.',
        ratio: '4:3 or 1:1 Square',
        pixels: '800 × 600 px (or 800 × 800 px)',
        maxSize: 'PNG/WebP/JPG/GIF: Max 8 MB'
    },
    {
        id: 'split_right_media',
        name: 'Split Card (Media Right)',
        badge: '2-Column',
        desc: 'Title, Description box & CTA button on the left with Image/GIF on the right.',
        ratio: '4:3 or 1:1 Square',
        pixels: '800 × 600 px (or 800 × 800 px)',
        maxSize: 'PNG/WebP/JPG/GIF: Max 8 MB'
    },
    {
        id: 'overlay_card',
        name: 'Banner with Overlay Text & CTA',
        badge: 'Hero Style',
        desc: 'Full visual backdrop with scrim and floating Title, Description & CTA inside.',
        ratio: '16:9 or 2:1 Wide',
        pixels: '1280 × 640 px (keep center/left readable)',
        maxSize: 'PNG/WebP/JPG/GIF: Max 8 MB'
    }
];

export const VIDEO_BANNER_LAYOUTS = [
    {
        id: 'cinema_wide',
        name: 'Contained 16:9 Cinema Player',
        badge: 'Standard',
        desc: 'Rounded 16:9 widescreen video player inside the page container.',
        ratio: '16:9 Widescreen',
        pixels: '1280 × 720 px or 1920 × 1080 px',
        maxSize: 'MP4 (H.264) / WebM: Max 15 MB'
    },
    {
        id: 'full_bleed_video',
        name: 'Full-Bleed Autoplay Video',
        badge: 'Immersive',
        desc: 'Edge-to-edge looping ambient or promo video strip with optional overlay CTA.',
        ratio: '16:9 or 21:9',
        pixels: '1280 × 720 px or 1440 × 620 px',
        maxSize: 'MP4 (H.264) / WebM: Max 15 MB (muted for autoplay)'
    },
    {
        id: 'vertical_reel_9_16',
        name: '9:16 Vertical Reel Showcase',
        badge: 'Shorts / Reels',
        desc: 'Portrait 9:16 video reel centered (with side Title, Description & CTA on desktop).',
        ratio: '9:16 Portrait',
        pixels: '720 × 1280 px or 1080 × 1920 px',
        maxSize: 'MP4 (H.264) / WebM: Max 15 MB'
    },
    {
        id: 'split_video_showcase',
        name: 'Split Video + Details Card',
        badge: '2-Column',
        desc: 'Video player alongside Title, Description box & prominent CTA button.',
        ratio: '16:9 or 4:5',
        pixels: '1280 × 720 px (or 800 × 1000 px)',
        maxSize: 'MP4 (H.264) / WebM: Max 15 MB'
    }
];

export function getLayoutsForType(type) {
    switch (type) {
        case 'vertical_carousel':
            return VERTICAL_LAYOUTS;
        case 'media_banner':
            return MEDIA_BANNER_LAYOUTS;
        case 'video_banner':
            return VIDEO_BANNER_LAYOUTS;
        case 'horizontal_carousel':
        default:
            return HORIZONTAL_LAYOUTS;
    }
}

export function getLayoutMeta(type, layoutId) {
    const list = getLayoutsForType(type);
    return list.find(l => l.id === layoutId) || list[0];
}

export function slugifyHomepageSection(value) {
    return String(value || '')
        .toLowerCase()
        .replace(/&/g, ' and ')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .replace(/-{2,}/g, '-');
}

export function resolveSectionSlug(section, idx = 0) {
    if (!section) return `section-${idx + 1}`;
    const custom = slugifyHomepageSection(section.slug);
    if (custom) return custom;
    const fromTitle = slugifyHomepageSection(section.title);
    if (fromTitle) return fromTitle;
    const fromId = slugifyHomepageSection(section.id);
    return fromId || `section-${idx + 1}`;
}

export function buildHomepageSectionSitelinkPath(section, idx = 0) {
    const slug = resolveSectionSlug(section, idx);
    return `/?section=${encodeURIComponent(slug)}`;
}

export function buildHomepageSectionSitelinkUrl(section, idx = 0, baseUrl = 'https://sortedsolutions.in') {
    const cleanBase = String(baseUrl || 'https://sortedsolutions.in').replace(/\/$/, '');
    return `${cleanBase}${buildHomepageSectionSitelinkPath(section, idx)}`;
}

export function sanitizeHomepageSection(raw = {}, idx = 0) {
    const validTypes = ['horizontal_carousel', 'vertical_carousel', 'media_banner', 'video_banner'];
    const type = validTypes.includes(raw.type) ? raw.type : 'horizontal_carousel';
    const layouts = getLayoutsForType(type);
    const layout = layouts.some(l => l.id === raw.layout) ? raw.layout : layouts[0].id;
    const validThemes = SECTION_THEMES.map(t => t.id);
    const theme = validThemes.includes(raw.theme) ? raw.theme : 'light';

    const items = Array.isArray(raw.items)
        ? raw.items.map((item, iIdx) => ({
            id: String(item.id || `item-${iIdx + 1}-${Date.now().toString(36)}`),
            serviceId: item.serviceId ? String(item.serviceId) : '',
            title: String(item.title || '').trim(),
            subtitle: String(item.subtitle || '').trim(),
            badge: String(item.badge || '').trim(),
            mediaType: ['image', 'gif', 'video'].includes(item.mediaType) ? item.mediaType : 'image',
            mediaUrl: String(item.mediaUrl || '').trim(),
            linkUrl: String(item.linkUrl || '').trim()
        }))
        : [];

    return {
        id: String(raw.id || `sec-${idx + 1}-${Date.now().toString(36)}`),
        slug: slugifyHomepageSection(raw.slug || ''),
        type,
        layout,
        theme,
        enabled: raw.enabled !== false,
        title: String(raw.title || '').trim(),
        description: String(raw.description || '').trim(),
        ctaText: String(raw.ctaText || '').trim(),
        ctaLink: String(raw.ctaLink || '').trim(),
        mediaType: ['image', 'gif', 'video'].includes(raw.mediaType)
            ? raw.mediaType
            : (type === 'video_banner' ? 'video' : 'image'),
        mediaUrl: String(raw.mediaUrl || '').trim(),
        posterUrl: String(raw.posterUrl || '').trim(),
        autoplay: raw.autoplay !== false,
        muted: raw.muted !== false,
        loop: raw.loop !== false,
        controls: Boolean(raw.controls),
        items,
        order: typeof raw.order === 'number' ? raw.order : idx + 1
    };
}

export const DEFAULT_CALL_ASSIST = {
    enabled: true,
    position: 'after_categories', // 'after_categories' | 'after_sections' | 'both'
    title: "Not sure what's wrong?",
    subtitle: 'Book a technician in 60s',
    callText: 'Call Now',
    phoneNumber: '+918928895590',
    whatsappNumber: '918928895590',
    whatsappMessage: 'Hello Sorted Solutions, I am not sure what is wrong with my appliance and would like to book a technician.',
    showWhatsapp: true,
    shakeEnabled: true,
    shakeIntensity: 'medium' // 'gentle' | 'medium' | 'strong'
};

export function sanitizeCallAssist(raw = {}) {
    const validPositions = ['after_categories', 'after_sections', 'both'];
    const validIntensities = ['gentle', 'medium', 'strong'];
    const src = raw && typeof raw === 'object' ? raw : {};

    return {
        enabled: src.enabled !== false,
        position: validPositions.includes(src.position) ? src.position : DEFAULT_CALL_ASSIST.position,
        title: String(src.title ?? DEFAULT_CALL_ASSIST.title).trim() || DEFAULT_CALL_ASSIST.title,
        subtitle: String(src.subtitle ?? DEFAULT_CALL_ASSIST.subtitle).trim(),
        callText: String(src.callText ?? DEFAULT_CALL_ASSIST.callText).trim() || DEFAULT_CALL_ASSIST.callText,
        phoneNumber: String(src.phoneNumber ?? DEFAULT_CALL_ASSIST.phoneNumber).trim() || DEFAULT_CALL_ASSIST.phoneNumber,
        whatsappNumber: String(src.whatsappNumber ?? DEFAULT_CALL_ASSIST.whatsappNumber).replace(/[^\d]/g, '') || DEFAULT_CALL_ASSIST.whatsappNumber,
        whatsappMessage: String(src.whatsappMessage ?? DEFAULT_CALL_ASSIST.whatsappMessage).trim(),
        showWhatsapp: src.showWhatsapp !== false,
        shakeEnabled: src.shakeEnabled !== false,
        shakeIntensity: validIntensities.includes(src.shakeIntensity) ? src.shakeIntensity : 'medium'
    };
}

export const MUMBAI_SEO_PRESETS = [
    'Goregaon',
    'Andheri',
    'Malad',
    'Bandra',
    'Powai',
    'Borivali',
    'Kandivali',
    'Juhu',
    'Vile Parle',
    'Santacruz',
    'Khar',
    'Dadar',
    'Chembur',
    'Ghatkopar',
    'Lower Parel',
    'Worli',
    'BKC',
    'Matunga',
    'Parel',
    'Kurla',
    'Thane',
    'Navi Mumbai'
];

export const DEFAULT_TRUSTED_REVIEWS = {
    enabled: true,
    slug: '',
    title: 'Trusted in Mumbai',
    badgeText: '4.8 Google',
    sourceMode: 'selected', // 'selected' | 'auto' | 'custom'
    selectedTestimonialIds: [],
    autoScroll: true,
    autoScrollSpeed: 4, // 1 (Very Slow) to 10 (Fast)
    maxReviews: 8,
    reviews: [
        {
            id: 'rev-1',
            customerName: 'Yogesh Sandu',
            location: 'Andheri West',
            dateLabel: 'Nov 2026',
            rating: 5,
            source: 'Google Review',
            reviewText: 'Very efficient technician with proper diagnostic tools and foam jacket. Explained the issue clearly before quoting.'
        },
        {
            id: 'rev-2',
            customerName: 'Mayuresh Kadare',
            location: 'Malad West',
            dateLabel: 'Nov 2026',
            rating: 5,
            source: 'Google Review',
            reviewText: 'Good and quick service! Arrived within 90 minutes and fixed our double-door refrigerator cleanly.'
        },
        {
            id: 'rev-3',
            customerName: 'Sneha Kulkarni',
            location: 'Powai',
            dateLabel: 'Oct 2026',
            rating: 5,
            source: 'Google Review',
            reviewText: 'Upfront pricing with proper GST bill and genuine spare parts. My RO water purifier works like new.'
        }
    ]
};

export const DEFAULT_SERVING_AREAS = {
    enabled: true,
    slug: '',
    title: 'Serving Across Mumbai',
    badgeText: 'Same-Day Slots',
    highlightFirst: true,
    seoSubtext: '',
    locations: [
        'Goregaon',
        'Andheri',
        'Malad',
        'Bandra',
        'Powai',
        'Borivali',
        'Kandivali',
        'Juhu',
        'Vile Parle',
        'Santacruz'
    ]
};

export function sanitizeTrustedReviews(raw = {}) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const validModes = ['selected', 'auto', 'custom'];
    const rawList = Array.isArray(src.reviews) && src.reviews.length > 0
        ? src.reviews
        : DEFAULT_TRUSTED_REVIEWS.reviews;

    const selectedTestimonialIds = Array.isArray(src.selectedTestimonialIds)
        ? Array.from(new Set(src.selectedTestimonialIds.map(id => String(id || '').trim()).filter(Boolean)))
        : [];

    const parsedSpeed = Number(src.autoScrollSpeed);
    const autoScrollSpeed = Number.isFinite(parsedSpeed)
        ? Math.max(1, Math.min(10, Math.round(parsedSpeed)))
        : DEFAULT_TRUSTED_REVIEWS.autoScrollSpeed;

    const reviews = rawList
        .map((r, idx) => ({
            id: String(r?.id || `rev-${idx + 1}`),
            customerName: String(r?.customerName || 'Customer').trim(),
            location: String(r?.location || 'Mumbai').trim(),
            dateLabel: String(r?.dateLabel || '').trim(),
            rating: Math.max(1, Math.min(5, Number(r?.rating) || 5)),
            source: String(r?.source || 'Google Review').trim(),
            reviewText: String(r?.reviewText || '').trim()
        }))
        .filter(r => r.reviewText);

    return {
        enabled: src.enabled !== false,
        slug: slugifyHomepageSection(src.slug || ''),
        title: String(src.title ?? DEFAULT_TRUSTED_REVIEWS.title).trim() || DEFAULT_TRUSTED_REVIEWS.title,
        badgeText: String(src.badgeText ?? DEFAULT_TRUSTED_REVIEWS.badgeText).trim(),
        sourceMode: validModes.includes(src.sourceMode) ? src.sourceMode : DEFAULT_TRUSTED_REVIEWS.sourceMode,
        selectedTestimonialIds,
        autoScroll: src.autoScroll !== false,
        autoScrollSpeed,
        maxReviews: Math.max(2, Math.min(20, Number(src.maxReviews) || 8)),
        reviews: reviews.length > 0 ? reviews : DEFAULT_TRUSTED_REVIEWS.reviews
    };
}

export function sanitizeServingAreas(raw = {}) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const rawLocs = Array.isArray(src.locations)
        ? src.locations
        : DEFAULT_SERVING_AREAS.locations;

    const seen = new Set();
    const locations = [];
    rawLocs.forEach(loc => {
        const clean = String(loc || '').trim();
        if (clean && !seen.has(clean.toLowerCase())) {
            seen.add(clean.toLowerCase());
            locations.push(clean);
        }
    });

    return {
        enabled: src.enabled !== false,
        slug: slugifyHomepageSection(src.slug || ''),
        title: String(src.title ?? DEFAULT_SERVING_AREAS.title).trim() || DEFAULT_SERVING_AREAS.title,
        badgeText: String(src.badgeText ?? DEFAULT_SERVING_AREAS.badgeText).trim(),
        highlightFirst: src.highlightFirst !== false,
        seoSubtext: String(src.seoSubtext ?? '').trim(),
        locations
    };
}

export const HOMEPAGE_FAQ_LAYOUTS = [
    {
        id: 'classic_accordion',
        name: 'Classic Clean Accordion',
        badge: 'Recommended',
        desc: 'Rounded white card with crisp dividers and smooth expand/collapse answers.'
    },
    {
        id: 'two_column_grid',
        name: '2-Column Card Grid',
        badge: 'Compact Desktop',
        desc: 'Displays questions across 2 equal columns on desktop (stacks cleanly on mobile).'
    },
    {
        id: 'compact_cards',
        name: 'Numbered Card Stack',
        badge: 'Modern Pills',
        desc: 'Individual bordered FAQ cards with Q1/Q2 pills and purple active border.'
    },
    {
        id: 'category_tabs',
        name: 'Topic Filter Tabs + Accordion',
        badge: 'Filterable',
        desc: 'Filter chips above the accordion (All, Pricing, Warranty, Booking, etc.).'
    }
];

export const DEFAULT_HOMEPAGE_FAQS = {
    enabled: true,
    slug: 'faqs',
    title: 'Common Questions',
    subtitle: 'Quick answers about doorstep inspection, spare parts, warranty & GST billing',
    badgeText: 'Help & FAQs',
    layout: 'classic_accordion', // 'classic_accordion' | 'two_column_grid' | 'compact_cards' | 'category_tabs'
    theme: 'light', // 'light' | 'soft_indigo' | 'dark'
    expandFirst: true,
    allowMultiple: false,
    enableSchema: true,
    items: [
        {
            id: 'faq-1',
            question: 'What is the inspection / visiting charge?',
            answer: 'Our doorstep inspection starts at ₹199 (+ 18% GST) for most appliances and ₹299 for ACs and built-in hobs. If you approve the quoted repair, the visiting charge is adjusted into your final repair bill.',
            category: 'Pricing',
            enabled: true
        },
        {
            id: 'faq-2',
            question: 'How does the 30-day service warranty work?',
            answer: 'Every completed repair carries a digital 30-day warranty covering both workmanship and any replaced spare parts sourced through Sorted Solutions. Your warranty & GST invoice stay saved in your Account portal.',
            category: 'Warranty',
            enabled: true
        },
        {
            id: 'faq-3',
            question: 'Are you affiliated with specific appliance brands?',
            answer: 'Sorted Solutions is an independent multi-brand doorstep appliance service provider in Mumbai (not an authorized brand service center). Our technicians are trained across LG, Samsung, Bosch, IFB, Whirlpool, Daikin, Voltas, Kent, Faber, Elica & more.',
            category: 'Service',
            enabled: true
        },
        {
            id: 'faq-4',
            question: 'When and how do I pay for the repair?',
            answer: 'You only pay the visiting fee to confirm your slot or pay after technician inspection & quote approval via UPI, Card, Razorpay Online Link in your customer portal, or Cash.',
            category: 'Payment',
            enabled: true
        },
        {
            id: 'faq-5',
            question: 'How fast can a technician arrive in Mumbai?',
            answer: 'We offer same-day doorstep slots across Western Suburbs, Central Suburbs, South Mumbai, Thane, and Navi Mumbai — often arriving within 90 minutes for urgent breakdowns.',
            category: 'Booking',
            enabled: true
        }
    ]
};

export function sanitizeHomepageFaqs(raw = {}) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const validLayouts = HOMEPAGE_FAQ_LAYOUTS.map(l => l.id);
    const validThemes = ['light', 'soft_indigo', 'dark'];

    const rawItems = Array.isArray(src.items)
        ? src.items
        : DEFAULT_HOMEPAGE_FAQS.items;

    const items = rawItems
        .map((item, idx) => ({
            id: String(item?.id || `faq-${idx + 1}`),
            question: String(item?.question || '').trim(),
            answer: String(item?.answer || '').trim(),
            category: String(item?.category || 'General').trim() || 'General',
            enabled: item?.enabled !== false
        }))
        .filter(item => item.question && item.answer);

    return {
        enabled: src.enabled !== false,
        slug: slugifyHomepageSection(src.slug ?? DEFAULT_HOMEPAGE_FAQS.slug),
        title: String(src.title ?? DEFAULT_HOMEPAGE_FAQS.title).trim() || DEFAULT_HOMEPAGE_FAQS.title,
        subtitle: String(src.subtitle ?? DEFAULT_HOMEPAGE_FAQS.subtitle).trim(),
        badgeText: String(src.badgeText ?? DEFAULT_HOMEPAGE_FAQS.badgeText).trim(),
        layout: validLayouts.includes(src.layout) ? src.layout : DEFAULT_HOMEPAGE_FAQS.layout,
        theme: validThemes.includes(src.theme) ? src.theme : DEFAULT_HOMEPAGE_FAQS.theme,
        expandFirst: src.expandFirst !== false,
        allowMultiple: Boolean(src.allowMultiple),
        enableSchema: src.enableSchema !== false,
        items: items.length > 0 ? items : DEFAULT_HOMEPAGE_FAQS.items
    };
}
