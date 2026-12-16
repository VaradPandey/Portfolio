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

    // Ensure collection & lightweight indexes exist inside the 'portfolio' database
    const emails = db.collection('emails');
    await Promise.all([
        emails.createIndex({ submittedAt: -1 }),
        emails.createIndex({ resendEmailId: 1 }, { sparse: true }),
        emails.createIndex({ status: 1 }),
    ]);

    isConnected = true;
    console.log(`[DB] Connected to MongoDB Atlas database "${env.MONGODB_DB_NAME}"`);
    return db;
}

export function getEmailsCollection() {
    if (!db || !isConnected) {
        throw new Error('Database not connected. Call connectDatabase() first.');
    }
    return db.collection('emails');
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
