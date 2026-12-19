import React, { useRef, useEffect } from 'react';
import { gsap } from '../utils/gsap';
import { FLOATING_ELEMENTS, MAGICAL_PARTICLES } from '../data/floatingKeywords';
import { generateProbabilisticLayout } from '../utils/runeDistribution';
import '../styles/floating-runes.css';

const COLOR_MAP = {
    yellow: { hex: '#ffd76f', glow1: 'rgba(255, 215, 111, 0.45)', glow2: 'rgba(255, 215, 111, 0.22)', strong1: 'rgba(255, 215, 111, 0.75)', strong2: 'rgba(255, 215, 111, 0.35)' },
    teal: { hex: '#75beba', glow1: 'rgba(117, 190, 186, 0.45)', glow2: 'rgba(117, 190, 186, 0.22)', strong1: 'rgba(117, 190, 186, 0.70)', strong2: 'rgba(117, 190, 186, 0.30)' },
    lavender: { hex: '#c1b8d1', glow1: 'rgba(193, 184, 209, 0.40)', glow2: 'rgba(193, 184, 209, 0.18)', strong1: 'rgba(193, 184, 209, 0.65)', strong2: 'rgba(193, 184, 209, 0.25)' },
};

function createRuneSprite(item, isMobile, dpr) {
    const pad = 22;
    const palette = COLOR_MAP[item.color] || COLOR_MAP.lavender;
    let fontSize = parseFloat(item.size) || 14;
    if (isMobile) {
        if (item.category === 'syntax') fontSize = 15;
        else if (item.category === 'keyword') fontSize = 11;
    }

    const fontFamily =
        item.category === 'keyword'
            ? '"Space Mono", "Courier New", monospace'
            : '"Pixelify Sans", "Courier New", monospace';
    const fontWeight = item.category === 'keyword' ? 500 : 700;
    const fontStr = `${fontWeight} ${fontSize}px ${fontFamily}`;

    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d');
    mCtx.font = fontStr;
    const textWidth = Math.ceil(mCtx.measureText(item.text).width);
    const logicalW = textWidth + pad * 2;
    const logicalH = Math.ceil(fontSize * 1.4) + pad * 2;

    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(logicalW * dpr);
    canvas.height = Math.ceil(logicalH * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    ctx.font = fontStr;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cx = logicalW / 2;
    const cy = logicalH / 2;

    const useStrong = Boolean(item.glow) && !isMobile;
    ctx.shadowColor = useStrong ? palette.strong2 : palette.glow2;
    ctx.shadowBlur = useStrong ? 18 : 13;
    ctx.fillStyle = palette.hex;
    ctx.fillText(item.text, cx, cy);

    ctx.shadowColor = useStrong ? palette.strong1 : palette.glow1;
    ctx.shadowBlur = useStrong ? 8 : 6;
    ctx.fillText(item.text, cx, cy);

    ctx.shadowBlur = 0;
    ctx.fillText(item.text, cx, cy);

    return { canvas, logicalW, logicalH };
}

function createParticleSprite(p, isMobile, dpr) {
    const palette = COLOR_MAP[p.color] || COLOR_MAP.yellow;
    const pad = 14;

    if (p.type === 'star') {
        const fontSize = parseFloat(p.size) || 9;
        const fontStr = `700 ${fontSize}px "Pixelify Sans", "Courier New", monospace`;
        const logicalW = Math.ceil(fontSize * 1.6) + pad * 2;
        const logicalH = Math.ceil(fontSize * 1.6) + pad * 2;

        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(logicalW * dpr);
        canvas.height = Math.ceil(logicalH * dpr);
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);

        ctx.font = fontStr;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = palette.strong1;
        ctx.shadowBlur = 10;
        ctx.fillStyle = palette.hex;
        ctx.fillText('✦', logicalW / 2, logicalH / 2);

        return { canvas, logicalW, logicalH };
    }

    // Square glowing pixel orb
    const baseSize = parseFloat(p.size) || 3;
    const size = isMobile ? baseSize * 0.75 : baseSize;
    const logicalW = Math.ceil(size) + pad * 2;
    const logicalH = Math.ceil(size) + pad * 2;

    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(logicalW * dpr);
    canvas.height = Math.ceil(logicalH * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const x = (logicalW - size) / 2;
    const y = (logicalH - size) / 2;

    ctx.shadowColor = palette.strong1;
    ctx.shadowBlur = 8;
    ctx.fillStyle = palette.hex;
    ctx.fillRect(x, y, size, size);

    ctx.shadowBlur = 0;
    ctx.fillRect(x, y, size, size);

    return { canvas, logicalW, logicalH };
}

/**
 * FloatingRunes Component (Viewport-Culled Single Canvas Renderer)
 *
 * Renders the 91 syntax/keyword runes and 45 ambient particles on a single fixed
 * viewport canvas using pre-baked offscreen sprites and viewport culling,
 * eliminating 136 DOM nodes, 136 GPU compositor layers, and per-frame text-shadow rasterization.
 */
export default function FloatingRunes() {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || typeof window === 'undefined') return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
        let prefersReducedMotion = reducedMotionQuery.matches;

        let viewW = window.innerWidth;
        let viewH = window.innerHeight;
        let docHeight = Math.max(document.documentElement.scrollHeight, viewH);
        let dpr = Math.min(2, window.devicePixelRatio || 1);
        let isMobile = viewW <= 768;

        let layout = generateProbabilisticLayout({
            runes: FLOATING_ELEMENTS,
            particles: MAGICAL_PARTICLES,
            width: viewW,
            height: docHeight,
        });

        const spriteCache = new Map();

        const buildSprites = () => {
            spriteCache.clear();
            layout.positionedRunes.forEach((item) => {
                if (isMobile && item.desktopOnly) return;
                const key = `r|${item.text}|${item.category}|${item.color}|${item.size}|${Boolean(item.glow)}|${isMobile}`;
                if (!spriteCache.has(key)) {
                    spriteCache.set(key, createRuneSprite(item, isMobile, dpr));
                }
            });
            layout.positionedParticles.forEach((p) => {
                const key = `p|${p.type}|${p.color}|${p.size}|${isMobile}`;
                if (!spriteCache.has(key)) {
                    spriteCache.set(key, createParticleSprite(p, isMobile, dpr));
                }
            });
        };

        const sizeCanvas = () => {
            viewW = window.innerWidth;
            viewH = window.innerHeight;
            docHeight = Math.max(document.documentElement.scrollHeight, viewH);
            dpr = Math.min(2, window.devicePixelRatio || 1);
            isMobile = viewW <= 768;
            canvas.width = Math.floor(viewW * dpr);
            canvas.height = Math.floor(viewH * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };

        // Precompute numeric percentages once for zero string parsing per frame
        const toRenderItems = (currentLayout) => {
            const runes = currentLayout.positionedRunes.map((item) => ({
                ...item,
                topPct: parseFloat(item.top) / 100,
                leftPct: parseFloat(item.left) / 100,
                baseRotRad: ((item.rot || 0) * Math.PI) / 180,
                rotDistRad: ((item.rotDist || 4) * Math.PI) / 180,
                spriteKey: `r|${item.text}|${item.category}|${item.color}|${item.size}|${Boolean(item.glow)}|${isMobile}`,
            }));
            const particles = currentLayout.positionedParticles.map((p) => ({
                ...p,
                topPct: parseFloat(p.top) / 100,
                leftPct: parseFloat(p.left) / 100,
                spriteKey: `p|${p.type}|${p.color}|${p.size}|${isMobile}`,
            }));
            return { runes, particles };
        };

        sizeCanvas();
        buildSprites();
        let items = toRenderItems(layout);

        const drawFrame = (timeSec) => {
            if (document.hidden) return;

            const scrollY = window.scrollY || window.pageYOffset || 0;
            const cullTop = scrollY - 80;
            const cullBottom = scrollY + viewH + 80;

            ctx.clearRect(0, 0, viewW, viewH);

            // 1. Draw visible runes & syntax glyphs
            for (let i = 0; i < items.runes.length; i++) {
                const r = items.runes[i];
                if (isMobile && r.desktopOnly) continue;

                const baseY = r.topPct * docHeight;
                if (baseY < cullTop || baseY > cullBottom) continue;

                const sprite = spriteCache.get(r.spriteKey);
                if (!sprite) continue;

                const baseX = r.leftPct * viewW;
                let dx = 0;
                let dy = 0;
                let rot = r.baseRotRad;
                let opacity = r.opacity;

                if (!prefersReducedMotion) {
                    const dur = r.dur || 4.2;
                    const delay = r.delay || 0;
                    const t = Math.max(0, timeSec - delay);
                    const wave = 0.5 - 0.5 * Math.cos((Math.PI * t) / dur);

                    dx = (r.xDist || 0) * wave;
                    dy = (r.yDist || 10) * wave;
                    rot = r.baseRotRad + r.rotDistRad * wave;

                    if (r.pulse) {
                        const pDur = r.pulseDur || dur * 0.7;
                        const pDelay = r.pulseDelay ?? delay + 0.4;
                        const pt = Math.max(0, timeSec - pDelay);
                        const pWave = 0.5 - 0.5 * Math.cos((Math.PI * pt) / pDur);
                        const maxOp = r.pulseMaxOpacity || r.opacity * 1.45;
                        opacity = r.opacity + (maxOp - r.opacity) * pWave;
                    }
                }

                const screenX = baseX + dx;
                const screenY = baseY - scrollY + dy;

                ctx.save();
                ctx.globalAlpha = opacity;
                ctx.translate(screenX, screenY);
                if (rot !== 0) ctx.rotate(rot);
                ctx.drawImage(
                    sprite.canvas,
                    -sprite.logicalW / 2,
                    -sprite.logicalH / 2,
                    sprite.logicalW,
                    sprite.logicalH
                );
                ctx.restore();
            }

            // 2. Draw visible ambient particles
            for (let i = 0; i < items.particles.length; i++) {
                const p = items.particles[i];
                const baseY = p.topPct * docHeight;
                if (baseY < cullTop || baseY > cullBottom) continue;

                const sprite = spriteCache.get(p.spriteKey);
                if (!sprite) continue;

                const baseX = p.leftPct * viewW;
                let dx = 0;
                let dy = 0;
                let opacity = p.opacity || 0.6;

                if (!prefersReducedMotion) {
                    const dur = p.dur || 3.4;
                    const delay = p.delay || 0;
                    const t = Math.max(0, timeSec - delay);
                    const wave = 0.5 - 0.5 * Math.cos((Math.PI * t) / dur);

                    dx = (p.xDist || 0) * wave;
                    dy = (p.yDist || 9) * wave;

                    if (p.pulse) {
                        const pDur = dur * 0.8;
                        const pDelay = delay + 0.3;
                        const pt = Math.max(0, timeSec - pDelay);
                        const pWave = 0.5 - 0.5 * Math.cos((Math.PI * pt) / pDur);
                        const maxOp = Math.min(1, opacity * 1.45);
                        opacity = opacity + (maxOp - opacity) * pWave;
                    }
                }

                ctx.globalAlpha = opacity;
                ctx.drawImage(
                    sprite.canvas,
                    baseX + dx - sprite.logicalW / 2,
                    baseY - scrollY + dy - sprite.logicalH / 2,
                    sprite.logicalW,
                    sprite.logicalH
                );
            }

            ctx.globalAlpha = 1;
        };

        let lastDrawTime = -Infinity;
        let lastScrollY = window.scrollY || window.pageYOffset || 0;
        const IDLE_FRAME_INTERVAL = 1 / 30; // ~30 FPS when stationary; full refresh rate while scrolling

        // Re-bake sprites once web fonts finish loading so Pixelify Sans & Space Mono render crisply
        let disposed = false;
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(() => {
                if (disposed) return;
                buildSprites();
                lastDrawTime = -Infinity;
                if (prefersReducedMotion) drawFrame(0);
            });
        }

        const tickerFn = (time) => {
            const currentScrollY = window.scrollY || window.pageYOffset || 0;
            const isScrolling = Math.abs(currentScrollY - lastScrollY) > 0.25;
            if (!isScrolling && time - lastDrawTime < IDLE_FRAME_INTERVAL) {
                return;
            }
            lastScrollY = currentScrollY;
            lastDrawTime = time;
            drawFrame(time);
        };

        const handleScrollStatic = () => {
            if (prefersReducedMotion) drawFrame(0);
        };

        if (prefersReducedMotion) {
            drawFrame(0);
            window.addEventListener('scroll', handleScrollStatic, { passive: true });
        } else {
            gsap.ticker.add(tickerFn);
        }

        // Track document height changes (e.g. dynamic Experience section hydration)
        let resizeTimeout = null;
        let lastWidth = viewW;
        const resizeObserver = typeof ResizeObserver !== 'undefined'
            ? new ResizeObserver(() => {
                docHeight = Math.max(document.documentElement.scrollHeight, window.innerHeight);
                if (prefersReducedMotion) drawFrame(0);
            })
            : null;
        if (resizeObserver) {
            resizeObserver.observe(document.body);
        }

        const handleResize = () => {
            clearTimeout(resizeTimeout);
            resizeTimeout = setTimeout(() => {
                const newWidth = window.innerWidth;
                const significantWidthChange = Math.abs(newWidth - lastWidth) > 80;
                sizeCanvas();
                if (significantWidthChange) {
                    lastWidth = newWidth;
                    layout = generateProbabilisticLayout({
                        runes: FLOATING_ELEMENTS,
                        particles: MAGICAL_PARTICLES,
                        width: viewW,
                        height: docHeight,
                    });
                }
                buildSprites();
                items = toRenderItems(layout);
                if (prefersReducedMotion) drawFrame(0);
            }, 250);
        };

        const handleReducedMotionChange = (e) => {
            prefersReducedMotion = e.matches;
            gsap.ticker.remove(tickerFn);
            window.removeEventListener('scroll', handleScrollStatic);
            if (prefersReducedMotion) {
                drawFrame(0);
                window.addEventListener('scroll', handleScrollStatic, { passive: true });
            } else {
                gsap.ticker.add(tickerFn);
            }
        };

        window.addEventListener('resize', handleResize, { passive: true });
        reducedMotionQuery.addEventListener('change', handleReducedMotionChange);

        return () => {
            disposed = true;
            clearTimeout(resizeTimeout);
            gsap.ticker.remove(tickerFn);
            window.removeEventListener('scroll', handleScrollStatic);
            window.removeEventListener('resize', handleResize);
            reducedMotionQuery.removeEventListener('change', handleReducedMotionChange);
            if (resizeObserver) resizeObserver.disconnect();
            spriteCache.clear();
        };
    }, []);

    return (
        <canvas
            ref={canvasRef}
            className="floating-runes-canvas"
            aria-hidden="true"
        />
    );
}
