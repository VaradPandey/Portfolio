import React, { useMemo } from 'react';
import { siteConfig, getActiveNavLinks } from '../data/siteConfig';
import { resolveSocialLinks } from '../utils/socialLinks';
import { withGlitch } from '../utils/pixelGlitch';
import '../styles/footer.css';

export default function Footer() {
    const activeNavLinks = getActiveNavLinks();

    const displaySocialLinks = useMemo(() => {
        return resolveSocialLinks([], siteConfig.socialLinks);
    }, []);

    const scrollToTop = () => {
        if (typeof window !== 'undefined' && window.__lenis) {
            window.__lenis.scrollTo(0);
        } else {
            window.scrollTo({
                top: 0,
                behavior: 'smooth',
            });
        }
    };

    return (
        <footer className="footer-section" role="contentinfo" aria-label="Site Footer">
            <div className="container-wide">
                <div className={`footer-grid${displaySocialLinks.length === 0 ? ' footer-grid--3col' : ''}`}>
                    {/* Column 1: Brand & Craft */}
                    <div className="footer-col brand-col">
                        <div className="footer-logo">
                            <span className="logo-sparkle" aria-hidden="true">✦</span>
                            <span className="logo-name">{siteConfig.brand.name}</span>
                        </div>
                        <p className="footer-desc">
                            Personal developer portfolio &amp; creative workshop. Built with React, Vite, and custom CSS design tokens.
                        </p>
                        <div className="footer-copyright">
                            © {new Date().getFullYear()} {siteConfig.brand.name}. All rights reserved.
                        </div>
                    </div>

                    {/* Column 2: Navigation Links */}
                    <div className="footer-col">
                        <h4 className="footer-col-title">Navigation</h4>
                        <ul className="footer-links-list">
                            {activeNavLinks.map((link) => (
                                <li key={link.href}>
                                    <a href={link.href} onClick={withGlitch()} className="footer-link">
                                        {link.label}
                                    </a>
                                </li>
                            ))}
                            <li>
                                <a href={siteConfig.contactCTA.href} onClick={withGlitch()} className="footer-link cta-link">
                                    {siteConfig.contactCTA.label} ↗
                                </a>
                            </li>
                        </ul>
                    </div>

                    {/* Column 3: Connect & Profiles */}
                    {displaySocialLinks.length > 0 && (
                        <div className="footer-col">
                            <h4 className="footer-col-title">Connect</h4>
                            <ul className="footer-links-list">
                                {displaySocialLinks.map((item) => (
                                    <li key={item.name}>
                                        <a
                                            href={item.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={withGlitch()}
                                            className="footer-link"
                                            aria-label={`Visit ${item.name} profile`}
                                        >
                                            <span>{item.name}</span>
                                            <span className="link-arrow" aria-hidden="true">↗</span>
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* Column 4: Top Action & Meta */}
                    <div className="footer-col meta-col">
                        <h4 className="footer-col-title">Return</h4>
                        <div className="footer-return-actions">
                            <button
                                type="button"
                                className="back-to-top-button"
                                onClick={withGlitch(scrollToTop)}
                                aria-label="Scroll back to top of page"
                            >
                                <span>Back to Top</span>
                                <span aria-hidden="true">↑</span>
                            </button>
                            <div className="footer-status-pill">
                                <span className="status-dot" aria-hidden="true" />
                                <span className="status-label">{siteConfig.brand.location}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </footer>
    );
}
