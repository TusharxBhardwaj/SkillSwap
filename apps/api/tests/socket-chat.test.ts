import { createServer } from 'node:http';
import type { Pool } from 'pg';
import { io as ioc } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { ForbiddenError } from '../src/middleware/errorHandler.js';
import { signAccessToken } from '../src/modules/auth/crypto.js';
import type { ChatService } from '../src/modules/chat/chat.service.js';
import { createSocketGateway, type SocketGateway } from '../src/realtime/socket.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  PORT: '4000',
  CORS_ORIGIN: 'http://localhost:5173',
  DB_MODE: 'url',
  DATABASE_URL: 'postgresql://skillswap:testpass@localhost:5432/skillswap_test',
  JWT_ACCESS_SECRET: 'test-access-secret-at-least-32-chars',
  JWT_REFRESH_SECRET: 'test-refresh-secret-at-least-32-chars',
});

const USER_A = '11111111-1111-1111-1111-111111111111';
const USER_B = '22222222-2222-2222-2222-222222222222';
const USER_INTRUDER = '33333333-3333-3333-3333-333333333333';
const CONV_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

describe('Socket.IO Gateway & Chat API tests', () => {
  let httpServer: ReturnType<typeof createServer>;
  let gateway: SocketGateway;
  let port: number;
  const stored = new Map<string, { id: number; body: string; clientMsgId: string }>();

  beforeAll(async () => {
    const fakePool = {
      query: async () => ({ rows: [] }),
    } as unknown as Pool;

    const fakeChatService = {
      assertCanAccess: async (convId: string, userId: string) => {
        if (convId !== CONV_ID || (userId !== USER_A && userId !== USER_B)) {
          throw new ForbiddenError('Not a member');
        }
      },
      sendMessage: async (convId: string, senderId: string, body: string, clientMsgId: string) => {
        if (convId !== CONV_ID || (senderId !== USER_A && senderId !== USER_B)) {
          throw new ForbiddenError('Not a member');
        }
        const existing = stored.get(clientMsgId);
        if (existing) {
          return {
            created: false,
            message: {
              id: existing.id,
              conversationId: convId,
              senderId,
              body: existing.body,
              clientMsgId,
              createdAt: new Date().toISOString(),
              deliveredAt: null,
              editedAt: null,
            },
          };
        }
        const id = stored.size + 1;
        stored.set(clientMsgId, { id, body, clientMsgId });
        return {
          created: true,
          message: {
            id,
            conversationId: convId,
            senderId,
            body,
            clientMsgId,
            createdAt: new Date().toISOString(),
            deliveredAt: null,
            editedAt: null,
          },
        };
      },
      markDelivered: async (_c: string, _u: string, messageId: number) => ({
        messageId,
        deliveredAt: new Date().toISOString(),
      }),
      markRead: async (conversationId: string, userId: string, lastReadMessageId: number) => ({
        conversationId,
        userId,
        lastReadMessageId,
      }),
    } as unknown as ChatService;

    httpServer = createServer();
    gateway = createSocketGateway(httpServer, fakePool, testEnv, fakeChatService);
    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await gateway.close();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  it('rejects unauthenticated socket handshakes', async () => {
    const client = ioc(`http://127.0.0.1:${port}`, { autoConnect: false });
    const err = await new Promise<Error>((resolve) => {
      client.on('connect_error', resolve);
      client.connect();
    });
    expect(err.message).toBe('UNAUTHORIZED');
    client.close();
  });

  it('prevents IDOR room join and delivers idempotent messages between members', async () => {
    const tokenA = signAccessToken({ sub: USER_A, role: 'student', email: 'a@nit.edu' }, testEnv.JWT_ACCESS_SECRET);
    const tokenB = signAccessToken({ sub: USER_B, role: 'student', email: 'b@nit.edu' }, testEnv.JWT_ACCESS_SECRET);
    const tokenIntruder = signAccessToken({ sub: USER_INTRUDER, role: 'student', email: 'c@nit.edu' }, testEnv.JWT_ACCESS_SECRET);

    const clientA = ioc(`http://127.0.0.1:${port}`, { auth: { token: tokenA } });
    const clientB = ioc(`http://127.0.0.1:${port}`, { auth: { token: tokenB } });
    const clientIntruder = ioc(`http://127.0.0.1:${port}`, { auth: { token: tokenIntruder } });

    await Promise.all([
      new Promise<void>((r) => clientA.on('connect', r)),
      new Promise<void>((r) => clientB.on('connect', r)),
      new Promise<void>((r) => clientIntruder.on('connect', r)),
    ]);

    const intruderJoin = await new Promise<{ ok: boolean }>((r) =>
      clientIntruder.emit('conversation:join', CONV_ID, r),
    );
    expect(intruderJoin.ok).toBe(false);

    const joinA = await new Promise<{ ok: boolean }>((r) => clientA.emit('conversation:join', CONV_ID, r));
    const joinB = await new Promise<{ ok: boolean }>((r) => clientB.emit('conversation:join', CONV_ID, r));
    expect(joinA.ok).toBe(true);
    expect(joinB.ok).toBe(true);

    const receivedPromise = new Promise<{ body: string; clientMsgId: string }>((r) =>
      clientB.once('message:new', r),
    );

    const ack1 = await new Promise<{ ok: boolean; message: { id: number } }>((r) =>
      clientA.emit(
        'message:send',
        { conversationId: CONV_ID, body: 'Hello B!', clientMsgId: 'msg-1' },
        r,
      ),
    );
    const ack2 = await new Promise<{ ok: boolean; message: { id: number } }>((r) =>
      clientA.emit(
        'message:send',
        { conversationId: CONV_ID, body: 'Hello B!', clientMsgId: 'msg-1' },
        r,
      ),
    );

    expect(ack1.ok).toBe(true);
    expect(ack2.ok).toBe(true);
    expect(ack2.message.id).toBe(ack1.message.id);

    const received = await receivedPromise;
    expect(received.body).toBe('Hello B!');

    clientA.close();
    clientB.close();
    clientIntruder.close();
  });

  it('requires auth and validates UUID params on REST chat endpoints', async () => {
    const app = createApp(testEnv);
    const unauth = await request(app).get('/api/v1/conversations');
    expect(unauth.status).toBe(401);

    const token = signAccessToken({ sub: USER_A, role: 'student', email: 'a@nit.edu' }, testEnv.JWT_ACCESS_SECRET);
    const badId = await request(app)
      .get('/api/v1/conversations/not-a-uuid/messages')
      .set('Authorization', `Bearer ${token}`);
    expect(badId.status).toBe(400);
  });
});
