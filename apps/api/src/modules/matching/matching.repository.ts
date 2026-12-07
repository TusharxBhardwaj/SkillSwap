import type { Pool } from 'pg';
import type {
  AvailabilityEntry,
  MatchCandidateProfile,
  MatchScoreResult,
  UserSkillEntry,
} from './engine.js';

export class MatchingRepository {
  constructor(private readonly pool: Pool) {}

  async loadProfile(userId: string): Promise<MatchCandidateProfile | null> {
    const userRes = await this.pool.query<{
      id: string;
      display_name: string;
      institution_id: string | null;
      timezone: string;
      preferred_formats: string[];
      status: string;
      is_discoverable: boolean;
    }>(
      `SELECT u.id, p.display_name, u.institution_id, u.timezone, p.preferred_formats, u.status, p.is_discoverable
       FROM users u
       JOIN profiles p ON p.user_id = u.id
       WHERE u.id = $1
       LIMIT 1`,
      [userId],
    );
    const u = userRes.rows[0];
    if (!u || u.status !== 'active') return null;

    const [skillsRes, availRes] = await Promise.all([
      this.pool.query<{
        skill_id: string;
        skill_name: string;
        category_id: string;
        kind: 'teach' | 'learn';
        proficiency: number;
      }>(
        `SELECT us.skill_id, s.name AS skill_name, s.category_id, us.kind, us.proficiency
         FROM user_skills us
         JOIN skills s ON s.id = us.skill_id
         WHERE us.user_id = $1 AND s.status = 'active'`,
        [userId],
      ),
      this.pool.query<{ weekday: number; start_minute: number; end_minute: number }>(
        `SELECT weekday, start_minute, end_minute FROM availability_slots WHERE user_id = $1`,
        [userId],
      ),
    ]);

    const skills: UserSkillEntry[] = skillsRes.rows.map((r) => ({
      skillId: r.skill_id,
      skillName: r.skill_name,
      categoryId: r.category_id,
      kind: r.kind,
      proficiency: r.proficiency,
    }));

    const availability: AvailabilityEntry[] = availRes.rows.map((r) => ({
      weekday: r.weekday,
      startMinute: r.start_minute,
      endMinute: r.end_minute,
    }));

    return {
      userId: u.id,
      displayName: u.display_name,
      institutionId: u.institution_id,
      timezone: u.timezone,
      preferredFormats: u.preferred_formats,
      skills,
      availability,
      positiveSharedSessions: 0,
    };
  }

  /**
   * Indexed candidate retrieval via user_skills(skill_id, kind).
   * Excludes self, suspended/deleted/non-discoverable users, blocked pairs, and recently declined pairs.
   */
  async findCandidateIds(viewerId: string, limit = 100): Promise<string[]> {
    const res = await this.pool.query<{ id: string }>(
      `SELECT DISTINCT u.id
       FROM users u
       JOIN profiles p ON p.user_id = u.id
       JOIN user_skills us_cand ON us_cand.user_id = u.id
       JOIN user_skills us_view ON us_view.skill_id = us_cand.skill_id
         AND us_view.user_id = $1
         AND us_view.kind <> us_cand.kind
       WHERE u.id <> $1
         AND u.status = 'active'
         AND p.is_discoverable = true
         AND NOT EXISTS (
           SELECT 1 FROM connections c
           WHERE ((c.requester_id = $1 AND c.addressee_id = u.id)
               OR (c.requester_id = u.id AND c.addressee_id = $1))
             AND (c.status = 'blocked'
               OR (c.status = 'declined' AND c.updated_at > NOW() - INTERVAL '30 days'))
         )
       LIMIT $2`,
      [viewerId, limit],
    );
    return res.rows.map((r) => r.id);
  }

  async isPairBlockedOrHidden(viewerId: string, candidateId: string): Promise<boolean> {
    const res = await this.pool.query<{ hidden: boolean }>(
      `SELECT (
         u.status <> 'active'
         OR p.is_discoverable = false
         OR EXISTS (
           SELECT 1 FROM connections c
           WHERE c.status = 'blocked'
             AND ((c.requester_id = $1 AND c.addressee_id = $2)
               OR (c.requester_id = $2 AND c.addressee_id = $1))
         )
       ) AS hidden
       FROM users u
       JOIN profiles p ON p.user_id = u.id
       WHERE u.id = $2
       LIMIT 1`,
      [viewerId, candidateId],
    );
    if (!res.rows[0]) return true;
    return res.rows[0].hidden;
  }

  async getPositiveSharedSessionCount(userA: string, userB: string): Promise<number> {
    const res = await this.pool.query<{ cnt: string }>(
      `SELECT COUNT(DISTINCT s.id) AS cnt
       FROM sessions s
       JOIN session_participants sp1 ON sp1.session_id = s.id AND sp1.user_id = $1
       JOIN session_participants sp2 ON sp2.session_id = s.id AND sp2.user_id = $2
       WHERE s.status = 'completed'`,
      [userA, userB],
    );
    return Number(res.rows[0]?.cnt ?? 0);
  }

  async saveCachedMatchScores(
    viewerId: string,
    entries: Array<{ candidateId: string; result: MatchScoreResult }>,
  ): Promise<void> {
    await this.pool.query('DELETE FROM match_scores WHERE user_id = $1', [viewerId]);
    for (const entry of entries) {
      await this.pool.query(
        `INSERT INTO match_scores (user_id, candidate_id, score, breakdown, computed_at)
         VALUES ($1, $2, $3, $4::jsonb, NOW())
         ON CONFLICT (user_id, candidate_id) DO UPDATE
           SET score = EXCLUDED.score, breakdown = EXCLUDED.breakdown, computed_at = NOW()`,
        [viewerId, entry.candidateId, entry.result.score, JSON.stringify(entry.result)],
      );
    }
  }

  async getCachedMatches(viewerId: string): Promise<
    Array<{
      candidateId: string;
      displayName: string;
      avatarUrl: string | null;
      department: string | null;
      institutionName: string | null;
      verifiedStudent: boolean;
      preferredFormats: string[];
      createdAt: string;
      result: MatchScoreResult;
    }>
  > {
    const res = await this.pool.query<{
      candidate_id: string;
      display_name: string;
      avatar_url: string | null;
      department: string | null;
      institution_name: string | null;
      verified_student: boolean;
      preferred_formats: string[];
      user_created_at: Date;
      breakdown: MatchScoreResult;
    }>(
      `SELECT m.candidate_id, p.display_name, p.avatar_url, p.department,
              i.name AS institution_name,
              (u.email_verified_at IS NOT NULL AND u.institution_id IS NOT NULL) AS verified_student,
              p.preferred_formats, u.created_at AS user_created_at, m.breakdown
       FROM match_scores m
       JOIN users u ON u.id = m.candidate_id
       JOIN profiles p ON p.user_id = u.id
       LEFT JOIN institutions i ON i.id = u.institution_id
       WHERE m.user_id = $1
         AND u.status = 'active'
         AND p.is_discoverable = true
       ORDER BY m.score DESC`,
      [viewerId],
    );

    return res.rows.map((r) => ({
      candidateId: r.candidate_id,
      displayName: r.display_name,
      avatarUrl: r.avatar_url,
      department: r.department,
      institutionName: r.institution_name,
      verifiedStudent: r.verified_student,
      preferredFormats: r.preferred_formats,
      createdAt: r.user_created_at.toISOString(),
      result: r.breakdown,
    }));
  }

  async invalidateUserCache(userId: string): Promise<void> {
    await this.pool.query(
      'DELETE FROM match_scores WHERE user_id = $1 OR candidate_id = $1',
      [userId],
    );
  }
}
