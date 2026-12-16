import { Worker } from 'bullmq';
import { env } from '../config/env.js';
import { buildRedisOptions } from '../config/redis.js';
import { EMAIL_JOB_NAMES, EMAIL_QUEUE_NAME, closeEmailQueue } from './email.queue.js';
import { contactService as defaultContactService } from '../service/contact.service.js';
import { outboxService as defaultOutboxService } from '../service/outbox.service.js';

/**
 * Starts the BullMQ email background worker and the MongoDB Outbox Relay Sweeper.
 * Uses pointer-only Redis payloads ({ emailId, outboxId }) and bounded concurrency.
 */
export function startEmailWorker({
    contactSvc = defaultContactService,
    outboxSvc = defaultOutboxService,
    prefix = env.BULLMQ_PREFIX,
    redisUrl = env.REDIS_URL,
    concurrency = env.WORKER_CONCURRENCY,
    outboxPollIntervalMs = env.OUTBOX_POLL_INTERVAL_MS,
} = {}) {
    const worker = new Worker(
        EMAIL_QUEUE_NAME,
        async (job) => {
            const attemptNumber = job.attemptsMade + 1;
            const maxAttempts = job.opts?.attempts || (job.name === EMAIL_JOB_NAMES.SYNC_DELIVERY_LOG ? 3 : 5);

            if (job.name === EMAIL_JOB_NAMES.SEND_CONTACT) {
                return contactSvc.processEmailJob({
                    emailId: job.data?.emailId,
                    outboxId: job.data?.outboxId,
                    attemptNumber,
                    maxAttempts,
                });
            }

            if (job.name === EMAIL_JOB_NAMES.SYNC_DELIVERY_LOG) {
                return contactSvc.processDeliverySyncJob({
                    emailId: job.data?.emailId,
                    attemptNumber,
                    maxAttempts,
                });
            }

            console.warn(`[Worker] Ignoring unknown job name "${job.name}" (id=${job.id})`);
            return { ignored: true };
        },
        {
            prefix,
            connection: buildRedisOptions(redisUrl),
            concurrency,
            lockDuration: 30_000,
        }
    );

    worker.on('completed', (job, result) => {
        console.log(`[Worker] Completed job ${job.name}:${job.id}`, JSON.stringify(result || {}));
    });

    worker.on('failed', (job, err) => {
        const attempts = job ? `${job.attemptsMade}/${job.opts?.attempts || 5}` : 'unknown';
        console.warn(`[Worker] Failed job ${job?.name || 'unknown'}:${job?.id || 'unknown'} (attempt ${attempts}): ${err?.message}`);
    });

    worker.on('error', (err) => {
        console.error('[Worker] Redis/BullMQ error:', err.message);
    });

    let isSweeping = false;
    const runSweep = async () => {
        if (isSweeping) return;
        isSweeping = true;
        try {
            const summary = await outboxSvc.sweepPendingOutbox();
            if (summary.claimed > 0) {
                console.log('[OutboxSweeper] Recovered pending outbox batch:', summary);
            }
        } catch (err) {
            console.warn('[OutboxSweeper] Sweep cycle failed:', err?.message || err);
        } finally {
            isSweeping = false;
        }
    };

    const startupTimer = setTimeout(runSweep, 1000);
    if (typeof startupTimer.unref === 'function') startupTimer.unref();

    const sweepTimer = setInterval(runSweep, outboxPollIntervalMs);
    if (typeof sweepTimer.unref === 'function') sweepTimer.unref();

    const stop = async () => {
        clearTimeout(startupTimer);
        clearInterval(sweepTimer);
        await worker.close();
        await closeEmailQueue();
    };

    return { worker, runSweep, stop };
}
