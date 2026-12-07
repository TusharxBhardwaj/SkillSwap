import { z } from 'zod';

export const sessionStatusSchema = z.enum([
  'requested',
  'confirmed',
  'declined',
  'cancelled',
  'completed',
  'no_show',
]);

export type SessionStatus = z.infer<typeof sessionStatusSchema>;

export const createSessionSchema = z.object({
  kind: z.enum(['one_to_one', 'group']).default('one_to_one'),
  participantId: z.string().uuid().optional(),
  groupId: z.string().uuid().optional(),
  skillId: z.string().uuid().optional(),
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  description: z.string().trim().max(1000).default(''),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  capacity: z.number().int().min(2).max(50).optional(),
  meetingUrl: z
    .string()
    .trim()
    .url('Meeting link must be a valid URL')
    .refine((u) => u.startsWith('https://') || u.startsWith('http://'), 'Must be http(s) URL')
    .optional(),
});

export type CreateSessionInput = z.infer<typeof createSessionSchema>;

export const respondSessionSchema = z.object({
  response: z.enum(['accepted', 'declined']),
  version: z.number().int().positive(),
});

export const rescheduleSessionSchema = z.object({
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  version: z.number().int().positive(),
});

export const sessionActionVersionSchema = z.object({
  version: z.number().int().positive(),
  reason: z.string().trim().max(300).optional(),
});
