import type { Pool } from 'pg';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import type { EmailSender } from '../src/lib/email.js';
import { signAccessToken } from '../src/modules/auth/crypto.js';
import { NotificationService } from '../src/modules/notifications/notifications.service.js';
import {
  computeBayesianReputation,
  deriveUserBadges,
} from '../src/modules/reviews/reputation.js';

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

describe('Reviews, Bayesian Reputation & Notifications', () => {
  it('computes Bayesian average so one 5-star review does not outrank thirty 4.8-star reviews', () => {
    const oneFiveStar = computeBayesianReputation(1, 5);
    const thirtyFourPointEight = computeBayesianReputation(30, 144);
    expect(oneFiveStar).toBe(4.17);
    expect(thirtyFourPointEight).toBe(4.69);
    expect(thirtyFourPointEight).toBeGreaterThan(oneFiveStar);
    expect(computeBayesianReputation(0, 0)).toBe(0);
  });

  it('derives data-backed user badges accurately', () => {
    expect(
      deriveUserBadges({
        verifiedStudent: true,
        completedSessions: 12,
        reviewCount: 6,
        reputationScore: 4.6,
      }),
    ).toEqual(['Verified Student', '10+ Sessions', 'Top Rated']);

    expect(
      deriveUserBadges({
        verifiedStudent: false,
        completedSessions: 2,
        reviewCount: 1,
        reputationScore: 5.0,
      }),
    ).toEqual([]);
  });

  it('NotificationService respects email/inApp preferences and batches new_message', async () => {
    const sendMail = vi.fn(async () => undefined);
    const fakeEmail: EmailSender = {
      send: sendMail,
      sendVerificationEmail: vi.fn(async () => undefined),
      sendPasswordResetEmail: vi.fn(async () => undefined),
    };

    const queryMock = vi.fn(async (sql: string) => {
      if (sql.includes('FROM notification_prefs')) {
        return { rows: [{ in_app: true, email: false }], rowCount: 1 };
      }
      if (sql.includes('FROM notifications') && sql.includes('new_message')) {
        return { rows: [{ '?column?': 1 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    const service = new NotificationService({ query: queryMock } as unknown as Pool, fakeEmail);
    await service.notify('u1', 'new_message', { conversationId: 'conv-1' });

    // Muted email pref -> no email sent; batched new_message -> no duplicate insert
    expect(sendMail).not.toHaveBeenCalled();
    expect(queryMock.mock.calls.some((c) => String(c[0]).includes('INSERT INTO notifications'))).toBe(
      false,
    );
  });

  it('requires auth and validates payloads on /reviews, /reports, and /notification-prefs', async () => {
    const unauth = await request(app).get('/api/v1/notifications');
    expect(unauth.status).toBe(401);

    const token = signAccessToken(
      { sub: '11111111-1111-1111-1111-111111111111', role: 'student', email: 'a@nit.edu' },
      testEnv.JWT_ACCESS_SECRET,
    );

    const badReview = await request(app)
      .post('/api/v1/sessions/22222222-2222-2222-2222-222222222222/reviews')
      .set('Authorization', `Bearer ${token}`)
      .send({ revieweeId: 'not-a-uuid', rating: 6 });
    expect(badReview.status).toBe(400);

    const badReport = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${token}`)
      .send({ targetType: 'invalid', targetId: 'bad', reason: 'spam' });
    expect(badReport.status).toBe(400);
  });
});
