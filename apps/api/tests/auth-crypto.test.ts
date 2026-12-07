import { describe, expect, it } from 'vitest';
import {
  evaluatePasswordStrength,
  generateOpaqueToken,
  hashPassword,
  hashToken,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
} from '../src/modules/auth/crypto.js';
import { computeProfileCompletion } from '../src/modules/users/users.service.js';

describe('Auth crypto & password policy', () => {
  it('hashes and verifies passwords with Argon2id', async () => {
    const hash = await hashPassword('StrongPass123!');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'StrongPass123!')).toBe(true);
    expect(await verifyPassword(hash, 'WrongPassword')).toBe(false);
  });

  it('signs and verifies JWT access tokens and rejects tampered tokens', () => {
    const secret = 'test-access-secret-at-least-32-chars';
    const token = signAccessToken(
      { sub: '11111111-1111-1111-1111-111111111111', role: 'student', email: 'a@nit.edu' },
      secret,
    );
    const decoded = verifyAccessToken(token, secret);
    expect(decoded.sub).toBe('11111111-1111-1111-1111-111111111111');
    expect(decoded.role).toBe('student');

    expect(() => verifyAccessToken(token, 'wrong-secret-key-at-least-32-chars')).toThrow();
    expect(() => verifyAccessToken(`${token}tamper`, secret)).toThrow();
  });

  it('generates 32-byte opaque tokens and deterministic SHA-256 hashes', () => {
    const t1 = generateOpaqueToken();
    const t2 = generateOpaqueToken();
    expect(t1).toHaveLength(64);
    expect(t1).not.toBe(t2);
    expect(hashToken(t1)).toHaveLength(64);
    expect(hashToken(t1)).toBe(hashToken(t1));
  });

  it('evaluates password strength policy accurately', () => {
    expect(evaluatePasswordStrength('short').meetsPolicy).toBe(false);
    expect(evaluatePasswordStrength('alllowercase10').meetsPolicy).toBe(true);
    expect(evaluatePasswordStrength('StrongPass123!').score).toBe(4);
  });

  it('computes server-side profile completion percentage', () => {
    expect(
      computeProfileCompletion(
        {
          display_name: 'Aisha',
          bio: 'Computer science student passionate about Python and UI design.',
          avatar_url: '/uploads/avatars/a.webp',
          department: 'CS',
          preferred_formats: ['video'],
          languages: ['English'],
        },
        { teachCount: 1, learnCount: 1, availCount: 1 },
      ),
    ).toBe(100);
  });
});
