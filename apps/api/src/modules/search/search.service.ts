import type { Pool } from 'pg';
import type { SearchQueryInput } from '@skillswap/shared';
import { buildOffsetPage } from '../../lib/pagination.js';
import { splitHighlightSegments } from './search.ranking.js';
import { SearchProviderRegistry } from './search.registry.js';
import { SearchRepository } from './search.repository.js';

export class SearchService {
  private readonly repo: SearchRepository;
  readonly registry: SearchProviderRegistry;

  constructor(pool: Pool) {
    this.repo = new SearchRepository(pool);
    this.registry = new SearchProviderRegistry();

    this.registry.register('skills', (_viewer, q) => this.repo.searchSkills(q));
    this.registry.register('students', (viewer, q) => this.repo.searchStudents(viewer, q, false));
    this.registry.register('mentors', (viewer, q) => this.repo.searchStudents(viewer, q, true));
    this.registry.register('groups', (viewer, q) => this.repo.searchGroups(viewer, q));
  }

  async search(viewerUserId: string, query: SearchQueryInput) {
    const providers = this.registry.getProviders(query.type);
    const batches = await Promise.all(providers.map(([, fn]) => fn(viewerUserId, query)));
    const combined = batches
      .flat()
      .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
      .map((item) => ({
        ...item,
        highlights: splitHighlightSegments(item.title, query.q),
      }));

    if (query.q.trim().length > 0 && query.page === 1) {
      await this.repo.recordHistory(viewerUserId, query.q).catch(() => undefined);
    }

    const total = combined.length;
    const start = (query.page - 1) * query.limit;
    const items = combined.slice(start, start + query.limit);

    return buildOffsetPage(items, query.page, query.limit, total);
  }

  async suggest(viewerUserId: string, q: string) {
    return this.repo.suggest(viewerUserId, q);
  }

  async getHistory(userId: string) {
    return this.repo.getHistory(userId);
  }

  async clearHistory(userId: string) {
    await this.repo.clearHistory(userId);
  }
}
