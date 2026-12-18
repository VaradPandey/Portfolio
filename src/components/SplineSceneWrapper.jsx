import React, { Suspense, lazy } from 'react';
import '../styles/spline-wrapper.css';

const SpaceshipScene = lazy(() => import('./scene/SpaceshipScene'));

/**
 * Fallback static illustration if WebGL is unavailable.
 */
function WorkshopFallbackStage() {
    return (
        <div className="workshop-stage">
            <div className="workshop-glow" aria-hidden="true" />
            <div className="pixel-sparkles" aria-hidden="true">
                <span className="sparkle sparkle-1">✦</span>
                <span className="sparkle sparkle-2">✦</span>
                <span className="sparkle sparkle-3">✦</span>
                <span className="sparkle sparkle-4">✦</span>
            </div>
            <div className="potion-apparatus" aria-hidden="true">
                <svg
                    className="potion-flask"
                    viewBox="0 0 120 140"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                >
                    <rect x="50" y="10" width="20" height="8" rx="2" fill="#ffd76f" />
                    <rect x="54" y="18" width="12" height="30" fill="rgba(247, 235, 201, 0.4)" stroke="#504364" strokeWidth="2" />
                    <path
                        d="M54 48 L22 108 C18 116 24 126 34 126 L86 126 C96 126 102 116 98 108 L66 48 Z"
                        fill="rgba(73, 67, 96, 0.55)"
                        stroke="#504364"
                        strokeWidth="3"
                    />
                    <path
                        d="M35 102 L30 112 C28 118 32 122 38 122 L82 122 C88 122 92 118 90 112 L85 102 C80 106 70 100 60 104 C50 108 40 100 35 102 Z"
                        fill="url(#fallback-potion-gradient)"
                    />
                    <circle cx="56" cy="94" r="3" fill="#ffd76f" opacity="0.9" />
                    <circle cx="68" cy="80" r="2.5" fill="#a7e8ad" opacity="0.8" />
                    <circle cx="52" cy="70" r="2" fill="#ffd76f" opacity="0.7" />
                    <path
                        d="M38 108 L54 62"
                        stroke="rgba(247, 235, 201, 0.4)"
                        strokeWidth="3"
                        strokeLinecap="round"
                    />
                    <defs>
                        <linearGradient id="fallback-potion-gradient" x1="60" y1="95" x2="60" y2="124" gradientUnits="userSpaceOnUse">
                            <stop offset="0%" stopColor="#a7e8ad" />
                            <stop offset="60%" stopColor="#75beba" />
                            <stop offset="100%" stopColor="#ffd76f" />
                        </linearGradient>
                    </defs>
                </svg>
                <div className="pedestal-bench">
                    <div className="bench-surface" />
                    <div className="bench-shadow" />
                </div>
            </div>
        </div>
    );
}

/**
 * SplineSceneWrapper
 * 
 * Responsive container embedding the custom React Three Fiber 3D Wizard Spaceship scene.
 * Reuses the existing layout slot, preserving responsive sizing and fallback capability.
 */
export default function SplineSceneWrapper() {
    return (
        <div className="spline-wrapper" role="region" aria-label="Interactive 3D Wizard Spaceship Scene">
            <div className="spline-viewport">
                {/* 3D Wizard Spaceship Scene with async chunk loading & WebGL fallback */}
                <Suspense fallback={<WorkshopFallbackStage />}>
                    <SpaceshipScene fallback={<WorkshopFallbackStage />} />
                </Suspense>

                {/* Scene Status Badge */}
                <div className="slot-badge" aria-hidden="true">
                    <span className="badge-dot" />
                    <span className="badge-text">It's me hovering around and spawning cool projects</span>
                </div>
            </div>
        </div>
    );
}
