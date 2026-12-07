import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
  Tabs,
  Textarea,
  useToast,
} from '../../design-system';
import { apiFetch } from '../../lib/api';

interface GroupMember {
  userId: string;
  displayName: string;
  role: 'owner' | 'admin' | 'member';
  status: 'invited' | 'requested' | 'active';
}

interface GroupDetail {
  id: string;
  name: string;
  description: string;
  visibility: string;
  myRole: 'owner' | 'admin' | 'member' | null;
  myStatus: string | null;
  members: GroupMember[];
}

interface GroupPost {
  id: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export function GroupDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [postBody, setPostBody] = React.useState('');

  const groupQuery = useQuery({
    queryKey: ['group-detail', id],
    queryFn: () => apiFetch<{ group: GroupDetail }>(`/api/v1/groups/${id}`),
    enabled: Boolean(id),
  });

  const postsQuery = useQuery({
    queryKey: ['group-posts', id],
    queryFn: () => apiFetch<{ posts: GroupPost[] }>(`/api/v1/groups/${id}/posts`),
    enabled: Boolean(id),
  });

  const postMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/groups/${id}/posts`, {
        method: 'POST',
        body: JSON.stringify({ body: postBody }),
      }),
    onSuccess: () => {
      setPostBody('');
      queryClient.invalidateQueries({ queryKey: ['group-posts', id] });
      notify({ title: 'Post published', variant: 'success' });
    },
  });

  if (groupQuery.isLoading) return <Skeleton className="h-64 w-full" />;
  if (groupQuery.isError || !groupQuery.data) {
    return <ErrorState message="Group not found or access denied." />;
  }

  const g = groupQuery.data.group;
  const posts = postsQuery.data?.posts ?? [];
  const isAdmin = g.myStatus === 'active' && (g.myRole === 'owner' || g.myRole === 'admin');

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold text-text">{g.name}</h1>
            <Badge variant="primary">{g.visibility}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted">{g.description || 'No description provided.'}</p>
        </div>
        {g.myStatus === 'active' && g.myRole !== 'owner' && (
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              await apiFetch(`/api/v1/groups/${g.id}/leave`, { method: 'POST' });
              queryClient.invalidateQueries({ queryKey: ['group-detail', id] });
            }}
          >
            Leave group
          </Button>
        )}
      </Card>

      <Tabs
        items={[
          {
            value: 'discussion',
            label: 'Discussion',
            content: (
              <div className="space-y-4">
                {g.myStatus === 'active' && (
                  <Card className="space-y-3">
                    <Textarea
                      label="Start a discussion"
                      value={postBody}
                      onChange={(e) => setPostBody(e.target.value)}
                      placeholder="Share resources, questions, or study notes..."
                    />
                    <Button
                      size="sm"
                      disabled={!postBody.trim()}
                      loading={postMutation.isPending}
                      onClick={() => postMutation.mutate()}
                    >
                      Post
                    </Button>
                  </Card>
                )}
                {posts.length === 0 ? (
                  <EmptyState title="No posts yet" description="Be the first member to start a thread." />
                ) : (
                  <ul className="space-y-3">
                    {posts.map((p) => (
                      <li key={p.id}>
                        <Card className="space-y-1 p-4">
                          <p className="text-xs font-semibold text-text">{p.authorName}</p>
                          <p className="whitespace-pre-wrap text-sm text-muted">{p.body}</p>
                        </Card>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ),
          },
          {
            value: 'members',
            label: `Members (${g.members.length})`,
            content: (
              <ul className="space-y-2">
                {g.members.map((m) => (
                  <li key={m.userId}>
                    <Card className="flex items-center justify-between p-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={m.displayName} size="sm" />
                        <div>
                          <p className="text-sm font-medium text-text">{m.displayName}</p>
                          <p className="text-xs text-muted">
                            {m.role} • {m.status}
                          </p>
                        </div>
                      </div>
                      {isAdmin && m.status === 'requested' && (
                        <Button
                          size="sm"
                          onClick={async () => {
                            await apiFetch(`/api/v1/groups/${g.id}/members/${m.userId}/approve`, {
                              method: 'POST',
                            });
                            queryClient.invalidateQueries({ queryKey: ['group-detail', id] });
                          }}
                        >
                          Approve
                        </Button>
                      )}
                    </Card>
                  </li>
                ))}
              </ul>
            ),
          },
        ]}
      />
    </div>
  );
}
