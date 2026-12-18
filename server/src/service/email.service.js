import { resendClient } from '../config/resend.js';
import { env } from '../config/env.js';

function escapeHtml(input = '') {
    return String(input)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function stripHeaderControlChars(input = '') {
    return String(input).replace(/[\r\n\x00-\x1f\x7f]/g, '').trim();
}

export class EmailService {
    constructor(client = resendClient) {
        this.client = client;
    }

    /**
     * Dispatches a contact email via Resend to the configured portfolio recipient (varad0404@gmail.com).
     * Passes Resend idempotencyKey when supplied to prevent duplicate sends across retries.
     */
    async sendContactEmail({ senderEmail, content, submittedAt, idempotencyKey = null }) {
        const cleanSenderEmail = stripHeaderControlChars(senderEmail);
        const safeSender = escapeHtml(cleanSenderEmail);
        const safeContent = escapeHtml(content).replace(/\r?\n/g, '<br />');
        const timestampIso = (submittedAt instanceof Date ? submittedAt : new Date()).toISOString();

        const html = `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background: #17132c; color: #f7ebc9; padding: 24px; border-radius: 12px; border: 1px solid #504364;">
                <h2 style="margin: 0 0 12px; color: #ffd76f;">✦ New Portfolio Message</h2>
                <p style="margin: 0 0 8px; color: #c1b8d1; font-size: 14px;">
                    <strong style="color: #f7ebc9;">From:</strong> ${safeSender}
                </p>
                <p style="margin: 0 0 16px; color: #c1b8d1; font-size: 12px;">
                    <strong style="color: #f7ebc9;">Submitted At:</strong> ${timestampIso}
                </p>
                <div style="background: #231d3c; border: 1px solid #504364; border-radius: 8px; padding: 16px; color: #f7ebc9; line-height: 1.6; font-size: 15px;">
                    ${safeContent}
                </div>
            </div>
        `.trim();

        const text = [
            'New Portfolio Message',
            `From: ${cleanSenderEmail}`,
            `Submitted At: ${timestampIso}`,
            '',
            content,
        ].join('\n');

        const payload = {
            from: env.RESEND_FROM_EMAIL,
            to: env.CONTACT_RECIPIENT_EMAIL,
            replyTo: cleanSenderEmail,
            subject: `Portfolio Inquiry from ${cleanSenderEmail}`,
            html,
            text,
        };

        const requestOptions = idempotencyKey
            ? { idempotencyKey: String(idempotencyKey).slice(0, 256) }
            : undefined;

        const { data, error } = requestOptions
            ? await this.client.emails.send(payload, requestOptions)
            : await this.client.emails.send(payload);

        if (error) {
            return {
                ok: false,
                resendEmailId: null,
                error: error.message || 'Resend rejected the email send request.',
            };
        }

        return {
            ok: true,
            resendEmailId: data?.id || null,
            error: null,
        };
    }

    /**
     * Queries Resend's email retrieval endpoint for live delivery status logs (last_event).
     */
    async fetchResendEmailLog(resendEmailId) {
        if (!resendEmailId) return null;
        const { data, error } = await this.client.emails.get(resendEmailId);
        if (error || !data) {
            return null;
        }
        return {
            id: data.id,
            lastEvent: data.last_event || null,
            createdAt: data.created_at ? new Date(data.created_at) : null,
        };
    }

    /**
     * Lists recent Resend sent email logs.
     */
    async listResendEmailLogs() {
        const { data, error } = await this.client.emails.list();
        if (error || !data) {
            return [];
        }
        return Array.isArray(data.data) ? data.data : Array.isArray(data) ? data : [];
    }

    /**
     * Verifies a signed Resend webhook payload using raw request body and Svix headers.
     */
    verifyWebhookSignature({ payload, headers }) {
        if (!env.RESEND_WEBHOOK_SECRET) {
            throw new Error('RESEND_WEBHOOK_SECRET is not configured');
        }
        return this.client.webhooks.verify({
            payload,
            headers,
            webhookSecret: env.RESEND_WEBHOOK_SECRET,
        });
    }
}

export const emailService = new EmailService();
