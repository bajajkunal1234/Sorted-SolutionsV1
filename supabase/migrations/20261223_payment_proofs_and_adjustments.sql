-- Migration: Add payment screenshot, description, and adjusted paid amount tracking
-- Across Day Planner (reminders), Liabilities Tracker (newera_payments), and Rentals (active_rentals)

ALTER TABLE reminders
ADD COLUMN IF NOT EXISTS paid_amount NUMERIC,
ADD COLUMN IF NOT EXISTS payment_description TEXT,
ADD COLUMN IF NOT EXISTS payment_screenshot_url TEXT,
ADD COLUMN IF NOT EXISTS payment_screenshot_name TEXT,
ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;

ALTER TABLE newera_payments
ADD COLUMN IF NOT EXISTS screenshot_url TEXT,
ADD COLUMN IF NOT EXISTS screenshot_name TEXT;

ALTER TABLE active_rentals
ADD COLUMN IF NOT EXISTS rent_proofs JSONB DEFAULT '{}'::jsonb;

NOTIFY pgrst, 'reload schema';
