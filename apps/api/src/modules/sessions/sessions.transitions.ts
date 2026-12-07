import type { SessionStatus } from '@skillswap/shared';
import { ConflictError, ValidationError } from '../../middleware/errorHandler.js';

export const ALLOWED_SESSION_TRANSITIONS: Record<SessionStatus, readonly SessionStatus[]> = {
  requested: ['confirmed', 'declined', 'cancelled'],
  confirmed: ['completed', 'cancelled', 'no_show'],
  declined: [],
  cancelled: [],
  completed: [],
  no_show: [],
};

export function assertValidSessionTransition(from: SessionStatus, to: SessionStatus): void {
  const allowed = ALLOWED_SESSION_TRANSITIONS[from];
  if (!allowed.includes(to)) {
    throw new ConflictError(
      'INVALID_STATE_TRANSITION',
      `Cannot transition session from '${from}' to '${to}'`,
    );
  }
}

export const MIN_SESSION_MINUTES = 15;
export const MAX_SESSION_MINUTES = 240;

export function validateSessionWindow(
  startsAtIso: string,
  endsAtIso: string,
  now: Date = new Date(),
): { startsAt: Date; endsAt: Date } {
  const startsAt = new Date(startsAtIso);
  const endsAt = new Date(endsAtIso);

  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    throw new ValidationError('Invalid session start or end timestamp');
  }
  if (startsAt.getTime() <= now.getTime()) {
    throw new ValidationError('Session start time must be in the future');
  }
  if (endsAt.getTime() <= startsAt.getTime()) {
    throw new ValidationError('Session end time must be after start time');
  }

  const durationMinutes = (endsAt.getTime() - startsAt.getTime()) / 60000;
  if (durationMinutes < MIN_SESSION_MINUTES || durationMinutes > MAX_SESSION_MINUTES) {
    throw new ValidationError(
      `Session duration must be between ${MIN_SESSION_MINUTES} and ${MAX_SESSION_MINUTES} minutes`,
    );
  }

  return { startsAt, endsAt };
}
