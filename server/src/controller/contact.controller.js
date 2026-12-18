import crypto from 'crypto';
import { z } from 'zod';
import { contactService as defaultContactService } from '../service/contact.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { signSessionToken, setJwtCookie } from '../middleware/jwt.middleware.js';

const CONTROL_CHAR_REGEX = /[\r\n\x00-\x1f\x7f]/;
const NON_PRINTABLE_BODY_CHARS_REGEX = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g;
const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const contactSubmitSchema = z.object({
    senderEmail: z
        .string({ required_error: 'Your email address is required' })
        .trim()
        .refine((val) => !CONTROL_CHAR_REGEX.test(val), 'Invalid characters in email address')
        .pipe(z.string().email('Please enter a valid email address').max(254, 'Email address is too long'))
        .transform((val) => val.toLowerCase()),
    content: z
        .string({ required_error: 'Message content is required' })
        .transform((val) => val.replace(NON_PRINTABLE_BODY_CHARS_REGEX, '').trim())
        .pipe(
            z
                .string()
                .min(5, 'Message must be at least 5 characters')
                .max(5000, 'Message cannot exceed 5000 characters')
        ),
    hp_field: z.string().optional().default(''),
});

const idParamSchema = z.object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid submission ID format'),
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
        });
    });

    getStatus = asyncHandler(async (req, res) => {
        const { id } = idParamSchema.parse(req.params);
        const allowedIds = Array.isArray(req.jwtSession?.submissionIds) ? req.jwtSession.submissionIds : [];

        if (!allowedIds.includes(id)) {
            throw ApiError.forbidden('You do not have permission to inspect this submission.');
        }

        const updated = await this.service.syncRecordWithResendLog(id, { minIntervalMs: 3000 });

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

    syncLogs = asyncHandler(async (req, res) => {
        const rawIds = Array.isArray(req.jwtSession?.submissionIds) ? req.jwtSession.submissionIds : [];
        const allowedIds = rawIds.filter((id) => typeof id === 'string' && OBJECT_ID_REGEX.test(id));

        if (allowedIds.length === 0) {
            return res.status(200).json({
                success: true,
                data: { checked: 0, updated: 0 },
            });
        }

        const summary = await this.service.syncPendingLogs({ allowedIds, minIntervalMs: 3000 });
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
