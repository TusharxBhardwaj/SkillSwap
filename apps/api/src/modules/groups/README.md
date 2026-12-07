# `apps/api/src/modules/groups`

Learning communities, public/private visibility, membership roles, group chat membership sync, and discussion posts.

## Permission Matrix (`groups.permissions.ts`)
| Action | Owner | Admin | Member | Non-member / Pending |
|---|---|---|---|---|
| `view_private` | Yes | Yes | Yes | No |
| `post` | Yes | Yes | Yes | No |
| `delete_any_post` | Yes | Yes | No | No |
| `approve_member` / `invite_member` / `remove_member` | Yes | Yes | No | No |
| `edit_group` / `create_group_session` | Yes | Yes | No | No |
| `promote_demote` / `transfer_ownership` / `delete_group` | Yes | No | No | No |

## Endpoints (`/api/v1`)
- `POST /groups`, `GET /groups`, `GET/PATCH/DELETE /groups/:id`
- `POST /groups/:id/join`, `/leave`, `/invite`, `/members/:userId/approve`
- `PATCH /groups/:id/members/:userId`, `DELETE /groups/:id/members/:userId`
- `GET/POST /groups/:id/posts`
