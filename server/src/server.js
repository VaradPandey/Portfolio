import app from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { disconnectRedis, pingRedis } from './config/redis.js';
import { closeEmailQueue } from './queue/email.queue.js';
import { startEmailWorker } from './queue/email.worker.js';
import { globalBurstStore, generalApiStore, contactSubmitStore } from './middleware/rateLimit.middleware.js';

export function createApiShutdownHandler({
    server,
    getEmbeddedWorker = () => null,
    closeQueue = closeEmailQueue,
    closeRedis = disconnectRedis,
    closeDb = disconnectDatabase,
    shutdownRateLimiters = () => {
        globalBurstStore.shutdown();
        generalApiStore.shutdown();
        contactSubmitStore.shutdown();
    },
    exit = (code) => process.exit(code),
    timeoutMs = 10_000,
}) {
    let shuttingDown = false;

    return async (signal) => {
        if (shuttingDown) return;
        shuttingDown = true;
        console.log(`[Server] Received ${signal}. Closing gracefully...`);

        shutdownRateLimiters();

        const forceTimer = setTimeout(() => {
            console.error('[Server] Graceful shutdown timed out, exiting.');
            exit(1);
        }, timeoutMs);
        if (typeof forceTimer.unref === 'function') forceTimer.unref();

        try {
            await new Promise((resolve) => {
                if (!server || !server.listening) return resolve();
                server.close(() => resolve());
            });

            const embeddedWorker = getEmbeddedWorker();
            if (embeddedWorker) {
                await embeddedWorker.stop();
            }

            await closeQueue();
            await closeRedis();
            await closeDb();

            clearTimeout(forceTimer);
            exit(0);
        } catch (err) {
            console.error('[Server] Graceful shutdown error:', err);
            clearTimeout(forceTimer);
            exit(1);
        }
    };
}

async function startServer() {
    let embeddedWorker = null;

    try {
        await connectDatabase();

        const redisReady = await pingRedis();
        if (!redisReady) {
            console.warn(
                '[Server] Redis unreachable at startup; incoming requests will queue in MongoDB Outbox until Redis recovers.'
            );
        }

        if (env.ENABLE_EMBEDDED_WORKER) {
            console.log('[Server] ENABLE_EMBEDDED_WORKER=true — starting in-process BullMQ worker');
            embeddedWorker = startEmailWorker();
        }

        const server = app.listen(env.PORT, () => {
            console.log(`[Server] DevHut Email Microservice listening on port ${env.PORT} (${env.NODE_ENV})`);
            console.log(`[Server] Recipient target: ${env.CONTACT_RECIPIENT_EMAIL}`);
        });

        const shutdown = createApiShutdownHandler({
            server,
            getEmbeddedWorker: () => embeddedWorker,
        });

        process.on('SIGINT', () => shutdown('SIGINT'));
        process.on('SIGTERM', () => shutdown('SIGTERM'));

        return server;
    } catch (err) {
        console.error('[Server] Startup failed:', err);
        if (embeddedWorker) {
            await embeddedWorker.stop().catch(() => {});
        }
        await closeEmailQueue().catch(() => {});
        await disconnectRedis().catch(() => {});
        await disconnectDatabase().catch(() => {});
        process.exit(1);
    }
}

if (env.NODE_ENV !== 'test') {
    startServer();
}
