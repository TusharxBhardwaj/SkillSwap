import type { Pool } from 'pg';

export interface DiscoveryStudentCard {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  department: string | null;
  institutionName: string | null;
  verifiedStudent: boolean;
  reason: string;
}

export class DiscoveryRepository {
  constructor(private readonly pool: Pool) {}

  /**
   * Interim recommendation query (shared category / complementary skill overlap)
   * until the Phase 6 rule-based matching engine replaces this.
   */
  async getInterimRecommendedStudents(viewerUserId: string, limit = 6): Promise<DiscoveryStudentCard[]> {
    const res = await this.pool.query<{
      user_id: string;
      display_name: string;
      avatar_url: string | null;
      department: string | null;
      institution_name: string | null;
      verified_student: boolean;
      overlap_count: string;
    }>(
      `SELECT u.id AS user_id, p.display_name, p.avatar_url, p.department,
              i.name AS institution_name,
              (u.email_verified_at IS NOT NULL AND u.institution_id IS NOT NULL) AS verified_student,
              COUNT(DISTINCT us_cand.skill_id) AS overlap_count
       FROM users u
       JOIN profiles p ON p.user_id = u.id
       LEFT JOIN institutions i ON i.id = u.institution_id
       LEFT JOIN user_skills us_cand ON us_cand.user_id = u.id AND us_cand.kind = 'teach'
       LEFT JOIN user_skills us_me ON us_me.user_id = $1 AND us_me.kind = 'learn' AND us_me.skill_id = us_cand.skill_id
       WHERE u.status = 'active'
         AND p.is_discoverable = true
         AND u.id <> $1
         AND NOT EXISTS (
           SELECT 1 FROM connections c
           WHERE c.status = 'blocked'
             AND ((c.requester_id = $1 AND c.addressee_id = u.id)
               OR (c.requester_id = u.id AND c.addressee_id = $1))
         )
       GROUP BY u.id, p.user_id, i.name
       ORDER BY COUNT(DISTINCT us_me.skill_id) DESC, p.profile_completion DESC, u.created_at DESC
       LIMIT $2`,
      [viewerUserId, limit],
    );

    return res.rows.map((r) => ({
      userId: r.user_id,
      displayName: r.display_name,
      avatarUrl: r.avatar_url,
      department: r.department,
      institutionName: r.institution_name,
      verifiedStudent: r.verified_student,
      reason:
        Number(r.overlap_count) > 0
          ? 'Teaches skills in your areas of interest'
          : 'Active peer learner',
    }));
  }

  async getPopularCategories(limit = 8) {
    const res = await this.pool.query<{
      id: string;
      name: string;
      slug: string;
      skill_count: string;
    }>(
      `SELECT c.id, c.name, c.slug, COUNT(s.id) AS skill_count
       FROM skill_categories c
       LEFT JOIN skills s ON s.category_id = c.id AND s.status = 'active'
       GROUP BY c.id
       ORDER BY skill_count DESC, c.name ASC
       LIMIT $1`,
      [limit],
    );
    return res.rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      skillCount: Number(r.skill_count),
    }));
  }

  async getRecentlyJoined(viewerUserId: string, limit = 6): Promise<DiscoveryStudentCard[]> {
    const res = await this.pool.query<{
      user_id: string;
      display_name: string;
      avatar_url: string | null;
      department: string | null;
      institution_name: string | null;
      verified_student: boolean;
    }>(
      `SELECT u.id AS user_id, p.display_name, p.avatar_url, p.department,
              i.name AS institution_name,
              (u.email_verified_at IS NOT NULL AND u.institution_id IS NOT NULL) AS verified_student
       FROM users u
       JOIN profiles p ON p.user_id = u.id
       LEFT JOIN institutions i ON i.id = u.institution_id
       WHERE u.status = 'active'
         AND p.is_discoverable = true
         AND u.id <> $1
         AND NOT EXISTS (
           SELECT 1 FROM connections c
           WHERE c.status = 'blocked'
             AND ((c.requester_id = $1 AND c.addressee_id = u.id)
               OR (c.requester_id = u.id AND c.addressee_id = $1))
         )
       ORDER BY u.created_at DESC
       LIMIT $2`,
      [viewerUserId, limit],
    );

    return res.rows.map((r) => ({
      userId: r.user_id,
      displayName: r.display_name,
      avatarUrl: r.avatar_url,
      department: r.department,
      institutionName: r.institution_name,
      verifiedStudent: r.verified_student,
      reason: 'Recently joined SkillSwap',
    }));
  }

  async getAvailablePartners(viewerUserId: string, limit = 6): Promise<DiscoveryStudentCard[]> {
    const res = await this.pool.query<{
      user_id: string;
      display_name: string;
      avatar_url: string | null;
      department: string | null;
      institution_name: string | null;
      verified_student: boolean;
    }>(
      `SELECT DISTINCT u.id AS user_id, p.display_name, p.avatar_url, p.department,
              i.name AS institution_name,
              (u.email_verified_at IS NOT NULL AND u.institution_id IS NOT NULL) AS verified_student
       FROM users u
       JOIN profiles p ON p.user_id = u.id
       LEFT JOIN institutions i ON i.id = u.institution_id
       JOIN availability_slots a ON a.user_id = u.id
       WHERE u.status = 'active'
         AND p.is_discoverable = true
         AND u.id <> $1
         AND NOT EXISTS (
           SELECT 1 FROM connections c
           WHERE c.status = 'blocked'
             AND ((c.requester_id = $1 AND c.addressee_id = u.id)
               OR (c.requester_id = u.id AND c.addressee_id = $1))
         )
       LIMIT $2`,
      [viewerUserId, limit],
    );

    return res.rows.map((r) => ({
      userId: r.user_id,
      displayName: r.display_name,
      avatarUrl: r.avatar_url,
      department: r.department,
      institutionName: r.institution_name,
      verifiedStudent: r.verified_student,
      reason: 'Has weekly availability listed',
    }));
  }
}
