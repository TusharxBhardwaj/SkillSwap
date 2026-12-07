import type { Pool } from 'pg';
import { buildOffsetPage } from '../../lib/pagination.js';
import { NotFoundError } from '../../middleware/errorHandler.js';
import { scorePair } from './engine.js';
import { MatchingRepository } from './matching.repository.js';

export interface MatchesFilter {
  skill?: string;
  format?: string;
  minScore?: number;
  sort?: 'score' | 'newest';
  page: number;
  limit: number;
}

export class MatchingService {
  private readonly repo: MatchingRepository;

  constructor(pool: Pool) {
    this.repo = new MatchingRepository(pool);
  }

  async recomputeForUser(viewerId: string, topK = 50): Promise<void> {
    const viewer = await this.repo.loadProfile(viewerId);
    if (!viewer) return;

    const candidateIds = await this.repo.findCandidateIds(viewerId, 200);
    const scored: Array<{ candidateId: string; result: ReturnType<typeof scorePair> }> = [];

    for (const cid of candidateIds) {
      const candidate = await this.repo.loadProfile(cid);
      if (!candidate) continue;
      candidate.positiveSharedSessions = await this.repo.getPositiveSharedSessionCount(viewerId, cid);
      const result = scorePair(viewer, candidate);
      scored.push({ candidateId: cid, result });
    }

    scored.sort((a, b) => b.result.score - a.result.score);
    await this.repo.saveCachedMatchScores(viewerId, scored.slice(0, topK));
  }

  async getMatches(viewerId: string, filter: MatchesFilter) {
    let cached = await this.repo.getCachedMatches(viewerId);
    if (cached.length === 0) {
      await this.recomputeForUser(viewerId);
      cached = await this.repo.getCachedMatches(viewerId);
    }

    let items = cached;
    if (filter.skill) {
      const q = filter.skill.toLowerCase();
      items = items.filter(
        (m) =>
          m.result.matchedLearnFromCandidate.some((s) => s.toLowerCase().includes(q)) ||
          m.result.matchedTeachToCandidate.some((s) => s.toLowerCase().includes(q)),
      );
    }
    if (filter.format) {
      items = items.filter((m) => m.preferredFormats.includes(filter.format!));
    }
    if (filter.minScore !== undefined) {
      items = items.filter((m) => m.result.score >= filter.minScore!);
    }

    if (filter.sort === 'newest') {
      items = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } else {
      items = [...items].sort((a, b) => b.result.score - a.result.score);
    }

    const total = items.length;
    const start = (filter.page - 1) * filter.limit;
    const paged = items.slice(start, start + filter.limit);

    return buildOffsetPage(paged, filter.page, filter.limit, total);
  }

  async getExplanation(viewerId: string, candidateId: string) {
    if (viewerId === candidateId) {
      throw new NotFoundError('Match explanation not available for self');
    }
    const hidden = await this.repo.isPairBlockedOrHidden(viewerId, candidateId);
    if (hidden) {
      throw new NotFoundError('User not found');
    }

    const [viewer, candidate, sharedSessions] = await Promise.all([
      this.repo.loadProfile(viewerId),
      this.repo.loadProfile(candidateId),
      this.repo.getPositiveSharedSessionCount(viewerId, candidateId),
    ]);

    if (!viewer || !candidate) {
      throw new NotFoundError('User not found');
    }

    candidate.positiveSharedSessions = sharedSessions;
    return {
      candidateId: candidate.userId,
      displayName: candidate.displayName,
      ...scorePair(viewer, candidate),
    };
  }
}
