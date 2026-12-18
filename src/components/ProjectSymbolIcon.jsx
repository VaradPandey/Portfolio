import React from 'react';

/**
 * Shared workshop pixel/geometric icon rendered in card placeholders and mobile project tiles.
 */
export default function ProjectSymbolIcon({ type = 'flask', className = 'placeholder-svg' }) {
    if (type === 'crystal') {
        return (
            <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
                <polygon points="20,4 28,14 20,36 12,14" stroke="#a7e8ad" strokeWidth="2" strokeLinejoin="round" />
                <line x1="20" y1="4" x2="20" y2="36" stroke="rgba(167, 232, 173, 0.4)" strokeWidth="1.5" />
                <line x1="12" y1="14" x2="28" y2="14" stroke="rgba(167, 232, 173, 0.4)" strokeWidth="1.5" />
            </svg>
        );
    }

    if (type === 'matrix') {
        return (
            <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
                <rect x="10" y="10" width="8" height="8" fill="#ffd76f" />
                <rect x="22" y="10" width="8" height="8" fill="rgba(255, 215, 111, 0.3)" />
                <rect x="10" y="22" width="8" height="8" fill="rgba(117, 190, 186, 0.4)" />
                <rect x="22" y="22" width="8" height="8" fill="#75beba" />
                <rect x="8" y="8" width="24" height="24" stroke="#504364" strokeWidth="1.5" />
            </svg>
        );
    }

    if (type === 'cauldron') {
        return (
            <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
                <path d="M8 18c0 10 5 16 12 16s12-6 12-16H8z" stroke="#f6a2be" strokeWidth="2" />
                <path d="M12 18V12h16v6" stroke="rgba(246, 162, 190, 0.6)" strokeWidth="1.5" />
                <circle cx="16" cy="14" r="1.5" fill="#ffd76f" />
                <circle cx="24" cy="13" r="1" fill="#ffd76f" />
            </svg>
        );
    }

    return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
            <path d="M17 6h6v4h-6zM18 10v6l-8 14c-1 2 0 4 3 4h14c3 0 4-2 3-4l-8-14v-6" stroke="#ffd76f" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="20" cy="28" r="2" fill="#ffd76f" />
            <circle cx="16" cy="25" r="1.5" fill="#a7e8ad" />
            <circle cx="24" cy="24" r="1.5" fill="#75beba" />
        </svg>
    );
}
