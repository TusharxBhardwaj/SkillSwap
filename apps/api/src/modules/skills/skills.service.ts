import type { Pool } from 'pg';
import type { SuggestSkillInput, UserSkillItemInput } from '@skillswap/shared';
import { withTransaction } from '../../db/tx.js';
import { ValidationError, ConflictError } from '../../middleware/errorHandler.js';
import { MatchingRepository } from '../matching/matching.repository.js';
import { UsersRepository } from '../users/users.repository.js';
import { computeProfileCompletion } from '../users/users.service.js';
import { SkillsRepository } from './skills.repository.js';

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export class SkillsService {
  private readonly repo: SkillsRepository;
  private readonly usersRepo: UsersRepository;
  private readonly matchingRepo: MatchingRepository;

  constructor(private readonly pool: Pool) {
    this.repo = new SkillsRepository(pool);
    this.usersRepo = new UsersRepository(pool);
    this.matchingRepo = new MatchingRepository(pool);
  }

  async listCategories() {
    return this.repo.listCategories();
  }

  async listSkills(filter: { categoryId?: string; q?: string }) {
    return this.repo.listSkills(filter);
  }

  async getTrendingSkills(limit = 10) {
    return this.repo.getTrendingSkills(limit);
  }

  async suggestSkill(input: SuggestSkillInput) {
    const slug = slugify(input.name);
    if (!slug) {
      throw new ValidationError('Invalid skill name');
    }
    try {
      return await this.repo.createSkillSuggestion({
        name: input.name,
        slug,
        categoryId: input.categoryId,
        aliases: input.aliases ?? [],
      });
    } catch (err) {
      if (typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505') {
        throw new ConflictError('SKILL_EXISTS', 'A skill with this name already exists');
      }
      throw err;
    }
  }

  async getMySkills(userId: string) {
    return this.repo.getUserSkills(userId);
  }

  async replaceMySkills(userId: string, items: UserSkillItemInput[]) {
    const seen = new Set<string>();
    let teachCount = 0;
    let learnCount = 0;

    for (const item of items) {
      const key = `${item.skillId}:${item.kind}`;
      if (seen.has(key)) {
        throw new ValidationError('Duplicate skill and kind combination');
      }
      seen.add(key);
      if (item.kind === 'teach') teachCount += 1;
      else learnCount += 1;
    }

    if (teachCount > 15 || learnCount > 15) {
      throw new ValidationError('You can list at most 15 skills to teach and 15 skills to learn');
    }

    const uniqueIds = [...new Set(items.map((i) => i.skillId))];
    const activeIds = await this.repo.verifyActiveSkillIds(uniqueIds);
    for (const id of uniqueIds) {
      if (!activeIds.has(id)) {
        throw new ValidationError(`Skill ${id} is not an active taxonomy skill`);
      }
    }

    const profile = await this.usersRepo.getFullProfile(userId);
    const counts = await this.usersRepo.getSkillAndAvailabilityCounts(userId);

    await withTransaction(this.pool, async (client) => {
      await this.repo.replaceUserSkills(client, userId, items);
      if (profile) {
        const completion = computeProfileCompletion(profile, {
          teachCount,
          learnCount,
          availCount: counts.availCount,
        });
        await client.query('UPDATE profiles SET profile_completion = $2 WHERE user_id = $1', [
          userId,
          completion,
        ]);
      }
    });
    await this.matchingRepo.invalidateUserCache(userId).catch(() => undefined);

    return this.repo.getUserSkills(userId);
  }
}
