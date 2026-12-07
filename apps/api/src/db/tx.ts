import type { Pool, PoolClient } from 'pg';
import { AppError } from '../middleware/errorHandler.js';

export async function withTransaction<T>(
  pool: Pool,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export function mapPgError(err: unknown): AppError | null {
  if (typeof err !== 'object' || err === null) return null;
  const pgErr = err as { code?: string; constraint?: string; message?: string };

  switch (pgErr.code) {
    case '23P01':
      return new AppError(409, 'SESSION_CONFLICT', 'Requested time slot conflicts with an existing booking');
    case '23505':
      return new AppError(409, 'CONFLICT', 'Resource already exists', {
        constraint: pgErr.constraint ?? 'unknown',
      });
    case '23503':
      return new AppError(400, 'INVALID_REFERENCE', 'Referenced resource does not exist');
    case '23514':
      return new AppError(400, 'CONSTRAINT_VIOLATION', 'Input violates database integrity constraint');
    case 'ECONNREFUSED':
    case '57P01':
    case '57P03':
      return new AppError(503, 'DB_UNAVAILABLE', 'Database is temporarily unavailable');
    default:
      return null;
  }
}
