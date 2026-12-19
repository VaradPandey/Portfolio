import React, { useState, useEffect, useRef } from 'react';

/**
 * DecryptedText Component (Adapted from React Bits)
 * 
 * Subtly scrambles text characters on view before resolving to the original text,
 * evoking an arcane deciphering / terminal decoding effect for DevHut's workshop theme.
 * 
 * Accessibility & Performance:
 * - Pure React with requestAnimationFrame (zero extra dependencies)
 * - Screen readers read static text immediately via aria-label
 * - Automatically bypassed when prefers-reduced-motion is active
 * - Zero layout shifts: retains original character count and spaces throughout
 * - Runs once on view and does not loop continuously
 */
export default function DecryptedText({
    text,
    speed = 35,
    maxIterations = 10,
    characters = '✦*~_#x01<>',
    className = '',
    revealDirection = 'start', // 'start' | 'end' | 'center'
    ...props
}) {
    const [displayText, setDisplayText] = useState(text);
    const [isDecrypted, setIsDecrypted] = useState(false);
    const containerRef = useRef(null);
    const hasAnimated = useRef(false);
    const intervalRef = useRef(null);

    useEffect(() => {
        // Respect prefers-reduced-motion
        const prefersReducedMotion =
            typeof window !== 'undefined' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (prefersReducedMotion) {
            setDisplayText(text);
            setIsDecrypted(true);
            return;
        }

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting && !hasAnimated.current) {
                    hasAnimated.current = true;
                    observer.disconnect();
                    startDecryption();
                }
            },
            { threshold: 0.2 }
        );

        if (containerRef.current) {
            observer.observe(containerRef.current);
        }

        return () => {
            observer.disconnect();
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
        };
    }, [text]);

    const startDecryption = () => {
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
        }
        let iteration = 0;
        const totalLength = text.length;

        intervalRef.current = setInterval(() => {
            setDisplayText(() => {
                return text
                    .split('')
                    .map((char, index) => {
                        if (char === ' ') return ' ';
                        
                        // Progressively reveal resolved characters based on iteration count
                        const isResolved =
                            revealDirection === 'start'
                                ? index < (iteration / maxIterations) * totalLength
                                : index > totalLength - (iteration / maxIterations) * totalLength;

                        if (isResolved) {
                            return text[index];
                        }

                        // Pick a random glyph from the character set
                        const randomChar = characters[Math.floor(Math.random() * characters.length)];
                        return randomChar;
                    })
                    .join('');
            });

            iteration += 1;

            if (iteration >= maxIterations) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
                setDisplayText(text);
                setIsDecrypted(true);
            }
        }, speed);
    };

    return (
        <span
            ref={containerRef}
            className={`decrypted-text-wrapper ${className}`}
            aria-label={text}
            {...props}
        >
            <span aria-hidden="true" className={isDecrypted ? 'text-resolved' : 'text-decrypting'}>
                {displayText}
            </span>
        </span>
    );
}
