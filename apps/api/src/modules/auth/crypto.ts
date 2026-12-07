import { createHash, randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@skillswap/shared';

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  email: string;
}

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export function signAccessToken(payload: AccessTokenPayload, secret: string): string {
  return jwt.sign(payload, secret, {
    algorithm: 'HS256',
    expiresIn: '15m',
  });
}

export function verifyAccessToken(token: string, secret: string): AccessTokenPayload {
  const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
  if (typeof decoded !== 'object' || decoded === null || typeof decoded.sub !== 'string') {
    throw new Error('Invalid access token payload');
  }
  return {
    sub: decoded.sub,
    role: (decoded as { role: UserRole }).role,
    email: (decoded as { email: string }).email,
  };
}

export function generateOpaqueToken(): string {
  return randomBytes(32).toString('hex');
}

export function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  meetsPolicy: boolean;
  feedback: string[];
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const feedback: string[] = [];
  let score = 0;

  if (password.length >= 10) score += 1;
  else feedback.push('Use at least 10 characters');

  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  else feedback.push('Mix uppercase and lowercase letters');

  if (/\d/.test(password)) score += 1;
  else feedback.push('Add at least one number');

  if (/[^a-zA-Z0-9]/.test(password) || password.length >= 14) score += 1;
  else feedback.push('Add a symbol or make it 14+ characters');

  const meetsPolicy = password.length >= 10 && score >= 2;
  return {
    score: Math.min(4, score) as 0 | 1 | 2 | 3 | 4,
    meetsPolicy,
    feedback,
  };
}
