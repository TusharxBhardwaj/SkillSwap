import { Router } from 'express';
import type { Pool } from 'pg';
import {
  createSessionSchema,
  rescheduleSessionSchema,
  respondSessionSchema,
  sessionActionVersionSchema,
} from '@skillswap/shared';
import { z } from 'zod';
import type { AppEnv } from '../../config/env.js';
import { createRequireAuth } from '../../middleware/auth.js';
import { idempotencyMiddleware } from '../../middleware/idempotency.js';
import { validate } from '../../middleware/validate.js';
import type { NotificationDispatcher } from '../notifications/notifier.js';
import { SessionsController } from './sessions.controller.js';
import { SessionsService } from './sessions.service.js';

const uuidParam = z.object({ id: z.string().uuid() });

export function createSessionsRouter(
  pool: Pool,
  env: AppEnv,
  notifier: NotificationDispatcher,
): Router {
  const router = Router();
  const service = new SessionsService(pool, notifier);
  const controller = new SessionsController(service);
  const requireAuth = createRequireAuth(env);
  const idempotency = idempotencyMiddleware(pool);

  router.post(
    '/sessions',
    requireAuth,
    idempotency,
    validate({ body: createSessionSchema }),
    controller.create,
  );
  router.get('/sessions', requireAuth, controller.list);
  router.get('/sessions/:id', requireAuth, validate({ params: uuidParam }), controller.detail);
  router.patch(
    '/sessions/:id/respond',
    requireAuth,
    validate({ params: uuidParam, body: respondSessionSchema }),
    controller.respond,
  );
  router.patch(
    '/sessions/:id/reschedule',
    requireAuth,
    validate({ params: uuidParam, body: rescheduleSessionSchema }),
    controller.reschedule,
  );
  router.patch(
    '/sessions/:id/cancel',
    requireAuth,
    validate({ params: uuidParam, body: sessionActionVersionSchema }),
    controller.cancel,
  );
  router.patch(
    '/sessions/:id/complete',
    requireAuth,
    validate({ params: uuidParam, body: sessionActionVersionSchema }),
    controller.complete,
  );
  router.get('/sessions/:id/ics', requireAuth, validate({ params: uuidParam }), controller.ics);

  return router;
}
