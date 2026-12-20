import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { ObjectId } from 'mongodb';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb+srv://test:test@example.mongodb.net/portfolio';
process.env.JWT_SECRET = 'test_jwt_secret_key_for_unit_tests_32chars_min!';
process.env.RESEND_API_KEY = 're_test_dummy_key_1234567890';
process.env.REDIS_URL = 'redis://default:testpass@localhost:6379';

const { default: app } = await import('../src/app.js');
const { ContactController } = await import('../src/controller/contact.controller.js');
const { ContactService } = await import('../src/service/contact.service.js');
const { EmailService } = await import('../src/service/email.service.js');
const { EmailRepository } = await import('../src/repository/email.repository.js');
const { globalBurstStore, generalApiStore, contactSubmitStore } = await import(
    '../src/middleware/rateLimit.middleware.js'
);

function createMockRes() {
    return {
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
}

test('Security Hardening: API & Email Controls', async (t) => {
    await t.test('getSession and submit set HttpOnly cookie and never expose raw JWT token in JSON body', async () => {
        const mockService = {
            async submitContact({ senderEmail, content }) {
                return {
                    id: '507f1f77bcf86cd799439099',
                    senderEmail,
                    content,
                    submittedAt: new Date('2026-12-18T10:00:00.000Z'),
                    status: 'queued',
                    deliveredAt: null,
                };
            },
        };
        const controller = new ContactController(mockService);

        const sessRes = createMockRes();
        controller.getSession({ jwtSession: null }, sessRes);
        assert.equal(sessRes.statusCode, 200);
        assert.equal('token' in sessRes.body, false);
        assert.equal(sessRes.cookies.devhut_contact_token?.opts?.httpOnly, true);

        const submitRes = createMockRes();
        await new Promise((resolve, reject) => {
            controller.submit(
                { body: { senderEmail: 'visitor@example.com', content: 'Valid message text' }, jwtSession: null },
                submitRes,
                (err) => (err ? reject(err) : resolve())
            );
            setImmediate(resolve);
        });
        assert.equal(submitRes.statusCode, 202);
        assert.equal('token' in submitRes.body, false);
        assert.equal(submitRes.cookies.devhut_contact_token?.opts?.httpOnly, true);
    });

    await t.test('syncLogs scopes strictly to caller JWT submissionIds and skips global emails.list()', async () => {
        let listCalls = 0;
        let fetchedIds = [];
        const ownedId = new ObjectId().toString();
        const otherUserId = new ObjectId().toString();

        const records = new Map([
            [
                ownedId,
                {
                    _id: new ObjectId(ownedId),
                    resendEmailId: 're_owned_1',
                    status: 'sent',
                    lastCheckedAt: null,
                    deliveredAt: null,
                },
            ],
            [
                otherUserId,
                {
                    _id: new ObjectId(otherUserId),
                    resendEmailId: 're_other_2',
                    status: 'sent',
                    lastCheckedAt: null,
                    deliveredAt: null,
                },
            ],
        ]);

        const fakeCollection = () => ({
            find(query) {
                const allowed = query?._id?.$in?.map((x) => x.toString()) || null;
                const matched = [...records.values()].filter((doc) => {
                    if (allowed && !allowed.includes(doc._id.toString())) return false;
                    return ['pending', 'sent', 'delivery_delayed'].includes(doc.status);
                });
                return {
                    sort() {
                        return {
                            limit() {
                                return {
                                    async toArray() {
                                        return matched;
                                    },
                                };
                            },
                        };
                    },
                };
            },
            async findOne(query) {
                return records.get(query._id.toString()) || null;
            },
            async findOneAndUpdate(query, update) {
                const doc = records.get(query._id.toString());
                if (!doc) return null;
                Object.assign(doc, update.$set);
                return doc;
            },
        });

        const repo = new EmailRepository(fakeCollection);
        const mailer = {
            async listResendEmailLogs() {
                listCalls += 1;
                return [];
            },
            async fetchResendEmailLog(resendId) {
                fetchedIds.push(resendId);
                return { id: resendId, lastEvent: 'delivered', createdAt: new Date() };
            },
        };
        const service = new ContactService(repo, mailer);
        const controller = new ContactController(service);

        // Empty submissionIds returns 0 without querying Resend
        const emptyRes = createMockRes();
        await new Promise((resolve, reject) => {
            controller.syncLogs({ jwtSession: { sessionId: 's1', submissionIds: [] } }, emptyRes, (err) =>
                err ? reject(err) : resolve()
            );
            setImmediate(resolve);
        });
        assert.deepEqual(emptyRes.body.data, { checked: 0, updated: 0 });
        assert.equal(listCalls, 0);
        assert.deepEqual(fetchedIds, []);

        // Non-empty submissionIds only checks owned records and never calls listResendEmailLogs()
        const scopedRes = createMockRes();
        await new Promise((resolve, reject) => {
            controller.syncLogs({ jwtSession: { sessionId: 's1', submissionIds: [ownedId] } }, scopedRes, (err) =>
                err ? reject(err) : resolve()
            );
            setImmediate(resolve);
        });
        assert.equal(listCalls, 0);
        assert.deepEqual(fetchedIds, ['re_owned_1']);
        assert.equal(scopedRes.body.data.checked, 1);
        assert.equal(scopedRes.body.data.updated, 1);
        assert.equal(records.get(otherUserId).status, 'sent');
    });

    await t.test('getStatus cooldown prevents rapid Resend emails.get() quota exhaustion', async () => {
        let fetchCount = 0;
        const id = new ObjectId().toString();
        const doc = {
            _id: new ObjectId(id),
            senderEmail: 'poll@example.com',
            resendEmailId: 're_poll_1',
            status: 'sent',
            lastResendEvent: 'sent',
            lastCheckedAt: new Date(),
            deliveredAt: null,
        };

        const mockRepo = {
            async findById() {
                return doc;
            },
            async updateDeliveryById(_id, fields) {
                Object.assign(doc, fields);
                return doc;
            },
        };
        const mockMailer = {
            async fetchResendEmailLog() {
                fetchCount += 1;
                return { id: 're_poll_1', lastEvent: 'sent', createdAt: new Date() };
            },
        };

        const service = new ContactService(mockRepo, mockMailer);
        const controller = new ContactController(service);

        const res = createMockRes();
        await new Promise((resolve, reject) => {
            controller.getStatus(
                { params: { id }, jwtSession: { sessionId: 's1', submissionIds: [id] } },
                res,
                (err) => (err ? reject(err) : resolve())
            );
            setImmediate(resolve);
        });

        assert.equal(res.statusCode, 200);
        assert.equal(fetchCount, 0);
    });

    await t.test('rejects CRLF in senderEmail and strips control characters from email payloads', async () => {
        let capturedPayload = null;
        const mailer = new EmailService({
            emails: {
                async send(payload) {
                    capturedPayload = payload;
                    return { data: { id: 're_clean_1' }, error: null };
                },
            },
        });

        await mailer.sendContactEmail({
            senderEmail: "user@example.com\r\nBcc: attacker@evil.test",
            content: 'Hello\x00World',
            submittedAt: new Date(),
        });

        assert.equal(/[\r\n]/.test(capturedPayload.replyTo), false);
        assert.equal(/[\r\n]/.test(capturedPayload.subject), false);

        const controller = new ContactController({ async submitContact() {} });
        let validationErr = null;
        await new Promise((resolve) => {
            controller.submit(
                {
                    body: {
                        senderEmail: 'user@example.com\nX-Injected: yes',
                        content: 'Testing invalid header injection',
                    },
                },
                createMockRes(),
                (err) => {
                    validationErr = err;
                    resolve();
                }
            );
        });
        assert.equal(validationErr?.name, 'ZodError');
    });

    await t.test('app rejects non-JSON Content-Type on API POST (anti-CSRF) and hides X-Powered-By', async () => {
        const server = http.createServer(app);
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        const { port } = server.address();
        const base = `http://127.0.0.1:${port}`;

        try {
            const formRes = await fetch(`${base}/api/v1/contact`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: 'senderEmail=csrf@example.com&content=cross+site+post',
            });
            assert.equal(formRes.status, 415);
            assert.equal(formRes.headers.get('x-powered-by'), null);

            const plainRes = await fetch(`${base}/api/v1/contact`, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain' },
                body: '{"senderEmail":"csrf@example.com","content":"plain post"}',
            });
            assert.equal(plainRes.status, 415);

            // Webhook route skips JSON header requirement and still rejects unsigned payloads
            const webhookRes = await fetch(`${base}/api/v1/contact/webhook`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: '{}',
            });
            assert.equal(webhookRes.status, 400);
        } finally {
            await new Promise((resolve) => server.close(resolve));
        }
    });

    await t.test('POST /api/v1/contact enforces dedicated strict limit (5 req / 15 min) independently of general API routes', async () => {
        await globalBurstStore.resetAll();
        await generalApiStore.resetAll();
        await contactSubmitStore.resetAll();

        const server = http.createServer(app);
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        const { port } = server.address();
        const base = `http://127.0.0.1:${port}`;

        try {
            const statuses = [];
            for (let i = 0; i < 6; i++) {
                // Honeypot triggers fast 400 after contactSubmitLimiter counts the attempt (no DB/Resend required)
                const res = await fetch(`${base}/api/v1/contact`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        senderEmail: 'spam@example.com',
                        content: 'Repeated submit check',
                        hp_field: 'bot',
                    }),
                });
                statuses.push(res.status);
            }

            assert.deepEqual(statuses.slice(0, 5), [400, 400, 400, 400, 400]);
            assert.equal(statuses[5], 429);

            // General API endpoint (/session) remains unaffected by contactSubmitLimiter
            const sessionRes = await fetch(`${base}/api/v1/contact/session`);
            assert.equal(sessionRes.status, 200);
        } finally {
            await globalBurstStore.resetAll();
            await generalApiStore.resetAll();
            await contactSubmitStore.resetAll();
            await new Promise((resolve) => server.close(resolve));
        }
    });

    await t.test('CORS permits varadpandey.in and www.varadpandey.in while rejecting untrusted origins', async () => {
        await globalBurstStore.resetAll();
        await generalApiStore.resetAll();

        const server = http.createServer(app);
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        const { port } = server.address();
        const base = `http://127.0.0.1:${port}`;

        try {
            for (const allowed of ['https://varadpandey.in', 'https://www.varadpandey.in']) {
                const res = await fetch(`${base}/api/v1/ping`, {
                    headers: { Origin: allowed },
                });
                assert.equal(res.status, 200);
                assert.equal(res.headers.get('access-control-allow-origin'), allowed);
                assert.equal(res.headers.get('access-control-allow-credentials'), 'true');
            }

            for (const blocked of ['https://evil.example', 'https://varadpandey.in.evil.com', 'http://varadpandey.in']) {
                const res = await fetch(`${base}/api/v1/ping`, {
                    headers: { Origin: blocked },
                });
                assert.equal(res.status, 403);
            }
        } finally {
            await globalBurstStore.resetAll();
            await generalApiStore.resetAll();
            await new Promise((resolve) => server.close(resolve));
        }
    });
});
