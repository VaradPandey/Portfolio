import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import wizardModelUrl from '../../assets/Meshy_AI__1012120402_texture.glb';

/**
 * Creates the smooth, continuous draped shoulder mantle / capelet geometry.
 * Preserves the exact cape shape approved by the user:
 * - Flows continuously from the base of the hood down over both shoulders.
 * - Smoothly covers the tops and outer contours of the shoulders and wraps around the upper arms.
 */
function createDrapedMantleGeometry() {
    const geom = new THREE.BufferGeometry();
    const radialSegments = 48;
    const verticalSegments = 16;

    const positions = [];
    const uvs = [];
    const indices = [];

    // Vertical layers from neck base (v = 0, y ≈ 0.52) down to cockpit collar / hem
    for (let j = 0; j <= verticalSegments; j++) {
        const v = j / verticalSegments;

        for (let i = 0; i <= radialSegments; i++) {
            const u = i / radialSegments;
            const theta = u * Math.PI * 2;

            const cos = Math.cos(theta);
            const sin = Math.sin(theta);
            const absCos = Math.abs(cos);

            // Determine target bottom hem Y for this radial angle theta:
            // - Over the upper arm (|cos| around 0.66 - 0.86, front), the outer cape hem
            //   naturally arches and drapes over the bicep to y ≈ 0.315, overlapping the sleeve.
            // - Everywhere else (outer flanks, inner flanks, front center, and entire back),
            //   the fabric flows smoothly down to the cockpit rim/collar at y ≈ 0.245.
            let targetBottomY = 0.245;
            if (sin > 0.25 && absCos >= 0.64 && absCos <= 0.86) {
                const armT = 1 - Math.abs(absCos - 0.75) / 0.11;
                const smoothArmT = Math.sin(armT * Math.PI * 0.5);
                targetBottomY = 0.245 + smoothArmT * 0.072 * (sin / 0.95); // arches to ~0.317
            }

            // Height interpolated smoothly from neck base (0.52) down to targetBottomY
            let currentY = 0.52 - Math.pow(v, 0.88) * (0.52 - targetBottomY);

            // Shoulder width rx: flares naturally over shoulders to outer drape
            const rx = 0.24 + Math.sin(v * Math.PI * 0.5) * 0.22;

            // Tailored depth rz for back, front-center, inner flanks, and outer shoulders
            let rz;
            if (sin < 0) {
                // Back of cape
                rz = 0.22 + v * 0.09;
            } else {
                // Front
                if (absCos < 0.25) {
                    // Under beard / front center
                    rz = 0.21 + v * 0.06;
                    // Gentle dip under beard
                    currentY -= (1 - absCos / 0.25) * 0.016 * (1 - v * 0.5);
                } else if (absCos < 0.65) {
                    // Inner flank pocket (between chest and sleeve)
                    // Fills forward to meet inner arm surface seamlessly
                    const flankT = (absCos - 0.25) / 0.40;
                    const fillBulge = Math.sin(flankT * Math.PI) * 0.035 * v;
                    rz = 0.22 + v * 0.08 + fillBulge;
                } else if (absCos <= 0.86) {
                    // Over upper arm - draped cloth overlapping the sleeve
                    rz = 0.24 + v * 0.07;
                } else {
                    // Outer flank - wraps around outer bicep down to collar
                    rz = 0.22 + v * 0.08;
                }
            }

            // Gentle shoulder wave for natural cloth folds
            const shoulderWave = Math.sin(theta * 2) * 0.005 * Math.sin(v * Math.PI);
            currentY += shoulderWave;

            const x = cos * rx;
            const z = sin * rz + 0.015;

            positions.push(x, currentY, z);
            uvs.push(u, v);
        }
    }

    for (let j = 0; j < verticalSegments; j++) {
        for (let i = 0; i < radialSegments; i++) {
            const a = j * (radialSegments + 1) + i;
            const b = (j + 1) * (radialSegments + 1) + i;
            const c = (j + 1) * (radialSegments + 1) + (i + 1);
            const d = j * (radialSegments + 1) + (i + 1);

            indices.push(a, b, d);
            indices.push(b, c, d);
        }
    }

    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    return geom;
}

/**
 * Creates a continuous, smoothly tapering robe sleeve geometry.
 * Extends naturally from deep beneath the cape (P0 at shoulder) along the 3D arm curve
 * down to the flared wizard cuff at the cockpit rim (P4 at z ≈ 0.58).
 */
function createContinuousSleeveGeometry(isLeft) {
    const geom = new THREE.BufferGeometry();
    const sign = isLeft ? -1 : 1;

    // Smooth 3D arm guide curve from shoulder down to the cockpit rim
    const curvePoints = [
        new THREE.Vector3(sign * 0.36, 0.44, 0.08),    // P0: shoulder inside mantle
        new THREE.Vector3(sign * 0.33, 0.41, 0.22),    // P1: upper arm
        new THREE.Vector3(sign * 0.30, 0.385, 0.36),   // P2: elbow
        new THREE.Vector3(sign * 0.268, 0.368, 0.48),  // P3: forearm reaching forward
        new THREE.Vector3(sign * 0.235, 0.355, 0.58),  // P4: flared cuff opening at rim
    ];

    const curve = new THREE.CatmullRomCurve3(curvePoints);
    const numRings = 24;
    const radialSegs = 24;

    const positions = [];
    const uvs = [];
    const indices = [];

    for (let j = 0; j <= numRings; j++) {
        const t = j / numRings;
        const pt = curve.getPointAt(t);
        const tangent = curve.getTangentAt(t).normalize();

        const up = new THREE.Vector3(0, 1, 0);
        let normal = new THREE.Vector3().crossVectors(tangent, up).normalize();
        if (normal.lengthSq() < 0.001) {
            normal = new THREE.Vector3(1, 0, 0);
        }
        const binormal = new THREE.Vector3().crossVectors(tangent, normal).normalize();

        // Natural gradual cloth taper along the arm to the wrist without any hollow flared lip
        const rad = 0.086 - t * 0.034;
        const rX = rad * 1.02;
        const rY = rad * 0.98;

        for (let i = 0; i <= radialSegs; i++) {
            const u = i / radialSegs;
            const angle = u * Math.PI * 2;

            const cos = Math.cos(angle);
            const sin = Math.sin(angle);

            const x = pt.x + normal.x * (cos * rX) + binormal.x * (sin * rY);
            const y = pt.y + normal.y * (cos * rX) + binormal.y * (sin * rY);
            const z = pt.z + normal.z * (cos * rX) + binormal.z * (sin * rY);

            positions.push(x, y, z);
            uvs.push(u, t);
        }
    }

    for (let j = 0; j < numRings; j++) {
        for (let i = 0; i < radialSegs; i++) {
            const a = j * (radialSegs + 1) + i;
            const b = (j + 1) * (radialSegs + 1) + i;
            const c = (j + 1) * (radialSegs + 1) + (i + 1);
            const d = j * (radialSegs + 1) + (i + 1);

            indices.push(a, b, d);
            indices.push(b, c, d);
        }
    }

    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    return geom;
}

/**
 * Creates a clean, smooth skin-coloured wrist geometry that connects the sleeve
 * seamlessly into the existing skin-coloured sphere, with zero redundant geometry
 * enclosing or surrounding the sphere.
 */
function createOrganicHandGeometry(isLeft) {
    const geom = new THREE.BufferGeometry();
    const sign = isLeft ? -1 : 1;

    const baseX = sign * 0.235;

    // Smooth wrist slices connecting from inside the sleeve directly into the sphere
    const slices = [
        { z: 0.540, y: 0.356, w: 0.076, h: 0.064 }, // Inside sleeve
        { z: 0.570, y: 0.358, w: 0.080, h: 0.068 }, // Emerging from sleeve
        { z: 0.600, y: 0.361, w: 0.084, h: 0.072 }, // Wrist bridge
        { z: 0.628, y: 0.364, w: 0.088, h: 0.076 }, // Embedding cleanly into the sphere
    ];

    const radialSegs = 24;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let j = 0; j < slices.length; j++) {
        const s = slices[j];
        const v = j / (slices.length - 1);

        for (let i = 0; i <= radialSegs; i++) {
            const u = i / radialSegs;
            const angle = u * Math.PI * 2;

            const cos = Math.cos(angle);
            const sin = Math.sin(angle);

            let rx = s.w * 0.5;
            let ry = s.h * 0.5;

            const x = baseX + cos * rx;
            const y = s.y + sin * ry;
            const z = s.z;

            positions.push(x, y, z);
            uvs.push(u, v);
        }
    }

    // Build quads between rings
    for (let j = 0; j < slices.length - 1; j++) {
        for (let i = 0; i < radialSegs; i++) {
            const a = j * (radialSegs + 1) + i;
            const b = (j + 1) * (radialSegs + 1) + i;
            const c = (j + 1) * (radialSegs + 1) + (i + 1);
            const d = j * (radialSegs + 1) + (i + 1);

            indices.push(a, b, d);
            indices.push(b, c, d);
        }
    }

    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    return geom;
}

/**
 * WizardPilot Component
 *
 * Integrated 3D character with continuous sleeves, smooth wrist transitions,
 * and relaxed hands resting naturally on the cockpit rim:
 * - GLB wizard scaled and positioned so hood, face, and beard sit naturally.
 * - Single continuous draped mantle smoothly covering both shoulders.
 * - Continuous, organically tapering robe sleeves extending from deep under the cape to the wrists.
 * - Hands emerging smoothly from the sleeve cuffs, resting flush upon the cockpit rim.
 * - Zero separate blocks, zero cut-off wrists, zero hollow sleeve gaps.
 */
export default function WizardPilot() {
    const groupRef = useRef();
    const modelGroupRef = useRef();
    const { scene } = useGLTF(wizardModelUrl);

    // Clone the scene for clean isolation (mesh is pre-clipped at export time)
    const model = useMemo(() => {
        return scene.clone(true);
    }, [scene]);

    // Custom smooth geometries
    const mantleGeometry = useMemo(() => createDrapedMantleGeometry(), []);
    const leftSleeveGeometry = useMemo(() => createContinuousSleeveGeometry(true), []);
    const rightSleeveGeometry = useMemo(() => createContinuousSleeveGeometry(false), []);
    const leftHandGeometry = useMemo(() => createOrganicHandGeometry(true), []);
    const rightHandGeometry = useMemo(() => createOrganicHandGeometry(false), []);

    return (
        <group ref={groupRef} position={[0, 0, 0]}>
            {/* ─── 1. The GLB Wizard Character ─── */}
            <group
                ref={modelGroupRef}
                position={[0, 0.005, 0.015]}
                scale={[1.56, 1.56, 1.56]}
            >
                <primitive object={model} />
            </group>

            {/* ─── 2. Continuous Draped Shoulder Cape / Mantle ─── */}
            <mesh geometry={mantleGeometry}>
                <meshStandardMaterial
                    color="#25223d"
                    roughness={0.65}
                    metalness={0.12}
                    side={THREE.DoubleSide}
                />
            </mesh>

            {/* ─── 3. Continuous Tapered Robe Sleeves ─── */}
            {/* Left Sleeve (Flows continuously from deep under cape to wrist) */}
            <mesh geometry={leftSleeveGeometry}>
                <meshStandardMaterial
                    color="#25223d"
                    roughness={0.65}
                    metalness={0.12}
                    side={THREE.DoubleSide}
                />
            </mesh>

            {/* Right Sleeve (Flows continuously from deep under cape to wrist) */}
            <mesh geometry={rightSleeveGeometry}>
                <meshStandardMaterial
                    color="#25223d"
                    roughness={0.65}
                    metalness={0.12}
                    side={THREE.DoubleSide}
                />
            </mesh>

            {/* ─── 4. Organic Hands Resting on Cockpit Rim ─── */}
            {/* Left Hand & Wrist with embedded palm sphere for a rounded closed fist */}
            <group>
                <mesh geometry={leftHandGeometry}>
                    <meshStandardMaterial
                        color="#fcd8bf"
                        roughness={0.45}
                        metalness={0.04}
                    />
                </mesh>
                <mesh position={[-0.235, 0.364, 0.665]}>
                    <sphereGeometry args={[0.058, 24, 24]} />
                    <meshStandardMaterial
                        color="#fcd8bf"
                        roughness={0.45}
                        metalness={0.04}
                    />
                </mesh>
            </group>

            {/* Right Hand & Wrist with embedded palm sphere for a rounded closed fist */}
            <group>
                <mesh geometry={rightHandGeometry}>
                    <meshStandardMaterial
                        color="#fcd8bf"
                        roughness={0.45}
                        metalness={0.04}
                    />
                </mesh>
                <mesh position={[0.235, 0.364, 0.665]}>
                    <sphereGeometry args={[0.058, 24, 24]} />
                    <meshStandardMaterial
                        color="#fcd8bf"
                        roughness={0.45}
                        metalness={0.04}
                    />
                </mesh>
            </group>
        </group>
    );
}

useGLTF.preload(wizardModelUrl);
