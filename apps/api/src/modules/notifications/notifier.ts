import type { Pool, PoolClient } from 'pg';

export interface NotificationDispatcher {
  notify(
    userId: string,
    type: string,
    payload: Record<string, unknown>,
    client?: PoolClient,
  ): Promise<void>;
}

/**
 * Minimal DB-persisting notification dispatcher for Phase 7.
 * Expanded in Phase 10 with Socket.IO real-time emission, batching, and email preferences.
 */
export class DbNotificationDispatcher implements NotificationDispatcher {
  constructor(private readonly pool: Pool) {}

  async notify(
    userId: string,
    type: string,
    payload: Record<string, unknown>,
    client?: PoolClient,
  ): Promise<void> {
    const db = client ?? this.pool;
    await db.query(
      `INSERT INTO notifications (user_id, type, payload) VALUES ($1, $2, $3::jsonb)`,
      [userId, type, JSON.stringify(payload)],
    );
  }
}
