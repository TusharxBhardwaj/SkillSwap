import { useQuery } from '@tanstack/react-query';
import { Avatar, Badge, Card, EmptyState, ErrorState, Skeleton } from '../../design-system';
import { API_BASE_URL, apiFetch } from '../../lib/api';

interface DiscoveryStudent {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  department: string | null;
  institutionName: string | null;
  verifiedStudent: boolean;
  reason: string;
}

interface DiscoveryHome {
  recommendedStudents: DiscoveryStudent[];
  trendingSkills: Array<{ id: string; name: string; category_name: string; activityCount: number }>;
  popularCategories: Array<{ id: string; name: string; slug: string; skillCount: number }>;
  recentlyJoined: DiscoveryStudent[];
  availablePartners: DiscoveryStudent[];
}

function StudentRow({ student }: { student: DiscoveryStudent }) {
  return (
    <Card interactive className="flex items-center justify-between gap-3 p-4">
      <div className="flex items-center gap-3">
        <Avatar
          name={student.displayName}
          src={student.avatarUrl ? `${API_BASE_URL}${student.avatarUrl}` : null}
          size="md"
        />
        <div>
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-text">{student.displayName}</p>
            {student.verifiedStudent && <Badge variant="primary">Verified</Badge>}
          </div>
          <p className="text-xs text-muted">
            {[student.department, student.institutionName].filter(Boolean).join(' • ') || student.reason}
          </p>
        </div>
      </div>
    </Card>
  );
}

export function DiscoverPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['discovery-home'],
    queryFn: () => apiFetch<DiscoveryHome>('/api/v1/discovery/home'),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return <ErrorState message="Unable to load discovery feed." onRetry={() => refetch()} />;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-text">Discover Peers &amp; Skills</h1>
        <p className="mt-1 text-sm text-muted">
          Explore trending campus skills, active categories, and peers ready to swap.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">Trending Skills</h2>
        {data.trendingSkills.length === 0 ? (
          <EmptyState title="No skills yet" description="Skills will appear here once seeded." />
        ) : (
          <div className="flex flex-wrap gap-2">
            {data.trendingSkills.map((s) => (
              <Badge key={s.id} variant="primary">
                {s.name} • {s.category_name}
              </Badge>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">Recommended Students</h2>
        {data.recommendedStudents.length === 0 ? (
          <EmptyState
            title="No recommendations yet"
            description="Add skills to your profile to discover peers."
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {data.recommendedStudents.map((st) => (
              <StudentRow key={st.userId} student={st} />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">Popular Categories</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {data.popularCategories.map((c) => (
            <Card key={c.id} className="p-4">
              <p className="text-sm font-semibold text-text">{c.name}</p>
              <p className="text-xs text-muted">{c.skillCount} skills</p>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
