import { z } from 'zod';

export const groupVisibilitySchema = z.enum(['public', 'private']);
export const groupMemberRoleSchema = z.enum(['owner', 'admin', 'member']);

export const createGroupSchema = z.object({
  name: z.string().trim().min(3, 'Group name must be at least 3 characters').max(80),
  description: z.string().trim().max(1000).default(''),
  visibility: groupVisibilitySchema.default('public'),
  institutionId: z.string().uuid().optional(),
});

export const updateGroupSchema = createGroupSchema.partial();

export const inviteGroupMemberSchema = z.object({
  userId: z.string().uuid(),
});

export const updateGroupMemberRoleSchema = z.object({
  role: groupMemberRoleSchema,
});

export const createGroupPostSchema = z.object({
  body: z.string().trim().min(1, 'Post cannot be empty').max(5000),
});

export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;
