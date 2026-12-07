import type { Pool } from 'pg';
import type { UserRole } from '@skillswap/shared';
import type { DbClient } from '../../db/client.js';
import { withTransaction } from '../../db/tx.js';
import { recordAuditLog } from '../../lib/auditLog.js';
import { buildOffsetPage } from '../../lib/pagination.js';
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../middleware/errorHandler.js';
import { verifyPassword } from '../auth/crypto.js';
import { AdminRepository } from './admin.repository.js';
import { isAllowlistedTable } from './dbInspector.js';

export class AdminService {
  private readonly repo: AdminRepository;

  constructor(
    private readonly pool: Pool,
    private readonly dbClient: DbClient,
  ) {
    this.repo = new AdminRepository(pool);
  }

  async listUsers(filter: { q?: string; status?: string; role?: string; page: number; limit: number }) {
    const { items, total } = await this.repo.listUsers(filter);
    return buildOffsetPage(items, filter.page, filter.limit, total);
  }

  async updateUserStatus(
    actorId: string,
    targetUserId: string,
    status: 'active' | 'suspended',
    reason: string,
    ip?: string,
  ) {
    const updated = await withTransaction(this.pool, async (client) => {
      const row = await this.repo.setUserStatus(client, targetUserId, status);
      if (!row) throw new NotFoundError('User not found');
      await recordAuditLog(client, {
        actorId,
        action: status === 'suspended' ? 'USER_SUSPENDED' : 'USER_RESTORED',
        targetType: 'user',
        targetId: targetUserId,
        metadata: { reason },
        ip,
      });
      return row;
    });
    return updated;
  }

  async updateUserRole(
    actorId: string,
    targetUserId: string,
    role: UserRole,
    confirmPassword: string,
    ip?: string,
  ) {
    const hashRes = await this.pool.query<{ password_hash: string | null }>(
      'SELECT password_hash FROM users WHERE id = $1 LIMIT 1',
      [actorId],
    );
    const hash = hashRes.rows[0]?.password_hash;
    if (!hash || !(await verifyPassword(hash, confirmPassword))) {
      throw new UnauthorizedError('Password re-confirmation failed');
    }

    return withTransaction(this.pool, async (client) => {
      const row = await this.repo.setUserRole(client, targetUserId, role);
      if (!row) throw new NotFoundError('User not found');
      await recordAuditLog(client, {
        actorId,
        action: 'USER_ROLE_CHANGED',
        targetType: 'user',
        targetId: targetUserId,
        metadata: { role },
        ip,
      });
      return row;
    });
  }

  async listReports(status?: string) {
    return this.repo.listReports(status);
  }

  async resolveReport(actorId: string, reportId: string, status: string, notes?: string, ip?: string) {
    return withTransaction(this.pool, async (client) => {
      const updated = await this.repo.updateReport(client, reportId, status, actorId);
      if (!updated) throw new NotFoundError('Report not found');
      await recordAuditLog(client, {
        actorId,
        action: 'REPORT_UPDATED',
        targetType: 'report',
        targetId: reportId,
        metadata: { status, notes: notes ?? '' },
        ip,
      });
      return updated;
    });
  }

  async listSkills(status?: string) {
    return this.repo.listSkillsForAdmin(status);
  }

  async updateSkillStatus(actorId: string, skillId: string, status: 'active' | 'rejected', ip?: string) {
    return withTransaction(this.pool, async (client) => {
      const updated = await this.repo.updateSkillStatus(client, skillId, status);
      if (!updated) throw new NotFoundError('Skill not found');
      await recordAuditLog(client, {
        actorId,
        action: `SKILL_${status.toUpperCase()}`,
        targetType: 'skill',
        targetId: skillId,
        ip,
      });
      return updated;
    });
  }

  async getAnalytics(days = 30) {
    return this.repo.getAnalytics(days);
  }

  async getActivity() {
    return this.repo.getActivityLog(50);
  }

  async getSystemHealth() {
    const dbStatus = await this.dbClient.checkConnection();
    const recentErrors = dbStatus.up ? await this.repo.getRecentDbErrors(15).catch(() => []) : [];
    return {
      uptimeSeconds: Math.round(process.uptime()),
      database: dbStatus,
      recentDbErrors: recentErrors,
    };
  }

  async getDbOverview(actorId: string, ip?: string) {
    await recordAuditLog(this.pool, {
      actorId,
      action: 'DB_INSPECTOR_OVERVIEW',
      targetType: 'database',
      ip,
    }).catch(() => undefined);
    return this.repo.getDbOverview();
  }

  async inspectTable(actorId: string, tableName: string, page: number, limit: number, ip?: string) {
    if (!isAllowlistedTable(tableName)) {
      throw new ForbiddenError(`Table '${tableName}' is not allow-listed for inspection`);
    }
    await recordAuditLog(this.pool, {
      actorId,
      action: 'DB_INSPECTOR_TABLE_READ',
      targetType: 'table',
      targetId: tableName,
      metadata: { page, limit },
      ip,
    });
    const result = await this.repo.inspectAllowlistedTable(tableName, page, limit);
    if (!result) throw new ForbiddenError('Table not allow-listed');
    return buildOffsetPage(result.rows, page, limit, result.total);
  }

  async getDbErrors() {
    return this.repo.getRecentDbErrors(30);
  }
}
