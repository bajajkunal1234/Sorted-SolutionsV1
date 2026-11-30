import { createServerSupabase } from '@/lib/supabase-server';
import sharp from 'sharp';
import { NextResponse } from 'next/server';

export async function POST(request) {
    const supabase = createServerSupabase();
    if (!supabase) return NextResponse.json({ success: false, error: 'No DB connection' }, { status: 500 });

    try {
        const formData = await request.formData();
        const file = formData.get('file');

        if (!file) {
            return NextResponse.json({ success: false, error: 'No file uploaded' }, { status: 400 });
        }

        const bytes = await file.arrayBuffer();
        const rawBuffer = Buffer.from(bytes);

        let buffer = rawBuffer;
        let contentType = file.type || 'image/png';
        let ext = 'png';

        if (contentType === 'image/svg+xml' || (file.name && file.name.toLowerCase().endsWith('.svg'))) {
            contentType = 'image/svg+xml';
            ext = 'svg';
        } else {
            buffer = await sharp(rawBuffer)
                .rotate()
                .resize(300, 150, {
                    fit: 'contain',
                    background: { r: 0, g: 0, b: 0, alpha: 0 }
                })
                .png({ compressionLevel: 9, adaptiveFiltering: true, palette: true })
                .toBuffer();
            contentType = 'image/png';
            ext = 'png';
        }

        const folder = formData.get('folder') || 'brands';
        const fileName = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

        const { data, error } = await supabase.storage
            .from('website-assets')
            .upload(fileName, buffer, { contentType, upsert: false });

        if (error) throw error;

        const { data: { publicUrl } } = supabase.storage
            .from('website-assets')
            .getPublicUrl(fileName);

        return NextResponse.json({ success: true, url: publicUrl });
    } catch (error) {
        console.error('Upload error:', error);
        return NextResponse.json({ success: false, error: error.message || 'Upload failed' }, { status: 500 });
    }
}
