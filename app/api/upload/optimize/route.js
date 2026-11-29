import { createServerSupabase } from '@/lib/supabase-server';
import { compressImage, compressAnimatedGif } from '@/lib/imageUtils';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function isGifBuffer(buf, contentType = '', sourceRef = '') {
    if (contentType.includes('gif') || /\.gif(\?|#|$)/i.test(sourceRef)) return true;
    if (buf && buf.length >= 6) {
        const header = buf.subarray(0, 6).toString('ascii');
        return header === 'GIF87a' || header === 'GIF89a';
    }
    return false;
}

export async function POST(request) {
    const supabase = createServerSupabase();
    if (!supabase) {
        return NextResponse.json({ success: false, error: 'Database connection failed' }, { status: 500 });
    }

    try {
        const body = await request.json();
        const {
            bucket = 'website-assets',
            path: storagePath = '',
            url: rawUrl = '',
            folder = 'ecom-v2/hero',
            deleteSource = false,
            maxDimension = 1200,
            quality = 78
        } = body || {};

        let rawBuffer = null;
        let detectedType = '';
        let sourceRef = storagePath || rawUrl;

        if (storagePath) {
            const { data: blobData, error: dlErr } = await supabase.storage
                .from(bucket)
                .download(storagePath);

            if (dlErr || !blobData) {
                return NextResponse.json({ success: false, error: dlErr?.message || 'Failed to download uploaded file' }, { status: 400 });
            }
            rawBuffer = Buffer.from(await blobData.arrayBuffer());
            detectedType = blobData.type || '';
        } else if (rawUrl) {
            const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
                ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
                : '';

            let fetchUrl = '';
            if (rawUrl.startsWith('/')) {
                fetchUrl = new URL(rawUrl, request.nextUrl.origin).toString();
            } else {
                const parsed = new URL(rawUrl);
                if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
                    return NextResponse.json({ success: false, error: 'Invalid URL protocol' }, { status: 400 });
                }
                const isAllowedHost =
                    (supabaseHost && parsed.hostname === supabaseHost) ||
                    parsed.hostname === request.nextUrl.hostname;
                if (!isAllowedHost) {
                    return NextResponse.json({ success: false, error: 'Only project or Supabase asset URLs can be optimized' }, { status: 400 });
                }
                fetchUrl = parsed.toString();
            }

            const res = await fetch(fetchUrl, { cache: 'no-store' });
            if (!res.ok) {
                return NextResponse.json({ success: false, error: `Failed to fetch media (${res.status})` }, { status: 400 });
            }
            detectedType = res.headers.get('content-type') || '';
            rawBuffer = Buffer.from(await res.arrayBuffer());
        } else {
            return NextResponse.json({ success: false, error: 'Missing path or url' }, { status: 400 });
        }

        const originalBytes = rawBuffer.byteLength;
        if (originalBytes === 0) {
            return NextResponse.json({ success: false, error: 'Empty media file' }, { status: 400 });
        }

        const isGif = isGifBuffer(rawBuffer, detectedType, sourceRef);
        const isVideo = detectedType.startsWith('video/') || /\.(mp4|webm|mov)(\?|#|$)/i.test(sourceRef);
        if (isVideo) {
            const publicUrl = storagePath
                ? supabase.storage.from(bucket).getPublicUrl(storagePath).data.publicUrl
                : rawUrl;
            return NextResponse.json({
                success: true,
                url: publicUrl,
                originalBytes,
                compressedBytes: originalBytes,
                savedPercent: 0,
                contentType: detectedType || 'video/mp4',
                optimized: false
            });
        }

        const result = isGif
            ? await compressAnimatedGif(rawBuffer, {
                quality: Math.min(82, Number(quality) || 70),
                maxDimension: Math.min(1200, Number(maxDimension) || 1080)
            })
            : await compressImage(rawBuffer, detectedType || 'image/png', {
                quality: Number(quality) || 80,
                maxDimension: Number(maxDimension) || 1200,
                preserveFormat: false
            });

        const compressedBytes = result.buffer.byteLength;
        const savedBytes = Math.max(0, originalBytes - compressedBytes);
        const savedPercent = originalBytes > 0 ? Math.round((savedBytes / originalBytes) * 100) : 0;

        // If already optimal and we already have a public URL, skip re-uploading
        if (compressedBytes >= originalBytes && !storagePath && rawUrl.startsWith('http')) {
            return NextResponse.json({
                success: true,
                url: rawUrl,
                originalBytes,
                compressedBytes: originalBytes,
                savedPercent: 0,
                contentType: result.contentType,
                optimized: false
            });
        }

        const safeFolder = String(folder || 'ecom-v2/hero').replace(/^\/+|\/+$/g, '');
        const outPath = `${safeFolder}/${Date.now()}-${Math.random().toString(36).slice(2)}.${result.ext}`;

        const { error: upErr } = await supabase.storage
            .from(bucket)
            .upload(outPath, result.buffer, {
                contentType: result.contentType,
                cacheControl: '31536000',
                upsert: false
            });

        if (upErr) throw upErr;

        if (deleteSource && storagePath) {
            await supabase.storage.from(bucket).remove([storagePath]).catch(() => {});
        }

        const { data: { publicUrl } } = supabase.storage
            .from(bucket)
            .getPublicUrl(outPath);

        return NextResponse.json({
            success: true,
            url: publicUrl,
            originalBytes,
            compressedBytes,
            savedPercent,
            contentType: result.contentType,
            optimized: true
        });
    } catch (err) {
        console.error('[api/upload/optimize] error:', err);
        return NextResponse.json({ success: false, error: err.message || 'Optimization failed' }, { status: 500 });
    }
}
