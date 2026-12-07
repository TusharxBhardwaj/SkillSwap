import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, CheckCheck, RefreshCw, Send } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  Skeleton,
} from '../../design-system';
import { apiFetch } from '../../lib/api';
import { useAuthStore } from '../../lib/auth';
import { cn } from '../../lib/cn';
import { getSocket } from '../../lib/socket';
import { formatInTimeZone, getBrowserTimeZone } from '../../lib/time';

interface ConversationSummary {
  id: string;
  kind: 'direct' | 'group';
  title: string;
  peerId: string | null;
  avatarUrl: string | null;
  lastMessageBody: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

interface ChatMessage {
  id: number;
  conversationId: string;
  senderId: string;
  body: string;
  clientMsgId: string;
  createdAt: string;
  deliveredAt: string | null;
  pendingStatus?: 'sending' | 'failed';
}

export function MessagesPage() {
  const user = useAuthStore((s) => s.user);
  const viewerTz = user?.timezone || getBrowserTimeZone();
  const queryClient = useQueryClient();

  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState('');
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = React.useState(false);
  const [nextCursor, setNextCursor] = React.useState<number | null>(null);
  const [typingUser, setTypingUser] = React.useState<string | null>(null);
  const [onlineUsers, setOnlineUsers] = React.useState<Record<string, boolean>>({});

  const convsQuery = useQuery({
    queryKey: ['conversations'],
    queryFn: () => apiFetch<{ conversations: ConversationSummary[] }>('/api/v1/conversations'),
  });

  const conversations = convsQuery.data?.conversations ?? [];
  const activeConv = conversations.find((c) => c.id === activeId) ?? null;

  const loadMessages = React.useCallback(async (convId: string, before?: number) => {
    const qs = before ? `?before=${before}&limit=30` : '?limit=30';
    const page = await apiFetch<{
      items: ChatMessage[];
      nextCursor: number | null;
      hasMore: boolean;
    }>(`/api/v1/conversations/${convId}/messages${qs}`);

    setHasMore(page.hasMore);
    setNextCursor(page.nextCursor);
    setMessages((prev) => (before ? [...page.items, ...prev] : page.items));

    const last = page.items[page.items.length - 1];
    if (last && !before) {
      void apiFetch(`/api/v1/conversations/${convId}/read`, {
        method: 'POST',
        body: JSON.stringify({ lastReadMessageId: last.id }),
      }).catch(() => undefined);
    }
  }, []);

  React.useEffect(() => {
    if (!activeId) return;
    setMessages([]);
    void loadMessages(activeId);

    const socket = getSocket();
    if (!socket) return;
    socket.emit('conversation:join', activeId);

    const onNew = (msg: ChatMessage) => {
      if (msg.conversationId !== activeId) {
        void queryClient.invalidateQueries({ queryKey: ['conversations'] });
        return;
      }
      setMessages((prev) => {
        const filtered = prev.filter((m) => m.clientMsgId !== msg.clientMsgId);
        return [...filtered, msg];
      });
      if (msg.senderId !== user?.id) {
        socket.emit('message:delivered', { conversationId: activeId, messageId: msg.id });
        socket.emit('message:read', { conversationId: activeId, lastReadMessageId: msg.id });
      }
    };

    const onTypingStart = (p: { conversationId: string; userId: string }) => {
      if (p.conversationId === activeId && p.userId !== user?.id) setTypingUser(p.userId);
    };
    const onTypingStop = (p: { conversationId: string; userId: string }) => {
      if (p.conversationId === activeId && p.userId !== user?.id) setTypingUser(null);
    };
    const onPresence = (p: { userId: string; online: boolean }) => {
      setOnlineUsers((prev) => ({ ...prev, [p.userId]: p.online }));
    };
    const onReconnect = () => {
      void loadMessages(activeId);
    };

    socket.on('message:new', onNew);
    socket.on('typing:start', onTypingStart);
    socket.on('typing:stop', onTypingStop);
    socket.on('presence:update', onPresence);
    socket.on('connect', onReconnect);

    return () => {
      socket.off('message:new', onNew);
      socket.off('typing:start', onTypingStart);
      socket.off('typing:stop', onTypingStop);
      socket.off('presence:update', onPresence);
      socket.off('connect', onReconnect);
    };
  }, [activeId, loadMessages, queryClient, user?.id]);

  const sendPayload = (bodyText: string, clientMsgId: string) => {
    if (!activeId || !user) return;
    const optimistic: ChatMessage = {
      id: -Date.now(),
      conversationId: activeId,
      senderId: user.id,
      body: bodyText,
      clientMsgId,
      createdAt: new Date().toISOString(),
      deliveredAt: null,
      pendingStatus: 'sending',
    };
    setMessages((prev) => {
      const withoutDup = prev.filter((m) => m.clientMsgId !== clientMsgId);
      return [...withoutDup, optimistic];
    });

    const socket = getSocket();
    if (!socket || !socket.connected) {
      setMessages((prev) =>
        prev.map((m) => (m.clientMsgId === clientMsgId ? { ...m, pendingStatus: 'failed' } : m)),
      );
      return;
    }

    socket.emit(
      'message:send',
      { conversationId: activeId, body: bodyText, clientMsgId },
      (ack: { ok: boolean; message?: ChatMessage }) => {
        if (!ack?.ok || !ack.message) {
          setMessages((prev) =>
            prev.map((m) =>
              m.clientMsgId === clientMsgId ? { ...m, pendingStatus: 'failed' } : m,
            ),
          );
          return;
        }
        setMessages((prev) =>
          prev.map((m) => (m.clientMsgId === clientMsgId ? ack.message! : m)),
        );
      },
    );
  };

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed || !activeId) return;
    setDraft('');
    getSocket()?.emit('typing:stop', activeId);
    sendPayload(trimmed, crypto.randomUUID());
  };

  if (convsQuery.isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }
  if (convsQuery.isError) {
    return <ErrorState message="Unable to load conversations." onRetry={() => convsQuery.refetch()} />;
  }

  return (
    <div className="mx-auto grid h-[calc(100vh-9rem)] max-w-6xl grid-cols-1 gap-4 md:grid-cols-12">
      {/* Conversation list */}
      <Card
        className={cn(
          'flex flex-col overflow-hidden p-0 md:col-span-4',
          activeConv ? 'hidden md:flex' : 'flex',
        )}
      >
        <div className="border-b border-border p-4">
          <h1 className="text-lg font-semibold text-text">Messages</h1>
        </div>
        {conversations.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No conversations yet"
              description="Accept a connection request to start chatting."
            />
          </div>
        ) : (
          <ul className="flex-1 divide-y divide-border overflow-y-auto">
            {conversations.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setActiveId(c.id)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 p-3 text-left hover:bg-surface-2',
                    activeId === c.id && 'bg-primary-soft/50',
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar
                      name={c.title}
                      size="sm"
                      presence={c.peerId && onlineUsers[c.peerId] ? 'online' : undefined}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-text">{c.title}</p>
                      <p className="truncate text-xs text-muted">
                        {c.lastMessageBody ?? 'No messages yet'}
                      </p>
                    </div>
                  </div>
                  {c.unreadCount > 0 && <Badge variant="primary">{c.unreadCount}</Badge>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Active thread */}
      <Card
        className={cn(
          'flex flex-col overflow-hidden p-0 md:col-span-8',
          activeConv ? 'flex' : 'hidden md:flex',
        )}
      >
        {!activeConv ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <EmptyState
              title="Select a conversation"
              description="Choose a peer on the left to view messages."
            />
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 border-b border-border p-3">
              <IconButton
                label="Back to conversations"
                size="sm"
                className="md:hidden"
                onClick={() => setActiveId(null)}
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
              </IconButton>
              <Avatar name={activeConv.title} size="sm" />
              <div>
                <p className="text-sm font-semibold text-text">{activeConv.title}</p>
                {typingUser && (
                  <p className="text-xs text-primary" aria-live="polite">
                    Typing...
                  </p>
                )}
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
              {hasMore && nextCursor && (
                <div className="flex justify-center">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void loadMessages(activeConv.id, nextCursor)}
                  >
                    Load older messages
                  </Button>
                </div>
              )}

              {messages.map((m) => {
                const isMine = m.senderId === user?.id;
                return (
                  <div
                    key={m.clientMsgId}
                    className={cn('flex flex-col', isMine ? 'items-end' : 'items-start')}
                  >
                    <div
                      className={cn(
                        'max-w-[75%] whitespace-pre-wrap rounded-card px-3.5 py-2 text-sm',
                        isMine
                          ? 'bg-primary text-primary-foreground'
                          : 'border border-border bg-surface-2 text-text',
                      )}
                    >
                      {m.body}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
                      <span>
                        {formatInTimeZone(m.createdAt, viewerTz, {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {isMine && m.pendingStatus === 'failed' && (
                        <button
                          type="button"
                          onClick={() => sendPayload(m.body, m.clientMsgId)}
                          className="inline-flex items-center gap-1 text-danger hover:underline"
                        >
                          <RefreshCw className="h-3 w-3" strokeWidth={1.5} />
                          Failed – Retry
                        </button>
                      )}
                      {isMine && !m.pendingStatus && (
                        <span aria-label={m.deliveredAt ? 'Delivered' : 'Sent'}>
                          {m.deliveredAt ? (
                            <CheckCheck className="h-3.5 w-3.5 text-primary" strokeWidth={1.5} />
                          ) : (
                            <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-end gap-2 border-t border-border p-3">
              <textarea
                rows={1}
                value={draft}
                aria-label="Message composer"
                placeholder="Write a message (Enter to send, Shift+Enter for newline)..."
                onChange={(e) => {
                  setDraft(e.target.value);
                  getSocket()?.emit('typing:start', activeConv.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                className="max-h-28 flex-1 resize-none rounded-control border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-muted"
              />
              <Button onClick={handleSend} disabled={!draft.trim()} aria-label="Send message">
                <Send className="h-4 w-4" strokeWidth={1.5} />
              </Button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
