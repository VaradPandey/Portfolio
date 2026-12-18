import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { disconnectRedis, getRedisClient, inspectRedisServerInfo, isRedisConfigured } from './config/redis.js';
import { closeEmailQueue } from './queue/email.queue.js';
import { startEmailWorker } from './queue/email.worker.js';

export function createWorkerShutdownHandler({
    getHandle = () => null,
    closeQueue = closeEmailQueue,
    closeRedis = disconnectRedis,
    closeDb = disconnectDatabase,
    exit = (code) => process.exit(code),
    timeoutMs = 10_000,
}) {
    let shuttingDown = false;

    return async (signal) => {
        if (shuttingDown) return;
        shuttingDown = true;
        console.log(`[Worker] Received ${signal}. Draining active jobs...`);

        const forceTimer = setTimeout(() => {
            console.error('[Worker] Graceful shutdown timed out, forcing exit.');
            exit(1);
        }, timeoutMs);
        if (typeof forceTimer.unref === 'function') forceTimer.unref();

        try {
            const handle = getHandle();
            if (handle) {
                await handle.stop();
            } else {
                await closeQueue();
            }
            await closeRedis();
            await closeDb();
            clearTimeout(forceTimer);
            exit(0);
        } catch (err) {
            console.error('[Worker] Error during shutdown:', err);
            clearTimeout(forceTimer);
            exit(1);
        }
    };
}

async function bootstrapWorker() {
    let handle = null;

    try {
        await connectDatabase();

        if (isRedisConfigured()) {
            const client = getRedisClient();
            client.once('ready', () => {
                inspectRedisServerInfo(client)
                    .then((redisInfo) => {
                        console.log(
                            `[Worker] Connected to Redis (dbSize=${redisInfo.dbSize}, usedMemory=${redisInfo.usedMemoryHuman}, policy=${redisInfo.maxmemoryPolicy})`
                        );
                    })
                    .catch((err) => {
                        console.warn('[Worker] Redis info check warning:', err?.message || err);
                    });
            });
            client.connect().catch((err) => {
                console.warn('[Worker] Redis unreachable at startup; will keep reconnecting:', err?.message || err);
            });
        }

        handle = startEmailWorker();
        console.log(
            `[Worker] BullMQ email worker active (queue=contact-email, concurrency=${env.WORKER_CONCURRENCY}, outboxPoll=${env.OUTBOX_POLL_INTERVAL_MS}ms)`
        );

        const shutdown = createWorkerShutdownHandler({
            getHandle: () => handle,
        });

        process.on('SIGINT', () => shutdown('SIGINT'));
        process.on('SIGTERM', () => shutdown('SIGTERM'));
    } catch (err) {
        console.error('[Worker] Startup failed:', err);
        if (handle) {
            await handle.stop().catch(() => {});
        }
        await closeEmailQueue().catch(() => {});
        await disconnectRedis().catch(() => {});
        await disconnectDatabase().catch(() => {});
        process.exit(1);
    }
}

if (env.NODE_ENV !== 'test') {
    bootstrapWorker();
}
