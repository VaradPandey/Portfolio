import React, { useRef } from 'react';
import { labNotes } from '../data/labNotes';
import { gsap, useGSAP } from '../utils/gsap';
import '../styles/labnotes.css';

/**
 * LabNotes Section
 * 
 * Technical writings, research snippets, and engineering experiments:
 * - Scoped lifecycle with useGSAP
 * - ScrollTrigger reveal for header and note cards
 * - Respects prefers-reduced-motion
 */
export default function LabNotes() {
    const labRef = useRef(null);

    useGSAP(() => {
        if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

        gsap.from('.lab-header', {
            scrollTrigger: {
                trigger: '.lab-header',
                start: 'top 85%',
                once: true,
            },
            opacity: 0,
            y: 20,
            duration: 0.6,
            ease: 'power2.out',
        });

        gsap.from('.lab-card', {
            scrollTrigger: {
                trigger: '.lab-grid',
                start: 'top 80%',
                once: true,
            },
            opacity: 0,
            y: 20,
            stagger: 0.1,
            duration: 0.6,
            ease: 'power2.out',
        });
    }, { scope: labRef });

    return (
        <section id="lab" ref={labRef} className="lab-section" aria-label="Lab Notes and Experiments">
            <div className="container">
                <div className="lab-header">
                    <div className="section-label">✦ LAB NOTES & EXPERIMENTS</div>
                    <h2 className="lab-title">Technical Notes</h2>
                    <p className="lab-subtitle">
                        Field notes, architectural musings, and experiments from the developer workshop.
                    </p>
                </div>

                <div className="lab-grid">
                    {labNotes.map((note) => (
                        <article key={note.id} className="lab-card" aria-label={`Lab note: ${note.title}`}>
                            <div className="lab-card-meta">
                                <span className="lab-category">{note.category}</span>
                                <span className="lab-date">{note.date} · {note.readTime}</span>
                            </div>

                            <h3 className="lab-card-title">{note.title}</h3>
                            <p className="lab-card-summary">{note.summary}</p>

                            <div className="lab-card-footer">
                                <span className="lab-read-link">
                                    <span>Read Note</span>
                                    <span className="read-arrow" aria-hidden="true">→</span>
                                </span>
                                {note.isSample && (
                                    <span className="sample-indicator">[Editable Sample]</span>
                                )}
                            </div>
                        </article>
                    ))}
                </div>
            </div>
        </section>
    );
}
