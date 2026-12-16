import { Router } from 'express';
import { healthController } from '../controller/health.controller.js';

const router = Router();

router.get('/health', healthController.check);
router.get('/ping', healthController.ping);

export default router;
