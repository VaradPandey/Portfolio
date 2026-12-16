import cors from 'cors';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const allowedOrigins = env.FRONTEND_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

export const corsMiddleware = cors({
    origin: (origin, callback) => {
        // Permit non-browser requests (health monitors, curl, server-to-server)
        if (!origin) {
            return callback(null, true);
        }

        if (allowedOrigins.includes(origin)) {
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
