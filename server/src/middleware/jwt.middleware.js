import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export function signSessionToken(payload) {
    return jwt.sign(payload, env.JWT_SECRET, {
        algorithm: 'HS256',
        expiresIn: env.JWT_EXPIRES_IN,
        issuer: 'devhut-email-service',
    });
}

export function verifySessionToken(token) {
    return jwt.verify(token, env.JWT_SECRET, {
        algorithms: ['HS256'],
        issuer: 'devhut-email-service',
    });
}

export function extractTokenFromRequest(req) {
    if (req.cookies && req.cookies[env.JWT_COOKIE_NAME]) {
        return req.cookies[env.JWT_COOKIE_NAME];
    }
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
        return authHeader.slice(7).trim();
    }
    return null;
}

export function setJwtCookie(res, token) {
    const isProduction = env.NODE_ENV === 'production';
    res.cookie(env.JWT_COOKIE_NAME, token, {
        httpOnly: true,
        secure: env.COOKIE_SECURE || isProduction,
        sameSite: isProduction ? 'none' : 'lax',
        maxAge: 24 * 60 * 60 * 1000, // 1 day
        path: '/',
    });
}

/**
 * Populates req.jwtSession if a valid JWT cookie or Bearer token is present, without failing if absent.
 */
export function attachSessionToken(req, _res, next) {
    const token = extractTokenFromRequest(req);
    if (!token) {
        req.jwtSession = null;
        return next();
    }

    try {
        req.jwtSession = verifySessionToken(token);
    } catch {
        req.jwtSession = null;
    }
    return next();
}

/**
 * Requires a valid signed JWT (via HTTP-only cookie or Authorization: Bearer).
 */
export function requireSessionToken(req, _res, next) {
    const token = extractTokenFromRequest(req);
    if (!token) {
        return next(ApiError.unauthorized('Authentication session cookie or JWT Bearer token required.'));
    }

    try {
        req.jwtSession = verifySessionToken(token);
        return next();
    } catch {
        return next(ApiError.unauthorized('Invalid or expired JWT session token.'));
    }
}
