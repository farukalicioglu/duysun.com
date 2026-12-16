import { badRequest, conflict } from "../lib/errors";
import { nowIso, sha256Hex } from "../lib/ids";

const TTL_MS = 24 * 3600_000;

/**
 * Runs fn once per (user, Idempotency-Key). A retry with the same body replays the stored response;
 * the same key with a different body is rejected with 409.
 */
export async function withIdempotency(
  db: D1Database,
  userId: string,
  key: string | undefined,
  fingerprint: string,
  fn: () => Promise<{ status: number; body: unknown }>,
): Promise<{ status: number; body: unknown; replayed: boolean }> {
  if (!key) return { ...(await fn()), replayed: false };
  if (key.length > 128 || !/^[\x21-\x7e]+$/.test(key)) throw badRequest("Geçersiz Idempotency-Key.");
  const hash = await sha256Hex(fingerprint);
  const existing = await db
    .prepare(
      "SELECT request_hash, response_status, response_body, created_at FROM idempotency_keys WHERE user_id = ? AND key = ?",
    )
    .bind(userId, key)
    .first<{
      request_hash: string;
      response_status: number | null;
      response_body: string | null;
      created_at: string;
    }>();
  if (existing && Date.now() - Date.parse(existing.created_at) > TTL_MS) {
    await db.prepare("DELETE FROM idempotency_keys WHERE user_id = ? AND key = ?").bind(userId, key).run();
  } else if (existing) {
    if (existing.request_hash !== hash) throw conflict("Bu Idempotency-Key farklı bir istekle kullanılmış.");
    if (existing.response_status === null) throw conflict("Aynı Idempotency-Key ile istek hâlâ işleniyor.");
    return {
      status: existing.response_status,
      body: JSON.parse(existing.response_body ?? "null"),
      replayed: true,
    };
  }
  const ins = await db
    .prepare(
      "INSERT INTO idempotency_keys (user_id, key, request_hash, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING",
    )
    .bind(userId, key, hash, nowIso())
    .run();
  if (ins.meta.changes === 0) throw conflict("Aynı Idempotency-Key ile istek hâlâ işleniyor.");
  try {
    const res = await fn();
    await db
      .prepare(
        "UPDATE idempotency_keys SET response_status = ?, response_body = ? WHERE user_id = ? AND key = ?",
      )
      .bind(res.status, JSON.stringify(res.body), userId, key)
      .run();
    return { ...res, replayed: false };
  } catch (e) {
    await db.prepare("DELETE FROM idempotency_keys WHERE user_id = ? AND key = ?").bind(userId, key).run();
    throw e;
  }
}
