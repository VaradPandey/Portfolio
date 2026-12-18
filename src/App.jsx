import React, { useEffect } from 'react';
import Navbar from './components/Navbar';
import Hero from './sections/Hero';
import Projects from './sections/Projects';
import Skills from './sections/Skills';
import Experience from './sections/Experience';
import LabNotes from './sections/LabNotes';
import Contact from './sections/Contact';
import Footer from './sections/Footer';
import { siteConfig } from './data/siteConfig';
import { useLenis } from './hooks/useLenis';
import { ScrollTrigger } from './utils/gsap';
import ScrollWizard from './components/ScrollWizard';
import CursorSparkleTrail from './components/CursorSparkleTrail';
import FloatingRunes from './components/FloatingRunes';

/**
 * DevHut — Personal Developer Portfolio
 *
 * Application root assembling hardcoded portfolio sections, 3D hero scene,
 * canvas FX layers, and single Lenis smooth-scroll instance.
 */
export default function App() {
    useLenis();

    // Ensure the page always starts at the top when refreshed or loaded
    useEffect(() => {
        if ('scrollRestoration' in window.history) {
            window.history.scrollRestoration = 'manual';
        }
        window.scrollTo(0, 0);
        const rafId = requestAnimationFrame(() => {
            window.scrollTo(0, 0);
            if (window.__lenis) {
                window.__lenis.scrollTo(0, { immediate: true });
            }
            ScrollTrigger.refresh(true);
        });

        let refreshTimer = null;
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(() => {
                refreshTimer = setTimeout(() => ScrollTrigger.refresh(true), 100);
            });
        }

        return () => {
            cancelAnimationFrame(rafId);
            if (refreshTimer) clearTimeout(refreshTimer);
        };
    }, []);

    return (
        <div className="devhut-app">
            {/* Reference-Matched Glitter Cursor Trail */}
            <CursorSparkleTrail />

            {/* Atmospheric Levitating Runes & Syntax Background Layer */}
            <FloatingRunes />

            {/* Scroll-Controlled Pixel Wizard Companion */}
            <ScrollWizard />

            {/* 1. Header / Navigation */}
            <Navbar />

            {/* Main Content Sections */}
            <main id="main-content">
                {/* 2. Hero with 3D Spaceship Scene */}
                <Hero />

                {/* 3. Selected Projects */}
                <Projects />

                {/* 4. Skills & Tools Matrix */}
                <Skills />

                {/* 5. Professional Chronicles & Credentials (rendered when src/data/experience.js has items) */}
                <Experience />

                {/* 6. Lab Notes (Optional feature: toggled via siteConfig.features.enableLabNotes) */}
                {siteConfig.features?.enableLabNotes && <LabNotes />}

                {/* 7. Contact / Spawn Point */}
                <Contact />
            </main>

            {/* 8. Footer */}
            <Footer />
        </div>
    );
}
