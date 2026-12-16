import { pingDatabase } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export class HealthController {
    check = asyncHandler(async (_req, res) => {
        const dbHealthy = await pingDatabase();
        res.status(dbHealthy ? 200 : 503).json({
            success: dbHealthy,
            status: dbHealthy ? 'healthy' : 'degraded',
            uptime: Math.round(process.uptime()),
            timestamp: new Date().toISOString(),
            database: dbHealthy ? 'connected' : 'disconnected',
        });
    });

    ping = (_req, res) => {
        res.status(200).json({
            success: true,
            status: 'ok',
            timestamp: new Date().toISOString(),
        });
    };
}

export const healthController = new HealthController();
