import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { signAccessToken } from '../src/modules/auth/crypto.js';
import { buildDirectKey } from '../src/modules/connections/connections.repository.js';
import { buildGoogleCalendarUrl, generateIcsEvent } from '../src/modules/sessions/sessions.ics.js';
import {
  assertValidSessionTransition,
  validateSessionWindow,
} from '../src/modules/sessions/sessions.transitions.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  PORT: '4000',
  CORS_ORIGIN: 'http://localhost:5173',
  DB_MODE: 'url',
  DATABASE_URL: 'postgresql://skillswap:testpass@localhost:5432/skillswap_test',
  JWT_ACCESS_SECRET: 'test-access-secret-at-least-32-chars',
  JWT_REFRESH_SECRET: 'test-refresh-secret-at-least-32-chars',
});

const app = createApp(testEnv);

describe('Connections & Sessions unit + API guard tests', () => {
  it('enforces allowed session state transitions and rejects illegal ones with 409', () => {
    expect(() => assertValidSessionTransition('requested', 'confirmed')).not.toThrow();
    expect(() => assertValidSessionTransition('requested', 'declined')).not.toThrow();
    expect(() => assertValidSessionTransition('requested', 'cancelled')).not.toThrow();
    expect(() => assertValidSessionTransition('confirmed', 'completed')).not.toThrow();
    expect(() => assertValidSessionTransition('confirmed', 'cancelled')).not.toThrow();
    expect(() => assertValidSessionTransition('confirmed', 'no_show')).not.toThrow();

    expect(() => assertValidSessionTransition('requested', 'completed')).toThrow(/Cannot transition/);
    expect(() => assertValidSessionTransition('cancelled', 'confirmed')).toThrow(/Cannot transition/);
    expect(() => assertValidSessionTransition('completed', 'cancelled')).toThrow(/Cannot transition/);
  });

  it('validates session time windows (no past times, >= 15m, <= 4h)', () => {
    const now = new Date('2026-12-01T10:00:00Z');
    expect(() =>
      validateSessionWindow('2026-12-01T09:00:00Z', '2026-12-01T10:00:00Z', now),
    ).toThrow(/future/);
    expect(() =>
      validateSessionWindow('2026-12-01T12:00:00Z', '2026-12-01T12:10:00Z', now),
    ).toThrow(/15 and 240/);
    expect(() =>
      validateSessionWindow('2026-12-01T12:00:00Z', '2026-12-01T17:00:00Z', now),
    ).toThrow(/15 and 240/);

    const valid = validateSessionWindow('2026-12-01T12:00:00Z', '2026-12-01T13:00:00Z', now);
    expect(valid.startsAt.toISOString()).toBe('2026-12-01T12:00:00.000Z');
  });

  it('generates valid RFC 5545 .ics content and Google Calendar URL', () => {
    const ics = generateIcsEvent(
      {
        id: 'sess-123',
        title: 'Python, Async; Basics',
        description: 'Line 1\nLine 2',
        startsAt: new Date('2026-12-15T12:00:00Z'),
        endsAt: new Date('2026-12-15T13:00:00Z'),
        meetingUrl: 'https://meet.google.com/abc-defg-hij',
      },
      new Date('2026-12-01T10:00:00Z'),
    );

    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('UID:sess-123@skillswap.local');
    expect(ics).toContain('DTSTART:20261215T120000Z');
    expect(ics).toContain('DTEND:20261215T130000Z');
    expect(ics).toContain('SUMMARY:Python\\, Async\\; Basics');
    expect(ics).toContain('DESCRIPTION:Line 1\\nLine 2');
    expect(ics).toContain('END:VCALENDAR');

    const gcal = buildGoogleCalendarUrl({
      id: 'sess-123',
      title: 'Python Swap',
      description: 'Swap session',
      startsAt: new Date('2026-12-15T12:00:00Z'),
      endsAt: new Date('2026-12-15T13:00:00Z'),
    });
    expect(gcal).toContain('https://calendar.google.com/calendar/render?');
    expect(gcal).toContain('20261215T120000Z%2F20261215T130000Z');
  });

  it('builds symmetric direct conversation keys', () => {
    expect(buildDirectKey('b-id', 'a-id')).toBe('a-id:b-id');
    expect(buildDirectKey('a-id', 'b-id')).toBe('a-id:b-id');
  });

  it('requires authentication and validates payloads on /connections and /sessions', async () => {
    const unauth = await request(app).get('/api/v1/sessions');
    expect(unauth.status).toBe(401);

    const token = signAccessToken(
      { sub: '11111111-1111-1111-1111-111111111111', role: 'student', email: 'a@nit.edu' },
      testEnv.JWT_ACCESS_SECRET,
    );

    const badConn = await request(app)
      .post('/api/v1/connections')
      .set('Authorization', `Bearer ${token}`)
      .send({ addresseeId: 'not-a-uuid' });
    expect(badConn.status).toBe(400);

    const badSession = await request(app)
      .post('/api/v1/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Hi', startsAt: 'bad-date', endsAt: 'bad-date' });
    expect(badSession.status).toBe(400);
  });
});
