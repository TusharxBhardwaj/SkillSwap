import type { Pool, PoolClient } from 'pg';
import type { GroupMemberStatus, GroupRole } from './groups.permissions.js';

export interface GroupRow {
  id: string;
  name: string;
  slug: string;
  description: string;
  visibility: 'public' | 'private';
  institution_id: string | null;
  created_by: string;
  deleted_at: Date | null;
  created_at: Date;
}

export interface GroupMembershipRow {
  group_id: string;
  user_id: string;
  role: GroupRole;
  status: GroupMemberStatus;
}

export class GroupsRepository {
  constructor(private readonly pool: Pool) {}

  async createGroup(
    client: PoolClient,
    input: {
      name: string;
      slug: string;
      description: string;
      visibility: 'public' | 'private';
      institutionId?: string | null;
      createdBy: string;
    },
  ): Promise<GroupRow> {
    const res = await client.query<GroupRow>(
      `INSERT INTO groups (name, slug, description, visibility, institution_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, slug, description, visibility, institution_id, created_by, deleted_at, created_at`,
      [
        input.name,
        input.slug,
        input.description,
        input.visibility,
        input.institutionId ?? null,
        input.createdBy,
      ],
    );
    const group = res.rows[0]!;

    await client.query(
      `INSERT INTO group_members (group_id, user_id, role, status)
       VALUES ($1, $2, 'owner', 'active')`,
      [group.id, input.createdBy],
    );

    const conv = await client.query<{ id: string }>(
      `INSERT INTO conversations (kind, group_id) VALUES ('group', $1) RETURNING id`,
      [group.id],
    );
    await client.query(
      `INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2)`,
      [conv.rows[0]!.id, input.createdBy],
    );

    return group;
  }

  async findById(groupId: string): Promise<GroupRow | null> {
    const res = await this.pool.query<GroupRow>(
      `SELECT id, name, slug, description, visibility, institution_id, created_by, deleted_at, created_at
       FROM groups WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
      [groupId],
    );
    return res.rows[0] ?? null;
  }

  async getMembership(groupId: string, userId: string): Promise<GroupMembershipRow | null> {
    const res = await this.pool.query<GroupMembershipRow>(
      `SELECT group_id, user_id, role, status
       FROM group_members WHERE group_id = $1 AND user_id = $2 LIMIT 1`,
      [groupId, userId],
    );
    return res.rows[0] ?? null;
  }

  async listVisibleGroups(
    viewerId: string,
    filter: { q?: string; visibility?: 'public' | 'private'; institutionId?: string },
  ) {
    const params: unknown[] = [viewerId];
    const conds: string[] = [
      'g.deleted_at IS NULL',
      `(g.visibility = 'public' OR EXISTS (
        SELECT 1 FROM group_members gm_v
        WHERE gm_v.group_id = g.id AND gm_v.user_id = $1 AND gm_v.status = 'active'
      ))`,
    ];

    if (filter.q?.trim()) {
      params.push(`%${filter.q.trim()}%`);
      conds.push(`(g.name ILIKE $${params.length} OR g.description ILIKE $${params.length})`);
    }
    if (filter.visibility) {
      params.push(filter.visibility);
      conds.push(`g.visibility = $${params.length}`);
    }
    if (filter.institutionId) {
      params.push(filter.institutionId);
      conds.push(`g.institution_id = $${params.length}`);
    }

    const res = await this.pool.query<{
      id: string;
      name: string;
      slug: string;
      description: string;
      visibility: 'public' | 'private';
      member_count: string;
      my_role: GroupRole | null;
      my_status: GroupMemberStatus | null;
    }>(
      `SELECT g.id, g.name, g.slug, g.description, g.visibility,
              (SELECT COUNT(*) FROM group_members gm WHERE gm.group_id = g.id AND gm.status = 'active') AS member_count,
              me.role AS my_role, me.status AS my_status
       FROM groups g
       LEFT JOIN group_members me ON me.group_id = g.id AND me.user_id = $1
       WHERE ${conds.join(' AND ')}
       ORDER BY member_count DESC, g.created_at DESC
       LIMIT 50`,
      params,
    );

    return res.rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      description: r.description,
      visibility: r.visibility,
      memberCount: Number(r.member_count),
      myRole: r.my_role,
      myStatus: r.my_status,
    }));
  }

  async addToGroupConversation(client: PoolClient, groupId: string, userId: string): Promise<void> {
    await client.query(
      `INSERT INTO conversation_members (conversation_id, user_id)
       SELECT c.id, $2 FROM conversations c WHERE c.group_id = $1
       ON CONFLICT DO NOTHING`,
      [groupId, userId],
    );
  }

  async removeFromGroupConversation(
    client: PoolClient,
    groupId: string,
    userId: string,
  ): Promise<void> {
    await client.query(
      `DELETE FROM conversation_members
       WHERE user_id = $2
         AND conversation_id IN (SELECT id FROM conversations WHERE group_id = $1)`,
      [groupId, userId],
    );
  }

  async upsertMembership(
    client: PoolClient,
    groupId: string,
    userId: string,
    role: GroupRole,
    status: GroupMemberStatus,
  ): Promise<void> {
    await client.query(
      `INSERT INTO group_members (group_id, user_id, role, status)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (group_id, user_id) DO UPDATE SET role = EXCLUDED.role, status = EXCLUDED.status`,
      [groupId, userId, role, status],
    );
  }

  async removeMembership(client: PoolClient, groupId: string, userId: string): Promise<void> {
    await client.query('DELETE FROM group_members WHERE group_id = $1 AND user_id = $2', [
      groupId,
      userId,
    ]);
    await this.removeFromGroupConversation(client, groupId, userId);
  }

  async listMembers(groupId: string) {
    const res = await this.pool.query<{
      user_id: string;
      display_name: string;
      avatar_url: string | null;
      role: GroupRole;
      status: GroupMemberStatus;
    }>(
      `SELECT gm.user_id, p.display_name, p.avatar_url, gm.role, gm.status
       FROM group_members gm
       JOIN profiles p ON p.user_id = gm.user_id
       WHERE gm.group_id = $1
       ORDER BY gm.status ASC, gm.role ASC, p.display_name ASC`,
      [groupId],
    );
    return res.rows.map((r) => ({
      userId: r.user_id,
      displayName: r.display_name,
      avatarUrl: r.avatar_url,
      role: r.role,
      status: r.status,
    }));
  }

  async createPost(groupId: string, authorId: string, body: string) {
    const res = await this.pool.query<{
      id: string;
      group_id: string;
      author_id: string;
      body: string;
      created_at: Date;
    }>(
      `INSERT INTO group_posts (group_id, author_id, body)
       VALUES ($1, $2, $3)
       RETURNING id, group_id, author_id, body, created_at`,
      [groupId, authorId, body],
    );
    return res.rows[0]!;
  }

  async listPosts(groupId: string) {
    const res = await this.pool.query<{
      id: string;
      author_id: string;
      author_name: string;
      body: string;
      created_at: Date;
    }>(
      `SELECT gp.id, gp.author_id, p.display_name AS author_name, gp.body, gp.created_at
       FROM group_posts gp
       JOIN profiles p ON p.user_id = gp.author_id
       WHERE gp.group_id = $1 AND gp.deleted_at IS NULL
       ORDER BY gp.created_at DESC
       LIMIT 50`,
      [groupId],
    );
    return res.rows.map((r) => ({
      id: r.id,
      authorId: r.author_id,
      authorName: r.author_name,
      body: r.body,
      createdAt: r.created_at.toISOString(),
    }));
  }

  async softDeletePost(postId: string, groupId: string): Promise<void> {
    await this.pool.query(
      'UPDATE group_posts SET deleted_at = NOW() WHERE id = $1 AND group_id = $2',
      [postId, groupId],
    );
  }

  async softDeleteGroup(groupId: string): Promise<void> {
    await this.pool.query('UPDATE groups SET deleted_at = NOW() WHERE id = $1', [groupId]);
  }
}
