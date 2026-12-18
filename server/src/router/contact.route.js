import { Router } from 'express';
import { contactController } from '../controller/contact.controller.js';
import { attachSessionToken, requireSessionToken } from '../middleware/jwt.middleware.js';
import { contactSubmitLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

// Visitor JWT session initialization / refresh
router.get('/session', attachSessionToken, contactController.getSession);

// Send contact email via Resend & store in MongoDB Atlas (portfolio.emails)
router.post('/', contactSubmitLimiter, attachSessionToken, contactController.submit);

// Check live Resend delivery status & deliveredAt for a submission in the user's JWT session
router.get('/:id/status', requireSessionToken, contactController.getStatus);

// Reconcile pending submissions with Resend email logs
router.post('/sync-logs', requireSessionToken, contactController.syncLogs);

// Resend signed webhook endpoint (raw body parsed in app.js)
router.post('/webhook', contactController.webhook);

export default router;
