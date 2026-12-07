import { Router } from 'express';
import multer from 'multer';
import type { Pool } from 'pg';
import {
  changePasswordSchema,
  putAvailabilitySchema,
  updateProfileSchema,
  updateSettingsSchema,
} from '@skillswap/shared';
import { z } from 'zod';
import type { AppEnv } from '../../config/env.js';
import type { StorageProvider } from '../../lib/storage.js';
import { createRequireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

export function createUsersRouter(
  pool: Pool,
  env: AppEnv,
  storage: StorageProvider,
): Router {
  const router = Router();
  const service = new UsersService(pool, storage);
  const controller = new UsersController(service);
  const requireAuth = createRequireAuth(env);

  router.get('/me/profile', requireAuth, controller.getMyProfile);
  router.patch('/me/profile', requireAuth, validate({ body: updateProfileSchema }), controller.updateMyProfile);
  router.put('/me/availability', requireAuth, validate({ body: putAvailabilitySchema }), controller.replaceAvailability);
  router.post('/me/avatar', requireAuth, upload.single('avatar'), controller.uploadAvatar);
  router.patch('/me/settings', requireAuth, validate({ body: updateSettingsSchema }), controller.updateSettings);
  router.post('/me/password', requireAuth, validate({ body: changePasswordSchema }), controller.changePassword);
  router.get('/me/export', requireAuth, controller.exportMyData);
  router.delete('/me', requireAuth, controller.deleteMyAccount);

  router.get(
    '/users/:id',
    requireAuth,
    validate({ params: z.object({ id: z.string().uuid() }) }),
    controller.getPublicProfile,
  );

  return router;
}
