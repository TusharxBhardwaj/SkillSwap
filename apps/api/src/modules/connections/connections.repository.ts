import type { Pool, PoolClient } from 'pg';

export interface ConnectionRow {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'declined' | 'blocked';
  message: string | null;
  created_at: Date;
  updated_at: Date;
}

export function buildDirectKey(userA: string, userB: string): string {
  return [userA, userB].sort().join(':');
}

export class ConnectionsRepository {
  constructor(private readonly pool: Pool) {}

  async findPair(userA: string, userB: string): Promise<ConnectionRow | null> {
    const res = await this.pool.query<ConnectionRow>(
      `SELECT id, requester_id, addressee_id, status, message, created_at, updated_at
       FROM connections
       WHERE LEAST(requester_id, addressee_id) = LEAST($1::uuid, $2::uuid)
         AND GREATEST(requester_id, addressee_id) = GREATEST($1::uuid, $2::uuid)
       LIMIT 1`,
      [userA, userB],
    );
    return res.rows[0] ?? null;
  }

  async findById(id: string): Promise<ConnectionRow | null> {
    const res = await this.pool.query<ConnectionRow>(
      `SELECT id, requester_id, addressee_id, status, message, created_at, updated_at
       FROM connections WHERE id = $1 LIMIT 1`,
      [id],
    );
    return res.rows[0] ?? null;
  }

  async countPendingSent(userId: string): Promise<number> {
    const res = await this.pool.query<{ cnt: string }>(
      `SELECT COUNT(*) AS cnt FROM connections WHERE requester_id = $1 AND status = 'pending'`,
      [userId],
    );
    return Number(res.rows[0]?.cnt ?? 0);
  }

  async createRequest(
    client: PoolClient,
    requesterId: string,
    addresseeId: string,
    message?: string,
  ): Promise<ConnectionRow> {
    const res = await client.query<ConnectionRow>(
      `INSERT INTO connections (requester_id, addressee_id, status, message)
       VALUES ($1, $2, 'pending', $3)
       RETURNING id, requester_id, addressee_id, status, message, created_at, updated_at`,
      [requesterId, addresseeId, message ?? null],
    );
    return res.rows[0]!;
  }

  async updateStatus(
    client: PoolClient,
    id: string,
    status: ConnectionRow['status'],
  ): Promise<ConnectionRow> {
    const res = await client.query<ConnectionRow>(
      `UPDATE connections SET status = $2 WHERE id = $1
       RETURNING id, requester_id, addressee_id, status, message, created_at, updated_at`,
      [id, status],
    );
    return res.rows[0]!;
  }

  async ensureDirectConversation(
    client: PoolClient,
    userA: string,
    userB: string,
  ): Promise<string> {
    const directKey = buildDirectKey(userA, userB);
    const existing = await client.query<{ id: string }>(
      'SELECT id FROM conversations WHERE direct_key = $1 LIMIT 1',
      [directKey],
    );
    if (existing.rows[0]) return existing.rows[0].id;

    const conv = await client.query<{ id: string }>(
      `INSERT INTO conversations (kind, direct_key) VALUES ('direct', $1) RETURNING id`,
      [directKey],
    );
    const convId = conv.rows[0]!.id;
    await client.query(
      `INSERT INTO conversation_members (conversation_id, user_id)
       VALUES ($1, $2), ($1, $3)
       ON CONFLICT DO NOTHING`,
      [convId, userA, userB],
    );
    return convId;
  }

  async upsertBlock(client: PoolClient, blockerId: string, targetId: string): Promise<void> {
    const existing = await this.findPair(blockerId, targetId);
    if (existing) {
      await client.query(
        `UPDATE connections
         SET requester_id = $2, addressee_id = $3, status = 'blocked'
         WHERE id = $1`,
        [existing.id, blockerId, targetId],
      );
    } else {
      await client.query(
        `INSERT INTO connections (requester_id, addressee_id, status)
         VALUES ($1, $2, 'blocked')`,
        [blockerId, targetId],
      );
    }

    // Cancel active 1:1 sessions between the pair and release busy slots
    const cancelled = await client.query<{ id: string }>(
      `UPDATE sessions s
       SET status = 'cancelled', version = version + 1
       WHERE s.kind = 'one_to_one'
         AND s.status IN ('requested', 'confirmed')
         AND EXISTS (SELECT 1 FROM session_participants sp1 WHERE sp1.session_id = s.id AND sp1.user_id = $1)
         AND EXISTS (SELECT 1 FROM session_participants sp2 WHERE sp2.session_id = s.id AND sp2.user_id = $2)
       RETURNING s.id`,
      [blockerId, targetId],
    );
    const ids = cancelled.rows.map((r) => r.id);
    if (ids.length > 0) {
      await client.query('DELETE FROM user_busy_slots WHERE session_id = ANY($1::uuid[])', [ids]);
    }
  }

  async removeBlock(blockerId: string, targetId: string): Promise<boolean> {
    const res = await this.pool.query(
      `DELETE FROM connections
       WHERE requester_id = $1 AND addressee_id = $2 AND status = 'blocked'`,
      [blockerId, targetId],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async listForUser(userId: string) {
    const res = await this.pool.query<{
      id: string;
      requester_id: string;
      addressee_id: string;
      status: string;
      message: string | null;
      peer_id: string;
      peer_name: string;
      peer_avatar: string | null;
      created_at: Date;
    }>(
      `SELECT c.id, c.requester_id, c.addressee_id, c.status, c.message, c.created_at,
              u.id AS peer_id, p.display_name AS peer_name, p.avatar_url AS peer_avatar
       FROM connections c
       JOIN users u ON u.id = CASE WHEN c.requester_id = $1 THEN c.addressee_id ELSE c.requester_id END
       JOIN profiles p ON p.user_id = u.id
       WHERE (c.requester_id = $1 OR c.addressee_id = $1)
         AND NOT (c.status = 'blocked' AND c.addressee_id = $1)
       ORDER BY c.updated_at DESC`,
      [userId],
    );

    return res.rows.map((r) => ({
      id: r.id,
      direction: r.requester_id === userId ? 'sent' : 'received',
      status: r.status,
      message: r.message,
      peerId: r.peer_id,
      peerName: r.peer_name,
      peerAvatar: r.peer_avatar,
      createdAt: r.created_at.toISOString(),
    }));
  }
}
