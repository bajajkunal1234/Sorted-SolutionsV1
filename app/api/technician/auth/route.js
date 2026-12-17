import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'

export async function POST(request) {
    try {
        const { username, password } = await request.json()

        // Validate input
        if (!username || !password) {
            return NextResponse.json(
                { error: 'Username and password are required' },
                { status: 400 }
            )
        }

        // Fetch technician by username
        const { data: technician, error } = await supabase
            .from('technicians')
            .select('*')
            .eq('username', username)
            .eq('is_active', true)
            .single()

        if (error || !technician || technician.is_fired) {
            return NextResponse.json(
                { error: 'Invalid username or password' },
                { status: 401 }
            )
        }

        if (technician.app_access === 'service_partner') {
            return NextResponse.json(
                { error: 'This account is a Service Partner account. Please log in to the Partner App at /partner.' },
                { status: 403 }
            )
        }

        if (technician.is_blocked) {
            const reasonMsg = technician.show_block_reason_to_partner !== false && technician.blocked_reason_label
                ? `Partner ID blocked: ${technician.blocked_reason_label}`
                : 'Partner ID is blocked by Admin. Please contact Support.';
            return NextResponse.json({ error: reasonMsg }, { status: 403 });
        }

        if ((technician.onboarding_status || 'approved') !== 'approved') {
            return NextResponse.json(
                { error: 'Please complete Partner onboarding & await approval on /partner.' },
                { status: 403 }
            );
        }

        // Verify password (supports both hashed and legacy plain text)
        let isValid = false
        if (technician.password_hash) {
            // Check if it's a bcrypt hash (starts with $2a$ or $2b$)
            if (technician.password_hash.startsWith('$2')) {
                isValid = await bcrypt.compare(password, technician.password_hash)
            } else {
                // Legacy plain text check (will be removed after migration)
                isValid = technician.password_hash === password
            }
        }

        if (!isValid) {
            return NextResponse.json(
                { error: 'Invalid username or password' },
                { status: 401 }
            )
        }

        // Remove sensitive data before sending response
        const { password_hash, ...technicianData } = technician

        // Create session data
        const sessionData = {
            technicianId: technician.id,
            username: technician.username,
            name: technician.name,
            role: 'technician'
        }

        return NextResponse.json({
            success: true,
            technician: technicianData,
            session: sessionData,
            message: 'Login successful'
        })

    } catch (error) {
        console.error('Technician auth error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
