import { pingDatabase } from '../config/database.js';
import { pingRedis } from '../config/redis.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export class HealthController {
    constructor({ checkDatabase = pingDatabase, checkRedis = pingRedis } = {}) {
        this.checkDatabase = checkDatabase;
        this.checkRedis = checkRedis;
    }

    check = asyncHandler(async (_req, res) => {
        const [dbHealthy, redisHealthy] = await Promise.all([
            this.checkDatabase().catch(() => false),
            this.checkRedis().catch(() => false),
        ]);

        const allHealthy = Boolean(dbHealthy && redisHealthy);

        res.status(allHealthy ? 200 : 503).json({
            success: allHealthy,
            status: allHealthy ? 'healthy' : 'degraded',
            uptime: Math.round(process.uptime()),
            timestamp: new Date().toISOString(),
            database: dbHealthy ? 'connected' : 'disconnected',
            redis: redisHealthy ? 'connected' : 'disconnected',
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
