import { MongoClient } from 'mongodb';
import { env } from './env.js';

let client = null;
let db = null;
let isConnected = false;

export async function connectDatabase() {
    if (db && isConnected) {
        return db;
    }

    client = new MongoClient(env.MONGODB_URI, {
        maxPoolSize: 10,
        minPoolSize: 1,
        serverSelectionTimeoutMS: 8000,
    });

    await client.connect();
    db = client.db(env.MONGODB_DB_NAME);

    // Ensure collections & lightweight indexes exist inside the 'portfolio' database
    const emails = db.collection('emails');
    const outbox = db.collection('email_outbox');

    await Promise.all([
        emails.createIndex({ submittedAt: -1 }),
        emails.createIndex({ resendEmailId: 1 }, { sparse: true }),
        emails.createIndex({ status: 1 }),
        outbox.createIndex({ emailId: 1 }, { unique: true }),
        outbox.createIndex({ status: 1, lockUntil: 1, createdAt: 1 }),
        outbox.createIndex(
            { completedAt: 1 },
            {
                expireAfterSeconds: 604800,
                partialFilterExpression: { status: 'completed' },
            }
        ),
    ]);

    isConnected = true;
    console.log(`[DB] Connected to MongoDB Atlas database "${env.MONGODB_DB_NAME}"`);
    return db;
}

export function getMongoClient() {
    if (!client || !isConnected) {
        throw new Error('Database client not connected. Call connectDatabase() first.');
    }
    return client;
}

export function getEmailsCollection() {
    if (!db || !isConnected) {
        throw new Error('Database not connected. Call connectDatabase() first.');
    }
    return db.collection('emails');
}

export function getOutboxCollection() {
    if (!db || !isConnected) {
        throw new Error('Database not connected. Call connectDatabase() first.');
    }
    return db.collection('email_outbox');
}

/**
 * Runs a multi-document callback inside a MongoDB ACID transaction session.
 */
export async function runInTransaction(work) {
    const mongoClient = getMongoClient();
    const session = mongoClient.startSession();
    try {
        let result;
        await session.withTransaction(async () => {
            result = await work(session);
        });
        return result;
    } finally {
        await session.endSession();
    }
}

export async function pingDatabase() {
    if (!db || !isConnected) return false;
    try {
        await db.command({ ping: 1 });
        return true;
    } catch {
        return false;
    }
}

export async function disconnectDatabase() {
    if (client) {
        await client.close();
        client = null;
        db = null;
        isConnected = false;
        console.log('[DB] Disconnected from MongoDB Atlas');
    }
}
