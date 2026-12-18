import IORedis from 'ioredis';
import { env } from './env.js';

let sharedClient = null;

function cleanRedisValue(val) {
    if (val === undefined || val === null) return '';
    return String(val)
        .trim()
        .replace(/^(['"])(.*)\1$/, '$2')
        .trim();
}

export function isRedisConfigured(redisUrl = env.REDIS_URL, fallbackHost = env.REDIS_HOST) {
    return Boolean(cleanRedisValue(redisUrl) || cleanRedisValue(fallbackHost));
}

/**
 * Parses a redis:// or rediss:// URL (or REDIS_HOST/PORT/USERNAME/PASSWORD fallback)
 * into plain RedisOptions compatible with both IORedis constructors and BullMQ Queue/Worker configs.
 */
export function buildRedisOptions(redisUrl = env.REDIS_URL, overrides = {}, fallbackConfig = null) {
    const cleanedUrl = cleanRedisValue(redisUrl);
    const fb = fallbackConfig || {
        host: env.REDIS_HOST,
        port: env.REDIS_PORT,
        username: env.REDIS_USERNAME,
        password: env.REDIS_PASSWORD,
        tls: env.REDIS_TLS,
    };

    const baseBehavior = {
        // BullMQ requires maxRetriesPerRequest: null so blocking worker commands recover safely
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
        lazyConnect: true,
        connectTimeout: 5000,
        retryStrategy(times) {
            return Math.min(times * 500, 10_000);
        },
    };

    if (cleanedUrl) {
        const parsed = new URL(cleanedUrl);
        const usesTls = parsed.protocol === 'rediss:';
        const port = parsed.port ? Number(parsed.port) : 6379;
        const dbMatch =
            parsed.pathname && parsed.pathname.length > 1 ? Number(parsed.pathname.slice(1)) : undefined;

        return {
            host: parsed.hostname,
            port,
            ...(parsed.username ? { username: decodeURIComponent(parsed.username) } : {}),
            ...(parsed.password ? { password: decodeURIComponent(parsed.password) } : {}),
            ...(Number.isInteger(dbMatch) && !Number.isNaN(dbMatch) ? { db: dbMatch } : {}),
            ...baseBehavior,
            ...(usesTls ? { tls: {} } : {}),
            ...overrides,
        };
    }

    const cleanHost = cleanRedisValue(fb?.host);
    if (cleanHost) {
        const port = fb?.port ? Number(fb.port) : 6379;
        const username = cleanRedisValue(fb?.username);
        const password = cleanRedisValue(fb?.password);
        const usesTls = fb?.tls === true || cleanRedisValue(fb?.tls).toLowerCase() === 'true';

        return {
            host: cleanHost,
            port: Number.isInteger(port) && port > 0 ? port : 6379,
            ...(username ? { username } : {}),
            ...(password ? { password } : {}),
            ...baseBehavior,
            ...(usesTls ? { tls: {} } : {}),
            ...overrides,
        };
    }

    throw new Error('REDIS_URL is required (or configure REDIS_HOST) to connect to Redis.');
}

/**
 * Attaches defensive error/lifecycle handlers to an IORedis client so transient DNS or network
 * drops never crash the Node process with an unhandled 'error' event.
 */
export function attachRedisClientHandlers(client, role = 'default') {
    if (!client || typeof client.on !== 'function' || client.__devhutHandlersAttached) {
        return client;
    }
    client.__devhutHandlersAttached = true;

    client.on('error', (err) => {
        console.error(`[Redis:${role}] Connection error:`, err?.message || err);
    });

    client.on('reconnecting', (delayMs) => {
        console.warn(`[Redis:${role}] Reconnecting in ${delayMs}ms...`);
    });

    return client;
}

/**
 * Creates a dedicated IORedis connection instance (e.g., for BullMQ Worker blocking calls).
 */
export function createRedisConnection(role = 'default', redisUrl = env.REDIS_URL, overrides = {}) {
    const client = new IORedis(buildRedisOptions(redisUrl, overrides));
    return attachRedisClientHandlers(client, role);
}

/**
 * Returns true if the given (or shared) Redis client is currently in a 'ready' state.
 */
export function isRedisReady(client = sharedClient) {
    return Boolean(client && client.status === 'ready');
}

/**
 * Returns a lazy singleton IORedis client for shared metadata checks and Queue reuse.
 */
export function getRedisClient() {
    if (!sharedClient) {
        sharedClient = createRedisConnection('shared');
    }
    return sharedClient;
}

async function ensureConnected(client) {
    if (client.status === 'wait') {
        await client.connect();
    }
}

/**
 * Performs a bounded non-hanging read-only Redis PING check.
 * Immediately returns false if the client is offline/reconnecting or exceeds timeoutMs
 * so /api/v1/health and status checks never stall when Redis is unavailable.
 */
export async function pingRedis(client = null, timeoutMs = 1500) {
    let targetClient = client;
    if (!targetClient) {
        if (!isRedisConfigured()) return false;
        targetClient = getRedisClient();
    }

    if (targetClient.status !== 'wait' && targetClient.status !== 'ready') {
        return false;
    }

    let timer = null;
    try {
        const timeoutPromise = new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Redis ping timeout')), timeoutMs);
            if (typeof timer.unref === 'function') timer.unref();
        });

        return await Promise.race([
            (async () => {
                await ensureConnected(targetClient);
                const res = await targetClient.ping();
                return res === 'PONG';
            })(),
            timeoutPromise,
        ]);
    } catch {
        return false;
    } finally {
        if (timer) clearTimeout(timer);
    }
}

function parseInfoSection(raw = '') {
    const metrics = {};
    for (const line of String(raw).split(/\r?\n/)) {
        if (!line || line.startsWith('#')) continue;
        const idx = line.indexOf(':');
        if (idx === -1) continue;
        metrics[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
    return metrics;
}

/**
 * Inspects Redis Cloud memory footprint, key count, and eviction policy strictly read-only.
 * Gracefully handles Redis Cloud ACL environments where CONFIG may be restricted.
 */
export async function inspectRedisServerInfo(client = getRedisClient()) {
    await ensureConnected(client);

    const [dbSize, rawMemoryInfo] = await Promise.all([
        client.dbsize(),
        client.info('memory'),
    ]);

    const mem = parseInfoSection(rawMemoryInfo);
    let maxmemoryPolicy = mem.maxmemory_policy || null;
    let configCheckError = null;

    if (!maxmemoryPolicy) {
        try {
            const res = await client.config('GET', 'maxmemory-policy');
            if (Array.isArray(res) && res.length >= 2) {
                maxmemoryPolicy = res[1];
            }
        } catch (err) {
            configCheckError = err.message;
        }
    }

    const isNoEviction = maxmemoryPolicy === 'noeviction';
    if (maxmemoryPolicy && !isNoEviction) {
        console.warn(
            `[Redis] WARNING: maxmemory-policy is "${maxmemoryPolicy}". BullMQ recommends "noeviction" to prevent job/script eviction.`
        );
    }

    return {
        dbSize,
        usedMemoryHuman: mem.used_memory_human || null,
        usedMemoryBytes: mem.used_memory ? Number(mem.used_memory) : null,
        usedMemoryDatasetBytes: mem.used_memory_dataset ? Number(mem.used_memory_dataset) : null,
        maxmemoryHuman: mem.maxmemory_human || null,
        maxmemoryBytes: mem.maxmemory ? Number(mem.maxmemory) : null,
        maxmemoryPolicy,
        isNoEviction,
        configCheckError,
    };
}

export async function disconnectRedis() {
    if (sharedClient) {
        const client = sharedClient;
        sharedClient = null;
        try {
            if (client.status !== 'end') {
                await client.quit();
            }
        } catch {
            client.disconnect();
        }
    }
}
