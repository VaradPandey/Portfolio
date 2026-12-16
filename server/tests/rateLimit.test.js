import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb+srv://test:test@example.mongodb.net/portfolio';
process.env.JWT_SECRET = 'test_jwt_secret_key_for_unit_tests_32chars_min!';
process.env.RESEND_API_KEY = 're_test_dummy_key_1234567890';

const { BoundedMemoryStore, isHealthCheckRequest } = await import('../src/middleware/rateLimit.middleware.js');
const { signSessionToken, verifySessionToken } = await import('../src/middleware/jwt.middleware.js');

test('RateLimit BoundedMemoryStore & health check exclusions', async (t) => {
    await t.test('excludes /health and /ping paths from rate limiters', () => {
        assert.equal(isHealthCheckRequest({ path: '/health' }), true);
        assert.equal(isHealthCheckRequest({ path: '/ping' }), true);
        assert.equal(isHealthCheckRequest({ path: '/api/v1/health' }), true);
        assert.equal(isHealthCheckRequest({ path: '/api/v1/ping' }), true);
        assert.equal(isHealthCheckRequest({ path: '/api/v1/contact' }), false);
    });

    await t.test('evicts expired records and respects maxEntries cap', async () => {
        const store = new BoundedMemoryStore({ prefix: 't:', cleanupIntervalMs: 60_000, maxEntries: 3 });
        store.init({ windowMs: 20 });

        await store.increment('ip1');
        await store.increment('ip2');
        await store.increment('ip3');
        await store.increment('ip4');

        assert.equal(store.hits.size, 3);

        await new Promise((r) => setTimeout(r, 35));
        store.purgeExpired();
        assert.equal(store.hits.size, 0);
        store.shutdown();
    });

    await t.test('signs and verifies JWT session tokens cleanly', () => {
        const token = signSessionToken({ sessionId: 'sess-1', submissionIds: ['id-1'] });
        const decoded = verifySessionToken(token);
        assert.equal(decoded.sessionId, 'sess-1');
        assert.deepEqual(decoded.submissionIds, ['id-1']);
    });
});
