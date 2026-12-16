import type { Viewer } from "../env";
import { forbidden, notFound } from "../lib/errors";
import { nowIso } from "../lib/ids";
import { getPost } from "./posts";

/** Idempotent like/unlike; the count is recomputed in the same batch so races cannot drift it. */
export async function setLike(db: D1Database, viewer: Viewer, postId: string, liked: boolean) {
  const p = await getPost(db, postId);
  if (!p || p.status !== "published" || p.correction_of_id) throw notFound();
  if (p.author_id === viewer.user.id) throw forbidden("Kendi kaydını beğenemezsin.");
  const change = liked
    ? db
        .prepare("INSERT INTO likes (user_id, post_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING")
        .bind(viewer.user.id, postId, nowIso())
    : db.prepare("DELETE FROM likes WHERE user_id = ? AND post_id = ?").bind(viewer.user.id, postId);
  const recount = db
    .prepare(
      "UPDATE posts SET like_count = (SELECT COUNT(*) FROM likes WHERE post_id = ?) WHERE id = ? RETURNING like_count",
    )
    .bind(postId, postId);
  const [, res] = await db.batch<{ like_count: number }>([change, recount]);
  return { liked, like_count: res?.results[0]?.like_count ?? 0 };
}

export async function likedSet(db: D1Database, userId: string, postIds: string[]): Promise<Set<string>> {
  if (postIds.length === 0) return new Set();
  const r = await db
    .prepare("SELECT post_id FROM likes WHERE user_id = ? AND post_id IN (SELECT value FROM json_each(?))")
    .bind(userId, JSON.stringify(postIds))
    .all<{ post_id: string }>();
  return new Set(r.results.map((x) => x.post_id));
}
