import type { Pool, PoolClient } from 'pg';
import type { SessionStatus } from '@skillswap/shared';

export interface SessionRow {
  id: string;
  host_id: string;
  kind: 'one_to_one' | 'group';
  group_id: string | null;
  skill_id: string | null;
  title: string;
  description: string;
  starts_at: Date;
  ends_at: Date;
  status: SessionStatus;
  capacity: number | null;
  meeting_url: string | null;
  created_by: string;
  version: number;
  created_at: Date;
}

export interface SessionParticipantRow {
  session_id: string;
  user_id: string;
  display_name: string;
  role: 'host' | 'learner' | 'mentor';
  response: 'pending' | 'accepted' | 'declined';
  confirmed_complete_at: Date | null;
}

export class SessionsRepository {
  constructor(private readonly pool: Pool) {}

  async areUsersConnected(userA: string, userB: string): Promise<boolean> {
    const res = await this.pool.query(
      `SELECT 1 FROM connections
       WHERE status = 'accepted'
         AND LEAST(requester_id, addressee_id) = LEAST($1::uuid, $2::uuid)
         AND GREATEST(requester_id, addressee_id) = GREATEST($1::uuid, $2::uuid)
       LIMIT 1`,
      [userA, userB],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async findById(sessionId: string): Promise<SessionRow | null> {
    const res = await this.pool.query<SessionRow>(
      `SELECT id, host_id, kind, group_id, skill_id, title, description,
              starts_at, ends_at, status, capacity, meeting_url, created_by, version, created_at
       FROM sessions WHERE id = $1 LIMIT 1`,
      [sessionId],
    );
    return res.rows[0] ?? null;
  }

  async getParticipants(sessionId: string): Promise<SessionParticipantRow[]> {
    const res = await this.pool.query<SessionParticipantRow>(
      `SELECT sp.session_id, sp.user_id, p.display_name, sp.role, sp.response, sp.confirmed_complete_at
       FROM session_participants sp
       JOIN profiles p ON p.user_id = sp.user_id
       WHERE sp.session_id = $1`,
      [sessionId],
    );
    return res.rows;
  }

  async createSession(
    client: PoolClient,
    input: {
      hostId: string;
      kind: 'one_to_one' | 'group';
      groupId?: string | null;
      skillId?: string | null;
      title: string;
      description: string;
      startsAt: Date;
      endsAt: Date;
      capacity?: number | null;
      meetingUrl?: string | null;
      createdBy: string;
      participantId?: string;
    },
  ): Promise<SessionRow> {
    const res = await client.query<SessionRow>(
      `INSERT INTO sessions (host_id, kind, group_id, skill_id, title, description, starts_at, ends_at, status, capacity, meeting_url, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'requested', $9, $10, $11)
       RETURNING id, host_id, kind, group_id, skill_id, title, description, starts_at, ends_at, status, capacity, meeting_url, created_by, version, created_at`,
      [
        input.hostId,
        input.kind,
        input.groupId ?? null,
        input.skillId ?? null,
        input.title,
        input.description,
        input.startsAt,
        input.endsAt,
        input.capacity ?? null,
        input.meetingUrl ?? null,
        input.createdBy,
      ],
    );
    const session = res.rows[0]!;

    await client.query(
      `INSERT INTO session_participants (session_id, user_id, role, response)
       VALUES ($1, $2, 'host', 'accepted')`,
      [session.id, input.hostId],
    );

    if (input.participantId) {
      await client.query(
        `INSERT INTO session_participants (session_id, user_id, role, response)
         VALUES ($1, $2, 'learner', 'pending')`,
        [session.id, input.participantId],
      );
    }

    // Reserve host busy slot atomically (GiST exclusion constraint rejects overlaps with 23P01)
    await client.query(
      `INSERT INTO user_busy_slots (user_id, session_id, time_range)
       VALUES ($1, $2, tstzrange($3::timestamptz, $4::timestamptz))`,
      [input.hostId, session.id, input.startsAt.toISOString(), input.endsAt.toISOString()],
    );

    return session;
  }

  async lockBusySlot(
    client: PoolClient,
    userId: string,
    sessionId: string,
    startsAt: Date,
    endsAt: Date,
  ): Promise<void> {
    await client.query(
      `INSERT INTO user_busy_slots (user_id, session_id, time_range)
       VALUES ($1, $2, tstzrange($3::timestamptz, $4::timestamptz))`,
      [userId, sessionId, startsAt.toISOString(), endsAt.toISOString()],
    );
  }

  async releaseBusySlots(client: PoolClient, sessionId: string): Promise<void> {
    await client.query('DELETE FROM user_busy_slots WHERE session_id = $1', [sessionId]);
  }

  async updateParticipantResponse(
    client: PoolClient,
    sessionId: string,
    userId: string,
    response: 'pending' | 'accepted' | 'declined',
  ): Promise<void> {
    await client.query(
      `UPDATE session_participants SET response = $3 WHERE session_id = $1 AND user_id = $2`,
      [sessionId, userId, response],
    );
  }

  async updateSessionStatusWithVersion(
    client: PoolClient,
    sessionId: string,
    version: number,
    status: SessionStatus,
  ): Promise<SessionRow | null> {
    const res = await client.query<SessionRow>(
      `UPDATE sessions
       SET status = $3, version = version + 1
       WHERE id = $1 AND version = $2
       RETURNING id, host_id, kind, group_id, skill_id, title, description, starts_at, ends_at, status, capacity, meeting_url, created_by, version, created_at`,
      [sessionId, version, status],
    );
    return res.rows[0] ?? null;
  }

  async rescheduleWithVersion(
    client: PoolClient,
    sessionId: string,
    version: number,
    startsAt: Date,
    endsAt: Date,
  ): Promise<SessionRow | null> {
    const res = await client.query<SessionRow>(
      `UPDATE sessions
       SET starts_at = $3, ends_at = $4, status = 'requested', version = version + 1
       WHERE id = $1 AND version = $2
       RETURNING id, host_id, kind, group_id, skill_id, title, description, starts_at, ends_at, status, capacity, meeting_url, created_by, version, created_at`,
      [sessionId, version, startsAt, endsAt],
    );
    return res.rows[0] ?? null;
  }

  async markParticipantComplete(
    client: PoolClient,
    sessionId: string,
    userId: string,
  ): Promise<{ allConfirmed: boolean }> {
    await client.query(
      `UPDATE session_participants
       SET confirmed_complete_at = COALESCE(confirmed_complete_at, NOW())
       WHERE session_id = $1 AND user_id = $2`,
      [sessionId, userId],
    );
    const pending = await client.query<{ cnt: string }>(
      `SELECT COUNT(*) AS cnt FROM session_participants
       WHERE session_id = $1 AND response = 'accepted' AND confirmed_complete_at IS NULL`,
      [sessionId],
    );
    return { allConfirmed: Number(pending.rows[0]?.cnt ?? 0) === 0 };
  }

  async listForUser(userId: string) {
    const res = await this.pool.query<SessionRow>(
      `SELECT DISTINCT s.id, s.host_id, s.kind, s.group_id, s.skill_id, s.title, s.description,
              s.starts_at, s.ends_at, s.status, s.capacity, s.meeting_url, s.created_by, s.version, s.created_at
       FROM sessions s
       JOIN session_participants sp ON sp.session_id = s.id
       WHERE sp.user_id = $1
       ORDER BY s.starts_at ASC`,
      [userId],
    );
    return res.rows;
  }

  async autoCompleteExpiredSessions(): Promise<number> {
    const res = await this.pool.query(
      `UPDATE sessions
       SET status = 'completed', version = version + 1
       WHERE status = 'confirmed'
         AND ends_at < NOW() - INTERVAL '24 hours'`,
    );
    return res.rowCount ?? 0;
  }
}
