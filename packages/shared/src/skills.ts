import { z } from 'zod';

export const userSkillKindSchema = z.enum(['teach', 'learn']);

export const userSkillItemSchema = z.object({
  skillId: z.string().uuid(),
  kind: userSkillKindSchema,
  proficiency: z.number().int().min(1).max(5),
  notes: z.string().trim().max(300).nullable().optional(),
});

export type UserSkillItemInput = z.infer<typeof userSkillItemSchema>;

export const putMySkillsSchema = z.object({
  skills: z.array(userSkillItemSchema).max(30),
});

export const suggestSkillSchema = z.object({
  name: z.string().trim().min(2, 'Skill name must be at least 2 characters').max(80),
  categoryId: z.string().uuid(),
  aliases: z.array(z.string().trim().min(1).max(60)).max(10).optional(),
});

export type SuggestSkillInput = z.infer<typeof suggestSkillSchema>;
