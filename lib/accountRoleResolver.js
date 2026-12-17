/**
 * Shared server helper to resolve whether an `accounts` ledger belongs to
 * `Sundry Creditors > Service Partners` ('service_partner'),
 * `Sundry Creditors > Technicians` ('technician'), or neither (null).
 *
 * Avoids misclassifying ordinary suppliers/creditors as technicians or partners.
 */
export function matchRoleToken(raw = '') {
    const val = String(raw || '').trim().toLowerCase();
    if (!val) return null;
    if (
        val.includes('service-partner') ||
        val.includes('service partner') ||
        val.includes('service_partner') ||
        val === 'service-partners' ||
        val === 'service partners'
    ) {
        return 'service_partner';
    }
    if (val.includes('technician')) {
        return 'technician';
    }
    return null;
}

export async function resolveLedgerWorkerRole(supabase, { type, under, under_name } = {}) {
    // Check explicit type / under / under_name tokens first
    const directRole =
        matchRoleToken(type) ||
        matchRoleToken(under_name) ||
        matchRoleToken(under);
    if (directRole) return directRole;

    // Walk up account_groups hierarchy when `under` is a custom subgroup ID
    if (supabase && under) {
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
                    const found = matchRoleToken(grp.id) || matchRoleToken(grp.name);
                    if (found) return found;
                    currentId = grp.parent;
                }
            }
        } catch (err) {
            console.warn('[resolveLedgerWorkerRole] account_groups lookup failed:', err.message);
        }
    }

    return null;
}

export async function findServicePartnerGroupId(supabase) {
    try {
        const { data: groups } = await supabase
            .from('account_groups')
            .select('id, name, parent');

        if (Array.isArray(groups)) {
            const spGroup = groups.find(g => matchRoleToken(g.id) === 'service_partner' || matchRoleToken(g.name) === 'service_partner');
            if (spGroup?.id) return { id: spGroup.id, name: spGroup.name || 'Service Partners' };

            const creditorGroup = groups.find(g => g.id === 'sundry-creditors' || (g.name || '').toLowerCase().includes('sundry creditor'));
            if (creditorGroup?.id) return { id: creditorGroup.id, name: creditorGroup.name || 'Sundry Creditors' };
        }
    } catch {}
    return { id: 'current-liabilities', name: 'Current Liabilities' };
}
