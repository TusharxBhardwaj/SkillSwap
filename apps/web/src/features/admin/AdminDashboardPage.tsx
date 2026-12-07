import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Database, ShieldAlert, Users } from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Badge,
  Button,
  Card,
  DataTable,
  Input,
  Select,
  Skeleton,
  StatCard,
  Tabs,
  useToast,
} from '../../design-system';
import { apiFetch } from '../../lib/api';
import { useAuthStore } from '../../lib/auth';

export function AdminDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'admin';

  const [userSearch, setUserSearch] = React.useState('');
  const [selectedTable, setSelectedTable] = React.useState('users');

  const analyticsQuery = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: () =>
      apiFetch<{
        totalActiveUsers: number;
        weeklyActiveUsers: number;
        connectionAcceptRate: number;
        sessionsByStatus: Array<{ status: string; count: number }>;
        topSkills: Array<{ name: string; count: number }>;
      }>('/api/v1/admin/analytics'),
    enabled: isAdmin,
  });

  const usersQuery = useQuery({
    queryKey: ['admin-users', userSearch],
    queryFn: () =>
      apiFetch<{
        items: Array<{ id: string; email: string; displayName: string; role: string; status: string }>;
      }>(`/api/v1/admin/users?q=${encodeURIComponent(userSearch)}`),
  });

  const reportsQuery = useQuery({
    queryKey: ['admin-reports'],
    queryFn: () =>
      apiFetch<{
        reports: Array<{ id: string; reporterName: string; targetType: string; reason: string; status: string }>;
      }>('/api/v1/admin/reports'),
  });

  const skillsQuery = useQuery({
    queryKey: ['admin-skills'],
    queryFn: () =>
      apiFetch<{
        skills: Array<{ id: string; name: string; category_name: string; status: string }>;
      }>('/api/v1/admin/skills'),
  });

  const healthQuery = useQuery({
    queryKey: ['admin-health'],
    queryFn: () =>
      apiFetch<{
        uptimeSeconds: number;
        database: { up: boolean; latencyMs: number | null; migrationVersion: string | null };
      }>('/api/v1/admin/system/health'),
    enabled: isAdmin,
  });

  const dbOverviewQuery = useQuery({
    queryKey: ['admin-db-overview'],
    queryFn: () =>
      apiFetch<{ tables: Array<{ table: string; rowCount: number }> }>('/api/v1/admin/db/overview'),
    enabled: isAdmin,
  });

  const dbTableQuery = useQuery({
    queryKey: ['admin-db-table', selectedTable],
    queryFn: () =>
      apiFetch<{ items: Array<Record<string, unknown>> }>(
        `/api/v1/admin/db/tables/${selectedTable}?limit=10`,
      ),
    enabled: isAdmin && Boolean(selectedTable),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'suspended' }) =>
      apiFetch(`/api/v1/admin/users/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, reason: 'Admin moderation action' }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      notify({ title: 'User status updated', variant: 'success' });
    },
  });

  const reportMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'resolved' | 'dismissed' }) =>
      apiFetch(`/api/v1/admin/reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      notify({ title: 'Report updated', variant: 'success' });
    },
  });

  const skillMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'rejected' }) =>
      apiFetch(`/api/v1/admin/skills/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-skills'] });
      notify({ title: 'Skill taxonomy updated', variant: 'success' });
    },
  });

  const tabs = [
    ...(isAdmin
      ? [
          {
            value: 'overview',
            label: 'Overview',
            content: analyticsQuery.isLoading ? (
              <Skeleton className="h-64 w-full" />
            ) : (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-3">
                  <StatCard
                    label="Active Users"
                    value={analyticsQuery.data?.totalActiveUsers ?? 0}
                    icon={<Users className="h-5 w-5" strokeWidth={1.5} />}
                  />
                  <StatCard
                    label="Weekly Active"
                    value={analyticsQuery.data?.weeklyActiveUsers ?? 0}
                    icon={<Activity className="h-5 w-5" strokeWidth={1.5} />}
                  />
                  <StatCard
                    label="Connection Accept Rate"
                    value={`${analyticsQuery.data?.connectionAcceptRate ?? 0}%`}
                    icon={<ShieldAlert className="h-5 w-5" strokeWidth={1.5} />}
                  />
                </div>
                <Card className="space-y-3">
                  <h2 className="text-base font-semibold text-text">Top Listed Skills</h2>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analyticsQuery.data?.topSkills ?? []}>
                        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <RechartsTooltip />
                        <Bar dataKey="count" fill="#0E7C7B" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              </div>
            ),
          },
        ]
      : []),
    {
      value: 'users',
      label: 'Users',
      content: (
        <div className="space-y-4">
          <Input
            label="Search users"
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            placeholder="Filter by email or name..."
          />
          <DataTable
            caption="Users"
            data={usersQuery.data?.items ?? []}
            keyExtractor={(u) => u.id}
            columns={[
              { key: 'name', header: 'Name', render: (u) => u.displayName },
              { key: 'email', header: 'Email', render: (u) => u.email },
              { key: 'role', header: 'Role', render: (u) => <Badge>{u.role}</Badge> },
              {
                key: 'status',
                header: 'Status',
                render: (u) => (
                  <Badge variant={u.status === 'active' ? 'success' : 'danger'}>{u.status}</Badge>
                ),
              },
              {
                key: 'actions',
                header: 'Actions',
                align: 'right',
                render: (u) => (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      statusMutation.mutate({
                        id: u.id,
                        status: u.status === 'active' ? 'suspended' : 'active',
                      })
                    }
                  >
                    {u.status === 'active' ? 'Suspend' : 'Restore'}
                  </Button>
                ),
              },
            ]}
          />
        </div>
      ),
    },
    {
      value: 'reports',
      label: 'Reports',
      content: (
        <DataTable
          caption="Moderation Reports"
          data={reportsQuery.data?.reports ?? []}
          keyExtractor={(r) => r.id}
          columns={[
            { key: 'reporter', header: 'Reporter', render: (r) => r.reporterName },
            { key: 'target', header: 'Target', render: (r) => r.targetType },
            { key: 'reason', header: 'Reason', render: (r) => r.reason },
            { key: 'status', header: 'Status', render: (r) => <Badge>{r.status}</Badge> },
            {
              key: 'actions',
              header: 'Actions',
              align: 'right',
              render: (r) => (
                <div className="flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => reportMutation.mutate({ id: r.id, status: 'dismissed' })}
                  >
                    Dismiss
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => reportMutation.mutate({ id: r.id, status: 'resolved' })}
                  >
                    Resolve
                  </Button>
                </div>
              ),
            },
          ]}
        />
      ),
    },
    {
      value: 'skills',
      label: 'Skills',
      content: (
        <DataTable
          caption="Skill Taxonomy"
          data={skillsQuery.data?.skills ?? []}
          keyExtractor={(s) => s.id}
          columns={[
            { key: 'name', header: 'Skill', render: (s) => s.name },
            { key: 'cat', header: 'Category', render: (s) => s.category_name },
            { key: 'status', header: 'Status', render: (s) => <Badge>{s.status}</Badge> },
            {
              key: 'actions',
              header: 'Actions',
              align: 'right',
              render: (s) =>
                s.status === 'pending' ? (
                  <div className="flex justify-end gap-2">
                    <Button
                      size="sm"
                      onClick={() => skillMutation.mutate({ id: s.id, status: 'active' })}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => skillMutation.mutate({ id: s.id, status: 'rejected' })}
                    >
                      Reject
                    </Button>
                  </div>
                ) : null,
            },
          ]}
        />
      ),
    },
    ...(isAdmin
      ? [
          {
            value: 'health',
            label: 'System Health',
            content: (
              <Card className="space-y-3">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-text">PostgreSQL Status:</span>
                  <Badge variant={healthQuery.data?.database.up ? 'success' : 'danger'}>
                    {healthQuery.data?.database.up ? 'UP' : 'DOWN'}
                  </Badge>
                  {healthQuery.data?.database.latencyMs !== null && (
                    <span className="font-mono text-xs text-muted">
                      {healthQuery.data?.database.latencyMs} ms
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted">
                  Migration version: {healthQuery.data?.database.migrationVersion ?? 'unknown'} •
                  API uptime: {healthQuery.data?.uptimeSeconds ?? 0}s
                </p>
              </Card>
            ),
          },
          {
            value: 'inspector',
            label: 'DB Inspector',
            content: (
              <div className="space-y-4">
                <Card className="flex items-start gap-3 border-primary/30 bg-primary-soft/40 p-4">
                  <Database className="mt-0.5 h-5 w-5 text-primary" strokeWidth={1.5} />
                  <p className="text-xs text-text">
                    Read-only, allow-listed table inspector (not a SQL console). Secret columns
                    (password hashes, token hashes, message bodies) are permanently excluded and
                    every inspection is audit-logged.
                  </p>
                </Card>
                <Select
                  label="Allow-listed table"
                  value={selectedTable}
                  onValueChange={setSelectedTable}
                  options={(dbOverviewQuery.data?.tables ?? []).map((t) => ({
                    value: t.table,
                    label: `${t.table} (${t.rowCount} rows)`,
                  }))}
                />
                <pre className="max-h-80 overflow-auto rounded-card border border-border bg-surface p-4 font-mono text-xs text-text">
                  {JSON.stringify(dbTableQuery.data?.items ?? [], null, 2)}
                </pre>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-text">Administration</h1>
        <p className="text-sm text-muted">Moderation, taxonomy management, analytics, and system health.</p>
      </div>
      <Tabs items={tabs} />
    </div>
  );
}
