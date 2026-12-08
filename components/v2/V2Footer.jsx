'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Phone, Mail, MapPin, Wrench } from 'lucide-react';
import { trackStorefrontClick } from '@/lib/v2/trackClick';
import SafeEmailLink from '@/components/common/SafeEmailLink';
import './V2Footer.css';

export default function V2Footer() {
    const pathname = usePathname();

    // Do not show full footer on dedicated checkout funnel
    if (pathname === '/checkout') {
        return null;
    }

    return (
        <footer className="v2-footer" aria-label="Website Footer">
            <div className="v2-footer-inner">
                <div className="v2-footer-grid">
                    {/* Column 1: Company Identity & Legal Registration */}
                    <div className="v2-footer-col">
                        <div className="v2-footer-brand-title">Sorted Solutions</div>
                        <div className="v2-footer-brand-unit">A unit of Perfect Trading Company</div>

                        <div className="v2-footer-address-box">
                            <MapPin size={18} className="v2-footer-address-icon" />
                            <div>
                                <strong>Registered Address:</strong><br />
                                A-138, Orchard Corporate Park, Royal Palms, Aarey Milk Colony, Goregaon East, Mumbai, Maharashtra, 400065
                            </div>
                        </div>

                        <div className="v2-footer-reg-details">
                            <div>
                                <strong>Registration / Udyam No:</strong> UDYAM-MH-14-0212678
                            </div>
                            <div>
                                <strong>GSTIN:</strong> 27DJQPB0215Q1ZY
                            </div>
                        </div>
                    </div>

                    {/* Column 2: Quick Links */}
                    <div className="v2-footer-col">
                        <h3>Quick Links</h3>
                        <nav className="v2-footer-links-list" aria-label="Footer navigation">
                            <Link href="/contact" className="v2-footer-link">
                                About Us / Contact Us
                            </Link>
                            <Link href="/terms" className="v2-footer-link">
                                Terms, Cancellations &amp; Warranty
                            </Link>
                            <Link href="/privacy" className="v2-footer-link">
                                Privacy Policy
                            </Link>
                            <Link href="/accessibility" className="v2-footer-link">
                                Accessibility Statement
                            </Link>
                        </nav>
                    </div>

                    {/* Column 3: Contact & Join Our Team */}
                    <div className="v2-footer-col">
                        <h3>Contact Us</h3>
                        <div className="v2-footer-contact-list">
                            <a
                                href="tel:+918928895590"
                                className="v2-footer-contact-item"
                                onClick={() => trackStorefrontClick('call')}
                            >
                                <Phone size={16} />
                                <span>Phone: +91-8928895590</span>
                            </a>
                            <SafeEmailLink
                                prefix="Email: "
                                fallbackText="Contact Support"
                                className="v2-footer-contact-item"
                                icon={<Mail size={16} />}
                            />
                        </div>

                        <h4>Join Our Team</h4>
                        <Link href="/partner" className="v2-footer-join-btn">
                            <Wrench size={15} />
                            <span>Are You A Technician?</span>
                        </Link>
                    </div>
                </div>

                <div className="v2-footer-divider" />

                {/* Statutory Disclaimer */}
                <div className="v2-footer-disclaimer">
                    <p>
                        <strong>Disclaimer:</strong> Sorted Solutions is an independent doorstep appliance repair service.
                        We are not an authorized service center for, nor are we affiliated with, any specific appliance brands or manufacturers.
                        All product names, logos, and brands are property of their respective owners.
                    </p>
                </div>

                {/* Bottom Bar: Copyright */}
                <div className="v2-footer-bottom">
                    <div>
                        © 2026 Perfect Trading Company. All Rights Reserved.
                    </div>
                    <div className="v2-footer-badges">
                        <span>Certified Doorstep Appliance Repair · Mumbai</span>
                    </div>
                </div>
            </div>
        </footer>
    );
}
