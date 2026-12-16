import { ObjectId } from 'mongodb';
import { getEmailsCollection } from '../config/database.js';

export class EmailRepository {
    async createEmailRecord({
        senderEmail,
        content,
        submittedAt = new Date(),
        status = 'pending',
        deliveredAt = null,
        resendEmailId = null,
    }) {
        const collection = getEmailsCollection();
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
        const collection = getEmailsCollection();
        const result = await collection.findOneAndUpdate(
            { _id: new ObjectId(id) },
            { $set: fields },
            { returnDocument: 'after' }
        );
        return result || null;
    }

    async updateDeliveryByResendId(resendEmailId, fields) {
        if (!resendEmailId) return null;
        const collection = getEmailsCollection();
        const result = await collection.findOneAndUpdate(
            { resendEmailId },
            { $set: fields },
            { returnDocument: 'after' }
        );
        return result || null;
    }

    async findById(id) {
        if (!ObjectId.isValid(id)) return null;
        const collection = getEmailsCollection();
        return collection.findOne({ _id: new ObjectId(id) });
    }

    async findPendingDeliveryChecks(limit = 25) {
        const collection = getEmailsCollection();
        return collection
            .find({
                resendEmailId: { $ne: null },
                status: { $in: ['pending', 'sent', 'delivery_delayed'] },
            })
            .sort({ submittedAt: -1 })
            .limit(limit)
            .toArray();
    }
}

export const emailRepository = new EmailRepository();
