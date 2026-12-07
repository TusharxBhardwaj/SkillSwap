import { Router, type NextFunction, type Request, type Response } from 'express';
import type { Pool } from 'pg';
import { userRoleSchema } from '@skillswap/shared';
import { z } from 'zod';
import type { AppEnv } from '../../config/env.js';
import type { DbClient } from '../../db/client.js';
import { createRequireAuth } from '../../middleware/auth.js';
import { ForbiddenError } from '../../middleware/errorHandler.js';
import { validate } from '../../middleware/validate.js';
import { AdminController } from './admin.controller.js';
import { hasAdminPermission, type AdminPermission } from './admin.permissions.js';
import { AdminService } from './admin.service.js';

function requireAdminPerm(perm: AdminPermission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user || !hasAdminPermission(req.user.role, perm)) {
      next(new ForbiddenError('Admin or moderator permission required'));
      return;
    }
    next();
  };
}

const uuidParam = z.object({ id: z.string().uuid() });

export function createAdminRouter(pool: Pool, dbClient: DbClient, env: AppEnv): Router {
  const router = Router();
  const service = new AdminService(pool, dbClient);
  const controller = new AdminController(service);
  const requireAuth = createRequireAuth(env);

  router.use('/admin', requireAuth);

  router.get('/admin/users', requireAdminPerm('users:read'), controller.listUsers);
  router.patch(
    '/admin/users/:id/status',
    requireAdminPerm('users:status'),
    validate({
      params: uuidParam,
      body: z.object({ status: z.enum(['active', 'suspended']), reason: z.string().max(300).optional() }),
    }),
    controller.updateUserStatus,
  );
  router.patch(
    '/admin/users/:id/role',
    requireAdminPerm('users:role'),
    validate({
      params: uuidParam,
      body: z.object({ role: userRoleSchema, password: z.string().min(1) }),
    }),
    controller.updateUserRole,
  );

  router.get('/admin/reports', requireAdminPerm('reports:read'), controller.listReports);
  router.patch(
    '/admin/reports/:id',
    requireAdminPerm('reports:resolve'),
    validate({
      params: uuidParam,
      body: z.object({
        status: z.enum(['open', 'reviewing', 'resolved', 'dismissed']),
        notes: z.string().max(500).optional(),
      }),
    }),
    controller.resolveReport,
  );

  router.get('/admin/skills', requireAdminPerm('skills:manage'), controller.listSkills);
  router.patch(
    '/admin/skills/:id',
    requireAdminPerm('skills:manage'),
    validate({
      params: uuidParam,
      body: z.object({ status: z.enum(['active', 'rejected']) }),
    }),
    controller.updateSkill,
  );

  router.get('/admin/analytics', requireAdminPerm('analytics:read'), controller.analytics);
  router.get('/admin/activity', requireAdminPerm('activity:read'), controller.activity);
  router.get('/admin/system/health', requireAdminPerm('system:health'), controller.systemHealth);

  router.get('/admin/db/overview', requireAdminPerm('db:inspect'), controller.dbOverview);
  router.get(
    '/admin/db/tables/:name',
    requireAdminPerm('db:inspect'),
    validate({ params: z.object({ name: z.string().regex(/^[a-z_]+$/) }) }),
    controller.dbTable,
  );
  router.get('/admin/db/errors', requireAdminPerm('db:inspect'), controller.dbErrors);

  return router;
}
