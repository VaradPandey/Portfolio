/**
 * DevHut — Site Configuration & Metadata
 * 
 * Central metadata for the DevHut personal developer portfolio.
 * Edit this file to customize your identity, navigation, and social links.
 */

export const siteConfig = {
    brand: {
        name: 'DevHut',
        role: 'Full-Stack Developer & Exploring Agentic AI',
        tagline: 'Crafting digital experiences with precision & imagination.',
        bio: 'Varad Pandey Here 👋, a developer who loves turning ideas into things that actually work. I enjoy building things, experimenting with new technologies, and understanding how systems work under the hood. Always interested in Backend Development, System Design, and Scalable Architectures and currently exploring NLP, LLMs, LangChain, and Agentic AI to build intelligent applications',
        status: 'Available for select engineering opportunities',
        location: 'Remote / Worldwide',
    },
    features: {
        // Toggle Lab Notes section and its navigation link on/off
        enableLabNotes: false,
    },
    navLinks: [
        { label: 'Projects', href: '#projects' },
        { label: 'Skills', href: '#skills' },
        { label: 'Lab Notes', href: '#lab', requiresFeature: 'enableLabNotes' },
    ],
    contactCTA: {
        label: 'Contact · Spawn Point',
        href: '#contact',
    },
    socialLinks: [
        {
            name: 'GitHub',
            url: null, // Replace with your profile URL, e.g. "https://github.com/yourusername"
            handle: '@developer',
            isConfigured: false,
        },
        {
            name: 'LinkedIn',
            url: null, // Replace with your profile URL, e.g. "https://linkedin.com/in/yourusername"
            handle: '/in/developer',
            isConfigured: false,
        },
        {
            name: 'Twitter / X',
            url: null, // Replace with your profile URL if desired
            handle: '@developer',
            isConfigured: false,
        },
        {
            name: 'Email',
            url: null, // Replace with "mailto:your.real.email@example.com"
            address: null, // Replace with "your.real.email@example.com"
            isConfigured: false,
        },
    ],
};

/**
 * Returns active navigation links based on feature toggles.
 */
export function getActiveNavLinks() {
    return siteConfig.navLinks.filter((link) => {
        if (link.requiresFeature) {
            return Boolean(siteConfig.features[link.requiresFeature]);
        }
        return true;
    });
}
