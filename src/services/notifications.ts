import { newId, nowIso } from "../lib/ids";

export type NotificationKind =
  | "reply_published"
  | "reply_accepted"
  | "post_approved"
  | "post_rejected"
  | "post_hidden";

export const NOTIFICATION_TEXT: Record<NotificationKind, string> = {
  reply_published: "Kaydına yeni bir yanıt geldi.",
  reply_accepted: "Yanıtın kabul edildi.",
  post_approved: "Kaydın onaylandı ve yayımlandı.",
  post_rejected: "Kaydın onaylanmadı.",
  post_hidden: "Kaydın moderatör tarafından gizlendi.",
};

export function notificationStmt(db: D1Database, userId: string, kind: NotificationKind, postId: string) {
  return db
    .prepare("INSERT INTO notifications (id, user_id, kind, post_id, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(newId("n"), userId, kind, postId, nowIso());
}

export interface NotificationRow {
  id: string;
  kind: NotificationKind;
  post_id: string | null;
  created_at: string;
  read_at: string | null;
  parent_id: string | null;
  excerpt: string | null;
}

export async function listNotifications(
  db: D1Database,
  userId: string,
  limit = 50,
): Promise<NotificationRow[]> {
  const r = await db
    .prepare(
      `SELECT n.id, n.kind, n.post_id, n.created_at, n.read_at, p.parent_id,
              CASE WHEN p.status IN ('published', 'pending_review', 'rejected', 'hidden') THEN substr(p.content, 1, 140) END AS excerpt
       FROM notifications n LEFT JOIN posts p ON p.id = n.post_id
       WHERE n.user_id = ? ORDER BY n.created_at DESC LIMIT ?`,
    )
    .bind(userId, limit)
    .all<NotificationRow>();
  return r.results;
}

export async function unreadCount(db: D1Database, userId: string): Promise<number> {
  const r = await db
    .prepare("SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL")
    .bind(userId)
    .first<{ n: number }>();
  return r?.n ?? 0;
}

export async function markAllRead(db: D1Database, userId: string, ids?: string[]): Promise<number> {
  const now = nowIso();
  const r = ids?.length
    ? await db
        .prepare(
          "UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL AND id IN (SELECT value FROM json_each(?))",
        )
        .bind(now, userId, JSON.stringify(ids))
        .run()
    : await db
        .prepare("UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL")
        .bind(now, userId)
        .run();
  return r.meta.changes;
}
