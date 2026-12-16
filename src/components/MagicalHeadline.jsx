import React, { useRef } from 'react';
import { gsap, useGSAP } from '../utils/gsap';

const HEADLINE_STRUCTURE = [
    { text: 'Crafting software with ', isHighlight: false },
    { text: 'code & curiosity', isHighlight: true },
    { text: '.', isHighlight: false },
];

const WORDS = [];
let currentWordChars = [];

HEADLINE_STRUCTURE.forEach((part) => {
    for (const ch of part.text) {
        if (ch === ' ') {
            if (currentWordChars.length > 0) {
                WORDS.push({ type: 'word', chars: currentWordChars });
                currentWordChars = [];
            }
            WORDS.push({ type: 'space', char: ' ' });
        } else {
            currentWordChars.push({ char: ch, isHighlight: part.isHighlight });
        }
    }
});
if (currentWordChars.length > 0) {
    WORDS.push({ type: 'word', chars: currentWordChars });
}

/**
 * Pre-renders a glowing 4-pointed diamond star sprite once to avoid per-frame ctx.shadowBlur
 */
function createStarSprite(color, dpr) {
    const spriteSize = 28;
    const canvas = document.createElement('canvas');
    canvas.width = spriteSize * dpr;
    canvas.height = spriteSize * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const cx = spriteSize / 2;
    const cy = spriteSize / 2;
    const outerR = 7;
    const innerR = outerR * 0.22;
    const spikes = 4;
    let rot = -Math.PI / 2;
    const step = Math.PI / spikes;

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    for (let i = 0; i < spikes; i++) {
        rot += step;
        ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
        rot += step;
        ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.shadowColor = '#ffd76f';
    ctx.shadowBlur = 6;
    ctx.fill();

    return { canvas, spriteSize, outerR };
}

/**
 * MagicalHeadline
 *
 * Pre-measures character bounding boxes to avoid forced synchronous reflows
 * during the typing timeline and uses cached offscreen star sprites.
 */
export default function MagicalHeadline({ onAnimationComplete }) {
    const headlineRef = useRef(null);
    const cursorRef = useRef(null);
    const canvasRef = useRef(null);
    const charRefs = useRef([]);

    charRefs.current = [];

    useGSAP(() => {
        const prefersReducedMotion =
            typeof window !== 'undefined' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (prefersReducedMotion) {
            charRefs.current.forEach((el) => {
                if (el) el.style.opacity = '1';
            });
            if (cursorRef.current) cursorRef.current.style.display = 'none';
            if (canvasRef.current) canvasRef.current.style.display = 'none';
            if (onAnimationComplete) onAnimationComplete();
            return;
        }

        const headlineEl = headlineRef.current;
        const cursorEl = cursorRef.current;
        const canvasEl = canvasRef.current;
        if (!headlineEl || !cursorEl || !canvasEl) return;

        const ctx = canvasEl.getContext('2d');
        if (!ctx) return;

        const isMobile = window.innerWidth < 768;
        const PADDING = 40;
        const dpr = Math.min(2, window.devicePixelRatio || 1);

        const chars = charRefs.current.filter(Boolean);
        let headWidth = 0;
        let headHeight = 0;
        let charCoords = [];

        // Batch all DOM reads together before any writes (zero layout thrashing)
        const measureLayout = () => {
            const headRect = headlineEl.getBoundingClientRect();
            headWidth = headRect.width;
            headHeight = headRect.height;

            canvasEl.width = (headWidth + PADDING * 2) * dpr;
            canvasEl.height = (headHeight + PADDING * 2) * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            charCoords = chars.map((el) => {
                const r = el.getBoundingClientRect();
                const cursorHeight = r.height * 0.85;
                return {
                    leftX: r.left - headRect.left,
                    rightX: r.right - headRect.left + 2,
                    y: r.top - headRect.top + (r.height - cursorHeight) / 2,
                    cursorHeight,
                    centerY: r.top - headRect.top + r.height / 2,
                };
            });
        };
        measureLayout();

        const starColors = ['#ffd76f', '#ffe08a', '#fff4c2'];
        const starSprites = starColors.map((c) => createStarSprite(c, dpr));

        const stars = [];
        const streaks = [];
        let isLoopActive = false;
        let animationFrameId = null;

        const spawnStars = (originX, originY, count = 2) => {
            const actualCount = isMobile ? Math.max(1, Math.floor(count / 2)) : count;
            for (let i = 0; i < actualCount; i++) {
                const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.4;
                const speed = 0.6 + Math.random() * 2.0;
                stars.push({
                    x: originX + PADDING + (Math.random() - 0.5) * 6,
                    y: originY + PADDING + (Math.random() - 0.5) * 6,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed - 0.4,
                    size: 3 + Math.random() * 4.5,
                    rotation: Math.random() * Math.PI,
                    rotSpeed: (Math.random() - 0.5) * 0.08,
                    alpha: 1,
                    decay: 0.024 + Math.random() * 0.03,
                    sprite: starSprites[Math.floor(Math.random() * starSprites.length)],
                });
            }
        };

        const spawnStreak = (originX, originY) => {
            if (isMobile && Math.random() > 0.4) return;
            const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
            const length = 16 + Math.random() * 24;
            const cpOffsetX = (Math.random() - 0.5) * 22;
            const cpOffsetY = -8 - Math.random() * 16;

            streaks.push({
                startX: originX + PADDING,
                startY: originY + PADDING,
                cpX: originX + PADDING + cpOffsetX,
                cpY: originY + PADDING + cpOffsetY,
                endX: originX + PADDING + Math.cos(angle) * length,
                endY: originY + PADDING + Math.sin(angle) * length,
                alpha: 0.85,
                decay: 0.035 + Math.random() * 0.025,
                width: 1.2 + Math.random() * 0.8,
            });
        };

        const renderCanvas = () => {
            ctx.clearRect(0, 0, headWidth + PADDING * 2, headHeight + PADDING * 2);

            for (let i = streaks.length - 1; i >= 0; i--) {
                const s = streaks[i];
                ctx.beginPath();
                ctx.moveTo(s.startX, s.startY);
                ctx.quadraticCurveTo(s.cpX, s.cpY, s.endX, s.endY);
                ctx.strokeStyle = `rgba(255, 215, 111, ${s.alpha})`;
                ctx.lineWidth = s.width;
                ctx.stroke();

                s.alpha -= s.decay;
                if (s.alpha <= 0) streaks.splice(i, 1);
            }

            for (let i = stars.length - 1; i >= 0; i--) {
                const p = stars[i];
                const drawScale = p.size / p.sprite.outerR;
                const drawDim = p.sprite.spriteSize * drawScale;

                ctx.save();
                ctx.globalAlpha = Math.max(0, p.alpha);
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rotation);
                ctx.drawImage(p.sprite.canvas, -drawDim / 2, -drawDim / 2, drawDim, drawDim);
                ctx.restore();

                p.x += p.vx;
                p.y += p.vy;
                p.vy += 0.035;
                p.rotation += p.rotSpeed;
                p.alpha -= p.decay;
                if (p.alpha <= 0) stars.splice(i, 1);
            }

            if (stars.length > 0 || streaks.length > 0) {
                animationFrameId = requestAnimationFrame(renderCanvas);
            } else {
                isLoopActive = false;
            }
        };

        const startCanvasLoop = () => {
            if (!isLoopActive) {
                isLoopActive = true;
                animationFrameId = requestAnimationFrame(renderCanvas);
            }
        };

        const updateCursorToCharIndex = (idx) => {
            const coord = charCoords[idx];
            if (!coord) return;

            cursorEl.style.height = `${coord.cursorHeight}px`;
            cursorEl.style.transform = `translate3d(${coord.rightX}px, ${coord.y}px, 0)`;

            spawnStars(coord.rightX, coord.centerY, 2);
            if (Math.random() < 0.4) {
                spawnStreak(coord.rightX, coord.centerY);
            }
            startCanvasLoop();
        };

        if (charCoords[0]) {
            cursorEl.style.height = `${charCoords[0].cursorHeight}px`;
            cursorEl.style.transform = `translate3d(${charCoords[0].leftX}px, ${charCoords[0].y}px, 0)`;
        }

        const typingTracker = { index: -1 };
        let lastRevealed = -1;

        const typeTl = gsap.timeline({
            delay: 0.35,
            onStart: () => {
                measureLayout();
                cursorEl.classList.add('is-typing');
            },
        });

        typeTl.to(typingTracker, {
            index: chars.length - 1,
            duration: 1.6,
            ease: 'none',
            onUpdate: () => {
                const targetIdx = Math.floor(typingTracker.index);
                if (targetIdx <= lastRevealed) return;
                for (let i = lastRevealed + 1; i <= targetIdx; i++) {
                    const el = chars[i];
                    if (el) {
                        el.style.opacity = '1';
                    }
                }
                lastRevealed = targetIdx;
                updateCursorToCharIndex(targetIdx);
            },
            onComplete: () => {
                chars.forEach((c) => {
                    c.style.opacity = '1';
                });

                const lastCoord = charCoords[chars.length - 1];
                if (lastCoord) {
                    spawnStars(lastCoord.rightX, lastCoord.centerY, 14);
                    for (let s = 0; s < 4; s++) {
                        spawnStreak(lastCoord.rightX, lastCoord.centerY);
                    }
                    startCanvasLoop();
                }

                headlineEl.classList.add('glow-pulse');
                cursorEl.classList.remove('is-typing');
                cursorEl.classList.add('is-blinking');

                gsap.to(cursorEl, {
                    opacity: 0,
                    duration: 0.5,
                    delay: 0.7,
                    onComplete: () => {
                        cursorEl.classList.remove('is-blinking');
                    },
                });

                if (onAnimationComplete) {
                    onAnimationComplete();
                }
            },
        });

        const handleResize = () => {
            measureLayout();
        };
        window.addEventListener('resize', handleResize, { passive: true });

        return () => {
            window.removeEventListener('resize', handleResize);
            if (animationFrameId) cancelAnimationFrame(animationFrameId);
            typeTl.kill();
        };
    }, { scope: headlineRef });

    return (
        <h1
            ref={headlineRef}
            className="hero-headline"
            aria-label="Crafting software with code & curiosity."
        >
            <canvas
                ref={canvasRef}
                className="headline-energy-canvas"
                aria-hidden="true"
            />

            <span className="headline-text-stream" aria-hidden="true">
                {WORDS.map((token, wIndex) => {
                    if (token.type === 'space') {
                        return (
                            <span key={`space-${wIndex}`} className="headline-space">
                                {' '}
                            </span>
                        );
                    }

                    return (
                        <span key={`word-${wIndex}`} className="headline-word">
                            {token.chars.map((item, cIndex) => (
                                <span
                                    key={`char-${wIndex}-${cIndex}`}
                                    className={`headline-char ${item.isHighlight ? 'text-highlight' : ''}`}
                                    ref={(el) => {
                                        if (el) charRefs.current.push(el);
                                    }}
                                >
                                    {item.char}
                                </span>
                            ))}
                        </span>
                    );
                })}
            </span>

            <span
                ref={cursorRef}
                className="headline-magic-cursor"
                aria-hidden="true"
            />
        </h1>
    );
}
