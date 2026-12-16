import React, { useEffect, useRef } from 'react';

/**
 * CursorSparkleTrail (Single Canvas Renderer)
 *
 * Emits crisp, four-pointed diamond star sparkles following pointer movement
 * using pre-rendered offscreen star glow sprites on one fixed canvas.
 *
 * - Zero DOM element creation/destruction on mousemove
 * - Zero CSS drop-shadow filter passes
 * - Automatic rAF pause when no sparkles are active (0% idle overhead)
 * - Disabled on coarse/touch pointers and prefers-reduced-motion
 */
const MIN_DISTANCE = 14;
const MAX_PARTICLES = 38;

const COLOR_PALETTE = [
    '#ffd76f',
    '#ffd76f',
    '#ffe08a',
    '#fff5be',
];

function createStarSprite(color, hasGlint, dpr) {
    const size = 48; // Logical sprite size (plenty of room for 8px glow halo)
    const canvas = document.createElement('canvas');
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;
    const outerR = 12;

    const traceStar = () => {
        ctx.beginPath();
        ctx.moveTo(cx, cy - outerR);
        ctx.quadraticCurveTo(cx, cy, cx - outerR, cy);
        ctx.quadraticCurveTo(cx, cy, cx, cy + outerR);
        ctx.quadraticCurveTo(cx, cy, cx + outerR, cy);
        ctx.quadraticCurveTo(cx, cy, cx, cy - outerR);
        ctx.closePath();
    };

    // Pass 1: Soft ambient golden glow
    traceStar();
    ctx.shadowColor = 'rgba(255, 195, 60, 0.35)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = color;
    ctx.fill();

    // Pass 2: Focused inner glow + star body
    ctx.shadowColor = 'rgba(255, 215, 111, 0.75)';
    ctx.shadowBlur = 3;
    ctx.fill();

    // Pass 3: Optional bright center glint for larger stars
    if (hasGlint) {
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.fill();
    }

    return { canvas, logicalSize: size, starRadiusRatio: (outerR * 2) / size };
}

export default function CursorSparkleTrail() {
    const canvasRef = useRef(null);

    useEffect(() => {
        const prefersReducedMotion =
            typeof window !== 'undefined' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        const isCoarsePointer =
            typeof window !== 'undefined' &&
            window.matchMedia('(pointer: coarse)').matches;

        if (prefersReducedMotion || isCoarsePointer) {
            return;
        }

        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let viewW = window.innerWidth;
        let viewH = window.innerHeight;
        let dpr = Math.min(2, window.devicePixelRatio || 1);

        const resizeCanvas = () => {
            viewW = window.innerWidth;
            viewH = window.innerHeight;
            dpr = Math.min(2, window.devicePixelRatio || 1);
            canvas.width = Math.floor(viewW * dpr);
            canvas.height = Math.floor(viewH * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        resizeCanvas();

        const spriteCache = new Map();
        const getSprite = (color, hasGlint) => {
            const key = `${color}-${hasGlint ? 1 : 0}`;
            if (!spriteCache.has(key)) {
                spriteCache.set(key, createStarSprite(color, hasGlint, dpr));
            }
            return spriteCache.get(key);
        };

        const particles = [];
        const lastPos = { x: null, y: null };
        let rafId = null;

        const render = (now) => {
            ctx.clearRect(0, 0, viewW, viewH);

            for (let i = particles.length - 1; i >= 0; i--) {
                const p = particles[i];
                const elapsed = now - p.startTime;
                const t = elapsed / p.duration;

                if (t >= 1) {
                    particles.splice(i, 1);
                    continue;
                }

                // Cubic-bezier-like ease out for position/scale + opacity curve matching CSS keyframe
                const easeOut = 1 - Math.pow(1 - t, 3);
                let opacity;
                let scale;
                if (t < 0.18) {
                    const k = t / 0.18;
                    opacity = k;
                    scale = 0.2 + 0.8 * k;
                } else if (t < 0.6) {
                    const k = (t - 0.18) / 0.42;
                    opacity = 1 - 0.15 * k;
                    scale = 1 - 0.35 * k;
                } else {
                    const k = (t - 0.6) / 0.4;
                    opacity = 0.85 * (1 - k);
                    scale = 0.65 - 0.47 * k;
                }

                const drawY = p.y + p.drift * easeOut;
                const rotRad = ((p.rotation + p.spin * easeOut) * Math.PI) / 180;
                const drawSize = (p.size / p.sprite.starRadiusRatio) * scale;

                ctx.save();
                ctx.globalAlpha = Math.max(0, opacity);
                ctx.translate(p.x, drawY);
                ctx.rotate(rotRad);
                ctx.drawImage(p.sprite.canvas, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
                ctx.restore();
            }

            if (particles.length > 0) {
                rafId = requestAnimationFrame(render);
            } else {
                rafId = null;
            }
        };

        const ensureLoop = () => {
            if (rafId === null) {
                rafId = requestAnimationFrame(render);
            }
        };

        const spawnStar = (x, y) => {
            while (particles.length >= MAX_PARTICLES) {
                particles.shift();
            }

            const roll = Math.random();
            let size;
            if (roll < 0.55) {
                size = 7 + Math.random() * 3.5;
            } else if (roll < 0.88) {
                size = 11 + Math.random() * 4;
            } else {
                size = 16 + Math.random() * 4.5;
            }

            const color = COLOR_PALETTE[Math.floor(Math.random() * COLOR_PALETTE.length)];
            const hasGlint = size >= 14;

            particles.push({
                x: x + (Math.random() - 0.5) * 6,
                y: y + (Math.random() - 0.5) * 6,
                size,
                rotation: Math.random() * 90,
                spin: (Math.random() - 0.5) * 16,
                drift: 5 + Math.random() * 9,
                duration: 580 + Math.random() * 260,
                startTime: performance.now(),
                sprite: getSprite(color, hasGlint),
            });

            ensureLoop();
        };

        const handlePointerMove = (e) => {
            const currX = e.clientX;
            const currY = e.clientY;

            if (lastPos.x === null || lastPos.y === null) {
                lastPos.x = currX;
                lastPos.y = currY;
                spawnStar(currX, currY);
                return;
            }

            const dx = currX - lastPos.x;
            const dy = currY - lastPos.y;
            const dist = Math.hypot(dx, dy);

            if (dist >= MIN_DISTANCE) {
                const steps = Math.min(3, Math.floor(dist / MIN_DISTANCE));
                for (let i = 1; i <= steps; i++) {
                    const t = i / steps;
                    spawnStar(lastPos.x + dx * t, lastPos.y + dy * t);
                }
                lastPos.x = currX;
                lastPos.y = currY;
            }
        };

        window.addEventListener('pointermove', handlePointerMove, { passive: true });
        window.addEventListener('resize', resizeCanvas, { passive: true });

        return () => {
            window.removeEventListener('pointermove', handlePointerMove);
            window.removeEventListener('resize', resizeCanvas);
            if (rafId !== null) cancelAnimationFrame(rafId);
            particles.length = 0;
            spriteCache.clear();
        };
    }, []);

    return (
        <canvas
            ref={canvasRef}
            className="cursor-sparkle-trail"
            aria-hidden="true"
        />
    );
}
