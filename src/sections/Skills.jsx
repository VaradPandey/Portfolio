import React, { useState, useRef } from 'react';
import { skillCategories } from '../data/skills';
import { gsap, useGSAP } from '../utils/gsap';
import { withGlitch } from '../utils/pixelGlitch';
import '../styles/skills.css';

export default function Skills() {
    const categories = skillCategories;
    const [activeTabId, setActiveTabId] = useState(categories[0]?.id || 'frontend');
    const skillsRef = useRef(null);

    const activeCategory = categories.find(c => c.id === activeTabId) || categories[0] || {
        id: 'skills',
        label: 'Skills',
        description: 'Technical Capabilities',
        skills: [],
    };

    // Scroll-triggered section entrance
    useGSAP(() => {
        if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

        gsap.from('.skills-header', {
            scrollTrigger: {
                trigger: '.skills-header',
                start: 'top 92%',
                once: true,
            },
            opacity: 0,
            y: 20,
            duration: 0.55,
            ease: 'power2.out',
            clearProps: 'opacity,transform',
        });

        gsap.from('.skills-tablist', {
            scrollTrigger: {
                trigger: '.skills-interactive-container',
                start: 'top 92%',
                once: true,
            },
            opacity: 0,
            y: 16,
            duration: 0.5,
            ease: 'power2.out',
            clearProps: 'opacity,transform',
        });

        gsap.from('.skills-panel', {
            scrollTrigger: {
                trigger: '.skills-interactive-container',
                start: 'top 92%',
                once: true,
            },
            opacity: 0,
            y: 20,
            duration: 0.6,
            ease: 'power2.out',
            clearProps: 'opacity,transform',
        });
    }, { scope: skillsRef });

    // Subtle micro-transition when active tab changes
    useGSAP(() => {
        if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

        gsap.from('.skill-card', {
            opacity: 0,
            y: 8,
            stagger: 0.03,
            duration: 0.28,
            ease: 'power2.out',
        });
    }, { scope: skillsRef, dependencies: [activeTabId] });

    return (
        <section id="skills" ref={skillsRef} className="skills-section" aria-label="Skills and Technical Stack">
            <div className="container">
                <div className="skills-header">
                    <div className="section-label">✦ CAPABILITIES &amp; BREWS</div>
                    <h2 className="skills-title">Technical Capabilities</h2>
                    <p className="skills-subtitle">
                        Core languages, frameworks, and tools used to craft resilient digital software.
                    </p>
                </div>

                <div className="skills-interactive-container">
                    {/* Tab Navigation (Left / Top) */}
                    <div
                        className="skills-tablist"
                        role="tablist"
                        aria-label="Skill categories"
                    >
                        {categories.map((cat) => {
                            const isSelected = cat.id === activeTabId;
                            return (
                                <button
                                    key={cat.id}
                                    id={`tab-${cat.id}`}
                                    type="button"
                                    role="tab"
                                    aria-selected={isSelected}
                                    aria-controls={`tabpanel-${cat.id}`}
                                    className={`skills-tab-button ${isSelected ? 'is-active' : ''}`}
                                    onClick={withGlitch(() => setActiveTabId(cat.id))}
                                >
                                    <span className="tab-arrow" aria-hidden="true">
                                        {isSelected ? '▶' : '▷'}
                                    </span>
                                    <span className="tab-label">{cat.label}</span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Tab Panel Display (Right / Bottom) */}
                    <div
                        id={`tabpanel-${activeCategory.id}`}
                        role="tabpanel"
                        aria-labelledby={`tab-${activeCategory.id}`}
                        className="skills-panel"
                    >
                        <div className="panel-header">
                            <h3 className="panel-category-title">{activeCategory.label}</h3>
                            <p className="panel-category-description">{activeCategory.description}</p>
                        </div>

                        <div className="skills-card-grid">
                            {(activeCategory.skills || []).map((item) => {
                                const name = typeof item === 'string' ? item : (item?.name || '');
                                const note = typeof item === 'object' && item?.note ? item.note : 'Core capability';
                                return (
                                    <div key={name} className="skill-card">
                                        <div className="skill-card-top">
                                            <span className="skill-dot" aria-hidden="true" />
                                            <h4 className="skill-name">{name}</h4>
                                        </div>
                                        <p className="skill-note">{note}</p>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
