import { z } from 'zod';

export const createReviewSchema = z.object({
  revieweeId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).default(''),
});

export const reportTargetTypeSchema = z.enum(['user', 'message', 'post', 'group', 'review']);
export const reportReasonSchema = z.enum([
  'spam',
  'harassment',
  'inappropriate',
  'fake_profile',
  'other',
]);

export const createReportSchema = z.object({
  targetType: reportTargetTypeSchema,
  targetId: z.string().uuid(),
  reason: reportReasonSchema,
  details: z.string().trim().max(1000).default(''),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type CreateReportInput = z.infer<typeof createReportSchema>;
