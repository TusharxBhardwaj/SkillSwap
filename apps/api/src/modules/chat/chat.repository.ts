import type { Pool } from 'pg';

export interface MessageRow {
  id: number;
  conversation_id: string;
  sender_id: string;
  body: string;
  client_msg_id: string;
  created_at: Date;
  delivered_at: Date | null;
  edited_at: Date | null;
  deleted_at: Date | null;
}

export class ChatRepository {
  constructor(private readonly pool: Pool) {}

  async isMember(conversationId: string, userId: string): Promise<boolean> {
    const res = await this.pool.query(
      `SELECT 1 FROM conversation_members WHERE conversation_id = $1 AND user_id = $2 LIMIT 1`,
      [conversationId, userId],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async isBlockedInDirectConversation(conversationId: string, userId: string): Promise<boolean> {
    const res = await this.pool.query(
      `SELECT 1
       FROM conversations c
       JOIN conversation_members cm_other ON cm_other.conversation_id = c.id AND cm_other.user_id <> $2
       JOIN connections conn ON (
         (conn.requester_id = $2 AND conn.addressee_id = cm_other.user_id)
         OR (conn.requester_id = cm_other.user_id AND conn.addressee_id = $2)
       )
       WHERE c.id = $1 AND c.kind = 'direct' AND conn.status = 'blocked'
       LIMIT 1`,
      [conversationId, userId],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async listConversations(userId: string) {
    const res = await this.pool.query<{
      id: string;
      kind: 'direct' | 'group';
      group_id: string | null;
      peer_id: string | null;
      peer_name: string | null;
      peer_avatar: string | null;
      group_name: string | null;
      last_message_body: string | null;
      last_message_at: Date | null;
      unread_count: string;
    }>(
      `SELECT c.id, c.kind, c.group_id,
              peer_u.id AS peer_id, peer_p.display_name AS peer_name, peer_p.avatar_url AS peer_avatar,
              g.name AS group_name,
              last_m.body AS last_message_body,
              last_m.created_at AS last_message_at,
              (
                SELECT COUNT(*)
                FROM messages m2
                WHERE m2.conversation_id = c.id
                  AND m2.sender_id <> $1
                  AND m2.deleted_at IS NULL
                  AND m2.id > COALESCE(me_cm.last_read_message_id, 0)
              ) AS unread_count
       FROM conversations c
       JOIN conversation_members me_cm ON me_cm.conversation_id = c.id AND me_cm.user_id = $1
       LEFT JOIN conversation_members peer_cm ON c.kind = 'direct' AND peer_cm.conversation_id = c.id AND peer_cm.user_id <> $1
       LEFT JOIN users peer_u ON peer_u.id = peer_cm.user_id
       LEFT JOIN profiles peer_p ON peer_p.user_id = peer_u.id
       LEFT JOIN groups g ON g.id = c.group_id
       LEFT JOIN LATERAL (
         SELECT body, created_at
         FROM messages m
         WHERE m.conversation_id = c.id AND m.deleted_at IS NULL
         ORDER BY m.id DESC
         LIMIT 1
       ) last_m ON true
       ORDER BY COALESCE(last_m.created_at, c.created_at) DESC`,
      [userId],
    );

    return res.rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      groupId: r.group_id,
      title: r.kind === 'group' ? (r.group_name ?? 'Group Chat') : (r.peer_name ?? 'Peer'),
      peerId: r.peer_id,
      avatarUrl: r.peer_avatar,
      lastMessageBody: r.last_message_body,
      lastMessageAt: r.last_message_at?.toISOString() ?? null,
      unreadCount: Number(r.unread_count),
    }));
  }

  async getMessages(conversationId: string, before?: number, limit = 30): Promise<MessageRow[]> {
    const params: unknown[] = [conversationId, limit + 1];
    let beforeClause = '';
    if (before !== undefined) {
      params.push(before);
      beforeClause = `AND id < $${params.length}`;
    }

    const res = await this.pool.query<MessageRow>(
      `SELECT id, conversation_id, sender_id, body, client_msg_id, created_at, delivered_at, edited_at, deleted_at
       FROM messages
       WHERE conversation_id = $1 AND deleted_at IS NULL ${beforeClause}
       ORDER BY id DESC
       LIMIT $2`,
      params,
    );
    return res.rows;
  }

  async insertMessageIdempotent(
    conversationId: string,
    senderId: string,
    body: string,
    clientMsgId: string,
  ): Promise<{ message: MessageRow; created: boolean }> {
    const inserted = await this.pool.query<MessageRow>(
      `INSERT INTO messages (conversation_id, sender_id, body, client_msg_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (conversation_id, client_msg_id) DO NOTHING
       RETURNING id, conversation_id, sender_id, body, client_msg_id, created_at, delivered_at, edited_at, deleted_at`,
      [conversationId, senderId, body, clientMsgId],
    );
    if (inserted.rows[0]) {
      return { message: inserted.rows[0], created: true };
    }

    const existing = await this.pool.query<MessageRow>(
      `SELECT id, conversation_id, sender_id, body, client_msg_id, created_at, delivered_at, edited_at, deleted_at
       FROM messages
       WHERE conversation_id = $1 AND client_msg_id = $2
       LIMIT 1`,
      [conversationId, clientMsgId],
    );
    return { message: existing.rows[0]!, created: false };
  }

  async markDelivered(messageId: number): Promise<Date | null> {
    const res = await this.pool.query<{ delivered_at: Date }>(
      `UPDATE messages
       SET delivered_at = COALESCE(delivered_at, NOW())
       WHERE id = $1
       RETURNING delivered_at`,
      [messageId],
    );
    return res.rows[0]?.delivered_at ?? null;
  }

  async markRead(conversationId: string, userId: string, lastReadMessageId: number): Promise<void> {
    await this.pool.query(
      `UPDATE conversation_members
       SET last_read_message_id = GREATEST(COALESCE(last_read_message_id, 0), $3)
       WHERE conversation_id = $1 AND user_id = $2`,
      [conversationId, userId, lastReadMessageId],
    );
  }
}
