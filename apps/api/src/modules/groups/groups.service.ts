import type { Pool } from 'pg';
import type { CreateGroupInput, UpdateGroupInput } from '@skillswap/shared';
import { withTransaction } from '../../db/tx.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../middleware/errorHandler.js';
import type { NotificationDispatcher } from '../notifications/notifier.js';
import { canGroupAction, type GroupRole } from './groups.permissions.js';
import { GroupsRepository } from './groups.repository.js';

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `${base}-${Math.random().toString(36).slice(2, 6)}`;
}

export class GroupsService {
  private readonly repo: GroupsRepository;

  constructor(
    private readonly pool: Pool,
    private readonly notifier: NotificationDispatcher,
  ) {
    this.repo = new GroupsRepository(pool);
  }

  async createGroup(userId: string, input: CreateGroupInput) {
    return withTransaction(this.pool, (client) =>
      this.repo.createGroup(client, {
        name: input.name,
        slug: slugify(input.name),
        description: input.description ?? '',
        visibility: input.visibility ?? 'public',
        institutionId: input.institutionId ?? null,
        createdBy: userId,
      }),
    );
  }

  async listGroups(
    viewerId: string,
    filter: { q?: string; visibility?: 'public' | 'private'; institutionId?: string },
  ) {
    return this.repo.listVisibleGroups(viewerId, filter);
  }

  async getGroupDetail(groupId: string, viewerId: string) {
    const group = await this.repo.findById(groupId);
    if (!group) throw new NotFoundError('Group not found');

    const membership = await this.repo.getMembership(groupId, viewerId);
    if (group.visibility === 'private' && !canGroupAction(membership?.role, membership?.status, 'view_private')) {
      throw new NotFoundError('Group not found');
    }

    const members = await this.repo.listMembers(groupId);
    return {
      ...group,
      myRole: membership?.role ?? null,
      myStatus: membership?.status ?? null,
      members,
    };
  }

  async joinGroup(groupId: string, userId: string) {
    const group = await this.repo.findById(groupId);
    if (!group) throw new NotFoundError('Group not found');

    const existing = await this.repo.getMembership(groupId, userId);
    if (existing?.status === 'active') {
      throw new ConflictError('ALREADY_MEMBER', 'You are already a member of this group');
    }

    const nextStatus = group.visibility === 'public' || existing?.status === 'invited' ? 'active' : 'requested';

    await withTransaction(this.pool, async (client) => {
      await this.repo.upsertMembership(client, groupId, userId, existing?.role ?? 'member', nextStatus);
      if (nextStatus === 'active') {
        await this.repo.addToGroupConversation(client, groupId, userId);
      }
    });

    return { status: nextStatus };
  }

  async inviteMember(groupId: string, actorId: string, targetUserId: string) {
    const group = await this.repo.findById(groupId);
    if (!group) throw new NotFoundError('Group not found');
    const actor = await this.repo.getMembership(groupId, actorId);
    if (!canGroupAction(actor?.role, actor?.status, 'invite_member')) {
      throw new ForbiddenError('Only group admins or owners can invite members');
    }

    await withTransaction(this.pool, async (client) => {
      await this.repo.upsertMembership(client, groupId, targetUserId, 'member', 'invited');
      await this.notifier.notify(
        targetUserId,
        'group_invite',
        { groupId, groupName: group.name, invitedBy: actorId },
        client,
      );
    });
  }

  async approveMember(groupId: string, actorId: string, targetUserId: string) {
    const actor = await this.repo.getMembership(groupId, actorId);
    if (!canGroupAction(actor?.role, actor?.status, 'approve_member')) {
      throw new ForbiddenError('Only group admins or owners can approve requests');
    }

    await withTransaction(this.pool, async (client) => {
      await this.repo.upsertMembership(client, groupId, targetUserId, 'member', 'active');
      await this.repo.addToGroupConversation(client, groupId, targetUserId);
    });
  }

  async removeMember(groupId: string, actorId: string, targetUserId: string) {
    const isSelf = actorId === targetUserId;
    if (!isSelf) {
      const actor = await this.repo.getMembership(groupId, actorId);
      if (!canGroupAction(actor?.role, actor?.status, 'remove_member')) {
        throw new ForbiddenError('Insufficient permissions to remove member');
      }
    }
    const target = await this.repo.getMembership(groupId, targetUserId);
    if (!target) throw new NotFoundError('Member not found');
    if (target.role === 'owner' && !isSelf) {
      throw new ForbiddenError('Cannot remove the group owner');
    }

    await withTransaction(this.pool, (client) =>
      this.repo.removeMembership(client, groupId, targetUserId),
    );
  }

  async updateMemberRole(groupId: string, actorId: string, targetUserId: string, role: GroupRole) {
    const actor = await this.repo.getMembership(groupId, actorId);
    const action = role === 'owner' ? 'transfer_ownership' : 'promote_demote';
    if (!canGroupAction(actor?.role, actor?.status, action)) {
      throw new ForbiddenError('Only the group owner can change roles or transfer ownership');
    }

    await withTransaction(this.pool, async (client) => {
      if (role === 'owner') {
        await this.repo.upsertMembership(client, groupId, actorId, 'admin', 'active');
      }
      await this.repo.upsertMembership(client, groupId, targetUserId, role, 'active');
    });
  }

  async updateGroup(groupId: string, actorId: string, input: UpdateGroupInput) {
    const group = await this.repo.findById(groupId);
    if (!group) throw new NotFoundError('Group not found');
    const actor = await this.repo.getMembership(groupId, actorId);
    if (!canGroupAction(actor?.role, actor?.status, 'edit_group')) {
      throw new ForbiddenError('Only group admins or owners can edit group details');
    }

    await this.pool.query(
      `UPDATE groups SET
         name = COALESCE($2, name),
         description = COALESCE($3, description),
         visibility = COALESCE($4, visibility)
       WHERE id = $1`,
      [groupId, input.name ?? null, input.description ?? null, input.visibility ?? null],
    );
    return this.getGroupDetail(groupId, actorId);
  }

  async deleteGroup(groupId: string, actorId: string) {
    const group = await this.repo.findById(groupId);
    if (!group) throw new NotFoundError('Group not found');
    const actor = await this.repo.getMembership(groupId, actorId);
    if (!canGroupAction(actor?.role, actor?.status, 'delete_group')) {
      throw new ForbiddenError('Only the group owner can delete the group');
    }
    await this.repo.softDeleteGroup(groupId);
  }

  async listPosts(groupId: string, viewerId: string) {
    const group = await this.repo.findById(groupId);
    if (!group) throw new NotFoundError('Group not found');
    const membership = await this.repo.getMembership(groupId, viewerId);
    if (group.visibility === 'private' && !canGroupAction(membership?.role, membership?.status, 'view_private')) {
      throw new NotFoundError('Group not found');
    }
    return this.repo.listPosts(groupId);
  }

  async createPost(groupId: string, actorId: string, body: string) {
    const membership = await this.repo.getMembership(groupId, actorId);
    if (!canGroupAction(membership?.role, membership?.status, 'post')) {
      throw new ForbiddenError('You must be an active member to post in this group');
    }
    return this.repo.createPost(groupId, actorId, body);
  }
}
