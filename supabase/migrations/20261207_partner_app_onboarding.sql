-- ==============================================================================
-- MIGRATION: Partner App, Self-Onboarding, Tiers, Pincode Coverage & Wallet
-- Date: 2026-12-07
-- ==============================================================================

-- 1. Extend technicians table for 3-tier partner lifecycle & self-onboarding
ALTER TABLE public.technicians
    ADD COLUMN IF NOT EXISTS partner_tier TEXT DEFAULT 'freelance',
    ADD COLUMN IF NOT EXISTS onboarding_status TEXT DEFAULT 'approved',
    ADD COLUMN IF NOT EXISTS onboarding_step INTEGER DEFAULT 1,
    ADD COLUMN IF NOT EXISTS onboarding_data JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS service_pincodes TEXT[] DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS excluded_pincodes TEXT[] DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS base_latitude DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS base_longitude DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS coverage_radius_km NUMERIC DEFAULT 8,
    ADD COLUMN IF NOT EXISTS wallet_balance NUMERIC DEFAULT 0,
    ADD COLUMN IF NOT EXISTS free_leads_remaining INTEGER DEFAULT 5,
    ADD COLUMN IF NOT EXISTS emergency_opt_in BOOLEAN DEFAULT false,
    ADD COLUMN IF NOT EXISTS bank_details JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS quiz_score NUMERIC,
    ADD COLUMN IF NOT EXISTS onboarding_submitted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS onboarding_reviewed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS onboarding_review_notes TEXT;

-- Ensure existing technicians remain marked approved while supporting tier/onboarding constraints
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'technicians_partner_tier_check'
    ) THEN
        ALTER TABLE public.technicians
            ADD CONSTRAINT technicians_partner_tier_check
            CHECK (partner_tier IN ('freelance', 'hybrid', 'salaried'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'technicians_onboarding_status_check'
    ) THEN
        ALTER TABLE public.technicians
            ADD CONSTRAINT technicians_onboarding_status_check
            CHECK (onboarding_status IN ('draft', 'submitted', 'revision_requested', 'approved', 'rejected'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_technicians_partner_tier ON public.technicians(partner_tier);
CREATE INDEX IF NOT EXISTS idx_technicians_onboarding_status ON public.technicians(onboarding_status);

-- 2. Partner Wallet Transactions Ledger
CREATE TABLE IF NOT EXISTS public.partner_wallet_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    technician_id UUID NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
    tx_type TEXT NOT NULL CHECK (tx_type IN ('credit_recharge', 'free_lead_grant', 'lead_fee_debit', 'commission_debit', 'payout', 'adjustment', 'refund')),
    amount NUMERIC NOT NULL DEFAULT 0,
    balance_after NUMERIC DEFAULT 0,
    job_id UUID REFERENCES public.jobs(id) ON DELETE SET NULL,
    description TEXT,
    reference_id TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_partner_wallet_tx_tech ON public.partner_wallet_transactions(technician_id, created_at DESC);

-- 3. Partner Daily Availability Overrides (supports Today / Tomorrow / Calendar strip)
CREATE TABLE IF NOT EXISTS public.partner_availability (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    technician_id UUID NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'unavailable', 'emergency_only')),
    slots JSONB DEFAULT '[]'::jsonb,
    notes TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (technician_id, date)
);

CREATE INDEX IF NOT EXISTS idx_partner_availability_tech_date ON public.partner_availability(technician_id, date);

-- 4. Row Level Security
ALTER TABLE public.partner_wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_availability ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access on partner_wallet_transactions" ON public.partner_wallet_transactions;
CREATE POLICY "Service role full access on partner_wallet_transactions"
    ON public.partner_wallet_transactions FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public read access for partner_wallet_transactions" ON public.partner_wallet_transactions;
CREATE POLICY "Public read access for partner_wallet_transactions"
    ON public.partner_wallet_transactions FOR SELECT USING (true);

DROP POLICY IF EXISTS "Service role full access on partner_availability" ON public.partner_availability;
CREATE POLICY "Service role full access on partner_availability"
    ON public.partner_availability FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public read access for partner_availability" ON public.partner_availability;
CREATE POLICY "Public read access for partner_availability"
    ON public.partner_availability FOR SELECT USING (true);

NOTIFY pgrst, 'reload schema';
