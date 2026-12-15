'use client';

import { X, ShoppingCart } from 'lucide-react';
import { useV2Cart } from './CartContext';
import CartSummaryBody from './CartSummaryBody';
import { useModalScrollLock } from '@/lib/v2/modalScrollLock';

export default function CartDrawer() {
    const { cartOpen, setCartOpen, totals } = useV2Cart();
    useModalScrollLock(cartOpen);

    if (!cartOpen) return null;

    return (
        <div
            className="v2-backdrop drawer-right"
            role="dialog"
            aria-modal="true"
            aria-label="Service Cart"
            onClick={(e) => {
                if (e.target === e.currentTarget) setCartOpen(false);
            }}
        >
            <div className="v2-sheet">
                <div className="v2-sheet-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <ShoppingCart size={18} color="var(--v2-brand)" />
                        <strong style={{ fontSize: 16 }}>
                            Your Cart {totals.totalCount > 0 ? `(${totals.totalCount})` : ''}
                        </strong>
                    </div>
                    <button
                        type="button"
                        onClick={() => setCartOpen(false)}
                        aria-label="Close cart"
                        style={{
                            border: '1px solid #cbd5e1',
                            background: '#f1f5f9',
                            color: '#0f172a',
                            borderRadius: 999,
                            width: 34,
                            height: 34,
                            display: 'grid',
                            placeItems: 'center',
                            cursor: 'pointer',
                            flexShrink: 0,
                        }}
                    >
                        <X size={17} color="#0f172a" strokeWidth={2.4} />
                    </button>
                </div>
                <div className="v2-sheet-body">
                    <CartSummaryBody onCheckoutClick={() => setCartOpen(false)} />
                </div>
            </div>
        </div>
    );
}
