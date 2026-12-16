import { newId, nowIso } from "../lib/ids";

export function auditStmt(
  db: D1Database,
  actorId: string | null,
  action: string,
  targetType: string,
  targetId: string | null,
  meta?: Record<string, unknown>,
): D1PreparedStatement {
  return db
    .prepare(
      "INSERT INTO audit_logs (id, actor_id, action, target_type, target_id, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(newId("l"), actorId, action, targetType, targetId, meta ? JSON.stringify(meta) : null, nowIso());
}
