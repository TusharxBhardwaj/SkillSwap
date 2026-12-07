import type { Pool } from 'pg';
import type { SearchQueryInput } from '@skillswap/shared';
import type { SearchResultItem } from './search.registry.js';

export class SearchRepository {
  constructor(private readonly pool: Pool) {}

  async searchSkills(query: SearchQueryInput): Promise<SearchResultItem[]> {
    const q = query.q.trim();
    if (!q) return [];
    const params: unknown[] = [q, `${q}%`, `%${q}%`];
    let catFilter = '';
    if (query.category) {
      params.push(query.category);
      catFilter = `AND c.slug = $${params.length}`;
    }

    const res = await this.pool.query<{
      id: string;
      name: string;
      slug: string;
      category_name: string;
      rank: number;
    }>(
      `SELECT s.id, s.name, s.slug, c.name AS category_name,
              CASE
                WHEN lower(s.name) = lower($1) THEN 400
                WHEN lower(s.name) LIKE lower($2) THEN 300
                WHEN s.name ILIKE $3 THEN 240
                ELSE GREATEST(similarity(s.name, $1), 0) * 200
              END AS rank
       FROM skills s
       JOIN skill_categories c ON c.id = s.category_id
       WHERE s.status = 'active'
         ${catFilter}
         AND (s.name % $1 OR s.name ILIKE $3 OR EXISTS (SELECT 1 FROM unnest(s.aliases) a WHERE a ILIKE $3))
       ORDER BY rank DESC, s.name ASC
       LIMIT 20`,
      params,
    );

    return res.rows.map((r) => ({
      id: r.id,
      type: 'skill',
      title: r.name,
      subtitle: r.category_name,
      score: Math.round(Number(r.rank)),
      metadata: { slug: r.slug },
    }));
  }

  async searchStudents(
    viewerUserId: string,
    query: SearchQueryInput,
    mentorsOnly = false,
  ): Promise<SearchResultItem[]> {
    const q = query.q.trim();
    if (!q && !mentorsOnly) return [];

    const params: unknown[] = [viewerUserId, q || ' ', `${q}%`, `%${q}%`];
    const extraFilters: string[] = [];

    if (query.institutionId) {
      params.push(query.institutionId);
      extraFilters.push(`AND u.institution_id = $${params.length}`);
    }
    if (query.format) {
      params.push(query.format);
      extraFilters.push(`AND $${params.length} = ANY(p.preferred_formats)`);
    }
    if (mentorsOnly) {
      const minLevel = query.minLevel ?? 4;
      params.push(minLevel);
      extraFilters.push(
        `AND EXISTS (
           SELECT 1 FROM user_skills us2
           WHERE us2.user_id = u.id AND us2.kind = 'teach' AND us2.proficiency >= $${params.length}
         ) AND u.email_verified_at IS NOT NULL`,
      );
    }

    const res = await this.pool.query<{
      id: string;
      display_name: string;
      department: string | null;
      institution_name: string | null;
      rank: number;
    }>(
      `SELECT u.id, p.display_name, p.department, i.name AS institution_name,
              CASE
                WHEN lower(p.display_name) = lower($2) THEN 400
                WHEN lower(p.display_name) LIKE lower($3) THEN 300
                WHEN p.display_name ILIKE $4 THEN 240
                ELSE GREATEST(
                  similarity(p.display_name, $2) * 200,
                  ts_rank(to_tsvector('english', p.bio), plainto_tsquery('english', $2)) * 100
                )
              END AS rank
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
         ${extraFilters.join(' ')}
         AND (
           $2 = ' '
           OR p.display_name % $2
           OR p.display_name ILIKE $4
           OR to_tsvector('english', p.bio) @@ plainto_tsquery('english', $2)
           OR EXISTS (
             SELECT 1 FROM user_skills us
             JOIN skills s ON s.id = us.skill_id
             WHERE us.user_id = u.id AND s.status = 'active' AND s.name ILIKE $4
           )
         )
       ORDER BY rank DESC, p.display_name ASC
       LIMIT 20`,
      params,
    );

    return res.rows.map((r) => ({
      id: r.id,
      type: mentorsOnly ? 'mentor' : 'student',
      title: r.display_name,
      subtitle: [r.department, r.institution_name].filter(Boolean).join(' • ') || 'Student',
      score: Math.round(Number(r.rank)),
    }));
  }

  async suggest(viewerUserId: string, q: string) {
    const trimmed = q.trim();
    const [skills, students] = await Promise.all([
      this.pool.query<{ id: string; name: string; category_name: string }>(
        `SELECT s.id, s.name, c.name AS category_name
         FROM skills s
         JOIN skill_categories c ON c.id = s.category_id
         WHERE s.status = 'active' AND (s.name % $1 OR s.name ILIKE $2)
         ORDER BY CASE WHEN lower(s.name) LIKE lower($3) THEN 0 ELSE 1 END, similarity(s.name, $1) DESC
         LIMIT 5`,
        [trimmed, `%${trimmed}%`, `${trimmed}%`],
      ),
      this.pool.query<{ id: string; display_name: string }>(
        `SELECT u.id, p.display_name
         FROM users u
         JOIN profiles p ON p.user_id = u.id
         WHERE u.status = 'active'
           AND p.is_discoverable = true
           AND u.id <> $1
           AND NOT EXISTS (
             SELECT 1 FROM connections c
             WHERE c.status = 'blocked'
               AND ((c.requester_id = $1 AND c.addressee_id = u.id)
                 OR (c.requester_id = u.id AND c.addressee_id = $1))
           )
           AND (p.display_name % $2 OR p.display_name ILIKE $3)
         ORDER BY similarity(p.display_name, $2) DESC
         LIMIT 5`,
        [viewerUserId, trimmed, `%${trimmed}%`],
      ),
    ]);

    return [
      ...skills.rows.map((s) => ({
        id: s.id,
        type: 'skill' as const,
        label: s.name,
        subtitle: s.category_name,
      })),
      ...students.rows.map((u) => ({
        id: u.id,
        type: 'student' as const,
        label: u.display_name,
        subtitle: 'Student',
      })),
    ];
  }

  async recordHistory(userId: string, query: string): Promise<void> {
    const q = query.trim();
    if (!q) return;
    await this.pool.query(
      'INSERT INTO search_history (user_id, query) VALUES ($1, $2)',
      [userId, q],
    );
    // Keep only the most recent 50 entries per user
    await this.pool.query(
      `DELETE FROM search_history
       WHERE user_id = $1
         AND id NOT IN (
           SELECT id FROM search_history WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50
         )`,
      [userId],
    );
  }

  async getHistory(userId: string) {
    const res = await this.pool.query<{ id: string; query: string; created_at: Date }>(
      'SELECT id, query, created_at FROM search_history WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20',
      [userId],
    );
    return res.rows.map((r) => ({
      id: r.id,
      query: r.query,
      createdAt: r.created_at.toISOString(),
    }));
  }

  async clearHistory(userId: string): Promise<void> {
    await this.pool.query('DELETE FROM search_history WHERE user_id = $1', [userId]);
  }

  async searchGroups(viewerUserId: string, query: SearchQueryInput): Promise<SearchResultItem[]> {
    const q = query.q.trim();
    if (!q) return [];
    const res = await this.pool.query<{
      id: string;
      name: string;
      description: string;
      visibility: string;
      rank: number;
    }>(
      `SELECT g.id, g.name, g.description, g.visibility,
              CASE
                WHEN lower(g.name) = lower($2) THEN 400
                WHEN lower(g.name) LIKE lower($3) THEN 300
                WHEN g.name ILIKE $4 THEN 240
                ELSE GREATEST(
                  similarity(g.name, $2) * 200,
                  ts_rank(to_tsvector('english', g.description), plainto_tsquery('english', $2)) * 100
                )
              END AS rank
       FROM groups g
       WHERE g.deleted_at IS NULL
         AND (
           g.visibility = 'public'
           OR EXISTS (
             SELECT 1 FROM group_members gm
             WHERE gm.group_id = g.id AND gm.user_id = $1 AND gm.status = 'active'
           )
         )
         AND (g.name % $2 OR g.name ILIKE $4 OR to_tsvector('english', g.description) @@ plainto_tsquery('english', $2))
       ORDER BY rank DESC, g.name ASC
       LIMIT 20`,
      [viewerUserId, q, `${q}%`, `%${q}%`],
    );

    return res.rows.map((r) => ({
      id: r.id,
      type: 'group',
      title: r.name,
      subtitle: `${r.visibility} group`,
      score: Math.round(Number(r.rank)),
    }));
  }
}
