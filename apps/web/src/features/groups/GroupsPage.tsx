import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '../../design-system';
import { ApiClientError, apiFetch } from '../../lib/api';

interface GroupSummary {
  id: string;
  name: string;
  description: string;
  visibility: 'public' | 'private';
  memberCount: number;
  myRole: string | null;
  myStatus: string | null;
}

export function GroupsPage() {
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [q, setQ] = React.useState('');
  const [visibility, setVisibility] = React.useState('all');
  const [createOpen, setCreateOpen] = React.useState(false);

  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [newVis, setNewVis] = React.useState<'public' | 'private'>('public');

  const qs = new URLSearchParams();
  if (q.trim()) qs.set('q', q.trim());
  if (visibility !== 'all') qs.set('visibility', visibility);

  const groupsQuery = useQuery({
    queryKey: ['groups', q, visibility],
    queryFn: () => apiFetch<{ groups: GroupSummary[] }>(`/api/v1/groups?${qs}`),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/groups', {
        method: 'POST',
        body: JSON.stringify({ name, description, visibility: newVis }),
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setName('');
      setDescription('');
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      notify({ title: 'Group created', variant: 'success' });
    },
    onError: (err) =>
      notify({
        title: 'Unable to create group',
        description: err instanceof ApiClientError ? err.message : 'Request failed',
        variant: 'danger',
      }),
  });

  const joinMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/v1/groups/${id}/join`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      notify({ title: 'Group membership updated', variant: 'success' });
    },
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text">Learning Communities</h1>
          <p className="text-sm text-muted">Join campus study groups, discuss topics, and run group sessions.</p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" strokeWidth={1.5} />
          Create group
        </Button>
      </div>

      <Card className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Search groups"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="e.g. Python Study Circle"
        />
        <Select
          label="Visibility"
          value={visibility}
          onValueChange={setVisibility}
          options={[
            { value: 'all', label: 'All visible groups' },
            { value: 'public', label: 'Public' },
            { value: 'private', label: 'My private groups' },
          ]}
        />
      </Card>

      {groupsQuery.isLoading && <Skeleton className="h-48 w-full" />}
      {groupsQuery.isError && (
        <ErrorState message="Unable to load groups." onRetry={() => groupsQuery.refetch()} />
      )}

      {!groupsQuery.isLoading && groupsQuery.data && groupsQuery.data.groups.length === 0 && (
        <EmptyState
          title="No groups found"
          description="Create the first study community for your skill area."
          icon={<Users className="h-5 w-5" strokeWidth={1.5} />}
        />
      )}

      {!groupsQuery.isLoading && groupsQuery.data && groupsQuery.data.groups.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {groupsQuery.data.groups.map((g) => (
            <Card key={g.id} interactive className="flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Link to={`/app/groups/${g.id}`} className="text-base font-semibold text-text hover:underline">
                    {g.name}
                  </Link>
                  <Badge variant={g.visibility === 'public' ? 'primary' : 'neutral'}>
                    {g.visibility}
                  </Badge>
                </div>
                <p className="text-sm text-muted line-clamp-2">{g.description || 'No description yet.'}</p>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted">
                <span>{g.memberCount} members</span>
                {g.myStatus === 'active' ? (
                  <Link to={`/app/groups/${g.id}`}>
                    <Button size="sm" variant="secondary">
                      Open
                    </Button>
                  </Link>
                ) : g.myStatus === 'requested' ? (
                  <Badge variant="accent">Requested</Badge>
                ) : (
                  <Button size="sm" onClick={() => joinMutation.mutate(g.id)}>
                    {g.visibility === 'public' ? 'Join' : 'Request to join'}
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen} title="Create Learning Group">
        <div className="space-y-4">
          <Input label="Group name" value={name} onChange={(e) => setName(e.target.value)} />
          <Textarea
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <Select
            label="Visibility"
            value={newVis}
            onValueChange={(v) => setNewVis(v as 'public' | 'private')}
            options={[
              { value: 'public', label: 'Public (anyone can join)' },
              { value: 'private', label: 'Private (invite or approval required)' },
            ]}
          />
          <Button
            className="w-full"
            disabled={name.trim().length < 3}
            loading={createMutation.isPending}
            onClick={() => createMutation.mutate()}
          >
            Create group
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
