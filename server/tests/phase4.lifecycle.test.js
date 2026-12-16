import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb+srv://test:test@example.mongodb.net/portfolio';
process.env.JWT_SECRET = 'test_jwt_secret_key_for_unit_tests_32chars_min!';
process.env.RESEND_API_KEY = 're_test_dummy_key_1234567890';
process.env.REDIS_URL = 'redis://default:testpass@localhost:6379';

const { ContactController } = await import('../src/controller/contact.controller.js');
const { HealthController } = await import('../src/controller/health.controller.js');
const { createApiShutdownHandler } = await import('../src/server.js');
const { createWorkerShutdownHandler } = await import('../src/worker.js');

function createMockRes() {
    const res = {
        statusCode: 200,
        body: null,
        cookies: {},
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            this.body = payload;
            return this;
        },
        cookie(name, value, opts) {
            this.cookies[name] = { value, opts };
            return this;
        },
    };
    return res;
}

test('Phase 4: Controller 202 Accepted, Health Independence & Graceful Shutdown', async (t) => {
    await t.test('ContactController.submit returns 202 queued and sets JWT ownership cookie', async () => {
        const mockService = {
            async submitContact({ senderEmail, content }) {
                return {
                    id: '507f1f77bcf86cd799439099',
                    senderEmail,
                    content,
                    submittedAt: new Date('2026-12-16T10:00:00.000Z'),
                    status: 'queued',
                    deliveredAt: null,
                };
            },
            async syncRecordWithResendLog(id) {
                return {
                    _id: { toString: () => id },
                    senderEmail: 'user@example.com',
                    submittedAt: new Date(),
                    status: 'sent',
                    deliveredAt: null,
                    lastResendEvent: 'sent',
                };
            },
        };

        const controller = new ContactController(mockService);
        const req = {
            body: { senderEmail: 'User@Example.com', content: 'Testing 202 queued flow!' },
            jwtSession: null,
        };
        const res = createMockRes();

        await new Promise((resolve, reject) => {
            controller.submit(req, res, (err) => (err ? reject(err) : resolve()));
            setImmediate(resolve);
        });

        assert.equal(res.statusCode, 202);
        assert.equal(res.body.success, true);
        assert.equal(res.body.data.status, 'queued');
        assert.match(res.body.message, /queued for delivery/i);
        assert.ok(res.cookies.devhut_contact_token?.value);
        assert.equal(res.cookies.devhut_contact_token.opts.httpOnly, true);

        // Unauthorized submission ID lookup must fail with 403
        const forbiddenReq = {
            params: { id: '507f1f77bcf86cd799439088' },
            jwtSession: { sessionId: 's1', submissionIds: ['507f1f77bcf86cd799439099'] },
        };
        let nextErr = null;
        await new Promise((resolve) => {
            controller.getStatus(forbiddenReq, createMockRes(), (err) => {
                nextErr = err;
                resolve();
            });
        });
        assert.equal(nextErr.statusCode, 403);
    });

    await t.test('HealthController.check reports MongoDB + Redis accurately and /ping stays independent', async () => {
        const healthyCtrl = new HealthController({
            checkDatabase: async () => true,
            checkRedis: async () => true,
        });
        const healthyRes = createMockRes();
        await new Promise((resolve, reject) => {
            healthyCtrl.check({}, healthyRes, (err) => (err ? reject(err) : resolve()));
            setImmediate(resolve);
        });
        assert.equal(healthyRes.statusCode, 200);
        assert.equal(healthyRes.body.status, 'healthy');
        assert.equal(healthyRes.body.database, 'connected');
        assert.equal(healthyRes.body.redis, 'connected');

        const degradedCtrl = new HealthController({
            checkDatabase: async () => true,
            checkRedis: async () => {
                throw new Error('Redis down');
            },
        });
        const degradedRes = createMockRes();
        await new Promise((resolve, reject) => {
            degradedCtrl.check({}, degradedRes, (err) => (err ? reject(err) : resolve()));
            setImmediate(resolve);
        });
        assert.equal(degradedRes.statusCode, 503);
        assert.equal(degradedRes.body.status, 'degraded');
        assert.equal(degradedRes.body.database, 'connected');
        assert.equal(degradedRes.body.redis, 'disconnected');

        // /ping must return 200 ok even if DB and Redis are down
        const pingRes = createMockRes();
        degradedCtrl.ping({}, pingRes);
        assert.equal(pingRes.statusCode, 200);
        assert.equal(pingRes.body.status, 'ok');
    });

    await t.test('API and Worker graceful shutdown close HTTP, embedded worker, queues, Redis, and DB', async () => {
        const callOrder = [];
        let exitCode = null;

        const apiShutdown = createApiShutdownHandler({
            server: {
                listening: true,
                close(cb) {
                    callOrder.push('http.close');
                    cb();
                },
            },
            getEmbeddedWorker: () => ({
                async stop() {
                    callOrder.push('embeddedWorker.stop');
                },
            }),
            closeQueue: async () => callOrder.push('queue.close'),
            closeRedis: async () => callOrder.push('redis.quit'),
            closeDb: async () => callOrder.push('db.close'),
            shutdownRateLimiters: () => callOrder.push('rateLimit.shutdown'),
            exit: (code) => {
                exitCode = code;
            },
        });

        await apiShutdown('SIGTERM');
        await apiShutdown('SIGINT'); // Duplicate signal should be ignored

        assert.equal(exitCode, 0);
        assert.deepEqual(callOrder, [
            'rateLimit.shutdown',
            'http.close',
            'embeddedWorker.stop',
            'queue.close',
            'redis.quit',
            'db.close',
        ]);

        const workerCalls = [];
        let workerExit = null;
        const workerShutdown = createWorkerShutdownHandler({
            getHandle: () => ({
                async stop() {
                    workerCalls.push('worker.stop');
                },
            }),
            closeRedis: async () => workerCalls.push('redis.quit'),
            closeDb: async () => workerCalls.push('db.close'),
            exit: (code) => {
                workerExit = code;
            },
        });

        await workerShutdown('SIGTERM');
        assert.equal(workerExit, 0);
        assert.deepEqual(workerCalls, ['worker.stop', 'redis.quit', 'db.close']);
    });
});
