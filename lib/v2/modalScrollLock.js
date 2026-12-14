'use client';

import { useEffect } from 'react';

let activeModalLocks = 0;

/**
 * Ref-counted root scroll lock for storefront modals and sheets.
 * Uses a CSS class on <html> instead of mutating inline document.body.style.overflow,
 * keeping <body> scroll-free and avoiding nested scroll container bugs.
 */
export function useModalScrollLock(locked) {
    useEffect(() => {
        if (!locked || typeof document === 'undefined') return;
        activeModalLocks += 1;
        document.documentElement.classList.add('v2-scroll-locked');

        return () => {
            activeModalLocks = Math.max(0, activeModalLocks - 1);
            if (activeModalLocks === 0) {
                document.documentElement.classList.remove('v2-scroll-locked');
            }
        };
    }, [locked]);
}
