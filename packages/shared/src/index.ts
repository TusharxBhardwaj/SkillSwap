import { z } from 'zod';

export * from './auth.js';
export * from './users.js';
export * from './skills.js';
export * from './search.js';
export * from './connections.js';
export * from './sessions.js';
export * from './chat.js';
export * from './groups.js';
export * from './reviews.js';
export * from './notifications.js';

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
    details: z.record(z.unknown()).optional(),
    requestId: z.string().min(1),
  }),
});

export type ApiErrorResponse = z.infer<typeof apiErrorSchema>;

export const pingResponseSchema = z.object({
  ok: z.literal(true),
  service: z.literal('skillswap-api'),
  version: z.string().min(1),
  timestamp: z.string().datetime(),
  environment: z.enum(['development', 'test', 'production']),
});

export type PingResponse = z.infer<typeof pingResponseSchema>;

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  uptimeSeconds: z.number().nonnegative(),
  timestamp: z.string().datetime(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const readinessResponseSchema = z.object({
  status: z.enum(['ready', 'unavailable']),
  database: z.enum(['up', 'down']),
  latencyMs: z.number().nonnegative().nullable(),
  migrationVersion: z.string().nullable(),
  timestamp: z.string().datetime(),
});

export type ReadinessResponse = z.infer<typeof readinessResponseSchema>;
