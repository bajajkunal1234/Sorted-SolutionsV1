'use client';

import { useState } from 'react';
import { Link2, Copy, Check, ExternalLink } from 'lucide-react';
import {
    slugifyServiceName,
    buildServiceSitelinkPath,
    buildServiceSitelinkUrl,
} from '@/lib/v2/catalogConfig';

/**
 * Shared Google Ads Sitelink & URL Slug card for Web Services in Inventory modals.
 */
export default function ServiceSitelinkBox({
    service,
    onChangeSlug,
    isEditing = true,
}) {
    const [copied, setCopied] = useState(false);

    const autoSlug = slugifyServiceName(service?.name) || slugifyServiceName(service?.sku) || 'service';
    const customSlug = service?.web_details?.slug || '';
    const sitelinkPath = buildServiceSitelinkPath(service);
    const sitelinkUrl = buildServiceSitelinkUrl(service);

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(sitelinkUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // Fallback for older/non-HTTPS contexts
            const input = document.createElement('input');
            input.value = sitelinkUrl;
            document.body.appendChild(input);
            input.select();
            document.execCommand('copy');
            document.body.removeChild(input);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    return (
        <div
            style={{
                gridColumn: '1 / -1',
                padding: '12px 14px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid rgba(99, 102, 241, 0.35)',
                backgroundColor: 'rgba(99, 102, 241, 0.06)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
            }}
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: 'var(--font-size-sm)', fontWeight: 600, color: 'var(--text-primary)' }}>
                    <Link2 size={15} color="#818cf8" />
                    <span>Google Ads Sitelink &amp; Deep-Link URL</span>
                </div>
                <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>
                    Auto-opens this service popup
                </span>
            </div>

            {/* Editable Slug Override */}
            <div>
                <label className="form-label" style={{ fontSize: '11.5px', marginBottom: '4px' }}>
                    URL Slug <span style={{ color: 'var(--text-tertiary)', fontWeight: 400 }}>(optional — auto-generated from service name if blank)</span>
                </label>
                <input
                    type="text"
                    className="form-input"
                    value={customSlug}
                    onChange={(e) => {
                        if (!onChangeSlug) return;
                        // Allow typing hyphens cleanly, normalize spaces/uppercase on blur
                        const clean = e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+/, '');
                        onChangeSlug(clean);
                    }}
                    onBlur={(e) => {
                        if (!onChangeSlug) return;
                        onChangeSlug(slugifyServiceName(e.target.value));
                    }}
                    disabled={!isEditing}
                    placeholder={autoSlug}
                    style={{
                        fontFamily: 'monospace',
                        fontSize: '12px',
                        backgroundColor: isEditing ? 'var(--bg-primary)' : 'var(--bg-tertiary)',
                    }}
                />
            </div>

            {/* Sitelink Copy & Test Row */}
            <div>
                <label className="form-label" style={{ fontSize: '11.5px', marginBottom: '4px' }}>
                    Live Sitelink URL
                </label>
                <div style={{ display: 'flex', gap: '6px', alignItems: 'stretch', flexWrap: 'wrap' }}>
                    <input
                        type="text"
                        readOnly
                        value={sitelinkUrl}
                        onClick={(e) => e.target.select()}
                        className="form-input"
                        style={{
                            flex: 1,
                            minWidth: '220px',
                            fontFamily: 'monospace',
                            fontSize: '12px',
                            color: '#a5b4fc',
                            backgroundColor: 'var(--bg-primary)',
                        }}
                    />
                    <button
                        type="button"
                        onClick={handleCopy}
                        className="btn btn-primary"
                        style={{ padding: '6px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' }}
                    >
                        {copied ? <Check size={14} /> : <Copy size={14} />}
                        {copied ? 'Copied!' : 'Copy URL'}
                    </button>
                    <a
                        href={sitelinkPath}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary"
                        style={{ padding: '6px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '5px', textDecoration: 'none', whiteSpace: 'nowrap' }}
                        title="Open live sitelink in new tab"
                    >
                        <ExternalLink size={14} />
                        Test
                    </a>
                </div>
            </div>

            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', lineHeight: 1.45 }}>
                {!service?.subcategory ? (
                    <span>
                        Tip: Select a <strong>Subcategory</strong> above for a dedicated subcategory sitelink (e.g. <code>/services/.../microwave-oven?service=...</code>), or use this category sitelink directly.{' '}
                    </span>
                ) : null}
                <span>
                    In Google Ads, put UTMs in <strong>Final URL suffix</strong> (without leading <code>?</code>), not in Tracking template.
                </span>
            </div>
        </div>
    );
}
