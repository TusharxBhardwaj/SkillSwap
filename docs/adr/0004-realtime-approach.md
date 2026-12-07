# ADR 0004: Real-Time Approach — Socket.IO

- **Status:** Accepted
- **Date:** 2026-11-30

## Context
SkillSwap needs real-time direct and group chat (with delivery/read receipts and typing indicators), live presence, and instant in-app notifications.

## Decision
Use **Socket.IO** attached to the Express HTTP server, authenticating on handshake via JWT access tokens and verifying room membership server-side on every join and message event.

## Alternatives Considered
- **Raw WebSockets (`ws`):** Lighter weight, but requires manually implementing rooms, acknowledgements, reconnection backoff, and fallback transports.
- **Server-Sent Events (SSE):** Unidirectional; less ergonomic for bidirectional typing indicators and message acknowledgements.
- **Hosted Pub/Sub (Pusher/Ably):** Adds external cost and vendor dependency.

## Consequences
- Built-in room management, ack callbacks for `client_msg_id` idempotency, and automatic reconnection.
- Multi-instance horizontal scaling will require sticky sessions and the Socket.IO Redis adapter (documented as a future scale step).
