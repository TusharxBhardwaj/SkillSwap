import { z } from 'zod';

export const createConnectionSchema = z.object({
  addresseeId: z.string().uuid(),
  message: z.string().trim().max(500).optional(),
});

export const respondConnectionSchema = z.object({
  action: z.enum(['accept', 'decline', 'cancel']),
});

export type CreateConnectionInput = z.infer<typeof createConnectionSchema>;
export type RespondConnectionInput = z.infer<typeof respondConnectionSchema>;
