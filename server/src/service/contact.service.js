import { emailRepository as defaultEmailRepository } from '../repository/email.repository.js';
import { outboxRepository as defaultOutboxRepository } from '../repository/outbox.repository.js';
import { emailService as defaultEmailService } from './email.service.js';
import { outboxService as defaultOutboxService } from './outbox.service.js';
import { EMAIL_JOB_NAMES, getEmailQueue } from '../queue/email.queue.js';
import { ApiError } from '../utils/ApiError.js';

const RESEND_EVENT_STATUS_MAP = {
    sent: 'sent',
    delivered: 'delivered',
    delivery_delayed: 'delivery_delayed',
    bounced: 'bounced',
    complained: 'complained',
    failed: 'failed',
    canceled: 'failed',
};

function defaultEnqueueJob(jobName, payload, options) {
    return getEmailQueue().add(jobName, payload, options);
}

export class ContactService {
    constructor(
        repo = defaultEmailRepository,
        mailer = defaultEmailService,
        outboxSvc = defaultOutboxService,
        outboxRepo = defaultOutboxRepository,
        enqueueJob = defaultEnqueueJob
    ) {
        this.repo = repo;
        this.mailer = mailer;
        this.outboxSvc = outboxSvc;
        this.outboxRepo = outboxRepo;
        this.enqueueJob = enqueueJob;
    }

    mapResendEventToStatus(lastEvent) {
        if (!lastEvent) return 'sent';
        return RESEND_EVENT_STATUS_MAP[String(lastEvent).toLowerCase()] || String(lastEvent).toLowerCase();
    }

    /**
     * Persists submission + outbox event inside a MongoDB ACID transaction,
     * attempts best-effort fast-path BullMQ enqueue, and returns immediately with status 'queued'.
     */
    async submitContact({ senderEmail, content }) {
        const submittedAt = new Date();

        const { email, outbox } = await this.repo.createEmailWithOutbox(
            { senderEmail, content, submittedAt },
            { outboxRepo: this.outboxRepo }
        );

        await this.outboxSvc.fastPathDispatch(outbox);

        return {
            id: email._id.toString(),
            senderEmail: email.senderEmail,
            submittedAt: email.submittedAt,
            status: email.status,
            deliveredAt: email.deliveredAt,
            outboxId: outbox._id.toString(),
        };
    }

    /**
     * Enqueues a lightweight delayed Resend log-check job (pointer-only { emailId })
     * replacing volatile in-memory setTimeout timers.
     */
    async enqueueDeliverySyncJob(emailId, delayMs = 5000) {
        return this.enqueueJob(
            EMAIL_JOB_NAMES.SYNC_DELIVERY_LOG,
            { emailId: String(emailId) },
            {
                jobId: `sync_${String(emailId)}`,
                delay: delayMs,
                attempts: 3,
                backoff: { type: 'exponential', delay: 10000 },
            }
        );
    }

    /**
     * Executed by the BullMQ background worker for job 'send-contact-email'.
     * Enforces MongoDB claim guards, Resend idempotencyKey, guarded status updates,
     * exponential retry release, and dead-letter transitions on exhausted attempts.
     */
    async processEmailJob({ emailId, attemptNumber = 1, maxAttempts = 5 }) {
        const existing = await this.repo.findById(emailId);
        if (!existing) {
            await this.outboxRepo.markDeadLetterByEmailId(emailId, 'Email record missing during worker execution');
            return { skipped: true, reason: 'not_found' };
        }

        // Idempotency guard: never re-send already sent/delivered submissions
        if (existing.status === 'sent' || existing.status === 'delivered') {
            await this.outboxRepo.markCompletedByEmailId(emailId);
            return { skipped: true, status: existing.status };
        }

        // Atomic claim prevents duplicate concurrent processing while recovering stale locks
        const claimed = await this.repo.claimForProcessing(emailId);
        if (!claimed) {
            const latest = await this.repo.findById(emailId);
            if (latest && (latest.status === 'sent' || latest.status === 'delivered')) {
                await this.outboxRepo.markCompletedByEmailId(emailId);
                return { skipped: true, status: latest.status };
            }
            throw new Error(`Submission ${emailId} is currently locked by another worker.`);
        }

        let sendResult;
        try {
            sendResult = await this.mailer.sendContactEmail({
                senderEmail: claimed.senderEmail,
                content: claimed.content,
                submittedAt: claimed.submittedAt,
                idempotencyKey: `contact-${emailId}`,
            });
        } catch (err) {
            sendResult = { ok: false, resendEmailId: null, error: err?.message || 'Resend request threw an error' };
        }

        if (!sendResult.ok) {
            if (attemptNumber >= maxAttempts) {
                const latestBeforeFail = await this.repo.findById(emailId);
                if (latestBeforeFail?.status !== 'delivered') {
                    await this.repo.updateDeliveryById(emailId, {
                        status: 'failed',
                        processingStartedAt: null,
                        lastCheckedAt: new Date(),
                        errorDetails: sendResult.error,
                    });
                }
                await this.outboxRepo.markDeadLetterByEmailId(emailId, sendResult.error);
            } else {
                await this.repo.releaseForRetry(emailId, sendResult.error);
            }

            throw new Error(sendResult.error || 'Email delivery failed');
        }

        // Guarded update: never overwrite 'delivered' back to 'sent' if webhook arrived first.
        // If MongoDB transiently fails right after Resend succeeded, release lock to 'queued'
        // so BullMQ retry heals DB using the exact same Resend idempotencyKey without duplicate email.
        let guardedUpdate = null;
        try {
            guardedUpdate = await this.repo.markSentGuarded(emailId, {
                resendEmailId: sendResult.resendEmailId,
                lastResendEvent: 'sent',
                now: new Date(),
            });

            // If webhook marked 'delivered' before worker stored resendEmailId, backfill ID cleanly
            if (!guardedUpdate && sendResult.resendEmailId) {
                const latest = await this.repo.findById(emailId);
                if (latest && !latest.resendEmailId) {
                    await this.repo.updateDeliveryById(emailId, {
                        resendEmailId: sendResult.resendEmailId,
                    });
                }
            }

            await this.outboxRepo.markCompletedByEmailId(emailId);
        } catch (dbErr) {
            if (attemptNumber >= maxAttempts) {
                await this.outboxRepo.markDeadLetterByEmailId(emailId, dbErr?.message || 'MongoDB status update failed');
            } else {
                await this.repo.releaseForRetry(emailId, dbErr?.message || 'MongoDB status update failed').catch(() => {});
            }
            throw dbErr;
        }

        // Schedule durable delayed reconciliation without risking email re-send on queue error
        try {
            await this.enqueueDeliverySyncJob(emailId, 5000);
        } catch (err) {
            console.warn(`[Worker] Delayed delivery-sync enqueue failed for ${emailId}:`, err?.message || err);
        }

        return {
            processed: true,
            emailId,
            resendEmailId: sendResult.resendEmailId,
            status: guardedUpdate ? 'sent' : 'delivered',
        };
    }

    /**
     * Executed by the BullMQ background worker for delayed job 'sync-delivery-log'.
     * Retries cleanly via BullMQ exponential backoff until Resend confirms terminal delivery
     * or max sync attempts are reached (leaving 'sent' intact rather than failing the email).
     */
    async processDeliverySyncJob({ emailId, attemptNumber = 1, maxAttempts = 3 }) {
        const updated = await this.syncRecordWithResendLog(emailId);
        if (updated.status === 'sent' && !updated.deliveredAt && attemptNumber < maxAttempts) {
            throw new Error(`Delivery for ${emailId} still pending confirmation; scheduling next sync check.`);
        }
        return {
            id: updated._id.toString(),
            status: updated.status,
            deliveredAt: updated.deliveredAt,
        };
    }

    /**
     * Queries Resend logs for a specific submission and updates MongoDB Atlas status + deliveredAt.
     */
    async syncRecordWithResendLog(recordId, { minIntervalMs = 0 } = {}) {
        const existing = await this.repo.findById(recordId);
        if (!existing) {
            throw ApiError.notFound('Email submission record not found.');
        }

        // Skip external API call if already in a terminal delivered state
        if (existing.status === 'delivered') {
            return existing;
        }

        if (!existing.resendEmailId) {
            return existing;
        }

        if (minIntervalMs > 0 && existing.lastCheckedAt) {
            const elapsedMs = Date.now() - new Date(existing.lastCheckedAt).getTime();
            if (elapsedMs < minIntervalMs) {
                return existing;
            }
        }

        const log = await this.mailer.fetchResendEmailLog(existing.resendEmailId);
        if (!log) {
            return existing;
        }

        const mappedStatus = this.mapResendEventToStatus(log.lastEvent);
        const now = new Date();
        const deliveredAt =
            mappedStatus === 'delivered'
                ? (existing.deliveredAt || now)
                : existing.deliveredAt;

        const updated = await this.repo.updateDeliveryById(recordId, {
            status: mappedStatus,
            lastResendEvent: log.lastEvent,
            lastCheckedAt: now,
            deliveredAt,
        });

        return updated || existing;
    }

    /**
     * Reconciles pending/sent records in MongoDB Atlas against Resend logs.
     * When allowedIds is provided, scopes strictly to those submissions and avoids global emails.list().
     */
    async syncPendingLogs({ allowedIds = null, minIntervalMs = 0 } = {}) {
        const pending = await this.repo.findPendingDeliveryChecks(25, allowedIds);
        if (pending.length === 0) {
            return { checked: 0, updated: 0 };
        }

        const useGlobalList = !Array.isArray(allowedIds);
        const logsById = useGlobalList
            ? new Map((await this.mailer.listResendEmailLogs()).map((item) => [item.id, item]))
            : new Map();

        let updatedCount = 0;
        const now = new Date();

        for (const record of pending) {
            if (minIntervalMs > 0 && record.lastCheckedAt) {
                const elapsedMs = now.getTime() - new Date(record.lastCheckedAt).getTime();
                if (elapsedMs < minIntervalMs) continue;
            }

            let log = logsById.get(record.resendEmailId);
            if (!log) {
                log = await this.mailer.fetchResendEmailLog(record.resendEmailId);
            }
            if (!log) continue;

            const lastEvent = log.lastEvent || log.last_event || null;
            const mappedStatus = this.mapResendEventToStatus(lastEvent);
            if (mappedStatus !== record.status || lastEvent !== record.lastResendEvent) {
                await this.repo.updateDeliveryById(record._id.toString(), {
                    status: mappedStatus,
                    lastResendEvent: lastEvent,
                    lastCheckedAt: now,
                    deliveredAt: mappedStatus === 'delivered' ? (record.deliveredAt || now) : record.deliveredAt,
                });
                updatedCount++;
            }
        }

        return { checked: pending.length, updated: updatedCount };
    }

    /**
     * Handles verified Resend webhook delivery events (e.g. email.delivered).
     */
    async processResendWebhook({ rawBody, headers }) {
        let event;
        try {
            event = this.mailer.verifyWebhookSignature({ payload: rawBody, headers });
        } catch {
            throw ApiError.badRequest('Invalid Resend webhook signature.');
        }

        const emailId = event?.data?.email_id;
        if (!emailId) {
            return { processed: false };
        }

        const eventType = String(event.type || '').toLowerCase();
        const eventKey = eventType.replace(/^email\./, '');
        const mappedStatus = this.mapResendEventToStatus(eventKey);
        const eventTime = event.created_at ? new Date(event.created_at) : new Date();

        await this.repo.updateDeliveryByResendId(emailId, {
            status: mappedStatus,
            lastResendEvent: eventKey,
            lastCheckedAt: new Date(),
            ...(mappedStatus === 'delivered' ? { deliveredAt: eventTime } : {}),
        });

        return { processed: true, emailId, status: mappedStatus };
    }
}

export const contactService = new ContactService();
