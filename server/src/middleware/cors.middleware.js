import cors from 'cors';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const DEFAULT_PRODUCTION_ORIGINS = [
    'https://varadpandey.in',
    'https://www.varadpandey.in',
];

function normalizeOrigin(value) {
    return String(value || '')
        .trim()
        .replace(/\/+$/, '');
}

const configuredOrigins = env.FRONTEND_ORIGIN.split(',')
    .map(normalizeOrigin)
    .filter(Boolean);

const allowedOrigins = new Set([
    ...configuredOrigins,
    ...DEFAULT_PRODUCTION_ORIGINS,
]);

export const corsMiddleware = cors({
    origin: (origin, callback) => {
        // Permit non-browser requests (health monitors, curl, server-to-server)
        if (!origin) {
            return callback(null, true);
        }

        if (allowedOrigins.has(normalizeOrigin(origin))) {
            return callback(null, true);
        }

        // Allow local Vite dev/preview origins in development
        if (env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
            return callback(null, true);
        }

        return callback(ApiError.forbidden(`Origin ${origin} is not permitted by CORS policy`));
    },
    credentials: true, // Required for HTTP-only cookies & JWT credentials
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    exposedHeaders: ['RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset'],
    maxAge: 86400,
});
