/**
 * Strict allow-list for the Admin DB Inspector.
 * Secret tables (refresh_tokens, email_tokens, messages) and sensitive columns
 * (password_hash, token_hash, body) are intentionally excluded.
 */
export const DB_INSPECTOR_ALLOWLIST: Record<string, readonly string[]> = {
  institutions: ['id', 'name', 'email_domains', 'country', 'is_active', 'created_at'],
  users: ['id', 'email', 'role', 'status', 'email_verified_at', 'timezone', 'is_demo', 'created_at'],
  profiles: ['user_id', 'display_name', 'department', 'profile_completion', 'is_discoverable', 'updated_at'],
  skill_categories: ['id', 'name', 'slug', 'created_at'],
  skills: ['id', 'category_id', 'name', 'slug', 'status', 'created_at'],
  sessions: ['id', 'host_id', 'kind', 'title', 'starts_at', 'ends_at', 'status', 'version'],
  groups: ['id', 'name', 'slug', 'visibility', 'created_by', 'created_at'],
  reports: ['id', 'reporter_id', 'target_type', 'target_id', 'reason', 'status', 'created_at'],
  audit_logs: ['id', 'actor_id', 'action', 'target_type', 'target_id', 'created_at'],
  db_error_log: ['id', 'at', 'operation', 'code', 'message_redacted'],
};

export function isAllowlistedTable(tableName: string): boolean {
  return Object.prototype.hasOwnProperty.call(DB_INSPECTOR_ALLOWLIST, tableName);
}

export function getAllowlistedColumns(tableName: string): readonly string[] | null {
  if (!isAllowlistedTable(tableName)) return null;
  return DB_INSPECTOR_ALLOWLIST[tableName] ?? null;
}
