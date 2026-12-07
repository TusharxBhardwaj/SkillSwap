import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  MatchRing,
  ProgressBar,
  Select,
  Skeleton,
} from '../../design-system';
import { API_BASE_URL, apiFetch } from '../../lib/api';

interface MatchBreakdownComponent {
  key: string;
  label: string;
  weight: number;
  rawRatio: number;
  points: number;
}

interface MatchItem {
  candidateId: string;
  displayName: string;
  avatarUrl: string | null;
  department: string | null;
  institutionName: string | null;
  verifiedStudent: boolean;
  result: {
    score: number;
    label: 'Mutual swap' | 'Mentor match' | 'Discovery match';
    components: MatchBreakdownComponent[];
    explanation: string[];
    overlapMinutesPerWeek: number;
    matchedTeachToCandidate: string[];
    matchedLearnFromCandidate: string[];
  };
}

export function MatchesPage() {
  const [skill, setSkill] = React.useState('');
  const [format, setFormat] = React.useState('all');
  const [sort, setSort] = React.useState('score');
  const [selected, setSelected] = React.useState<MatchItem | null>(null);

  const queryParams = new URLSearchParams({ sort });
  if (skill.trim()) queryParams.set('skill', skill.trim());
  if (format !== 'all') queryParams.set('format', format);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['matches', skill, format, sort],
    queryFn: () => apiFetch<{ items: MatchItem[]; total: number }>(`/api/v1/matches?${queryParams}`),
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold text-text">Your Peer Matches</h1>
        <p className="text-sm text-muted">
          Ranked using transparent, rule-based weighted scoring across skills, availability, and format.
        </p>
      </div>

      <Card className="grid gap-4 sm:grid-cols-3">
        <Input
          label="Filter by skill"
          value={skill}
          onChange={(e) => setSkill(e.target.value)}
          placeholder="e.g. Python"
        />
        <Select
          label="Format"
          value={format}
          onValueChange={setFormat}
          options={[
            { value: 'all', label: 'Any format' },
            { value: 'video', label: 'Video' },
            { value: 'in_person', label: 'In person' },
            { value: 'chat', label: 'Chat' },
          ]}
        />
        <Select
          label="Sort by"
          value={sort}
          onValueChange={setSort}
          options={[
            { value: 'score', label: 'Best match' },
            { value: 'newest', label: 'Newest members' },
          ]}
        />
      </Card>

      {isLoading && (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      )}

      {isError && (
        <ErrorState message="Unable to load matches right now." onRetry={() => refetch()} />
      )}

      {!isLoading && !isError && data && data.items.length === 0 && (
        <EmptyState
          title="No matches found yet"
          description="Add skills you can teach and want to learn in your profile so we can compute reciprocal matches."
        />
      )}

      {!isLoading && data && data.items.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {data.items.map((item) => (
            <Card key={item.candidateId} interactive className="flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar
                    name={item.displayName}
                    src={item.avatarUrl ? `${API_BASE_URL}${item.avatarUrl}` : null}
                    size="md"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        to={`/app/users/${item.candidateId}`}
                        className="text-base font-semibold text-text hover:underline"
                      >
                        {item.displayName}
                      </Link>
                      {item.verifiedStudent && <Badge variant="primary">Verified</Badge>}
                      <Badge variant={item.result.label === 'Mutual swap' ? 'accent' : 'neutral'}>
                        {item.result.label}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted">
                      {[item.department, item.institutionName].filter(Boolean).join(' • ') || 'Student'}
                    </p>
                  </div>
                </div>
                <MatchRing score={item.result.score} size="sm" />
              </div>

              <ul className="space-y-1 text-xs text-muted">
                {item.result.explanation.map((line, i) => (
                  <li key={i}>• {line}</li>
                ))}
              </ul>

              <div className="flex items-center justify-between border-t border-border pt-3">
                <Button variant="ghost" size="sm" onClick={() => setSelected(item)}>
                  Why you match
                </Button>
                <Link to={`/app/users/${item.candidateId}`}>
                  <Button variant="secondary" size="sm">
                    View profile
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={selected ? `Why you match with ${selected.displayName}` : 'Match breakdown'}
        description="Rule-based weighted score breakdown (total 100 points; one-way Mentor matches capped at 60)."
      >
        {selected && (
          <div className="space-y-3">
            {selected.result.components.map((comp) => (
              <ProgressBar
                key={comp.key}
                value={comp.points}
                max={comp.weight}
                label={`${comp.label} (${comp.points} / ${comp.weight} pts)`}
              />
            ))}
          </div>
        )}
      </Dialog>
    </div>
  );
}
