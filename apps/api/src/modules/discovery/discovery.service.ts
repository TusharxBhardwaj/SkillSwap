import type { Pool } from 'pg';
import { GroupsRepository } from '../groups/groups.repository.js';
import { SkillsRepository } from '../skills/skills.repository.js';
import { DiscoveryRepository } from './discovery.repository.js';

export class DiscoveryService {
  private readonly repo: DiscoveryRepository;
  private readonly skillsRepo: SkillsRepository;
  private readonly groupsRepo: GroupsRepository;

  constructor(pool: Pool) {
    this.repo = new DiscoveryRepository(pool);
    this.skillsRepo = new SkillsRepository(pool);
    this.groupsRepo = new GroupsRepository(pool);
  }

  async getHome(viewerUserId: string) {
    const [
      recommendedStudents,
      trendingSkills,
      popularCategories,
      recentlyJoined,
      availablePartners,
      suggestedGroups,
    ] = await Promise.all([
      this.repo.getInterimRecommendedStudents(viewerUserId, 6),
      this.skillsRepo.getTrendingSkills(8),
      this.repo.getPopularCategories(8),
      this.repo.getRecentlyJoined(viewerUserId, 6),
      this.repo.getAvailablePartners(viewerUserId, 6),
      this.groupsRepo.listVisibleGroups(viewerUserId, { visibility: 'public' }),
    ]);

    return {
      recommendedStudents,
      trendingSkills,
      popularCategories,
      recentlyJoined,
      availablePartners,
      suggestedGroups: suggestedGroups.slice(0, 4),
    };
  }
}
