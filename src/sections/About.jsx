import React, { useRef } from 'react';
import { siteConfig } from '../data/siteConfig';
import { gsap, useGSAP } from '../utils/gsap';
import { withGlitch, triggerPixelGlitch } from '../utils/pixelGlitch';
import '../styles/about.css';

/**
 * About Section
 * 
 * Personal developer introduction & craft pillars:
 * - Refined editorial layout with dynamic backend profile integration
 * - Preserves craft-pillar concept (01 Architecture, 02 Polish, 03 Curiosity)
 * - Dynamic approved profile biography or default honest fallback
 * 
 * GSAP Scroll Reveals:
 * - Scoped lifecycle with useGSAP
 * - Triggered when section scrolls into view
 * - Respects prefers-reduced-motion
 */
export default function About() {
    const aboutRef = useRef(null);
    const { name, role, bio, location } = siteConfig.brand;

    useGSAP(() => {
        if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

        // Section Header Reveal
        gsap.from('.about-header', {
            scrollTrigger: {
                trigger: '.about-header',
                start: 'top 85%',
                once: true,
            },
            opacity: 0,
            y: 20,
            duration: 0.6,
            ease: 'power2.out',
        });

        // Narrative Editorial Column Reveal
        gsap.from('.about-narrative-column', {
            scrollTrigger: {
                trigger: '.about-content-layout',
                start: 'top 80%',
                once: true,
            },
            opacity: 0,
            y: 24,
            duration: 0.65,
            ease: 'power2.out',
        });

        // Craft Pillars Reveal with Stagger
        gsap.from('.craft-pillar', {
            scrollTrigger: {
                trigger: '.about-pillars-column',
                start: 'top 80%',
                once: true,
            },
            opacity: 0,
            y: 20,
            stagger: 0.12,
            duration: 0.6,
            ease: 'power2.out',
            clearProps: 'transform',
        });
    }, { scope: aboutRef });

    return (
        <section id="about" ref={aboutRef} className="about-section" aria-label="About the Developer">
            <div className="container">
                <div className="about-header">
                    <div className="section-label">✦ THE ALCHEMIST</div>
                    <h2 className="about-title">
                        {role || 'Blending clean engineering with creative craft.'}
                    </h2>
                </div>

                <div className="about-content-layout">
                    {/* Left: Open Editorial Narrative & Editable Bio */}
                    <div className="about-narrative-column">
                        <p className="narrative-lead">
                            I build performant web applications, responsive interfaces, and developer utilities with a strong focus on modular architecture, accessible standards, and visual polish.
                        </p>
                        
                        <div className="editable-bio-card">
                            <div className="editable-bio-meta" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                                <span className="editable-bio-tag">
                                    ✦ Developer Profile
                                </span>
                                {name && name !== 'DevHut' && name !== 'DevHut Developer' && (
                                    <span className="bio-author-badge" style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: '0.78rem', color: 'var(--color-accent-teal, #5eead4)', background: 'rgba(94, 234, 212, 0.1)', padding: '2px 8px', borderRadius: '3px', border: '1px solid rgba(94, 234, 212, 0.25)' }}>
                                        ✦ {name}
                                    </span>
                                )}
                            </div>
                            <p className="editable-bio-text">
                                {bio || 'Introduce yourself in src/data/siteConfig.js: your background, development journey, preferred technologies, and the engineering challenges you enjoy tackling.'}
                            </p>
                        </div>

                        <div className="workshop-ethos">
                            <span className="ethos-pill">✦ Modern Web Standards</span>
                            <span className="ethos-pill">✦ Responsive Architecture</span>
                            <span className="ethos-pill">✦ Micro-Interactions</span>
                            {location && (
                                <span className="ethos-pill" style={{ borderColor: 'rgba(94, 234, 212, 0.3)', color: 'var(--color-accent-teal, #5eead4)' }}>
                                    📍 {location}
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Right: Three Craft Pillars */}
                    <div className="about-pillars-column">
                        <div
                            className="craft-pillar"
                            onClick={withGlitch()}
                            role="button"
                            tabIndex={0}
                            aria-label="Craft pillar 01: Clean Architecture"
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    triggerPixelGlitch(e.currentTarget);
                                }
                            }}
                        >
                            <span className="pillar-index" aria-hidden="true">01</span>
                            <div className="pillar-details">
                                <h3 className="pillar-heading">Clean Architecture</h3>
                                <p className="pillar-body">
                                    Predictable state flows, modular component boundaries, and semantic foundations designed to scale reliably.
                                </p>
                            </div>
                        </div>

                        <div
                            className="craft-pillar"
                            onClick={withGlitch()}
                            role="button"
                            tabIndex={0}
                            aria-label="Craft pillar 02: Visual Polish & UX"
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    triggerPixelGlitch(e.currentTarget);
                                }
                            }}
                        >
                            <span className="pillar-index" aria-hidden="true">02</span>
                            <div className="pillar-details">
                                <h3 className="pillar-heading">Visual Polish & UX</h3>
                                <p className="pillar-body">
                                    Harmonious spacing rhythms, deliberate typographic contrast, and thoughtful micro-states that make software feel alive.
                                </p>
                            </div>
                        </div>

                        <div
                            className="craft-pillar"
                            onClick={withGlitch()}
                            role="button"
                            tabIndex={0}
                            aria-label="Craft pillar 03: Curiosity & Craft"
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    triggerPixelGlitch(e.currentTarget);
                                }
                            }}
                        >
                            <span className="pillar-index" aria-hidden="true">03</span>
                            <div className="pillar-details">
                                <h3 className="pillar-heading">Curiosity & Craft</h3>
                                <p className="pillar-body">
                                    Continuous exploration of modern frontend APIs, animation systems, and creative tools to sharpen the developer toolkit.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
