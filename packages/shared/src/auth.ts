import { z } from 'zod';

export const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password must be at most 128 characters');

export const registerSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(255),
  password: passwordSchema,
  displayName: z.string().trim().min(2, 'Display name must be at least 2 characters').max(80),
  timezone: z.string().trim().min(1).max(100).default('UTC'),
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: 'You must confirm eligibility and accept the terms' }),
  }),
});

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(255),
  password: z.string().min(1, 'Password is required').max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(16, 'Invalid verification token').max(256),
});

export const resendVerificationSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(255),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(255),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, 'Invalid reset token').max(256),
  newPassword: passwordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  newPassword: passwordSchema,
});

export const userRoleSchema = z.enum(['student', 'moderator', 'admin']);
export type UserRole = z.infer<typeof userRoleSchema>;

export const authUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  role: userRoleSchema,
  status: z.enum(['active', 'suspended', 'deleted']),
  emailVerified: z.boolean(),
  verifiedStudent: z.boolean(),
  institutionName: z.string().nullable(),
  timezone: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  profileCompletion: z.number().int().min(0).max(100),
});

export type AuthUser = z.infer<typeof authUserSchema>;
