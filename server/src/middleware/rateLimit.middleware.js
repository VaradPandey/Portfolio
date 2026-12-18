import rateLimit from 'express-rate-limit';

/**
 * Lightweight bounded in-memory rate-limit store with strict periodic cleanup.
 * Designed for Render's 512 MB RAM tier so expired IP records never accumulate.
 */
export class BoundedMemoryStore {
    constructor({ prefix = 'rl:', cleanupIntervalMs = 30_000, maxEntries = 10_000 } = {}) {
        this.prefix = prefix;
        this.cleanupIntervalMs = cleanupIntervalMs;
        this.maxEntries = maxEntries;
        this.hits = new Map();
        this.windowMs = 60_000;
        this.cleanupTimer = null;
    }

    init(options) {
        this.windowMs = options.windowMs;
        if (!this.cleanupTimer) {
            this.cleanupTimer = setInterval(() => {
                this.purgeExpired();
            }, this.cleanupIntervalMs);
            // Allow Node to exit cleanly even if timer is active
            if (typeof this.cleanupTimer.unref === 'function') {
                this.cleanupTimer.unref();
            }
        }
    }

    prefixKey(key) {
        return `${this.prefix}${key}`;
    }

    purgeExpired(now = Date.now()) {
        for (const [k, record] of this.hits.entries()) {
            if (record.resetTimeMs <= now) {
                this.hits.delete(k);
            }
        }
    }

    async get(key) {
        const prefixed = this.prefixKey(key);
        const record = this.hits.get(prefixed);
        if (!record) return undefined;

        if (record.resetTimeMs <= Date.now()) {
            this.hits.delete(prefixed);
            return undefined;
        }

        return {
            totalHits: record.totalHits,
            resetTime: new Date(record.resetTimeMs),
        };
    }

    async increment(key) {
        const now = Date.now();
        const prefixed = this.prefixKey(key);
        let record = this.hits.get(prefixed);

        if (!record || record.resetTimeMs <= now) {
            // Safeguard memory ceiling: purge expired first, then evict oldest if still full
            if (this.hits.size >= this.maxEntries) {
                this.purgeExpired(now);
                while (this.hits.size >= this.maxEntries) {
                    const oldestKey = this.hits.keys().next().value;
                    if (!oldestKey) break;
                    this.hits.delete(oldestKey);
                }
            }
            record = {
                totalHits: 1,
                resetTimeMs: now + this.windowMs,
            };
        } else {
            record.totalHits += 1;
        }

        this.hits.set(prefixed, record);

        return {
            totalHits: record.totalHits,
            resetTime: new Date(record.resetTimeMs),
        };
    }

    async decrement(key) {
        const prefixed = this.prefixKey(key);
        const record = this.hits.get(prefixed);
        if (record && record.totalHits > 0) {
            record.totalHits -= 1;
        }
    }

    async resetKey(key) {
        this.hits.delete(this.prefixKey(key));
    }

    async resetAll() {
        this.hits.clear();
    }

    shutdown() {
        if (this.cleanupTimer) {
            clearInterval(this.cleanupTimer);
            this.cleanupTimer = null;
        }
        this.hits.clear();
    }
}

/**
 * Bypass rate limiters for Render uptime / health checks (/health, /ping, /api/v1/health, /api/v1/ping)
 */
export function isHealthCheckRequest(req) {
    const path = (req.path || req.originalUrl || '').split('?')[0];
    return (
        path === '/health' ||
        path === '/ping' ||
        path === '/api/v1/health' ||
        path === '/api/v1/ping'
    );
}

// 1. Global Burst Cap: 30 requests / 10 seconds
export const globalBurstStore = new BoundedMemoryStore({
    prefix: 'burst:',
    cleanupIntervalMs: 15_000,
    maxEntries: 10_000,
});

export const globalBurstLimiter = rateLimit({
    windowMs: 10 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store: globalBurstStore,
    skip: isHealthCheckRequest,
    message: {
        success: false,
        message: 'Too many requests in a short burst. Please slow down and try again in a few seconds.',
    },
});

// 2. General API / Read: 60 requests / 1 minute
export const generalApiStore = new BoundedMemoryStore({
    prefix: 'api:',
    cleanupIntervalMs: 30_000,
    maxEntries: 10_000,
});

export const generalApiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store: generalApiStore,
    skip: isHealthCheckRequest,
    message: {
        success: false,
        message: 'Rate limit exceeded (60 requests per minute). Please retry shortly.',
    },
});

// 3. Dedicated Strict Contact Submission Cap: 5 requests / 15 minutes per IP
export const contactSubmitStore = new BoundedMemoryStore({
    prefix: 'contact:',
    cleanupIntervalMs: 60_000,
    maxEntries: 10_000,
});

export const contactSubmitLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store: contactSubmitStore,
    skip: isHealthCheckRequest,
    message: {
        success: false,
        message: 'Too many contact submissions. Please wait 15 minutes before sending another message.',
    },
});
