import { useEffect, useRef } from 'react';
import Lenis from 'lenis';
import { gsap, ScrollTrigger } from '../utils/gsap';

/**
 * useLenis
 * 
 * Custom hook managing a single, application-wide Lenis smooth scroll instance
 * coordinated with GSAP ScrollTrigger:
 * 
 * - Coordinates render loop with gsap.ticker (single unified rAF loop)
 * - Updates ScrollTrigger on every Lenis scroll event
 * - Configures automatic anchor scrolling with sticky navbar offset
 * - Respects prefers-reduced-motion: bypasses smooth scroll if enabled
 * - Safely cleans up ticker callbacks and destroys instance on unmount (React Strict Mode safe)
 * - Zero React state updates on scroll ticks (no unnecessary re-renders)
 */
export function useLenis() {
    const lenisRef = useRef(null);

    useEffect(() => {
        // Respect prefers-reduced-motion: return early and retain native browser scrolling
        const prefersReducedMotion =
            typeof window !== 'undefined' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (prefersReducedMotion) {
            return;
        }

        let lenisInstance = null;
        let tickerCallback = null;

        try {
            lenisInstance = new Lenis({
                duration: 1.2,
                easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
                orientation: 'vertical',
                gestureOrientation: 'vertical',
                smoothWheel: true,
                touchMultiplier: 1.5,
                anchors: {
                    offset: -60, // account for sticky header offset
                },
            });

            lenisRef.current = lenisInstance;
            window.__lenis = lenisInstance;

            // Reset scroll position to top on initialization and page refresh
            window.scrollTo(0, 0);
            lenisInstance.scrollTo(0, { immediate: true });

            // Synchronize Lenis scroll position with GSAP ScrollTrigger
            lenisInstance.on('scroll', ScrollTrigger.update);

            // Drive Lenis via GSAP's ticker for unified animation frame synchronization
            tickerCallback = (time) => {
                lenisInstance.raf(time * 1000);
            };

            gsap.ticker.add(tickerCallback);
            gsap.ticker.lagSmoothing(0);
        } catch (error) {
            console.warn('Lenis smooth scrolling failed to initialize; falling back to native scrolling.', error);
            return;
        }

        const handleBeforeUnload = () => {
            window.scrollTo(0, 0);
        };
        window.addEventListener('beforeunload', handleBeforeUnload);

        // Cleanup: remove ticker listener, destroy Lenis instance on unmount
        return () => {
            if (tickerCallback) {
                gsap.ticker.remove(tickerCallback);
            }
            if (lenisInstance) {
                lenisInstance.destroy();
            }
            lenisRef.current = null;
            if (window.__lenis === lenisInstance) {
                delete window.__lenis;
            }
            window.removeEventListener('beforeunload', handleBeforeUnload);
        };
    }, []);

    return lenisRef;
}
