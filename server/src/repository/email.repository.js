import { ObjectId } from 'mongodb';
import { getEmailsCollection, runInTransaction } from '../config/database.js';
import { outboxRepository as defaultOutboxRepository } from './outbox.repository.js';

export class EmailRepository {
    constructor(collectionProvider = getEmailsCollection) {
        this.collectionProvider = collectionProvider;
    }

    /**
     * Atomically creates both the email record (portfolio.emails) and its outbox event
     * (portfolio.email_outbox) inside a single MongoDB ACID transaction.
     */
    async createEmailWithOutbox(
        { senderEmail, content, submittedAt = new Date() },
        { outboxRepo = defaultOutboxRepository, txRunner = runInTransaction } = {}
    ) {
        return txRunner(async (session) => {
            const collection = this.collectionProvider();
            const emailId = new ObjectId();
            const outboxId = new ObjectId();

            const emailDoc = {
                _id: emailId,
                senderEmail,
                content,
                submittedAt,
                queuedAt: submittedAt,
                processingStartedAt: null,
                attemptCount: 0,
                outboxId,
                status: 'queued',
                deliveredAt: null,
                resendEmailId: null,
                lastResendEvent: null,
                lastCheckedAt: null,
                errorDetails: null,
            };

            await collection.insertOne(emailDoc, { session });

            const outboxDoc = await outboxRepo.createOutboxRecord(
                {
                    _id: outboxId,
                    emailId,
                    now: submittedAt,
                },
                { session }
            );

            return { email: emailDoc, outbox: outboxDoc };
        });
    }

    /**
     * Atomically claims an email submission for worker processing while preventing duplicate
     * execution or reclaiming stale crashed workers after staleProcessingMs (25s < 30s BullMQ lockDuration).
     */
    async claimForProcessing(id, { now = new Date(), staleProcessingMs = 25000 } = {}) {
        if (!ObjectId.isValid(id)) return null;
        const collection = this.collectionProvider();
        const staleBefore = new Date(now.getTime() - staleProcessingMs);

        const result = await collection.findOneAndUpdate(
            {
                _id: new ObjectId(id),
                $or: [
                    { status: { $in: ['queued', 'pending'] } },
                    { status: 'processing', processingStartedAt: { $lte: staleBefore } },
                ],
            },
            {
                $set: {
                    status: 'processing',
                    processingStartedAt: now,
                },
                $inc: { attemptCount: 1 },
            },
            { returnDocument: 'after' }
        );

        return result || null;
    }

    /**
     * Marks an email as 'sent' only if a Resend webhook has not already marked it 'delivered'.
     */
    async markSentGuarded(id, { resendEmailId, lastResendEvent = 'sent', now = new Date() }) {
        if (!ObjectId.isValid(id)) return null;
        const collection = this.collectionProvider();

        const result = await collection.findOneAndUpdate(
            {
                _id: new ObjectId(id),
                status: { $ne: 'delivered' },
            },
            {
                $set: {
                    resendEmailId,
                    status: 'sent',
                    lastResendEvent,
                    lastCheckedAt: now,
                    errorDetails: null,
                },
            },
            { returnDocument: 'after' }
        );

        return result || null;
    }

    /**
     * Releases a claimed 'processing' record back to 'queued' on transient failure
     * so BullMQ exponential backoff can retry without overwriting 'delivered' state.
     */
    async releaseForRetry(id, errorMessage, now = new Date()) {
        if (!ObjectId.isValid(id)) return null;
        const collection = this.collectionProvider();

        const result = await collection.findOneAndUpdate(
            {
                _id: new ObjectId(id),
                status: 'processing',
            },
            {
                $set: {
                    status: 'queued',
                    processingStartedAt: null,
                    errorDetails: errorMessage || 'Transient email delivery error',
                    lastCheckedAt: now,
                },
            },
            { returnDocument: 'after' }
        );

        return result || null;
    }

    async createEmailRecord({
        senderEmail,
        content,
        submittedAt = new Date(),
        status = 'pending',
        deliveredAt = null,
        resendEmailId = null,
    }) {
        const collection = this.collectionProvider();
        const doc = {
            senderEmail,
            content,
            submittedAt,
            status,
            deliveredAt,
            resendEmailId,
            lastResendEvent: null,
            lastCheckedAt: null,
            errorDetails: null,
        };

        const result = await collection.insertOne(doc);
        return {
            ...doc,
            _id: result.insertedId,
        };
    }

    async updateDeliveryById(id, fields) {
        if (!ObjectId.isValid(id)) return null;
        const collection = this.collectionProvider();
        const result = await collection.findOneAndUpdate(
            { _id: new ObjectId(id) },
            { $set: fields },
            { returnDocument: 'after' }
        );
        return result || null;
    }

    async updateDeliveryByResendId(resendEmailId, fields) {
        if (!resendEmailId) return null;
        const collection = this.collectionProvider();
        const result = await collection.findOneAndUpdate(
            { resendEmailId },
            { $set: fields },
            { returnDocument: 'after' }
        );
        return result || null;
    }

    async findById(id) {
        if (!ObjectId.isValid(id)) return null;
        const collection = this.collectionProvider();
        return collection.findOne({ _id: new ObjectId(id) });
    }

    async findPendingDeliveryChecks(limit = 25, allowedIds = null) {
        const query = {
            resendEmailId: { $ne: null },
            status: { $in: ['pending', 'sent', 'delivery_delayed'] },
        };

        if (Array.isArray(allowedIds)) {
            const objectIds = allowedIds
                .filter((id) => ObjectId.isValid(id))
                .map((id) => new ObjectId(id));
            if (objectIds.length === 0) {
                return [];
            }
            query._id = { $in: objectIds };
        }

        const collection = this.collectionProvider();
        return collection
            .find(query)
            .sort({ submittedAt: -1 })
            .limit(limit)
            .toArray();
    }
}

export const emailRepository = new EmailRepository();
