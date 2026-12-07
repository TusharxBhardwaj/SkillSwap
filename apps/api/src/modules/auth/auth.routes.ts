import { Router } from 'express';
import type { Pool } from 'pg';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '@skillswap/shared';
import { z } from 'zod';
import type { AppEnv } from '../../config/env.js';
import type { EmailSender } from '../../lib/email.js';
import { createRequireAuth, requireCsrfHeader } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

export function createAuthRouter(pool: Pool, env: AppEnv, emailSender: EmailSender): Router {
  const router = Router();
  const service = new AuthService(pool, env, emailSender);
  const controller = new AuthController(service, env);
  const requireAuth = createRequireAuth(env);

  const authRateLimit =
    env.NODE_ENV === 'test'
      ? (_req: unknown, _res: unknown, next: () => void) => next()
      : createRateLimiter({
          windowMs: 15 * 60 * 1000,
          max: 20,
          code: 'AUTH_RATE_LIMITED',
          message: 'Too many authentication attempts, please try again later',
        });

  router.post('/register', authRateLimit, validate({ body: registerSchema }), controller.register);
  router.post('/login', authRateLimit, validate({ body: loginSchema }), controller.login);
  router.post('/refresh', requireCsrfHeader, controller.refresh);
  router.post('/logout', requireCsrfHeader, controller.logout);
  router.post('/verify-email', validate({ body: verifyEmailSchema }), controller.verifyEmail);
  router.post(
    '/resend-verification',
    authRateLimit,
    validate({ body: resendVerificationSchema }),
    controller.resendVerification,
  );
  router.post(
    '/forgot-password',
    authRateLimit,
    validate({ body: forgotPasswordSchema }),
    controller.forgotPassword,
  );
  router.post(
    '/reset-password',
    authRateLimit,
    validate({ body: resetPasswordSchema }),
    controller.resetPassword,
  );

  router.get('/google', controller.googleStart);
  router.get('/google/callback', controller.googleCallback);

  router.get('/me', requireAuth, controller.me);
  router.get('/sessions', requireAuth, controller.listSessions);
  router.delete(
    '/sessions/:id',
    requireAuth,
    validate({ params: z.object({ id: z.string().uuid() }) }),
    controller.revokeSession,
  );

  return router;
}
