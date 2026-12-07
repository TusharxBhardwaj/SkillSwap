import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { AuthUser, LoginInput, RegisterInput } from '@skillswap/shared';
import type { AppEnv } from '../../config/env.js';
import { withTransaction } from '../../db/tx.js';
import type { EmailSender } from '../../lib/email.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../middleware/errorHandler.js';
import { AuthRepository, type UserRow } from './auth.repository.js';
import {
  evaluatePasswordStrength,
  generateOpaqueToken,
  hashPassword,
  hashToken,
  signAccessToken,
  verifyPassword,
} from './crypto.js';

const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;

export function toAuthUser(row: UserRow): AuthUser {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    status: row.status,
    emailVerified: Boolean(row.email_verified_at),
    verifiedStudent: Boolean(row.email_verified_at && row.institution_id),
    institutionName: row.institution_name,
    timezone: row.timezone,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    profileCompletion: row.profile_completion,
  };
}

export class AuthService {
  private readonly repo: AuthRepository;

  constructor(
    private readonly pool: Pool,
    private readonly env: AppEnv,
    private readonly emailSender: EmailSender,
  ) {
    this.repo = new AuthRepository(pool);
  }

  async register(input: RegisterInput): Promise<{ user: AuthUser; verificationSent: boolean }> {
    const strength = evaluatePasswordStrength(input.password);
    if (!strength.meetsPolicy) {
      throw new ValidationError('Password does not meet strength requirements', {
        feedback: strength.feedback,
      });
    }

    const existing = await this.repo.findUserByEmail(input.email);
    if (existing) {
      throw new ConflictError('EMAIL_IN_USE', 'An account with this email already exists');
    }

    const domain = input.email.split('@')[1]?.toLowerCase() ?? '';
    const institution = domain ? await this.repo.findInstitutionByEmailDomain(domain) : null;
    const passwordHash = await hashPassword(input.password);
    const rawVerifyToken = generateOpaqueToken();
    const tokenHash = hashToken(rawVerifyToken);

    const userId = await withTransaction(this.pool, async (client) => {
      const id = await this.repo.createUserWithProfile(client, {
        email: input.email,
        passwordHash,
        institutionId: institution?.id ?? null,
        timezone: input.timezone,
        displayName: input.displayName,
      });
      await this.repo.insertEmailToken(client, {
        userId: id,
        purpose: 'verify',
        tokenHash,
        expiresAt: new Date(Date.now() + VERIFY_TTL_MS),
      });
      return id;
    });

    const verifyUrl = `${this.env.APP_URL}/verify-email?token=${rawVerifyToken}`;
    let verificationSent = true;
    try {
      await this.emailSender.sendVerificationEmail(input.email, input.displayName, verifyUrl);
    } catch {
      verificationSent = false;
    }

    const created = await this.repo.findUserById(userId);
    if (!created) throw new Error('Created user could not be loaded');

    return { user: toAuthUser(created), verificationSent };
  }

  async login(
    input: LoginInput,
  ): Promise<{ accessToken: string; refreshToken: string; user: AuthUser }> {
    const row = await this.repo.findUserByEmail(input.email);
    if (!row || !row.password_hash) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const valid = await verifyPassword(row.password_hash, input.password);
    if (!valid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (row.status === 'suspended') {
      throw new ForbiddenError('Your account has been suspended');
    }
    if (row.status === 'deleted') {
      throw new UnauthorizedError('Invalid email or password');
    }

    const familyId = randomUUID();
    const rawRefresh = generateOpaqueToken();
    await this.repo.insertRefreshToken(this.pool, {
      userId: row.id,
      tokenHash: hashToken(rawRefresh),
      familyId,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    });

    const accessToken = signAccessToken(
      { sub: row.id, role: row.role, email: row.email },
      this.env.JWT_ACCESS_SECRET,
    );

    return { accessToken, refreshToken: rawRefresh, user: toAuthUser(row) };
  }

  async refresh(
    rawRefreshToken: string | undefined,
  ): Promise<{ accessToken: string; refreshToken: string; user: AuthUser }> {
    if (!rawRefreshToken) {
      throw new UnauthorizedError('Missing refresh token');
    }

    const tokenHash = hashToken(rawRefreshToken);
    const existing = await this.repo.findRefreshTokenByHash(tokenHash);
    if (!existing) {
      throw new UnauthorizedError('Invalid refresh token');
    }

    // Reuse detection: if already revoked or replaced, revoke entire token family
    if (existing.revoked_at || existing.replaced_by) {
      await this.repo.revokeTokenFamily(this.pool, existing.family_id);
      throw new UnauthorizedError('Refresh token reuse detected; session revoked');
    }

    if (existing.expires_at.getTime() <= Date.now()) {
      throw new UnauthorizedError('Refresh token expired');
    }

    const user = await this.repo.findUserById(existing.user_id);
    if (!user || user.status !== 'active') {
      await this.repo.revokeTokenFamily(this.pool, existing.family_id);
      throw new UnauthorizedError('Account is not active');
    }

    const nextRawRefresh = generateOpaqueToken();
    await withTransaction(this.pool, async (client) => {
      const nextId = await this.repo.insertRefreshToken(client, {
        userId: user.id,
        tokenHash: hashToken(nextRawRefresh),
        familyId: existing.family_id,
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      });
      await this.repo.markRefreshTokenRotated(client, existing.id, nextId);
    });

    const accessToken = signAccessToken(
      { sub: user.id, role: user.role, email: user.email },
      this.env.JWT_ACCESS_SECRET,
    );

    return { accessToken, refreshToken: nextRawRefresh, user: toAuthUser(user) };
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;
    const existing = await this.repo.findRefreshTokenByHash(hashToken(rawRefreshToken));
    if (existing) {
      await this.repo.revokeTokenFamily(this.pool, existing.family_id);
    }
  }

  async verifyEmail(rawToken: string): Promise<{ verified: true }> {
    const tokenHash = hashToken(rawToken);
    const consumed = await withTransaction(this.pool, async (client) => {
      const match = await this.repo.consumeEmailToken(client, 'verify', tokenHash);
      if (!match) return null;
      await this.repo.markEmailVerified(client, match.userId);
      return match;
    });

    if (!consumed) {
      throw new ValidationError('Verification token is invalid or has expired');
    }
    return { verified: true };
  }

  async resendVerification(email: string): Promise<{ sent: true }> {
    const user = await this.repo.findUserByEmail(email);
    if (!user || user.email_verified_at || user.status !== 'active') {
      return { sent: true };
    }

    const rawToken = generateOpaqueToken();
    await this.repo.insertEmailToken(this.pool, {
      userId: user.id,
      purpose: 'verify',
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + VERIFY_TTL_MS),
    });

    const verifyUrl = `${this.env.APP_URL}/verify-email?token=${rawToken}`;
    await this.emailSender.sendVerificationEmail(user.email, user.display_name, verifyUrl).catch(() => undefined);
    return { sent: true };
  }

  async forgotPassword(email: string): Promise<{ sent: true }> {
    const user = await this.repo.findUserByEmail(email);
    if (!user || user.status !== 'active') {
      return { sent: true };
    }

    const rawToken = generateOpaqueToken();
    await this.repo.insertEmailToken(this.pool, {
      userId: user.id,
      purpose: 'reset',
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + RESET_TTL_MS),
    });

    const resetUrl = `${this.env.APP_URL}/reset-password?token=${rawToken}`;
    await this.emailSender.sendPasswordResetEmail(user.email, user.display_name, resetUrl).catch(() => undefined);
    return { sent: true };
  }

  async resetPassword(rawToken: string, newPassword: string): Promise<{ reset: true }> {
    const strength = evaluatePasswordStrength(newPassword);
    if (!strength.meetsPolicy) {
      throw new ValidationError('Password does not meet strength requirements', {
        feedback: strength.feedback,
      });
    }

    const passwordHash = await hashPassword(newPassword);
    const tokenHash = hashToken(rawToken);

    const ok = await withTransaction(this.pool, async (client) => {
      const consumed = await this.repo.consumeEmailToken(client, 'reset', tokenHash);
      if (!consumed) return false;
      await this.repo.updatePasswordHash(client, consumed.userId, passwordHash);
      await this.repo.revokeAllUserTokens(client, consumed.userId);
      return true;
    });

    if (!ok) {
      throw new ValidationError('Reset token is invalid or has expired');
    }
    return { reset: true };
  }

  async getMe(userId: string): Promise<AuthUser> {
    const row = await this.repo.findUserById(userId);
    if (!row || row.status !== 'active') {
      throw new NotFoundError('User not found');
    }
    return toAuthUser(row);
  }

  async listSessions(userId: string) {
    return this.repo.listActiveSessionFamilies(userId);
  }

  async revokeSession(userId: string, familyId: string): Promise<void> {
    const revoked = await this.repo.revokeUserSessionFamily(userId, familyId);
    if (!revoked) {
      throw new NotFoundError('Session not found');
    }
  }

  async loginWithGoogle(input: {
    subject: string;
    email: string;
    emailVerified: boolean;
    displayName: string;
    avatarUrl?: string | null;
  }): Promise<{ accessToken: string; refreshToken: string; user: AuthUser }> {
    if (!input.emailVerified) {
      throw new ForbiddenError('Google account email is not verified');
    }

    const email = input.email.trim().toLowerCase();
    let row = await this.repo.findUserByOidcIdentity('google', input.subject);

    if (row) {
      if (row.status === 'suspended') {
        throw new ForbiddenError('Your account has been suspended');
      }
      if (row.status === 'deleted') {
        throw new UnauthorizedError('Account is unavailable');
      }
      if (!row.email_verified_at) {
        await withTransaction(this.pool, async (client) => {
          await this.repo.markEmailVerified(client, row!.id);
        });
        row = (await this.repo.findUserById(row.id)) ?? row;
      }
    } else {
      const existingByEmail = await this.repo.findUserByEmail(email);
      if (existingByEmail) {
        if (existingByEmail.status === 'suspended') {
          throw new ForbiddenError('Your account has been suspended');
        }
        if (existingByEmail.status === 'deleted') {
          throw new UnauthorizedError('Account is unavailable');
        }
        await withTransaction(this.pool, async (client) => {
          await this.repo.linkOidcIdentity(client, existingByEmail.id, 'google', input.subject);
          await this.repo.markEmailVerified(client, existingByEmail.id);
        });
        row = await this.repo.findUserById(existingByEmail.id);
      } else {
        const domain = email.split('@')[1]?.toLowerCase() ?? '';
        const institution = domain ? await this.repo.findInstitutionByEmailDomain(domain) : null;
        const safeName =
          input.displayName.trim().slice(0, 80) || email.split('@')[0] || 'SkillSwap Student';

        const userId = await withTransaction(this.pool, async (client) => {
          const id = await this.repo.createUserWithProfile(client, {
            email,
            passwordHash: null,
            institutionId: institution?.id ?? null,
            timezone: 'UTC',
            displayName: safeName,
            emailVerified: true,
          });
          if (input.avatarUrl) {
            await client.query(
              `UPDATE profiles SET avatar_url = COALESCE(avatar_url, $1) WHERE user_id = $2`,
              [input.avatarUrl, id],
            );
          }
          await this.repo.linkOidcIdentity(client, id, 'google', input.subject);
          return id;
        });
        row = await this.repo.findUserById(userId);
      }
    }

    if (!row) {
      throw new Error('Google user account could not be loaded');
    }

    const familyId = randomUUID();
    const rawRefresh = generateOpaqueToken();
    await this.repo.insertRefreshToken(this.pool, {
      userId: row.id,
      tokenHash: hashToken(rawRefresh),
      familyId,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    });

    const accessToken = signAccessToken(
      { sub: row.id, role: row.role, email: row.email },
      this.env.JWT_ACCESS_SECRET,
    );

    return { accessToken, refreshToken: rawRefresh, user: toAuthUser(row) };
  }
}
