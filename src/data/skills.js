/**
 * DevHut — Skills & Tools Data
 * 
 * Grouped capabilities conforming to docs/devhut-content-model.md.
 * Editable data structure for frontend, backend, databases, tools, and learning tracks.
 */

export const skillCategories = [
    {
        id: 'frontend',
        label: 'Frontend',
        description: 'Building accessible, fast, and responsive user interfaces with modern web standards.',
        skills: [
            { name: 'React JS', note: 'Component architecture & hooks' },
            { name: 'JavaScript', note: 'Core language & asynchronous patterns' },
            { name: 'HTML', note: 'Accessible structure & SEO' },
            { name: 'CSS & Tailwind', note: 'Design tokens, Grid & Flexbox' },
        ],
    },
    {
        id: 'backend',
        label: 'Backend',
        description: 'Server runtime logic, API contract design, and data routing.',
        skills: [
            { name: 'Node JS', note: 'Event loop & modular services' },
            { name: 'Express / REST APIs', note: 'RESTful endpoints & middleware' },
            { name: 'JSON & Data Serialization', note: 'API payload design' },
        ],
    },
    {
        id: 'databases',
        label: 'Databases',
        description: 'Persistent storage, query structuring, and relational data models.',
        skills: [
            { name: 'PostgreSQL', note: 'Relational data modeling' },
            { name: 'SQL', note: 'Embedded storage & fast prototyping' },
            { name: 'Redis', note: 'Key-value caching & session store' },
            { name: 'MongoDB', note: 'Document storage & flexible schemas' }
        ],
    },
    {
        id: 'tools',
        label: 'Tools & Platforms',
        description: 'Development environment, version control, and continuous integration workflows.',
        skills: [
            { name: 'Git & GitHub', note: 'Version control & collaboration' },
            { name: 'npm & pip', note: 'Package management & dependency workflows' },
            { name: 'Linux / Shell Scripting', note: 'Terminal navigation & scripting' },
            { name: 'Docker', note: 'Containerization and Orchestration' },
        ],
    },
    {
        id: 'exploring',
        label: 'Currently Exploring',
        description: 'Technologies actively being investigated in the laboratory.',
        skills: [
            { name: 'NLP', note: 'Text representation, embeddings & sequence modeling' },
            { name: 'LLMs', note: 'Transformer architectures, fine-tuning & inference' },
            { name: 'LangChain', note: 'RAG pipelines, prompt chaining & memory workflows' },
            { name: 'Agentic AI', note: 'Autonomous tool calling, planning & multi-step execution' },
        ],
    },
];
