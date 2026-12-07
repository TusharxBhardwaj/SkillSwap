export type GroupRole = 'owner' | 'admin' | 'member';
export type GroupMemberStatus = 'invited' | 'requested' | 'active';

export type GroupAction =
  | 'view_private'
  | 'post'
  | 'delete_any_post'
  | 'approve_member'
  | 'invite_member'
  | 'remove_member'
  | 'promote_demote'
  | 'transfer_ownership'
  | 'edit_group'
  | 'delete_group'
  | 'create_group_session';

const ROLE_ACTIONS: Record<GroupRole, ReadonlySet<GroupAction>> = {
  owner: new Set<GroupAction>([
    'view_private',
    'post',
    'delete_any_post',
    'approve_member',
    'invite_member',
    'remove_member',
    'promote_demote',
    'transfer_ownership',
    'edit_group',
    'delete_group',
    'create_group_session',
  ]),
  admin: new Set<GroupAction>([
    'view_private',
    'post',
    'delete_any_post',
    'approve_member',
    'invite_member',
    'remove_member',
    'edit_group',
    'create_group_session',
  ]),
  member: new Set<GroupAction>(['view_private', 'post']),
};

export function canGroupAction(
  role: GroupRole | null | undefined,
  status: GroupMemberStatus | null | undefined,
  action: GroupAction,
): boolean {
  if (!role || status !== 'active') return false;
  return ROLE_ACTIONS[role].has(action);
}
