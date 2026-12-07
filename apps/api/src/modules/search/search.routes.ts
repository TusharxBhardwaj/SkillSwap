import { Router } from 'express';
import type { Pool } from 'pg';
import { searchQuerySchema, suggestQuerySchema } from '@skillswap/shared';
import type { AppEnv } from '../../config/env.js';
import { createRequireAuth } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { SearchController } from './search.controller.js';
import { SearchService } from './search.service.js';

export function createSearchRouter(pool: Pool, env: AppEnv): {
  router: Router;
  searchService: SearchService;
} {
  const router = Router();
  const service = new SearchService(pool);
  const controller = new SearchController(service);
  const requireAuth = createRequireAuth(env);

  const searchLimiter =
    env.NODE_ENV === 'test'
      ? (_req: unknown, _res: unknown, next: () => void) => next()
      : createRateLimiter({
          windowMs: 60_000,
          max: 60,
          code: 'SEARCH_RATE_LIMITED',
          message: 'Too many search requests, please slow down',
        });

  router.get('/search', requireAuth, searchLimiter, validate({ query: searchQuerySchema }), controller.search);
  router.get('/search/suggest', requireAuth, searchLimiter, validate({ query: suggestQuerySchema }), controller.suggest);
  router.get('/search/history', requireAuth, controller.getHistory);
  router.delete('/search/history', requireAuth, controller.clearHistory);

  return { router, searchService: service };
}
