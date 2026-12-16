import test from 'node:test';
import assert from 'node:assert/strict';

// Provide safe test env vars before importing modules that validate env
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb+srv://test:test@example.mongodb.net/portfolio';
process.env.JWT_SECRET = 'test_jwt_secret_key_for_unit_tests_32chars_min!';
process.env.RESEND_API_KEY = 're_test_dummy_key_1234567890';
process.env.CONTACT_RECIPIENT_EMAIL = 'varad0404@gmail.com';

const { ContactService } = await import('../src/service/contact.service.js');

test('ContactService unit tests', async (t) => {
    await t.test('persists submission, sends via Resend, and stores sent state', async () => {
        const stored = new Map();
        const mockRepo = {
            async createEmailRecord(doc) {
                const _id = { toString: () => '507f1f77bcf86cd799439011' };
                const full = { _id, ...doc };
                stored.set('507f1f77bcf86cd799439011', full);
                return full;
            },
            async updateDeliveryById(id, fields) {
                const cur = stored.get(id);
                const next = { ...cur, ...fields };
                stored.set(id, next);
                return next;
            },
            async findById(id) {
                return stored.get(id) || null;
            },
        };

        const mockMailer = {
            async sendContactEmail({ senderEmail, content }) {
                assert.equal(senderEmail, 'visitor@example.com');
                assert.equal(content, 'Hello Varad, great portfolio!');
                return { ok: true, resendEmailId: 're_email_abc123', error: null };
            },
            async fetchResendEmailLog() {
                return { id: 're_email_abc123', lastEvent: 'delivered', createdAt: new Date() };
            },
        };

        const service = new ContactService(mockRepo, mockMailer);
        // Disable deferred timers in unit test
        service.scheduleLogSync = () => {};

        const result = await service.submitContact({
            senderEmail: 'visitor@example.com',
            content: 'Hello Varad, great portfolio!',
        });

        assert.equal(result.id, '507f1f77bcf86cd799439011');
        assert.equal(result.status, 'sent');
        assert.equal(result.resendEmailId, 're_email_abc123');
        assert.equal(result.deliveredAt, null);

        const synced = await service.syncRecordWithResendLog('507f1f77bcf86cd799439011');
        assert.equal(synced.status, 'delivered');
        assert.ok(synced.deliveredAt instanceof Date);
    });

    await t.test('marks submission as failed when Resend returns an error', async () => {
        const stored = new Map();
        const mockRepo = {
            async createEmailRecord(doc) {
                const _id = { toString: () => '507f1f77bcf86cd799439012' };
                const full = { _id, ...doc };
                stored.set('507f1f77bcf86cd799439012', full);
                return full;
            },
            async updateDeliveryById(id, fields) {
                const cur = stored.get(id);
                const next = { ...cur, ...fields };
                stored.set(id, next);
                return next;
            },
        };

        const mockMailer = {
            async sendContactEmail() {
                return { ok: false, resendEmailId: null, error: 'Resend API unavailable' };
            },
        };

        const service = new ContactService(mockRepo, mockMailer);

        await assert.rejects(
            () => service.submitContact({ senderEmail: 'a@b.com', content: 'Testing failure' }),
            /Email delivery failed/
        );

        assert.equal(stored.get('507f1f77bcf86cd799439012').status, 'failed');
    });

    await t.test('processes verified Resend webhook email.delivered event', async () => {
        let updatedPayload = null;
        const mockRepo = {
            async updateDeliveryByResendId(resendId, fields) {
                updatedPayload = { resendId, fields };
                return fields;
            },
        };

        const mockMailer = {
            verifyWebhookSignature() {
                return {
                    type: 'email.delivered',
                    created_at: '2026-12-16T08:00:00.000Z',
                    data: { email_id: 're_email_xyz789' },
                };
            },
        };

        const service = new ContactService(mockRepo, mockMailer);
        const out = await service.processResendWebhook({ rawBody: '{}', headers: {} });

        assert.equal(out.processed, true);
        assert.equal(out.status, 'delivered');
        assert.equal(updatedPayload.resendId, 're_email_xyz789');
        assert.equal(updatedPayload.fields.status, 'delivered');
        assert.equal(updatedPayload.fields.deliveredAt.toISOString(), '2026-12-16T08:00:00.000Z');
    });
});
