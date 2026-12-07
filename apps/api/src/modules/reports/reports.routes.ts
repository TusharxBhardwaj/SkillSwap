import { Router } from 'express';
import type { Pool } from 'pg';
import { createReportSchema } from '@skillswap/shared';
import type { AppEnv } from '../../config/env.js';
import { createRequireAuth } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';

export function createReportsRouter(pool: Pool, env: AppEnv): Router {
  const router = Router();
  const requireAuth = createRequireAuth(env);

  const reportLimiter =
    env.NODE_ENV === 'test'
      ? (_req: unknown, _res: unknown, next: () => void) => next()
      : createRateLimiter({
          windowMs: 60 * 60 * 1000,
          max: 15,
          code: 'REPORT_RATE_LIMITED',
          message: 'Too many reports submitted, please try again later',
        });

  router.post(
    '/reports',
    requireAuth,
    reportLimiter,
    validate({ body: createReportSchema }),
    async (req, res, next) => {
      try {
        const result = await pool.query<{ id: string; status: string; created_at: Date }>(
          `INSERT INTO reports (reporter_id, target_type, target_id, reason, details)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id, status, created_at`,
          [
            req.user!.id,
            req.body.targetType,
            req.body.targetId,
            req.body.reason,
            req.body.details ?? '',
          ],
        );
        res.status(201).json({ report: result.rows[0] });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
