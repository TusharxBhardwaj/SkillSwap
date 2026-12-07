import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Input,
  ProgressBar,
  Skeleton,
  Textarea,
  useToast,
} from '../../design-system';
import { API_BASE_URL, apiFetch } from '../../lib/api';
import { SkillsEditor } from '../skills/SkillsEditor';

interface ProfileData {
  userId: string;
  email: string;
  verifiedStudent: boolean;
  institutionName: string | null;
  timezone: string;
  displayName: string;
  avatarUrl: string | null;
  department: string | null;
  academicYear: string | null;
  bio: string;
  profileCompletion: number;
}

export function ProfilePage() {
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['me-profile'],
    queryFn: () => apiFetch<{ profile: ProfileData }>('/api/v1/me/profile'),
  });

  const profile = data?.profile;
  const [displayName, setDisplayName] = React.useState('');
  const [department, setDepartment] = React.useState('');
  const [bio, setBio] = React.useState('');

  React.useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setDepartment(profile.department ?? '');
      setBio(profile.bio);
    }
  }, [profile]);

  const updateMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({ displayName, department: department || null, bio }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me-profile'] });
      notify({ title: 'Profile updated', variant: 'success' });
    },
  });

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('avatar', file);
    await apiFetch('/api/v1/me/avatar', { method: 'POST', body: form });
    queryClient.invalidateQueries({ queryKey: ['me-profile'] });
    notify({ title: 'Avatar uploaded', variant: 'success' });
  };

  if (isLoading || !profile) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar
            name={profile.displayName}
            src={profile.avatarUrl ? `${API_BASE_URL}${profile.avatarUrl}` : null}
            size="lg"
          />
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold text-text">{profile.displayName}</h1>
              {profile.verifiedStudent && <Badge variant="primary">Verified Student</Badge>}
            </div>
            <p className="text-xs text-muted">
              {profile.institutionName ?? profile.email} • {profile.timezone}
            </p>
            <label className="inline-block cursor-pointer text-xs font-medium text-primary hover:underline">
              Upload new avatar
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={handleAvatarChange}
              />
            </label>
          </div>
        </div>
        <div className="w-full sm:w-56">
          <ProgressBar value={profile.profileCompletion} label="Profile completion" />
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold text-text">Edit profile details</h2>
        <Input
          label="Display name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
        />
        <Input
          label="Department"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
        />
        <Textarea label="Bio" value={bio} onChange={(e) => setBio(e.target.value)} />
        <Button onClick={() => updateMutation.mutate()} loading={updateMutation.isPending}>
          Save changes
        </Button>
      </Card>

      <SkillsEditor />
    </div>
  );
}
