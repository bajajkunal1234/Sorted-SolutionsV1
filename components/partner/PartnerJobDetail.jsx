'use client';

import { useEffect } from 'react';
import JobDetailView from '@/components/technician/JobDetailView';

/**
 * Full-screen Job Detail view styled for the light Partner App shell.
 * Reuses the full execution state machine in JobDetailView (GPS sharing,
 * arrival pin verification, before/after photos, quotes, invoices, payment,
 * visits log, interactions) without dark bottom-sheet popup chrome.
 */
export default function PartnerJobDetail({
    job,
    onClose,
    onJobUpdate,
    isOnline = true,
    shouldHideAddress = false,
}) {
    useEffect(() => {
        if (typeof window !== 'undefined') {
            window.scrollTo({ top: 0, behavior: 'auto' });
        }
    }, [job?.id]);

    if (!job) return null;

    // Seed display fields from Partner dashboard job object immediately
    // while JobDetailView hydrates full job & interaction details in the background.
    const normalizedJob = {
        ...job,
        customerName: job.customerName || job.customer_name || job.customer?.name || 'Customer',
        mobile: job.mobile || job.customer?.mobile || job.customer?.phone || job.customer_phone || '',
        address: job.address || job.property?.address || '',
        locality: job.locality || job.property?.locality || '',
        city: job.city || job.property?.city || '',
        pincode: job.pincode || job.property?.pincode || '',
        defect: job.defect || job.issue || '',
        description: job.description || [job.category || job.appliance, job.issue].filter(Boolean).join(' · '),
        product: job.product || {
            type: job.category || job.appliance || '',
            brand: job.brand || '',
            name: job.appliance || '',
        },
    };

    return (
        <div
            data-theme="light"
            className="partner-job-detail-root"
            style={{
                width: '100%',
                minHeight: '100dvh',
                backgroundColor: '#f8fafc',
                color: '#0f172a',
                display: 'flex',
                flexDirection: 'column',
                fontFamily: 'var(--font-outfit, Inter, -apple-system, sans-serif)',
            }}
        >
            <style>{`
                .partner-job-detail-root[data-theme="light"] {
                    color-scheme: light;
                    --bg-primary: #ffffff;
                    --bg-secondary: #f8fafc;
                    --bg-tertiary: #f1f5f9;
                    --bg-elevated: #ffffff;
                    --bg-hover: #f1f5f9;
                    --text-primary: #0f172a;
                    --text-secondary: #475569;
                    --text-tertiary: #64748b;
                    --text-inverse: #ffffff;
                    --border-primary: #e2e8f0;
                    --border-secondary: #cbd5e1;
                    --color-primary: #2563eb;
                    --color-primary-dark: #1d4ed8;
                    --color-primary-light: #60a5fa;
                    --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.05);
                    --shadow-md: 0 4px 10px rgba(15, 23, 42, 0.08);
                    --shadow-lg: 0 10px 20px rgba(15, 23, 42, 0.1);
                }
                .partner-job-detail-root[data-theme="light"] .card {
                    background-color: #ffffff;
                    border: 1px solid #e2e8f0;
                    border-radius: 14px;
                    color: #0f172a;
                    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
                }
                .partner-job-detail-root[data-theme="light"] h1,
                .partner-job-detail-root[data-theme="light"] h2,
                .partner-job-detail-root[data-theme="light"] h3,
                .partner-job-detail-root[data-theme="light"] h4 {
                    color: #0f172a;
                }
                .partner-job-detail-root[data-theme="light"] input:not([type="checkbox"]):not([type="radio"]),
                .partner-job-detail-root[data-theme="light"] textarea,
                .partner-job-detail-root[data-theme="light"] select {
                    color: #0f172a;
                    color-scheme: light;
                }
                .partner-job-detail-root .job-tabs-nav::-webkit-scrollbar {
                    display: none;
                }
            `}</style>
            <JobDetailView
                job={normalizedJob}
                onClose={onClose}
                onJobUpdate={onJobUpdate}
                isOnline={isOnline}
                shouldHideAddress={shouldHideAddress}
                fullScreen={true}
                partnerTheme={true}
            />
        </div>
    );
}
