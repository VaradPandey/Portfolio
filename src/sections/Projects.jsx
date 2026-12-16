import React, { useRef } from 'react';
import ProjectCard from '../components/ProjectCard';
import { projects } from '../data/projects';
import { gsap, useGSAP } from '../utils/gsap';
import '../styles/projects.css';

/**
 * Projects Section
 * 
 * Featured work grid showcasing web apps, tools, and creative experiments:
 * - Clear section title and eyebrow
 * - 2-column responsive layout
 * - Notice identifying sample entries
 * 
 * GSAP Scroll Reveals:
 * - Scoped lifecycle with useGSAP
 * - Staggered entrance for project cards on scroll
 * - Respects prefers-reduced-motion
 */
export default function Projects() {
    const projectsRef = useRef(null);

    useGSAP(() => {
        if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

        // Section Header Reveal
        gsap.from('.projects-header', {
            scrollTrigger: {
                trigger: '.projects-header',
                start: 'top 85%',
                once: true,
            },
            opacity: 0,
            y: 20,
            duration: 0.6,
            ease: 'power2.out',
        });

        // Staggered Project Cards Entrance
        gsap.from('.project-card', {
            scrollTrigger: {
                trigger: '.projects-grid',
                start: 'top 85%',
                once: true,
            },
            opacity: 0,
            y: 24,
            duration: 0.6,
            stagger: 0.15,
            ease: 'power2.out',
            clearProps: 'transform',
        });

        // Bottom Notice Reveal
        gsap.from('.projects-notice', {
            scrollTrigger: {
                trigger: '.projects-notice',
                start: 'top 90%',
                once: true,
            },
            opacity: 0,
            y: 12,
            duration: 0.5,
            ease: 'power2.out',
        });
    }, { scope: projectsRef });

    return (
        <section id="projects" ref={projectsRef} className="projects-section" aria-label="Selected Projects">
            <div className="container">
                <div className="projects-header">
                    <div className="section-label">✦ SELECTED CREATIONS</div>
                    <h2 className="projects-title">Featured Projects</h2>
                    <p className="projects-subtitle">
                        A curated selection of software, developer tools, and creative prototypes crafted in the workshop.
                    </p>
                </div>

                {/* Projects Grid */}
                <div className="projects-grid">
                    {projects.map((project) => (
                        <ProjectCard key={project.id} project={project} />
                    ))}
                </div>

                {/* Bottom Notice */}
                <div className="projects-notice">
                    <span className="notice-icon">💡</span>
                    <span className="notice-text">
                        Sample projects shown above demonstrate layout and schema. Replace in <code>src/data/projects.js</code> with your real repositories and deployments.
                    </span>
                </div>
            </div>
        </section>
    );
}
