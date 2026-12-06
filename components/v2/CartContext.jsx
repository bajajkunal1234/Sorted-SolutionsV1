'use client';

import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { calculateCartTotals } from '@/lib/v2/catalogConfig';
import { trackVisitorEvent, identifyVisitor } from '@/lib/v2/trackClick';

const CART_STORAGE_KEY = 'sorted_v2_cart';
const LOCATION_STORAGE_KEY = 'sorted_v2_location';

const CartContext = createContext(null);

export function CartProvider({ children, initialLogos = null, initialCallPhone = null }) {
    const pathname = usePathname();
    const historyStackRef = useRef([]);
    const [prevPath, setPrevPath] = useState(null);
    const [items, setItems] = useState([]);
    const [hydrated, setHydrated] = useState(false);
    const [cartOpen, setCartOpen] = useState(false);
    const [locationModalOpen, setLocationModalOpen] = useState(false);
    const [location, setLocationState] = useState({
        locality: '',
        pincode: '',
        flat: '',
        building: '',
    });
    const [customerSession, setCustomerSession] = useState(null);
    const [callPhoneNumber, setCallPhoneNumber] = useState(initialCallPhone || '+918928895590');
    const [brandLogos, setBrandLogos] = useState(
        initialLogos || {
            dayModeLogo: '/images/logos/logo-day.png',
            darkModeLogo: '/images/logos/logo-dark.png',
            altText: 'Sorted Solutions'
        }
    );

    useEffect(() => {
        if (!pathname) return;
        const stack = historyStackRef.current;
        const top = stack[stack.length - 1];
        if (top !== pathname) {
            if (stack.length >= 2 && stack[stack.length - 2] === pathname) {
                stack.pop();
            } else {
                stack.push(pathname);
            }
            setPrevPath(stack.length >= 2 ? stack[stack.length - 2] : null);
        }
    }, [pathname]);

    useEffect(() => {
        if (!initialLogos || !initialCallPhone) {
            // Fetch dynamic branding/logos & call number from homepage config if not provided by SSR
            fetch('/api/v2/homepage-config')
                .then(res => res.json())
                .then(json => {
                    if (json.success && json.data?.logos && !initialLogos) {
                        setBrandLogos(json.data.logos);
                    }
                    if (json.success && json.data?.callAssist?.phoneNumber && !initialCallPhone) {
                        setCallPhoneNumber(json.data.callAssist.phoneNumber);
                    }
                })
                .catch(() => {});
        }
    }, [initialLogos, initialCallPhone]);

    useEffect(() => {
        try {
            const rawCart = localStorage.getItem(CART_STORAGE_KEY);
            if (rawCart) {
                const parsed = JSON.parse(rawCart);
                if (Array.isArray(parsed)) setItems(parsed);
            }

            const rawLoc = localStorage.getItem(LOCATION_STORAGE_KEY);
            if (rawLoc) {
                const parsedLoc = JSON.parse(rawLoc);
                if (parsedLoc && typeof parsedLoc === 'object') setLocationState(parsedLoc);
            }

            const rawCustomer = localStorage.getItem('customerData');
            const customerId = localStorage.getItem('customerId');
            if (rawCustomer) {
                setCustomerSession({
                    ...JSON.parse(rawCustomer),
                    customerId: customerId || JSON.parse(rawCustomer)?.id,
                });
            }
        } catch (_) {
            // Safe fallback if localStorage unavailable
        } finally {
            setHydrated(true);
        }
    }, []);

    useEffect(() => {
        if (!hydrated) return;
        try {
            localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
        } catch (_) {}
    }, [items, hydrated]);

    const saveLocation = useCallback((nextLoc) => {
        setLocationState(prev => {
            const merged = { ...prev, ...nextLoc };
            try {
                localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(merged));
            } catch (_) {}
            return merged;
        });
    }, []);

    const refreshCustomerSession = useCallback(() => {
        try {
            const rawCustomer = localStorage.getItem('customerData');
            const customerId = localStorage.getItem('customerId');
            if (rawCustomer) {
                const parsed = JSON.parse(rawCustomer);
                setCustomerSession({ ...parsed, customerId: customerId || parsed?.id });
            } else {
                setCustomerSession(null);
            }
        } catch (_) {}
    }, []);

    const saveCustomerSession = useCallback((user) => {
        if (!user?.id) return;
        const payload = { ...user, role: 'customer', token: 'sorted-auth-v2' };
        const serialized = JSON.stringify(payload);
        try {
            localStorage.setItem('user_session', serialized);
            localStorage.setItem('customerData', serialized);
            localStorage.setItem('customerId', String(user.id));
        } catch (_) {}
        setCustomerSession({ ...payload, customerId: String(user.id) });
        identifyVisitor({ id: user.id, name: user.name, phone: user.phone, role: 'customer' });
    }, []);

    const logoutCustomerSession = useCallback(() => {
        trackVisitorEvent('logout', 'Customer signed out');
        try {
            localStorage.removeItem('user_session');
            localStorage.removeItem('customerData');
            localStorage.removeItem('customerId');
        } catch (_) {}
        setCustomerSession(null);
    }, []);

    const addItem = useCallback((service) => {
        if (!service?.id) return;
        const selectedApplianceType = String(
            service.selectedApplianceType || service.applianceType || service.subcategory || ''
        ).trim();
        const selectedApplianceTypeSlug = String(
            service.selectedApplianceTypeSlug || service.applianceTypeSlug || ''
        ).trim();
        trackVisitorEvent('cart_add', `Added ${service.name}`, {
            serviceId: service.id,
            name: service.name,
            price: Number(service.price) || 0,
            category: service.categoryName || service.categorySlug || '',
            ...(selectedApplianceType ? { applianceType: selectedApplianceType } : {}),
        });
        setItems(prev => {
            const idx = prev.findIndex(i => i.id === service.id);
            if (idx > -1) {
                const copy = [...prev];
                copy[idx] = {
                    ...copy[idx],
                    qty: copy[idx].qty + 1,
                    ...(selectedApplianceType && !copy[idx].applianceType
                        ? { applianceType: selectedApplianceType, applianceTypeSlug: selectedApplianceTypeSlug }
                        : {}),
                };
                return copy;
            }
            return [
                ...prev,
                {
                    id: service.id,
                    name: service.name,
                    dbCategory: service.dbCategory || '',
                    categorySlug: service.categorySlug,
                    categoryName: service.categoryName,
                    subcategory: service.subcategory || '',
                    applianceType: selectedApplianceType,
                    applianceTypeSlug: selectedApplianceTypeSlug,
                    subgroup: service.subgroup,
                    price: Number(service.price) || 0,
                    mrp: Number(service.mrp) || Number(service.price) || 0,
                    gstRate: Number(service.gstRate ?? 18),
                    gstApplicable: service.gstApplicable !== false,
                    image: service.image,
                    warrantyNote: service.warrantyNote || '',
                    qty: 1,
                },
            ];
        });
    }, []);

    const incrementItem = useCallback((id) => {
        setItems(prev =>
            prev.map(i => (i.id === id ? { ...i, qty: i.qty + 1 } : i))
        );
    }, []);

    const decrementItem = useCallback((id) => {
        setItems(prev =>
            prev
                .map(i => (i.id === id ? { ...i, qty: i.qty - 1 } : i))
                .filter(i => i.qty > 0)
        );
    }, []);

    const removeItem = useCallback((id) => {
        trackVisitorEvent('cart_remove', 'Removed item from cart', { serviceId: id });
        setItems(prev => prev.filter(i => i.id !== id));
    }, []);

    const clearCart = useCallback(() => {
        setItems([]);
    }, []);

    const getItemQty = useCallback(
        (id) => items.find(i => i.id === id)?.qty || 0,
        [items]
    );

    const totals = useMemo(() => calculateCartTotals(items), [items]);

    const value = useMemo(
        () => ({
            items,
            hydrated,
            totals,
            cartOpen,
            setCartOpen,
            location,
            saveLocation,
            locationModalOpen,
            setLocationModalOpen,
            customerSession,
            refreshCustomerSession,
            saveCustomerSession,
            logoutCustomerSession,
            addItem,
            incrementItem,
            decrementItem,
            removeItem,
            clearCart,
            getItemQty,
            brandLogos,
            setBrandLogos,
            callPhoneNumber,
            setCallPhoneNumber,
            prevPath,
        }),
        [
            items,
            hydrated,
            totals,
            cartOpen,
            location,
            saveLocation,
            locationModalOpen,
            customerSession,
            refreshCustomerSession,
            saveCustomerSession,
            logoutCustomerSession,
            addItem,
            incrementItem,
            decrementItem,
            removeItem,
            clearCart,
            getItemQty,
            brandLogos,
            callPhoneNumber,
            prevPath,
        ]
    );

    return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useV2Cart() {
    const ctx = useContext(CartContext);
    if (!ctx) {
        throw new Error('useV2Cart must be used within CartProvider');
    }
    return ctx;
}
