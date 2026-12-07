import { Router } from 'express';
import type { Pool } from 'pg';
import {
  createGroupPostSchema,
  createGroupSchema,
  inviteGroupMemberSchema,
  updateGroupMemberRoleSchema,
  updateGroupSchema,
} from '@skillswap/shared';
import { z } from 'zod';
import type { AppEnv } from '../../config/env.js';
import { createRequireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { NotificationDispatcher } from '../notifications/notifier.js';
import { GroupsController } from './groups.controller.js';
import { GroupsService } from './groups.service.js';

const uuidParam = z.object({ id: z.string().uuid() });
const memberParams = z.object({ id: z.string().uuid(), userId: z.string().uuid() });

export function createGroupsRouter(
  pool: Pool,
  env: AppEnv,
  notifier: NotificationDispatcher,
): Router {
  const router = Router();
  const service = new GroupsService(pool, notifier);
  const controller = new GroupsController(service);
  const requireAuth = createRequireAuth(env);

  router.post('/groups', requireAuth, validate({ body: createGroupSchema }), controller.create);
  router.get('/groups', requireAuth, controller.list);
  router.get('/groups/:id', requireAuth, validate({ params: uuidParam }), controller.detail);
  router.patch(
    '/groups/:id',
    requireAuth,
    validate({ params: uuidParam, body: updateGroupSchema }),
    controller.update,
  );
  router.delete('/groups/:id', requireAuth, validate({ params: uuidParam }), controller.remove);

  router.post('/groups/:id/join', requireAuth, validate({ params: uuidParam }), controller.join);
  router.post('/groups/:id/leave', requireAuth, validate({ params: uuidParam }), controller.leave);
  router.post(
    '/groups/:id/invite',
    requireAuth,
    validate({ params: uuidParam, body: inviteGroupMemberSchema }),
    controller.invite,
  );
  router.post(
    '/groups/:id/members/:userId/approve',
    requireAuth,
    validate({ params: memberParams }),
    controller.approve,
  );
  router.delete(
    '/groups/:id/members/:userId',
    requireAuth,
    validate({ params: memberParams }),
    controller.removeMember,
  );
  router.patch(
    '/groups/:id/members/:userId',
    requireAuth,
    validate({ params: memberParams, body: updateGroupMemberRoleSchema }),
    controller.updateRole,
  );

  router.get('/groups/:id/posts', requireAuth, validate({ params: uuidParam }), controller.listPosts);
  router.post(
    '/groups/:id/posts',
    requireAuth,
    validate({ params: uuidParam, body: createGroupPostSchema }),
    controller.createPost,
  );

  return router;
}
