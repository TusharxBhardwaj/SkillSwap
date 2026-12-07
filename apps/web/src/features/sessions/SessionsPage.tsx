import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Plus } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  DateTimePicker,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Select,
  Skeleton,
  Tabs,
  WeekCalendar,
  useToast,
} from '../../design-system';
import { API_BASE_URL, ApiClientError, apiFetch } from '../../lib/api';
import { useAuthStore } from '../../lib/auth';
import { formatInTimeZone, getBrowserTimeZone, zonedWallTimeToUtc } from '../../lib/time';

interface SessionItem {
  id: string;
  hostId: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  status: 'requested' | 'confirmed' | 'declined' | 'cancelled' | 'completed' | 'no_show';
  meetingUrl: string | null;
  version: number;
  googleCalendarUrl: string;
}

interface ConnectionItem {
  id: string;
  peerId: string;
  peerName: string;
  status: string;
}

export function SessionsPage() {
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const viewerTz = user?.timezone || getBrowserTimeZone();

  const [createOpen, setCreateOpen] = React.useState(false);
  const [participantId, setParticipantId] = React.useState('');
  const [title, setTitle] = React.useState('');
  const [date, setDate] = React.useState('2026-12-15');
  const [time, setTime] = React.useState('18:00');
  const [durationMin, setDurationMin] = React.useState('60');
  const [meetingUrl, setMeetingUrl] = React.useState('');
  const [conflictError, setConflictError] = React.useState<string | null>(null);

  const sessionsQuery = useQuery({
    queryKey: ['sessions'],
    queryFn: () => apiFetch<{ sessions: SessionItem[] }>('/api/v1/sessions'),
  });

  const connectionsQuery = useQuery({
    queryKey: ['connections'],
    queryFn: () => apiFetch<{ connections: ConnectionItem[] }>('/api/v1/connections'),
  });

  const acceptedConnections = (connectionsQuery.data?.connections ?? []).filter(
    (c) => c.status === 'accepted',
  );

  const createMutation = useMutation({
    mutationFn: async () => {
      const startUtc = zonedWallTimeToUtc(date, time, viewerTz);
      const endUtc = new Date(startUtc.getTime() + Number(durationMin) * 60000);
      return apiFetch('/api/v1/sessions', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          kind: 'one_to_one',
          participantId,
          title,
          startsAt: startUtc.toISOString(),
          endsAt: endUtc.toISOString(),
          ...(meetingUrl.trim() ? { meetingUrl: meetingUrl.trim() } : {}),
        }),
      });
    },
    onSuccess: () => {
      setConflictError(null);
      setCreateOpen(false);
      setTitle('');
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      notify({ title: 'Session requested', variant: 'success' });
    },
    onError: (err) => {
      setConflictError(err instanceof ApiClientError ? err.message : 'Unable to book session');
    },
  });

  const actionMutation = useMutation({
    mutationFn: ({ path, body }: { path: string; body: Record<string, unknown> }) =>
      apiFetch(path, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      notify({ title: 'Session updated', variant: 'success' });
    },
    onError: (err) => {
      notify({
        title: 'Action failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to update session',
        variant: 'danger',
      });
    },
  });

  const sessions = sessionsQuery.data?.sessions ?? [];
  const upcoming = sessions.filter((s) => s.status === 'confirmed');
  const requests = sessions.filter((s) => s.status === 'requested');
  const past = sessions.filter((s) => ['completed', 'cancelled', 'declined', 'no_show'].includes(s.status));

  const renderList = (list: SessionItem[], emptyTitle: string) => {
    if (list.length === 0) {
      return <EmptyState title={emptyTitle} description="Schedule a session with an accepted connection." />;
    }
    return (
      <ul className="space-y-3">
        {list.map((s) => (
          <li key={s.id}>
            <Card className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <p className="text-base font-semibold text-text">{s.title}</p>
                  <Badge variant={s.status === 'confirmed' ? 'primary' : 'neutral'}>{s.status}</Badge>
                </div>
                <p className="text-xs text-muted">
                  {formatInTimeZone(s.startsAt, viewerTz)} –{' '}
                  {formatInTimeZone(s.endsAt, viewerTz, { hour: '2-digit', minute: '2-digit' })} ({viewerTz})
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {s.status === 'requested' && s.hostId !== user?.id && (
                  <>
                    <Button
                      size="sm"
                      onClick={() =>
                        actionMutation.mutate({
                          path: `/api/v1/sessions/${s.id}/respond`,
                          body: { response: 'accepted', version: s.version },
                        })
                      }
                    >
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        actionMutation.mutate({
                          path: `/api/v1/sessions/${s.id}/respond`,
                          body: { response: 'declined', version: s.version },
                        })
                      }
                    >
                      Decline
                    </Button>
                  </>
                )}
                {(s.status === 'requested' || s.status === 'confirmed') && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      actionMutation.mutate({
                        path: `/api/v1/sessions/${s.id}/cancel`,
                        body: { version: s.version },
                      })
                    }
                  >
                    Cancel
                  </Button>
                )}
                {s.status === 'confirmed' && (
                  <>
                    <a
                      href={`${API_BASE_URL}/api/v1/sessions/${s.id}/ics`}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      .ics
                    </a>
                    <a
                      href={s.googleCalendarUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Google Calendar
                    </a>
                  </>
                )}
              </div>
            </Card>
          </li>
        ))}
      </ul>
    );
  };

  if (sessionsQuery.isLoading) {
    return <Skeleton className="h-64 w-full" />;
  }
  if (sessionsQuery.isError) {
    return <ErrorState message="Unable to load sessions." onRetry={() => sessionsQuery.refetch()} />;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text">Sessions</h1>
          <p className="text-xs text-muted">Shown in {viewerTz}</p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" strokeWidth={1.5} />
          Schedule session
        </Button>
      </div>

      <Tabs
        items={[
          { value: 'upcoming', label: `Upcoming (${upcoming.length})`, content: renderList(upcoming, 'No upcoming sessions') },
          { value: 'requests', label: `Requests (${requests.length})`, content: renderList(requests, 'No pending requests') },
          { value: 'past', label: `Past (${past.length})`, content: renderList(past, 'No past sessions') },
          {
            value: 'calendar',
            label: 'Week Calendar',
            content: (
              <WeekCalendar
                events={upcoming.concat(requests).map((s) => ({
                  id: s.id,
                  weekday: new Date(s.startsAt).getDay(),
                  timeLabel: formatInTimeZone(s.startsAt, viewerTz, { hour: '2-digit', minute: '2-digit' }),
                  title: s.title,
                  status: s.status === 'confirmed' ? 'confirmed' : 'requested',
                }))}
              />
            ),
          },
        ]}
      />

      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Schedule 1-on-1 Session"
        description="Double-booked slots are rejected automatically."
      >
        <div className="space-y-4">
          {conflictError && (
            <p role="alert" className="rounded-control border border-danger/40 bg-red-500/10 p-3 text-xs text-danger">
              {conflictError}
            </p>
          )}
          <Select
            label="Connection"
            value={participantId}
            onValueChange={setParticipantId}
            placeholder="Select an accepted peer"
            options={acceptedConnections.map((c) => ({ value: c.peerId, label: c.peerName }))}
          />
          <Input
            label="Session title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Python decorators & UI critique"
          />
          <DateTimePicker
            label="Start date & time"
            date={date}
            time={time}
            timeZone={viewerTz}
            onDateChange={setDate}
            onTimeChange={setTime}
          />
          <Select
            label="Duration"
            value={durationMin}
            onValueChange={setDurationMin}
            options={[
              { value: '30', label: '30 minutes' },
              { value: '60', label: '60 minutes' },
              { value: '90', label: '90 minutes' },
              { value: '120', label: '2 hours' },
            ]}
          />
          <Input
            label="Meeting link (optional)"
            value={meetingUrl}
            onChange={(e) => setMeetingUrl(e.target.value)}
            placeholder="https://meet.google.com/..."
          />
          <Button
            className="w-full"
            disabled={!participantId || title.trim().length < 3}
            loading={createMutation.isPending}
            onClick={() => createMutation.mutate()}
          >
            Send Session Request
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
