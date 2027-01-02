-- ==============================================================================
-- MIGRATION: Non-destructive performance indexes for Admin App & Notifications
-- Date: 2027-01-02
-- Purpose: Zero data modifications. Adds composite, functional, and trigram
--          indexes to eliminate full-table scans on large tables.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Notification bell inbox query (recipient_type + recipient_id sorted by created_at DESC)
CREATE INDEX IF NOT EXISTS idx_app_notifications_recipient_created
    ON public.app_notifications (recipient_type, recipient_id, created_at DESC);

-- Support inbox unread poll & list sorting
CREATE INDEX IF NOT EXISTS idx_support_emails_status_received
    ON public.support_emails (status, received_at DESC);

-- Notification logs audit ordering
CREATE INDEX IF NOT EXISTS idx_notification_logs_sent_at
    ON public.notification_logs (sent_at DESC);

-- Accounts fast duplicate & search lookups
CREATE INDEX IF NOT EXISTS idx_accounts_mobile
    ON public.accounts (mobile);

CREATE INDEX IF NOT EXISTS idx_accounts_lower_name
    ON public.accounts (LOWER(name));

CREATE INDEX IF NOT EXISTS idx_accounts_name_trgm
    ON public.accounts USING gin (name gin_trgm_ops);

-- Jobs list, active view filtering, and property relation
CREATE INDEX IF NOT EXISTS idx_jobs_status_created_at
    ON public.jobs (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_jobs_property_id
    ON public.jobs (property_id);

-- Financial vouchers linked to accounts & jobs
CREATE INDEX IF NOT EXISTS idx_receipt_vouchers_account_id
    ON public.receipt_vouchers (account_id);

CREATE INDEX IF NOT EXISTS idx_receipt_vouchers_job_id
    ON public.receipt_vouchers (job_id);

CREATE INDEX IF NOT EXISTS idx_payment_vouchers_account_id
    ON public.payment_vouchers (account_id);

CREATE INDEX IF NOT EXISTS idx_payment_vouchers_job_id
    ON public.payment_vouchers (job_id);

-- Job OTP override lookup inside JobDetailModal
CREATE INDEX IF NOT EXISTS idx_job_otps_job_created
    ON public.job_otps (job_id, created_at DESC);
