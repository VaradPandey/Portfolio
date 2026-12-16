import React, { useRef } from 'react';
import SplineSceneWrapper from '../components/SplineSceneWrapper';
import DecryptedText from '../components/react-bits/DecryptedText';
import MagicalHeadline from '../components/MagicalHeadline';
import { siteConfig } from '../data/siteConfig';
import { gsap, useGSAP } from '../utils/gsap';
import { withGlitch } from '../utils/pixelGlitch';
import '../styles/hero.css';

export default function Hero() {
    const heroRef = useRef(null);
    const { role, bio, location, status } = siteConfig.brand;

    useGSAP(() => {
        // Accessibility check: bypass entrance animations if user prefers reduced motion
        if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

        const tl = gsap.timeline({
            defaults: {
                ease: 'power2.out',
                duration: 0.6,
            },
        });

        // 1. Eyebrow label fades in and moves upward slightly
        tl.from('.hero-eyebrow', {
            opacity: 0,
            y: 16,
            duration: 0.5,
        })
        // 2. Supporting paragraph fades in as magical inscription progresses
        .from('.hero-lead', {
            opacity: 0,
            y: 16,
            duration: 0.5,
        }, '+=1.0')
        // 3. CTA buttons enter with short stagger
        .from('.hero-actions .btn-base', {
            opacity: 0,
            y: 12,
            stagger: 0.1,
            duration: 0.45,
        }, '-=0.25')
        // 4. Availability indicator appears
        .from('.status-indicator', {
            opacity: 0,
            y: 10,
            duration: 0.4,
        }, '-=0.2')
        // 5. Potion illustration container fades in and moves upward slightly
        .from('.hero-visual', {
            opacity: 0,
            y: 24,
            duration: 0.75,
        }, '-=0.4');
    }, { scope: heroRef });

    return (
        <section id="hero" ref={heroRef} className="hero-section" aria-label="Introduction">
            <div className="container-wide hero-layout">
                {/* Left / Top: Copy and Actions */}
                <div className="hero-content">
                    <div className="hero-eyebrow">
                        <span className="eyebrow-symbol">✦</span>
                        <DecryptedText
                            text="WELCOME TO THE WORKSHOP"
                            className="eyebrow-text"
                            speed={35}
                            maxIterations={10}
                        />
                    </div>

                    <MagicalHeadline />

                    {role && (
                        <p className="hero-headline-sub" style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: '0.95rem', color: 'var(--color-accent-teal, #5eead4)', marginBottom: 'var(--space-3, 12px)', letterSpacing: '0.02em', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span aria-hidden="true">✦</span>
                            <span>{role}</span>
                        </p>
                    )}

                    <p className="hero-lead">
                        {bio}
                    </p>

                    <div className="hero-actions">
                        <a href="#projects" onClick={withGlitch()} className="btn-base btn-primary">
                            <span>Explore Projects</span>
                            <span aria-hidden="true">↓</span>
                        </a>
                        <a href="#about" onClick={withGlitch()} className="btn-base btn-secondary">
                            <span>About The Craft</span>
                        </a>
                    </div>

                    <div className="hero-meta" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                        <div className="status-indicator">
                            <span className="status-ping" aria-hidden="true" />
                            <span className="status-text">{status}</span>
                        </div>
                        {location && (
                            <div className="status-indicator" style={{ borderColor: 'rgba(139, 92, 246, 0.3)' }}>
                                <span className="status-text" style={{ color: 'var(--color-text-secondary, #cbd5e1)' }}>📍 {location}</span>
                            </div>
                        )}
                    </div>
                </div>

                {/* Right / Bottom: Dedicated 3D Illustration Container */}
                <div className="hero-visual">
                    <SplineSceneWrapper />
                </div>
            </div>
        </section>
    );
}
