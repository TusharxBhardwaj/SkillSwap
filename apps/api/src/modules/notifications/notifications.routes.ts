import { Router } from 'express';
import { updateNotificationPrefsSchema } from '@skillswap/shared';
import { z } from 'zod';
import type { AppEnv } from '../../config/env.js';
import { createRequireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { NotificationService } from './notifications.service.js';

export function createNotificationsRouter(
  service: NotificationService,
  env: AppEnv,
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(env);

  router.get('/notifications', requireAuth, async (req, res, next) => {
    try {
      res.status(200).json(await service.list(req.user!.id));
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/notifications/:id/read',
    requireAuth,
    validate({ params: z.object({ id: z.string().uuid() }) }),
    async (req, res, next) => {
      try {
        await service.markRead(req.user!.id, String(req.params.id));
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/notifications/read-all', requireAuth, async (req, res, next) => {
    try {
      await service.markAllRead(req.user!.id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  router.get('/notification-prefs', requireAuth, async (req, res, next) => {
    try {
      const prefs = await service.getPrefs(req.user!.id);
      res.status(200).json({ prefs });
    } catch (err) {
      next(err);
    }
  });

  router.put(
    '/notification-prefs',
    requireAuth,
    validate({ body: updateNotificationPrefsSchema }),
    async (req, res, next) => {
      try {
        const prefs = await service.updatePrefs(req.user!.id, req.body.prefs);
        res.status(200).json({ prefs });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
