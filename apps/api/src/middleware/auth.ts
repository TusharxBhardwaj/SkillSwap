import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '@skillswap/shared';
import type { AppEnv } from '../config/env.js';
import { verifyAccessToken } from '../modules/auth/crypto.js';
import { ForbiddenError, UnauthorizedError } from './errorHandler.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthenticatedUser;
  }
}

export function createRequireAuth(env: AppEnv) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const authHeader = req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new UnauthorizedError('Missing or invalid Authorization header'));
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    try {
      const payload = verifyAccessToken(token, env.JWT_ACCESS_SECRET);
      req.user = {
        id: payload.sub,
        email: payload.email,
        role: payload.role,
      };
      next();
    } catch {
      next(new UnauthorizedError('Invalid or expired access token'));
    }
  };
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new ForbiddenError('Insufficient permissions'));
      return;
    }
    next();
  };
}

export function requireCsrfHeader(req: Request, _res: Response, next: NextFunction): void {
  const xRequestedWith = req.header('x-requested-with');
  if (!xRequestedWith) {
    next(new ForbiddenError('Missing CSRF protection header'));
    return;
  }
  next();
}
