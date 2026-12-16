import React, { useState, useEffect, useRef, useMemo } from 'react';
import { experienceData } from '../data/experience';
import { gsap, useGSAP } from '../utils/gsap';
import { withGlitch } from '../utils/pixelGlitch';
import '../styles/experience.css';

/**
 * Experience Section
 *
 * Displays hardcoded professional work history, education, and technical certifications
 * configured in src/data/experience.js.
 */
export default function Experience() {
    const experienceRef = useRef(null);

    const experiences = experienceData.experience;
    const educations = experienceData.education;
    const certifications = experienceData.certifications;

    const availableTabs = useMemo(() => {
        const tabs = [];
        if (experiences.length > 0) {
            tabs.push({ id: 'experience', label: 'Work Experience', count: experiences.length });
        }
        if (educations.length > 0) {
            tabs.push({ id: 'education', label: 'Education', count: educations.length });
        }
        if (certifications.length > 0) {
            tabs.push({ id: 'certifications', label: 'Certifications', count: certifications.length });
        }
        return tabs;
    }, [experiences.length, educations.length, certifications.length]);

    const [activeTabId, setActiveTabId] = useState(availableTabs[0]?.id || 'experience');

    // Synchronize activeTabId if available tabs change
    useEffect(() => {
        if (availableTabs.length > 0 && !availableTabs.some(t => t.id === activeTabId)) {
            setActiveTabId(availableTabs[0].id);
        }
    }, [availableTabs, activeTabId]);

    // Entrance animation
    useGSAP(() => {
        if (availableTabs.length === 0 || !experienceRef.current) {
            return;
        }
        if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

        gsap.from('.experience-header', {
            scrollTrigger: {
                trigger: '.experience-header',
                start: 'top 85%',
                once: true,
            },
            opacity: 0,
            y: 20,
            duration: 0.6,
            ease: 'power2.out',
        });

        gsap.from('.experience-tablist', {
            scrollTrigger: {
                trigger: '.experience-interactive-container',
                start: 'top 80%',
                once: true,
            },
            opacity: 0,
            y: 16,
            duration: 0.55,
            ease: 'power2.out',
        });

        gsap.from('.experience-panel', {
            scrollTrigger: {
                trigger: '.experience-interactive-container',
                start: 'top 80%',
                once: true,
            },
            opacity: 0,
            y: 24,
            duration: 0.65,
            ease: 'power2.out',
        });
    }, { scope: experienceRef, dependencies: [availableTabs.length] });

    // Micro-transition on tab change
    useGSAP(() => {
        if (availableTabs.length === 0 || !experienceRef.current) {
            return;
        }
        if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

        gsap.from('.experience-item-card', {
            opacity: 0,
            y: 8,
            stagger: 0.05,
            duration: 0.3,
            ease: 'power2.out',
        });
    }, { scope: experienceRef, dependencies: [activeTabId] });

    // Hide section entirely if no approved experience, education, or certifications exist
    if (availableTabs.length === 0) {
        return null;
    }

    return (
        <section id="experience" ref={experienceRef} className="experience-section" aria-label="Professional Experience and Credentials">
            <div className="container">
                <div className="experience-header">
                    <div className="section-label">✦ CHRONICLES &amp; GUILD</div>
                    <h2 className="experience-title">Experience &amp; Credentials</h2>
                    <p className="experience-subtitle">
                        Practical engineering track, academic background, and technical certifications.
                    </p>
                </div>

                <div className="experience-interactive-container">
                    {/* Tab Navigation (only shown if multiple categories exist) */}
                    {availableTabs.length > 1 && (
                        <div
                            className="experience-tablist"
                            role="tablist"
                            aria-label="Credentials categories"
                        >
                            {availableTabs.map((tab) => {
                                const isSelected = tab.id === activeTabId;
                                return (
                                    <button
                                        key={tab.id}
                                        id={`exp-tab-${tab.id}`}
                                        type="button"
                                        role="tab"
                                        aria-selected={isSelected}
                                        aria-controls={`exp-tabpanel-${tab.id}`}
                                        className={`experience-tab-button ${isSelected ? 'is-active' : ''}`}
                                        onClick={withGlitch(() => setActiveTabId(tab.id))}
                                    >
                                        <span className="tab-arrow" aria-hidden="true">
                                            {isSelected ? '▶' : '▷'}
                                        </span>
                                        <span className="tab-label">{tab.label}</span>
                                        <span className="tab-badge-count">{tab.count}</span>
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {/* Tab Panel Content */}
                    <div
                        id={`exp-tabpanel-${activeTabId}`}
                        role="tabpanel"
                        aria-labelledby={`exp-tab-${activeTabId}`}
                        className="experience-panel"
                    >
                        {/* 1. WORK EXPERIENCE TAB */}
                        {activeTabId === 'experience' && (
                            <div className="experience-cards-stack">
                                {experiences.map((exp, idx) => {
                                    const dateText = exp.startDate && exp.endDate
                                        ? `${exp.startDate} — ${exp.endDate}`
                                        : exp.endDate || exp.startDate || (exp.current ? 'Present' : '');

                                    return (
                                        <div key={idx} className="experience-item-card">
                                            <div className="exp-card-header">
                                                <div className="exp-title-group">
                                                    <h3 className="exp-item-title">{exp.role || 'Software Engineer'}</h3>
                                                    <div className="exp-org-line">
                                                        <span>✦</span>
                                                        <span>{exp.company}</span>
                                                        {exp.location && <span>· 📍 {exp.location}</span>}
                                                    </div>
                                                </div>

                                                <div className="exp-meta-group">
                                                    {exp.current && (
                                                        <span className="exp-current-badge">Active</span>
                                                    )}
                                                    {dateText && (
                                                        <span className="exp-date-pill">{dateText}</span>
                                                    )}
                                                </div>
                                            </div>

                                            {exp.description && (
                                                <p className="exp-description">{exp.description}</p>
                                            )}

                                            {Array.isArray(exp.highlights) && exp.highlights.length > 0 && (
                                                <ul className="exp-highlights-list">
                                                    {exp.highlights.map((h, hIdx) => (
                                                        <li key={hIdx} className="exp-highlight-item">
                                                            <span className="exp-highlight-symbol" aria-hidden="true">✦</span>
                                                            <span>{h}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {/* 2. EDUCATION TAB */}
                        {activeTabId === 'education' && (
                            <div className="experience-cards-stack">
                                {educations.map((edu, idx) => {
                                    const dateText = edu.startDate && edu.endDate
                                        ? `${edu.startDate} — ${edu.endDate}`
                                        : edu.endDate || edu.startDate || '';

                                    return (
                                        <div key={idx} className="experience-item-card">
                                            <div className="exp-card-header">
                                                <div className="exp-title-group">
                                                    <h3 className="exp-item-title">
                                                        {edu.degree || edu.fieldOfStudy || 'Degree / Qualification'}
                                                    </h3>
                                                    <div className="exp-org-line">
                                                        <span>🏛️</span>
                                                        <span>{edu.institution}</span>
                                                        {edu.fieldOfStudy && edu.degree && (
                                                            <span>· {edu.fieldOfStudy}</span>
                                                        )}
                                                    </div>
                                                </div>

                                                {dateText && (
                                                    <div className="exp-meta-group">
                                                        <span className="exp-date-pill">{dateText}</span>
                                                    </div>
                                                )}
                                            </div>

                                            {edu.description && (
                                                <p className="exp-description">{edu.description}</p>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {/* 3. CERTIFICATIONS TAB */}
                        {activeTabId === 'certifications' && (
                            <div className="experience-cards-stack">
                                {certifications.map((cert, idx) => (
                                    <div key={idx} className="experience-item-card">
                                        <div className="exp-card-header">
                                            <div className="exp-title-group">
                                                <h3 className="exp-item-title">{cert.name}</h3>
                                                {cert.issuer && (
                                                    <div className="exp-org-line">
                                                        <span>📜</span>
                                                        <span>{cert.issuer}</span>
                                                    </div>
                                                )}
                                            </div>

                                            {cert.issueDate && (
                                                <div className="exp-meta-group">
                                                    <span className="exp-date-pill">{cert.issueDate}</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </section>
    );
}
