import type { Pool } from 'pg';
import { buildCursorPage } from '../../lib/pagination.js';
import { ForbiddenError } from '../../middleware/errorHandler.js';
import { ChatRepository, type MessageRow } from './chat.repository.js';

export function formatMessage(row: MessageRow) {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    body: row.body,
    clientMsgId: row.client_msg_id,
    createdAt: row.created_at.toISOString(),
    deliveredAt: row.delivered_at?.toISOString() ?? null,
    editedAt: row.edited_at?.toISOString() ?? null,
  };
}

export class ChatService {
  private readonly repo: ChatRepository;

  constructor(pool: Pool) {
    this.repo = new ChatRepository(pool);
  }

  async assertCanAccess(conversationId: string, userId: string): Promise<void> {
    const isMember = await this.repo.isMember(conversationId, userId);
    if (!isMember) {
      throw new ForbiddenError('You are not a member of this conversation');
    }
    const blocked = await this.repo.isBlockedInDirectConversation(conversationId, userId);
    if (blocked) {
      throw new ForbiddenError('Conversation is blocked');
    }
  }

  async listConversations(userId: string) {
    return this.repo.listConversations(userId);
  }

  async getMessages(conversationId: string, userId: string, before?: number, limit = 30) {
    await this.assertCanAccess(conversationId, userId);
    const rows = await this.repo.getMessages(conversationId, before, limit);
    const page = buildCursorPage(rows, limit, (r) => r.id);
    return {
      items: page.items.map(formatMessage).reverse(),
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    };
  }

  async sendMessage(
    conversationId: string,
    senderId: string,
    body: string,
    clientMsgId: string,
  ) {
    await this.assertCanAccess(conversationId, senderId);
    const { message, created } = await this.repo.insertMessageIdempotent(
      conversationId,
      senderId,
      body.trim(),
      clientMsgId,
    );
    return { message: formatMessage(message), created };
  }

  async markDelivered(conversationId: string, userId: string, messageId: number) {
    await this.assertCanAccess(conversationId, userId);
    const deliveredAt = await this.repo.markDelivered(messageId);
    return { messageId, deliveredAt: deliveredAt?.toISOString() ?? null };
  }

  async markRead(conversationId: string, userId: string, lastReadMessageId: number) {
    await this.assertCanAccess(conversationId, userId);
    await this.repo.markRead(conversationId, userId, lastReadMessageId);
    return { conversationId, userId, lastReadMessageId };
  }
}
