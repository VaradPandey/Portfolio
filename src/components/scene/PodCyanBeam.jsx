import React, { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Cached vertical gradient texture for the cyan pod beams.
 * Softly fades from vibrant cyan at the top emitter nozzle down to
 * completely transparent (0 alpha) at the endpoint.
 */
let cachedGradientTexture = null;

function getBeamGradientTexture() {
    if (cachedGradientTexture) return cachedGradientTexture;
    if (typeof document === 'undefined') return null;

    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    // Vertical linear gradient from y=0 (top emitter) to y=256 (bottom endpoint)
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, 'rgba(140, 235, 230, 0.75)'); // Emitter contact glow
    grad.addColorStop(0.08, 'rgba(117, 190, 186, 0.50)'); // Pod nozzle transition
    grad.addColorStop(0.40, 'rgba(117, 190, 186, 0.30)'); // Mid column luminescence
    grad.addColorStop(0.75, 'rgba(117, 190, 186, 0.12)'); // Soft lower dissipation
    grad.addColorStop(1.0, 'rgba(117, 190, 186, 0.00)');  // Seamless zero-alpha fadeout

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;

    cachedGradientTexture = texture;
    return cachedGradientTexture;
}

/**
 * PodCyanBeam Component
 *
 * Subtle, soft cyan-blue light column emitted underneath each of the 4 engine pods:
 * - Narrow tapered cone of atmospheric light extending downward (~1.45 units).
 * - Considerably dimmer than the central pink tractor beam (~10-20% opacity).
 * - Smooth vertical falloff with no harsh bottom edges.
 * - Additive blending with depthWrite={false} so runes float cleanly in front.
 *
 * @param {object} props
 * @param {number} props.streamId - Pod index (0=Right, 1=Front, 2=Left, 3=Rear)
 * @param {number} [props.height=1.45] - Downward column length
 * @param {boolean} [props.prefersReducedMotion=false]
 */
export default function PodCyanBeam({
    streamId = 0,
    height = 1.45,
    prefersReducedMotion = false,
}) {
    const outerBeamRef = useRef();
    const innerBeamRef = useRef();

    const gradientTexture = useMemo(() => getBeamGradientTexture(), []);

    // Base opacities within the requested 10–20% range
    // Rear pod is further back, slightly boosted so it stays visible through depth
    const isRear = streamId === 3;
    const baseOuterOpacity = isRear ? 0.15 : 0.12;
    const baseInnerOpacity = isRear ? 0.22 : 0.18;

    // Phase offset per pod for subtle organic breathing
    const phaseOffset = streamId * 1.57;

    useFrame((state) => {
        if (prefersReducedMotion) return;

        const time = state.clock.getElapsedTime();
        const pulse = Math.sin(time * 1.8 + phaseOffset) * 0.02;

        if (outerBeamRef.current) {
            outerBeamRef.current.material.opacity = Math.max(0.06, baseOuterOpacity + pulse);
        }
        if (innerBeamRef.current) {
            innerBeamRef.current.material.opacity = Math.max(0.10, baseInnerOpacity + pulse * 1.2);
        }
    });

    const halfHeight = height / 2;
    const innerHeight = height * 0.94;
    const innerHalfHeight = innerHeight / 2;

    const groupPosition = isRear ? [0.06, -0.06, 0] : [0, -0.06, 0];
    const outerTopRadius = isRear ? 0.16 : 0.14;
    const outerBottomRadius = isRear ? 0.48 : 0.28;
    const innerTopRadius = isRear ? 0.10 : 0.08;
    const innerBottomRadius = isRear ? 0.28 : 0.17;

    return (
        <group position={groupPosition}>
            {/* 1. Outer Soft Tapered Cone */}
            <mesh ref={outerBeamRef} position={[0, -halfHeight, 0]}>
                <cylinderGeometry args={[outerTopRadius, outerBottomRadius, height, 24, 1, true]} />
                <meshBasicMaterial
                    map={gradientTexture}
                    color="#75beba"
                    transparent
                    opacity={baseOuterOpacity}
                    side={THREE.DoubleSide}
                    depthWrite={false}
                    blending={THREE.AdditiveBlending}
                />
            </mesh>

            {/* 2. Inner Slightly More Concentrated Core Beam */}
            <mesh ref={innerBeamRef} position={[0, -innerHalfHeight, 0]}>
                <cylinderGeometry args={[innerTopRadius, innerBottomRadius, innerHeight, 20, 1, true]} />
                <meshBasicMaterial
                    map={gradientTexture}
                    color="#82e2e0"
                    transparent
                    opacity={baseInnerOpacity}
                    side={THREE.DoubleSide}
                    depthWrite={false}
                    blending={THREE.AdditiveBlending}
                />
            </mesh>
        </group>
    );
}
