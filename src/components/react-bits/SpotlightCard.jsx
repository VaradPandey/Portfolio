import React, { useRef, useState, useEffect } from 'react';
import '../../styles/spotlight-card.css';

/**
 * SpotlightCard Component (Adapted from React Bits)
 *
 * Updates CSS custom properties directly via DOM ref + rAF instead of triggering
 * React state re-renders on every pointermove pixel.
 */
export default function SpotlightCard({
    children,
    className = '',
    spotlightColor = 'rgba(255, 215, 111, 0.08)',
    spotlightSize = 320,
    ...props
}) {
    const cardRef = useRef(null);
    const layerRef = useRef(null);
    const rectRef = useRef(null);
    const rafRef = useRef(null);
    const pendingPosRef = useRef({ x: 0, y: 0 });
    const [reducedMotion, setReducedMotion] = useState(false);

    useEffect(() => {
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        setReducedMotion(mq.matches);

        const handler = (e) => setReducedMotion(e.matches);
        mq.addEventListener('change', handler);
        return () => {
            mq.removeEventListener('change', handler);
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
        };
    }, []);

    const handlePointerEnter = () => {
        if (reducedMotion || !cardRef.current) return;
        rectRef.current = cardRef.current.getBoundingClientRect();
        if (layerRef.current) {
            layerRef.current.style.opacity = '1';
        }
    };

    const handlePointerMove = (e) => {
        if (reducedMotion || !cardRef.current || !layerRef.current) return;
        const rect = rectRef.current || cardRef.current.getBoundingClientRect();
        rectRef.current = rect;
        pendingPosRef.current.x = e.clientX - rect.left;
        pendingPosRef.current.y = e.clientY - rect.top;

        if (!rafRef.current) {
            rafRef.current = requestAnimationFrame(() => {
                rafRef.current = null;
                if (layerRef.current) {
                    layerRef.current.style.setProperty('--spot-x', `${pendingPosRef.current.x}px`);
                    layerRef.current.style.setProperty('--spot-y', `${pendingPosRef.current.y}px`);
                }
            });
        }
    };

    const handlePointerLeave = () => {
        rectRef.current = null;
        if (layerRef.current) {
            layerRef.current.style.opacity = '0';
        }
    };

    return (
        <div
            ref={cardRef}
            className={`spotlight-card-wrapper ${className}`}
            onPointerMove={handlePointerMove}
            onPointerEnter={handlePointerEnter}
            onPointerLeave={handlePointerLeave}
            {...props}
        >
            {!reducedMotion && (
                <div
                    ref={layerRef}
                    className="spotlight-layer"
                    style={{
                        opacity: 0,
                        '--spot-size': `${spotlightSize}px`,
                        '--spot-color': spotlightColor,
                    }}
                    aria-hidden="true"
                />
            )}
            {children}
        </div>
    );
}
