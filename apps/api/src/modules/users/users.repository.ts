import type { Pool, PoolClient } from 'pg';
import type { AvailabilitySlotInput, UpdateProfileInput } from '@skillswap/shared';

export interface FullProfileRow {
  user_id: string;
  email: string;
  role: string;
  status: string;
  email_verified_at: Date | null;
  institution_name: string | null;
  timezone: string;
  display_name: string;
  avatar_url: string | null;
  department: string | null;
  academic_year: string | null;
  bio: string;
  experience_level: string | null;
  preferred_formats: string[];
  languages: string[];
  links: Record<string, string>;
  profile_completion: number;
  is_discoverable: boolean;
}

export class UsersRepository {
  constructor(private readonly pool: Pool) {}

  async getFullProfile(userId: string): Promise<FullProfileRow | null> {
    const res = await this.pool.query<FullProfileRow>(
      `SELECT u.id AS user_id, u.email, u.role, u.status, u.email_verified_at,
              i.name AS institution_name, u.timezone,
              p.display_name, p.avatar_url, p.department, p.academic_year, p.bio,
              p.experience_level, p.preferred_formats, p.languages, p.links,
              p.profile_completion, p.is_discoverable
       FROM users u
       JOIN profiles p ON p.user_id = u.id
       LEFT JOIN institutions i ON i.id = u.institution_id
       WHERE u.id = $1
       LIMIT 1`,
      [userId],
    );
    return res.rows[0] ?? null;
  }

  async getSkillAndAvailabilityCounts(
    userId: string,
  ): Promise<{ teachCount: number; learnCount: number; availCount: number }> {
    const res = await this.pool.query<{
      teach_count: string;
      learn_count: string;
      avail_count: string;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM user_skills WHERE user_id = $1 AND kind = 'teach') AS teach_count,
         (SELECT COUNT(*) FROM user_skills WHERE user_id = $1 AND kind = 'learn') AS learn_count,
         (SELECT COUNT(*) FROM availability_slots WHERE user_id = $1) AS avail_count`,
      [userId],
    );
    const row = res.rows[0];
    return {
      teachCount: Number(row?.teach_count ?? 0),
      learnCount: Number(row?.learn_count ?? 0),
      availCount: Number(row?.avail_count ?? 0),
    };
  }

  async updateProfile(
    client: PoolClient,
    userId: string,
    input: UpdateProfileInput,
    profileCompletion: number,
  ): Promise<void> {
    if (input.timezone !== undefined) {
      await client.query('UPDATE users SET timezone = $1 WHERE id = $2', [input.timezone, userId]);
    }

    await client.query(
      `UPDATE profiles SET
         display_name = COALESCE($2, display_name),
         department = CASE WHEN $3::boolean THEN $4 ELSE department END,
         academic_year = CASE WHEN $5::boolean THEN $6 ELSE academic_year END,
         bio = COALESCE($7, bio),
         experience_level = CASE WHEN $8::boolean THEN $9 ELSE experience_level END,
         preferred_formats = COALESCE($10, preferred_formats),
         languages = COALESCE($11, languages),
         links = COALESCE($12::jsonb, links),
         is_discoverable = COALESCE($13, is_discoverable),
         profile_completion = $14
       WHERE user_id = $1`,
      [
        userId,
        input.displayName ?? null,
        input.department !== undefined,
        input.department ?? null,
        input.academicYear !== undefined,
        input.academicYear ?? null,
        input.bio ?? null,
        input.experienceLevel !== undefined,
        input.experienceLevel ?? null,
        input.preferredFormats ?? null,
        input.languages ?? null,
        input.links !== undefined ? JSON.stringify(input.links) : null,
        input.isDiscoverable ?? null,
        profileCompletion,
      ],
    );
  }

  async updateAvatarUrl(
    userId: string,
    avatarUrl: string,
    profileCompletion: number,
  ): Promise<void> {
    await this.pool.query(
      `UPDATE profiles SET avatar_url = $2, profile_completion = $3 WHERE user_id = $1`,
      [userId, avatarUrl, profileCompletion],
    );
  }

  async getAvailability(userId: string): Promise<AvailabilitySlotInput[]> {
    const res = await this.pool.query<{
      weekday: number;
      start_minute: number;
      end_minute: number;
    }>(
      `SELECT weekday, start_minute, end_minute
       FROM availability_slots
       WHERE user_id = $1
       ORDER BY weekday ASC, start_minute ASC`,
      [userId],
    );
    return res.rows.map((r) => ({
      weekday: r.weekday,
      startMinute: r.start_minute,
      endMinute: r.end_minute,
    }));
  }

  async replaceAvailability(
    client: PoolClient,
    userId: string,
    slots: AvailabilitySlotInput[],
    profileCompletion: number,
  ): Promise<void> {
    await client.query('DELETE FROM availability_slots WHERE user_id = $1', [userId]);
    for (const slot of slots) {
      await client.query(
        `INSERT INTO availability_slots (user_id, weekday, start_minute, end_minute)
         VALUES ($1, $2, $3, $4)`,
        [userId, slot.weekday, slot.startMinute, slot.endMinute],
      );
    }
    await client.query('UPDATE profiles SET profile_completion = $2 WHERE user_id = $1', [
      userId,
      profileCompletion,
    ]);
  }

  async getPasswordHash(userId: string): Promise<string | null> {
    const res = await this.pool.query<{ password_hash: string | null }>(
      'SELECT password_hash FROM users WHERE id = $1 LIMIT 1',
      [userId],
    );
    return res.rows[0]?.password_hash ?? null;
  }

  async updatePassword(client: PoolClient, userId: string, passwordHash: string): Promise<void> {
    await client.query('UPDATE users SET password_hash = $2 WHERE id = $1', [userId, passwordHash]);
    await client.query(
      'UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, NOW()) WHERE user_id = $1',
      [userId],
    );
  }

  async softDeleteAndAnonymize(client: PoolClient, userId: string): Promise<void> {
    const anonEmail = `deleted-${userId}@deleted.skillswap.local`;
    await client.query(
      `UPDATE users
       SET status = 'deleted', email = $2, password_hash = NULL, email_verified_at = NULL
       WHERE id = $1`,
      [userId, anonEmail],
    );
    await client.query(
      `UPDATE profiles
       SET display_name = 'Deleted User', bio = '', avatar_url = NULL,
           department = NULL, academic_year = NULL, links = '{}'::jsonb, is_discoverable = false
       WHERE user_id = $1`,
      [userId],
    );
    await client.query('DELETE FROM availability_slots WHERE user_id = $1', [userId]);
    await client.query(
      'UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, NOW()) WHERE user_id = $1',
      [userId],
    );
  }
}
