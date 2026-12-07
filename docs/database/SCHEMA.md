# SkillSwap Database Schema

SkillSwap uses **PostgreSQL 14+** (developed on PostgreSQL 16) with extensions `pgcrypto`, `pg_trgm`, `citext`, and `btree_gist`.

## Entity-Relationship Diagram

```mermaid
erDiagram
  institutions ||--o{ users : "verifies domain"
  users ||--|| profiles : "has"
  users ||--o{ auth_identities : "links"
  users ||--o{ refresh_tokens : "holds"
  users ||--o{ email_tokens : "receives"
  users ||--o{ user_skills : "lists"
  skill_categories ||--o{ skills : "groups"
  skills ||--o{ user_skills : "referenced by"
  users ||--o{ availability_slots : "sets"
  users ||--o{ connections : "requests/receives"
  users ||--o{ match_scores : "caches"
  users ||--o{ sessions : "hosts"
  groups ||--o{ sessions : "scopes"
  sessions ||--o{ session_participants : "includes"
  sessions ||--o{ user_busy_slots : "locks"
  users ||--o{ user_busy_slots : "prevents overlap"
  groups ||--o{ group_members : "has"
  groups ||--o{ group_posts : "contains"
  conversations ||--o{ conversation_members : "has"
  conversations ||--o{ messages : "stores"
  sessions ||--o{ reviews : "reviewed via"
  users ||--|| reputation : "tracks"
  users ||--o{ notifications : "receives"
  users ||--o{ audit_logs : "audited"
```

## Key Integrity Guarantees
- **Double-Booking Prevention:** `user_busy_slots` enforces `EXCLUDE USING gist (user_id WITH =, time_range WITH &&)`. Concurrent overlapping bookings fail atomically with PostgreSQL SQLSTATE `23P01`, mapped by the API to `409 SESSION_CONFLICT`.
- **Unordered Connection Uniqueness:** `connections_unordered_pair_idx` indexes `(LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id))` alongside `CHECK (requester_id <> addressee_id)`.
- **One Review Per Participant Per Session:** `UNIQUE (session_id, reviewer_id)` and `CHECK (reviewer_id <> reviewee_id)`.
- **Append-Only Audit Trail:** `UPDATE` and `DELETE` on `audit_logs` are revoked from the runtime application role.
- **Required Indexes:** GIN trigram (`skills.name`, `profiles.display_name`, `groups.name`), GIN `tsvector` (`profiles.bio`, `groups.description`), B-tree (`user_skills(skill_id, kind)`), `messages(conversation_id, id DESC)`, partial index on active `sessions(starts_at)`, and `notifications(user_id, read_at, created_at DESC)`.
