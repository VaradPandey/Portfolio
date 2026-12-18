import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { corsMiddleware } from './middleware/cors.middleware.js';
import { globalBurstLimiter, generalApiLimiter } from './middleware/rateLimit.middleware.js';
import { errorHandler } from './middleware/errorHandler.middleware.js';
import healthRoutes from './router/health.route.js';
import apiRoutes from './router/index.route.js';
import { ApiError } from './utils/ApiError.js';

const app = express();

// Explicitly disable framework signature header
app.disable('x-powered-by');

// Crucial for Render reverse proxy: resolve true client IP from X-Forwarded-For
app.set('trust proxy', 1);

// Lightweight uptime probe before CORS, rate limiting, and API routers (zero DB or Redis calls)
app.get('/health', (_req, res) => {
    res.status(200).type('text/plain').send('ok');
});

// Security headers
app.use(
    helmet({
        crossOriginResourcePolicy: { policy: 'cross-origin' },
        crossOriginEmbedderPolicy: false,
    })
);

// CORS with cookie + JWT credentials support
app.use(corsMiddleware);

// Parse raw body exclusively for Resend Svix webhook signature verification before JSON parser
app.use('/api/v1/contact/webhook', express.raw({ type: 'application/json', limit: '256kb' }));

// Standard JSON body & cookie parsing (urlencoded disabled to prevent simple-form CSRF)
app.use(express.json({ limit: '64kb' }));
app.use(cookieParser());

// Enforce JSON Content-Type on state-changing API routes (excluding Svix raw webhook)
app.use('/api/v1', (req, _res, next) => {
    if (req.path === '/contact/webhook' || !['POST', 'PUT', 'PATCH'].includes(req.method)) {
        return next();
    }
    if (!req.is('application/json')) {
        return next(new ApiError(415, 'Content-Type must be application/json.'));
    }
    return next();
});

// Rate limiters (health/ping endpoints are explicitly skipped inside the limiters)
app.use(globalBurstLimiter);
app.use('/api', generalApiLimiter);

// Root-level Render health & ping probes (bypass rate limiters)
app.use('/', healthRoutes);

// Versioned API routes
app.use('/api/v1', apiRoutes);

// Catch-all 404
app.use((req, _res, next) => {
    next(ApiError.notFound(`Cannot ${req.method} ${req.originalUrl}`));
});

// Centralized error handler
app.use(errorHandler);

export default app;
