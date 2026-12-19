'use client';

import { useState, useEffect } from 'react';
import { AlertCircle, WifiOff } from 'lucide-react';
import { getOfflineFileObjectUrl } from '@/lib/offlineSync';

/**
 * Renders an attachment thumbnail safely:
 * - Resolves local `/offline-file-placeholder?id=...` entries from IndexedDB when available
 * - Shows a clear Sync Pending badge if an un-synced placeholder cannot be read locally
 * - Shows a clean Photo Failed badge for `/placeholder-error.jpg` or broken image URLs
 */
export default function SafeAttachmentThumb({
    url,
    alt = 'Attachment',
    size = 64,
    borderRadius = '8px',
    border = '1px solid var(--border-primary)',
    clickable = true,
    offlineBadgeLabel = 'SYNCING',
}) {
    const isPlaceholder = Boolean(url && String(url).includes('/offline-file-placeholder?id='));
    const isKnownError = !url || url === '/placeholder-error.jpg';
    const [resolvedUrl, setResolvedUrl] = useState(isPlaceholder || isKnownError ? null : url);
    const [status, setStatus] = useState(isKnownError ? 'error' : (isPlaceholder ? 'loading' : 'ready'));

    useEffect(() => {
        let active = true;
        let createdBlobUrl = null;

        if (isKnownError) {
            setResolvedUrl(null);
            setStatus('error');
            return undefined;
        }

        if (isPlaceholder) {
            setStatus('loading');
            getOfflineFileObjectUrl(url).then((objUrl) => {
                if (!active) {
                    if (objUrl) URL.revokeObjectURL(objUrl);
                    return;
                }
                if (objUrl) {
                    createdBlobUrl = objUrl;
                    setResolvedUrl(objUrl);
                    setStatus('ready');
                } else {
                    setResolvedUrl(null);
                    setStatus('pending-remote');
                }
            });
        } else {
            setResolvedUrl(url);
            setStatus('ready');
        }

        return () => {
            active = false;
            if (createdBlobUrl) URL.revokeObjectURL(createdBlobUrl);
        };
    }, [url, isKnownError, isPlaceholder]);

    const boxStyle = {
        width: typeof size === 'number' ? `${size}px` : size,
        height: typeof size === 'number' ? `${size}px` : size,
        borderRadius,
        flexShrink: 0,
    };

    if (status === 'error') {
        return (
            <div
                title="Photo failed to upload from technician device"
                style={{
                    ...boxStyle,
                    border: '1px dashed rgba(239,68,68,0.45)',
                    backgroundColor: 'rgba(239,68,68,0.08)',
                    color: '#f87171',
                    fontSize: '9px',
                    fontWeight: 700,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    padding: '4px',
                    lineHeight: 1.2,
                }}
            >
                <AlertCircle size={14} style={{ marginBottom: '2px' }} />
                <span>Photo Failed</span>
            </div>
        );
    }

    if (status === 'pending-remote') {
        return (
            <div
                title="Photo is queued on technician device and pending upload"
                style={{
                    ...boxStyle,
                    border: '1px dashed rgba(245,158,11,0.5)',
                    backgroundColor: 'rgba(245,158,11,0.08)',
                    color: '#f59e0b',
                    fontSize: '9px',
                    fontWeight: 700,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    padding: '4px',
                    lineHeight: 1.2,
                }}
            >
                <WifiOff size={13} style={{ marginBottom: '2px' }} />
                <span>Sync Pending</span>
            </div>
        );
    }

    const inner = (
        <div
            style={{
                ...boxStyle,
                position: 'relative',
                overflow: 'hidden',
                border,
                backgroundColor: 'var(--bg-secondary)',
            }}
        >
            {resolvedUrl && (
                <img
                    src={resolvedUrl}
                    alt={alt}
                    onError={() => setStatus('error')}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
            )}
            {isPlaceholder && (
                <span
                    style={{
                        position: 'absolute',
                        bottom: 0,
                        left: 0,
                        right: 0,
                        background: 'rgba(180,83,9,0.9)',
                        color: '#fff',
                        fontSize: '8px',
                        fontWeight: 800,
                        textAlign: 'center',
                        padding: '1px 2px',
                    }}
                >
                    {offlineBadgeLabel}
                </span>
            )}
        </div>
    );

    if (!clickable || !resolvedUrl) {
        return inner;
    }

    return (
        <a
            href={resolvedUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{ flexShrink: 0, textDecoration: 'none' }}
        >
            {inner}
        </a>
    );
}
