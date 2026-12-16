import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * TractorBeam Component
 *
 * Soft glowing conical purple energy beam radiating downwards from the bottom
 * of the wizard spaceship, featuring an inner concentrated core, a soft outer falloff,
 * and floating magical sparkles drifting along the beam.
 */
export default function TractorBeam() {
    const outerBeamRef = useRef();
    const innerBeamRef = useRef();
    const particlesRef = useRef();

    // Generate floating beam sparkle positions
    const particleCount = 18;
    const particlePositions = React.useMemo(() => {
        const positions = new Float32Array(particleCount * 3);
        for (let i = 0; i < particleCount; i++) {
            // Distribute along a downward expanding cone: y between -0.4 and -3.2
            const t = Math.random();
            const y = -0.4 - t * 2.8;
            const radius = 0.2 + t * 0.95; // expands downwards
            const angle = Math.random() * Math.PI * 2;
            positions[i * 3] = Math.cos(angle) * radius * Math.random();
            positions[i * 3 + 1] = y;
            positions[i * 3 + 2] = Math.sin(angle) * radius * Math.random();
        }
        return positions;
    }, []);

    useFrame((state, delta) => {
        const dt = Math.min(delta, 0.05);
        const time = state.clock.getElapsedTime();

        // Subtle pulsing energy intensity
        if (outerBeamRef.current) {
            outerBeamRef.current.material.opacity = 0.22 + Math.sin(time * 2.4) * 0.05;
        }
        if (innerBeamRef.current) {
            innerBeamRef.current.material.opacity = 0.38 + Math.cos(time * 3.1) * 0.08;
        }

        // Animate particles drifting slowly downward
        if (particlesRef.current) {
            const positions = particlesRef.current.geometry.attributes.position.array;
            for (let i = 0; i < particleCount; i++) {
                // drift downward
                positions[i * 3 + 1] -= dt * 0.45;
                // wrap around
                if (positions[i * 3 + 1] < -3.2) {
                    positions[i * 3 + 1] = -0.4;
                }
            }
            particlesRef.current.geometry.attributes.position.needsUpdate = true;
        }
    });

    return (
        <group position={[0, -0.4, 0]}>
            {/* 1. Emitter Ring at ship base */}
            <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.55, 0.06, 16, 32]} />
                <meshStandardMaterial
                    color="#ffd76f"
                    emissive="#ffd76f"
                    emissiveIntensity={0.6}
                    metalness={0.8}
                    roughness={0.2}
                />
            </mesh>

            {/* Glowing Emitter Core Disk */}
            <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[0.52, 32]} />
                <meshBasicMaterial
                    color="#c066ff"
                    transparent
                    opacity={0.85}
                    side={THREE.DoubleSide}
                />
            </mesh>

            {/* 2. Outer Translucent Energy Cone (Downwards cone: top radius 0.5, bottom radius 1.5, height 3.0) */}
            <mesh
                ref={outerBeamRef}
                position={[0, -1.5, 0]}
            >
                <cylinderGeometry args={[0.5, 1.55, 3.0, 32, 1, true]} />
                <meshBasicMaterial
                    color="#8d2eed"
                    transparent
                    opacity={0.25}
                    side={THREE.DoubleSide}
                    depthWrite={false}
                    blending={THREE.AdditiveBlending}
                />
            </mesh>

            {/* 3. Inner Concentrated Core Beam */}
            <mesh
                ref={innerBeamRef}
                position={[0, -1.4, 0]}
            >
                <cylinderGeometry args={[0.3, 1.05, 2.8, 32, 1, true]} />
                <meshBasicMaterial
                    color="#b957ff"
                    transparent
                    opacity={0.4}
                    side={THREE.DoubleSide}
                    depthWrite={false}
                    blending={THREE.AdditiveBlending}
                />
            </mesh>

            {/* 4. Magical Sparkles inside the Beam */}
            <points ref={particlesRef}>
                <bufferGeometry>
                    <bufferAttribute
                        attach="attributes-position"
                        count={particleCount}
                        array={particlePositions}
                        itemSize={3}
                    />
                </bufferGeometry>
                <pointsMaterial
                    size={0.065}
                    color="#ffd76f"
                    transparent
                    opacity={0.85}
                    blending={THREE.AdditiveBlending}
                    depthWrite={false}
                />
            </points>
        </group>
    );
}
