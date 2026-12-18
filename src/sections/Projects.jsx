import React, { useRef } from 'react';
import ProjectCard from '../components/ProjectCard';
import { projects } from '../data/projects';
import { gsap, useGSAP } from '../utils/gsap';
import '../styles/projects.css';

/**
 * Projects Section
 *
 * Featured work grid showcasing full-stack, real-time, and AI applications:
 * - Clear section title and eyebrow
 * - 2-column responsive layout
 * - Scoped GSAP scroll reveals respecting prefers-reduced-motion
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
            clearProps: 'opacity,transform',
        });
    }, { scope: projectsRef });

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

                {/* Projects Grid */}
                <div className="projects-grid">
                    {projects.map((project) => (
                        <ProjectCard key={project.id} project={project} />
                    ))}
                </div>
            </div>
        </section>
    );
}
