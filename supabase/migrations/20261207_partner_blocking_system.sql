-- ==============================================================================
-- MIGRATION: Partner ID Blocking System & Audit History
-- Date: 2026-12-07
-- ==============================================================================

ALTER TABLE public.technicians
    ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS blocked_reason_code TEXT,
    ADD COLUMN IF NOT EXISTS blocked_reason_label TEXT,
    ADD COLUMN IF NOT EXISTS blocked_notes TEXT,
    ADD COLUMN IF NOT EXISTS blocked_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS blocked_by TEXT,
    ADD COLUMN IF NOT EXISTS show_block_reason_to_partner BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_technicians_is_blocked ON public.technicians(is_blocked);

CREATE TABLE IF NOT EXISTS public.partner_block_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    technician_id UUID NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
    action TEXT NOT NULL CHECK (action IN ('block', 'unblock')),
    reason_code TEXT,
    reason_label TEXT,
    notes TEXT,
    actor TEXT DEFAULT 'Admin',
    trigger_source TEXT DEFAULT 'manual' CHECK (trigger_source IN ('manual', 'auto_rule')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_partner_block_events_tech
    ON public.partner_block_events(technician_id, created_at DESC);

ALTER TABLE public.partner_block_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access on partner_block_events" ON public.partner_block_events;
CREATE POLICY "Service role full access on partner_block_events"
    ON public.partner_block_events FOR ALL TO service_role USING (true) WITH CHECK (true);

NOTIFY pgrst, 'reload schema';
