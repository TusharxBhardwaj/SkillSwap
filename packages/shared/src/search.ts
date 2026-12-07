import { z } from 'zod';

export const searchTypeSchema = z.enum(['all', 'students', 'skills', 'groups', 'mentors']);
export type SearchType = z.infer<typeof searchTypeSchema>;

export const searchQuerySchema = z.object({
  q: z.string().trim().max(120).default(''),
  type: searchTypeSchema.default('all'),
  category: z.string().trim().max(80).optional(),
  institutionId: z.string().uuid().optional(),
  minLevel: z.coerce.number().int().min(1).max(5).optional(),
  format: z.enum(['video', 'chat', 'in_person', 'async']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type SearchQueryInput = z.infer<typeof searchQuerySchema>;

export const suggestQuerySchema = z.object({
  q: z.string().trim().min(1).max(80),
});
