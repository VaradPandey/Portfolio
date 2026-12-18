import IORedis from 'ioredis';

function cleanRedisUrl(raw) {
    if (raw === undefined || raw === null) return '';
    return String(raw)
        .trim()
        .replace(/^(['"])(.*)\1$/, '$2')
        .trim();
}

async function runKeepalive() {
    const rawUrl = cleanRedisUrl(process.env.REDIS_URL);
    if (!rawUrl) {
        console.error('[RedisKeepalive] ERROR: REDIS_URL environment variable is missing or empty.');
        process.exit(1);
    }

    let parsed;
    try {
        parsed = new URL(rawUrl);
        if (parsed.protocol !== 'redis:' && parsed.protocol !== 'rediss:') {
            throw new Error(`Unsupported protocol "${parsed.protocol}"`);
        }
    } catch (err) {
        console.error('[RedisKeepalive] ERROR: Invalid REDIS_URL format:', err?.message || err);
        process.exit(1);
    }

    const usesTls = parsed.protocol === 'rediss:';
    const port = parsed.port ? Number(parsed.port) : 6379;
    const dbMatch = parsed.pathname && parsed.pathname.length > 1 ? Number(parsed.pathname.slice(1)) : undefined;

    const client = new IORedis({
        host: parsed.hostname,
        port,
        ...(parsed.username ? { username: decodeURIComponent(parsed.username) } : {}),
        ...(parsed.password ? { password: decodeURIComponent(parsed.password) } : {}),
        ...(Number.isInteger(dbMatch) && !Number.isNaN(dbMatch) ? { db: dbMatch } : {}),
        ...(usesTls ? { tls: {} } : {}),
        lazyConnect: true,
        enableReadyCheck: false,
        connectTimeout: 5000,
        maxRetriesPerRequest: 1,
        retryStrategy: () => null,
    });

    client.on('error', (err) => {
        console.error('[RedisKeepalive] Redis connection error:', err?.message || err);
    });

    try {
        const timestamp = new Date().toISOString();
        await client.connect();
        const result = await client.set('keepalive', timestamp, 'EX', 60);
        if (result !== 'OK') {
            throw new Error(`Unexpected SET response: ${String(result)}`);
        }
        console.log(`[RedisKeepalive] Success: SET keepalive=${timestamp} EX 60 -> ${result}`);
        await client.quit();
        process.exit(0);
    } catch (err) {
        console.error('[RedisKeepalive] Failed to refresh Redis keepalive key:', err?.message || err);
        try {
            if (client.status !== 'end') {
                await client.quit();
            }
        } catch {
            client.disconnect();
        }
        process.exit(1);
    }
}

runKeepalive();
