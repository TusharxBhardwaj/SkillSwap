import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';
import type { Request } from 'express';

export interface RateLimitConfig {
  windowMs: number;
  max: number;
  code?: string;
  message?: string;
}

export function createRateLimiter(config: RateLimitConfig): RateLimitRequestHandler {
  return rateLimit({
    windowMs: config.windowMs,
    max: config.max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      const requestId = (req as Request).requestId ?? 'unknown';
      res.status(429).json({
        error: {
          code: config.code ?? 'RATE_LIMITED',
          message: config.message ?? 'Too many requests, please try again later',
          requestId,
        },
      });
    },
  });
}
