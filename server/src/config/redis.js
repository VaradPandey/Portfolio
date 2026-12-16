import IORedis from 'ioredis';
import { env } from './env.js';

let sharedClient = null;

/**
 * Parses a redis:// or rediss:// URL into plain RedisOptions compatible with
 * both IORedis constructors and BullMQ Queue/Worker connection configs.
 */
export function buildRedisOptions(redisUrl = env.REDIS_URL, overrides = {}) {
    if (!redisUrl) {
        throw new Error('REDIS_URL is required to connect to Redis.');
    }

    const parsed = new URL(redisUrl);
    const usesTls = parsed.protocol === 'rediss:';
    const port = parsed.port ? Number(parsed.port) : 6379;
    const dbMatch = parsed.pathname && parsed.pathname.length > 1 ? Number(parsed.pathname.slice(1)) : undefined;

    return {
        host: parsed.hostname,
        port,
        ...(parsed.username ? { username: decodeURIComponent(parsed.username) } : {}),
        ...(parsed.password ? { password: decodeURIComponent(parsed.password) } : {}),
        ...(Number.isInteger(dbMatch) && !Number.isNaN(dbMatch) ? { db: dbMatch } : {}),
        // BullMQ requires maxRetriesPerRequest: null so blocking worker commands recover safely
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
        lazyConnect: true,
        connectTimeout: 3000,
        retryStrategy(times) {
            return Math.min(times * 250, 5000);
        },
        ...(usesTls ? { tls: {} } : {}),
        ...overrides,
    };
}

/**
 * Creates a dedicated IORedis connection instance (e.g., for BullMQ Worker blocking calls).
 */
export function createRedisConnection(role = 'default', redisUrl = env.REDIS_URL, overrides = {}) {
    const client = new IORedis(buildRedisOptions(redisUrl, overrides));

    client.on('error', (err) => {
        console.error(`[Redis:${role}] Connection error:`, err.message);
    });

    return client;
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
 * so /health and server startup never stall when Redis is unavailable.
 */
export async function pingRedis(client = getRedisClient(), timeoutMs = 1500) {
    if (!client) return false;
    if (client.status !== 'wait' && client.status !== 'ready') {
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
                await ensureConnected(client);
                const res = await client.ping();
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
