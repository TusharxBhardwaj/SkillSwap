import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import pino from 'pino';
import { pinoHttp } from 'pino-http';
import type { HealthResponse, PingResponse, ReadinessResponse } from '@skillswap/shared';
import type { AppEnv } from './config/env.js';
import { createDbClient, type DbClient } from './db/client.js';
import { createEmailService, type EmailSender } from './lib/email.js';
import { buildOpenApiSpec } from './lib/openapi.js';
import { LocalDiskStorage, type StorageProvider } from './lib/storage.js';
import {
  AppError,
  DbUnavailableError,
  errorHandler,
  notFoundHandler,
} from './middleware/errorHandler.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { createAdminRouter } from './modules/admin/admin.routes.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createChatRouter } from './modules/chat/chat.routes.js';
import { createConnectionsRouter } from './modules/connections/connections.routes.js';
import { createDiscoveryRouter } from './modules/discovery/discovery.routes.js';
import { createGroupsRouter } from './modules/groups/groups.routes.js';
import { createMatchingRouter } from './modules/matching/matching.routes.js';
import { type NotificationDispatcher } from './modules/notifications/notifier.js';
import { createNotificationsRouter } from './modules/notifications/notifications.routes.js';
import { NotificationService } from './modules/notifications/notifications.service.js';
import { createReportsRouter } from './modules/reports/reports.routes.js';
import { createReviewsRouter } from './modules/reviews/reviews.routes.js';
import { createSearchRouter } from './modules/search/search.routes.js';
import { createSessionsRouter } from './modules/sessions/sessions.routes.js';
import { createSkillsRouter } from './modules/skills/skills.routes.js';
import { createUsersRouter } from './modules/users/users.routes.js';

export interface CreateAppOptions {
  dbClient?: DbClient;
  emailSender?: EmailSender;
  storage?: StorageProvider;
  notifier?: NotificationDispatcher;
}

export function createApp(env: AppEnv, options: CreateAppOptions = {}): Express {
  const app = express();
  const dbClient = options.dbClient ?? createDbClient(env);
  const emailSender = options.emailSender ?? createEmailService(env);
  const storage = options.storage ?? new LocalDiskStorage(env.UPLOAD_DIR);
  const notificationService = new NotificationService(dbClient.pool, emailSender);
  const notifier = options.notifier ?? notificationService;
  app.set('notificationService', notificationService);
  const logger = pino({
    level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  });

  app.disable('x-powered-by');
  app.use(requestIdMiddleware);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => (req as express.Request).requestId ?? 'unknown',
    }),
  );
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.CORS_ORIGINS.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, 'CORS_FORBIDDEN', 'Origin not allowed by CORS policy'));
      },
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  app.use(
    '/uploads',
    (_req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      next();
    },
    express.static(path.resolve(env.UPLOAD_DIR)),
  );

  if (env.NODE_ENV !== 'test') {
    app.use(
      '/api',
      createRateLimiter({
        windowMs: 60_000,
        max: 120,
        code: 'RATE_LIMITED',
        message: 'Too many API requests, please slow down',
      }),
    );
  }

  app.get('/health', (_req, res) => {
    const body: HealthResponse = {
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime() * 100) / 100,
      timestamp: new Date().toISOString(),
    };
    res.status(200).json(body);
  });

  app.get('/health/ready', async (_req, res, next) => {
    const dbStatus = await dbClient.checkConnection();
    if (!dbStatus.up) {
      next(new DbUnavailableError('Database connection check failed'));
      return;
    }
    const body: ReadinessResponse = {
      status: 'ready',
      database: 'up',
      latencyMs: dbStatus.latencyMs,
      migrationVersion: dbStatus.migrationVersion,
      timestamp: new Date().toISOString(),
    };
    res.status(200).json(body);
  });

  if (env.NODE_ENV !== 'production') {
    const openApiDoc = buildOpenApiSpec();
    app.get('/api/docs', (_req, res) => {
      res.status(200).json(openApiDoc);
    });
  }

  app.get('/api/v1/health', async (_req, res) => {
    const dbStatus = await dbClient.checkConnection();
    const googleOAuthConfigured = Boolean(
      env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REDIRECT_URI,
    );
    const status = dbStatus.up ? 'ok' : 'degraded';

    res.status(dbStatus.up ? 200 : 503).json({
      status,
      environment: env.NODE_ENV,
      database: {
        status: dbStatus.up ? 'up' : 'down',
        latencyMs: dbStatus.latencyMs,
        migrationVersion: dbStatus.migrationVersion,
      },
      auth: {
        jwtConfigured: Boolean(env.JWT_ACCESS_SECRET && env.JWT_REFRESH_SECRET),
        googleOAuthConfigured,
        googleOAuthStatus: googleOAuthConfigured ? 'configured_unverified' : 'not_configured',
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/ping', (_req, res) => {
    const body: PingResponse = {
      ok: true,
      service: 'skillswap-api',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
      environment: env.NODE_ENV,
    };
    res.status(200).json(body);
  });

  const { router: searchRouter } = createSearchRouter(dbClient.pool, env);

  app.use('/api/v1/auth', createAuthRouter(dbClient.pool, env, emailSender));
  app.use('/api/v1', createUsersRouter(dbClient.pool, env, storage));
  app.use('/api/v1', createSkillsRouter(dbClient.pool, env));
  app.use('/api/v1', searchRouter);
  app.use('/api/v1', createDiscoveryRouter(dbClient.pool, env));
  app.use('/api/v1', createMatchingRouter(dbClient.pool, env));
  app.use('/api/v1', createConnectionsRouter(dbClient.pool, env, notifier));
  app.use('/api/v1', createSessionsRouter(dbClient.pool, env, notifier));
  app.use('/api/v1', createChatRouter(dbClient.pool, env));
  app.use('/api/v1', createGroupsRouter(dbClient.pool, env, notifier));
  app.use('/api/v1', createReviewsRouter(dbClient.pool, env, notifier));
  app.use('/api/v1', createReportsRouter(dbClient.pool, env));
  app.use('/api/v1', createNotificationsRouter(notificationService, env));
  app.use('/api/v1', createAdminRouter(dbClient.pool, dbClient, env));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
