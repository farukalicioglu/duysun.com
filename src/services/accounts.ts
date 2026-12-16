import type { Role } from "../env";
import { badRequest, conflict, notFound } from "../lib/errors";
import { nowIso } from "../lib/ids";
import { validateUsername } from "../lib/text";
import { auditStmt } from "./audit";
import { getUserRow } from "./users";

/** Choose username (Google sign-ups) and accept the CC BY 4.0 terms. Usernames cannot be changed later. */
export async function completeProfile(db: D1Database, userId: string, username: string) {
  const v = validateUsername(username);
  if (!v.ok) throw badRequest(v.error, { username: v.error });
  const user = await getUserRow(db, userId);
  if (!user) throw notFound();
  if (user.username) throw conflict("Rumuz zaten belirlenmiş; değiştirilemez.");
  try {
    await db
      .prepare(
        "UPDATE users SET username = ?, license_accepted_at = COALESCE(license_accepted_at, ?), updated_at = ? WHERE id = ? AND username IS NULL",
      )
      .bind(v.value, nowIso(), nowIso(), userId)
      .run();
  } catch (e) {
    if (String(e).includes("UNIQUE")) throw conflict("Bu rumuz kullanılıyor.");
    throw e;
  }
}

export async function usernameTaken(db: D1Database, username: string): Promise<boolean> {
  return Boolean(
    await db.prepare("SELECT 1 FROM users WHERE username = ? COLLATE NOCASE").bind(username).first(),
  );
}

/**
 * Account deletion (kapsam §4): personal data removed, sessions/tokens revoked, posts kept but shown as
 * "silinmiş kullanıcı"; pending posts are withdrawn; username is never reused.
 */
export async function deleteAccount(db: D1Database, userId: string) {
  const now = nowIso();
  await db.batch([
    db
      .prepare(
        `UPDATE users SET status = 'deleted', email = 'deleted+' || id || '@invalid.duysun', name = '', image = NULL,
           email_verified = 0, trusted = 0, deleted_at = ?, updated_at = ? WHERE id = ?`,
      )
      .bind(now, now, userId),
    db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM auth_accounts WHERE user_id = ?").bind(userId),
    db
      .prepare("UPDATE api_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL")
      .bind(now, userId),
    db.prepare("DELETE FROM notifications WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM idempotency_keys WHERE user_id = ?").bind(userId),
    db
      .prepare(
        "UPDATE posts SET status = 'withdrawn', withdrawn_at = ? WHERE author_id = ? AND status = 'pending_review'",
      )
      .bind(now, userId),
    auditStmt(db, userId, "user.delete", "user", userId),
  ]);
}

export async function suspendUser(db: D1Database, actorId: string, userId: string, reason: string) {
  if (!reason.trim()) throw badRequest("Gerekçe gerekli.", { reason: "Gerekçe gerekli." });
  const u = await getUserRow(db, userId);
  if (!u || u.status === "deleted") throw notFound();
  if (u.role === "admin") throw badRequest("Yönetici hesabı askıya alınamaz.");
  const now = nowIso();
  await db.batch([
    db
      .prepare(
        "UPDATE users SET status = 'suspended', trusted = 0, trust_mode = 'auto', updated_at = ? WHERE id = ?",
      )
      .bind(now, userId),
    db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId),
    db
      .prepare("UPDATE api_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL")
      .bind(now, userId),
    auditStmt(db, actorId, "user.suspend", "user", userId, { reason }),
  ]);
}

export async function unsuspendUser(db: D1Database, actorId: string, userId: string) {
  const r = await db
    .prepare("UPDATE users SET status = 'active', updated_at = ? WHERE id = ? AND status = 'suspended'")
    .bind(nowIso(), userId)
    .run();
  if (r.meta.changes === 0) throw conflict("Kullanıcı askıda değil.");
  await auditStmt(db, actorId, "user.unsuspend", "user", userId).run();
}

export async function setTrust(db: D1Database, actorId: string, userId: string, trusted: boolean) {
  const u = await getUserRow(db, userId);
  if (!u || u.status === "deleted") throw notFound();
  await db.batch([
    db
      .prepare("UPDATE users SET trusted = ?, trust_mode = 'manual', updated_at = ? WHERE id = ?")
      .bind(trusted ? 1 : 0, nowIso(), userId),
    auditStmt(db, actorId, trusted ? "user.trust_grant" : "user.trust_revoke", "user", userId),
  ]);
}

export async function resetTrustAuto(db: D1Database, actorId: string, userId: string) {
  await db.batch([
    db.prepare("UPDATE users SET trust_mode = 'auto', updated_at = ? WHERE id = ?").bind(nowIso(), userId),
    auditStmt(db, actorId, "user.trust_auto", "user", userId),
  ]);
}

export async function setRole(db: D1Database, actorId: string, userId: string, role: Role) {
  if (!["member", "moderator", "admin"].includes(role)) throw badRequest("Geçersiz rol.");
  if (actorId === userId) throw badRequest("Kendi rolünü değiştiremezsin.");
  const u = await getUserRow(db, userId);
  if (!u || u.status === "deleted") throw notFound();
  await db.batch([
    db.prepare("UPDATE users SET role = ?, updated_at = ? WHERE id = ?").bind(role, nowIso(), userId),
    auditStmt(db, actorId, "user.role", "user", userId, { from: u.role, to: role }),
  ]);
}
