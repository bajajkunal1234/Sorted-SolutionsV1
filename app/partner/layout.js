export const metadata = {
    title: 'Sorted Partner – Service Partner App',
    description: 'Manage your jobs, onboarding, targets, availability and earnings with Sorted Solutions.',
    manifest: '/manifest-partner.json',
    robots: {
        index: false,
        follow: false,
    },
    appleWebApp: {
        capable: true,
        statusBarStyle: 'default',
        title: 'Sorted Partner',
    },
    other: {
        'mobile-web-app-capable': 'yes',
    },
};

export const viewport = {
    width: 'device-width',
    initialScale: 1,
    maximumScale: 1,
    userScalable: false,
    viewportFit: 'cover',
    themeColor: '#ffffff',
};

export default function PartnerLayout({ children }) {
    return children;
}
