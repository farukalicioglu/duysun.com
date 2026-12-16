import type { Scope } from "../env";
import { newApiToken, newId, nowIso, sha256Hex } from "../lib/ids";

export const MAX_TOKEN_DAYS = 365;
export const MAX_TOKENS_PER_USER = 20;

export interface ApiTokenRow {
  id: string;
  user_id: string;
  name: string;
  token_prefix: string;
  scopes: string;
  created_at: string;
  expires_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export function publicToken(r: ApiTokenRow) {
  return {
    id: r.id,
    name: r.name,
    prefix: r.token_prefix,
    scopes: JSON.parse(r.scopes) as Scope[],
    created_at: r.created_at,
    expires_at: r.expires_at,
    last_used_at: r.last_used_at,
    revoked_at: r.revoked_at,
  };
}

export async function createToken(
  db: D1Database,
  userId: string,
  name: string,
  scopes: Scope[],
  days: number,
): Promise<{ token: string; row: ApiTokenRow }> {
  const token = newApiToken();
  const hash = await sha256Hex(token);
  const now = new Date();
  const row: ApiTokenRow = {
    id: newId("t"),
    user_id: userId,
    name,
    token_prefix: token.slice(0, 10),
    scopes: JSON.stringify(scopes),
    created_at: now.toISOString(),
    expires_at: new Date(now.getTime() + days * 86400_000).toISOString(),
    last_used_at: null,
    revoked_at: null,
  };
  await db
    .prepare(
      "INSERT INTO api_tokens (id, user_id, name, token_hash, token_prefix, scopes, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(row.id, userId, name, hash, row.token_prefix, row.scopes, row.created_at, row.expires_at)
    .run();
  return { token, row };
}

export async function listTokens(db: D1Database, userId: string): Promise<ApiTokenRow[]> {
  const r = await db
    .prepare("SELECT * FROM api_tokens WHERE user_id = ? ORDER BY created_at DESC")
    .bind(userId)
    .all<ApiTokenRow>();
  return r.results;
}

export async function countActiveTokens(db: D1Database, userId: string): Promise<number> {
  const r = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM api_tokens WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?",
    )
    .bind(userId, nowIso())
    .first<{ n: number }>();
  return r?.n ?? 0;
}

export async function revokeToken(db: D1Database, userId: string, tokenId: string): Promise<boolean> {
  const r = await db
    .prepare("UPDATE api_tokens SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL")
    .bind(nowIso(), tokenId, userId)
    .run();
  return r.meta.changes > 0;
}

export async function revokeAllTokens(db: D1Database, userId: string): Promise<number> {
  const r = await db
    .prepare("UPDATE api_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL")
    .bind(nowIso(), userId)
    .run();
  return r.meta.changes;
}

/** Resolve a bearer token to its owner and scopes; null if unknown, revoked or expired. */
export async function resolveToken(
  db: D1Database,
  token: string,
): Promise<{ userId: string; scopes: Scope[]; tokenId: string } | null> {
  if (!/^dsy_[A-Za-z0-9]{40}$/.test(token)) return null;
  const hash = await sha256Hex(token);
  const row = await db
    .prepare(
      "SELECT id, user_id, scopes, expires_at, revoked_at, last_used_at FROM api_tokens WHERE token_hash = ?",
    )
    .bind(hash)
    .first<{
      id: string;
      user_id: string;
      scopes: string;
      expires_at: string;
      revoked_at: string | null;
      last_used_at: string | null;
    }>();
  if (!row || row.revoked_at || row.expires_at <= nowIso()) return null;
  // write last_used_at at most once per hour
  const now = Date.now();
  if (!row.last_used_at || now - Date.parse(row.last_used_at) > 3600_000) {
    await db
      .prepare("UPDATE api_tokens SET last_used_at = ? WHERE id = ?")
      .bind(new Date(now).toISOString(), row.id)
      .run();
  }
  return { userId: row.user_id, scopes: JSON.parse(row.scopes) as Scope[], tokenId: row.id };
}
