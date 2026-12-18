import React, { useRef } from 'react';
import SplineSceneWrapper from '../components/SplineSceneWrapper';
import DecryptedText from '../components/react-bits/DecryptedText';
import MagicalHeadline from '../components/MagicalHeadline';
import { siteConfig } from '../data/siteConfig';
import { gsap, useGSAP } from '../utils/gsap';
import '../styles/hero.css';

export default function Hero() {
    const heroRef = useRef(null);
    const { role, bio } = siteConfig.brand;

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
        // 3. 3D spaceship container fades in and moves upward slightly
        .from('.hero-visual', {
            opacity: 0,
            y: 24,
            duration: 0.75,
        }, '-=0.4');
    }, { scope: heroRef });

    return (
        <section id="hero" ref={heroRef} className="hero-section" aria-label="Introduction">
            <div className="container-wide hero-layout">
                {/* Left / Top: Copy */}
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
                </div>

                {/* Right / Bottom: Dedicated 3D Illustration Container */}
                <div className="hero-visual">
                    <SplineSceneWrapper />
                </div>
            </div>
        </section>
    );
}
