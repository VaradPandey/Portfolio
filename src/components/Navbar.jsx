import React, { useState, useMemo } from 'react';
import { siteConfig, getActiveNavLinks } from '../data/siteConfig';
import { experienceData } from '../data/experience';
import { withGlitch } from '../utils/pixelGlitch';
import '../styles/navbar.css';

/**
 * Navbar Component
 * 
 * Fixed/sticky header implementing pill buttons:
 * - Brand wordmark on the left
 * - Dynamically filtered nav links (Lab Notes omitted when feature is disabled, Experience added when present)
 * - Clear Contact CTA on the right
 * - Accessible mobile navigation drawer
 */
export default function Navbar() {
    const [isMenuOpen, setIsMenuOpen] = useState(false);

    const hasCredentials = Boolean(
        experienceData.experience.length > 0 ||
        experienceData.education.length > 0 ||
        experienceData.certifications.length > 0
    );

    const activeNavLinks = useMemo(() => {
        const base = getActiveNavLinks();
        if (hasCredentials) {
            const skillsIdx = base.findIndex(l => l.href === '#skills');
            const insertIdx = skillsIdx !== -1 ? skillsIdx + 1 : base.length;
            const updated = [...base];
            updated.splice(insertIdx, 0, { label: 'Experience', href: '#experience' });
            return updated;
        }
        return base;
    }, [hasCredentials]);

    const toggleMenu = () => {
        setIsMenuOpen(prev => !prev);
    };

    const closeMenu = () => {
        setIsMenuOpen(false);
    };

    const scrollToTop = (e) => {
        e.preventDefault();
        if (typeof window !== 'undefined' && window.__lenis) {
            window.__lenis.scrollTo(0);
        } else {
            window.scrollTo({
                top: 0,
                behavior: 'smooth',
            });
        }
    };

    const handleNavClick = (e, href) => {
        if (href && href.startsWith('#')) {
            const targetEl = document.querySelector(href);
            if (targetEl) {
                e.preventDefault();
                if (typeof window !== 'undefined' && window.__lenis) {
                    window.__lenis.scrollTo(targetEl, { offset: -70 });
                } else {
                    targetEl.scrollIntoView({ behavior: 'smooth' });
                }
            }
        }
    };

    return (
        <header className="navbar-header" role="banner">
            <div className="navbar-container">
                {/* Brand Logo / Wordmark */}
                <a
                    href="#"
                    onClick={withGlitch(scrollToTop)}
                    className="navbar-brand"
                    aria-label="DevHut Homepage - Back to top"
                >
                    <span className="brand-icon" aria-hidden="true">✦</span>
                    <span className="brand-name">{siteConfig.brand.name}</span>
                </a>

                {/* Desktop Pill Navigation Links */}
                <nav className="navbar-desktop-nav" aria-label="Main Navigation">
                    <div className="nav-pill-group">
                        {activeNavLinks.map((link) => (
                            <a
                                key={link.href}
                                href={link.href}
                                onClick={withGlitch((e) => handleNavClick(e, link.href))}
                                className="nav-pill-link"
                            >
                                {link.label}
                            </a>
                        ))}
                    </div>
                </nav>

                {/* Primary Contact CTA (Right) */}
                <div className="navbar-cta-group">
                    <a
                        href={siteConfig.contactCTA.href}
                        onClick={withGlitch()}
                        className="nav-cta-button"
                    >
                        <span>{siteConfig.contactCTA.label}</span>
                        <span className="cta-arrow" aria-hidden="true">↗</span>
                    </a>

                    {/* Mobile Menu Trigger Button */}
                    <button
                        type="button"
                        className="mobile-menu-toggle"
                        onClick={withGlitch(toggleMenu)}
                        aria-expanded={isMenuOpen}
                        aria-controls="mobile-navigation"
                        aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                    >
                        <span className="hamburger-line" />
                        <span className="hamburger-line" />
                    </button>
                </div>
            </div>

            {/* Mobile Navigation Drawer Overlay */}
            {isMenuOpen && (
                <div
                    id="mobile-navigation"
                    className="mobile-drawer-overlay"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Mobile Navigation Menu"
                >
                    <div className="mobile-drawer-content">
                        <div className="mobile-drawer-header">
                            <span className="brand-name">{siteConfig.brand.name}</span>
                            <button
                                type="button"
                                className="mobile-close-button"
                                onClick={withGlitch(closeMenu)}
                                aria-label="Close menu"
                            >
                                ✕
                            </button>
                        </div>

                        <nav className="mobile-nav-links">
                            {activeNavLinks.map((link) => (
                                <a
                                    key={link.href}
                                    href={link.href}
                                    className="mobile-nav-item"
                                    onClick={withGlitch((e) => {
                                        handleNavClick(e, link.href);
                                        closeMenu();
                                    })}
                                >
                                    {link.label}
                                </a>
                            ))}
                            <a
                                href={siteConfig.contactCTA.href}
                                className="mobile-cta-item"
                                onClick={withGlitch(closeMenu)}
                            >
                                {siteConfig.contactCTA.label} ↗
                            </a>
                        </nav>

                        <div className="mobile-drawer-footer">
                            <span className="mobile-footer-text">
                                {siteConfig.brand.status}
                            </span>
                        </div>
                    </div>
                </div>
            )}
        </header>
    );
}
