import { Router } from 'express';
import type { Pool } from 'pg';
import { putMySkillsSchema, suggestSkillSchema } from '@skillswap/shared';
import type { AppEnv } from '../../config/env.js';
import { createRequireAuth } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { SkillsController } from './skills.controller.js';
import { SkillsService } from './skills.service.js';

export function createSkillsRouter(pool: Pool, env: AppEnv): Router {
  const router = Router();
  const service = new SkillsService(pool);
  const controller = new SkillsController(service);
  const requireAuth = createRequireAuth(env);

  const suggestLimiter =
    env.NODE_ENV === 'test'
      ? (_req: unknown, _res: unknown, next: () => void) => next()
      : createRateLimiter({
          windowMs: 60 * 60 * 1000,
          max: 10,
          code: 'SUGGEST_RATE_LIMITED',
          message: 'Too many skill suggestions, please try again later',
        });

  router.get('/skills/categories', controller.listCategories);
  router.get('/skills/trending', controller.trending);
  router.get('/skills', controller.listSkills);
  router.post(
    '/skills/suggestions',
    requireAuth,
    suggestLimiter,
    validate({ body: suggestSkillSchema }),
    controller.suggest,
  );

  router.get('/me/skills', requireAuth, controller.getMySkills);
  router.put('/me/skills', requireAuth, validate({ body: putMySkillsSchema }), controller.putMySkills);

  return router;
}
