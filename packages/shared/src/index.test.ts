import { describe, expect, it } from 'vitest';
import { apiErrorSchema, healthResponseSchema, pingResponseSchema } from './index.js';

describe('shared schemas', () => {
  it('validates a valid PingResponse', () => {
    const parsed = pingResponseSchema.parse({
      ok: true,
      service: 'skillswap-api',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
      environment: 'development',
    });
    expect(parsed.ok).toBe(true);
    expect(parsed.service).toBe('skillswap-api');
  });

  it('rejects an invalid PingResponse', () => {
    const result = pingResponseSchema.safeParse({
      ok: false,
      service: 'wrong',
    });
    expect(result.success).toBe(false);
  });

  it('validates HealthResponse and ApiErrorResponse', () => {
    expect(
      healthResponseSchema.safeParse({
        status: 'ok',
        uptimeSeconds: 1.5,
        timestamp: new Date().toISOString(),
      }).success,
    ).toBe(true);

    expect(
      apiErrorSchema.safeParse({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid input',
          requestId: 'req-123',
        },
      }).success,
    ).toBe(true);
  });
});
