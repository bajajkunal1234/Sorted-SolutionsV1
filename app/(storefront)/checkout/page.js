import CheckoutClient from '@/components/v2/CheckoutClient';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Checkout | Sorted Solutions',
    description: 'Complete your appliance repair booking with upfront GST pricing and instant slot confirmation.',
    robots: {
        index: false,
        follow: false,
    },
};

export default function CheckoutPage() {
    return <CheckoutClient />;
}
