import { useMutation, useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ErrorState,
  MatchRing,
  ProgressBar,
  RatingStars,
  Skeleton,
  useToast,
} from '../../design-system';
import { API_BASE_URL, ApiClientError, apiFetch } from '../../lib/api';

interface PublicProfile {
  userId: string;
  verifiedStudent: boolean;
  institutionName: string | null;
  timezone: string;
  displayName: string;
  avatarUrl: string | null;
  department: string | null;
  academicYear: string | null;
  bio: string;
  preferredFormats: string[];
  languages: string[];
}

interface MatchExplanation {
  score: number;
  label: string;
  components: Array<{ key: string; label: string; weight: number; points: number }>;
  explanation: string[];
}

export function PublicProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { notify } = useToast();

  const profileQuery = useQuery({
    queryKey: ['public-profile', id],
    queryFn: () => apiFetch<{ profile: PublicProfile }>(`/api/v1/users/${id}`),
    enabled: Boolean(id),
  });

  const matchQuery = useQuery({
    queryKey: ['match-explanation', id],
    queryFn: () => apiFetch<MatchExplanation>(`/api/v1/matches/${id}/explanation`),
    enabled: Boolean(id),
  });

  const reviewsQuery = useQuery({
    queryKey: ['user-reviews', id],
    queryFn: () =>
      apiFetch<{
        reputation: { score: number; reviewCount: number; completedSessions: number };
        reviews: Array<{ id: string; reviewerName: string; rating: number; comment: string; createdAt: string }>;
      }>(`/api/v1/users/${id}/reviews`),
    enabled: Boolean(id),
  });

  const connectMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/connections', {
        method: 'POST',
        body: JSON.stringify({ addresseeId: id }),
      }),
    onSuccess: () => notify({ title: 'Connection request sent', variant: 'success' }),
    onError: (err) =>
      notify({
        title: 'Unable to connect',
        description: err instanceof ApiClientError ? err.message : 'Request failed',
        variant: 'danger',
      }),
  });

  const blockMutation = useMutation({
    mutationFn: () => apiFetch(`/api/v1/blocks/${id}`, { method: 'POST' }),
    onSuccess: () => notify({ title: 'User blocked', variant: 'default' }),
  });

  if (profileQuery.isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (profileQuery.isError || !profileQuery.data) {
    return <ErrorState message="Profile not found or unavailable." />;
  }

  const p = profileQuery.data.profile;
  const m = matchQuery.data;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar
            name={p.displayName}
            src={p.avatarUrl ? `${API_BASE_URL}${p.avatarUrl}` : null}
            size="lg"
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold text-text">{p.displayName}</h1>
              {p.verifiedStudent && <Badge variant="primary">Verified Student</Badge>}
            </div>
            <p className="text-xs text-muted">
              {[p.department, p.academicYear, p.institutionName, p.timezone].filter(Boolean).join(' • ')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {m && <MatchRing score={m.score} label={m.label} />}
          <Button size="sm" loading={connectMutation.isPending} onClick={() => connectMutation.mutate()}>
            Connect
          </Button>
          <Button size="sm" variant="ghost" loading={blockMutation.isPending} onClick={() => blockMutation.mutate()}>
            Block
          </Button>
        </div>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="text-base font-semibold text-text">About</h2>
          <p className="text-sm text-muted">{p.bio || 'No bio provided yet.'}</p>
          <div className="flex flex-wrap gap-1.5 pt-2">
            {p.preferredFormats.map((f) => (
              <Badge key={f} variant="neutral">
                {f}
              </Badge>
            ))}
            {p.languages.map((l) => (
              <Badge key={l} variant="primary">
                {l}
              </Badge>
            ))}
          </div>
        </Card>

        {m && (
          <Card className="space-y-3">
            <h2 className="text-base font-semibold text-text">Why you match</h2>
            <ul className="space-y-1 text-xs text-muted">
              {m.explanation.map((line, i) => (
                <li key={i}>• {line}</li>
              ))}
            </ul>
            <div className="space-y-2 pt-2">
              {m.components.map((c) => (
                <ProgressBar
                  key={c.key}
                  value={c.points}
                  max={c.weight}
                  label={`${c.label} (${c.points}/${c.weight})`}
                />
              ))}
            </div>
          </Card>
        )}
      </div>

      {reviewsQuery.data && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-text">Reputation &amp; Reviews</h2>
            <div className="flex items-center gap-2">
              <RatingStars rating={reviewsQuery.data.reputation.score} showValue />
              <span className="text-xs text-muted">
                ({reviewsQuery.data.reputation.reviewCount} reviews •{' '}
                {reviewsQuery.data.reputation.completedSessions} sessions)
              </span>
            </div>
          </div>
          {reviewsQuery.data.reviews.length === 0 ? (
            <p className="text-xs text-muted">No visible reviews yet.</p>
          ) : (
            <ul className="space-y-2">
              {reviewsQuery.data.reviews.map((r) => (
                <li key={r.id} className="rounded-control border border-border p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-text">{r.reviewerName}</span>
                    <RatingStars rating={r.rating} />
                  </div>
                  {r.comment && <p className="mt-1 text-xs text-muted">{r.comment}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
