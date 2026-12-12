-- ==============================================================================
-- MIGRATION: Separate SKU series (SP101...) for Service Partner accounts
-- Under: Sundry Creditors > Service Partners
-- Date: 2026-12-13
-- ==============================================================================

INSERT INTO public.voucher_settings (
    voucher_type,
    label,
    prefix,
    suffix,
    starting_number,
    current_number,
    padding,
    reset_frequency,
    include_year,
    separator,
    format_preview
)
VALUES (
    'account_service_partner',
    'Service Partner Accounts',
    'SP',
    '',
    101,
    101,
    0,
    'never',
    'NONE',
    '',
    'SP101'
)
ON CONFLICT (voucher_type) DO NOTHING;

NOTIFY pgrst, 'reload schema';
