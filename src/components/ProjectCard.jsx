import React from 'react';
import SpotlightCard from './react-bits/SpotlightCard';
import { withGlitch, triggerPixelGlitch } from '../utils/pixelGlitch';

/**
 * ProjectCard Component
 * 
 * Reusable card representing a project item:
 * - Thumbnail region (screenshot or workshop placeholder graphic)
 * - Category badge and sample entry badge
 * - Title, short description, and technology tags
 * - Action links (Live Demo and GitHub source)
 * - Soft ambient spotlight tracking via SpotlightCard
 */
export default function ProjectCard({ project }) {
    const {
        title,
        category,
        shortDescription,
        techStack = [],
        thumbnailUrl,
        thumbnailPlaceholderType = 'flask',
        liveUrl,
        repoUrl,
        isSample,
    } = project;

    const hasLiveLink = Boolean(liveUrl && liveUrl !== '#' && liveUrl.trim() !== '');
    const hasRepoLink = Boolean(repoUrl && repoUrl !== '#' && repoUrl.trim() !== '');

    return (
        <article
            className="project-card"
            aria-label={`Project: ${title}`}
            onClick={withGlitch()}
        >
            <SpotlightCard
                spotlightColor="rgba(255, 215, 111, 0.07)"
                spotlightSize={340}
            >
                {/* Thumbnail Region */}
                <div className="project-card-thumbnail" aria-hidden="true">
                    {thumbnailUrl ? (
                        <img
                            src={thumbnailUrl}
                            alt={`${title} interface preview`}
                            className="card-thumbnail-image"
                            loading="lazy"
                        />
                    ) : (
                        <div className={`card-placeholder-graphic placeholder-${thumbnailPlaceholderType}`}>
                            <div className="card-grid-texture" />

                            {/* Centered Potion-Workshop Pixel Glyphs */}
                            <div className="placeholder-center-symbol">
                                {thumbnailPlaceholderType === 'flask' && (
                                    <svg viewBox="0 0 40 40" className="placeholder-svg" fill="none">
                                        <path d="M17 6h6v4h-6zM18 10v6l-8 14c-1 2 0 4 3 4h14c3 0 4-2 3-4l-8-14v-6" stroke="#ffd76f" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                        <circle cx="20" cy="28" r="2" fill="#ffd76f" />
                                        <circle cx="16" cy="25" r="1.5" fill="#a7e8ad" />
                                        <circle cx="24" cy="24" r="1.5" fill="#75beba" />
                                    </svg>
                                )}
                                {thumbnailPlaceholderType === 'crystal' && (
                                    <svg viewBox="0 0 40 40" className="placeholder-svg" fill="none">
                                        <polygon points="20,4 28,14 20,36 12,14" stroke="#a7e8ad" strokeWidth="2" strokeLinejoin="round" />
                                        <line x1="20" y1="4" x2="20" y2="36" stroke="rgba(167, 232, 173, 0.4)" strokeWidth="1.5" />
                                        <line x1="12" y1="14" x2="28" y2="14" stroke="rgba(167, 232, 173, 0.4)" strokeWidth="1.5" />
                                    </svg>
                                )}
                                {thumbnailPlaceholderType === 'matrix' && (
                                    <svg viewBox="0 0 40 40" className="placeholder-svg" fill="none">
                                        <rect x="10" y="10" width="8" height="8" fill="#ffd76f" />
                                        <rect x="22" y="10" width="8" height="8" fill="rgba(255, 215, 111, 0.3)" />
                                        <rect x="10" y="22" width="8" height="8" fill="rgba(117, 190, 186, 0.4)" />
                                        <rect x="22" y="22" width="8" height="8" fill="#75beba" />
                                        <rect x="8" y="8" width="24" height="24" stroke="#504364" strokeWidth="1.5" />
                                    </svg>
                                )}
                                {thumbnailPlaceholderType === 'cauldron' && (
                                    <svg viewBox="0 0 40 40" className="placeholder-svg" fill="none">
                                        <path d="M8 18c0 10 5 16 12 16s12-6 12-16H8z" stroke="#f6a2be" strokeWidth="2" />
                                        <path d="M12 18V12h16v6" stroke="rgba(246, 162, 190, 0.6)" strokeWidth="1.5" />
                                        <circle cx="16" cy="14" r="1.5" fill="#ffd76f" />
                                        <circle cx="24" cy="13" r="1" fill="#ffd76f" />
                                    </svg>
                                )}
                                <span className="placeholder-watermark">Screenshot Slot</span>
                            </div>

                            {/* Corner Badges */}
                            <div className="card-top-badges">
                                <span className="badge-category">{category}</span>
                                {isSample && <span className="badge-sample">[Sample Entry]</span>}
                            </div>
                        </div>
                    )}
                </div>

                {/* Content Body */}
                <div className="project-card-body">
                    <h3 className="project-card-title">{title}</h3>
                    <p className="project-card-description">{shortDescription}</p>

                    {/* Tech Stack Tags */}
                    <div className="project-tech-tags" aria-label="Technologies used">
                        {techStack.map((tech) => (
                            <span key={tech} className="tech-tag">
                                {tech}
                            </span>
                        ))}
                    </div>
                </div>

                {/* Footer Actions */}
                <div className="project-card-footer">
                    <div className="project-card-links">
                        {hasLiveLink ? (
                            <a
                                href={liveUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    triggerPixelGlitch(e.currentTarget, e);
                                }}
                                className="card-link-action live-link"
                                aria-label={`View live demo for ${title}`}
                            >
                                <span>Live Demo</span>
                                <span aria-hidden="true">↗</span>
                            </a>
                        ) : (
                            <span className="card-link-action disabled-link" title="Demo link not configured yet">
                                <span>Demo Unconfigured</span>
                            </span>
                        )}

                        {hasRepoLink ? (
                            <a
                                href={repoUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    triggerPixelGlitch(e.currentTarget, e);
                                }}
                                className="card-link-action repo-link"
                                aria-label={`View repository on GitHub for ${title}`}
                            >
                                <span>Source Code</span>
                                <span aria-hidden="true">↗</span>
                            </a>
                        ) : (
                            <span className="card-link-action disabled-link" title="Repository link not configured yet">
                                <span>Source Unconfigured</span>
                            </span>
                        )}
                    </div>
                </div>
            </SpotlightCard>
        </article>
    );
}
