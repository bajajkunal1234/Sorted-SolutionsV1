'use client';

import { useState, useMemo } from 'react';
import {
    Plus,
    Trash2,
    Pencil,
    Check,
    X,
    Search,
    Eye,
    RefreshCw,
    CheckCircle2,
    Layers
} from 'lucide-react';

const NEW_GROUP_SENTINEL = '__NEW_GROUP__';

export default function EcomV2RateCardEditor({
    categorySlug,
    categoryName,
    rateCard,
    onChange,
    onSave,
    saving = false
}) {
    const items = Array.isArray(rateCard?.items) ? rateCard.items : [];

    // Collect distinct groups preserving insertion order
    const existingGroups = useMemo(() => {
        const seen = new Set();
        const list = [];
        items.forEach(it => {
            const g = String(it.group || 'General').trim() || 'General';
            if (!seen.has(g)) {
                seen.add(g);
                list.push(g);
            }
        });
        return list;
    }, [items]);

    // Filter state
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedGroupFilter, setSelectedGroupFilter] = useState('ALL');

    // Create new item form state
    const [newName, setNewName] = useState('');
    const [newGroupSelect, setNewGroupSelect] = useState(() => existingGroups[0] || NEW_GROUP_SENTINEL);
    const [newCustomGroup, setNewCustomGroup] = useState('');
    const [newPrice, setNewPrice] = useState('');
    const [newLabour, setNewLabour] = useState('0');
    const [formError, setFormError] = useState('');

    // Inline row edit state
    const [editingId, setEditingId] = useState(null);
    const [editForm, setEditForm] = useState({
        name: '',
        groupSelect: '',
        customGroup: '',
        price: '',
        labour: ''
    });

    const updateRateCard = (patch) => {
        onChange({
            enabled: rateCard?.enabled !== false,
            title: rateCard?.title || `${categoryName || 'Category'} Rate Card`,
            labourNote: rateCard?.labourNote || '',
            items,
            ...patch
        });
    };

    const filteredItems = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return items.filter(it => {
            const grp = String(it.group || 'General').trim() || 'General';
            if (selectedGroupFilter !== 'ALL' && grp !== selectedGroupFilter) return false;
            if (!q) return true;
            return (
                String(it.name || '').toLowerCase().includes(q) ||
                grp.toLowerCase().includes(q)
            );
        });
    }, [items, searchQuery, selectedGroupFilter]);

    const handleAddItem = (e) => {
        e.preventDefault();
        setFormError('');
        const name = newName.trim();
        const group = (newGroupSelect === NEW_GROUP_SENTINEL ? newCustomGroup : newGroupSelect).trim();

        if (!name) {
            setFormError('Item Name is required.');
            return;
        }
        if (!group) {
            setFormError('Item Group is required.');
            return;
        }

        const priceNum = Math.max(0, Math.round(Number(newPrice) || 0));
        const labourNum = Math.max(0, Math.round(Number(newLabour) || 0));

        const newItem = {
            id: `${categorySlug || 'rc'}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name,
            group,
            price: priceNum,
            labour: labourNum
        };

        // Insert right after the last item of that group if the group already exists, otherwise append
        const nextItems = [...items];
        let lastIdx = -1;
        for (let i = nextItems.length - 1; i >= 0; i--) {
            if (String(nextItems[i].group || '').trim() === group) {
                lastIdx = i;
                break;
            }
        }
        if (lastIdx >= 0) {
            nextItems.splice(lastIdx + 1, 0, newItem);
        } else {
            nextItems.push(newItem);
        }

        updateRateCard({ items: nextItems });
        setNewName('');
        setNewPrice('');
        setNewLabour('0');
        if (newGroupSelect === NEW_GROUP_SENTINEL) {
            setNewGroupSelect(group);
            setNewCustomGroup('');
        }
    };

    const startEditing = (item) => {
        const grp = String(item.group || 'General').trim() || 'General';
        const isKnown = existingGroups.includes(grp);
        setEditingId(item.id);
        setEditForm({
            name: item.name || '',
            groupSelect: isKnown ? grp : NEW_GROUP_SENTINEL,
            customGroup: isKnown ? '' : grp,
            price: String(item.price ?? 0),
            labour: String(item.labour ?? 0)
        });
    };

    const cancelEditing = () => {
        setEditingId(null);
    };

    const commitEditing = (itemId) => {
        const name = editForm.name.trim();
        const group = (editForm.groupSelect === NEW_GROUP_SENTINEL ? editForm.customGroup : editForm.groupSelect).trim();
        if (!name || !group) return;

        const priceNum = Math.max(0, Math.round(Number(editForm.price) || 0));
        const labourNum = Math.max(0, Math.round(Number(editForm.labour) || 0));

        const nextItems = items.map(it =>
            it.id === itemId
                ? { ...it, name, group, price: priceNum, labour: labourNum }
                : it
        );
        updateRateCard({ items: nextItems });
        setEditingId(null);
    };

    const handleDeleteItem = (itemId) => {
        const nextItems = items.filter(it => it.id !== itemId);
        updateRateCard({ items: nextItems });
        if (editingId === itemId) setEditingId(null);
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* ── Card 1: General Rate Card Settings ── */}
            <div className="card" style={{
                padding: 20,
                backgroundColor: 'var(--bg-elevated)',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--border-primary)'
            }}>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                    marginBottom: 16
                }}>
                    <div>
                        <h2 style={{ margin: '0 0 4px 0', fontSize: 'var(--font-size-base)', fontWeight: 800 }}>
                            Rate Card Settings ({existingGroups.length} Groups • {items.length} Items)
                        </h2>
                        <p style={{ margin: 0, fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)' }}>
                            Live URL: /services/{categorySlug}/rate-card — Shown when users click &ldquo;Standard rate card&rdquo; on the category page.
                        </p>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                            <input
                                type="checkbox"
                                checked={rateCard?.enabled !== false}
                                onChange={(e) => updateRateCard({ enabled: e.target.checked })}
                            />
                            Clickable on Category Page
                        </label>

                        <a
                            href={`/services/${categorySlug}/rate-card`}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '7px 12px',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--border-primary)',
                                backgroundColor: 'var(--bg-secondary)',
                                color: 'var(--text-secondary)',
                                fontSize: 12,
                                fontWeight: 600,
                                textDecoration: 'none'
                            }}
                        >
                            <Eye size={14} /> Preview Rate Card
                        </a>

                        {onSave && (
                            <button
                                type="button"
                                onClick={onSave}
                                disabled={saving}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    padding: '7px 14px',
                                    borderRadius: 'var(--radius-md)',
                                    backgroundColor: 'var(--exec-accent-bg)',
                                    color: 'var(--exec-accent-text)',
                                    fontSize: 12,
                                    fontWeight: 700,
                                    border: '1px solid var(--exec-accent-border)',
                                    cursor: saving ? 'not-allowed' : 'pointer',
                                    opacity: saving ? 0.7 : 1
                                }}
                            >
                                {saving ? <RefreshCw size={13} className="spin" /> : <CheckCircle2 size={14} />}
                                {saving ? 'Saving...' : 'Save Rate Card'}
                            </button>
                        )}
                    </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5 }}>
                            Rate Card Page Title
                        </label>
                        <input
                            type="text"
                            value={rateCard?.title || ''}
                            onChange={(e) => updateRateCard({ title: e.target.value })}
                            placeholder={`${categoryName} Rate Card`}
                            style={{
                                width: '100%',
                                padding: '8px 12px',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--border-primary)',
                                backgroundColor: 'var(--bg-secondary)',
                                color: 'var(--text-primary)',
                                fontSize: 13
                            }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5 }}>
                            Labour / Policy Note (shown under title)
                        </label>
                        <input
                            type="text"
                            value={rateCard?.labourNote || ''}
                            onChange={(e) => updateRateCard({ labourNote: e.target.value })}
                            placeholder="e.g. Labour charges are extra where applicable..."
                            style={{
                                width: '100%',
                                padding: '8px 12px',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--border-primary)',
                                backgroundColor: 'var(--bg-secondary)',
                                color: 'var(--text-primary)',
                                fontSize: 13
                            }}
                        />
                    </div>
                </div>
            </div>

            {/* ── Card 2: Create New Rate Card Item ── */}
            <div className="card" style={{
                padding: 20,
                backgroundColor: 'var(--bg-elevated)',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--border-primary)'
            }}>
                <h3 style={{ margin: '0 0 12px 0', fontSize: 14, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Plus size={16} color="var(--exec-accent-muted)" /> Add New Rate Card Item
                </h3>

                {formError && (
                    <div style={{
                        padding: '8px 12px',
                        marginBottom: 12,
                        borderRadius: 'var(--radius-sm)',
                        backgroundColor: 'rgba(239,68,68,0.12)',
                        color: '#ef4444',
                        fontSize: 12,
                        fontWeight: 600
                    }}>
                        {formError}
                    </div>
                )}

                <form onSubmit={handleAddItem} style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                    gap: 12,
                    alignItems: 'end'
                }}>
                    <div style={{ gridColumn: 'span 2' }}>
                        <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
                            Item Name *
                        </label>
                        <input
                            type="text"
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            placeholder="e.g. Inverter PCB Repair"
                            style={{
                                width: '100%',
                                padding: '8px 10px',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--border-primary)',
                                backgroundColor: 'var(--bg-secondary)',
                                color: 'var(--text-primary)',
                                fontSize: 13
                            }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
                            Item Group *
                        </label>
                        <select
                            value={newGroupSelect}
                            onChange={(e) => setNewGroupSelect(e.target.value)}
                            style={{
                                width: '100%',
                                padding: '8px 10px',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--border-primary)',
                                backgroundColor: 'var(--bg-secondary)',
                                color: 'var(--text-primary)',
                                fontSize: 13
                            }}
                        >
                            {existingGroups.map(g => (
                                <option key={g} value={g}>{g}</option>
                            ))}
                            <option value={NEW_GROUP_SENTINEL}>+ Create New Group</option>
                        </select>
                        {newGroupSelect === NEW_GROUP_SENTINEL && (
                            <input
                                type="text"
                                value={newCustomGroup}
                                onChange={(e) => setNewCustomGroup(e.target.value)}
                                placeholder="Enter new group name"
                                style={{
                                    width: '100%',
                                    marginTop: 6,
                                    padding: '7px 10px',
                                    borderRadius: 'var(--radius-md)',
                                    border: '1px solid var(--exec-accent-border)',
                                    backgroundColor: 'var(--bg-secondary)',
                                    color: 'var(--text-primary)',
                                    fontSize: 12.5
                                }}
                            />
                        )}
                    </div>

                    <div>
                        <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
                            Price (₹) *
                        </label>
                        <input
                            type="number"
                            min="0"
                            step="1"
                            value={newPrice}
                            onChange={(e) => setNewPrice(e.target.value)}
                            placeholder="0"
                            style={{
                                width: '100%',
                                padding: '8px 10px',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--border-primary)',
                                backgroundColor: 'var(--bg-secondary)',
                                color: 'var(--text-primary)',
                                fontSize: 13
                            }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
                            Labour (₹)
                        </label>
                        <input
                            type="number"
                            min="0"
                            step="1"
                            value={newLabour}
                            onChange={(e) => setNewLabour(e.target.value)}
                            placeholder="0"
                            style={{
                                width: '100%',
                                padding: '8px 10px',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--border-primary)',
                                backgroundColor: 'var(--bg-secondary)',
                                color: 'var(--text-primary)',
                                fontSize: 13
                            }}
                        />
                    </div>

                    <div>
                        <button
                            type="submit"
                            style={{
                                width: '100%',
                                padding: '9px 14px',
                                borderRadius: 'var(--radius-md)',
                                backgroundColor: '#10b981',
                                color: '#ffffff',
                                fontSize: 13,
                                fontWeight: 700,
                                border: 'none',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6
                            }}
                        >
                            <Plus size={15} /> Add Item
                        </button>
                    </div>
                </form>
            </div>

            {/* ── Card 3: Filter & Edit Items Table ── */}
            <div className="card" style={{
                padding: 20,
                backgroundColor: 'var(--bg-elevated)',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--border-primary)'
            }}>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                    marginBottom: 14
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: 1 }}>
                        <div style={{ position: 'relative', minWidth: 220, flex: '1 1 240px', maxWidth: 340 }}>
                            <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search item name or group..."
                                style={{
                                    width: '100%',
                                    padding: '8px 10px 8px 32px',
                                    borderRadius: 'var(--radius-md)',
                                    border: '1px solid var(--border-primary)',
                                    backgroundColor: 'var(--bg-secondary)',
                                    color: 'var(--text-primary)',
                                    fontSize: 13
                                }}
                            />
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Layers size={14} color="var(--text-tertiary)" />
                            <select
                                value={selectedGroupFilter}
                                onChange={(e) => setSelectedGroupFilter(e.target.value)}
                                style={{
                                    padding: '8px 10px',
                                    borderRadius: 'var(--radius-md)',
                                    border: '1px solid var(--border-primary)',
                                    backgroundColor: 'var(--bg-secondary)',
                                    color: 'var(--text-primary)',
                                    fontSize: 13,
                                    maxWidth: 260
                                }}
                            >
                                <option value="ALL">All Groups ({items.length})</option>
                                {existingGroups.map(g => {
                                    const cnt = items.filter(it => (String(it.group || 'General').trim() || 'General') === g).length;
                                    return (
                                        <option key={g} value={g}>
                                            {g} ({cnt})
                                        </option>
                                    );
                                })}
                            </select>
                        </div>
                    </div>

                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>
                        Showing {filteredItems.length} of {items.length} items
                    </div>
                </div>

                <div style={{ overflowX: 'auto', maxHeight: 540, overflowY: 'auto', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-md)' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                        <thead style={{ position: 'sticky', top: 0, backgroundColor: 'var(--bg-secondary)', zIndex: 2 }}>
                            <tr style={{ borderBottom: '1px solid var(--border-primary)', textAlign: 'left' }}>
                                <th style={{ padding: '10px 12px', fontWeight: 700, width: 46 }}>#</th>
                                <th style={{ padding: '10px 12px', fontWeight: 700 }}>Item Name</th>
                                <th style={{ padding: '10px 12px', fontWeight: 700 }}>Item Group</th>
                                <th style={{ padding: '10px 12px', fontWeight: 700, width: 115 }}>Price (₹)</th>
                                <th style={{ padding: '10px 12px', fontWeight: 700, width: 115 }}>Labour (₹)</th>
                                <th style={{ padding: '10px 12px', fontWeight: 700, width: 110, textAlign: 'right' }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredItems.length === 0 ? (
                                <tr>
                                    <td colSpan={6} style={{ padding: 28, textAlign: 'center', color: 'var(--text-tertiary)' }}>
                                        No rate card items found. Add a new item above or clear your filter.
                                    </td>
                                </tr>
                            ) : (
                                filteredItems.map((item, idx) => {
                                    const isEditing = editingId === item.id;
                                    return (
                                        <tr
                                            key={item.id || `${idx}-${item.name}`}
                                            style={{
                                                borderBottom: '1px solid var(--border-primary)',
                                                backgroundColor: isEditing ? 'var(--exec-accent-subtle-bg)' : 'transparent'
                                            }}
                                        >
                                            <td style={{ padding: '9px 12px', color: 'var(--text-tertiary)', fontSize: 12 }}>
                                                {idx + 1}
                                            </td>

                                            <td style={{ padding: '9px 12px', fontWeight: 600 }}>
                                                {isEditing ? (
                                                    <input
                                                        type="text"
                                                        value={editForm.name}
                                                        onChange={(e) => setEditForm(prev => ({ ...prev, name: e.target.value }))}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') { e.preventDefault(); commitEditing(item.id); }
                                                            if (e.key === 'Escape') cancelEditing();
                                                        }}
                                                        style={{
                                                            width: '100%',
                                                            padding: '6px 8px',
                                                            borderRadius: 6,
                                                            border: '1px solid var(--exec-accent-border)',
                                                            backgroundColor: 'var(--bg-secondary)',
                                                            color: 'var(--text-primary)',
                                                            fontSize: 13
                                                        }}
                                                    />
                                                ) : (
                                                    item.name
                                                )}
                                            </td>

                                            <td style={{ padding: '9px 12px', color: 'var(--text-secondary)' }}>
                                                {isEditing ? (
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                                        <select
                                                            value={editForm.groupSelect}
                                                            onChange={(e) => setEditForm(prev => ({ ...prev, groupSelect: e.target.value }))}
                                                            style={{
                                                                width: '100%',
                                                                padding: '6px 8px',
                                                                borderRadius: 6,
                                                                border: '1px solid var(--exec-accent-border)',
                                                                backgroundColor: 'var(--bg-secondary)',
                                                                color: 'var(--text-primary)',
                                                                fontSize: 12.5
                                                            }}
                                                        >
                                                            {existingGroups.map(g => (
                                                                <option key={g} value={g}>{g}</option>
                                                            ))}
                                                            <option value={NEW_GROUP_SENTINEL}>+ New Group</option>
                                                        </select>
                                                        {editForm.groupSelect === NEW_GROUP_SENTINEL && (
                                                            <input
                                                                type="text"
                                                                value={editForm.customGroup}
                                                                onChange={(e) => setEditForm(prev => ({ ...prev, customGroup: e.target.value }))}
                                                                placeholder="Group name"
                                                                style={{
                                                                    width: '100%',
                                                                    padding: '5px 8px',
                                                                    borderRadius: 6,
                                                                    border: '1px solid var(--exec-accent-border)',
                                                                    backgroundColor: 'var(--bg-secondary)',
                                                                    color: 'var(--text-primary)',
                                                                    fontSize: 12
                                                                }}
                                                            />
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span style={{
                                                        display: 'inline-block',
                                                        padding: '2px 8px',
                                                        borderRadius: 4,
                                                        fontSize: 11.5,
                                                        backgroundColor: 'var(--bg-secondary)',
                                                        border: '1px solid var(--border-primary)'
                                                    }}>
                                                        {item.group}
                                                    </span>
                                                )}
                                            </td>

                                            <td style={{ padding: '9px 12px', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                                                {isEditing ? (
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="1"
                                                        value={editForm.price}
                                                        onChange={(e) => setEditForm(prev => ({ ...prev, price: e.target.value }))}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') { e.preventDefault(); commitEditing(item.id); }
                                                            if (e.key === 'Escape') cancelEditing();
                                                        }}
                                                        style={{
                                                            width: '100%',
                                                            padding: '6px 8px',
                                                            borderRadius: 6,
                                                            border: '1px solid var(--exec-accent-border)',
                                                            backgroundColor: 'var(--bg-secondary)',
                                                            color: 'var(--text-primary)',
                                                            fontSize: 13
                                                        }}
                                                    />
                                                ) : (
                                                    `₹${Number(item.price || 0).toLocaleString('en-IN')}`
                                                )}
                                            </td>

                                            <td style={{ padding: '9px 12px', fontVariantNumeric: 'tabular-nums', color: Number(item.labour) > 0 ? 'var(--text-primary)' : 'var(--text-tertiary)' }}>
                                                {isEditing ? (
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="1"
                                                        value={editForm.labour}
                                                        onChange={(e) => setEditForm(prev => ({ ...prev, labour: e.target.value }))}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') { e.preventDefault(); commitEditing(item.id); }
                                                            if (e.key === 'Escape') cancelEditing();
                                                        }}
                                                        style={{
                                                            width: '100%',
                                                            padding: '6px 8px',
                                                            borderRadius: 6,
                                                            border: '1px solid var(--exec-accent-border)',
                                                            backgroundColor: 'var(--bg-secondary)',
                                                            color: 'var(--text-primary)',
                                                            fontSize: 13
                                                        }}
                                                    />
                                                ) : (
                                                    Number(item.labour) > 0 ? `₹${Number(item.labour).toLocaleString('en-IN')}` : '—'
                                                )}
                                            </td>

                                            <td style={{ padding: '9px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                {isEditing ? (
                                                    <div style={{ display: 'inline-flex', gap: 6 }}>
                                                        <button
                                                            type="button"
                                                            onClick={() => commitEditing(item.id)}
                                                            title="Apply"
                                                            style={{
                                                                padding: '5px 8px',
                                                                borderRadius: 6,
                                                                backgroundColor: '#10b981',
                                                                color: '#ffffff',
                                                                border: 'none',
                                                                cursor: 'pointer'
                                                            }}
                                                        >
                                                            <Check size={13} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={cancelEditing}
                                                            title="Cancel"
                                                            style={{
                                                                padding: '5px 8px',
                                                                borderRadius: 6,
                                                                backgroundColor: 'var(--bg-secondary)',
                                                                color: 'var(--text-secondary)',
                                                                border: '1px solid var(--border-primary)',
                                                                cursor: 'pointer'
                                                            }}
                                                        >
                                                            <X size={13} />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <div style={{ display: 'inline-flex', gap: 6 }}>
                                                        <button
                                                            type="button"
                                                            onClick={() => startEditing(item)}
                                                            title="Edit item"
                                                            style={{
                                                                padding: '5px 8px',
                                                                borderRadius: 6,
                                                                backgroundColor: 'var(--bg-secondary)',
                                                                color: 'var(--text-primary)',
                                                                border: '1px solid var(--border-primary)',
                                                                cursor: 'pointer'
                                                            }}
                                                        >
                                                            <Pencil size={13} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteItem(item.id)}
                                                            title="Delete item"
                                                            style={{
                                                                padding: '5px 8px',
                                                                borderRadius: 6,
                                                                backgroundColor: 'rgba(239,68,68,0.1)',
                                                                color: '#ef4444',
                                                                border: 'none',
                                                                cursor: 'pointer'
                                                            }}
                                                        >
                                                            <Trash2 size={13} />
                                                        </button>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
