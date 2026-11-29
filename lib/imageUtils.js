import sharp from 'sharp'

/**
 * Compress an image buffer using Sharp.
 * - Converts to WebP for maximum compression
 * - Resizes to max 1920px on the longest edge (preserving aspect ratio)
 * - Falls back to original buffer if Sharp fails (e.g. for GIFs, SVGs)
 *
 * @param {Buffer} buffer - Raw file buffer
 * @param {string} mimeType - Original MIME type (e.g. 'image/jpeg')
 * @param {object} options
 * @param {number} options.quality - WebP quality 1-100 (default 82)
 * @param {number} options.maxDimension - Max width/height in px (default 1920)
 * @returns {{ buffer: Buffer, contentType: string, ext: string }}
 */
export async function compressImage(buffer, mimeType = '', options = {}) {
    const { quality = 82, maxDimension = 1920, preserveFormat = false } = options

    // Skip non-images, SVGs, and animated GIFs (preserve animation frames)
    if (!mimeType.startsWith('image/') || mimeType === 'image/svg+xml' || mimeType === 'image/gif') {
        let ext = mimeType.split('/')[1] || 'bin';
        if (ext === 'quicktime') ext = 'mov';
        if (ext === 'x-matroska') ext = 'mkv';
        if (ext === 'svg+xml') ext = 'svg';
        return { buffer, contentType: mimeType, ext };
    }

    // Preserve PNG format (e.g. for transparent logos) if requested
    if (preserveFormat && (mimeType === 'image/png' || mimeType.includes('png'))) {
        try {
            const pngBuffer = await sharp(buffer)
                .rotate()
                .resize(maxDimension, maxDimension, {
                    fit: 'inside',
                    withoutEnlargement: true,
                })
                .png({ compressionLevel: 8, adaptiveFiltering: true })
                .toBuffer();

            const finalBuffer = pngBuffer.length < buffer.length ? pngBuffer : buffer;
            return {
                buffer: finalBuffer,
                contentType: 'image/png',
                ext: 'png'
            };
        } catch (err) {
            console.warn('[compress] Sharp PNG optimization failed, using original PNG:', err.message);
            return { buffer, contentType: 'image/png', ext: 'png' };
        }
    }

    try {
        const compressed = await sharp(buffer)
            .rotate() // Auto-orient based on EXIF metadata
            .resize(maxDimension, maxDimension, {
                fit: 'inside',        // preserve aspect ratio, never enlarge
                withoutEnlargement: true,
            })
            .webp({ quality })
            .toBuffer()

        // Only use if we actually saved space
        const finalBuffer = compressed.length < buffer.length ? compressed : buffer
        const finalType = compressed.length < buffer.length ? 'image/webp' : mimeType

        const savedKB = ((buffer.length - finalBuffer.length) / 1024).toFixed(1)
        if (process.env.NODE_ENV !== 'production') {
            console.log(`[compress] ${(buffer.length / 1024).toFixed(1)}KB → ${(finalBuffer.length / 1024).toFixed(1)}KB (saved ${savedKB}KB)`)
        }

        return {
            buffer: finalBuffer,
            contentType: finalType,
            ext: finalType === 'image/webp' ? 'webp' : (mimeType.split('/')[1] || 'jpg'),
        }
    } catch (err) {
        // Non-fatal: return original if Sharp can't handle this format
        console.warn('[compress] Sharp failed, using original:', err.message)
        return { buffer, contentType: mimeType, ext: mimeType.split('/')[1] || 'jpg' }
    }
}

/**
 * Compress an animated GIF into animated WebP (or palette-reduced GIF fallback)
 * using Sharp with `{ animated: true, pages: -1 }`.
 *
 * @param {Buffer} buffer
 * @param {object} options
 * @returns {Promise<{ buffer: Buffer, contentType: string, ext: string }>}
 */
export async function compressAnimatedGif(buffer, options = {}) {
    const { quality = 70, maxDimension = 1080 } = options;

    try {
        const animWebp = await sharp(buffer, { animated: true, pages: -1 })
            .resize(maxDimension, maxDimension, {
                fit: 'inside',
                withoutEnlargement: true,
            })
            .webp({ quality, effort: 3 })
            .toBuffer();

        if (animWebp && animWebp.length > 0 && animWebp.length < buffer.length) {
            return {
                buffer: animWebp,
                contentType: 'image/webp',
                ext: 'webp',
            };
        }
    } catch (webpErr) {
        console.warn('[compressAnimatedGif] Animated WebP failed, trying GIF optimization:', webpErr.message);
    }

    try {
        const optGif = await sharp(buffer, { animated: true, pages: -1 })
            .resize(maxDimension, maxDimension, {
                fit: 'inside',
                withoutEnlargement: true,
            })
            .gif({ colours: 96, effort: 5, dither: 0.7 })
            .toBuffer();

        if (optGif && optGif.length > 0 && optGif.length < buffer.length) {
            return {
                buffer: optGif,
                contentType: 'image/gif',
                ext: 'gif',
            };
        }
    } catch (gifErr) {
        console.warn('[compressAnimatedGif] GIF optimization failed, keeping original:', gifErr.message);
    }

    return { buffer, contentType: 'image/gif', ext: 'gif' };
}
