import React, { useEffect } from 'react';
import Navbar from './components/Navbar';
import Hero from './sections/Hero';
import About from './sections/About';
import Projects from './sections/Projects';
import Skills from './sections/Skills';
import Experience from './sections/Experience';
import LabNotes from './sections/LabNotes';
import Contact from './sections/Contact';
import Footer from './sections/Footer';
import { siteConfig } from './data/siteConfig';
import { useLenis } from './hooks/useLenis';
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
        });
        return () => cancelAnimationFrame(rafId);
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

                {/* 3. About the Developer & Craft */}
                <About />

                {/* 4. Selected Projects */}
                <Projects />

                {/* 5. Skills & Tools Matrix */}
                <Skills />

                {/* 6. Professional Chronicles & Credentials (rendered when src/data/experience.js has items) */}
                <Experience />

                {/* 7. Lab Notes (Optional feature: toggled via siteConfig.features.enableLabNotes) */}
                {siteConfig.features?.enableLabNotes && <LabNotes />}

                {/* 8. Contact / Spawn Point */}
                <Contact />
            </main>

            {/* 9. Footer */}
            <Footer />
        </div>
    );
}
