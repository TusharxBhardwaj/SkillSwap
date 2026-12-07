import { Router } from 'express';
import type { Pool } from 'pg';
import { createConnectionSchema, respondConnectionSchema } from '@skillswap/shared';
import { z } from 'zod';
import type { AppEnv } from '../../config/env.js';
import { createRequireAuth } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import type { NotificationDispatcher } from '../notifications/notifier.js';
import { ConnectionsController } from './connections.controller.js';
import { ConnectionsService } from './connections.service.js';

export function createConnectionsRouter(
  pool: Pool,
  env: AppEnv,
  notifier: NotificationDispatcher,
): Router {
  const router = Router();
  const service = new ConnectionsService(pool, notifier);
  const controller = new ConnectionsController(service);
  const requireAuth = createRequireAuth(env);

  const reqLimiter =
    env.NODE_ENV === 'test'
      ? (_req: unknown, _res: unknown, next: () => void) => next()
      : createRateLimiter({
          windowMs: 60 * 60 * 1000,
          max: 30,
          code: 'CONNECTION_RATE_LIMITED',
          message: 'Too many connection requests, please try again later',
        });

  router.post(
    '/connections',
    requireAuth,
    reqLimiter,
    validate({ body: createConnectionSchema }),
    controller.create,
  );
  router.patch(
    '/connections/:id',
    requireAuth,
    validate({ params: z.object({ id: z.string().uuid() }), body: respondConnectionSchema }),
    controller.respond,
  );
  router.get('/connections', requireAuth, controller.list);

  router.post(
    '/blocks/:userId',
    requireAuth,
    validate({ params: z.object({ userId: z.string().uuid() }) }),
    controller.block,
  );
  router.delete(
    '/blocks/:userId',
    requireAuth,
    validate({ params: z.object({ userId: z.string().uuid() }) }),
    controller.unblock,
  );

  return router;
}
