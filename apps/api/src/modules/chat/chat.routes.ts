import { Router } from 'express';
import type { Pool } from 'pg';
import { markReadSchema, messageHistoryQuerySchema } from '@skillswap/shared';
import { z } from 'zod';
import type { AppEnv } from '../../config/env.js';
import { createRequireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';

const uuidParam = z.object({ id: z.string().uuid() });

export function createChatRouter(pool: Pool, env: AppEnv): Router {
  const router = Router();
  const service = new ChatService(pool);
  const controller = new ChatController(service);
  const requireAuth = createRequireAuth(env);

  router.get('/conversations', requireAuth, controller.listConversations);
  router.get(
    '/conversations/:id/messages',
    requireAuth,
    validate({ params: uuidParam, query: messageHistoryQuerySchema }),
    controller.getMessages,
  );
  router.post(
    '/conversations/:id/read',
    requireAuth,
    validate({ params: uuidParam, body: markReadSchema }),
    controller.markRead,
  );

  return router;
}
