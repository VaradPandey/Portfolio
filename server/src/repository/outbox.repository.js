import { ObjectId } from 'mongodb';
import { getOutboxCollection } from '../config/database.js';

export const OUTBOX_STATUSES = Object.freeze({
    PENDING: 'pending',
    DISPATCHED: 'dispatched',
    COMPLETED: 'completed',
    DEAD_LETTER: 'dead_letter',
});

export const OUTBOX_EVENT_TYPES = Object.freeze({
    CONTACT_EMAIL_SEND: 'CONTACT_EMAIL_SEND',
});

function toObjectId(id) {
    if (id instanceof ObjectId) return id;
    if (!ObjectId.isValid(id)) return null;
    return new ObjectId(id);
}

export class OutboxRepository {
    constructor(collectionProvider = getOutboxCollection) {
        this.collectionProvider = collectionProvider;
    }

    async createOutboxRecord(
        {
            _id = new ObjectId(),
            emailId,
            eventType = OUTBOX_EVENT_TYPES.CONTACT_EMAIL_SEND,
            now = new Date(),
        },
        { session } = {}
    ) {
        const collection = this.collectionProvider();
        const emailObjectId = toObjectId(emailId);
        if (!emailObjectId) {
            throw new Error('Invalid emailId for outbox record.');
        }

        const doc = {
            _id: toObjectId(_id) || new ObjectId(),
            emailId: emailObjectId,
            eventType,
            status: OUTBOX_STATUSES.PENDING,
            lockUntil: null,
            dispatchedAt: null,
            completedAt: null,
            retryCount: 0,
            lastError: null,
            createdAt: now,
            updatedAt: now,
        };

        await collection.insertOne(doc, session ? { session } : {});
        return doc;
    }

    /**
     * Atomically leases the oldest eligible pending outbox event (or one whose lease expired).
     * minAgeMs prevents racing against immediate post-commit fast-path enqueueing.
     */
    async claimNextPending({
        minAgeMs = 5000,
        leaseMs = 30000,
        maxRetries = 10,
        now = new Date(),
    } = {}) {
        const collection = this.collectionProvider();
        const eligibleBefore = new Date(now.getTime() - minAgeMs);
        const leaseUntil = new Date(now.getTime() + leaseMs);

        const result = await collection.findOneAndUpdate(
            {
                status: OUTBOX_STATUSES.PENDING,
                retryCount: { $lt: maxRetries },
                createdAt: { $lte: eligibleBefore },
                $or: [{ lockUntil: null }, { lockUntil: { $lte: now } }],
            },
            {
                $set: {
                    lockUntil: leaseUntil,
                    updatedAt: now,
                },
            },
            {
                sort: { createdAt: 1 },
                returnDocument: 'after',
            }
        );

        return result || null;
    }

    async markDispatched(outboxId, now = new Date()) {
        const _id = toObjectId(outboxId);
        if (!_id) return null;

        const collection = this.collectionProvider();
        const result = await collection.findOneAndUpdate(
            {
                _id,
                status: { $in: [OUTBOX_STATUSES.PENDING, OUTBOX_STATUSES.DISPATCHED] },
            },
            {
                $set: {
                    status: OUTBOX_STATUSES.DISPATCHED,
                    dispatchedAt: now,
                    lockUntil: null,
                    lastError: null,
                    updatedAt: now,
                },
            },
            { returnDocument: 'after' }
        );

        return result || null;
    }

    async releaseFailedEnqueue(
        outboxId,
        errorMessage,
        { maxRetries = 10, now = new Date() } = {}
    ) {
        const _id = toObjectId(outboxId);
        if (!_id) return null;

        const collection = this.collectionProvider();
        const updated = await collection.findOneAndUpdate(
            {
                _id,
                status: OUTBOX_STATUSES.PENDING,
            },
            {
                $inc: { retryCount: 1 },
                $set: {
                    lockUntil: null,
                    lastError: errorMessage || 'Redis enqueue failed',
                    updatedAt: now,
                },
            },
            { returnDocument: 'after' }
        );

        if (!updated) return null;

        if (updated.retryCount >= maxRetries) {
            const deadLettered = await collection.findOneAndUpdate(
                {
                    _id,
                    status: OUTBOX_STATUSES.PENDING,
                    retryCount: { $gte: maxRetries },
                },
                {
                    $set: {
                        status: OUTBOX_STATUSES.DEAD_LETTER,
                        lockUntil: null,
                        updatedAt: now,
                    },
                },
                { returnDocument: 'after' }
            );
            return deadLettered || updated;
        }

        return updated;
    }

    async markCompletedByEmailId(emailId, now = new Date()) {
        const emailObjectId = toObjectId(emailId);
        if (!emailObjectId) return null;

        const collection = this.collectionProvider();
        const result = await collection.findOneAndUpdate(
            { emailId: emailObjectId },
            {
                $set: {
                    status: OUTBOX_STATUSES.COMPLETED,
                    completedAt: now,
                    lockUntil: null,
                    lastError: null,
                    updatedAt: now,
                },
            },
            { returnDocument: 'after' }
        );

        return result || null;
    }

    async markDeadLetterByEmailId(emailId, errorMessage, now = new Date()) {
        const emailObjectId = toObjectId(emailId);
        if (!emailObjectId) return null;

        const collection = this.collectionProvider();
        const result = await collection.findOneAndUpdate(
            { emailId: emailObjectId },
            {
                $set: {
                    status: OUTBOX_STATUSES.DEAD_LETTER,
                    lockUntil: null,
                    lastError: errorMessage || 'Exhausted delivery attempts',
                    updatedAt: now,
                },
            },
            { returnDocument: 'after' }
        );

        return result || null;
    }

    async findById(outboxId) {
        const _id = toObjectId(outboxId);
        if (!_id) return null;
        return this.collectionProvider().findOne({ _id });
    }

    async findByEmailId(emailId) {
        const emailObjectId = toObjectId(emailId);
        if (!emailObjectId) return null;
        return this.collectionProvider().findOne({ emailId: emailObjectId });
    }
}

export const outboxRepository = new OutboxRepository();
