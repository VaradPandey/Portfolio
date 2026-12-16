import test from 'node:test';
import assert from 'node:assert/strict';
import { ObjectId } from 'mongodb';

// Provide safe test env vars before importing modules that validate env
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb+srv://test:test@example.mongodb.net/portfolio';
process.env.JWT_SECRET = 'test_jwt_secret_key_for_unit_tests_32chars_min!';
process.env.RESEND_API_KEY = 're_test_dummy_key_1234567890';
process.env.CONTACT_RECIPIENT_EMAIL = 'varad0404@gmail.com';
process.env.REDIS_URL = 'redis://default:testpass@localhost:6379';

const { ContactService } = await import('../src/service/contact.service.js');

function createHarness() {
    const emailStore = new Map();
    const outboxStore = new Map();
    const syncJobs = [];

    const mockRepo = {
        async createEmailWithOutbox({ senderEmail, content, submittedAt }) {
            const emailId = new ObjectId();
            const outboxId = new ObjectId();
            const email = {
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
            const outbox = {
                _id: outboxId,
                emailId,
                status: 'pending',
                retryCount: 0,
            };
            emailStore.set(emailId.toString(), email);
            outboxStore.set(emailId.toString(), outbox);
            return { email, outbox };
        },
        async findById(id) {
            const doc = emailStore.get(String(id));
            return doc ? { ...doc } : null;
        },
        async claimForProcessing(id, { now = new Date(), staleProcessingMs = 120000 } = {}) {
            const doc = emailStore.get(String(id));
            if (!doc) return null;
            const staleThreshold = new Date(now.getTime() - staleProcessingMs);
            const eligible =
                doc.status === 'queued' ||
                doc.status === 'pending' ||
                (doc.status === 'processing' && doc.processingStartedAt <= staleThreshold);
            if (!eligible) return null;
            doc.status = 'processing';
            doc.processingStartedAt = now;
            doc.attemptCount += 1;
            return { ...doc };
        },
        async releaseForRetry(id, errorMessage, now = new Date()) {
            const doc = emailStore.get(String(id));
            if (!doc || doc.status !== 'processing') return null;
            doc.status = 'queued';
            doc.processingStartedAt = null;
            doc.errorDetails = errorMessage;
            doc.lastCheckedAt = now;
            return { ...doc };
        },
        async markSentGuarded(id, { resendEmailId, lastResendEvent = 'sent', now = new Date() }) {
            const doc = emailStore.get(String(id));
            if (!doc || doc.status === 'delivered') return null;
            doc.resendEmailId = resendEmailId;
            doc.status = 'sent';
            doc.lastResendEvent = lastResendEvent;
            doc.lastCheckedAt = now;
            doc.errorDetails = null;
            return { ...doc };
        },
        async updateDeliveryById(id, fields) {
            const doc = emailStore.get(String(id));
            if (!doc) return null;
            Object.assign(doc, fields);
            return { ...doc };
        },
        async updateDeliveryByResendId(resendId, fields) {
            for (const doc of emailStore.values()) {
                if (doc.resendEmailId === resendId) {
                    Object.assign(doc, fields);
                    return { ...doc };
                }
            }
            return null;
        },
    };

    const mockOutboxRepo = {
        async markCompletedByEmailId(emailId, now = new Date()) {
            const ob = outboxStore.get(String(emailId));
            if (!ob) return null;
            ob.status = 'completed';
            ob.completedAt = now;
            return { ...ob };
        },
        async markDeadLetterByEmailId(emailId, errorMessage, now = new Date()) {
            const ob = outboxStore.get(String(emailId));
            if (!ob) return null;
            ob.status = 'dead_letter';
            ob.lastError = errorMessage;
            ob.updatedAt = now;
            return { ...ob };
        },
    };

    const mockOutboxSvc = {
        fastPathCalls: 0,
        async fastPathDispatch(outbox) {
            this.fastPathCalls += 1;
            return { dispatched: true, outboxId: outbox._id.toString(), emailId: outbox.emailId.toString() };
        },
    };

    const mockEnqueueJob = async (name, payload, opts) => {
        syncJobs.push({ name, payload, opts });
    };

    return { emailStore, outboxStore, syncJobs, mockRepo, mockOutboxRepo, mockOutboxSvc, mockEnqueueJob };
}

test('Phase 3: Worker, Idempotency & Async ContactService Tests', async (t) => {
    await t.test('submitContact persists queued email + outbox without synchronously calling Resend', async () => {
        const h = createHarness();
        let resendCalls = 0;
        const mockMailer = {
            async sendContactEmail() {
                resendCalls += 1;
                return { ok: true, resendEmailId: 're_unused' };
            },
        };

        const service = new ContactService(h.mockRepo, mockMailer, h.mockOutboxSvc, h.mockOutboxRepo, h.mockEnqueueJob);
        const res = await service.submitContact({
            senderEmail: 'visitor@example.com',
            content: 'Hello from async queue test!',
        });

        assert.equal(res.status, 'queued');
        assert.equal(resendCalls, 0);
        assert.equal(h.mockOutboxSvc.fastPathCalls, 1);
        assert.equal(h.emailStore.get(res.id).status, 'queued');
        assert.equal(h.outboxStore.get(res.id).status, 'pending');
    });

    await t.test('processEmailJob dispatches via Resend with idempotencyKey and schedules pointer-only delayed sync', async () => {
        const h = createHarness();
        const sentArgs = [];
        const mockMailer = {
            async sendContactEmail(args) {
                sentArgs.push(args);
                return { ok: true, resendEmailId: 're_email_abc123', error: null };
            },
        };

        const service = new ContactService(h.mockRepo, mockMailer, h.mockOutboxSvc, h.mockOutboxRepo, h.mockEnqueueJob);
        const queued = await service.submitContact({
            senderEmail: 'visitor@example.com',
            content: 'Async delivery flow verification',
        });

        const jobResult = await service.processEmailJob({
            emailId: queued.id,
            attemptNumber: 1,
            maxAttempts: 5,
        });

        assert.equal(jobResult.processed, true);
        assert.equal(jobResult.status, 'sent');
        assert.equal(sentArgs.length, 1);
        assert.equal(sentArgs[0].idempotencyKey, `contact-${queued.id}`);
        assert.equal(h.emailStore.get(queued.id).status, 'sent');
        assert.equal(h.outboxStore.get(queued.id).status, 'completed');

        // Verify pointer-only payload on delayed delivery reconciliation job
        assert.equal(h.syncJobs.length, 1);
        assert.equal(h.syncJobs[0].name, 'sync-delivery-log');
        assert.deepEqual(h.syncJobs[0].payload, { emailId: queued.id });
        assert.equal(h.syncJobs[0].opts.delay, 5000);
        assert.equal(h.syncJobs[0].opts.attempts, 3);
        assert.deepEqual(h.syncJobs[0].opts.backoff, { type: 'exponential', delay: 10000 });
    });

    await t.test('processEmailJob handles Resend failures, retry releases, and dead-letter transition', async () => {
        const h = createHarness();
        const mockMailer = {
            async sendContactEmail() {
                return { ok: false, resendEmailId: null, error: 'Resend 429 rate limited' };
            },
        };

        const service = new ContactService(h.mockRepo, mockMailer, h.mockOutboxSvc, h.mockOutboxRepo, h.mockEnqueueJob);
        const queued = await service.submitContact({
            senderEmail: 'retry@example.com',
            content: 'Testing exponential backoff retry state transitions',
        });

        // Intermediate failure (attempt 1 of 5): released back to queued for exponential retry
        await assert.rejects(
            () => service.processEmailJob({ emailId: queued.id, attemptNumber: 1, maxAttempts: 5 }),
            /Resend 429 rate limited/
        );
        assert.equal(h.emailStore.get(queued.id).status, 'queued');
        assert.equal(h.outboxStore.get(queued.id).status, 'pending');

        // Exhausted retries (attempt 5 of 5): marked failed + outbox dead_letter
        await assert.rejects(
            () => service.processEmailJob({ emailId: queued.id, attemptNumber: 5, maxAttempts: 5 }),
            /Resend 429 rate limited/
        );
        assert.equal(h.emailStore.get(queued.id).status, 'failed');
        assert.equal(h.outboxStore.get(queued.id).status, 'dead_letter');
    });

    await t.test('duplicate job execution skips Resend if submission is already sent or delivered', async () => {
        const h = createHarness();
        let sendCalls = 0;
        const mockMailer = {
            async sendContactEmail() {
                sendCalls += 1;
                return { ok: true, resendEmailId: 're_once_only', error: null };
            },
        };

        const service = new ContactService(h.mockRepo, mockMailer, h.mockOutboxSvc, h.mockOutboxRepo, h.mockEnqueueJob);
        const queued = await service.submitContact({
            senderEmail: 'dup@example.com',
            content: 'Prevent duplicate Resend calls',
        });

        await service.processEmailJob({ emailId: queued.id, attemptNumber: 1, maxAttempts: 5 });
        const secondRun = await service.processEmailJob({ emailId: queued.id, attemptNumber: 1, maxAttempts: 5 });

        assert.equal(sendCalls, 1);
        assert.equal(secondRun.skipped, true);
        assert.equal(secondRun.status, 'sent');
    });

    await t.test('recovers crashed worker stale processing lock using deterministic idempotencyKey', async () => {
        const h = createHarness();
        const keysUsed = [];
        const mockMailer = {
            async sendContactEmail({ idempotencyKey }) {
                keysUsed.push(idempotencyKey);
                return { ok: true, resendEmailId: 're_recovered_77', error: null };
            },
        };

        const service = new ContactService(h.mockRepo, mockMailer, h.mockOutboxSvc, h.mockOutboxRepo, h.mockEnqueueJob);
        const queued = await service.submitContact({
            senderEmail: 'crash@example.com',
            content: 'Simulating crashed worker recovery',
        });

        // Simulate worker 1 claimed record and crashed 5 minutes ago before completing
        const doc = h.emailStore.get(queued.id);
        doc.status = 'processing';
        doc.processingStartedAt = new Date(Date.now() - 300_000);
        doc.attemptCount = 1;

        const recovered = await service.processEmailJob({ emailId: queued.id, attemptNumber: 2, maxAttempts: 5 });
        assert.equal(recovered.processed, true);
        assert.equal(h.emailStore.get(queued.id).attemptCount, 2);
        assert.equal(h.emailStore.get(queued.id).status, 'sent');
        assert.deepEqual(keysUsed, [`contact-${queued.id}`]);
    });

    await t.test('webhook arriving before worker MongoDB write cannot be regressed by sent status', async () => {
        const h = createHarness();
        const deliveryTime = '2026-12-16T09:30:00.000Z';

        const service = new ContactService(
            h.mockRepo,
            {
                async sendContactEmail() {
                    // Simulate race: webhook updates submission to 'delivered' while worker is awaiting / returning
                    const firstDoc = [...h.emailStore.values()][0];
                    firstDoc.resendEmailId = 're_race_win';
                    await service.processResendWebhook({ rawBody: '{}', headers: {} });
                    return { ok: true, resendEmailId: 're_race_win', error: null };
                },
                verifyWebhookSignature() {
                    return {
                        type: 'email.delivered',
                        created_at: deliveryTime,
                        data: { email_id: 're_race_win' },
                    };
                },
            },
            h.mockOutboxSvc,
            h.mockOutboxRepo,
            h.mockEnqueueJob
        );

        const queued = await service.submitContact({
            senderEmail: 'webhook@example.com',
            content: 'Webhook arrived before worker update',
        });

        const res = await service.processEmailJob({ emailId: queued.id, attemptNumber: 1, maxAttempts: 5 });
        const stored = h.emailStore.get(queued.id);

        assert.equal(res.status, 'delivered');
        assert.equal(stored.status, 'delivered');
        assert.equal(stored.deliveredAt.toISOString(), deliveryTime);
        assert.equal(h.outboxStore.get(queued.id).status, 'completed');
    });

    await t.test('delayed delivery reconciliation retries while sent and settles on delivered', async () => {
        const h = createHarness();
        let logFetchCount = 0;

        const mockMailer = {
            async sendContactEmail() {
                return { ok: true, resendEmailId: 're_sync_123', error: null };
            },
            async fetchResendEmailLog() {
                logFetchCount += 1;
                if (logFetchCount === 1) {
                    return { id: 're_sync_123', lastEvent: 'sent', createdAt: new Date() };
                }
                return { id: 're_sync_123', lastEvent: 'delivered', createdAt: new Date() };
            },
        };

        const service = new ContactService(h.mockRepo, mockMailer, h.mockOutboxSvc, h.mockOutboxRepo, h.mockEnqueueJob);
        const queued = await service.submitContact({
            senderEmail: 'sync@example.com',
            content: 'Testing delayed delivery log sync job',
        });
        await service.processEmailJob({ emailId: queued.id, attemptNumber: 1, maxAttempts: 5 });

        // First sync check: Resend still reports 'sent', schedules next retry
        await assert.rejects(
            () => service.processDeliverySyncJob({ emailId: queued.id, attemptNumber: 1, maxAttempts: 3 }),
            /still pending confirmation/
        );

        // Second sync check: Resend reports 'delivered'
        const done = await service.processDeliverySyncJob({ emailId: queued.id, attemptNumber: 2, maxAttempts: 3 });
        assert.equal(done.status, 'delivered');
        assert.ok(done.deliveredAt instanceof Date);
    });
});
