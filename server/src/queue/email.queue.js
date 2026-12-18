import { Queue } from 'bullmq';
import { env } from '../config/env.js';
import { attachRedisClientHandlers, buildRedisOptions } from '../config/redis.js';

export const EMAIL_QUEUE_NAME = 'contact-email';

export const EMAIL_JOB_NAMES = Object.freeze({
    SEND_CONTACT: 'send-contact-email',
    SYNC_DELIVERY_LOG: 'sync-delivery-log',
});

/**
 * Strict memory-bounded defaults tailored for Redis Cloud's 30 MB free-tier ceiling.
 * Completed jobs expire quickly while retaining a bounded window for jobId deduplication.
 */
export const DEFAULT_EMAIL_JOB_OPTIONS = Object.freeze({
    attempts: 5,
    backoff: {
        type: 'exponential',
        delay: 2000,
    },
    removeOnComplete: {
        age: 3600,
        count: 50,
    },
    removeOnFail: {
        age: 86400,
        count: 100,
    },
});

let emailQueueInstance = null;

/**
 * Builds BullMQ Queue options without opening a Redis connection eagerly.
 */
export function buildEmailQueueOptions({
    prefix = env.BULLMQ_PREFIX,
    redisUrl = env.REDIS_URL,
} = {}) {
    return {
        prefix,
        // Disable offline command queueing on producer Queue so HTTP requests fail-fast to MongoDB Outbox when Redis is down
        connection: buildRedisOptions(redisUrl, {
            enableOfflineQueue: false,
            maxRetriesPerRequest: 1,
        }),
        defaultJobOptions: { ...DEFAULT_EMAIL_JOB_OPTIONS },
    };
}

/**
 * Lazily instantiates and returns the singleton BullMQ Queue('contact-email').
 * Calling this alone will connect only when jobs/operations are invoked.
 */
export function getEmailQueue() {
    if (!emailQueueInstance) {
        const opts = buildEmailQueueOptions();
        emailQueueInstance = new Queue(EMAIL_QUEUE_NAME, {
            prefix: opts.prefix,
            connection: opts.connection,
            defaultJobOptions: opts.defaultJobOptions,
        });

        emailQueueInstance.on('error', (err) => {
            console.error('[BullMQ:Queue] Error:', err?.message || err);
        });

        // Guard underlying BullMQ Redis client against unhandled 'error' events during DNS/connect failures
        Promise.resolve(emailQueueInstance.client)
            .then((client) => attachRedisClientHandlers(client, 'queue'))
            .catch((err) => {
                console.error('[BullMQ:Queue] Client initialization error:', err?.message || err);
            });
    }

    return emailQueueInstance;
}

/**
 * Gracefully closes the singleton Queue instance and its underlying Redis client.
 */
export async function closeEmailQueue() {
    if (emailQueueInstance) {
        const queue = emailQueueInstance;
        emailQueueInstance = null;
        try {
            await queue.close();
        } catch (err) {
            console.warn('[BullMQ:Queue] Error during close:', err?.message || err);
        }
    }
}
