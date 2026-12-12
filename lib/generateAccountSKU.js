/**
 * Shared utility — generates the next sequential SKU for an accounts record.
 * Prefix rules (mirrors the admin accounts POST endpoint):
 *   C  = Customer / Sundry Debtors
 *   SP = Service Partner (under Sundry Creditors > Service Partners)
 *   S  = Supplier / Creditor
 *   B  = Bank
 *   T  = Technician
 *  FA  = Fixed Assets
 *   A  = All others
 *
 * Uses the service-role Supabase client so it can read the accounts table
 * regardless of RLS policies (the anon key is blocked from reading accounts).
 *
 * Used by: /api/admin/accounts (POST), /api/auth/customer/signup, /api/booking
 */
import { createServerSupabase } from '@/lib/supabase-server';
import { getNextVoucherNumber } from '@/lib/voucherNumberService';

function matchSeriesFromToken(token = '') {
    const val = String(token || '').toLowerCase();
    if (!val) return null;
    if (val.includes('customer') || val.includes('debtor')) {
        return { prefix: 'C', voucherType: 'account_customer' };
    }
    if (val.includes('service-partner') || val.includes('service partner') || val === 'service_partner') {
        return { prefix: 'SP', voucherType: 'account_service_partner' };
    }
    if (val.includes('supplier') || val.includes('vendor') || val.includes('creditor')) {
        return { prefix: 'S', voucherType: 'account_supplier' };
    }
    if (val.includes('bank')) {
        return { prefix: 'B', voucherType: 'account_general' };
    }
    if (val.includes('fixed')) {
        return { prefix: 'FA', voucherType: 'account_general' };
    }
    if (val.includes('technician')) {
        return { prefix: 'T', voucherType: 'account_general' };
    }
    return null;
}

export async function generateAccountSKU(type = '', under = '') {
    const supabase = createServerSupabase();
    let series = matchSeriesFromToken(under);

    // If `under` is a custom subgroup whose ID doesn't contain the series keyword,
    // walk up the account_groups parent hierarchy before falling back to `type`.
    if (!series && under) {
        try {
            const { data: groups } = await supabase
                .from('account_groups')
                .select('id, name, parent');
            if (Array.isArray(groups) && groups.length > 0) {
                let currentId = under;
                const visited = new Set();
                while (currentId && !visited.has(currentId)) {
                    visited.add(currentId);
                    const grp = groups.find(g => g.id === currentId);
                    if (!grp) break;
                    series = matchSeriesFromToken(grp.id) || matchSeriesFromToken(grp.name);
                    if (series) break;
                    currentId = grp.parent;
                }
            }
        } catch (groupErr) {
            console.warn('[generateAccountSKU] group hierarchy lookup failed:', groupErr.message);
        }
    }

    if (!series) {
        series = matchSeriesFromToken(type);
    }

    const prefix = series?.prefix || 'A';
    const voucherType = series?.voucherType || 'account_general';

    try {
        if (voucherType) {
            const nextCode = await getNextVoucherNumber(voucherType);
            if (nextCode) return nextCode;
        }

        const { data: existing } = await supabase
            .from('accounts')
            .select('sku')
            .like('sku', `${prefix}%`);

        const baseStart = prefix === 'SP' || prefix === 'C' || prefix === 'S' ? 100 : 100;
        const maxNum = (existing || []).reduce((max, acc) => {
            const raw = acc.sku || '';
            if (!raw.startsWith(prefix)) return max;
            const n = parseInt(raw.slice(prefix.length), 10) || 0;
            return n > max ? n : max;
        }, baseStart);

        return `${prefix}${maxNum + 1}`;
    } catch (e) {
        console.error('[generateAccountSKU] failed, using timestamp fallback:', e.message);
        return `${prefix}${Date.now().toString().slice(-5)}`;
    }
}
