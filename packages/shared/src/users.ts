import { z } from 'zod';

const safeHttpUrl = z
  .string()
  .trim()
  .url('Must be a valid URL')
  .refine((u) => u.startsWith('https://') || u.startsWith('http://'), {
    message: 'URL must start with http:// or https://',
  });

export const preferredFormatSchema = z.enum(['video', 'chat', 'in_person', 'async']);
export type PreferredFormat = z.infer<typeof preferredFormatSchema>;

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  department: z.string().trim().max(100).nullable().optional(),
  academicYear: z.string().trim().max(40).nullable().optional(),
  bio: z.string().trim().max(1000).optional(),
  experienceLevel: z.string().trim().max(50).nullable().optional(),
  preferredFormats: z.array(preferredFormatSchema).max(4).optional(),
  languages: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  links: z
    .object({
      github: safeHttpUrl.optional(),
      linkedin: safeHttpUrl.optional(),
      portfolio: safeHttpUrl.optional(),
    })
    .optional(),
  isDiscoverable: z.boolean().optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const availabilitySlotSchema = z
  .object({
    weekday: z.number().int().min(0).max(6),
    startMinute: z.number().int().min(0).max(1439),
    endMinute: z.number().int().min(1).max(1440),
  })
  .refine((s) => s.endMinute > s.startMinute, {
    message: 'End time must be after start time',
  });

export const putAvailabilitySchema = z.object({
  slots: z.array(availabilitySlotSchema).max(35),
});

export type AvailabilitySlotInput = z.infer<typeof availabilitySlotSchema>;

export const updateSettingsSchema = z.object({
  timezone: z.string().trim().min(1).max(100).optional(),
  isDiscoverable: z.boolean().optional(),
});

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
