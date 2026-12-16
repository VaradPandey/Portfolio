import test from 'node:test';
import assert from 'node:assert/strict';
import { ObjectId } from 'mongodb';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb+srv://test:test@example.mongodb.net/portfolio';
process.env.JWT_SECRET = 'test_jwt_secret_key_for_unit_tests_32chars_min!';
process.env.RESEND_API_KEY = 're_test_dummy_key_1234567890';
process.env.REDIS_URL = 'redis://default:testpass@localhost:6379';

const { EmailRepository } = await import('../src/repository/email.repository.js');
const { OutboxRepository, OUTBOX_STATUSES } = await import('../src/repository/outbox.repository.js');
const { OutboxService } = await import('../src/service/outbox.service.js');

/**
 * Lightweight in-memory collection mock supporting the MongoDB filter/update semantics
 * used by EmailRepository and OutboxRepository.
 */
function createMemoryCollection() {
    const docs = [];

    function matches(doc, query) {
        for (const [key, val] of Object.entries(query)) {
            if (key === '$or') {
                if (!val.some((branch) => matches(doc, branch))) return false;
                continue;
            }
            const fieldVal = doc[key];
            if (val && typeof val === 'object' && !(val instanceof ObjectId) && !(val instanceof Date)) {
                if ('$in' in val) {
                    if (!val.$in.includes(fieldVal)) return false;
                }
                if ('$ne' in val) {
                    const neVal = val.$ne instanceof ObjectId ? val.$ne.toString() : val.$ne;
                    const cmp = fieldVal instanceof ObjectId ? fieldVal.toString() : fieldVal;
                    if (cmp === neVal) return false;
                }
                if ('$lt' in val && !(fieldVal < val.$lt)) return false;
                if ('$lte' in val && !(fieldVal <= val.$lte)) return false;
                if ('$gte' in val && !(fieldVal >= val.$gte)) return false;
            } else {
                const target = val instanceof ObjectId ? val.toString() : val;
                const actual = fieldVal instanceof ObjectId ? fieldVal.toString() : fieldVal;
                if (actual !== target) return false;
            }
        }
        return true;
    }

    function applyUpdate(doc, update) {
        if (update.$set) {
            for (const [k, v] of Object.entries(update.$set)) {
                doc[k] = v;
            }
        }
        if (update.$inc) {
            for (const [k, v] of Object.entries(update.$inc)) {
                doc[k] = (doc[k] || 0) + v;
            }
        }
    }

    return {
        docs,
        async insertOne(doc) {
            docs.push({ ...doc });
            return { insertedId: doc._id };
        },
        async findOne(query) {
            const hit = docs.find((d) => matches(d, query));
            return hit ? { ...hit } : null;
        },
        async findOneAndUpdate(query, update, options = {}) {
            let candidates = docs.filter((d) => matches(d, query));
            if (options.sort?.createdAt === 1) {
                candidates = candidates.sort((a, b) => a.createdAt - b.createdAt);
            }
            const target = candidates[0];
            if (!target) return null;
            applyUpdate(target, update);
            return { ...target };
        },
    };
}

test('Phase 2: MongoDB Transactional Outbox & Recovery Tests', async (t) => {
    await t.test('createEmailWithOutbox atomically links email and outbox inside transaction', async () => {
        const emailsCol = createMemoryCollection();
        const outboxCol = createMemoryCollection();
        const emailRepo = new EmailRepository(() => emailsCol);
        const outboxRepo = new OutboxRepository(() => outboxCol);
        const fakeSession = { id: 'tx-session-1' };

        const txRunner = async (work) => work(fakeSession);

        const { email, outbox } = await emailRepo.createEmailWithOutbox(
            { senderEmail: 'sender@example.com', content: 'Testing outbox transaction' },
            { outboxRepo, txRunner }
        );

        assert.equal(email.status, 'queued');
        assert.equal(email.outboxId.toString(), outbox._id.toString());
        assert.equal(outbox.emailId.toString(), email._id.toString());
        assert.equal(outbox.status, OUTBOX_STATUSES.PENDING);
        assert.equal(emailsCol.docs.length, 1);
        assert.equal(outboxCol.docs.length, 1);
    });

    await t.test('claimForProcessing prevents double processing and recovers stale workers', async () => {
        const emailsCol = createMemoryCollection();
        const emailRepo = new EmailRepository(() => emailsCol);
        const id = new ObjectId();
        const t0 = new Date('2026-12-16T10:00:00.000Z');

        emailsCol.docs.push({
            _id: id,
            status: 'queued',
            processingStartedAt: null,
            attemptCount: 0,
        });

        const firstClaim = await emailRepo.claimForProcessing(id.toString(), { now: t0, staleProcessingMs: 60000 });
        assert.equal(firstClaim.status, 'processing');
        assert.equal(firstClaim.attemptCount, 1);

        // Concurrent claim before lease timeout must fail cleanly
        const blockedClaim = await emailRepo.claimForProcessing(id.toString(), {
            now: new Date(t0.getTime() + 10000),
            staleProcessingMs: 60000,
        });
        assert.equal(blockedClaim, null);

        // Stale claim after crash timeout must recover
        const recoveredClaim = await emailRepo.claimForProcessing(id.toString(), {
            now: new Date(t0.getTime() + 65000),
            staleProcessingMs: 60000,
        });
        assert.equal(recoveredClaim.status, 'processing');
        assert.equal(recoveredClaim.attemptCount, 2);
    });

    await t.test('markSentGuarded never overwrites an already-delivered webhook state', async () => {
        const emailsCol = createMemoryCollection();
        const emailRepo = new EmailRepository(() => emailsCol);
        const id = new ObjectId();

        emailsCol.docs.push({
            _id: id,
            status: 'delivered',
            resendEmailId: 're_abc',
        });

        const updated = await emailRepo.markSentGuarded(id.toString(), {
            resendEmailId: 're_abc',
        });
        assert.equal(updated, null);
        assert.equal(emailsCol.docs[0].status, 'delivered');
    });

    await t.test('OutboxRepository enforces minAgeMs, lease expiry recovery, and dead-letter cap', async () => {
        const outboxCol = createMemoryCollection();
        const outboxRepo = new OutboxRepository(() => outboxCol);
        const emailId = new ObjectId();
        const createdAt = new Date('2026-12-16T10:00:00.000Z');

        const record = await outboxRepo.createOutboxRecord({ emailId, now: createdAt });

        // Too fresh (< 5s old): fast-path window protects against duplicate sweep
        const tooSoon = await outboxRepo.claimNextPending({
            minAgeMs: 5000,
            now: new Date(createdAt.getTime() + 2000),
        });
        assert.equal(tooSoon, null);

        // Eligible after minAgeMs
        const claimed = await outboxRepo.claimNextPending({
            minAgeMs: 5000,
            leaseMs: 30000,
            now: new Date(createdAt.getTime() + 6000),
        });
        assert.equal(claimed._id.toString(), record._id.toString());
        assert.ok(claimed.lockUntil instanceof Date);

        // Active lease blocks concurrent sweeper
        const blocked = await outboxRepo.claimNextPending({
            minAgeMs: 5000,
            leaseMs: 30000,
            now: new Date(createdAt.getTime() + 10000),
        });
        assert.equal(blocked, null);

        // Expired lease allows recovery
        const reClaimed = await outboxRepo.claimNextPending({
            minAgeMs: 5000,
            leaseMs: 30000,
            now: new Date(createdAt.getTime() + 40000),
        });
        assert.equal(reClaimed._id.toString(), record._id.toString());

        // Reaching maxRetries moves outbox item to dead_letter
        const r1 = await outboxRepo.releaseFailedEnqueue(record._id.toString(), 'Redis down', { maxRetries: 2 });
        assert.equal(r1.status, OUTBOX_STATUSES.PENDING);
        assert.equal(r1.retryCount, 1);

        const r2 = await outboxRepo.releaseFailedEnqueue(record._id.toString(), 'Redis down', { maxRetries: 2 });
        assert.equal(r2.status, OUTBOX_STATUSES.DEAD_LETTER);
        assert.equal(r2.retryCount, 2);
    });

    await t.test('OutboxService recovers failed fast-path Redis enqueue cleanly with deterministic jobId', async () => {
        const outboxCol = createMemoryCollection();
        const outboxRepo = new OutboxRepository(() => outboxCol);
        const emailId = new ObjectId();
        const createdAt = new Date('2026-12-16T10:00:00.000Z');
        const record = await outboxRepo.createOutboxRecord({ emailId, now: createdAt });

        let redisHealthy = false;
        const enqueuedJobs = [];

        const mockEnqueue = async (name, payload, opts) => {
            if (!redisHealthy) {
                throw new Error('ECONNREFUSED Redis unreachable');
            }
            enqueuedJobs.push({ name, payload, opts });
        };

        const service = new OutboxService({
            outboxRepo,
            enqueueJob: mockEnqueue,
            maxRetries: 5,
            minAgeMs: 5000,
        });

        // 1. Fast-path fails silently & records retry without crashing intake
        const fastRes = await service.fastPathDispatch(record);
        assert.equal(fastRes.dispatched, false);
        assert.equal(fastRes.recoveredByOutbox, true);
        assert.equal(outboxCol.docs[0].status, OUTBOX_STATUSES.PENDING);
        assert.equal(outboxCol.docs[0].retryCount, 1);

        // 2. Redis recovers -> sweeper claims & dispatches pointer-only job with deterministic jobId
        redisHealthy = true;
        const sweepRes = await service.sweepPendingOutbox({
            batchSize: 5,
            minAgeMs: 5000,
            now: new Date(createdAt.getTime() + 10000),
        });

        assert.deepEqual(sweepRes, { claimed: 1, dispatched: 1, failed: 0 });
        assert.equal(outboxCol.docs[0].status, OUTBOX_STATUSES.DISPATCHED);
        assert.equal(enqueuedJobs.length, 1);
        assert.equal(enqueuedJobs[0].name, 'send-contact-email');
        assert.deepEqual(enqueuedJobs[0].payload, {
            emailId: emailId.toString(),
            outboxId: record._id.toString(),
        });
        assert.equal(enqueuedJobs[0].opts.jobId, `email_${emailId.toString()}`);
    });
});
