import type { Pool, PoolClient } from 'pg';
import type { UserRole } from '@skillswap/shared';

export interface UserRow {
  id: string;
  email: string;
  password_hash: string | null;
  role: UserRole;
  status: 'active' | 'suspended' | 'deleted';
  email_verified_at: Date | null;
  institution_id: string | null;
  institution_name: string | null;
  timezone: string;
  display_name: string;
  avatar_url: string | null;
  profile_completion: number;
}

export interface RefreshTokenRow {
  id: string;
  user_id: string;
  token_hash: string;
  family_id: string;
  expires_at: Date;
  revoked_at: Date | null;
  replaced_by: string | null;
  created_at: Date;
}

export class AuthRepository {
  constructor(private readonly pool: Pool) {}

  async findInstitutionByEmailDomain(domain: string): Promise<{ id: string; name: string } | null> {
    const res = await this.pool.query<{ id: string; name: string }>(
      `SELECT id, name FROM institutions WHERE is_active = true AND $1 = ANY(email_domains) LIMIT 1`,
      [domain.toLowerCase()],
    );
    return res.rows[0] ?? null;
  }

  async findUserByEmail(email: string): Promise<UserRow | null> {
    const res = await this.pool.query<UserRow>(
      `SELECT u.id, u.email, u.password_hash, u.role, u.status, u.email_verified_at,
              u.institution_id, i.name AS institution_name, u.timezone,
              p.display_name, p.avatar_url, p.profile_completion
       FROM users u
       JOIN profiles p ON p.user_id = u.id
       LEFT JOIN institutions i ON i.id = u.institution_id
       WHERE u.email = $1
       LIMIT 1`,
      [email],
    );
    return res.rows[0] ?? null;
  }

  async findUserById(userId: string): Promise<UserRow | null> {
    const res = await this.pool.query<UserRow>(
      `SELECT u.id, u.email, u.password_hash, u.role, u.status, u.email_verified_at,
              u.institution_id, i.name AS institution_name, u.timezone,
              p.display_name, p.avatar_url, p.profile_completion
       FROM users u
       JOIN profiles p ON p.user_id = u.id
       LEFT JOIN institutions i ON i.id = u.institution_id
       WHERE u.id = $1
       LIMIT 1`,
      [userId],
    );
    return res.rows[0] ?? null;
  }

  async createUserWithProfile(
    client: PoolClient,
    input: {
      email: string;
      passwordHash: string | null;
      institutionId: string | null;
      timezone: string;
      displayName: string;
      emailVerified?: boolean;
    },
  ): Promise<string> {
    const userRes = await client.query<{ id: string }>(
      `INSERT INTO users (email, password_hash, institution_id, timezone, email_verified_at)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [
        input.email,
        input.passwordHash,
        input.institutionId,
        input.timezone,
        input.emailVerified ? new Date() : null,
      ],
    );
    const userId = userRes.rows[0]!.id;

    await client.query(
      `INSERT INTO profiles (user_id, display_name, profile_completion)
       VALUES ($1, $2, 20)`,
      [userId, input.displayName],
    );

    return userId;
  }

  async insertEmailToken(
    db: Pool | PoolClient,
    input: { userId: string; purpose: 'verify' | 'reset'; tokenHash: string; expiresAt: Date },
  ): Promise<void> {
    await db.query(
      `INSERT INTO email_tokens (user_id, purpose, token_hash, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [input.userId, input.purpose, input.tokenHash, input.expiresAt],
    );
  }

  async consumeEmailToken(
    client: PoolClient,
    purpose: 'verify' | 'reset',
    tokenHash: string,
  ): Promise<{ userId: string } | null> {
    const res = await client.query<{ id: string; user_id: string }>(
      `UPDATE email_tokens
       SET used_at = NOW()
       WHERE token_hash = $1
         AND purpose = $2
         AND used_at IS NULL
         AND expires_at > NOW()
       RETURNING id, user_id`,
      [tokenHash, purpose],
    );
    const row = res.rows[0];
    return row ? { userId: row.user_id } : null;
  }

  async markEmailVerified(client: PoolClient, userId: string): Promise<void> {
    await client.query(
      `UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = $1`,
      [userId],
    );
  }

  async updatePasswordHash(client: PoolClient, userId: string, passwordHash: string): Promise<void> {
    await client.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [passwordHash, userId]);
  }

  async insertRefreshToken(
    db: Pool | PoolClient,
    input: { userId: string; tokenHash: string; familyId: string; expiresAt: Date },
  ): Promise<string> {
    const res = await db.query<{ id: string }>(
      `INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [input.userId, input.tokenHash, input.familyId, input.expiresAt],
    );
    return res.rows[0]!.id;
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRow | null> {
    const res = await this.pool.query<RefreshTokenRow>(
      `SELECT id, user_id, token_hash, family_id, expires_at, revoked_at, replaced_by, created_at
       FROM refresh_tokens
       WHERE token_hash = $1
       LIMIT 1`,
      [tokenHash],
    );
    return res.rows[0] ?? null;
  }

  async markRefreshTokenRotated(
    client: PoolClient,
    tokenId: string,
    replacedById: string,
  ): Promise<void> {
    await client.query(
      `UPDATE refresh_tokens SET revoked_at = NOW(), replaced_by = $2 WHERE id = $1`,
      [tokenId, replacedById],
    );
  }

  async revokeTokenFamily(db: Pool | PoolClient, familyId: string): Promise<void> {
    await db.query(
      `UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, NOW()) WHERE family_id = $1`,
      [familyId],
    );
  }

  async revokeAllUserTokens(db: Pool | PoolClient, userId: string): Promise<void> {
    await db.query(
      `UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, NOW()) WHERE user_id = $1`,
      [userId],
    );
  }

  async listActiveSessionFamilies(
    userId: string,
  ): Promise<Array<{ familyId: string; createdAt: string; expiresAt: string }>> {
    const res = await this.pool.query<{
      family_id: string;
      created_at: Date;
      expires_at: Date;
    }>(
      `SELECT DISTINCT ON (family_id) family_id, created_at, expires_at
       FROM refresh_tokens
       WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > NOW()
       ORDER BY family_id, created_at DESC`,
      [userId],
    );
    return res.rows.map((r) => ({
      familyId: r.family_id,
      createdAt: r.created_at.toISOString(),
      expiresAt: r.expires_at.toISOString(),
    }));
  }

  async revokeUserSessionFamily(userId: string, familyId: string): Promise<boolean> {
    const res = await this.pool.query(
      `UPDATE refresh_tokens
       SET revoked_at = NOW()
       WHERE user_id = $1 AND family_id = $2 AND revoked_at IS NULL`,
      [userId, familyId],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async findUserByOidcIdentity(provider: string, subject: string): Promise<UserRow | null> {
    const res = await this.pool.query<{ user_id: string }>(
      `SELECT user_id FROM auth_identities WHERE provider = $1 AND provider_subject = $2 LIMIT 1`,
      [provider, subject],
    );
    const row = res.rows[0];
    if (!row) return null;
    return this.findUserById(row.user_id);
  }

  async linkOidcIdentity(
    client: PoolClient,
    userId: string,
    provider: string,
    subject: string,
  ): Promise<void> {
    await client.query(
      `INSERT INTO auth_identities (user_id, provider, provider_subject)
       VALUES ($1, $2, $3)
       ON CONFLICT (provider, provider_subject) DO NOTHING`,
      [userId, provider, subject],
    );
  }
}
