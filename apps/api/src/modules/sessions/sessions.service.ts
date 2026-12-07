import type { Pool } from 'pg';
import type { CreateSessionInput } from '@skillswap/shared';
import { withTransaction } from '../../db/tx.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../middleware/errorHandler.js';
import type { NotificationDispatcher } from '../notifications/notifier.js';
import { buildGoogleCalendarUrl, generateIcsEvent } from './sessions.ics.js';
import { SessionsRepository, type SessionRow } from './sessions.repository.js';
import { assertValidSessionTransition, validateSessionWindow } from './sessions.transitions.js';

function formatSession(row: SessionRow) {
  return {
    id: row.id,
    hostId: row.host_id,
    kind: row.kind,
    groupId: row.group_id,
    skillId: row.skill_id,
    title: row.title,
    description: row.description,
    startsAt: row.starts_at.toISOString(),
    endsAt: row.ends_at.toISOString(),
    status: row.status,
    capacity: row.capacity,
    meetingUrl: row.meeting_url,
    version: row.version,
    googleCalendarUrl: buildGoogleCalendarUrl({
      id: row.id,
      title: row.title,
      description: row.description,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      meetingUrl: row.meeting_url,
    }),
  };
}

export class SessionsService {
  private readonly repo: SessionsRepository;

  constructor(
    private readonly pool: Pool,
    private readonly notifier: NotificationDispatcher,
  ) {
    this.repo = new SessionsRepository(pool);
  }

  async createSession(hostId: string, input: CreateSessionInput) {
    const { startsAt, endsAt } = validateSessionWindow(input.startsAt, input.endsAt);

    if (input.kind === 'one_to_one') {
      if (!input.participantId) {
        throw new ValidationError('participantId is required for one-to-one sessions');
      }
      if (input.participantId === hostId) {
        throw new ValidationError('Cannot schedule a session with yourself');
      }
      const connected = await this.repo.areUsersConnected(hostId, input.participantId);
      if (!connected) {
        throw new ForbiddenError('You must have an accepted connection to schedule a session');
      }
    }

    const session = await withTransaction(this.pool, async (client) => {
      const created = await this.repo.createSession(client, {
        hostId,
        kind: input.kind,
        groupId: input.groupId ?? null,
        skillId: input.skillId ?? null,
        title: input.title,
        description: input.description ?? '',
        startsAt,
        endsAt,
        capacity: input.capacity ?? null,
        meetingUrl: input.meetingUrl ?? null,
        createdBy: hostId,
        participantId: input.participantId,
      });

      if (input.participantId) {
        await this.notifier.notify(
          input.participantId,
          'session_requested',
          { sessionId: created.id, hostId, title: created.title },
          client,
        );
      }

      return created;
    });

    return formatSession(session);
  }

  async listMySessions(userId: string) {
    const rows = await this.repo.listForUser(userId);
    return rows.map(formatSession);
  }

  async getSessionDetail(userId: string, sessionId: string) {
    const session = await this.repo.findById(sessionId);
    if (!session) throw new NotFoundError('Session not found');
    const participants = await this.repo.getParticipants(sessionId);
    if (!participants.some((p) => p.user_id === userId)) {
      throw new ForbiddenError('You are not a participant of this session');
    }
    return {
      ...formatSession(session),
      participants: participants.map((p) => ({
        userId: p.user_id,
        displayName: p.display_name,
        role: p.role,
        response: p.response,
        confirmedCompleteAt: p.confirmed_complete_at?.toISOString() ?? null,
      })),
    };
  }

  async respondSession(
    userId: string,
    sessionId: string,
    response: 'accepted' | 'declined',
    version: number,
  ) {
    const session = await this.repo.findById(sessionId);
    if (!session) throw new NotFoundError('Session not found');

    const participants = await this.repo.getParticipants(sessionId);
    const me = participants.find((p) => p.user_id === userId);
    if (!me) throw new ForbiddenError('You are not a participant of this session');
    if (me.role === 'host') {
      throw new ForbiddenError('Host cannot respond to their own invitation');
    }

    const nextStatus = response === 'accepted' ? 'confirmed' : 'declined';
    assertValidSessionTransition(session.status, nextStatus);

    const updated = await withTransaction(this.pool, async (client) => {
      const row = await this.repo.updateSessionStatusWithVersion(
        client,
        sessionId,
        version,
        nextStatus,
      );
      if (!row) {
        throw new ConflictError('VERSION_CONFLICT', 'Session was modified; refresh and retry');
      }
      await this.repo.updateParticipantResponse(client, sessionId, userId, response);

      if (response === 'accepted') {
        await this.repo.lockBusySlot(client, userId, sessionId, session.starts_at, session.ends_at);
      } else {
        await this.repo.releaseBusySlots(client, sessionId);
      }

      await this.notifier.notify(
        session.host_id,
        response === 'accepted' ? 'session_confirmed' : 'session_declined',
        { sessionId, responderId: userId },
        client,
      );
      return row;
    });

    return formatSession(updated);
  }

  async rescheduleSession(
    userId: string,
    sessionId: string,
    startsAtIso: string,
    endsAtIso: string,
    version: number,
  ) {
    const { startsAt, endsAt } = validateSessionWindow(startsAtIso, endsAtIso);
    const session = await this.repo.findById(sessionId);
    if (!session) throw new NotFoundError('Session not found');

    const participants = await this.repo.getParticipants(sessionId);
    if (!participants.some((p) => p.user_id === userId)) {
      throw new ForbiddenError('You are not a participant of this session');
    }
    if (session.status !== 'requested' && session.status !== 'confirmed') {
      throw new ConflictError('INVALID_STATE_TRANSITION', `Cannot reschedule a ${session.status} session`);
    }

    const updated = await withTransaction(this.pool, async (client) => {
      await this.repo.releaseBusySlots(client, sessionId);
      const row = await this.repo.rescheduleWithVersion(client, sessionId, version, startsAt, endsAt);
      if (!row) {
        throw new ConflictError('VERSION_CONFLICT', 'Session was modified; refresh and retry');
      }
      await this.repo.lockBusySlot(client, userId, sessionId, startsAt, endsAt);
      for (const p of participants) {
        if (p.user_id !== userId) {
          await this.repo.updateParticipantResponse(client, sessionId, p.user_id, 'pending');
          await this.notifier.notify(
            p.user_id,
            'session_rescheduled',
            { sessionId, byUserId: userId },
            client,
          );
        } else {
          await this.repo.updateParticipantResponse(client, sessionId, p.user_id, 'accepted');
        }
      }
      return row;
    });

    return formatSession(updated);
  }

  async cancelSession(userId: string, sessionId: string, version: number, reason?: string) {
    const session = await this.repo.findById(sessionId);
    if (!session) throw new NotFoundError('Session not found');
    const participants = await this.repo.getParticipants(sessionId);
    if (!participants.some((p) => p.user_id === userId)) {
      throw new ForbiddenError('You are not a participant of this session');
    }

    assertValidSessionTransition(session.status, 'cancelled');

    const updated = await withTransaction(this.pool, async (client) => {
      const row = await this.repo.updateSessionStatusWithVersion(
        client,
        sessionId,
        version,
        'cancelled',
      );
      if (!row) {
        throw new ConflictError('VERSION_CONFLICT', 'Session was modified; refresh and retry');
      }
      await this.repo.releaseBusySlots(client, sessionId);
      for (const p of participants) {
        if (p.user_id !== userId) {
          await this.notifier.notify(
            p.user_id,
            'session_cancelled',
            { sessionId, reason: reason ?? null },
            client,
          );
        }
      }
      return row;
    });

    return formatSession(updated);
  }

  async confirmComplete(userId: string, sessionId: string, version: number) {
    const session = await this.repo.findById(sessionId);
    if (!session) throw new NotFoundError('Session not found');
    const participants = await this.repo.getParticipants(sessionId);
    if (!participants.some((p) => p.user_id === userId)) {
      throw new ForbiddenError('You are not a participant of this session');
    }

    assertValidSessionTransition(session.status, 'completed');
    if (session.ends_at.getTime() > Date.now()) {
      throw new ConflictError('SESSION_NOT_ENDED', 'Cannot mark complete before session end time');
    }

    const updated = await withTransaction(this.pool, async (client) => {
      const { allConfirmed } = await this.repo.markParticipantComplete(client, sessionId, userId);
      if (allConfirmed) {
        const row = await this.repo.updateSessionStatusWithVersion(
          client,
          sessionId,
          version,
          'completed',
        );
        if (!row) {
          throw new ConflictError('VERSION_CONFLICT', 'Session was modified; refresh and retry');
        }
        return row;
      }
      return session;
    });

    return formatSession(updated);
  }

  async getIcs(userId: string, sessionId: string): Promise<string> {
    const session = await this.repo.findById(sessionId);
    if (!session) throw new NotFoundError('Session not found');
    const participants = await this.repo.getParticipants(sessionId);
    if (!participants.some((p) => p.user_id === userId)) {
      throw new ForbiddenError('You are not a participant of this session');
    }
    return generateIcsEvent({
      id: session.id,
      title: session.title,
      description: session.description,
      startsAt: session.starts_at,
      endsAt: session.ends_at,
      meetingUrl: session.meeting_url,
    });
  }
}
