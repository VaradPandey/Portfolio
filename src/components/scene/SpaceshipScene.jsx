import React, { Suspense, useState, useEffect, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import Spaceship from './Spaceship';

/**
 * Simple Error Boundary for WebGL initialization failure.
 */
class WebGLBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidCatch(error, errorInfo) {
        console.warn('WebGL / R3F Error caught by boundary:', error, errorInfo);
    }

    render() {
        if (this.state.hasError) {
            return this.props.fallback || null;
        }
        return this.props.children;
    }
}

/**
 * Background Magical Particles inside the 3D scene
 */
function SceneParticles({ count = 24 }) {
    const particles = React.useMemo(() => {
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 8;
            positions[i * 3 + 1] = (Math.random() - 0.5) * 6;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 4 - 1;
        }
        return positions;
    }, [count]);

    return (
        <points>
            <bufferGeometry>
                <bufferAttribute
                    attach="attributes-position"
                    count={count}
                    array={particles}
                    itemSize={3}
                />
            </bufferGeometry>
            <pointsMaterial
                size={0.045}
                color="#ffd76f"
                transparent
                opacity={0.65}
                depthWrite={false}
            />
        </points>
    );
}

/**
 * SpaceshipScene Component
 *
 * Full React Three Fiber scene encapsulating lighting, camera,
 * the 3D wizard spaceship, and background particle ambiance.
 */
export default function SpaceshipScene({ fallback = null }) {
    const [supportsWebGL, setSupportsWebGL] = useState(true);
    const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
    const [isInView, setIsInView] = useState(true);
    const [isTabVisible, setIsTabVisible] = useState(
        typeof document !== 'undefined' ? !document.hidden : true
    );
    const containerRef = useRef(null);

    useEffect(() => {
        // Detect WebGL capability safely
        try {
            const canvas = document.createElement('canvas');
            const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
            if (!gl) setSupportsWebGL(false);
        } catch {
            setSupportsWebGL(false);
        }

        // Accessibility: listen for reduced motion preference
        let mediaQuery = null;
        let mediaListener = null;
        if (typeof window !== 'undefined') {
            mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
            setPrefersReducedMotion(mediaQuery.matches);
            mediaListener = (e) => setPrefersReducedMotion(e.matches);
            mediaQuery.addEventListener('change', mediaListener);
        }

        // Pause WebGL when tab is hidden
        const handleVisibilityChange = () => {
            setIsTabVisible(!document.hidden);
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            if (mediaQuery && mediaListener) {
                mediaQuery.removeEventListener('change', mediaListener);
            }
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, []);

    // Pause WebGL rendering when hero scene is scrolled off-screen
    useEffect(() => {
        const el = containerRef.current;
        if (!el || typeof IntersectionObserver === 'undefined') return;

        const observer = new IntersectionObserver(
            ([entry]) => {
                setIsInView(entry.isIntersecting);
            },
            { rootMargin: '150px 0px' }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [supportsWebGL]);

    if (!supportsWebGL) {
        return fallback;
    }

    const isSceneActive = isInView && isTabVisible;

    return (
        <WebGLBoundary fallback={fallback}>
            <div
                ref={containerRef}
                className="spaceship-canvas-container"
                style={{
                    position: 'relative',
                    width: '100%',
                    height: '100%',
                    touchAction: 'pan-y', // Allow smooth vertical page scrolling on touchscreens
                }}
            >
                <Canvas
                    frameloop={isSceneActive ? 'always' : 'never'}
                    camera={{ position: [0, 0.45, 6.2], fov: 46 }}
                    dpr={[1, 1.5]}
                    gl={{
                        antialias: true,
                        alpha: true,
                        powerPreference: 'high-performance',
                    }}
                    style={{ pointerEvents: 'auto' }}
                >
                    {/* ─── Lighting Setup ─── */}
                    {/* 1. Ambient soft purple scene fill */}
                    <ambientLight color="#5d4b88" intensity={1.35} />

                    {/* 2. Key Directional Light: Warm golden highlight from top-right */}
                    <directionalLight
                        position={[4, 6, 5]}
                        color="#fff2db"
                        intensity={2.2}
                    />

                    {/* 3. Fill Light: Cool teal rim from left */}
                    <directionalLight
                        position={[-4, 2, 4]}
                        color="#75beba"
                        intensity={1.1}
                    />

                    {/* 4. Backlight / Rim Light: Vibrant magenta glow highlighting dome and hull curves */}
                    <pointLight
                        position={[0, 3, -3.5]}
                        color="#e056fd"
                        intensity={2.8}
                        distance={12}
                    />

                    {/* 5. Cockpit Interior Light: Warm crisp illumination on the wizard's face & beard */}
                    <pointLight
                        position={[0, 0.45, 0.55]}
                        color="#fff2e2"
                        intensity={2.4}
                        distance={4}
                    />

                    {/* ─── 3D Content ─── */}
                    <Suspense fallback={null}>
                        {/* Background Floating Magical Sparkles */}
                        <SceneParticles count={22} />

                        {/* The Wizard Spaceship with Pointer Interaction (Lowered slightly for balanced framing) */}
                        <group position={[0, -0.32, 0]}>
                            <Spaceship prefersReducedMotion={prefersReducedMotion} />
                        </group>
                    </Suspense>
                </Canvas>
            </div>
        </WebGLBoundary>
    );
}
