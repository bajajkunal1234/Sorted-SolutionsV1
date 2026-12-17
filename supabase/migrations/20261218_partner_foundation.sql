-- ==============================================================================
-- MIGRATION: Partner App Foundation, App Isolation, Direct Expenses Ledger & Pipeline Tables
-- Date: 2026-12-18
-- Safe & Idempotent: Preserves all existing Technician App users with app_access = 'technician'.
-- ==============================================================================

-- 1. Strict App Isolation on `technicians` (`technician` vs `service_partner`)
ALTER TABLE public.technicians
    ADD COLUMN IF NOT EXISTS app_access TEXT NOT NULL DEFAULT 'technician',
    ADD COLUMN IF NOT EXISTS pan_number TEXT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'technicians_app_access_check'
    ) THEN
        ALTER TABLE public.technicians
            ADD CONSTRAINT technicians_app_access_check
            CHECK (app_access IN ('technician', 'service_partner'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_technicians_app_access ON public.technicians(app_access);

-- 2. Account Groups & `Direct Expenses > Service Partner Payouts` Ledger
INSERT INTO public.account_groups (id, name, nature, parent, "behavesAsSubLedger")
VALUES
    ('technicians', 'Technicians', 'liabilities', 'sundry-creditors', TRUE),
    ('service-partners', 'Service Partners', 'liabilities', 'sundry-creditors', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.accounts (
    name, sku, type, under, opening_balance, balance_type, status, created_at
)
SELECT
    'Service Partner Payouts',
    'EXP-SP-PAYOUT',
    'expense',
    'direct-expenses',
    0,
    'dr',
    'active',
    NOW()
WHERE NOT EXISTS (
    SELECT 1 FROM public.accounts
    WHERE LOWER(TRIM(name)) = 'service partner payouts'
);

-- 3. Ensure Partner Wallet Table Exists & Expand Transaction Types
CREATE TABLE IF NOT EXISTS public.partner_wallet_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    technician_id UUID NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
    tx_type TEXT NOT NULL DEFAULT 'adjustment',
    amount NUMERIC NOT NULL DEFAULT 0,
    balance_after NUMERIC DEFAULT 0,
    job_id UUID REFERENCES public.jobs(id) ON DELETE SET NULL,
    description TEXT,
    reference_id TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.partner_wallet_transactions
    DROP CONSTRAINT IF EXISTS partner_wallet_transactions_tx_type_check;

ALTER TABLE public.partner_wallet_transactions
    ADD CONSTRAINT partner_wallet_transactions_tx_type_check
    CHECK (tx_type IN (
        'credit_recharge',
        'free_lead_grant',
        'lead_fee_debit',
        'lead_fee_refund',
        'partner_share_credit',
        'cash_collection_debit',
        'inspection_payout',
        'warranty_rework_penalty',
        'warranty_rework_payout',
        'commission_debit',
        'payout',
        'adjustment',
        'refund'
    ));

-- 4. Extend `jobs` Table for Partner Pipeline, Multi-Visit, Warranty & Smart Assign
ALTER TABLE public.jobs
    ADD COLUMN IF NOT EXISTS is_partner_job BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS job_type TEXT DEFAULT 'repair',
    ADD COLUMN IF NOT EXISTS warranty_days INTEGER DEFAULT 0,
    ADD COLUMN IF NOT EXISTS warranty_expires_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS parent_job_id UUID REFERENCES public.jobs(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS repeat_reason TEXT,
    ADD COLUMN IF NOT EXISTS fault_owner TEXT,
    ADD COLUMN IF NOT EXISTS inspection_reason TEXT,
    ADD COLUMN IF NOT EXISTS visit2_scheduled_date DATE,
    ADD COLUMN IF NOT EXISTS visit2_scheduled_slot TEXT,
    ADD COLUMN IF NOT EXISTS visit2_confirmed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS dispatch_mode TEXT,
    ADD COLUMN IF NOT EXISTS offer_expires_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS offered_to_technician_id UUID REFERENCES public.technicians(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS dispatch_candidates JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS settlement_status TEXT DEFAULT 'unsettled',
    ADD COLUMN IF NOT EXISTS settlement_batch_id UUID;

ALTER TABLE public.jobs DROP CONSTRAINT IF EXISTS jobs_status_check;
ALTER TABLE public.jobs ADD CONSTRAINT jobs_status_check
    CHECK (status IN (
        'new_job_request',
        'scheduled',
        'diagnosing_quoting',
        'awaiting_company_approval',
        'quotation_sent',
        'parts_ordered',
        'work_in_progress',
        'cx_reschedule',
        'cancelled',
        'closed'
    )) NOT VALID;

CREATE INDEX IF NOT EXISTS idx_jobs_parent_job ON public.jobs(parent_job_id);
CREATE INDEX IF NOT EXISTS idx_jobs_is_partner ON public.jobs(is_partner_job);
CREATE INDEX IF NOT EXISTS idx_jobs_offered_to ON public.jobs(offered_to_technician_id);
CREATE INDEX IF NOT EXISTS idx_jobs_settlement_status ON public.jobs(settlement_status);

-- 5. Transactional Job OTPs + Admin Time-Bound Override Audit Table
CREATE TABLE IF NOT EXISTS public.job_otps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
    purpose TEXT NOT NULL CHECK (purpose IN (
        'start_job',
        'approve_quote',
        'approve_addon',
        'confirm_visit2',
        'inspection_close',
        'end_job'
    )),
    otp_hash TEXT NOT NULL,
    otp_plain_preview TEXT,
    phone_sent_to TEXT,
    channel TEXT DEFAULT 'app_sms',
    payload_snapshot JSONB DEFAULT '{}'::jsonb,
    is_admin_override BOOLEAN DEFAULT FALSE,
    issued_by_admin TEXT,
    override_reason TEXT,
    attempts INTEGER DEFAULT 0,
    max_attempts INTEGER DEFAULT 5,
    expires_at TIMESTAMPTZ NOT NULL,
    verified_at TIMESTAMPTZ,
    verified_by_technician_id UUID REFERENCES public.technicians(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_job_otps_job_purpose ON public.job_otps(job_id, purpose, created_at DESC);

-- 6. Versioned Quotations & Off-Catalog Company Approval Table
CREATE TABLE IF NOT EXISTS public.quote_revisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
    quotation_id UUID REFERENCES public.quotations(id) ON DELETE SET NULL,
    technician_id UUID REFERENCES public.technicians(id) ON DELETE SET NULL,
    version INTEGER NOT NULL DEFAULT 1,
    revision_type TEXT NOT NULL DEFAULT 'initial' CHECK (revision_type IN ('initial', 'addon', 'inspection', 'warranty_extra')),
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    has_off_catalog_items BOOLEAN DEFAULT FALSE,
    off_catalog_items JSONB DEFAULT '[]'::jsonb,
    subtotal NUMERIC NOT NULL DEFAULT 0,
    additional_amount NUMERIC NOT NULL DEFAULT 0,
    inspection_fee_amount NUMERIC DEFAULT 0,
    inspection_fee_waived BOOLEAN DEFAULT TRUE,
    reason TEXT,
    evidence_photos JSONB DEFAULT '[]'::jsonb,
    company_approval_status TEXT NOT NULL DEFAULT 'not_required' CHECK (company_approval_status IN ('not_required', 'pending', 'approved', 'adjusted', 'rejected')),
    company_reviewed_by TEXT,
    company_reviewed_at TIMESTAMPTZ,
    company_review_notes TEXT,
    customer_approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (customer_approval_status IN ('pending', 'approved', 'declined')),
    customer_approved_at TIMESTAMPTZ,
    customer_approval_channel TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quote_revisions_job ON public.quote_revisions(job_id, version DESC);
CREATE INDEX IF NOT EXISTS idx_quote_revisions_company_pending ON public.quote_revisions(company_approval_status) WHERE company_approval_status = 'pending';

-- 7. 90-Day Warranty Callback Claims & Partner Rework Penalty Ledger Table
CREATE TABLE IF NOT EXISTS public.warranty_claims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
    callback_job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
    original_partner_id UUID REFERENCES public.technicians(id) ON DELETE SET NULL,
    assigned_partner_id UUID REFERENCES public.technicians(id) ON DELETE SET NULL,
    reason_code TEXT NOT NULL,
    reason_label TEXT,
    fault_owner TEXT NOT NULL CHECK (fault_owner IN ('original_partner_workmanship', 'original_partner_part', 'new_unrelated_issue', 'customer_misuse', 'company_dispatch')),
    rework_amount NUMERIC NOT NULL DEFAULT 0,
    penalty_applied BOOLEAN DEFAULT FALSE,
    penalty_settled_at TIMESTAMPTZ,
    admin_notes TEXT,
    reviewed_by TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_warranty_claims_parent ON public.warranty_claims(parent_job_id);
CREATE INDEX IF NOT EXISTS idx_warranty_claims_callback ON public.warranty_claims(callback_job_id);

-- 8. Partner Weekly Settlement Batches
CREATE TABLE IF NOT EXISTS public.partner_settlement_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    technician_id UUID NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
    week_start DATE NOT NULL,
    week_end DATE NOT NULL,
    job_count INTEGER DEFAULT 0,
    gross_invoice_subtotal NUMERIC DEFAULT 0,
    partner_share_earned NUMERIC DEFAULT 0,
    cash_collected_deducted NUMERIC DEFAULT 0,
    lead_fees_net NUMERIC DEFAULT 0,
    warranty_adjustments_net NUMERIC DEFAULT 0,
    inspection_payouts_net NUMERIC DEFAULT 0,
    net_payout_amount NUMERIC NOT NULL DEFAULT 0,
    payment_voucher_id UUID,
    payment_reference TEXT,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'paid', 'cancelled')),
    notes TEXT,
    created_by TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    settled_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_partner_settlements_tech_week ON public.partner_settlement_batches(technician_id, week_end DESC);

-- 9. Smart Assign Offer Audit Log
CREATE TABLE IF NOT EXISTS public.job_dispatch_offers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
    technician_id UUID NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
    rank_order INTEGER NOT NULL DEFAULT 1,
    total_score NUMERIC DEFAULT 0,
    score_breakdown JSONB DEFAULT '{}'::jsonb,
    offer_status TEXT NOT NULL DEFAULT 'offered' CHECK (offer_status IN ('offered', 'accepted', 'rejected', 'expired', 'reassigned')),
    expires_at TIMESTAMPTZ,
    responded_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_job_dispatch_offers_job ON public.job_dispatch_offers(job_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_job_dispatch_offers_tech ON public.job_dispatch_offers(technician_id, offer_status);

-- 10. Row Level Security Policies
ALTER TABLE public.partner_wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_otps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quote_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warranty_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_settlement_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_dispatch_offers ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY['partner_wallet_transactions', 'job_otps', 'quote_revisions', 'warranty_claims', 'partner_settlement_batches', 'job_dispatch_offers']
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS "Service role full access on %I" ON public.%I;', tbl, tbl);
        EXECUTE format('CREATE POLICY "Service role full access on %I" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);', tbl, tbl);
        EXECUTE format('DROP POLICY IF EXISTS "Public read access on %I" ON public.%I;', tbl, tbl);
        EXECUTE format('CREATE POLICY "Public read access on %I" ON public.%I FOR SELECT USING (true);', tbl, tbl);
    END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
