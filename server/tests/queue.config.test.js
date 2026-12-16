import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb+srv://test:test@example.mongodb.net/portfolio';
process.env.JWT_SECRET = 'test_jwt_secret_key_for_unit_tests_32chars_min!';
process.env.RESEND_API_KEY = 're_test_dummy_key_1234567890';
process.env.REDIS_URL = 'redis://default:testpass@localhost:6379';

const { env } = await import('../src/config/env.js');
const { buildRedisOptions } = await import('../src/config/redis.js');
const {
    EMAIL_QUEUE_NAME,
    EMAIL_JOB_NAMES,
    DEFAULT_EMAIL_JOB_OPTIONS,
    buildEmailQueueOptions,
} = await import('../src/queue/email.queue.js');

test('Phase 1: Redis & BullMQ Queue Configuration Tests', async (t) => {
    await t.test('validates env defaults for BullMQ prefix and worker controls', () => {
        assert.equal(env.BULLMQ_PREFIX, 'devhut');
        assert.equal(env.WORKER_CONCURRENCY, 2);
        assert.equal(env.OUTBOX_POLL_INTERVAL_MS, 20000);
        assert.equal(env.ENABLE_EMBEDDED_WORKER, false);
    });

    await t.test('buildRedisOptions enforces maxRetriesPerRequest null and auto-TLS for rediss://', () => {
        const plainOpts = buildRedisOptions('redis://default:pass@example.db.redis.io:15716');
        assert.equal(plainOpts.host, 'example.db.redis.io');
        assert.equal(plainOpts.port, 15716);
        assert.equal(plainOpts.username, 'default');
        assert.equal(plainOpts.password, 'pass');
        assert.equal(plainOpts.maxRetriesPerRequest, null);
        assert.equal(plainOpts.enableReadyCheck, false);
        assert.equal(plainOpts.lazyConnect, true);
        assert.equal(plainOpts.tls, undefined);

        const tlsOpts = buildRedisOptions('rediss://default:pass@example.db.redis.io:15717');
        assert.equal(tlsOpts.host, 'example.db.redis.io');
        assert.equal(tlsOpts.port, 15717);
        assert.equal(tlsOpts.maxRetriesPerRequest, null);
        assert.deepEqual(tlsOpts.tls, {});
    });

    await t.test('buildRedisOptions rejects empty REDIS_URL', () => {
        assert.throws(() => buildRedisOptions(''), /REDIS_URL is required/);
    });

    await t.test('email queue enforces exponential backoff and 30MB-safe retention bounds', () => {
        assert.equal(EMAIL_QUEUE_NAME, 'contact-email');
        assert.equal(EMAIL_JOB_NAMES.SEND_CONTACT, 'send-contact-email');
        assert.equal(EMAIL_JOB_NAMES.SYNC_DELIVERY_LOG, 'sync-delivery-log');

        const qOpts = buildEmailQueueOptions({
            prefix: 'devhut',
            redisUrl: 'redis://default:pass@localhost:6379',
        });

        assert.equal(qOpts.prefix, 'devhut');
        assert.equal(qOpts.connection.enableOfflineQueue, false);
        assert.equal(qOpts.connection.maxRetriesPerRequest, 1);
        assert.equal(qOpts.defaultJobOptions.attempts, 5);
        assert.deepEqual(qOpts.defaultJobOptions.backoff, {
            type: 'exponential',
            delay: 2000,
        });
        assert.deepEqual(DEFAULT_EMAIL_JOB_OPTIONS.removeOnComplete, {
            age: 3600,
            count: 50,
        });
        assert.deepEqual(DEFAULT_EMAIL_JOB_OPTIONS.removeOnFail, {
            age: 86400,
            count: 100,
        });
    });
});
