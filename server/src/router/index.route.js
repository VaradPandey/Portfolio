import { Router } from 'express';
import healthRoutes from './health.route.js';
import contactRoutes from './contact.route.js';

const router = Router();

router.use('/', healthRoutes);
router.use('/contact', contactRoutes);

export default router;
