import type { Pool } from 'pg';
import { withTransaction } from '../../db/tx.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../middleware/errorHandler.js';
import type { NotificationDispatcher } from '../notifications/notifier.js';
import { ConnectionsRepository } from './connections.repository.js';

const MAX_PENDING_REQUESTS = 20;

export class ConnectionsService {
  private readonly repo: ConnectionsRepository;

  constructor(
    private readonly pool: Pool,
    private readonly notifier: NotificationDispatcher,
  ) {
    this.repo = new ConnectionsRepository(pool);
  }

  async requestConnection(requesterId: string, addresseeId: string, message?: string) {
    if (requesterId === addresseeId) {
      throw new ValidationError('Cannot connect with yourself');
    }

    const existing = await this.repo.findPair(requesterId, addresseeId);
    if (existing) {
      if (existing.status === 'blocked') {
        throw new ForbiddenError('Cannot connect with this user');
      }
      if (existing.status === 'accepted' || existing.status === 'pending') {
        throw new ConflictError('CONNECTION_EXISTS', `Connection is already ${existing.status}`);
      }
    }

    const pendingCount = await this.repo.countPendingSent(requesterId);
    if (pendingCount >= MAX_PENDING_REQUESTS) {
      throw new ConflictError(
        'PENDING_LIMIT_REACHED',
        `You can have at most ${MAX_PENDING_REQUESTS} pending connection requests`,
      );
    }

    const created = await withTransaction(this.pool, async (client) => {
      const row = await this.repo.createRequest(client, requesterId, addresseeId, message);
      await this.notifier.notify(
        addresseeId,
        'connection_request',
        { connectionId: row.id, requesterId },
        client,
      );
      return row;
    });

    return created;
  }

  async respondConnection(
    userId: string,
    connectionId: string,
    action: 'accept' | 'decline' | 'cancel',
  ) {
    const conn = await this.repo.findById(connectionId);
    if (!conn) {
      throw new NotFoundError('Connection not found');
    }

    if (conn.status !== 'pending') {
      throw new ConflictError('INVALID_STATE', `Connection is already ${conn.status}`);
    }

    if (action === 'cancel') {
      if (conn.requester_id !== userId) {
        throw new ForbiddenError('Only the requester can cancel a pending request');
      }
      return withTransaction(this.pool, (client) =>
        this.repo.updateStatus(client, connectionId, 'declined'),
      );
    }

    if (conn.addressee_id !== userId) {
      throw new ForbiddenError('Only the recipient can accept or decline a request');
    }

    if (action === 'decline') {
      return withTransaction(this.pool, (client) =>
        this.repo.updateStatus(client, connectionId, 'declined'),
      );
    }

    return withTransaction(this.pool, async (client) => {
      const updated = await this.repo.updateStatus(client, connectionId, 'accepted');
      await this.repo.ensureDirectConversation(client, conn.requester_id, conn.addressee_id);
      await this.notifier.notify(
        conn.requester_id,
        'connection_accepted',
        { connectionId: conn.id, acceptedBy: userId },
        client,
      );
      return updated;
    });
  }

  async listConnections(userId: string) {
    return this.repo.listForUser(userId);
  }

  async blockUser(blockerId: string, targetId: string) {
    if (blockerId === targetId) {
      throw new ValidationError('Cannot block yourself');
    }
    await withTransaction(this.pool, (client) => this.repo.upsertBlock(client, blockerId, targetId));
  }

  async unblockUser(blockerId: string, targetId: string) {
    const removed = await this.repo.removeBlock(blockerId, targetId);
    if (!removed) {
      throw new NotFoundError('Block record not found');
    }
  }
}
