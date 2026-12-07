import { z } from 'zod';

export const sendMessageSchema = z.object({
  conversationId: z.string().uuid(),
  body: z.string().trim().min(1, 'Message cannot be empty').max(4000, 'Message too long'),
  clientMsgId: z.string().trim().min(1).max(128),
});

export type SendMessageInput = z.infer<typeof sendMessageSchema>;

export const markReadSchema = z.object({
  lastReadMessageId: z.number().int().positive(),
});

export const messageHistoryQuerySchema = z.object({
  before: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
