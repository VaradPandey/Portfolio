import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { ObjectId } from 'mongodb';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb+srv://test:test@example.mongodb.net/portfolio';
process.env.JWT_SECRET = 'test_jwt_secret_key_for_unit_tests_32chars_min!';
process.env.RESEND_API_KEY = 're_test_dummy_key_1234567890';
process.env.CONTACT_RECIPIENT_EMAIL = 'varad0404@gmail.com';
process.env.REDIS_URL = 'redis://default:testpass@localhost:6379';

const { EmailRepository } = await import('../src/repository/email.repository.js');
const { OutboxRepository, OUTBOX_STATUSES } = await import('../src/repository/outbox.repository.js');
const { OutboxService } = await import('../src/service/outbox.service.js');
const { ContactService } = await import('../src/service/contact.service.js');
const { EmailService } = await import('../src/service/email.service.js');
const { createWorkerShutdownHandler } = await import('../src/worker.js');
const { default: app } = await import('../src/app.js');
const { globalBurstStore, generalApiStore } = await import('../src/middleware/rateLimit.middleware.js');

/**
 * Full transactional memory harness modeling MongoDB ACID commit/rollback,
 * atomic claims, guarded updates, and simulated BullMQ + Resend behavior.
 */
function createReliabilityHarness() {
    let emailsDocs = [];
    let outboxDocs = [];
    let queueStore = new Map();

    const makeTxRunner = () => async (work) => {
        const emailSnapshot = emailsDocs.map((d) => ({ ...d }));
        const outboxSnapshot = outboxDocs.map((d) => ({ ...d }));
        try {
            return await work({ id: 'acid-tx' });
        } catch (err) {
            emailsDocs = emailSnapshot;
            outboxDocs = outboxSnapshot;
            throw err;
        }
    };

    const emailsColProvider = () => ({
        async insertOne(doc) {
            emailsDocs.push({ ...doc });
            return { insertedId: doc._id };
        },
        async findOne(query) {
            const hit = emailsDocs.find((d) => String(d._id) === String(query._id));
            return hit ? { ...hit } : null;
        },
        async findOneAndUpdate(query, update) {
            const doc = emailsDocs.find((d) => {
                if (query._id && String(d._id) !== String(query._id)) return false;
                if (query.resendEmailId && d.resendEmailId !== query.resendEmailId) return false;
                if (query.status) {
                    if (typeof query.status === 'string' && d.status !== query.status) return false;
                    if (query.status.$ne && d.status === query.status.$ne) return false;
                }
                if (query.$or) {
                    const matchedOr = query.$or.some((branch) => {
                        if (branch.status?.$in) return branch.status.$in.includes(d.status);
                        if (branch.status === 'processing' && branch.processingStartedAt?.$lte) {
                            return d.status === 'processing' && d.processingStartedAt <= branch.processingStartedAt.$lte;
                        }
                        return false;
                    });
                    if (!matchedOr) return false;
                }
                return true;
            });
            if (!doc) return null;
            if (update.$set) Object.assign(doc, update.$set);
            if (update.$inc) {
                for (const [k, v] of Object.entries(update.$inc)) {
                    doc[k] = (doc[k] || 0) + v;
                }
            }
            return { ...doc };
        },
    });

    const outboxColProvider = () => ({
        async insertOne(doc) {
            outboxDocs.push({ ...doc });
            return { insertedId: doc._id };
        },
        async findOne(query) {
            const hit = outboxDocs.find((d) =>
                query._id ? String(d._id) === String(query._id) : String(d.emailId) === String(query.emailId)
            );
            return hit ? { ...hit } : null;
        },
        async findOneAndUpdate(query, update, options = {}) {
            let candidates = outboxDocs.filter((d) => {
                if (query._id && String(d._id) !== String(query._id)) return false;
                if (query.emailId && String(d.emailId) !== String(query.emailId)) return false;
                if (query.status) {
                    if (typeof query.status === 'string' && d.status !== query.status) return false;
                    if (query.status.$in && !query.status.$in.includes(d.status)) return false;
                }
                if (query.retryCount?.$lt !== undefined && !(d.retryCount < query.retryCount.$lt)) return false;
                if (query.retryCount?.$gte !== undefined && !(d.retryCount >= query.retryCount.$gte)) return false;
                if (query.createdAt?.$lte && !(d.createdAt <= query.createdAt.$lte)) return false;
                if (query.$or) {
                    const ok = query.$or.some((b) => ('lockUntil' in b && b.lockUntil === null ? d.lockUntil === null : d.lockUntil <= b.lockUntil.$lte));
                    if (!ok) return false;
                }
                return true;
            });
            if (options.sort?.createdAt === 1) {
                candidates = candidates.sort((a, b) => a.createdAt - b.createdAt);
            }
            const doc = candidates[0];
            if (!doc) return null;
            if (update.$set) Object.assign(doc, update.$set);
            if (update.$inc) {
                for (const [k, v] of Object.entries(update.$inc)) {
                    doc[k] = (doc[k] || 0) + v;
                }
            }
            return { ...doc };
        },
    });

    const emailRepo = new EmailRepository(emailsColProvider);
    const outboxRepo = new OutboxRepository(outboxColProvider);

    return {
        getEmails: () => emailsDocs,
        getOutbox: () => outboxDocs,
        queueStore,
        makeTxRunner,
        emailRepo,
        outboxRepo,
    };
}

test('Phase 5: Comprehensive Reliability & Concurrency Scenarios (1-12)', async (t) => {
    await t.test('1. MongoDB transaction rolls back emails row cleanly if outbox insertion fails', async () => {
        const h = createReliabilityHarness();
        const failingOutboxRepo = {
            async createOutboxRecord() {
                throw new Error('Simulated MongoDB outbox write error');
            },
        };

        await assert.rejects(
            () =>
                h.emailRepo.createEmailWithOutbox(
                    { senderEmail: 'rollback@example.com', content: 'Must roll back cleanly' },
                    { outboxRepo: failingOutboxRepo, txRunner: h.makeTxRunner() }
                ),
            /Simulated MongoDB outbox write error/
        );

        assert.equal(h.getEmails().length, 0);
        assert.equal(h.getOutbox().length, 0);
    });

    await t.test('2 & 3. Redis unavailable/hanging during submit fails fast to outbox, then recovers automatically', async () => {
        const h = createReliabilityHarness();
        let redisUp = false;
        const sentEmails = [];

        const enqueueJob = async (name, payload, opts) => {
            if (!redisUp) {
                // Simulate hanging connection (OutboxService enqueueTimeoutMs must abort cleanly!)
                return new Promise(() => {});
            }
            h.queueStore.set(opts.jobId, { name, payload, opts });
        };

        const outboxSvc = new OutboxService({
            outboxRepo: h.outboxRepo,
            enqueueJob,
            enqueueTimeoutMs: 40,
            minAgeMs: 0,
        });

        h.emailRepo.createEmailWithOutbox = ((orig) => (data, extra) =>
            orig.call(h.emailRepo, data, { ...extra, txRunner: h.makeTxRunner() })
        )(h.emailRepo.createEmailWithOutbox);

        const mailer = {
            async sendContactEmail(args) {
                sentEmails.push(args);
                return { ok: true, resendEmailId: 're_recovered_redis', error: null };
            },
        };

        const service = new ContactService(h.emailRepo, mailer, outboxSvc, h.outboxRepo, enqueueJob);

        // Step 2: Submit while Redis hangs -> HTTP Intake returns 'queued' cleanly without hanging
        const tStart = Date.now();
        const res = await service.submitContact({
            senderEmail: 'outage@example.com',
            content: 'Submitted while Redis was offline',
        });
        const elapsed = Date.now() - tStart;

        assert.equal(res.status, 'queued');
        assert.ok(elapsed < 500, `Expected fail-fast < 500ms, got ${elapsed}ms`);
        assert.equal(h.getOutbox()[0].status, OUTBOX_STATUSES.PENDING);
        assert.equal(h.getOutbox()[0].retryCount, 1);

        // Step 3: Redis recovers -> Outbox Sweeper picks up pending doc & worker delivers
        redisUp = true;
        const sweep = await outboxSvc.sweepPendingOutbox({ minAgeMs: 0, now: new Date(Date.now() + 1000) });
        assert.deepEqual(sweep, { claimed: 1, dispatched: 1, failed: 0 });
        assert.equal(h.getOutbox()[0].status, OUTBOX_STATUSES.DISPATCHED);

        const queuedJob = h.queueStore.get(`email_${res.id}`);
        assert.deepEqual(Object.keys(queuedJob.payload), ['emailId', 'outboxId']);

        await service.processEmailJob({ emailId: queuedJob.payload.emailId, attemptNumber: 1, maxAttempts: 5 });
        assert.equal(sentEmails.length, 1);
        assert.equal(h.getEmails()[0].status, 'sent');
        assert.equal(h.getOutbox()[0].status, OUTBOX_STATUSES.COMPLETED);
    });

    await t.test('4. Worker crash after claiming job recovers cleanly on first retry (> 25s stale lock)', async () => {
        const h = createReliabilityHarness();
        h.emailRepo.createEmailWithOutbox = ((orig) => (data, extra) =>
            orig.call(h.emailRepo, data, { ...extra, txRunner: h.makeTxRunner() })
        )(h.emailRepo.createEmailWithOutbox);

        const service = new ContactService(
            h.emailRepo,
            {
                async sendContactEmail({ idempotencyKey }) {
                    return { ok: true, resendEmailId: `re_${idempotencyKey}`, error: null };
                },
            },
            new OutboxService({ outboxRepo: h.outboxRepo, enqueueJob: async () => {} }),
            h.outboxRepo,
            async () => {}
        );

        const res = await service.submitContact({ senderEmail: 'crash2@example.com', content: 'Crash recovery test' });
        // Simulate worker 1 crash 26s ago (> 25s staleProcessingMs, < 30s BullMQ stalled recovery)
        h.getEmails()[0].status = 'processing';
        h.getEmails()[0].processingStartedAt = new Date(Date.now() - 26_000);
        h.getEmails()[0].attemptCount = 1;

        const out = await service.processEmailJob({ emailId: res.id, attemptNumber: 2, maxAttempts: 5 });
        assert.equal(out.processed, true);
        assert.equal(h.getEmails()[0].status, 'sent');
        assert.equal(h.getEmails()[0].attemptCount, 2);
    });

    await t.test('5 & 12. Post-Resend DB failure heals on retry using identical Resend idempotencyKey without duplicate email', async () => {
        const h = createReliabilityHarness();
        h.emailRepo.createEmailWithOutbox = ((orig) => (data, extra) =>
            orig.call(h.emailRepo, data, { ...extra, txRunner: h.makeTxRunner() })
        )(h.emailRepo.createEmailWithOutbox);

        // Simulated Resend backend preserving 24h idempotencyKey cache
        const resendIdempotencyCache = new Map();
        let actualEmailsDispatched = 0;

        const fakeResendClient = {
            emails: {
                async send(payload, opts) {
                    const key = opts?.idempotencyKey;
                    if (key && resendIdempotencyCache.has(key)) {
                        return { data: resendIdempotencyCache.get(key), error: null };
                    }
                    actualEmailsDispatched += 1;
                    const created = { id: `re_idem_${actualEmailsDispatched}` };
                    if (key) resendIdempotencyCache.set(key, created);
                    return { data: created, error: null };
                },
            },
        };
        const realEmailService = new EmailService(fakeResendClient);

        // Force markSentGuarded to fail transiently on attempt 1
        let failDbWrite = true;
        const origMarkSent = h.emailRepo.markSentGuarded.bind(h.emailRepo);
        h.emailRepo.markSentGuarded = async (...args) => {
            if (failDbWrite) {
                failDbWrite = false;
                throw new Error('Simulated MongoDB write concern timeout');
            }
            return origMarkSent(...args);
        };

        const service = new ContactService(
            h.emailRepo,
            realEmailService,
            new OutboxService({ outboxRepo: h.outboxRepo, enqueueJob: async () => {} }),
            h.outboxRepo,
            async () => {}
        );

        const res = await service.submitContact({ senderEmail: 'heal@example.com', content: 'Idempotent DB healing test' });

        // Attempt 1: Resend succeeds, DB write fails -> releases processing -> queued
        await assert.rejects(
            () => service.processEmailJob({ emailId: res.id, attemptNumber: 1, maxAttempts: 5 }),
            /Simulated MongoDB write concern timeout/
        );
        assert.equal(h.getEmails()[0].status, 'queued');
        assert.equal(actualEmailsDispatched, 1);

        // Attempt 2: Retry sends identical idempotencyKey -> Resend returns cached ID (0 duplicate emails!), DB heals
        const healed = await service.processEmailJob({ emailId: res.id, attemptNumber: 2, maxAttempts: 5 });
        assert.equal(healed.processed, true);
        assert.equal(actualEmailsDispatched, 1);
        assert.equal(healed.resendEmailId, 're_idem_1');
        assert.equal(h.getEmails()[0].status, 'sent');
        assert.equal(h.getOutbox()[0].status, OUTBOX_STATUSES.COMPLETED);
    });

    await t.test('6 & 7. Concurrent duplicate execution & webhook arriving before worker DB update', async () => {
        const h = createReliabilityHarness();
        h.emailRepo.createEmailWithOutbox = ((orig) => (data, extra) =>
            orig.call(h.emailRepo, data, { ...extra, txRunner: h.makeTxRunner() })
        )(h.emailRepo.createEmailWithOutbox);

        let sendCalls = 0;
        const deliveryTs = '2026-12-16T10:15:00.000Z';

        const service = new ContactService(
            h.emailRepo,
            {
                async sendContactEmail() {
                    sendCalls += 1;
                    await new Promise((r) => setTimeout(r, 20));
                    // Webhook races ahead before markSentGuarded runs
                    h.getEmails()[0].resendEmailId = 're_concurrent_1';
                    await service.processResendWebhook({ rawBody: '{}', headers: {} });
                    return { ok: true, resendEmailId: 're_concurrent_1', error: null };
                },
                verifyWebhookSignature() {
                    return {
                        type: 'email.delivered',
                        created_at: deliveryTs,
                        data: { email_id: 're_concurrent_1' },
                    };
                },
            },
            new OutboxService({ outboxRepo: h.outboxRepo, enqueueJob: async () => {} }),
            h.outboxRepo,
            async () => {}
        );

        const res = await service.submitContact({ senderEmail: 'dup@example.com', content: 'Concurrent duplicate race test' });

        // Launch two duplicate job executions simultaneously
        const [r1, r2] = await Promise.allSettled([
            service.processEmailJob({ emailId: res.id, attemptNumber: 1, maxAttempts: 5 }),
            service.processEmailJob({ emailId: res.id, attemptNumber: 1, maxAttempts: 5 }),
        ]);

        assert.equal(sendCalls, 1);
        assert.equal(r1.status, 'fulfilled');
        assert.equal(h.getEmails()[0].status, 'delivered');
        assert.equal(h.getEmails()[0].deliveredAt.toISOString(), deliveryTs);
        // Second execution was cleanly rejected by lock OR skipped as already delivered
        assert.ok(r2.status === 'rejected' || r2.value?.skipped === true);
    });

    await t.test('8. Multiple simultaneous contact submissions preserve isolation & pointer-only queue', async () => {
        const h = createReliabilityHarness();
        h.emailRepo.createEmailWithOutbox = ((orig) => (data, extra) =>
            orig.call(h.emailRepo, data, { ...extra, txRunner: h.makeTxRunner() })
        )(h.emailRepo.createEmailWithOutbox);

        const enqueued = [];
        const outboxSvc = new OutboxService({
            outboxRepo: h.outboxRepo,
            enqueueJob: async (name, payload, opts) => {
                enqueued.push({ name, payload, opts });
            },
        });
        const service = new ContactService(
            h.emailRepo,
            { async sendContactEmail() { return { ok: true, resendEmailId: `re_${Math.random()}` }; } },
            outboxSvc,
            h.outboxRepo,
            async () => {}
        );

        const results = await Promise.all(
            Array.from({ length: 10 }, (_, idx) =>
                service.submitContact({
                    senderEmail: `user${idx}@example.com`,
                    content: `Concurrent inquiry #${idx} with confidential body text`,
                })
            )
        );

        assert.equal(results.length, 10);
        assert.equal(h.getEmails().length, 10);
        assert.equal(h.getOutbox().length, 10);
        assert.equal(enqueued.length, 10);
        assert.equal(new Set(enqueued.map((j) => j.opts.jobId)).size, 10);
        // Strictly pointer-only payloads in queue
        for (const item of enqueued) {
            assert.deepEqual(Object.keys(item.payload).sort(), ['emailId', 'outboxId']);
        }
    });

    await t.test('9. Rate limiting enforces 429 burst cap under concurrent load while keeping /ping open', async () => {
        const server = http.createServer(app);
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        const { port } = server.address();
        const base = `http://127.0.0.1:${port}`;

        try {
            await globalBurstStore.resetAll();
            await generalApiStore.resetAll();

            // Fire 35 concurrent API requests against globalBurstLimiter (30 req / 10s)
            const responses = await Promise.all(
                Array.from({ length: 35 }, () =>
                    fetch(`${base}/api/v1/contact/session`).then((r) => r.status)
                )
            );

            const okCount = responses.filter((s) => s === 200).length;
            const limitedCount = responses.filter((s) => s === 429).length;
            assert.equal(okCount, 30);
            assert.equal(limitedCount, 5);

            // Health & ping probes MUST bypass rate limiters even after triggering 429
            const pingRes = await fetch(`${base}/ping`);
            assert.equal(pingRes.status, 200);
        } finally {
            await new Promise((resolve) => server.close(resolve));
        }
    });

    await t.test('10. Graceful shutdown waits for active in-flight job before closing connections', async () => {
        const events = [];
        let activeJobFinished = false;
        let exitCode = null;

        const workerHandle = {
            async stop() {
                events.push('worker.closing');
                await new Promise((r) => setTimeout(r, 80));
                activeJobFinished = true;
                events.push('activeJob.finished');
            },
        };

        const shutdown = createWorkerShutdownHandler({
            getHandle: () => workerHandle,
            closeRedis: async () => events.push('redis.closed'),
            closeDb: async () => events.push('db.closed'),
            exit: (code) => {
                exitCode = code;
            },
        });

        await shutdown('SIGTERM');
        assert.equal(activeJobFinished, true);
        assert.equal(exitCode, 0);
        assert.deepEqual(events, [
            'worker.closing',
            'activeJob.finished',
            'redis.closed',
            'db.closed',
        ]);
    });

    await t.test('11. Delayed delivery reconciliation survives worker restart via persistent queue job', async () => {
        const h = createReliabilityHarness();
        h.emailRepo.createEmailWithOutbox = ((orig) => (data, extra) =>
            orig.call(h.emailRepo, data, { ...extra, txRunner: h.makeTxRunner() })
        )(h.emailRepo.createEmailWithOutbox);

        // Shared persistent queue map simulating Redis surviving Worker 1 -> Worker 2 restart
        const persistentQueue = new Map();
        const enqueueJob = async (name, payload, opts) => {
            persistentQueue.set(opts.jobId, { name, payload, opts });
        };

        const outboxSvc = new OutboxService({ outboxRepo: h.outboxRepo, enqueueJob });
        const worker1Service = new ContactService(
            h.emailRepo,
            { async sendContactEmail() { return { ok: true, resendEmailId: 're_restart_1', error: null }; } },
            outboxSvc,
            h.outboxRepo,
            enqueueJob
        );

        const res = await worker1Service.submitContact({
            senderEmail: 'restart@example.com',
            content: 'Testing sync survival across worker restart',
        });
        await worker1Service.processEmailJob({ emailId: res.id, attemptNumber: 1, maxAttempts: 5 });

        // Worker 1 shuts down cleanly here; delayed sync job stays persisted in Redis queue
        const persistedSyncJob = persistentQueue.get(`sync_${res.id}`);
        assert.ok(persistedSyncJob);
        assert.deepEqual(persistedSyncJob.payload, { emailId: res.id });

        // Worker 2 boots fresh after delay elapsed and processes the persisted sync job
        const worker2Service = new ContactService(
            h.emailRepo,
            {
                async fetchResendEmailLog(resendId) {
                    assert.equal(resendId, 're_restart_1');
                    return { id: resendId, lastEvent: 'delivered', createdAt: new Date() };
                },
            },
            outboxSvc,
            h.outboxRepo,
            enqueueJob
        );

        const syncRes = await worker2Service.processDeliverySyncJob({
            emailId: persistedSyncJob.payload.emailId,
            attemptNumber: 1,
            maxAttempts: 3,
        });

        assert.equal(syncRes.status, 'delivered');
        assert.ok(syncRes.deliveredAt instanceof Date);
        assert.equal(h.getEmails()[0].status, 'delivered');
    });
});
