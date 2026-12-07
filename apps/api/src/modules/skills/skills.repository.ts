import type { Pool, PoolClient } from 'pg';
import type { UserSkillItemInput } from '@skillswap/shared';

export interface SkillRow {
  id: string;
  name: string;
  slug: string;
  aliases: string[];
  category_id: string;
  category_name: string;
  category_slug: string;
}

export interface UserSkillRow {
  id: string;
  skill_id: string;
  skill_name: string;
  skill_slug: string;
  category_name: string;
  kind: 'teach' | 'learn';
  proficiency: number;
  notes: string | null;
}

export class SkillsRepository {
  constructor(private readonly pool: Pool) {}

  async listCategories() {
    const res = await this.pool.query<{ id: string; name: string; slug: string }>(
      'SELECT id, name, slug FROM skill_categories ORDER BY name ASC',
    );
    return res.rows;
  }

  async listSkills(filter: { categoryId?: string; q?: string }): Promise<SkillRow[]> {
    const conditions = ["s.status = 'active'"];
    const params: unknown[] = [];

    if (filter.categoryId) {
      params.push(filter.categoryId);
      conditions.push(`s.category_id = $${params.length}`);
    }
    if (filter.q && filter.q.trim().length > 0) {
      params.push(`%${filter.q.trim()}%`);
      conditions.push(
        `(s.name ILIKE $${params.length} OR EXISTS (SELECT 1 FROM unnest(s.aliases) a WHERE a ILIKE $${params.length}))`,
      );
    }

    const res = await this.pool.query<SkillRow>(
      `SELECT s.id, s.name, s.slug, s.aliases,
              c.id AS category_id, c.name AS category_name, c.slug AS category_slug
       FROM skills s
       JOIN skill_categories c ON c.id = s.category_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY s.name ASC
       LIMIT 200`,
      params,
    );
    return res.rows;
  }

  async getTrendingSkills(limit = 10): Promise<Array<SkillRow & { activityCount: number }>> {
    // Prefer recent 30-day additions + completed sessions; fall back to total listings when sparse
    const res = await this.pool.query<SkillRow & { activity_count: string }>(
      `SELECT s.id, s.name, s.slug, s.aliases,
              c.id AS category_id, c.name AS category_name, c.slug AS category_slug,
              (
                COUNT(DISTINCT us.id) FILTER (WHERE us.created_at > NOW() - INTERVAL '30 days')
                + COUNT(DISTINCT sess.id) FILTER (WHERE sess.status = 'completed' AND sess.ends_at > NOW() - INTERVAL '30 days')
                + (COUNT(DISTINCT us.id) * 0.1)
              )::numeric AS activity_count
       FROM skills s
       JOIN skill_categories c ON c.id = s.category_id
       LEFT JOIN user_skills us ON us.skill_id = s.id
       LEFT JOIN sessions sess ON sess.skill_id = s.id
       WHERE s.status = 'active'
       GROUP BY s.id, c.id
       ORDER BY activity_count DESC, s.name ASC
       LIMIT $1`,
      [limit],
    );

    return res.rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      aliases: r.aliases,
      category_id: r.category_id,
      category_name: r.category_name,
      category_slug: r.category_slug,
      activityCount: Math.round(Number(r.activity_count)),
    }));
  }

  async createSkillSuggestion(input: {
    name: string;
    slug: string;
    categoryId: string;
    aliases: string[];
  }): Promise<{ id: string; name: string; status: string }> {
    const res = await this.pool.query<{ id: string; name: string; status: string }>(
      `INSERT INTO skills (category_id, name, slug, aliases, status)
       VALUES ($1, $2, $3, $4, 'pending')
       RETURNING id, name, status`,
      [input.categoryId, input.name, input.slug, input.aliases],
    );
    return res.rows[0]!;
  }

  async getUserSkills(userId: string): Promise<UserSkillRow[]> {
    const res = await this.pool.query<UserSkillRow>(
      `SELECT us.id, us.skill_id, s.name AS skill_name, s.slug AS skill_slug,
              c.name AS category_name, us.kind, us.proficiency, us.notes
       FROM user_skills us
       JOIN skills s ON s.id = us.skill_id
       JOIN skill_categories c ON c.id = s.category_id
       WHERE us.user_id = $1
       ORDER BY us.kind ASC, us.proficiency DESC, s.name ASC`,
      [userId],
    );
    return res.rows;
  }

  async verifyActiveSkillIds(skillIds: string[]): Promise<Set<string>> {
    if (skillIds.length === 0) return new Set();
    const res = await this.pool.query<{ id: string }>(
      `SELECT id FROM skills WHERE id = ANY($1::uuid[]) AND status = 'active'`,
      [skillIds],
    );
    return new Set(res.rows.map((r) => r.id));
  }

  async replaceUserSkills(
    client: PoolClient,
    userId: string,
    items: UserSkillItemInput[],
  ): Promise<void> {
    await client.query('DELETE FROM user_skills WHERE user_id = $1', [userId]);
    for (const item of items) {
      await client.query(
        `INSERT INTO user_skills (user_id, skill_id, kind, proficiency, notes)
         VALUES ($1, $2, $3, $4, $5)`,
        [userId, item.skillId, item.kind, item.proficiency, item.notes ?? null],
      );
    }
  }
}
