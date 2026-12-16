import React, { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import WizardPilot from './WizardPilot';
import TractorBeam from './TractorBeam';
import FallingRunesStream from './FallingRunesStream';
import PodCyanBeam from './PodCyanBeam';
import ArmorDecals from './ArmorDecals';

/**
 * Spaceship Component
 *
 * Procedural stylized 3D flying saucer with:
 * - Wide circular metallic saucer hull with layered stepped rings.
 * - Deep purple and magenta metallic surfaces with golden accents.
 * - 4 circular side engine pods extended on struts around the rim.
 * - Transparent glass dome enclosing the wizard pilot.
 * - Integrated glowing purple tractor beam underneath.
 * - Smooth pointer tracking and organic idle bobbing in useFrame.
 */
export default function Spaceship({ prefersReducedMotion = false }) {
    const shipGroupRef = useRef();

    // 4 Thruster pods evenly spaced around the circular perimeter (0, 90, 180, 270 degrees)
    const podAngles = useMemo(() => [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2], []);

    // Rim rivet dots around the outer upper ring
    const rivetCount = 12;
    const rivetAngles = useMemo(() => {
        return Array.from({ length: rivetCount }, (_, i) => (i / rivetCount) * Math.PI * 2);
    }, []);

    useFrame((state, delta) => {
        if (!shipGroupRef.current) return;

        const time = state.clock.getElapsedTime();
        const pointer = state.pointer;

        // Check if pointer has interacted (if on touchscreen or idle at origin)
        const isPointerActive = !prefersReducedMotion && (Math.abs(pointer.x) > 0.001 || Math.abs(pointer.y) > 0.001);

        // 1. Idle organic floating movement
        const idleBobSpeed = prefersReducedMotion ? 0.6 : 1.6;
        const idleBobY = Math.sin(time * idleBobSpeed) * (prefersReducedMotion ? 0.04 : 0.12);
        const idleWobbleZ = Math.sin(time * 0.9) * (prefersReducedMotion ? 0.01 : 0.035);
        const idleWobbleX = Math.cos(time * 1.1) * (prefersReducedMotion ? 0.01 : 0.025);
        const idleWobbleY = Math.sin(time * 0.7) * (prefersReducedMotion ? 0.01 : 0.05);

        // 2. Cursor tracking targets (smoothed and bounded)
        let targetX = 0;
        let targetY = idleBobY;
        let targetRotX = 0.18 + idleWobbleX; // Natural slight downward pitch to display deck & wizard
        let targetRotY = idleWobbleY;
        let targetRotZ = idleWobbleZ;

        if (isPointerActive) {
            // Clamped, gentle displacement
            targetX = THREE.MathUtils.clamp(pointer.x * 0.45, -0.65, 0.65);
            targetY = THREE.MathUtils.clamp(pointer.y * 0.35 + idleBobY, -0.5, 0.5);

            // Responsive rotation toward cursor with banking roll
            targetRotX = THREE.MathUtils.clamp(-pointer.y * 0.28 + 0.18 + idleWobbleX, -0.2, 0.45);
            targetRotY = THREE.MathUtils.clamp(pointer.x * 0.45 + idleWobbleY, -0.6, 0.6);
            targetRotZ = THREE.MathUtils.clamp(-pointer.x * 0.22 + idleWobbleZ, -0.3, 0.3);
        }

        // 3. Smooth dampening interpolation
        const dt = Math.min(delta, 0.05);
        const lerpFactor = Math.min(1, dt * 3.8);
        const ship = shipGroupRef.current;

        ship.position.x = THREE.MathUtils.lerp(ship.position.x, targetX, lerpFactor);
        ship.position.y = THREE.MathUtils.lerp(ship.position.y, targetY, lerpFactor);
        ship.rotation.x = THREE.MathUtils.lerp(ship.rotation.x, targetRotX, lerpFactor);
        ship.rotation.y = THREE.MathUtils.lerp(ship.rotation.y, targetRotY, lerpFactor);
        ship.rotation.z = THREE.MathUtils.lerp(ship.rotation.z, targetRotZ, lerpFactor);
    });

    return (
        <group ref={shipGroupRef} position={[0, 0, 0]}>
            {/* ─── 1. Main Saucer Hull (Genuinely Chunky Layered Futuristic Chassis) ─── */}
            <group position={[0, 0, 0]}>
                {/* 1A. Deep Reactor Keel (Solid heavy metallic lower hull core) */}
                <mesh position={[0, -0.42, 0]}>
                    <cylinderGeometry args={[1.30, 0.65, 0.14, 36]} />
                    <meshStandardMaterial
                        color="#150a22"
                        metalness={0.8}
                        roughness={0.35}
                    />
                </mesh>

                {/* 1B. Lower Armored Hull Undercarriage Plating (Deep curved underside) */}
                <mesh position={[0, -0.29, 0]}>
                    <cylinderGeometry args={[1.84, 1.30, 0.14, 36]} />
                    <meshStandardMaterial
                        color="#1f0d32"
                        metalness={0.78}
                        roughness={0.32}
                    />
                </mesh>

                {/* 1C. Lower Underside Golden Accent Trim */}
                <mesh position={[0, -0.22, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[1.84, 0.024, 12, 44]} />
                    <meshStandardMaterial
                        color="#ffd76f"
                        metalness={0.88}
                        roughness={0.18}
                    />
                </mesh>

                {/* 1D. Beveled Lower Underside Chamfer (Slopes outward from underside to sidewall) */}
                <mesh position={[0, -0.17, 0]}>
                    <cylinderGeometry args={[1.96, 1.84, 0.10, 44]} />
                    <meshStandardMaterial
                        color="#2d1245"
                        metalness={0.82}
                        roughness={0.28}
                    />
                </mesh>

                {/* 1E. BROAD DARK METALLIC SIDEWALL (Thick central vertical chassis belt) */}
                {/* Vertical height = 0.24 units, providing a chunky, substantial deep side profile */}
                <mesh position={[0, 0, 0]}>
                    <cylinderGeometry args={[1.96, 1.96, 0.24, 44]} />
                    <meshStandardMaterial
                        color="#220d36"
                        metalness={0.85}
                        roughness={0.24}
                    />
                </mesh>

                {/* 1F. Sidewall Reinforced Armor Strike Band (Central protruding armor belt) */}
                <mesh position={[0, 0, 0]}>
                    <cylinderGeometry args={[1.975, 1.975, 0.06, 44]} />
                    <meshStandardMaterial
                        color="#180826"
                        metalness={0.88}
                        roughness={0.2}
                    />
                </mesh>

                {/* 1G. Sidewall Upper & Lower Recessed Panel Grooves */}
                <mesh position={[0, 0.065, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[1.966, 0.014, 10, 44]} />
                    <meshStandardMaterial
                        color="#ffd76f"
                        metalness={0.85}
                        roughness={0.2}
                    />
                </mesh>
                <mesh position={[0, -0.065, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[1.966, 0.014, 10, 44]} />
                    <meshStandardMaterial
                        color="#4a1d6e"
                        metalness={0.8}
                        roughness={0.25}
                    />
                </mesh>

                {/* 1H. Beveled Upper Rim Chamfer (Slopes inward from sidewall to upper deck) */}
                <mesh position={[0, 0.17, 0]}>
                    <cylinderGeometry args={[1.88, 1.96, 0.10, 44]} />
                    <meshStandardMaterial
                        color="#351552"
                        metalness={0.8}
                        roughness={0.26}
                    />
                </mesh>

                {/* 1I. Main Perimeter Golden Torus Rim (Substantial gleaming gold bead) */}
                <mesh position={[0, 0.22, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[1.88, 0.038, 14, 48]} />
                    <meshStandardMaterial
                        color="#ffd76f"
                        metalness={0.9}
                        roughness={0.16}
                    />
                </mesh>

                {/* 1J. Upper Armored Deck Plate (Carries the Technology Logo Badges) */}
                {/* Slopes inward from r=1.88 at y=0.22 to r=1.48 at y=0.32 */}
                <mesh position={[0, 0.26, 0]}>
                    <cylinderGeometry args={[1.48, 1.88, 0.14, 44]} />
                    <meshStandardMaterial
                        color="#441b6a"
                        metalness={0.78}
                        roughness={0.27}
                    />
                </mesh>

                {/* 1K. Technology Logo Badges Mounted on Upper Armor Deck */}
                <ArmorDecals />

                {/* 1L. Concentric Recessed Golden Armor Seam (Dividing deck tiers) */}
                <mesh position={[0, 0.325, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[1.48, 0.022, 12, 44]} />
                    <meshStandardMaterial
                        color="#ffd76f"
                        metalness={0.88}
                        roughness={0.18}
                    />
                </mesh>

                {/* 1M. Inner Elevated Stepped Armor Deck (Concentric upper tier) */}
                <mesh position={[0, 0.34, 0]}>
                    <cylinderGeometry args={[1.14, 1.46, 0.10, 36]} />
                    <meshStandardMaterial
                        color="#4e2178"
                        metalness={0.76}
                        roughness={0.26}
                    />
                </mesh>

                {/* 1N. Concentric Arcane Cyan Accent Ring on Inner Deck */}
                <mesh position={[0, 0.38, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[1.14, 0.016, 12, 36]} />
                    <meshStandardMaterial
                        color="#75beba"
                        emissive="#75beba"
                        emissiveIntensity={0.35}
                        metalness={0.8}
                        roughness={0.2}
                    />
                </mesh>

                {/* 1O. Cockpit Elevated Collar Base Platform */}
                <mesh position={[0, 0.38, 0]}>
                    <cylinderGeometry args={[0.96, 1.14, 0.08, 40]} />
                    <meshStandardMaterial
                        color="#24143a"
                        metalness={0.7}
                        roughness={0.35}
                    />
                </mesh>

                {/* 1P. Inner Cockpit Deck Floor (Dark Grooved Floor) */}
                <mesh position={[0, 0.401, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <circleGeometry args={[0.88, 36]} />
                    <meshStandardMaterial
                        color="#180e28"
                        metalness={0.5}
                        roughness={0.5}
                    />
                </mesh>

                {/* 1Q. Golden Dome Mounting Ring */}
                <mesh position={[0, 0.41, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[0.86, 0.035, 16, 40]} />
                    <meshStandardMaterial
                        color="#ffd76f"
                        metalness={0.9}
                        roughness={0.16}
                    />
                </mesh>

                {/* 1R. Golden Armor Rivets / Hex Bolts along the concentric seam */}
                {rivetAngles.map((angle, idx) => {
                    const r = 1.48;
                    const rx = Math.cos(angle) * r;
                    const rz = Math.sin(angle) * r;
                    return (
                        <mesh key={`rivet-${idx}`} position={[rx, 0.33, rz]}>
                            <sphereGeometry args={[0.03, 10, 10]} />
                            <meshStandardMaterial
                                color="#ffd76f"
                                emissive="#ffd76f"
                                emissiveIntensity={0.35}
                                metalness={0.88}
                                roughness={0.2}
                            />
                        </mesh>
                    );
                })}
            </group>

            {/* ─── 2. Circular Side Thruster Pods (4 pods on extended struts) ─── */}
            {podAngles.map((angle, idx) => {
                const strutDist = 1.95;
                const podDist = 2.32;
                const sx = Math.cos(angle) * strutDist;
                const sz = Math.sin(angle) * strutDist;
                const px = Math.cos(angle) * podDist;
                const pz = Math.sin(angle) * podDist;

                return (
                    <group key={`engine-pod-${idx}`}>
                        {/* Horizontal Strut Arm */}
                        <mesh position={[sx, 0.02, sz]} rotation={[0, -angle, 0]}>
                            <boxGeometry args={[0.42, 0.08, 0.14]} />
                            <meshStandardMaterial
                                color="#25163d"
                                metalness={0.7}
                                roughness={0.35}
                            />
                        </mesh>

                        {/* Circular Engine Pod Ring */}
                        <group position={[px, 0.02, pz]} rotation={[0, -angle, 0]}>
                            {/* Outer Pod Ring */}
                            <mesh rotation={[Math.PI / 2, 0, 0]}>
                                <torusGeometry args={[0.26, 0.07, 16, 28]} />
                                <meshStandardMaterial
                                    color="#4d1f73"
                                    metalness={0.8}
                                    roughness={0.25}
                                />
                            </mesh>

                            {/* Inner Pod Core (Thruster turbine center) */}
                            <mesh>
                                <cylinderGeometry args={[0.12, 0.12, 0.14, 20]} />
                                <meshStandardMaterial
                                    color="#201132"
                                    metalness={0.75}
                                    roughness={0.3}
                                />
                            </mesh>

                            {/* Glowing Thruster Energy Core (Teal/Cyan magic glow) */}
                            <mesh position={[0, -0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                                <circleGeometry args={[0.16, 20]} />
                                <meshBasicMaterial
                                    color="#75beba"
                                    transparent
                                    opacity={0.85}
                                />
                            </mesh>

                            {/* Golden Cap on Pod Top */}
                            <mesh position={[0, 0.08, 0]}>
                                <sphereGeometry args={[0.045, 10, 10]} />
                                <meshStandardMaterial
                                    color="#ffd76f"
                                    metalness={0.85}
                                    roughness={0.2}
                                />
                            </mesh>

                            {/* Subtle Cyan Pod Tractor Beam (for all 4 pods: Right, Front, Left, and Rear) */}
                            <PodCyanBeam
                                streamId={idx}
                                height={1.45}
                                prefersReducedMotion={prefersReducedMotion}
                            />

                            {/* Continuous Falling Magic Runes Stream (for all 4 pods: Right, Front, Left, and Rear) */}
                            <FallingRunesStream
                                streamId={idx}
                                count={22}
                                maxDistance={1.45}
                                prefersReducedMotion={prefersReducedMotion}
                            />
                        </group>
                    </group>
                );
            })}

            {/* ─── 3. The Wizard Pilot Seated Inside (Elevated to sit on new cockpit floor) ─── */}
            <group position={[0, 0.12, 0]}>
                <WizardPilot />
            </group>

            {/* ─── 4. Transparent Cockpit Glass Dome ─── */}
            {/* Smooth cylindrical base seated on new elevated collar at y = 0.40 */}
            <group position={[0, 0.40, 0]}>
                {/* Cylindrical Glass Wall */}
                <mesh position={[0, 0.42, 0]}>
                    <cylinderGeometry args={[0.82, 0.84, 0.84, 40, 1, true]} />
                    <meshStandardMaterial
                        color="#d8a8ff"
                        transparent
                        opacity={0.32}
                        roughness={0.08}
                        metalness={0.15}
                        side={THREE.DoubleSide}
                        depthWrite={false}
                    />
                </mesh>

                {/* Rounded Top Dome Cap */}
                <mesh position={[0, 0.84, 0]}>
                    <sphereGeometry args={[0.82, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2]} />
                    <meshStandardMaterial
                        color="#e4baff"
                        transparent
                        opacity={0.36}
                        roughness={0.06}
                        metalness={0.15}
                        side={THREE.DoubleSide}
                        depthWrite={false}
                    />
                </mesh>

            </group>

            {/* ─── 5. Soft Glowing Tractor Beam Beneath the Saucer (Docked flush with reactor keel) ─── */}
            <group position={[0, -0.08, 0]}>
                <TractorBeam />
            </group>
        </group>
    );
}
