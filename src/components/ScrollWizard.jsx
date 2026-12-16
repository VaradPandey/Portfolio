import React, { useRef, useEffect, useCallback } from 'react';
import { ScrollTrigger } from '../utils/gsap';
import mageWalkAsset from '../assets/mage_walk.png';
import mageIdleAsset from '../assets/mage_idle.png';
import mageThinkingAsset from '../assets/mage_thinking.png';
import { triggerPixelGlitch } from '../utils/pixelGlitch';

/**
 * ScrollWizard
 *
 * A scroll-controlled pixel-art wizard companion for DevHut.
 * Travels horizontally near the bottom of the viewport using compositor-only
 * translate3d transforms for both travel and sprite-sheet frame stepping.
 */
export default function ScrollWizard() {
    const trackerRef = useRef(null);
    const spriteRef = useRef(null);
    const walkFrameRef = useRef(null);
    const idleFrameRef = useRef(null);
    const thinkingFrameRef = useRef(null);
    const stopTimeoutRef = useRef(null);
    const facingRef = useRef('left');
    const progressRef = useRef(0);
    const isWalkingRef = useRef(false);
    const isHoveredRef = useRef(false);
    const isFocusedRef = useRef(false);
    const viewportWidthRef = useRef(typeof window !== 'undefined' ? window.innerWidth : 1440);

    // Apply horizontal position and direction to the DOM using cached viewport width
    const updatePosition = useCallback((progress, facing) => {
        if (!trackerRef.current || !spriteRef.current) return;

        const clampedProgress = Math.max(0, Math.min(1, progress));
        progressRef.current = clampedProgress;

        const vw = viewportWidthRef.current;
        const isNarrow = vw < 768;
        const spriteSize = isNarrow ? 96 : 140;
        const rightMargin = isNarrow ? 16 : 28;
        const leftMargin = isNarrow ? 16 : 28;

        const startX = vw - rightMargin - spriteSize;
        const endX = leftMargin;
        const currentX = startX - clampedProgress * (startX - endX);

        trackerRef.current.style.transform = `translate3d(${currentX}px, 0, 0)`;
        spriteRef.current.style.transform = `scaleX(${facing === 'left' ? -1 : 1})`;
    }, []);

    // Centralized animation state coordinator
    const applyAnimationState = useCallback(() => {
        if (!trackerRef.current || !walkFrameRef.current || !idleFrameRef.current || !thinkingFrameRef.current) return;

        const isThinking = isHoveredRef.current || isFocusedRef.current;

        if (isThinking) {
            trackerRef.current.classList.add('is-thinking');
            trackerRef.current.classList.remove('is-walking', 'is-idle');
            thinkingFrameRef.current.classList.add('active');
            walkFrameRef.current.classList.remove('active');
            idleFrameRef.current.classList.remove('active');
        } else if (isWalkingRef.current) {
            trackerRef.current.classList.add('is-walking');
            trackerRef.current.classList.remove('is-thinking', 'is-idle');
            walkFrameRef.current.classList.add('active');
            thinkingFrameRef.current.classList.remove('active');
            idleFrameRef.current.classList.remove('active');
        } else {
            trackerRef.current.classList.add('is-idle');
            trackerRef.current.classList.remove('is-thinking', 'is-walking');
            idleFrameRef.current.classList.add('active');
            thinkingFrameRef.current.classList.remove('active');
            walkFrameRef.current.classList.remove('active');
        }
    }, []);

    const setWalkingState = useCallback((walking) => {
        isWalkingRef.current = walking;
        applyAnimationState();
    }, [applyAnimationState]);

    const handlePointerEnter = useCallback(() => {
        isHoveredRef.current = true;
        applyAnimationState();
    }, [applyAnimationState]);

    const handlePointerLeave = useCallback(() => {
        isHoveredRef.current = false;
        if (spriteRef.current && document.activeElement === spriteRef.current) {
            spriteRef.current.blur();
        }
        isFocusedRef.current = false;
        applyAnimationState();
        updatePosition(progressRef.current, facingRef.current);
    }, [applyAnimationState, updatePosition]);

    const handleMouseDown = useCallback((e) => {
        e.preventDefault();
    }, []);

    const handleFocus = useCallback(() => {
        isFocusedRef.current = true;
        applyAnimationState();
    }, [applyAnimationState]);

    const handleBlur = useCallback(() => {
        isFocusedRef.current = false;
        applyAnimationState();
        updatePosition(progressRef.current, facingRef.current);
    }, [applyAnimationState, updatePosition]);

    const handleClick = useCallback((e) => {
        if (spriteRef.current) {
            triggerPixelGlitch(spriteRef.current, e);
        }
    }, []);

    const handleKeyDown = useCallback((e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            isFocusedRef.current = !isFocusedRef.current;
            applyAnimationState();
            if (spriteRef.current) {
                triggerPixelGlitch(spriteRef.current);
            }
        }
    }, [applyAnimationState]);

    useEffect(() => {
        viewportWidthRef.current = window.innerWidth;
        setWalkingState(false);
        updatePosition(0, facingRef.current);

        const prefersReducedMotion =
            typeof window !== 'undefined' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        const scrollTriggerInstance = ScrollTrigger.create({
            trigger: document.documentElement,
            start: 'top top',
            end: 'bottom bottom',
            onUpdate: (self) => {
                const currentProgress = self.progress;

                if (self.direction === 1) {
                    facingRef.current = 'left';
                } else if (self.direction === -1) {
                    facingRef.current = 'right';
                }

                updatePosition(currentProgress, facingRef.current);

                if (!prefersReducedMotion) {
                    if (!isWalkingRef.current) {
                        setWalkingState(true);
                    }

                    clearTimeout(stopTimeoutRef.current);
                    stopTimeoutRef.current = setTimeout(() => {
                        setWalkingState(false);
                        updatePosition(progressRef.current, facingRef.current);
                    }, 130);
                }
            },
        });

        let resizeRaf = null;
        const handleResize = () => {
            if (resizeRaf) cancelAnimationFrame(resizeRaf);
            resizeRaf = requestAnimationFrame(() => {
                viewportWidthRef.current = window.innerWidth;
                updatePosition(progressRef.current, facingRef.current);
            });
        };

        window.addEventListener('resize', handleResize, { passive: true });

        const settleTimer = setTimeout(() => {
            viewportWidthRef.current = window.innerWidth;
            updatePosition(0, facingRef.current);
        }, 80);

        return () => {
            clearTimeout(settleTimer);
            clearTimeout(stopTimeoutRef.current);
            if (resizeRaf) cancelAnimationFrame(resizeRaf);
            window.removeEventListener('resize', handleResize);
            scrollTriggerInstance.kill();
        };
    }, [updatePosition, setWalkingState]);

    return (
        <div
            ref={trackerRef}
            className="scroll-wizard-tracker is-idle"
        >
            {/* Subtle warm-yellow floor glow */}
            <div className="scroll-wizard-glow" aria-hidden="true" />

            {/* Interactive sprite container */}
            <div
                ref={spriteRef}
                className="scroll-wizard-sprite-wrapper"
                tabIndex={0}
                role="button"
                aria-label="Wizard companion (hover or focus to ponder)"
                onPointerEnter={handlePointerEnter}
                onPointerLeave={handlePointerLeave}
                onMouseDown={handleMouseDown}
                onFocus={handleFocus}
                onBlur={handleBlur}
                onClick={handleClick}
                onKeyDown={handleKeyDown}
            >
                {/* Walking animation layer (cropped 6 cols x 1 row) */}
                <div
                    ref={walkFrameRef}
                    className="scroll-wizard-frame walk-frame"
                    aria-hidden="true"
                >
                    <img
                        src={mageWalkAsset}
                        alt=""
                        className="scroll-wizard-sheet walk-sheet"
                        draggable={false}
                        decoding="async"
                    />
                </div>

                {/* Idle animation layer (cropped 4 cols x 1 row) */}
                <div
                    ref={idleFrameRef}
                    className="scroll-wizard-frame idle-frame active"
                    aria-hidden="true"
                >
                    <img
                        src={mageIdleAsset}
                        alt=""
                        className="scroll-wizard-sheet idle-sheet"
                        draggable={false}
                        decoding="async"
                    />
                </div>

                {/* Thinking animation layer (4 cols x 1 row) */}
                <div
                    ref={thinkingFrameRef}
                    className="scroll-wizard-frame thinking-frame"
                    aria-hidden="true"
                >
                    <img
                        src={mageThinkingAsset}
                        alt=""
                        className="scroll-wizard-sheet thinking-sheet"
                        draggable={false}
                        decoding="async"
                    />
                </div>
            </div>
        </div>
    );
}
