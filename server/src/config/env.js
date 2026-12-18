import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

function cleanEnvString(val) {
    if (val === undefined || val === null) return '';
    return String(val)
        .trim()
        .replace(/^(['"])(.*)\1$/, '$2')
        .trim();
}

const optionalCleanString = z.preprocess((val) => cleanEnvString(val), z.string()).default('');
const optionalPort = z.preprocess(
    (val) => {
        const cleaned = cleanEnvString(val);
        return cleaned === '' ? undefined : cleaned;
    },
    z.coerce.number().int().min(1).max(65535).default(6379)
);

const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().min(1024).max(65535).default(5000),
    FRONTEND_ORIGIN: z.string().min(1).default('http://localhost:5173'),

    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    MONGODB_DB_NAME: z.string().min(1).default('portfolio'),

    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    JWT_EXPIRES_IN: z.string().default('1d'),
    JWT_COOKIE_NAME: z.string().default('devhut_contact_token'),
    COOKIE_SECURE: z
        .enum(['true', 'false'])
        .default('false')
        .transform((val) => val === 'true'),

    RESEND_API_KEY: z.string().min(1, 'RESEND_API_KEY is required'),
    RESEND_FROM_EMAIL: z.string().min(1).default('onboarding@resend.dev'),
    CONTACT_RECIPIENT_EMAIL: z.string().email().default('varad0404@gmail.com'),
    RESEND_WEBHOOK_SECRET: z.string().optional().default(''),

    // Redis & BullMQ Queue Configuration (REDIS_URL preferred; HOST/PORT/PASSWORD fallback supported)
    REDIS_URL: optionalCleanString,
    REDIS_HOST: optionalCleanString,
    REDIS_PORT: optionalPort,
    REDIS_USERNAME: optionalCleanString,
    REDIS_PASSWORD: optionalCleanString,
    REDIS_TLS: z
        .preprocess((val) => cleanEnvString(val).toLowerCase() || 'false', z.enum(['true', 'false']))
        .default('false')
        .transform((val) => val === 'true'),
    BULLMQ_PREFIX: z.string().min(1).default('devhut'),
    WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(20).default(2),
    OUTBOX_POLL_INTERVAL_MS: z.coerce.number().int().min(2000).max(300000).default(20000),
    ENABLE_EMBEDDED_WORKER: z
        .enum(['true', 'false'])
        .default('false')
        .transform((val) => val === 'true'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
    console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
    process.exit(1);
}

export const env = parsed.data;
