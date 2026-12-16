import { ZodError } from 'zod';
import { env } from '../config/env.js';

export function errorHandler(err, _req, res, _next) {
    if (err instanceof ZodError) {
        return res.status(400).json({
            success: false,
            message: 'Validation failed',
            errors: err.errors.map((issue) => ({
                field: issue.path.join('.'),
                message: issue.message,
            })),
        });
    }

    const statusCode = err.statusCode || 500;
    const message = err.isOperational ? err.message : 'An unexpected server error occurred.';

    if (statusCode >= 500) {
        console.error('[Error]', err.message, env.NODE_ENV === 'development' ? err.stack : '');
    }

    return res.status(statusCode).json({
        success: false,
        message,
        ...(err.errors && err.errors.length > 0 ? { errors: err.errors } : {}),
    });
}
