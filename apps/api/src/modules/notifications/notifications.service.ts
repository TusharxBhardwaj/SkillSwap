import type { Pool, PoolClient } from 'pg';
import { NOTIFICATION_TYPES } from '@skillswap/shared';
import type { EmailSender } from '../../lib/email.js';
import type { SocketGateway } from '../../realtime/socket.js';
import type { NotificationDispatcher } from './notifier.js';

export class NotificationService implements NotificationDispatcher {
  private socketGateway?: SocketGateway;

  constructor(
    private readonly pool: Pool,
    private readonly emailSender?: EmailSender,
  ) {}

  attachSocketGateway(gateway: SocketGateway): void {
    this.socketGateway = gateway;
  }

  async getPref(userId: string, type: string): Promise<{ inApp: boolean; email: boolean }> {
    const res = await this.pool.query<{ in_app: boolean; email: boolean }>(
      `SELECT in_app, email FROM notification_prefs WHERE user_id = $1 AND type = $2 LIMIT 1`,
      [userId, type],
    );
    return {
      inApp: res.rows[0]?.in_app ?? true,
      email: res.rows[0]?.email ?? true,
    };
  }

  async notify(
    userId: string,
    type: string,
    payload: Record<string, unknown>,
    client?: PoolClient,
  ): Promise<void> {
    const db = client ?? this.pool;
    const pref = await this.getPref(userId, type).catch(() => ({ inApp: true, email: true }));

    // Batch new_message notifications per conversation within 15 minutes
    if (type === 'new_message' && payload.conversationId) {
      const recent = await db.query(
        `SELECT 1 FROM notifications
         WHERE user_id = $1
           AND type = 'new_message'
           AND read_at IS NULL
           AND payload->>'conversationId' = $2
           AND created_at > NOW() - INTERVAL '15 minutes'
         LIMIT 1`,
        [userId, String(payload.conversationId)],
      );
      if ((recent.rowCount ?? 0) > 0) {
        return;
      }
    }

    if (pref.inApp) {
      const inserted = await db.query<{
        id: string;
        type: string;
        payload: Record<string, unknown>;
        created_at: Date;
      }>(
        `INSERT INTO notifications (user_id, type, payload)
         VALUES ($1, $2, $3::jsonb)
         RETURNING id, type, payload, created_at`,
        [userId, type, JSON.stringify(payload)],
      );

      const row = inserted.rows[0];
      if (row && this.socketGateway) {
        this.socketGateway.emitToUser(userId, 'notification:new', {
          id: row.id,
          type: row.type,
          payload: row.payload,
          readAt: null,
          createdAt: row.created_at.toISOString(),
        });
      }
    }

    if (pref.email && this.emailSender) {
      const userRes = await this.pool
        .query<{ email: string }>('SELECT email FROM users WHERE id = $1 LIMIT 1', [userId])
        .catch(() => ({ rows: [] as Array<{ email: string }> }));
      const email = userRes.rows[0]?.email;
      if (email) {
        await this.emailSender
          .send({
            to: email,
            subject: `SkillSwap notification: ${type.replace(/_/g, ' ')}`,
            text: `You have a new SkillSwap notification (${type}). Open SkillSwap to view details.`,
            html: `<p>You have a new SkillSwap notification (<strong>${type}</strong>). Open SkillSwap to view details.</p>`,
          })
          .catch(() => undefined);
      }
    }
  }

  async list(userId: string) {
    const [itemsRes, unreadRes] = await Promise.all([
      this.pool.query<{
        id: string;
        type: string;
        payload: Record<string, unknown>;
        read_at: Date | null;
        created_at: Date;
      }>(
        `SELECT id, type, payload, read_at, created_at
         FROM notifications
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 50`,
        [userId],
      ),
      this.pool.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = $1 AND read_at IS NULL`,
        [userId],
      ),
    ]);

    return {
      unreadCount: Number(unreadRes.rows[0]?.cnt ?? 0),
      notifications: itemsRes.rows.map((r) => ({
        id: r.id,
        type: r.type,
        payload: r.payload,
        readAt: r.read_at?.toISOString() ?? null,
        createdAt: r.created_at.toISOString(),
      })),
    };
  }

  async markRead(userId: string, notificationId: string): Promise<void> {
    await this.pool.query(
      `UPDATE notifications SET read_at = COALESCE(read_at, NOW()) WHERE id = $1 AND user_id = $2`,
      [notificationId, userId],
    );
  }

  async markAllRead(userId: string): Promise<void> {
    await this.pool.query(
      `UPDATE notifications SET read_at = NOW() WHERE user_id = $1 AND read_at IS NULL`,
      [userId],
    );
  }

  async getPrefs(userId: string) {
    const res = await this.pool.query<{ type: string; in_app: boolean; email: boolean }>(
      `SELECT type, in_app, email FROM notification_prefs WHERE user_id = $1`,
      [userId],
    );
    const map = new Map(res.rows.map((r) => [r.type, { inApp: r.in_app, email: r.email }]));
    return NOTIFICATION_TYPES.map((type) => ({
      type,
      inApp: map.get(type)?.inApp ?? true,
      email: map.get(type)?.email ?? true,
    }));
  }

  async updatePrefs(
    userId: string,
    prefs: Array<{ type: string; inApp: boolean; email: boolean }>,
  ) {
    for (const p of prefs) {
      await this.pool.query(
        `INSERT INTO notification_prefs (user_id, type, in_app, email)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, type) DO UPDATE SET in_app = EXCLUDED.in_app, email = EXCLUDED.email`,
        [userId, p.type, p.inApp, p.email],
      );
    }
    return this.getPrefs(userId);
  }
}
