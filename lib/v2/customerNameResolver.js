/**
 * Resolves a customer's real display name from `customers` and linked `accounts`
 * so generic placeholders like "Customer 9260" are replaced by the ledger/account
 * name whenever available.
 */

export function isPlaceholderCustomerName(value) {
    const clean = String(value || '').trim();
    if (!clean) return true;
    return /^customer\s+\d{4}$/i.test(clean);
}

export async function resolveAccountForPhone(supabase, rawPhone10, ledgerId = null) {
    if (!supabase) return null;

    if (ledgerId) {
        const { data: linked } = await supabase
            .from('accounts')
            .select('id, name, mobile, phone')
            .eq('id', ledgerId)
            .maybeSingle();
        if (linked?.name && !isPlaceholderCustomerName(linked.name)) {
            return { id: linked.id, name: String(linked.name).trim() };
        }
    }

    const last10 = String(rawPhone10 || '').replace(/\D/g, '').slice(-10);
    if (last10.length !== 10) return null;

    const loosePattern = '%' + last10.split('').join('%') + '%';
    const { data: candidates } = await supabase
        .from('accounts')
        .select('id, name, mobile, phone')
        .or(`mobile.ilike.${loosePattern},phone.ilike.${loosePattern}`)
        .limit(20);

    const matched = (candidates || []).find((acc) => {
        const m10 = String(acc?.mobile || '').replace(/\D/g, '').slice(-10);
        const p10 = String(acc?.phone || '').replace(/\D/g, '').slice(-10);
        return m10 === last10 || p10 === last10;
    });

    if (matched?.name && !isPlaceholderCustomerName(matched.name)) {
        return { id: matched.id, name: String(matched.name).trim() };
    }
    return matched ? { id: matched.id, name: '' } : null;
}

export async function resolveCustomerDisplayName(supabase, customer) {
    if (!customer) return { name: '', ledgerId: null };

    const full = String(customer.full_name || '').trim();
    const short = String(customer.name || '').trim();
    if (full && !isPlaceholderCustomerName(full)) {
        return { name: full, ledgerId: customer.ledger_id || null };
    }
    if (short && !isPlaceholderCustomerName(short)) {
        return { name: short, ledgerId: customer.ledger_id || null };
    }

    const last10 = String(customer.phone || '').replace(/\D/g, '').slice(-10);
    const account = await resolveAccountForPhone(supabase, last10, customer.ledger_id || null).catch(() => null);

    if (account?.name && !isPlaceholderCustomerName(account.name)) {
        // Persist resolved real name back onto customers row so future lookups are instant
        if (supabase && customer.id) {
            const patch = { name: account.name };
            if (!customer.ledger_id && account.id) {
                patch.ledger_id = account.id;
            }
            await supabase
                .from('customers')
                .update(patch)
                .eq('id', customer.id)
                .then(() => {})
                .catch(() => {});
        }
        return { name: account.name, ledgerId: account.id || customer.ledger_id || null };
    }

    return {
        name: full || short || (last10 ? `Customer ${last10.slice(-4)}` : 'Customer'),
        ledgerId: account?.id || customer.ledger_id || null,
    };
}
