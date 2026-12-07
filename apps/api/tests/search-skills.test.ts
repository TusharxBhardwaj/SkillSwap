import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { signAccessToken } from '../src/modules/auth/crypto.js';
import { computeMatchRank, splitHighlightSegments } from '../src/modules/search/search.ranking.js';
import { SearchProviderRegistry } from '../src/modules/search/search.registry.js';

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

describe('Search ranking, highlighting & Skills/Search API guards', () => {
  it('ranks exact > prefix > substring > trigram > full-text', () => {
    const exact = computeMatchRank('Python', 'python');
    const prefix = computeMatchRank('Python Programming', 'python');
    const substr = computeMatchRank('Intro to Python', 'python');
    const trigram = computeMatchRank('Pyhton', 'python', 0.65);
    const fts = computeMatchRank('Data Science', 'python', 0, 0.5);

    expect(exact).toBeGreaterThan(prefix);
    expect(prefix).toBeGreaterThan(substr);
    expect(substr).toBeGreaterThan(trigram);
    expect(trigram).toBeGreaterThan(fts);
  });

  it('splits highlight segments safely without HTML injection', () => {
    const segments = splitHighlightSegments('<script>Python</script>', 'python');
    expect(segments).toEqual([
      { text: '<script>', matched: false },
      { text: 'Python', matched: true },
      { text: '</script>', matched: false },
    ]);
  });

  it('registers and filters providers in SearchProviderRegistry', () => {
    const registry = new SearchProviderRegistry();
    registry.register('skills', async () => []);
    registry.register('students', async () => []);
    expect(registry.getProviders('all')).toHaveLength(2);
    expect(registry.getProviders('skills')).toHaveLength(1);
    expect(registry.getProviders('groups')).toHaveLength(0);
  });

  it('requires auth on /me/skills, /skills/suggestions, /search, and /discovery/home', async () => {
    for (const [method, path] of [
      ['get', '/api/v1/me/skills'],
      ['put', '/api/v1/me/skills'],
      ['post', '/api/v1/skills/suggestions'],
      ['get', '/api/v1/search?q=python'],
      ['get', '/api/v1/search/suggest?q=py'],
      ['get', '/api/v1/discovery/home'],
    ] as const) {
      const res = await request(app)[method](path);
      expect(res.status).toBe(401);
    }
  });

  it('validates /search/suggest and /me/skills payloads with Zod', async () => {
    const token = signAccessToken(
      { sub: '11111111-1111-1111-1111-111111111111', role: 'student', email: 'a@nit.edu' },
      testEnv.JWT_ACCESS_SECRET,
    );

    const emptySuggest = await request(app)
      .get('/api/v1/search/suggest?q=')
      .set('Authorization', `Bearer ${token}`);
    expect(emptySuggest.status).toBe(400);
    expect(emptySuggest.body.error.code).toBe('VALIDATION_ERROR');

    const badSkills = await request(app)
      .put('/api/v1/me/skills')
      .set('Authorization', `Bearer ${token}`)
      .send({ skills: [{ skillId: 'not-a-uuid', kind: 'teach', proficiency: 9 }] });
    expect(badSkills.status).toBe(400);
    expect(badSkills.body.error.code).toBe('VALIDATION_ERROR');
  });
});
