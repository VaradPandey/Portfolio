/**
 * DevHut — Projects Data
 * 
 * Sourced according to docs/devhut-content-model.md
 * 
 * These sample entries demonstrate the card layout, technology tags, and structure.
 * Replace with your genuine projects when ready.
 */

export const projects = [
    {
        id: 'aurora-state-engine',
        title: 'Aurora Engine',
        category: 'Web Application',
        shortDescription: 'A lightweight canvas animation toolkit and state machine built for responsive browser interactions and real-time visualization.',
        techStack: ['React', 'JavaScript', 'HTML5 Canvas', 'Vite'],
        liveUrl: null, // Set to your live demo URL when ready
        repoUrl: null, // Set to your repository URL when ready
        featured: true,
        isSample: true,
        thumbnailPlaceholderType: 'flask',
    },
    {
        id: 'potion-craft-cli',
        title: 'Potion CLI',
        category: 'Developer Tool',
        shortDescription: 'An ergonomic command-line utility for scaffolding component design tokens and synchronizing CSS custom properties across repositories.',
        techStack: ['Node.js', 'ESM', 'Commander', 'CSS Tokens'],
        liveUrl: null,
        repoUrl: null,
        featured: true,
        isSample: true,
        thumbnailPlaceholderType: 'crystal',
    },
    {
        id: 'pixel-grid-studio',
        title: 'Pixel Grid Studio',
        category: 'Creative Tech',
        shortDescription: 'An interactive browser-based matrix editor for designing 16x16 pixel sprites and exporting SVG icon sheets.',
        techStack: ['React', 'CSS Custom Properties', 'Web Storage API'],
        liveUrl: null,
        repoUrl: null,
        featured: false,
        isSample: true,
        thumbnailPlaceholderType: 'matrix',
    },
    {
        id: 'chronos-data-hub',
        title: 'Chronos Hub',
        category: 'Web Application',
        shortDescription: 'A minimal personal dashboard aggregating commit histories, local weather forecasts, and task checklists with offline caching.',
        techStack: ['React', 'REST APIs', 'Service Workers'],
        liveUrl: null,
        repoUrl: null,
        featured: false,
        isSample: true,
        thumbnailPlaceholderType: 'cauldron',
    },
];
