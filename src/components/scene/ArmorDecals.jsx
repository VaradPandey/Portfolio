import React, { useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { TECH_LOGOS } from '../../data/techLogos';

/**
 * Texture cache for generated technology logo decal badges
 */
const decalTextureCache = new Map();

/**
 * Creates a high-resolution circular metallic armor badge texture with
 * an authentic SVG logo path, metallic bezel, and subtle magical emissive glow.
 */
function createLogoBadgeTexture(logo) {
    if (decalTextureCache.has(logo.id)) {
        return decalTextureCache.get(logo.id);
    }

    if (typeof document === 'undefined') return null;

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const center = size / 2; // 128

    // 1. Dark metallic circular armor badge background
    ctx.clearRect(0, 0, size, size);

    // Subtle dark violet/space metallic disc
    ctx.beginPath();
    ctx.arc(center, center, 114, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(22, 10, 38, 0.88)';
    ctx.fill();

    // Subtle radial gradient for metallic curvature sheen
    const grad = ctx.createRadialGradient(center - 20, center - 20, 10, center, center, 114);
    grad.addColorStop(0, 'rgba(85, 38, 125, 0.45)');
    grad.addColorStop(0.7, 'rgba(28, 12, 48, 0.25)');
    grad.addColorStop(1, 'rgba(10, 4, 18, 0.85)');
    ctx.fillStyle = grad;
    ctx.fill();

    // 2. Beveled Golden Badge Rim
    ctx.beginPath();
    ctx.arc(center, center, 114, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 215, 111, 0.75)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // 3. Concentric Arcane Inscription Groove
    ctx.beginPath();
    ctx.arc(center, center, 104, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(117, 190, 186, 0.35)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 4. Subtle Decorative Tech Accent Dots at 4 Cardinal Points
    const dotDist = 104;
    const dotAngles = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
    ctx.fillStyle = '#ffd76f';
    dotAngles.forEach((a) => {
        const dx = center + Math.cos(a) * dotDist;
        const dy = center + Math.sin(a) * dotDist;
        ctx.beginPath();
        ctx.arc(dx, dy, 2.2, 0, Math.PI * 2);
        ctx.fill();
    });

    // 5. Render Authentic SVG Logo Path
    if (typeof Path2D !== 'undefined' && logo.path) {
        ctx.save();

        // Simple Icons are normalized to 24x24 units.
        // Target logo size inside badge: ~136px for high clarity
        const targetSize = 136;
        const scale = targetSize / 24;
        const offset = center - (24 * scale) / 2;

        ctx.translate(offset, offset);
        ctx.scale(scale, scale);

        const path = new Path2D(logo.path);

        // Pass 1: Atmospheric colored glow aura
        ctx.shadowColor = logo.glowColor || logo.color;
        ctx.shadowBlur = 12;
        ctx.fillStyle = logo.color;
        ctx.fill(path);

        // Pass 2: Focused vibrant brand color
        ctx.shadowBlur = 4;
        ctx.fillStyle = logo.color;
        ctx.fill(path);

        // Pass 3: Crisp high-contrast core pass for engraved / holographic badge readability
        ctx.shadowBlur = 1;
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.55;
        ctx.fill(path);

        ctx.restore();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;

    decalTextureCache.set(logo.id, texture);
    return texture;
}

/**
 * ArmorDecals Component
 *
 * Distributes 12 authentic developer technology logo badges evenly around
 * the spaceship's upper annular armor plate between the glass dome and outer golden rim.
 *
 * Each decal is flush with the sloping armor deck, oriented outward/upward for
 * camera readability, and styled with DevHut's metallic purple, cyan, and gold palette.
 */
export default function ArmorDecals() {
    // Placement geometry on the thicker, bulkier chassis:
    // Radius of outer armor deck: center at r = 1.68
    // Deck surface height on thickened chassis: y = 0.276
    // Deck conical slope angle: alpha ≈ 0.25 radians (slopes inward/upward)
    const deckRadius = 1.68;
    const surfaceY = 0.276; // precisely flush with the elevated deck surface (+0.006 offset against z-fighting)
    const slopeAngle = 0.25;
    const badgeSize = 0.35; // comfortably fills the 0.40-wide annular deck channel

    const decalsData = useMemo(() => {
        const count = TECH_LOGOS.length; // 12
        // Offset by 15 degrees (PI / 12) so decals avoid the 4 pod struts (0, 90, 180, 270 deg)
        const angleOffset = Math.PI / 12;

        return TECH_LOGOS.map((logo, index) => {
            const angle = (index * (Math.PI * 2)) / count + angleOffset;
            const px = Math.cos(angle) * deckRadius;
            const pz = Math.sin(angle) * deckRadius;

            // Texture for this badge
            const texture = createLogoBadgeTexture(logo);

            return {
                logo,
                texture,
                position: [px, surfaceY, pz],
                angle,
            };
        });
    }, []);

    // Cleanup cached textures on unmount if needed
    useEffect(() => {
        return () => {
            // Keep cache active for fast re-renders
        };
    }, []);

    return (
        <group name="armor-technology-decals">
            {decalsData.map(({ logo, texture, position, angle }, idx) => {
                if (!texture) return null;

                return (
                    <group
                        key={`armor-decal-${logo.id}-${idx}`}
                        position={position}
                        // Rotate group around Y so local +Z points radially outward
                        rotation={[0, -angle + Math.PI / 2, 0]}
                    >
                        {/* 
                          Decal Plane:
                          - Rotated by -PI/2 to lie flat horizontally
                          - Tilted by +slopeAngle around local X to match the conical armor slope
                          - Normal points directly outward/upward toward the camera
                        */}
                        <mesh
                            rotation={[-Math.PI / 2 + slopeAngle, 0, 0]}
                            position={[0, 0, 0]}
                        >
                            <planeGeometry args={[badgeSize, badgeSize]} />
                            <meshStandardMaterial
                                map={texture}
                                transparent
                                opacity={0.94}
                                depthWrite={false}
                                roughness={0.32}
                                metalness={0.7}
                                emissive={logo.color}
                                emissiveIntensity={0.22}
                                emissiveMap={texture}
                                polygonOffset
                                polygonOffsetFactor={-1}
                                polygonOffsetUnits={-1}
                            />
                        </mesh>
                    </group>
                );
            })}
        </group>
    );
}
