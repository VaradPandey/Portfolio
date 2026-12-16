import { emailRepository as defaultEmailRepository } from '../repository/email.repository.js';
import { emailService as defaultEmailService } from './email.service.js';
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

export class ContactService {
    constructor(repo = defaultEmailRepository, mailer = defaultEmailService) {
        this.repo = repo;
        this.mailer = mailer;
    }

    mapResendEventToStatus(lastEvent) {
        if (!lastEvent) return 'sent';
        return RESEND_EVENT_STATUS_MAP[String(lastEvent).toLowerCase()] || String(lastEvent).toLowerCase();
    }

    /**
     * Persists submission to MongoDB Atlas (portfolio.emails), sends via Resend,
     * and reconciles delivery status + deliveredAt against Resend logs.
     */
    async submitContact({ senderEmail, content }) {
        const submittedAt = new Date();

        // 1. Store initial submission record in MongoDB Atlas
        const record = await this.repo.createEmailRecord({
            senderEmail,
            content,
            submittedAt,
            status: 'pending',
            deliveredAt: null,
        });

        // 2. Dispatch email via Resend
        const sendResult = await this.mailer.sendContactEmail({
            senderEmail,
            content,
            submittedAt,
        });

        if (!sendResult.ok) {
            await this.repo.updateDeliveryById(record._id.toString(), {
                status: 'failed',
                lastCheckedAt: new Date(),
                errorDetails: sendResult.error,
            });
            throw ApiError.serviceUnavailable(`Email delivery failed: ${sendResult.error}`);
        }

        // 3. Persist Resend email ID and initial 'sent' status
        let updated = await this.repo.updateDeliveryById(record._id.toString(), {
            resendEmailId: sendResult.resendEmailId,
            status: 'sent',
            lastResendEvent: 'sent',
            lastCheckedAt: new Date(),
        });

        // 4. Schedule lightweight non-blocking Resend log reconciliation checks (works on localhost & Render)
        this.scheduleLogSync(record._id.toString(), sendResult.resendEmailId);

        return {
            id: record._id.toString(),
            senderEmail: updated.senderEmail,
            submittedAt: updated.submittedAt,
            status: updated.status,
            deliveredAt: updated.deliveredAt,
            resendEmailId: updated.resendEmailId,
        };
    }

    scheduleLogSync(recordId, resendEmailId) {
        if (!resendEmailId) return;

        const delaysMs = [4000, 15000];
        for (const delay of delaysMs) {
            const timer = setTimeout(() => {
                this.syncRecordWithResendLog(recordId).catch((err) => {
                    console.warn(`[ResendLogSync] Deferred sync failed for ${recordId}:`, err.message);
                });
            }, delay);

            if (typeof timer.unref === 'function') {
                timer.unref();
            }
        }
    }

    /**
     * Queries Resend logs for a specific submission and updates MongoDB Atlas status + deliveredAt.
     */
    async syncRecordWithResendLog(recordId) {
        const existing = await this.repo.findById(recordId);
        if (!existing) {
            throw ApiError.notFound('Email submission record not found.');
        }

        // Skip external API call if already in a terminal delivered state
        if (existing.status === 'delivered' && existing.deliveredAt) {
            return existing;
        }

        if (!existing.resendEmailId) {
            return existing;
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
     * Reconciles all pending/sent records in MongoDB Atlas against Resend logs.
     */
    async syncPendingLogs() {
        const pending = await this.repo.findPendingDeliveryChecks(25);
        if (pending.length === 0) {
            return { checked: 0, updated: 0 };
        }

        const recentLogs = await this.mailer.listResendEmailLogs();
        const logsById = new Map(recentLogs.map((item) => [item.id, item]));

        let updatedCount = 0;
        const now = new Date();

        for (const record of pending) {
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
