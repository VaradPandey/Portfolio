import crypto from 'crypto';
import { z } from 'zod';
import { contactService as defaultContactService } from '../service/contact.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { signSessionToken, setJwtCookie } from '../middleware/jwt.middleware.js';

const contactSubmitSchema = z.object({
    senderEmail: z
        .string({ required_error: 'Your email address is required' })
        .trim()
        .email('Please enter a valid email address')
        .max(254, 'Email address is too long')
        .transform((val) => val.toLowerCase()),
    content: z
        .string({ required_error: 'Message content is required' })
        .trim()
        .min(5, 'Message must be at least 5 characters')
        .max(5000, 'Message cannot exceed 5000 characters'),
    hp_field: z.string().optional().default(''),
});

const idParamSchema = z.object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid submission ID format'),
});

/**
 * ContactController
 *
 * Handles request validation, payload transformation, and HTTP-only JWT cookie management only.
 * Delegates all business logic to contactService.
 */
export class ContactController {
    constructor(service = defaultContactService) {
        this.service = service;
    }

    getSession = (req, res) => {
        const existing = req.jwtSession;
        const sessionId = existing?.sessionId || crypto.randomUUID();
        const submissionIds = Array.isArray(existing?.submissionIds) ? existing.submissionIds : [];

        const token = signSessionToken({ sessionId, submissionIds });
        setJwtCookie(res, token);

        res.status(200).json({
            success: true,
            sessionId,
            token,
        });
    };

    submit = asyncHandler(async (req, res) => {
        const parsed = contactSubmitSchema.parse(req.body);

        // Silent honeypot check for automated bots
        if (parsed.hp_field && parsed.hp_field.length > 0) {
            throw ApiError.badRequest('Submission rejected.');
        }

        const result = await this.service.submitContact({
            senderEmail: parsed.senderEmail,
            content: parsed.content,
        });

        // Issue or update signed HTTP-only JWT cookie tracking visitor submission IDs
        const sessionId = req.jwtSession?.sessionId || crypto.randomUUID();
        const prevIds = Array.isArray(req.jwtSession?.submissionIds) ? req.jwtSession.submissionIds : [];
        const submissionIds = [...prevIds.slice(-9), result.id];

        const token = signSessionToken({ sessionId, submissionIds });
        setJwtCookie(res, token);

        res.status(202).json({
            success: true,
            message: 'Your message has been queued for delivery.',
            data: {
                id: result.id,
                senderEmail: result.senderEmail,
                submittedAt: result.submittedAt,
                status: result.status,
                deliveredAt: result.deliveredAt,
            },
            token,
        });
    });

    getStatus = asyncHandler(async (req, res) => {
        const { id } = idParamSchema.parse(req.params);
        const allowedIds = Array.isArray(req.jwtSession?.submissionIds) ? req.jwtSession.submissionIds : [];

        if (!allowedIds.includes(id)) {
            throw ApiError.forbidden('You do not have permission to inspect this submission.');
        }

        const updated = await this.service.syncRecordWithResendLog(id);

        res.status(200).json({
            success: true,
            data: {
                id: updated._id.toString(),
                senderEmail: updated.senderEmail,
                submittedAt: updated.submittedAt,
                status: updated.status,
                deliveredAt: updated.deliveredAt,
                lastResendEvent: updated.lastResendEvent,
            },
        });
    });

    syncLogs = asyncHandler(async (_req, res) => {
        const summary = await this.service.syncPendingLogs();
        res.status(200).json({
            success: true,
            data: summary,
        });
    });

    webhook = asyncHandler(async (req, res) => {
        const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body || '');
        const headers = {
            id: req.headers['svix-id'],
            timestamp: req.headers['svix-timestamp'],
            signature: req.headers['svix-signature'],
        };

        if (!headers.id || !headers.timestamp || !headers.signature) {
            throw ApiError.badRequest('Missing Resend webhook signature headers.');
        }

        const result = await this.service.processResendWebhook({ rawBody, headers });
        res.status(200).json({
            success: true,
            ...result,
        });
    });
}

export const contactController = new ContactController();
