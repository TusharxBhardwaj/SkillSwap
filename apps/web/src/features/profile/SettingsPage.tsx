import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Button,
  Card,
  Dialog,
  Input,
  Switch,
  useToast,
} from '../../design-system';
import { ApiClientError, apiFetch } from '../../lib/api';
import { useAuthStore } from '../../lib/auth';

export function SettingsPage() {
  const { notify } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const clearSession = useAuthStore((s) => s.clearSession);

  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [deleteOpen, setDeleteOpen] = React.useState(false);

  const { data: profileData } = useQuery({
    queryKey: ['me-profile'],
    queryFn: () =>
      apiFetch<{ profile: { timezone: string; isDiscoverable: boolean } }>('/api/v1/me/profile'),
  });

  const { data: sessionsData } = useQuery({
    queryKey: ['auth-sessions'],
    queryFn: () =>
      apiFetch<{ sessions: Array<{ familyId: string; createdAt: string; expiresAt: string }> }>(
        '/api/v1/auth/sessions',
      ),
  });

  const toggleDiscoverable = async (next: boolean) => {
    await apiFetch('/api/v1/me/settings', {
      method: 'PATCH',
      body: JSON.stringify({ isDiscoverable: next }),
    });
    queryClient.invalidateQueries({ queryKey: ['me-profile'] });
    notify({ title: 'Privacy updated', variant: 'success' });
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/me/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      notify({ title: 'Password changed', variant: 'success' });
    } catch (err) {
      notify({
        title: 'Error',
        description: err instanceof ApiClientError ? err.message : 'Unable to change password',
        variant: 'danger',
      });
    }
  };

  const handleExport = async () => {
    const data = await apiFetch('/api/v1/me/export');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'skillswap-data-export.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteAccount = async () => {
    await apiFetch('/api/v1/me', { method: 'DELETE' });
    clearSession();
    notify({ title: 'Account deleted', variant: 'default' });
    navigate('/');
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold text-text">Account &amp; Security Settings</h1>

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold text-text">Privacy</h2>
        <Switch
          label="Discoverable profile"
          description="Allow matched peers to find you in search and recommendations."
          checked={profileData?.profile.isDiscoverable ?? true}
          onCheckedChange={toggleDiscoverable}
        />
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold text-text">Change password</h2>
        <form onSubmit={handlePasswordChange} className="space-y-3">
          <Input
            label="Current password"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
          <Input
            label="New password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <Button type="submit">Update password</Button>
        </form>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold text-text">Active sessions</h2>
        {(sessionsData?.sessions ?? []).map((s) => (
          <div key={s.familyId} className="flex items-center justify-between border-b border-border py-2 text-xs">
            <span className="font-mono text-muted">{s.familyId.slice(0, 8)}…</span>
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                await apiFetch(`/api/v1/auth/sessions/${s.familyId}`, { method: 'DELETE' });
                queryClient.invalidateQueries({ queryKey: ['auth-sessions'] });
              }}
            >
              Revoke
            </Button>
          </div>
        ))}
      </Card>

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-text">Data export &amp; deletion</h2>
          <p className="text-xs text-muted">Download your profile JSON or permanently delete your account.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={handleExport}>
            Export data
          </Button>
          <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
            Delete account
          </Button>
        </div>
      </Card>

      <Dialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete your account?"
        description="This permanently anonymizes your profile and revokes all active sessions."
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDeleteAccount}>
            Confirm delete
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
