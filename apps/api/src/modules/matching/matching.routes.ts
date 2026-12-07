import { Router } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import type { AppEnv } from '../../config/env.js';
import { createRequireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { MatchingController } from './matching.controller.js';
import { MatchingService } from './matching.service.js';

const matchesQuerySchema = z.object({
  skill: z.string().trim().max(80).optional(),
  format: z.enum(['video', 'chat', 'in_person', 'async']).optional(),
  minScore: z.coerce.number().int().min(0).max(100).optional(),
  sort: z.enum(['score', 'newest']).default('score'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export function createMatchingRouter(pool: Pool, env: AppEnv): Router {
  const router = Router();
  const service = new MatchingService(pool);
  const controller = new MatchingController(service);
  const requireAuth = createRequireAuth(env);

  router.get('/matches', requireAuth, validate({ query: matchesQuerySchema }), controller.list);
  router.get(
    '/matches/:userId/explanation',
    requireAuth,
    validate({ params: z.object({ userId: z.string().uuid() }) }),
    controller.explanation,
  );

  return router;
}
