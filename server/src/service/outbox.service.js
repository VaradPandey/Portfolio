import { outboxRepository as defaultOutboxRepository } from '../repository/outbox.repository.js';
import { EMAIL_JOB_NAMES, getEmailQueue } from '../queue/email.queue.js';

function defaultEnqueueJob(jobName, payload, options) {
    return getEmailQueue().add(jobName, payload, options);
}

export class OutboxService {
    constructor({
        outboxRepo = defaultOutboxRepository,
        enqueueJob = defaultEnqueueJob,
        maxRetries = 10,
        leaseMs = 30000,
        minAgeMs = 5000,
        enqueueTimeoutMs = 2500,
    } = {}) {
        this.outboxRepo = outboxRepo;
        this.enqueueJob = enqueueJob;
        this.maxRetries = maxRetries;
        this.leaseMs = leaseMs;
        this.minAgeMs = minAgeMs;
        this.enqueueTimeoutMs = enqueueTimeoutMs;
    }

    buildEmailJobId(emailId) {
        return `email_${String(emailId)}`;
    }

    /**
     * Enqueues a pointer-only BullMQ job ({ emailId, outboxId }) with deterministic jobId
     * and updates outbox status accordingly. Bounded by enqueueTimeoutMs so Redis outages
     * fail fast and release the lease cleanly for recovery.
     */
    async dispatchOutboxRecord(outboxRecord) {
        const emailId = String(outboxRecord.emailId);
        const outboxId = String(outboxRecord._id);

        let timer = null;
        try {
            const timeoutPromise = new Promise((_, reject) => {
                timer = setTimeout(
                    () => reject(new Error(`Redis enqueue timed out after ${this.enqueueTimeoutMs}ms`)),
                    this.enqueueTimeoutMs
                );
                if (typeof timer.unref === 'function') timer.unref();
            });

            await Promise.race([
                this.enqueueJob(
                    EMAIL_JOB_NAMES.SEND_CONTACT,
                    { emailId, outboxId },
                    { jobId: this.buildEmailJobId(emailId) }
                ),
                timeoutPromise,
            ]);

            await this.outboxRepo.markDispatched(outboxId);
            return { dispatched: true, outboxId, emailId };
        } catch (err) {
            await this.outboxRepo.releaseFailedEnqueue(outboxId, err?.message || 'Redis enqueue failed', {
                maxRetries: this.maxRetries,
            });
            throw err;
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    /**
     * Best-effort immediate enqueue right after MongoDB transaction commits.
     * Never throws so transient Redis outages gracefully fall back to the outbox sweeper.
     */
    async fastPathDispatch(outboxRecord) {
        try {
            const result = await this.dispatchOutboxRecord(outboxRecord);
            return { ...result, recoveredByOutbox: false };
        } catch (err) {
            console.warn(
                `[Outbox] Fast-path Redis enqueue failed for email ${String(outboxRecord.emailId)}; outbox sweeper will recover:`,
                err?.message || err
            );
            return {
                dispatched: false,
                recoveredByOutbox: true,
                outboxId: String(outboxRecord._id),
                emailId: String(outboxRecord.emailId),
                error: err?.message || 'Redis enqueue failed',
            };
        }
    }

    /**
     * Atomically claims and dispatches stale pending outbox records (or expired leases)
     * in bounded batches. Safe for concurrent workers.
     */
    async sweepPendingOutbox({
        batchSize = 10,
        minAgeMs = this.minAgeMs,
        leaseMs = this.leaseMs,
        now = new Date(),
    } = {}) {
        let claimed = 0;
        let dispatched = 0;
        let failed = 0;

        for (let i = 0; i < batchSize; i++) {
            const record = await this.outboxRepo.claimNextPending({
                minAgeMs,
                leaseMs,
                maxRetries: this.maxRetries,
                now,
            });

            if (!record) break;
            claimed += 1;

            try {
                await this.dispatchOutboxRecord(record);
                dispatched += 1;
            } catch {
                failed += 1;
            }
        }

        return { claimed, dispatched, failed };
    }
}

export const outboxService = new OutboxService();
