import React from 'react';
import SpotlightCard from './react-bits/SpotlightCard';
import ProjectSymbolIcon from './ProjectSymbolIcon';
import { withGlitch, triggerPixelGlitch } from '../utils/pixelGlitch';

/**
 * ProjectCard Component
 *
 * Reusable card representing a project item:
 * - Thumbnail region (screenshot or clean workshop placeholder graphic)
 * - Title, short description, and technology tags
 * - Action links/buttons (Live Demo when deployed + GitHub repository)
 * - Soft ambient spotlight tracking via SpotlightCard
 */
export default function ProjectCard({ project }) {
    const {
        title,
        shortDescription,
        techStack = [],
        thumbnailUrl,
        thumbnailFit = 'cover',
        thumbnailBg,
        thumbnailPlaceholderType = 'flask',
        liveUrl,
        repoUrl,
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
                <div
                    className="project-card-thumbnail"
                    aria-hidden="true"
                    style={thumbnailUrl && thumbnailBg ? { backgroundColor: thumbnailBg } : undefined}
                >
                    {thumbnailUrl ? (
                        <img
                            src={thumbnailUrl}
                            alt={`${title} interface preview`}
                            className={`card-thumbnail-image${thumbnailFit === 'contain' ? ' card-thumbnail-image--contain' : ''}`}
                            loading="lazy"
                        />
                    ) : (
                        <div className={`card-placeholder-graphic placeholder-${thumbnailPlaceholderType}`}>
                            <div className="card-grid-texture" />

                            <div className="placeholder-center-symbol">
                                <ProjectSymbolIcon type={thumbnailPlaceholderType} />
                                <span className="placeholder-watermark">Preview Coming Soon</span>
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
                {(hasLiveLink || hasRepoLink) && (
                    <div className="project-card-footer">
                        <div className="project-card-links">
                            {hasLiveLink && (
                                <a
                                    href={liveUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        triggerPixelGlitch(e.currentTarget, e);
                                    }}
                                    className="card-link-action live-link"
                                    aria-label={`View live deployment for ${title}`}
                                >
                                    <span>Live Demo</span>
                                    <span aria-hidden="true">↗</span>
                                </a>
                            )}

                            {hasRepoLink && (
                                <a
                                    href={repoUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        triggerPixelGlitch(e.currentTarget, e);
                                    }}
                                    className="card-link-action repo-link"
                                    aria-label={`View ${title} repository on GitHub`}
                                >
                                    <span>GitHub</span>
                                    <span aria-hidden="true">↗</span>
                                </a>
                            )}
                        </div>
                    </div>
                )}
            </SpotlightCard>
        </article>
    );
}
