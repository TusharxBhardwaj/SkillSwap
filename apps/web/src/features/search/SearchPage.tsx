import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search as SearchIcon, Trash2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
} from '../../design-system';
import { apiFetch } from '../../lib/api';

interface HighlightSegment {
  text: string;
  matched: boolean;
}

interface SearchResult {
  id: string;
  type: 'student' | 'skill' | 'group' | 'mentor';
  title: string;
  subtitle: string;
  score: number;
  highlights: HighlightSegment[];
}

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const q = params.get('q') ?? '';
  const type = params.get('type') ?? 'all';
  const [inputVal, setInputVal] = React.useState(q);

  React.useEffect(() => {
    setInputVal(q);
  }, [q]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['global-search', q, type],
    queryFn: ({ signal }) =>
      apiFetch<{ items: SearchResult[]; total: number }>(
        `/api/v1/search?q=${encodeURIComponent(q)}&type=${encodeURIComponent(type)}`,
        { signal },
      ),
    enabled: q.trim().length > 0 || type === 'mentors',
  });

  const { data: historyData } = useQuery({
    queryKey: ['search-history'],
    queryFn: () => apiFetch<{ history: Array<{ id: string; query: string }> }>('/api/v1/search/history'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setParams({ q: inputVal.trim(), type });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="flex-1">
          <Input
            label="Search SkillSwap"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            placeholder="Search students, skills (e.g. Python), or mentors..."
            leftIcon={<SearchIcon className="h-4 w-4" strokeWidth={1.5} />}
          />
        </div>
        <div className="flex items-end">
          <Button type="submit">Search</Button>
        </div>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        {(['all', 'students', 'skills', 'groups', 'mentors'] as const).map((t) => (
          <Chip
            key={t}
            selected={type === t}
            onClick={() => setParams({ q, type: t })}
          >
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </Chip>
        ))}
      </div>

      {!q.trim() && (historyData?.history.length ?? 0) > 0 && (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-text">Recent searches</h2>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                await apiFetch('/api/v1/search/history', { method: 'DELETE' });
                queryClient.invalidateQueries({ queryKey: ['search-history'] });
              }}
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
              Clear
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {historyData!.history.map((h) => (
              <Chip key={h.id} onClick={() => setParams({ q: h.query, type })}>
                {h.query}
              </Chip>
            ))}
          </div>
        </Card>
      )}

      {isLoading && (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      )}

      {isError && (
        <ErrorState message="Unable to run search right now." onRetry={() => refetch()} />
      )}

      {!isLoading && !isError && data && data.items.length === 0 && (
        <EmptyState
          title="No matching results"
          description="Try a broader term or switch category filters."
        />
      )}

      {!isLoading && data && data.items.length > 0 && (
        <ul className="space-y-3">
          {data.items.map((item) => (
            <li key={`${item.type}-${item.id}`}>
              <Card interactive className="flex items-center justify-between gap-4 p-4">
                <div>
                  <p className="text-sm font-semibold text-text">
                    {item.highlights.map((seg, idx) =>
                      seg.matched ? (
                        <mark key={idx} className="rounded bg-accent-soft px-0.5 text-text">
                          {seg.text}
                        </mark>
                      ) : (
                        <span key={idx}>{seg.text}</span>
                      ),
                    )}
                  </p>
                  <p className="text-xs text-muted">{item.subtitle}</p>
                </div>
                <Badge variant={item.type === 'skill' ? 'primary' : 'neutral'}>{item.type}</Badge>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
