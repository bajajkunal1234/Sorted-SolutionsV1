/**
 * Website V2 Theme & Color Scheme configuration, presets, and CSS variable generator.
 * Stored in `website_section_configs` under `section_id = 'ecom-v2-theme'`.
 */

export const THEME_SECTION_ID = 'ecom-v2-theme';

export const DEFAULT_THEME_CONFIG = {
    presetId: 'royal-violet',
    brand: '#6338f5',
    brandDark: '#4b23d4',
    brandEnd: '#7c3aed',
    heroTop: '#1d1042',
    heroMid: '#321b70',
    heroBottom: '#47288f',
    tint: '#f5f3ff',
    tintBorder: '#ddd6fe',
    shimmerBase: '#ebe7fe',
    shimmerHighlight: '#f8f6ff',
    surface: '#ffffff',
    softBg: '#f6f7fb',
    ink: '#0f172a',
    muted: '#5b6476',
    updatedAt: null,
};

export const THEME_PRESETS = [
    {
        id: 'royal-violet',
        name: 'Royal Violet (Default)',
        tagline: 'Original Sorted brand violet & deep indigo hero',
        colors: {
            brand: '#6338f5',
            brandDark: '#4b23d4',
            brandEnd: '#7c3aed',
            heroTop: '#1d1042',
            heroMid: '#321b70',
            heroBottom: '#47288f',
            tint: '#f5f3ff',
            tintBorder: '#ddd6fe',
            shimmerBase: '#ebe7fe',
            shimmerHighlight: '#f8f6ff',
            surface: '#ffffff',
            softBg: '#f6f7fb',
            ink: '#0f172a',
            muted: '#5b6476',
        },
    },
    {
        id: 'ocean-blue',
        name: 'Ocean Sapphire',
        tagline: 'Clean tech blue & deep navy trust look',
        colors: {
            brand: '#0284c7',
            brandDark: '#0369a1',
            brandEnd: '#2563eb',
            heroTop: '#082f49',
            heroMid: '#0c4a6e',
            heroBottom: '#075985',
            tint: '#f0f9ff',
            tintBorder: '#bae6fd',
            shimmerBase: '#e0f2fe',
            shimmerHighlight: '#f5fbff',
            surface: '#ffffff',
            softBg: '#f4f8fc',
            ink: '#0f172a',
            muted: '#475569',
        },
    },
    {
        id: 'emerald-teal',
        name: 'Emerald Mint',
        tagline: 'Fresh appliance-care teal & deep forest hero',
        colors: {
            brand: '#059669',
            brandDark: '#047857',
            brandEnd: '#0d9488',
            heroTop: '#022c22',
            heroMid: '#064e3b',
            heroBottom: '#065f46',
            tint: '#ecfdf5',
            tintBorder: '#a7f3d0',
            shimmerBase: '#d1fae5',
            shimmerHighlight: '#f2fdf8',
            surface: '#ffffff',
            softBg: '#f3f9f6',
            ink: '#0f172a',
            muted: '#4b5563',
        },
    },
    {
        id: 'crimson-coral',
        name: 'Warm Coral',
        tagline: 'Bold consumer-brand coral red & plum dark',
        colors: {
            brand: '#e11d48',
            brandDark: '#be123c',
            brandEnd: '#f43f5e',
            heroTop: '#4c0519',
            heroMid: '#881337',
            heroBottom: '#9f1239',
            tint: '#fff1f2',
            tintBorder: '#fecdd3',
            shimmerBase: '#ffe4e6',
            shimmerHighlight: '#fff6f7',
            surface: '#ffffff',
            softBg: '#fcf6f7',
            ink: '#111827',
            muted: '#57534e',
        },
    },
    {
        id: 'amber-terracotta',
        name: 'Sunset Amber',
        tagline: 'Energetic burnt orange & espresso bronze hero',
        colors: {
            brand: '#d97706',
            brandDark: '#b45309',
            brandEnd: '#ea580c',
            heroTop: '#451a03',
            heroMid: '#78350f',
            heroBottom: '#92400e',
            tint: '#fffbeb',
            tintBorder: '#fde68a',
            shimmerBase: '#fef3c7',
            shimmerHighlight: '#fffdf2',
            surface: '#ffffff',
            softBg: '#fbf9f5',
            ink: '#1c1917',
            muted: '#57534e',
        },
    },
    {
        id: 'midnight-indigo',
        name: 'Midnight Cobalt',
        tagline: 'Ultra-crisp cobalt blue & obsidian slate hero',
        colors: {
            brand: '#4f46e5',
            brandDark: '#3730a3',
            brandEnd: '#2563eb',
            heroTop: '#0f172a',
            heroMid: '#1e1b4b',
            heroBottom: '#312e81',
            tint: '#eef2ff',
            tintBorder: '#c7d2fe',
            shimmerBase: '#e0e7ff',
            shimmerHighlight: '#f5f7ff',
            surface: '#ffffff',
            softBg: '#f5f7fb',
            ink: '#0f172a',
            muted: '#475569',
        },
    },
];

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function normalizeHex(value, fallback) {
    const str = String(value || '').trim();
    if (!HEX_RE.test(str)) return fallback;
    if (str.length === 4) {
        return (
            '#' +
            str[1] + str[1] +
            str[2] + str[2] +
            str[3] + str[3]
        ).toLowerCase();
    }
    return str.toLowerCase();
}

export function hexToRgbTuple(hex) {
    const clean = normalizeHex(hex, '#6338f5').slice(1);
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `${r}, ${g}, ${b}`;
}

export function mixHex(hexA, hexB, weightB = 0.5) {
    const a = normalizeHex(hexA, '#6338f5').slice(1);
    const b = normalizeHex(hexB, '#ffffff').slice(1);
    const w = Math.max(0, Math.min(1, Number(weightB)));
    const ar = parseInt(a.slice(0, 2), 16);
    const ag = parseInt(a.slice(2, 4), 16);
    const ab = parseInt(a.slice(4, 6), 16);
    const br = parseInt(b.slice(0, 2), 16);
    const bg = parseInt(b.slice(2, 4), 16);
    const bb = parseInt(b.slice(4, 6), 16);
    const r = Math.round(ar * (1 - w) + br * w);
    const g = Math.round(ag * (1 - w) + bg * w);
    const bl = Math.round(ab * (1 - w) + bb * w);
    return `#${[r, g, bl].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Generates a cohesive full theme palette from a single chosen primary hex color.
 */
export function derivePaletteFromPrimary(primaryHex) {
    const brand = normalizeHex(primaryHex, DEFAULT_THEME_CONFIG.brand);
    return {
        presetId: 'custom',
        brand,
        brandDark: mixHex(brand, '#000000', 0.24),
        brandEnd: mixHex(brand, '#ffffff', 0.14),
        heroTop: mixHex(brand, '#060714', 0.72),
        heroMid: mixHex(brand, '#0c0d22', 0.54),
        heroBottom: mixHex(brand, '#121330', 0.36),
        tint: mixHex(brand, '#ffffff', 0.92),
        tintBorder: mixHex(brand, '#ffffff', 0.74),
        shimmerBase: mixHex(brand, '#ffffff', 0.84),
        shimmerHighlight: mixHex(brand, '#ffffff', 0.95),
        surface: '#ffffff',
        softBg: mixHex(brand, '#f6f7fb', 0.94),
        ink: '#0f172a',
        muted: '#5b6476',
    };
}

export function sanitizeThemeConfig(input) {
    const src = input && typeof input === 'object' ? input : {};
    const brand = normalizeHex(src.brand, DEFAULT_THEME_CONFIG.brand);
    return {
        presetId: typeof src.presetId === 'string' && src.presetId.trim() ? src.presetId.trim() : 'custom',
        brand,
        brandDark: normalizeHex(src.brandDark, mixHex(brand, '#000000', 0.24)),
        brandEnd: normalizeHex(src.brandEnd, brand === DEFAULT_THEME_CONFIG.brand ? DEFAULT_THEME_CONFIG.brandEnd : mixHex(brand, '#ffffff', 0.14)),
        heroTop: normalizeHex(src.heroTop, brand === DEFAULT_THEME_CONFIG.brand ? DEFAULT_THEME_CONFIG.heroTop : mixHex(brand, '#060714', 0.72)),
        heroMid: normalizeHex(src.heroMid, brand === DEFAULT_THEME_CONFIG.brand ? DEFAULT_THEME_CONFIG.heroMid : mixHex(brand, '#0c0d22', 0.54)),
        heroBottom: normalizeHex(src.heroBottom, brand === DEFAULT_THEME_CONFIG.brand ? DEFAULT_THEME_CONFIG.heroBottom : mixHex(brand, '#121330', 0.36)),
        tint: normalizeHex(src.tint, mixHex(brand, '#ffffff', 0.92)),
        tintBorder: normalizeHex(src.tintBorder, mixHex(brand, '#ffffff', 0.74)),
        shimmerBase: normalizeHex(src.shimmerBase, mixHex(brand, '#ffffff', 0.84)),
        shimmerHighlight: normalizeHex(src.shimmerHighlight, mixHex(brand, '#ffffff', 0.95)),
        surface: normalizeHex(src.surface, DEFAULT_THEME_CONFIG.surface),
        softBg: normalizeHex(src.softBg, DEFAULT_THEME_CONFIG.softBg),
        ink: normalizeHex(src.ink, DEFAULT_THEME_CONFIG.ink),
        muted: normalizeHex(src.muted, DEFAULT_THEME_CONFIG.muted),
        updatedAt: src.updatedAt || null,
    };
}

/**
 * Returns inline style CSS custom properties applied to `<body>`, `.v2-root`, and previews.
 */
export function buildThemeCssVars(config) {
    const c = sanitizeThemeConfig(config);
    const brandTint2 = mixHex(c.brand, c.surface, 0.86);
    const brandBorderStrong = mixHex(c.brand, c.surface, 0.58);
    const brandHoverText = c.brandDark;

    return {
        '--v2-brand': c.brand,
        '--v2-brand-dark': c.brandDark,
        '--v2-brand-end': c.brandEnd,
        '--v2-brand-rgb': hexToRgbTuple(c.brand),
        '--v2-brand-dark-rgb': hexToRgbTuple(c.brandDark),
        '--v2-brand-tint': c.tint,
        '--v2-brand-tint-2': brandTint2,
        '--v2-brand-border': c.tintBorder,
        '--v2-brand-border-strong': brandBorderStrong,
        '--v2-brand-hover-text': brandHoverText,
        '--v2-hero-top': c.heroTop,
        '--v2-hero-mid': c.heroMid,
        '--v2-hero-bottom': c.heroBottom,
        '--v2-hero-top-rgb': hexToRgbTuple(c.heroTop),
        '--v2-shimmer-base': c.shimmerBase,
        '--v2-shimmer-highlight': c.shimmerHighlight,
        '--v2-surface': c.surface,
        '--v2-soft': c.softBg,
        '--v2-ink': c.ink,
        '--v2-muted': c.muted,
    };
}
