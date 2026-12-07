import { z } from 'zod';

export const NOTIFICATION_TYPES = [
  'new_match',
  'connection_request',
  'connection_accepted',
  'session_requested',
  'session_confirmed',
  'session_rescheduled',
  'session_cancelled',
  'session_reminder',
  'new_message',
  'group_invite',
  'review_received',
  'account_event',
] as const;

export const notificationPrefItemSchema = z.object({
  type: z.enum(NOTIFICATION_TYPES),
  inApp: z.boolean(),
  email: z.boolean(),
});

export const updateNotificationPrefsSchema = z.object({
  prefs: z.array(notificationPrefItemSchema).max(20),
});
