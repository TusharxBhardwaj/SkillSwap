import type { Pool, PoolClient } from 'pg';
import type { UserRole } from '@skillswap/shared';
import { DB_INSPECTOR_ALLOWLIST, getAllowlistedColumns } from './dbInspector.js';

export class AdminRepository {
  constructor(private readonly pool: Pool) {}

  async listUsers(filter: { q?: string; status?: string; role?: string; page: number; limit: number }) {
    const conds: string[] = ['1=1'];
    const params: unknown[] = [];

    if (filter.q?.trim()) {
      params.push(`%${filter.q.trim()}%`);
      conds.push(`(u.email ILIKE $${params.length} OR p.display_name ILIKE $${params.length})`);
    }
    if (filter.status) {
      params.push(filter.status);
      conds.push(`u.status = $${params.length}`);
    }
    if (filter.role) {
      params.push(filter.role);
      conds.push(`u.role = $${params.length}`);
    }

    const offset = (filter.page - 1) * filter.limit;
    params.push(filter.limit, offset);

    const [rowsRes, countRes] = await Promise.all([
      this.pool.query<{
        id: string;
        email: string;
        display_name: string;
        role: UserRole;
        status: string;
        is_demo: boolean;
        created_at: Date;
      }>(
        `SELECT u.id, u.email, p.display_name, u.role, u.status, u.is_demo, u.created_at
         FROM users u
         JOIN profiles p ON p.user_id = u.id
         WHERE ${conds.join(' AND ')}
         ORDER BY u.created_at DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      ),
      this.pool.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt FROM users u JOIN profiles p ON p.user_id = u.id WHERE ${conds.join(' AND ')}`,
        params.slice(0, params.length - 2),
      ),
    ]);

    return {
      items: rowsRes.rows.map((r) => ({
        id: r.id,
        email: r.email,
        displayName: r.display_name,
        role: r.role,
        status: r.status,
        isDemo: r.is_demo,
        createdAt: r.created_at.toISOString(),
      })),
      total: Number(countRes.rows[0]?.cnt ?? 0),
    };
  }

  async setUserStatus(client: PoolClient, userId: string, status: 'active' | 'suspended') {
    const res = await client.query<{ id: string; status: string }>(
      `UPDATE users SET status = $2 WHERE id = $1 RETURNING id, status`,
      [userId, status],
    );
    if (status === 'suspended') {
      await client.query(
        'UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, NOW()) WHERE user_id = $1',
        [userId],
      );
    }
    return res.rows[0] ?? null;
  }

  async setUserRole(client: PoolClient, userId: string, role: UserRole) {
    const res = await client.query<{ id: string; role: UserRole }>(
      `UPDATE users SET role = $2 WHERE id = $1 RETURNING id, role`,
      [userId, role],
    );
    return res.rows[0] ?? null;
  }

  async listReports(status?: string) {
    const params: unknown[] = [];
    const where = status ? (params.push(status), 'WHERE r.status = $1') : '';
    const res = await this.pool.query<{
      id: string;
      reporter_name: string;
      target_type: string;
      target_id: string;
      reason: string;
      details: string;
      status: string;
      created_at: Date;
    }>(
      `SELECT r.id, p.display_name AS reporter_name, r.target_type, r.target_id, r.reason, r.details, r.status, r.created_at
       FROM reports r
       JOIN profiles p ON p.user_id = r.reporter_id
       ${where}
       ORDER BY r.created_at DESC
       LIMIT 50`,
      params,
    );
    return res.rows.map((r) => ({
      id: r.id,
      reporterName: r.reporter_name,
      targetType: r.target_type,
      targetId: r.target_id,
      reason: r.reason,
      details: r.details,
      status: r.status,
      createdAt: r.created_at.toISOString(),
    }));
  }

  async updateReport(client: PoolClient, reportId: string, status: string, handledBy: string) {
    const res = await client.query<{ id: string; status: string }>(
      `UPDATE reports SET status = $2, handled_by = $3 WHERE id = $1 RETURNING id, status`,
      [reportId, status, handledBy],
    );
    return res.rows[0] ?? null;
  }

  async listSkillsForAdmin(status?: string) {
    const params: unknown[] = [];
    const where = status ? (params.push(status), 'WHERE s.status = $1') : '';
    const res = await this.pool.query<{
      id: string;
      name: string;
      slug: string;
      status: string;
      category_name: string;
    }>(
      `SELECT s.id, s.name, s.slug, s.status, c.name AS category_name
       FROM skills s
       JOIN skill_categories c ON c.id = s.category_id
       ${where}
       ORDER BY CASE WHEN s.status = 'pending' THEN 0 ELSE 1 END, s.name ASC
       LIMIT 200`,
      params,
    );
    return res.rows;
  }

  async updateSkillStatus(client: PoolClient, skillId: string, status: 'active' | 'rejected') {
    const res = await client.query<{ id: string; status: string }>(
      `UPDATE skills SET status = $2 WHERE id = $1 RETURNING id, status`,
      [skillId, status],
    );
    return res.rows[0] ?? null;
  }

  async getAnalytics(days = 30) {
    const [signupsRes, sessionsStatusRes, topSkillsRes, convRes] = await Promise.all([
      this.pool.query<{ day: string; count: string }>(
        `SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day, COUNT(*) AS count
         FROM users
         WHERE created_at >= NOW() - ($1::int || ' days')::interval
         GROUP BY 1
         ORDER BY 1 ASC`,
        [days],
      ),
      this.pool.query<{ status: string; count: string }>(
        `SELECT status, COUNT(*) AS count FROM sessions GROUP BY status`,
      ),
      this.pool.query<{ name: string; count: string }>(
        `SELECT s.name, COUNT(*) AS count
         FROM user_skills us
         JOIN skills s ON s.id = us.skill_id
         GROUP BY s.name
         ORDER BY count DESC
         LIMIT 8`,
      ),
      this.pool.query<{ total_users: string; active_7d: string; accepted_conns: string; total_conns: string }>(
        `SELECT
           (SELECT COUNT(*) FROM users WHERE status = 'active') AS total_users,
           (SELECT COUNT(*) FROM users WHERE last_seen_at > NOW() - INTERVAL '7 days') AS active_7d,
           (SELECT COUNT(*) FROM connections WHERE status = 'accepted') AS accepted_conns,
           (SELECT COUNT(*) FROM connections) AS total_conns`,
      ),
    ]);

    const c = convRes.rows[0];
    const totalConns = Number(c?.total_conns ?? 0);
    const acceptedConns = Number(c?.accepted_conns ?? 0);

    return {
      totalActiveUsers: Number(c?.total_users ?? 0),
      weeklyActiveUsers: Number(c?.active_7d ?? 0),
      connectionAcceptRate: totalConns > 0 ? Math.round((acceptedConns / totalConns) * 100) : 0,
      signupsByDay: signupsRes.rows.map((r) => ({ day: r.day, count: Number(r.count) })),
      sessionsByStatus: sessionsStatusRes.rows.map((r) => ({ status: r.status, count: Number(r.count) })),
      topSkills: topSkillsRes.rows.map((r) => ({ name: r.name, count: Number(r.count) })),
    };
  }

  async getActivityLog(limit = 50) {
    const res = await this.pool.query<{
      id: string;
      actor_id: string | null;
      action: string;
      target_type: string;
      target_id: string | null;
      metadata: Record<string, unknown>;
      created_at: Date;
    }>(
      `SELECT id, actor_id, action, target_type, target_id, metadata, created_at
       FROM audit_logs
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows.map((r) => ({
      id: r.id,
      actorId: r.actor_id,
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id,
      metadata: r.metadata,
      createdAt: r.created_at.toISOString(),
    }));
  }

  async getRecentDbErrors(limit = 30) {
    const res = await this.pool.query<{
      id: string;
      at: Date;
      operation: string;
      code: string | null;
      message_redacted: string;
    }>(
      `SELECT id, at, operation, code, message_redacted
       FROM db_error_log
       ORDER BY at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows.map((r) => ({
      id: r.id,
      at: r.at.toISOString(),
      operation: r.operation,
      code: r.code,
      messageRedacted: r.message_redacted,
    }));
  }

  async getDbOverview() {
    const tables = Object.keys(DB_INSPECTOR_ALLOWLIST);
    const counts: Array<{ table: string; rowCount: number; columns: readonly string[] }> = [];
    for (const table of tables) {
      const res = await this.pool.query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM "${table}"`);
      counts.push({
        table,
        rowCount: Number(res.rows[0]?.cnt ?? 0),
        columns: DB_INSPECTOR_ALLOWLIST[table]!,
      });
    }
    return counts;
  }

  async inspectAllowlistedTable(tableName: string, page: number, limit: number) {
    const cols = getAllowlistedColumns(tableName);
    if (!cols) return null;

    const colSql = cols.map((c) => `"${c}"`).join(', ');
    const offset = (page - 1) * limit;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN READ ONLY');
      const [rowsRes, countRes] = await Promise.all([
        client.query(`SELECT ${colSql} FROM "${tableName}" LIMIT $1 OFFSET $2`, [limit, offset]),
        client.query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM "${tableName}"`),
      ]);
      await client.query('COMMIT');
      return {
        table: tableName,
        columns: cols,
        rows: rowsRes.rows,
        total: Number(countRes.rows[0]?.cnt ?? 0),
      };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
}
