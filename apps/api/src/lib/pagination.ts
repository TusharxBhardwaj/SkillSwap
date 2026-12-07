import { z } from 'zod';

export const offsetPaginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export interface OffsetPage<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function buildOffsetPage<T>(
  items: T[],
  page: number,
  limit: number,
  total: number,
): OffsetPage<T> {
  return {
    items,
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export const cursorPaginationSchema = z.object({
  before: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | number | null;
  hasMore: boolean;
}

export function buildCursorPage<T>(
  rows: T[],
  limit: number,
  getCursor: (item: T) => string | number,
): CursorPage<T> {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: hasMore && last ? getCursor(last) : null,
    hasMore,
  };
}
