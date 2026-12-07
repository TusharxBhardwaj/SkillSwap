import type { NextFunction, Request, Response } from 'express';
import type { Pool } from 'pg';

export function idempotencyMiddleware(pool: Pool) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const key = req.header('idempotency-key');
    if (!key) {
      next();
      return;
    }

    const userId = (req as Request & { user?: { id: string } }).user?.id ?? null;
    try {
      const existing = await pool.query<{ status_code: number; response_body: unknown }>(
        `SELECT status_code, response_body
         FROM idempotency_keys
         WHERE user_id IS NOT DISTINCT FROM $1
           AND key = $2
           AND method = $3
           AND path = $4
         LIMIT 1`,
        [userId, key, req.method, req.path],
      );

      const hit = existing.rows[0];
      if (hit) {
        res.status(hit.status_code).json(hit.response_body);
        return;
      }

      const originalJson = res.json.bind(res);
      res.json = (body: unknown) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          pool
            .query(
              `INSERT INTO idempotency_keys (user_id, key, method, path, status_code, response_body)
               VALUES ($1, $2, $3, $4, $5, $6::jsonb)
               ON CONFLICT (user_id, key, method, path) DO NOTHING`,
              [userId, key, req.method, req.path, res.statusCode, JSON.stringify(body)],
            )
            .catch(() => undefined);
        }
        return originalJson(body);
      };

      next();
    } catch (err) {
      next(err);
    }
  };
}
