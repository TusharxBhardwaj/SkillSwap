import { Router } from 'express';
import type { Pool } from 'pg';
import { createReviewSchema } from '@skillswap/shared';
import { z } from 'zod';
import type { AppEnv } from '../../config/env.js';
import { createRequireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { NotificationDispatcher } from '../notifications/notifier.js';
import { ReviewsController } from './reviews.controller.js';
import { ReviewsService } from './reviews.service.js';

const uuidParam = z.object({ id: z.string().uuid() });

export function createReviewsRouter(
  pool: Pool,
  env: AppEnv,
  notifier: NotificationDispatcher,
): Router {
  const router = Router();
  const service = new ReviewsService(pool, notifier);
  const controller = new ReviewsController(service);
  const requireAuth = createRequireAuth(env);

  router.post(
    '/sessions/:id/reviews',
    requireAuth,
    validate({ params: uuidParam, body: createReviewSchema }),
    controller.submit,
  );
  router.get(
    '/users/:id/reviews',
    requireAuth,
    validate({ params: uuidParam }),
    controller.listForUser,
  );

  return router;
}
