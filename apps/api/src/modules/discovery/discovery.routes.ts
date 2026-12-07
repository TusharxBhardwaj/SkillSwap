import { Router } from 'express';
import type { Pool } from 'pg';
import type { AppEnv } from '../../config/env.js';
import { createRequireAuth } from '../../middleware/auth.js';
import { DiscoveryController } from './discovery.controller.js';
import { DiscoveryService } from './discovery.service.js';

export function createDiscoveryRouter(pool: Pool, env: AppEnv): Router {
  const router = Router();
  const service = new DiscoveryService(pool);
  const controller = new DiscoveryController(service);
  const requireAuth = createRequireAuth(env);

  router.get('/discovery/home', requireAuth, controller.home);

  return router;
}
