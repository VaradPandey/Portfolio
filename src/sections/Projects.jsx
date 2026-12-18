import React, { useRef, useState, useEffect } from 'react';
import ProjectCard from '../components/ProjectCard';
import ProjectSymbolIcon from '../components/ProjectSymbolIcon';
import { projects } from '../data/projects';
import { gsap, useGSAP } from '../utils/gsap';
import { withGlitch, triggerPixelGlitch } from '../utils/pixelGlitch';
import '../styles/projects.css';

/**
 * Projects Section
 *
 * Featured work showcase:
 * - Tablet/Desktop (>= 768px): 2-column full ProjectCard grid
 * - Mobile (< 768px, where the hamburger drawer toggle appears): compact 2x2 square tiles
 *   opening a blurred-backdrop native modal <dialog> with complete project details
 */
export default function Projects() {
    const projectsRef = useRef(null);
    const dialogRef = useRef(null);
    const [selectedProject, setSelectedProject] = useState(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        if (selectedProject) {
            if (!dialog.open) {
                dialog.showModal();
            }
        } else if (dialog.open) {
            dialog.close();
        }
    }, [selectedProject]);

    // Progressive fallback for browsers without native dialog `closedby="any"` (e.g., Safari)
    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

        const isOutside = (e) => {
            const rect = dialog.getBoundingClientRect();
            return e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
        };

        let pressedOutside = false;
        const onPointerDown = (e) => {
            pressedOutside = isOutside(e);
        };
        const onPointerUp = (e) => {
            if (pressedOutside && isOutside(e) && dialog.open) {
                dialog.close();
            }
            pressedOutside = false;
        };

        dialog.addEventListener('pointerdown', onPointerDown);
        dialog.addEventListener('pointerup', onPointerUp);
        return () => {
            dialog.removeEventListener('pointerdown', onPointerDown);
            dialog.removeEventListener('pointerup', onPointerUp);
        };
    }, []);

    useGSAP(() => {
        if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

        // Section Header Reveal
        gsap.from('.projects-header', {
            scrollTrigger: {
                trigger: '.projects-header',
                start: 'top 92%',
                once: true,
            },
            opacity: 0,
            y: 20,
            duration: 0.55,
            ease: 'power2.out',
            clearProps: 'opacity,transform',
        });

        // Staggered Project Cards & Mobile Tiles Entrance
        gsap.from('.project-card, .project-square-tile', {
            scrollTrigger: {
                trigger: '#projects',
                start: 'top 88%',
                once: true,
            },
            opacity: 0,
            y: 20,
            duration: 0.55,
            stagger: 0.1,
            ease: 'power2.out',
            clearProps: 'opacity,transform',
        });
    }, { scope: projectsRef });

    const hasModalLiveLink = Boolean(selectedProject?.liveUrl && selectedProject.liveUrl !== '#');
    const hasModalRepoLink = Boolean(selectedProject?.repoUrl && selectedProject.repoUrl !== '#');

    return (
        <section id="projects" ref={projectsRef} className="projects-section" aria-label="Selected Projects">
            <div className="container">
                <div className="projects-header">
                    <div className="section-label">✦ SELECTED CREATIONS</div>
                    <h2 className="projects-title">Featured Projects</h2>
                    <p className="projects-subtitle">
                        Full-stack systems, real-time applications, and AI-assisted platforms built and shipped from the workshop.
                    </p>
                </div>

                {/* Mobile (< 480px: 2x2) / Mid (< 768px: 4x1) Compact Square Tiles */}
                <div className="projects-square-grid">
                    {projects.map((project) => (
                        <button
                            key={project.id}
                            type="button"
                            className="project-square-tile"
                            onClick={(e) => {
                                triggerPixelGlitch(e.currentTarget, e);
                                setSelectedProject(project);
                            }}
                            aria-label={`View details for ${project.title}`}
                        >
                            <div className="card-grid-texture" aria-hidden="true" />
                            <span className="square-tile-title">{project.title}</span>
                            <span className="square-tile-hint" aria-hidden="true">Details</span>
                        </button>
                    ))}
                </div>

                {/* Tablet / Desktop (>= 768px): Full 2-Column Project Cards */}
                <div className="projects-grid">
                    {projects.map((project) => (
                        <ProjectCard key={project.id} project={project} />
                    ))}
                </div>
            </div>

            {/* Blurred-Backdrop Project Details Modal */}
            <dialog
                ref={dialogRef}
                closedby="any"
                className="project-modal-dialog"
                aria-labelledby="project-modal-title"
                onClose={() => {
                    if (dialogRef.current) {
                        dialogRef.current.returnValue = '';
                    }
                    setSelectedProject(null);
                }}
            >
                {selectedProject && (
                    <div className="project-modal-inner">
                        <button
                            type="button"
                            className="project-modal-close"
                            onClick={withGlitch(() => dialogRef.current?.close())}
                            aria-label="Close project details"
                            autoFocus
                        >
                            ✕
                        </button>

                        <div
                            className="project-modal-thumbnail"
                            style={
                                selectedProject.thumbnailUrl && selectedProject.thumbnailBg
                                    ? { backgroundColor: selectedProject.thumbnailBg }
                                    : undefined
                            }
                        >
                            {selectedProject.thumbnailUrl ? (
                                <img
                                    src={selectedProject.thumbnailUrl}
                                    alt={`${selectedProject.title} preview`}
                                    className={`card-thumbnail-image${selectedProject.thumbnailFit === 'contain' ? ' card-thumbnail-image--contain' : ''}`}
                                />
                            ) : (
                                <div className={`card-placeholder-graphic placeholder-${selectedProject.thumbnailPlaceholderType || 'flask'}`}>
                                    <div className="card-grid-texture" />
                                    <div className="placeholder-center-symbol">
                                        <ProjectSymbolIcon type={selectedProject.thumbnailPlaceholderType} />
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="project-modal-body">
                            <h3 id="project-modal-title" className="project-modal-title">
                                {selectedProject.title}
                            </h3>
                            <p className="project-modal-description">
                                {selectedProject.shortDescription}
                            </p>

                            <div className="project-tech-tags" aria-label="Technologies used">
                                {(selectedProject.techStack || []).map((tech) => (
                                    <span key={tech} className="tech-tag">
                                        {tech}
                                    </span>
                                ))}
                            </div>
                        </div>

                        {(hasModalLiveLink || hasModalRepoLink) && (
                            <div className="project-modal-footer">
                                <div className="project-card-links">
                                    {hasModalLiveLink && (
                                        <a
                                            href={selectedProject.liveUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(e) => triggerPixelGlitch(e.currentTarget, e)}
                                            className="card-link-action live-link"
                                            aria-label={`View live deployment for ${selectedProject.title}`}
                                        >
                                            <span>Live Demo</span>
                                            <span aria-hidden="true">↗</span>
                                        </a>
                                    )}
                                    {hasModalRepoLink && (
                                        <a
                                            href={selectedProject.repoUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(e) => triggerPixelGlitch(e.currentTarget, e)}
                                            className="card-link-action repo-link"
                                            aria-label={`View ${selectedProject.title} repository on GitHub`}
                                        >
                                            <span>GitHub</span>
                                            <span aria-hidden="true">↗</span>
                                        </a>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </dialog>
        </section>
    );
}
