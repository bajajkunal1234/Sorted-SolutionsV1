-- ==============================================================================
-- MIGRATION: Allow fractional years_experience (e.g. 1.5, 2.5) on technicians
-- Date: 2026-12-08
-- ==============================================================================

ALTER TABLE public.technicians
    ALTER COLUMN years_experience TYPE NUMERIC(5,1)
    USING years_experience::numeric;

NOTIFY pgrst, 'reload schema';
