import { Worker } from 'bullmq';
import { env } from '../config/env.js';
import { attachRedisClientHandlers, buildRedisOptions } from '../config/redis.js';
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

    let workerRedisReady = false;

    const attachWorkerClient = (clientPromise, role) => {
        if (!clientPromise) return;
        Promise.resolve(clientPromise)
            .then((client) => {
                if (!client) return;
                attachRedisClientHandlers(client, role);
                if (role === 'worker') {
                    workerRedisReady = client.status === 'ready';
                    client.on('ready', () => {
                        workerRedisReady = true;
                        runSweep().catch(() => {});
                    });
                    client.on('close', () => {
                        workerRedisReady = false;
                    });
                    client.on('end', () => {
                        workerRedisReady = false;
                    });
                }
            })
            .catch((err) => {
                console.error(`[BullMQ:${role}] Client initialization error:`, err?.message || err);
            });
    };

    attachWorkerClient(worker.client, 'worker');
    attachWorkerClient(worker.blockingClient, 'worker-blocking');

    worker.on('completed', (job, result) => {
        console.log(`[Worker] Completed job ${job.name}:${job.id}`, JSON.stringify(result || {}));
    });

    worker.on('failed', (job, err) => {
        const attempts = job ? `${job.attemptsMade}/${job.opts?.attempts || 5}` : 'unknown';
        console.warn(`[Worker] Failed job ${job?.name || 'unknown'}:${job?.id || 'unknown'} (attempt ${attempts}): ${err?.message}`);
    });

    worker.on('error', (err) => {
        console.error('[Worker] Redis/BullMQ error:', err?.message || err);
    });

    let isSweeping = false;
    const runSweep = async () => {
        if (isSweeping) return;
        if (!workerRedisReady) {
            return;
        }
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
        try {
            await worker.close();
        } catch (err) {
            console.warn('[Worker] Error during worker close:', err?.message || err);
        }
        await closeEmailQueue();
    };

    return { worker, runSweep, stop };
}
