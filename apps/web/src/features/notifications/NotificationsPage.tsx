import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
  Switch,
  useToast,
} from '../../design-system';
import { apiFetch } from '../../lib/api';

interface NotificationItem {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const query = useQuery({
    queryKey: ['notifications'],
    queryFn: () =>
      apiFetch<{ unreadCount: number; notifications: NotificationItem[] }>('/api/v1/notifications'),
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiFetch('/api/v1/notifications/read-all', { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      notify({ title: 'All notifications marked read', variant: 'success' });
    },
  });

  const markOneMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/v1/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  if (query.isLoading) return <Skeleton className="h-64 w-full" />;
  if (query.isError || !query.data) {
    return <ErrorState message="Unable to load notifications." onRetry={() => query.refetch()} />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-text">Notifications</h1>
          <p className="text-xs text-muted">{query.data.unreadCount} unread</p>
        </div>
        <div className="flex gap-2">
          <Link to="/app/settings/notifications">
            <Button variant="secondary" size="sm">
              Preferences
            </Button>
          </Link>
          <Button
            size="sm"
            variant="secondary"
            disabled={query.data.unreadCount === 0}
            loading={markAllMutation.isPending}
            onClick={() => markAllMutation.mutate()}
          >
            <CheckCheck className="h-4 w-4" strokeWidth={1.5} />
            Mark all read
          </Button>
        </div>
      </div>

      {query.data.notifications.length === 0 ? (
        <EmptyState
          title="You are all caught up"
          description="New matches, session updates, and messages will appear here."
          icon={<Bell className="h-5 w-5" strokeWidth={1.5} />}
        />
      ) : (
        <ul className="space-y-2">
          {query.data.notifications.map((n) => (
            <li key={n.id}>
              <Card className="flex items-center justify-between gap-4 p-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-text">
                      {n.type.replace(/_/g, ' ')}
                    </span>
                    {!n.readAt && <Badge variant="primary">New</Badge>}
                  </div>
                  <p className="text-xs text-muted">{new Date(n.createdAt).toLocaleString()}</p>
                </div>
                {!n.readAt && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => markOneMutation.mutate(n.id)}
                  >
                    Mark read
                  </Button>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface PrefItem {
  type: string;
  inApp: boolean;
  email: boolean;
}

export function NotificationPrefsPage() {
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['notification-prefs'],
    queryFn: () => apiFetch<{ prefs: PrefItem[] }>('/api/v1/notification-prefs'),
  });

  const updateMutation = useMutation({
    mutationFn: (prefs: PrefItem[]) =>
      apiFetch('/api/v1/notification-prefs', {
        method: 'PUT',
        body: JSON.stringify({ prefs }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notification-prefs'] });
      notify({ title: 'Preferences saved', variant: 'success' });
    },
  });

  if (query.isLoading) return <Skeleton className="h-64 w-full" />;
  if (query.isError || !query.data) {
    return <ErrorState message="Unable to load notification preferences." />;
  }

  const prefs = query.data.prefs;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-text">Notification Preferences</h1>
        <p className="text-sm text-muted">Control in-app and email delivery per event type.</p>
      </div>
      <Card className="divide-y divide-border p-0">
        {prefs.map((p) => (
          <div key={p.type} className="flex flex-wrap items-center justify-between gap-4 p-4">
            <span className="text-sm font-medium capitalize text-text">
              {p.type.replace(/_/g, ' ')}
            </span>
            <div className="flex items-center gap-6">
              <Switch
                label="In-app"
                checked={p.inApp}
                onCheckedChange={(val) =>
                  updateMutation.mutate(
                    prefs.map((item) => (item.type === p.type ? { ...item, inApp: val } : item)),
                  )
                }
              />
              <Switch
                label="Email"
                checked={p.email}
                onCheckedChange={(val) =>
                  updateMutation.mutate(
                    prefs.map((item) => (item.type === p.type ? { ...item, email: val } : item)),
                  )
                }
              />
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}
