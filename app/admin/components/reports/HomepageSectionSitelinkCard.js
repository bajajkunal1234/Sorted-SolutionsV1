'use client';

import { useState } from 'react';
import { Link2, Copy, Check, ExternalLink } from 'lucide-react';
import {
    slugifyHomepageSection,
    buildHomepageSectionSitelinkPath,
    buildHomepageSectionSitelinkUrl
} from '@/lib/v2/homepageSectionsConfig';

/**
 * Shared Google Ads sitelink URL preview + editable section slug editor card
 * for Homepage Builder sections and fixed homepage blocks (Reviews, SEO Locations).
 */
export default function HomepageSectionSitelinkCard({
    slug = '',
    title = '',
    fallbackId = 'section',
    onChangeSlug,
    basePath = '/',
    subtitle = 'Auto-scrolls directly to this section',
    aliasHint = ''
}) {
    const [copied, setCopied] = useState(false);

    const sectionObj = { id: fallbackId, slug, title };
    const autoSlug = slugifyHomepageSection(title) || slugifyHomepageSection(fallbackId) || 'section';
    const rawPath = buildHomepageSectionSitelinkPath(sectionObj, 0);
    const rawUrl = buildHomepageSectionSitelinkUrl(sectionObj, 0);
    const cleanBase = basePath && basePath !== '/' ? basePath.replace(/\/$/, '') : '';
    const sitelinkPath = cleanBase ? rawPath.replace(/^\/\?/, `${cleanBase}?`) : rawPath;
    const sitelinkUrl = cleanBase ? rawUrl.replace(/(\.in|\.com)\/\?/, `$1${cleanBase}?`) : rawUrl;

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(sitelinkUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
        } catch {
            // Clipboard access may be blocked in insecure contexts
        }
    };

    return (
        <div style={{
            padding: '12px 14px',
            borderRadius: 10,
            border: '1px solid var(--exec-accent-subtle-border)',
            background: 'var(--exec-accent-subtle-bg)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10
        }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                    <Link2 size={15} color="var(--exec-accent-muted)" />
                    <span>Google Ads Sitelink &amp; Section Slug</span>
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                    {subtitle}
                </span>
            </div>

            <div className="ecom-v2-form-grid-2col">
                <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        Section URL Slug <span style={{ fontWeight: 400 }}>(optional &mdash; auto from title)</span>
                    </label>
                    <input
                        type="text"
                        value={slug || ''}
                        onChange={(e) => {
                            const clean = e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+/, '');
                            onChangeSlug?.(clean);
                        }}
                        onBlur={(e) => onChangeSlug?.(slugifyHomepageSection(e.target.value))}
                        placeholder={autoSlug}
                        style={{
                            width: '100%',
                            padding: '8px 10px',
                            borderRadius: 8,
                            border: '1px solid var(--border-primary)',
                            background: 'var(--bg-primary)',
                            color: 'var(--text-primary)',
                            fontSize: 12,
                            fontFamily: 'monospace'
                        }}
                    />
                </div>

                <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        Live Google Ads Sitelink URL
                    </label>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'stretch' }}>
                        <input
                            type="text"
                            readOnly
                            value={sitelinkUrl}
                            onClick={(e) => e.target.select()}
                            style={{
                                flex: 1,
                                minWidth: 0,
                                padding: '8px 10px',
                                borderRadius: 8,
                                border: '1px solid var(--border-primary)',
                                background: 'var(--bg-primary)',
                                color: 'var(--text-primary)',
                                fontSize: 12,
                                fontFamily: 'monospace'
                            }}
                        />
                        <button
                            type="button"
                            onClick={handleCopy}
                            style={{
                                padding: '7px 11px',
                                borderRadius: 8,
                                border: copied ? '1px solid #059669' : '1px solid var(--exec-accent-border)',
                                background: copied ? '#059669' : 'var(--exec-accent-bg)',
                                color: copied ? '#ffffff' : 'var(--exec-accent-text)',
                                fontSize: 11.5,
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                whiteSpace: 'nowrap'
                            }}
                        >
                            {copied ? <Check size={13} /> : <Copy size={13} />}
                            {copied ? 'Copied!' : 'Copy'}
                        </button>
                        <a
                            href={sitelinkPath}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                                padding: '7px 10px',
                                borderRadius: 8,
                                border: '1px solid var(--border-primary)',
                                background: 'var(--bg-primary)',
                                color: 'var(--text-secondary)',
                                fontSize: 11.5,
                                fontWeight: 600,
                                textDecoration: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                whiteSpace: 'nowrap'
                            }}
                            title="Test section sitelink in new tab"
                        >
                            <ExternalLink size={13} />
                            Test
                        </a>
                    </div>
                </div>
            </div>

            <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                {aliasHint ? <>{aliasHint} </> : null}
                Remember to click <strong>Save Changes</strong> after setting a custom slug. In Google Ads, put UTMs in <strong>Final URL suffix</strong> (without leading <code>?</code>), not in Tracking template.
            </div>
        </div>
    );
}
