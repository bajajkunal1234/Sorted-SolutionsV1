import imageCompression from 'browser-image-compression';

/**
 * Resizes and compresses a raster image onto an exact transparent canvas of
 * `targetWidth x targetHeight` (preserving aspect ratio via contain-fit).
 * Uses progressive step-down scaling for crisp edges on downscaled logos.
 *
 * @param {File} file
 * @param {number} targetWidth
 * @param {number} targetHeight
 * @param {string} targetMime
 * @returns {Promise<Blob>}
 */
async function resizeImageToExactCanvas(file, targetWidth, targetHeight, targetMime = 'image/png') {
    const objectUrl = URL.createObjectURL(file);
    try {
        const img = await new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error('Failed to decode image in browser'));
            image.src = objectUrl;
        });

        const srcW = img.naturalWidth || img.width;
        const srcH = img.naturalHeight || img.height;
        if (!srcW || !srcH) throw new Error('Invalid image dimensions');

        const scale = Math.min(targetWidth / srcW, targetHeight / srcH);
        const destW = Math.max(1, Math.round(srcW * scale));
        const destH = Math.max(1, Math.round(srcH * scale));
        const offsetX = Math.round((targetWidth - destW) / 2);
        const offsetY = Math.round((targetHeight - destH) / 2);

        // Progressive halving for sharp downscaling of large source images
        let currentCanvas = document.createElement('canvas');
        currentCanvas.width = srcW;
        currentCanvas.height = srcH;
        let currentCtx = currentCanvas.getContext('2d');
        currentCtx.imageSmoothingEnabled = true;
        currentCtx.imageSmoothingQuality = 'high';
        currentCtx.drawImage(img, 0, 0, srcW, srcH);

        let curW = srcW;
        let curH = srcH;
        while (curW * 0.5 > destW && curH * 0.5 > destH) {
            const nextW = Math.max(destW, Math.round(curW * 0.5));
            const nextH = Math.max(destH, Math.round(curH * 0.5));
            const stepCanvas = document.createElement('canvas');
            stepCanvas.width = nextW;
            stepCanvas.height = nextH;
            const stepCtx = stepCanvas.getContext('2d');
            stepCtx.imageSmoothingEnabled = true;
            stepCtx.imageSmoothingQuality = 'high';
            stepCtx.drawImage(currentCanvas, 0, 0, curW, curH, 0, 0, nextW, nextH);
            currentCanvas = stepCanvas;
            curW = nextW;
            curH = nextH;
        }

        const outCanvas = document.createElement('canvas');
        outCanvas.width = targetWidth;
        outCanvas.height = targetHeight;
        const outCtx = outCanvas.getContext('2d');
        outCtx.clearRect(0, 0, targetWidth, targetHeight);
        outCtx.imageSmoothingEnabled = true;
        outCtx.imageSmoothingQuality = 'high';
        outCtx.drawImage(currentCanvas, 0, 0, curW, curH, offsetX, offsetY, destW, destH);

        const quality = targetMime === 'image/png' ? undefined : 0.85;
        const blob = await new Promise((resolve, reject) => {
            outCanvas.toBlob(
                (result) => (result ? resolve(result) : reject(new Error('Canvas export failed'))),
                targetMime,
                quality
            );
        });
        return blob;
    } finally {
        URL.revokeObjectURL(objectUrl);
    }
}

/**
 * Uploads a file with automatic direct Supabase signed upload and client-side compression
 * for large images. Completely bypasses Vercel 4.5MB serverless limits (HTTP 413 "Request Entity Too Large").
 *
 * @param {File} file - File object from input
 * @param {Object} options
 * @param {string} [options.folder='ecom-v2/categories'] - Destination folder in Supabase bucket
 * @param {string} [options.bucket='website-assets'] - Supabase storage bucket
 * @param {boolean} [options.preserveFormat=false] - Whether to force PNG format preservation
 * @param {number} [options.maxSizeMB=1.2] - Target maximum size in MB for compression
 * @param {number} [options.maxWidthOrHeight=1800] - Max dimension for resized image
 * @param {number} [options.targetWidth] - Optional exact output canvas width in px
 * @param {number} [options.targetHeight] - Optional exact output canvas height in px
 * @returns {Promise<string>} Public URL of uploaded asset
 */
export async function uploadClientMedia(file, options = {}) {
    if (!file) throw new Error('No file provided for upload');

    const {
        folder = 'ecom-v2/categories',
        bucket = 'website-assets',
        preserveFormat = false,
        compressGif = false,
        maxSizeMB = 1.2,
        maxWidthOrHeight = 1800,
        targetWidth,
        targetHeight,
        onStats
    } = options;

    let fileToUpload = file;

    // Detect file type
    const mimeType = file.type || '';
    const fileName = file.name || '';
    const isImage = mimeType.startsWith('image/') || /\.(jpg|jpeg|png|webp|bmp)$/i.test(fileName);
    const isGif = mimeType === 'image/gif' || /\.gif$/i.test(fileName);
    const isSvg = mimeType === 'image/svg+xml' || /\.svg$/i.test(fileName);

    // Resize & compress raster images (skip animated GIFs and SVGs)
    if (isImage && !isGif && !isSvg) {
        const baseName = (fileName || `image_${Date.now()}`).replace(/\.[^/.]+$/, '');
        if (targetWidth && targetHeight) {
            try {
                const targetMime = preserveFormat ? 'image/png' : 'image/webp';
                const ext = preserveFormat ? 'png' : 'webp';
                const resizedBlob = await resizeImageToExactCanvas(file, targetWidth, targetHeight, targetMime);
                fileToUpload = new File([resizedBlob], `${baseName}.${ext}`, { type: targetMime });
            } catch (resizeErr) {
                console.warn('[uploadClientMedia] Exact canvas resize failed, falling back to browser-image-compression:', resizeErr);
                try {
                    const targetMime = preserveFormat ? 'image/png' : 'image/webp';
                    const ext = preserveFormat ? 'png' : 'webp';
                    const compressedBlob = await imageCompression(file, {
                        maxSizeMB: maxSizeMB || 0.2,
                        maxWidthOrHeight: Math.max(targetWidth, targetHeight),
                        useWebWorker: true,
                        fileType: targetMime,
                        initialQuality: 0.85
                    });
                    fileToUpload = new File([compressedBlob], `${baseName}.${ext}`, { type: targetMime });
                } catch (compErr) {
                    console.warn('[uploadClientMedia] Client compression failed or skipped, trying raw upload:', compErr);
                    fileToUpload = file;
                }
            }
        } else {
            try {
                // Unless preserveFormat is explicitly true (e.g. transparent icons), convert to modern WebP for 80-95% compression
                const targetMime = preserveFormat ? (mimeType || 'image/png') : 'image/webp';
                const targetFileName = preserveFormat ? fileName : `${baseName}.webp`;

                const compOptions = {
                    maxSizeMB: maxSizeMB || 0.2, // Default 200 KB target
                    maxWidthOrHeight: maxWidthOrHeight || 1400,
                    useWebWorker: true,
                    fileType: targetMime,
                    initialQuality: 0.82
                };
                const compressedBlob = await imageCompression(file, compOptions);
                fileToUpload = new File([compressedBlob], targetFileName, {
                    type: targetMime
                });
            } catch (compErr) {
                console.warn('[uploadClientMedia] Client compression failed or skipped, trying raw upload:', compErr);
                fileToUpload = file;
            }
        }
    }

    // ── STRATEGY 1: Direct Signed Upload to Supabase Storage ──
    // Direct upload streams file straight to Supabase CDN/storage without routing bytes
    // through Vercel serverless functions, eliminating the 4.5MB payload limit entirely.
    try {
        const signRes = await fetch('/api/upload/signed-url', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: fileToUpload.name || file.name,
                type: fileToUpload.type || file.type || 'application/octet-stream',
                folder,
                bucket
            })
        });

        if (signRes.ok) {
            const signData = await signRes.json();
            if (signData.success && signData.signedUrl && signData.publicUrl) {
                const putRes = await fetch(signData.signedUrl, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': fileToUpload.type || file.type || 'application/octet-stream'
                    },
                    body: fileToUpload
                });

                if (putRes.ok) {
                    // Server-side Sharp optimization for animated GIFs -> animated WebP (or compressed GIF)
                    if (isGif && compressGif && signData.path) {
                        try {
                            const optRes = await fetch('/api/upload/optimize', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    bucket,
                                    path: signData.path,
                                    folder,
                                    deleteSource: true,
                                    maxDimension: Math.min(1200, maxWidthOrHeight || 1080),
                                    quality: 70
                                })
                            });
                            if (optRes.ok) {
                                const optJson = await optRes.json();
                                if (optJson.success && optJson.url) {
                                    if (typeof onStats === 'function') {
                                        onStats({
                                            originalBytes: optJson.originalBytes || file.size,
                                            compressedBytes: optJson.compressedBytes || file.size,
                                            savedPercent: optJson.savedPercent || 0
                                        });
                                    }
                                    return optJson.url;
                                }
                            }
                        } catch (optErr) {
                            console.warn('[uploadClientMedia] GIF optimization failed, keeping uploaded GIF:', optErr);
                        }
                    }

                    if (typeof onStats === 'function') {
                        const saved = Math.max(0, file.size - fileToUpload.size);
                        onStats({
                            originalBytes: file.size,
                            compressedBytes: fileToUpload.size,
                            savedPercent: file.size > 0 ? Math.round((saved / file.size) * 100) : 0
                        });
                    }
                    return signData.publicUrl;
                }
                console.warn('[uploadClientMedia] Direct signed upload PUT returned', putRes.status, 'trying fallback');
            }
        }
    } catch (signedErr) {
        console.warn('[uploadClientMedia] Signed upload error, falling back to /api/upload:', signedErr);
    }

    // ── STRATEGY 2: Fallback to /api/upload ──
    const MAX_ALLOWED_BYTES = 4.4 * 1024 * 1024;
    if (fileToUpload.size > MAX_ALLOWED_BYTES) {
        const sizeMb = (fileToUpload.size / (1024 * 1024)).toFixed(1);
        throw new Error(`File is too large (${sizeMb} MB). Maximum allowed upload size is 4.5 MB. Please choose a smaller file.`);
    }

    const formData = new FormData();
    formData.append('file', fileToUpload);
    formData.append('bucket', bucket);
    formData.append('folder', folder);
    if (preserveFormat || mimeType.includes('png') || fileName.toLowerCase().endsWith('.png')) {
        formData.append('preserveFormat', 'true');
    }

    const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData
    });

    if (!res.ok) {
        let errorMsg = `Upload failed (Status ${res.status})`;
        try {
            const text = await res.text();
            if (res.status === 413) {
                errorMsg = 'File is too large for the server (limit 4.5MB). Please select a smaller file.';
            } else if (text) {
                try {
                    const parsed = JSON.parse(text);
                    errorMsg = parsed.error || errorMsg;
                } catch {
                    errorMsg = text.length > 200 ? text.slice(0, 200) + '...' : text;
                }
            }
        } catch {
            // keep default errorMsg
        }
        throw new Error(errorMsg);
    }

    const json = await res.json();
    if (!json.success || !json.url) {
        throw new Error(json.error || 'Upload failed: no URL returned');
    }

    return json.url;
}
