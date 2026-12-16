import app from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { globalBurstStore, generalApiStore } from './middleware/rateLimit.middleware.js';

async function startServer() {
    try {
        await connectDatabase();

        const server = app.listen(env.PORT, () => {
            console.log(`[Server] DevHut Email Microservice listening on port ${env.PORT} (${env.NODE_ENV})`);
            console.log(`[Server] Recipient target: ${env.CONTACT_RECIPIENT_EMAIL}`);
        });

        const shutdown = async (signal) => {
            console.log(`[Server] Received ${signal}. Closing gracefully...`);
            globalBurstStore.shutdown();
            generalApiStore.shutdown();

            server.close(async () => {
                await disconnectDatabase();
                process.exit(0);
            });

            setTimeout(() => {
                console.error('[Server] Graceful shutdown timed out, exiting.');
                process.exit(1);
            }, 10_000).unref();
        };

        process.on('SIGINT', () => shutdown('SIGINT'));
        process.on('SIGTERM', () => shutdown('SIGTERM'));

        return server;
    } catch (err) {
        console.error('[Server] Startup failed:', err);
        process.exit(1);
    }
}

startServer();
