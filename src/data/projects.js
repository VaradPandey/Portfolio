/**
 * DevHut — Projects Data
 *
 * Featured portfolio projects backed by VaradPandey's GitHub repositories.
 */
import medicReminderImg from '../assets/projects/medicreminder.jpg';
import codingArenaImg from '../assets/projects/codingarena.jpg';
import ventiBridgeImg from '../assets/projects/ventibridge.png';
import chatAppImg from '../assets/projects/chatapp.jpg';

export const projects = [
    {
        id: 'medic-reminder',
        title: 'MedicReminder',
        shortDescription:
            'Intelligent MERN health platform that scans prescriptions with OCR to generate medication schedules, dispatches daily Telegram reminder alerts via cron jobs, and offers ML-assisted symptom guidance.',
        techStack: ['React', 'Node.js', 'Express', 'MongoDB', 'Telegram Bot API', 'Python ML'],
        thumbnailUrl: medicReminderImg,
        thumbnailPlaceholderType: 'flask',
        liveUrl: 'https://medicreminder.vercel.app',
        repoUrl: 'https://github.com/VaradPandey/MedicReminder',
        featured: true,
    },
    {
        id: 'coding-arena',
        title: 'Coding Arena',
        shortDescription:
            'Real time 1v1 competitive programming platform with a Monaco Editor workspace, interactive coin toss matchmaking, Redis Pub/Sub Socket.IO scoreboards, BullMQ queueing, and a Dockerized C++ judge.',
        techStack: ['React', 'Node.js', 'Socket.IO', 'Redis', 'BullMQ', 'PostgreSQL', 'Docker'],
        thumbnailUrl: codingArenaImg,
        thumbnailPlaceholderType: 'matrix',
        liveUrl: 'https://coding-arena-psi.vercel.app',
        repoUrl: 'https://github.com/VaradPandey/Coding-Arena',
        featured: true,
    },
    {
        id: 'venti-bridge',
        title: 'Venti Bridge',
        shortDescription:
            'Hands-free assistive ICU healthcare system (Israel-India Hackathon) integrating MediaPipe blink and nose tracking, CNN emotion detection, ventilator weaning prediction, ESP32 vitals, and Twilio nurse alerts.',
        techStack: ['React', 'Express', 'MongoDB', 'Python', 'OpenCV', 'MediaPipe', 'Twilio'],
        thumbnailUrl: ventiBridgeImg,
        thumbnailFit: 'contain',
        thumbnailBg: '#e6e6e6',
        thumbnailPlaceholderType: 'crystal',
        liveUrl: null,
        repoUrl: 'https://github.com/VaradPandey/Israel-India-Hackathon',
        featured: true,
    },
    {
        id: 'chat-app',
        title: 'ChatApp',
        shortDescription:
            'Real-time full-stack messaging application (ChatSphere) built with React, Tailwind CSS, Express, MongoDB, JWT cookie authentication, Cloudinary media uploads, and low latency Socket.IO channels.',
        techStack: ['React', 'Tailwind CSS', 'Node.js', 'Express', 'MongoDB', 'Socket.IO'],
        thumbnailUrl: chatAppImg,
        thumbnailPlaceholderType: 'cauldron',
        liveUrl: 'https://chat-app-five-amber-47.vercel.app/',
        repoUrl: 'https://github.com/VaradPandey/ChatApp',
        featured: true,
    },
];
