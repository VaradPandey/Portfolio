import React, { useRef, useMemo, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Curated programming runes and magical symbols.
 */
const RUNE_SYMBOLS = [
    '{ }',
    '</>',
    '=>',
    '01',
    '10',
    'λ',
    '✦',
    '<>',
    '*',
    '+',
    'fn',
    '::',
    'const',
    '&&',
    'let',
    'async',
    '//',
    'React',
];

/**
 * DevHut palette colors:
 * Magic Teal, Arcane Lavender, Muted Cyan, Soft Pink/Magenta, Warm Golden Yellow
 */
const RUNE_COLORS = [
    '#75beba',
    '#c1b8d1',
    '#82e2e0',
    '#f6a2be',
    '#ffd76f',
];

/**
 * Shared Texture Atlas packing all (symbol, color) pairs into a single CanvasTexture.
 * Reduces 88 individual <sprite> draw calls + 88 materials down to 1 draw call per pod.
 */
let cachedAtlas = null;

function getRuneAtlas() {
    if (cachedAtlas) return cachedAtlas;
    if (typeof document === 'undefined') return null;

    const cols = 10;
    const rows = 9; // 18 symbols * 5 colors = 90 cells
    const cellW = 160;
    const cellH = 80;
    const atlasW = cols * cellW;
    const atlasH = rows * cellH;

    const canvas = document.createElement('canvas');
    canvas.width = atlasW;
    canvas.height = atlasH;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, atlasW, atlasH);
    ctx.font = 'bold 31px "Space Mono", "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const uvMap = new Map();
    let idx = 0;

    for (let s = 0; s < RUNE_SYMBOLS.length; s++) {
        for (let c = 0; c < RUNE_COLORS.length; c++) {
            const text = RUNE_SYMBOLS[s];
            const color = RUNE_COLORS[c];
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const cx = col * cellW + cellW / 2;
            const cy = row * cellH + cellH / 2;

            ctx.save();
            ctx.beginPath();
            ctx.rect(col * cellW, row * cellH, cellW, cellH);
            ctx.clip();

            // 1. Wide soft outer glow aura
            ctx.shadowColor = color;
            ctx.shadowBlur = 11;
            ctx.fillStyle = color;
            ctx.fillText(text, cx, cy);

            // 2. Focused vibrant colored aura
            ctx.shadowBlur = 4.5;
            ctx.fillStyle = color;
            ctx.fillText(text, cx, cy);

            // 3. Crisp bright white center core
            ctx.shadowBlur = 1.5;
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = 0.9;
            ctx.fillText(text, cx, cy);
            ctx.restore();

            // 1px inset prevents bilinear texture bleeding across adjacent cells
            const u0 = (col * cellW + 1) / atlasW;
            const uW = (cellW - 2) / atlasW;
            const v0 = 1 - ((row + 1) * cellH - 1) / atlasH;
            const vH = (cellH - 2) / atlasH;

            uvMap.set(`${text}-${color}`, [u0, v0, uW, vH]);
            idx++;
        }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;

    cachedAtlas = { texture, uvMap };
    return cachedAtlas;
}

/**
 * Deterministic shuffle creating a unique, varied symbol sequence per stream
 */
function getShuffledSymbolsForStream(streamId) {
    const symbols = [...RUNE_SYMBOLS];
    for (let i = symbols.length - 1; i > 0; i--) {
        const j = Math.floor(((i * 7 + streamId * 13) % (i + 1)));
        [symbols[i], symbols[j]] = [symbols[j], symbols[i]];
    }
    return symbols;
}

const VERTEX_SHADER = /* glsl */ `
attribute vec3 aOffset;
attribute vec2 aScale;
attribute float aRotation;
attribute float aOpacity;
attribute vec4 aUvRect;

varying vec2 vUv;
varying float vOpacity;

void main() {
    vOpacity = aOpacity;
    vUv = vec2(aUvRect.x + uv.x * aUvRect.z, aUvRect.y + uv.y * aUvRect.w);

    vec4 mvPosition = modelViewMatrix * vec4(aOffset, 1.0);

    float c = cos(aRotation);
    float s = sin(aRotation);
    vec2 scaled = position.xy * aScale;
    vec2 rotated = vec2(
        scaled.x * c - scaled.y * s,
        scaled.x * s + scaled.y * c
    );
    mvPosition.xy += rotated;

    gl_Position = projectionMatrix * mvPosition;
}
`;

const FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uAtlas;

varying vec2 vUv;
varying float vOpacity;

void main() {
    vec4 texColor = texture2D(uAtlas, vUv);
    gl_FragColor = vec4(texColor.rgb, texColor.a * vOpacity);
}
`;

/**
 * FallingRunesStream Component (Batched InstancedBillboard Shader)
 *
 * Emits a balanced vertical cascade of falling programming runes beneath an engine pod
 * in a single WebGL draw call using a shared texture atlas.
 */
export default function FallingRunesStream({
    streamId = 0,
    count = 21,
    maxDistance = 1.45,
    prefersReducedMotion = false,
}) {
    const offsetAttrRef = useRef(null);
    const opacityAttrRef = useRef(null);
    const rotationAttrRef = useRef(null);

    const streamOffset = (streamId * 0.37) % 1.0;

    const isFrontStream = streamId === 1;
    const isRearStream = streamId === 3;
    const perspectiveCompensation = isRearStream ? 1.32 : (isFrontStream ? 1.0 : 1.15);

    const atlas = useMemo(() => getRuneAtlas(), []);

    const runesData = useMemo(() => {
        const streamSymbols = getShuffledSymbolsForStream(streamId);
        const items = [];

        for (let i = 0; i < count; i++) {
            const symbol = streamSymbols[i % streamSymbols.length];
            const color = RUNE_COLORS[(streamId * 3 + i * 2) % RUNE_COLORS.length];

            const isBrighter = (i % 5 === 2);
            let baseOpacity = isBrighter ? 0.62 : 0.33 + ((i * 3) % 4) * 0.035;
            if (isRearStream) {
                baseOpacity = isBrighter ? 0.75 : 0.46 + ((i * 3) % 4) * 0.035;
            }

            const initialProgress = ((i / count) + streamOffset) % 1.0;
            const initialY = -initialProgress * maxDistance;

            const speedVariation = (((i * 7 + streamId) % 5) - 2) * 0.012;
            const speed = 0.34 + speedVariation;

            const isWord = symbol.length >= 4;
            const isSingle = symbol.length <= 1;
            const baseWidth = isWord ? 0.48 : (isSingle ? 0.28 : 0.38);
            const baseHeight = 0.185;

            const sizeTier = (i % 3 === 0) ? 0.92 : ((i % 3 === 1) ? 1.05 : 1.18);
            const scaleX = baseWidth * sizeTier * perspectiveCompensation;
            const scaleY = baseHeight * sizeTier * perspectiveCompensation;

            const laneIndex = (i % 3) - 1;
            const laneSpacing = isRearStream ? 0.22 : 0.075;
            const laneOffset = laneIndex * laneSpacing;
            const microJitter = (((i * 5) % 7) - 3) * (isRearStream ? 0.012 : 0.006);
            const lateralSpread = laneOffset + microJitter;
            const depthJitter = (((i * 7) % 5) - 2) * 0.022;

            let driftX = 0;
            let driftZ = 0;

            if (isFrontStream || isRearStream) {
                driftZ = lateralSpread;
                driftX = isRearStream ? (0.09 + depthJitter) : depthJitter;
            } else {
                driftX = lateralSpread;
                driftZ = depthJitter;
            }

            const uvRect = atlas?.uvMap.get(`${symbol}-${color}`) || [0, 0, 0.1, 0.1];

            items.push({
                baseOpacity: Math.min(0.85, baseOpacity),
                y: initialY,
                phase: streamId * 2.3 + i * 0.91,
                driftX,
                driftZ,
                speed,
                scaleX,
                scaleY,
                uvRect,
            });
        }
        return items;
    }, [streamId, count, maxDistance, streamOffset, perspectiveCompensation, isFrontStream, isRearStream, atlas]);

    const { geometry, material } = useMemo(() => {
        const base = new THREE.PlaneGeometry(1, 1);
        const geom = new THREE.InstancedBufferGeometry();
        geom.index = base.index;
        geom.attributes.position = base.attributes.position;
        geom.attributes.uv = base.attributes.uv;
        geom.instanceCount = count;

        const offsets = new Float32Array(count * 3);
        const scales = new Float32Array(count * 2);
        const rotations = new Float32Array(count);
        const opacities = new Float32Array(count);
        const uvRects = new Float32Array(count * 4);

        for (let i = 0; i < count; i++) {
            const d = runesData[i];
            offsets[i * 3] = d.driftX;
            offsets[i * 3 + 1] = d.y;
            offsets[i * 3 + 2] = d.driftZ;

            scales[i * 2] = d.scaleX;
            scales[i * 2 + 1] = d.scaleY;

            rotations[i] = 0;
            opacities[i] = d.baseOpacity;

            uvRects[i * 4] = d.uvRect[0];
            uvRects[i * 4 + 1] = d.uvRect[1];
            uvRects[i * 4 + 2] = d.uvRect[2];
            uvRects[i * 4 + 3] = d.uvRect[3];
        }

        const offsetAttr = new THREE.InstancedBufferAttribute(offsets, 3);
        offsetAttr.setUsage(THREE.DynamicDrawUsage);
        const opacityAttr = new THREE.InstancedBufferAttribute(opacities, 1);
        opacityAttr.setUsage(THREE.DynamicDrawUsage);
        const rotationAttr = new THREE.InstancedBufferAttribute(rotations, 1);
        rotationAttr.setUsage(THREE.DynamicDrawUsage);

        geom.setAttribute('aOffset', offsetAttr);
        geom.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 2));
        geom.setAttribute('aRotation', rotationAttr);
        geom.setAttribute('aOpacity', opacityAttr);
        geom.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(uvRects, 4));

        offsetAttrRef.current = offsetAttr;
        opacityAttrRef.current = opacityAttr;
        rotationAttrRef.current = rotationAttr;

        const mat = new THREE.ShaderMaterial({
            uniforms: {
                uAtlas: { value: atlas?.texture || null },
            },
            vertexShader: VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });

        base.dispose();
        return { geometry: geom, material: mat };
    }, [count, runesData, atlas]);

    useEffect(() => {
        return () => {
            geometry.dispose();
            material.dispose();
        };
    }, [geometry, material]);

    useFrame((state, delta) => {
        const offsetAttr = offsetAttrRef.current;
        const opacityAttr = opacityAttrRef.current;
        const rotationAttr = rotationAttrRef.current;
        if (!offsetAttr || !opacityAttr || !rotationAttr) return;

        const dt = Math.min(delta, 0.05);
        const time = state.clock.getElapsedTime();
        const effectiveDelta = prefersReducedMotion ? dt * 0.35 : dt;

        const offsets = offsetAttr.array;
        const opacities = opacityAttr.array;
        const rotations = rotationAttr.array;

        const fadeInDist = 0.16;
        const fadeOutDist = 0.30;
        const fadeOutStart = maxDistance - fadeOutDist;

        for (let i = 0; i < count; i++) {
            const data = runesData[i];

            data.y -= effectiveDelta * data.speed;
            if (data.y < -maxDistance) {
                data.y += maxDistance;
            }

            const currentDist = -data.y;
            let fadeFactor = 1.0;
            if (currentDist < fadeInDist) {
                fadeFactor = currentDist / fadeInDist;
            } else if (currentDist > fadeOutStart) {
                fadeFactor = Math.max(0, (maxDistance - currentDist) / fadeOutDist);
            }

            opacities[i] = data.baseOpacity * fadeFactor;

            const sway = Math.sin(time * 1.5 + data.phase) * 0.016;
            if (isFrontStream || isRearStream) {
                offsets[i * 3] = data.driftX;
                offsets[i * 3 + 1] = data.y;
                offsets[i * 3 + 2] = data.driftZ + sway;
            } else {
                offsets[i * 3] = data.driftX + sway;
                offsets[i * 3 + 1] = data.y;
                offsets[i * 3 + 2] = data.driftZ;
            }

            rotations[i] = Math.sin(time * 1.1 + data.phase) * 0.05;
        }

        offsetAttr.needsUpdate = true;
        opacityAttr.needsUpdate = true;
        rotationAttr.needsUpdate = true;
    });

    return (
        <group position={[0, -0.08, 0]}>
            <mesh geometry={geometry} material={material} frustumCulled={false} />
        </group>
    );
}
