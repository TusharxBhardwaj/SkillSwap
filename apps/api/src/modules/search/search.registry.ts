import type { SearchQueryInput } from '@skillswap/shared';

export interface SearchResultItem {
  id: string;
  type: 'student' | 'skill' | 'group' | 'mentor';
  title: string;
  subtitle: string;
  score: number;
  metadata?: Record<string, unknown>;
}

export type SearchProviderFn = (
  viewerUserId: string,
  query: SearchQueryInput,
) => Promise<SearchResultItem[]>;

export class SearchProviderRegistry {
  private readonly providers = new Map<string, SearchProviderFn>();

  register(type: 'students' | 'skills' | 'groups' | 'mentors', fn: SearchProviderFn): void {
    this.providers.set(type, fn);
  }

  getProviders(requestedType: SearchQueryInput['type']): Array<[string, SearchProviderFn]> {
    if (requestedType === 'all') {
      return [...this.providers.entries()];
    }
    const fn = this.providers.get(requestedType);
    return fn ? [[requestedType, fn]] : [];
  }
}
