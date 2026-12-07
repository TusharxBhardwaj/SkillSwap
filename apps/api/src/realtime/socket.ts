import type { Server as HttpServer } from 'node:http';
import type { Pool } from 'pg';
import { Server, type Socket } from 'socket.io';
import { markReadSchema, sendMessageSchema } from '@skillswap/shared';
import type { AppEnv } from '../config/env.js';
import { verifyAccessToken } from '../modules/auth/crypto.js';
import { ChatService } from '../modules/chat/chat.service.js';

export interface SocketGateway {
  io: Server;
  emitToUser: (userId: string, event: string, payload: unknown) => void;
  isUserOnline: (userId: string) => boolean;
  getOnlineCount: () => number;
  close: () => Promise<void>;
}

const MAX_CONNECTIONS_PER_USER = 5;

export function createSocketGateway(
  httpServer: HttpServer,
  pool: Pool,
  env: AppEnv,
  customChatService?: ChatService,
): SocketGateway {
  const chatService = customChatService ?? new ChatService(pool);

  const io = new Server(httpServer, {
    cors: {
      origin: env.CORS_ORIGINS,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  const userSockets = new Map<string, Set<string>>();
  const sendTimestamps = new Map<string, number[]>();

  function isRateLimited(userId: string): boolean {
    const now = Date.now();
    const recent = (sendTimestamps.get(userId) ?? []).filter((t) => now - t < 10_000);
    if (recent.length >= 30) {
      sendTimestamps.set(userId, recent);
      return true;
    }
    recent.push(now);
    sendTimestamps.set(userId, recent);
    return false;
  }

  io.use((socket, next) => {
    const authToken =
      typeof socket.handshake.auth?.token === 'string'
        ? socket.handshake.auth.token
        : socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');

    if (!authToken) {
      next(new Error('UNAUTHORIZED'));
      return;
    }

    try {
      const payload = verifyAccessToken(authToken, env.JWT_ACCESS_SECRET);
      socket.data.userId = payload.sub;
      socket.data.role = payload.role;
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const userId = socket.data.userId as string;

    let set = userSockets.get(userId);
    if (!set) {
      set = new Set();
      userSockets.set(userId, set);
    }

    if (set.size >= MAX_CONNECTIONS_PER_USER) {
      socket.emit('error', { code: 'TOO_MANY_CONNECTIONS', message: 'Connection limit reached' });
      socket.disconnect(true);
      return;
    }

    const wasOffline = set.size === 0;
    set.add(socket.id);
    void socket.join(`user:${userId}`);

    if (wasOffline) {
      io.emit('presence:update', { userId, online: true });
    }

    socket.on('conversation:join', async (conversationId: string, ack?: (res: unknown) => void) => {
      try {
        await chatService.assertCanAccess(conversationId, userId);
        await socket.join(`conv:${conversationId}`);
        ack?.({ ok: true });
      } catch (err) {
        ack?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Forbidden',
        });
      }
    });

    socket.on('message:send', async (rawPayload: unknown, ack?: (res: unknown) => void) => {
      if (isRateLimited(userId)) {
        ack?.({ ok: false, error: 'RATE_LIMITED' });
        return;
      }
      const parsed = sendMessageSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'VALIDATION_ERROR' });
        return;
      }
      try {
        const { message } = await chatService.sendMessage(
          parsed.data.conversationId,
          userId,
          parsed.data.body,
          parsed.data.clientMsgId,
        );
        io.to(`conv:${parsed.data.conversationId}`).emit('message:new', message);
        ack?.({ ok: true, message });
      } catch (err) {
        ack?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to send message',
        });
      }
    });

    socket.on(
      'message:delivered',
      async (payload: { conversationId: string; messageId: number }) => {
        try {
          const res = await chatService.markDelivered(
            payload.conversationId,
            userId,
            payload.messageId,
          );
          io.to(`conv:${payload.conversationId}`).emit('message:delivered', res);
        } catch {
          // Ignore unauthorized receipt events
        }
      },
    );

    socket.on('message:read', async (payload: { conversationId: string; lastReadMessageId: number }) => {
      const parsed = markReadSchema.safeParse({ lastReadMessageId: payload?.lastReadMessageId });
      if (!parsed.success) return;
      try {
        const res = await chatService.markRead(
          payload.conversationId,
          userId,
          parsed.data.lastReadMessageId,
        );
        io.to(`conv:${payload.conversationId}`).emit('message:read', res);
      } catch {
        // Ignore unauthorized receipt events
      }
    });

    socket.on('typing:start', (conversationId: string) => {
      if (socket.rooms.has(`conv:${conversationId}`)) {
        socket.to(`conv:${conversationId}`).emit('typing:start', { conversationId, userId });
      }
    });

    socket.on('typing:stop', (conversationId: string) => {
      if (socket.rooms.has(`conv:${conversationId}`)) {
        socket.to(`conv:${conversationId}`).emit('typing:stop', { conversationId, userId });
      }
    });

    socket.on('disconnect', () => {
      const active = userSockets.get(userId);
      if (!active) return;
      active.delete(socket.id);
      if (active.size === 0) {
        userSockets.delete(userId);
        io.emit('presence:update', { userId, online: false, lastSeenAt: new Date().toISOString() });
        pool
          .query('UPDATE users SET last_seen_at = NOW() WHERE id = $1', [userId])
          .catch(() => undefined);
      }
    });
  });

  return {
    io,
    emitToUser: (userId, event, payload) => {
      io.to(`user:${userId}`).emit(event, payload);
    },
    isUserOnline: (userId) => (userSockets.get(userId)?.size ?? 0) > 0,
    getOnlineCount: () => userSockets.size,
    close: () =>
      new Promise<void>((resolve) => {
        io.close(() => resolve());
      }),
  };
}
