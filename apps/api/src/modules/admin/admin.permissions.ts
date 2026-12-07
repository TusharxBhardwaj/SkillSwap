import type { UserRole } from '@skillswap/shared';

export type AdminPermission =
  | 'users:read'
  | 'users:status'
  | 'users:role'
  | 'reports:read'
  | 'reports:resolve'
  | 'skills:manage'
  | 'analytics:read'
  | 'activity:read'
  | 'system:health'
  | 'db:inspect';

const PERMISSION_MAP: Record<UserRole, ReadonlySet<AdminPermission>> = {
  admin: new Set<AdminPermission>([
    'users:read',
    'users:status',
    'users:role',
    'reports:read',
    'reports:resolve',
    'skills:manage',
    'analytics:read',
    'activity:read',
    'system:health',
    'db:inspect',
  ]),
  moderator: new Set<AdminPermission>([
    'users:read',
    'users:status',
    'reports:read',
    'reports:resolve',
    'skills:manage',
    'activity:read',
  ]),
  student: new Set<AdminPermission>(),
};

export function hasAdminPermission(role: UserRole, permission: AdminPermission): boolean {
  return PERMISSION_MAP[role].has(permission);
}
