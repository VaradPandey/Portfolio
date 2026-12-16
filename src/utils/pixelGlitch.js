import { gsap } from './gsap';
import '../styles/pixel-glitch.css';

/**
 * Standardized GSAP glitch animation configuration.
 * Single preset shared across all interactive components regardless of size.
 *
 * Parameters:
 * - Horizontal shake only: alternating sequence bounded between -3.5px and +3.5px
 * - Vertical movement: none (0px, strictly not animated)
 * - Rotation / scale: none (strictly not animated)
 * - Duration: ~250ms (0.25s) across 6 discrete steps settling at the element's resting position
 * - Color accents: Subdued DevHut palette (teal #75beba, pink #f6a2be, yellow #ffd76f),
 *   cleared after 90ms to keep distortion brief and secondary.
 */
export const GLITCH_CONFIG = {
    duration: 0.25, // 250ms total
    steps: [
        {
            x: -3.5,
            filter: 'drop-shadow(1px 0 0 rgba(246, 162, 190, 0.28)) drop-shadow(-1px 0 0 rgba(117, 190, 186, 0.28))',
            duration: 0.045,
        },
        {
            x: 3.5,
            filter: 'drop-shadow(-1px 0 0 rgba(255, 215, 111, 0.25)) drop-shadow(1px 0 0 rgba(117, 190, 186, 0.25))',
            duration: 0.045,
        },
        {
            x: -2.5,
            filter: 'none',
            duration: 0.045,
        },
        {
            x: 2.0,
            filter: 'none',
            duration: 0.045,
        },
        {
            x: -1.0,
            filter: 'none',
            duration: 0.035,
        },
        {
            x: 0,
            filter: 'none',
            duration: 0.035,
        },
    ],
    particleCount: 4,
    particleColors: ['#75beba', '#f6a2be', '#ffd76f', '#8f80ba'],
};

// Keep track of active glitch cleanups per element to avoid overlapping animations
const activeGlitches = new WeakMap();

/**
 * Checks whether the user prefers reduced motion.
 */
function isReducedMotion() {
    return (
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
}

/**
 * Triggers a standardized 250ms horizontal-only pixel-art glitch jitter on an interactive element.
 *
 * Sequence:
 * 1. Checks accessibility (reduced motion).
 * 2. Safely cancels and cleans up any previous glitch running on this element.
 * 3. Settles and clears any conflicting entrance scroll tweens on this element.
 * 4. Preserves exact initial inline styles (transform, filter, opacity, shadow, border, transition).
 * 5. Records baseline horizontal position to shake relative to current state (preserving hover).
 * 6. Temporarily suspends CSS transitions so all elements shake crisply without CSS smoothing.
 * 7. Applies standardized stepped horizontal jitter (3.5px max) without touching y, scale, or rotation.
 * 8. Emits a few tiny discrete square pixel fragments around the click origin.
 * 9. Automatically restores all original styles without accumulating transforms or shifting layout.
 *
 * @param {HTMLElement} element - The clickable element to glitch.
 * @param {MouseEvent|TouchEvent|React.SyntheticEvent} [event] - Optional triggering event for origin coordinates.
 */
export function triggerPixelGlitch(element, event) {
    if (!element || typeof window === 'undefined' || isReducedMotion()) return;

    // If an animation is already running on this element, cancel and safely restore immediately
    if (activeGlitches.has(element)) {
        const cleanupPrev = activeGlitches.get(element);
        cleanupPrev();
    }

    // Kill any conflicting entrance scroll tweens on this element so they don't fight the click
    const activeTweens = gsap.getTweensOf(element);
    if (activeTweens && activeTweens.length > 0) {
        activeTweens.forEach((t) => t.kill());
        gsap.set(element, { y: 0, opacity: 1, clearProps: 'y' });
    }

    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    // Snapshot exact original inline styles for pristine post-animation restoration
    const savedStyles = {
        transform: element.style.transform || '',
        filter: element.style.filter || '',
        opacity: element.style.opacity || '',
        boxShadow: element.style.boxShadow || '',
        borderColor: element.style.borderColor || '',
        outline: element.style.outline || '',
        transition: element.style.transition || '',
        willChange: element.style.willChange || '',
    };

    // Baseline horizontal displacement relative to current state (e.g. hover offset like translateX(4px))
    const baseX = parseFloat(gsap.getProperty(element, 'x')) || 0;

    // Temporarily bypass CSS transitions so GSAP stepped offsets apply crisply across all components
    element.style.transition = 'none';
    element.style.willChange = 'transform, filter';

    // Create temporary container for tiny pixel particles
    const container = document.createElement('div');
    container.className = 'pixel-glitch-container';
    document.body.appendChild(container);

    // Determine burst origin: click coordinates if available, else center of element
    let originX = rect.left + rect.width / 2;
    let originY = rect.top + rect.height / 2;

    if (event && typeof event.clientX === 'number' && event.clientX > 0) {
        originX = event.clientX;
        originY = event.clientY;
    }

    // Spawn tiny, restrained pixel fragments (2px)
    const count = GLITCH_CONFIG.particleCount;
    const colors = GLITCH_CONFIG.particleColors;
    const particles = [];

    for (let i = 0; i < count; i++) {
        const p = document.createElement('div');
        p.className = 'pixel-glitch-particle';
        const color = colors[i % colors.length];

        p.style.backgroundColor = color;
        p.style.width = '2px';
        p.style.height = '2px';
        p.style.opacity = '0.5';
        p.style.left = `${originX}px`;
        p.style.top = `${originY}px`;

        container.appendChild(p);

        // Disperse outward in small stepped distances (6px–10px)
        const angle = (i * (360 / count) + 15) * (Math.PI / 180);
        const distance = 6 + (i % 2) * 3;
        const targetX = Math.round(Math.cos(angle) * distance);
        const targetY = Math.round(Math.sin(angle) * distance);

        particles.push({ element: p, targetX, targetY });
    }

    // Animate particles outward in discrete steps
    particles.forEach(({ element: p, targetX, targetY }) => {
        gsap.to(p, {
            x: targetX,
            y: targetY,
            opacity: 0,
            duration: 0.15,
            ease: 'steps(2)',
        });
    });

    // Cleanup callback guaranteeing complete restoration
    let isCleanedUp = false;
    const cleanup = () => {
        if (isCleanedUp) return;
        isCleanedUp = true;
        activeGlitches.delete(element);
        tl.kill();

        if (container.parentNode) {
            container.parentNode.removeChild(container);
        }

        // Clear only horizontal displacement property without altering vertical or other transforms
        gsap.set(element, { clearProps: 'x' });

        // Restore exact original inline styles
        Object.entries(savedStyles).forEach(([prop, val]) => {
            if (val) {
                element.style[prop] = val;
            } else {
                element.style.removeProperty(prop);
            }
        });
    };

    activeGlitches.set(element, cleanup);

    // Standardized timeline using strictly horizontal x steps (~250ms total)
    const tl = gsap.timeline({
        onComplete: cleanup,
    });

    GLITCH_CONFIG.steps.forEach((step) => {
        tl.to(element, {
            x: baseX + step.x,
            filter: step.filter === 'none' ? (savedStyles.filter || 'none') : step.filter,
            duration: step.duration,
            ease: 'steps(1)',
        });
    });
}

/**
 * Higher-order helper for onClick handlers that triggers pixel glitch without interfering with logic.
 *
 * @param {Function} [handler] - Optional existing click handler to invoke.
 * @returns {Function} Wrapped click handler.
 */
export function withGlitch(handler) {
    return (e) => {
        if (e && e.currentTarget) {
            triggerPixelGlitch(e.currentTarget, e);
        }
        if (typeof handler === 'function') {
            handler(e);
        }
    };
}

