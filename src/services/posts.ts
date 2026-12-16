import type { Bindings, Viewer } from "../env";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors";
import { newId, nowIso, sha256Hex } from "../lib/ids";
import { countLinks, fold, ftsQuery, normalizeTag, tagSearchKey } from "../lib/text";
import { auditStmt } from "./audit";
import { notificationStmt } from "./notifications";
import type { PostInput, PostType } from "./validation";

export type PostStatus = "pending_review" | "published" | "rejected" | "hidden" | "withdrawn";

export interface PostRow {
  id: string;
  author_id: string;
  parent_id: string | null;
  correction_of_id: string | null;
  type: PostType | null;
  language: string | null;
  content: string;
  content_hash: string;
  source_url: string | null;
  submission_channel: "web" | "api";
  ai_assisted: number;
  status: PostStatus;
  status_reason: string | null;
  review_flag: string | null;
  created_at: string;
  published_at: string | null;
  withdrawn_at: string | null;
  like_count: number;
  reply_count: number;
  accepted_reply_id: string | null;
}

/** Post row joined with author fields. */
export interface PostWithAuthor extends PostRow {
  author_username: string | null;
  author_status: string;
}

const SELECT_POST =
  "SELECT p.*, u.username AS author_username, u.status AS author_status FROM posts p JOIN users u ON u.id = p.author_id";

export async function getPost(db: D1Database, id: string): Promise<PostWithAuthor | null> {
  return db.prepare(`${SELECT_POST} WHERE p.id = ?`).bind(id).first<PostWithAuthor>();
}

// ---------------------------------------------------------------------------------------------
// Serialisation
// ---------------------------------------------------------------------------------------------

export interface PublicCorrection {
  id: string;
  content: string;
  published_at: string | null;
  url: string;
}

export interface PublicPost {
  id: string;
  parent_id: string | null;
  correction_of_id?: string | null;
  type: PostType | null;
  language: string | null;
  tags: string[];
  content: string;
  source_url: string | null;
  author: { id: string; username: string | null } | null;
  created_at: string;
  published_at: string | null;
  status: "published";
  submission_channel: "web" | "api";
  ai_assisted: boolean;
  like_count: number;
  reply_count: number;
  accepted_reply_id?: string | null;
  corrections: PublicCorrection[];
  license: "CC-BY-4.0";
  url: string;
}

export interface WithdrawnPost {
  id: string;
  parent_id: string | null;
  status: "withdrawn";
  withdrawn_at: string | null;
  url: string;
}

export const postUrl = (base: string, id: string) => `${base}/p/${id}`;

async function loadTags(db: D1Database, ids: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (ids.length === 0) return map;
  const r = await db
    .prepare(
      "SELECT pt.post_id, t.name FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id IN (SELECT value FROM json_each(?)) ORDER BY pt.position",
    )
    .bind(JSON.stringify(ids))
    .all<{ post_id: string; name: string }>();
  for (const row of r.results) {
    const list = map.get(row.post_id) ?? [];
    list.push(row.name);
    map.set(row.post_id, list);
  }
  return map;
}

async function loadCorrections(
  db: D1Database,
  base: string,
  ids: string[],
): Promise<Map<string, PublicCorrection[]>> {
  const map = new Map<string, PublicCorrection[]>();
  if (ids.length === 0) return map;
  const r = await db
    .prepare(
      "SELECT id, correction_of_id, content, published_at FROM posts WHERE status = 'published' AND correction_of_id IN (SELECT value FROM json_each(?)) ORDER BY published_at, id",
    )
    .bind(JSON.stringify(ids))
    .all<{ id: string; correction_of_id: string; content: string; published_at: string | null }>();
  for (const row of r.results) {
    const list = map.get(row.correction_of_id) ?? [];
    list.push({
      id: row.id,
      content: row.content,
      published_at: row.published_at,
      url: postUrl(base, row.id),
    });
    map.set(row.correction_of_id, list);
  }
  return map;
}

export function withdrawnShape(base: string, p: PostRow): WithdrawnPost {
  return {
    id: p.id,
    parent_id: p.parent_id,
    status: "withdrawn",
    withdrawn_at: p.withdrawn_at,
    url: postUrl(base, p.id),
  };
}

/** Public JSON for published rows (withdrawn rows get the minimal shape). Other statuses must be filtered before. */
export async function serializePosts(
  db: D1Database,
  base: string,
  rows: PostWithAuthor[],
): Promise<(PublicPost | WithdrawnPost)[]> {
  const live = rows.filter((r) => r.status === "published");
  const ids = live.map((r) => r.id);
  const [tags, corrections] = await Promise.all([loadTags(db, ids), loadCorrections(db, base, ids)]);
  return rows.map((p) => {
    if (p.status !== "published") return withdrawnShape(base, p);
    const out: PublicPost = {
      id: p.id,
      parent_id: p.parent_id,
      type: p.type,
      language: p.language,
      tags: tags.get(p.id) ?? [],
      content: p.content,
      source_url: p.source_url,
      author: p.author_status === "deleted" ? null : { id: p.author_id, username: p.author_username },
      created_at: p.created_at,
      published_at: p.published_at,
      status: "published",
      submission_channel: p.submission_channel,
      ai_assisted: Boolean(p.ai_assisted),
      like_count: p.like_count,
      reply_count: p.reply_count,
      corrections: corrections.get(p.id) ?? [],
      license: "CC-BY-4.0",
      url: postUrl(base, p.id),
    };
    if (p.correction_of_id) out.correction_of_id = p.correction_of_id;
    if (p.type === "question" && !p.parent_id) out.accepted_reply_id = p.accepted_reply_id;
    return out;
  });
}

/** Owner view (includes status and moderator reason). */
export async function serializeOwnPosts(db: D1Database, base: string, rows: PostWithAuthor[]) {
  const tags = await loadTags(
    db,
    rows.map((r) => r.id),
  );
  return rows.map((p) => ({
    id: p.id,
    parent_id: p.parent_id,
    correction_of_id: p.correction_of_id,
    type: p.type,
    language: p.language,
    tags: tags.get(p.id) ?? [],
    content: p.status === "withdrawn" ? null : p.content,
    source_url: p.source_url,
    status: p.status,
    status_reason: p.status_reason,
    created_at: p.created_at,
    published_at: p.published_at,
    withdrawn_at: p.withdrawn_at,
    like_count: p.like_count,
    reply_count: p.reply_count,
    url: postUrl(base, p.id),
  }));
}

// ---------------------------------------------------------------------------------------------
// Visibility
// ---------------------------------------------------------------------------------------------

/** Can the viewer see this post (any form)? Public: published + withdrawn tombstones. */
export function canView(p: PostRow, viewer: Viewer | null): boolean {
  if (p.status === "published" || p.status === "withdrawn") return true;
  if (!viewer) return false;
  if (viewer.user.id === p.author_id) return true;
  return viewer.user.role === "moderator" || viewer.user.role === "admin";
}

// ---------------------------------------------------------------------------------------------
// Side effects of becoming (un)published
// ---------------------------------------------------------------------------------------------

function recountRepliesStmt(db: D1Database, parentId: string) {
  return db
    .prepare(
      "UPDATE posts SET reply_count = (SELECT COUNT(*) FROM posts WHERE parent_id = ? AND status = 'published') WHERE id = ?",
    )
    .bind(parentId, parentId);
}

async function ftsBody(db: D1Database, p: PostRow): Promise<string> {
  const tags = await loadTags(db, [p.id]);
  return fold(`${p.content} ${(tags.get(p.id) ?? []).join(" ")}`);
}

/** Statements to run when a post enters "published". */
async function publishEffects(db: D1Database, p: PostRow): Promise<D1PreparedStatement[]> {
  const stmts: D1PreparedStatement[] = [];
  if (!p.correction_of_id) {
    stmts.push(db.prepare("DELETE FROM posts_fts WHERE post_id = ?").bind(p.id));
    stmts.push(
      db.prepare("INSERT INTO posts_fts (post_id, body) VALUES (?, ?)").bind(p.id, await ftsBody(db, p)),
    );
  }
  if (p.parent_id) {
    stmts.push(recountRepliesStmt(db, p.parent_id));
    const parent = await db
      .prepare("SELECT p.author_id, u.status FROM posts p JOIN users u ON u.id = p.author_id WHERE p.id = ?")
      .bind(p.parent_id)
      .first<{ author_id: string; status: string }>();
    if (parent && parent.author_id !== p.author_id && parent.status === "active") {
      stmts.push(notificationStmt(db, parent.author_id, "reply_published", p.id));
    }
  }
  return stmts;
}

/** Statements to run when a post leaves "published". */
function unpublishEffects(db: D1Database, p: PostRow): D1PreparedStatement[] {
  const stmts: D1PreparedStatement[] = [db.prepare("DELETE FROM posts_fts WHERE post_id = ?").bind(p.id)];
  if (p.parent_id) {
    stmts.push(recountRepliesStmt(db, p.parent_id));
    stmts.push(
      db.prepare("UPDATE posts SET accepted_reply_id = NULL WHERE accepted_reply_id = ?").bind(p.id),
    );
  }
  return stmts;
}

// ---------------------------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------------------------

async function upsertTagsStmts(
  db: D1Database,
  postId: string,
  tags: string[],
): Promise<D1PreparedStatement[]> {
  const now = nowIso();
  const stmts: D1PreparedStatement[] = [];
  tags.forEach((t, i) => {
    stmts.push(
      db
        .prepare(
          "INSERT INTO tags (name, search_key, created_at) VALUES (?, ?, ?) ON CONFLICT (name) DO NOTHING",
        )
        .bind(t, tagSearchKey(t), now),
    );
    stmts.push(
      db
        .prepare("INSERT INTO post_tags (post_id, tag_id, position) SELECT ?, id, ? FROM tags WHERE name = ?")
        .bind(postId, i, t),
    );
  });
  return stmts;
}

/** Auto checks that force pre-moderation regardless of trust (kapsam §6). */
async function reviewFlag(
  db: D1Database,
  authorId: string,
  content: string,
  hash: string,
): Promise<string | null> {
  const since = new Date(Date.now() - 7 * 86400_000).toISOString();
  const dup = await db
    .prepare(
      "SELECT 1 FROM posts WHERE author_id = ? AND content_hash = ? AND created_at > ? AND status != 'withdrawn' LIMIT 1",
    )
    .bind(authorId, hash, since)
    .first();
  if (dup) return "duplicate";
  if (countLinks(content) > 3) return "links";
  return null;
}

export interface CreateResult {
  post: PostWithAuthor;
}

export async function createPost(
  env: Bindings,
  viewer: Viewer,
  input: PostInput,
  channel: "web" | "api",
): Promise<PostWithAuthor> {
  const db = env.DB;
  let type: PostType | null = input.type;
  let language = input.language;
  if (input.parentId) {
    const parent = await getPost(db, input.parentId);
    if (!parent || parent.status !== "published" || parent.correction_of_id) {
      throw badRequest("Yanıt verilecek kayıt bulunamadı veya yanıta kapalı.", {
        parent_id: "Geçersiz parent_id.",
      });
    }
    if (parent.parent_id) {
      throw badRequest("Yalnız kök yayınlara yanıt verilebilir.", {
        parent_id: "İç içe yanıt desteklenmiyor.",
      });
    }
    type = "reply";
    language = language ?? parent.language;
  }
  return insertPost(env, viewer, {
    ...input,
    type,
    language,
    channel,
    correctionOf: null,
  });
}

export async function createCorrection(
  env: Bindings,
  viewer: Viewer,
  originalId: string,
  input: PostInput,
  channel: "web" | "api",
): Promise<PostWithAuthor> {
  const original = await getPost(env.DB, originalId);
  if (!original || !canView(original, viewer)) throw notFound();
  if (original.author_id !== viewer.user.id) throw forbidden("Yalnız kaydın sahibi düzeltme ekleyebilir.");
  if (original.correction_of_id) throw badRequest("Bir düzeltmeye düzeltme eklenemez.");
  if (original.status === "withdrawn" || original.status === "rejected" || original.status === "hidden") {
    throw conflict("Bu kayda düzeltme eklenemez.");
  }
  return insertPost(env, viewer, {
    ...input,
    parentId: null,
    tags: [],
    type: original.type,
    language: input.language ?? original.language,
    channel,
    correctionOf: original.id,
  });
}

async function insertPost(
  env: Bindings,
  viewer: Viewer,
  d: Omit<PostInput, "type"> & { type: PostType | null; channel: "web" | "api"; correctionOf: string | null },
): Promise<PostWithAuthor> {
  const db = env.DB;
  const id = newId("p");
  const now = nowIso();
  const hash = await sha256Hex(fold(d.content).replace(/\s+/g, " "));
  const flag = await reviewFlag(db, viewer.user.id, d.content, hash);
  const status: PostStatus = viewer.user.trusted && !flag ? "published" : "pending_review";

  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO posts (id, author_id, parent_id, correction_of_id, type, language, content, content_hash, source_url,
          submission_channel, ai_assisted, status, review_flag, created_at, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        viewer.user.id,
        d.parentId,
        d.correctionOf,
        d.type,
        d.language,
        d.content,
        hash,
        d.sourceUrl,
        d.channel,
        d.aiAssisted ? 1 : 0,
        status,
        flag,
        now,
        status === "published" ? now : null,
      ),
    ...(await upsertTagsStmts(db, id, d.tags)),
  ];
  if (status === "published") {
    stmts.push(
      db
        .prepare(
          "INSERT INTO moderation_actions (id, post_id, moderator_id, action, from_status, to_status, created_at) VALUES (?, ?, NULL, 'auto_publish', 'new', 'published', ?)",
        )
        .bind(newId("ma"), id, now),
    );
  }
  await db.batch(stmts);
  const post = (await getPost(db, id))!;
  if (status === "published") {
    const effects = await publishEffects(db, post);
    if (effects.length) await db.batch(effects);
  }
  return (await getPost(db, id))!;
}

// ---------------------------------------------------------------------------------------------
// Status transitions
// ---------------------------------------------------------------------------------------------

export async function withdrawPost(env: Bindings, viewer: Viewer, id: string): Promise<PostWithAuthor> {
  const db = env.DB;
  const p = await getPost(db, id);
  if (!p || !canView(p, viewer)) throw notFound();
  if (p.author_id !== viewer.user.id) throw forbidden("Yalnız kaydın sahibi geri çekebilir.");
  if (p.status === "withdrawn") return p;
  if (p.status !== "published" && p.status !== "pending_review") {
    throw conflict("Bu kayıt geri çekilemez.");
  }
  const now = nowIso();
  const r = await db
    .prepare("UPDATE posts SET status = 'withdrawn', withdrawn_at = ? WHERE id = ? AND status = ?")
    .bind(now, id, p.status)
    .run();
  if (r.meta.changes === 0) throw conflict("Kayıt durumu değişti, tekrar deneyin.");
  const stmts = [
    db
      .prepare(
        "INSERT INTO moderation_actions (id, post_id, moderator_id, action, from_status, to_status, created_at) VALUES (?, ?, ?, 'withdraw', ?, 'withdrawn', ?)",
      )
      .bind(newId("ma"), id, viewer.user.id, p.status, now),
  ];
  if (p.status === "published") stmts.push(...unpublishEffects(db, p));
  await db.batch(stmts);
  return (await getPost(db, id))!;
}

export type ModAction = "approve" | "reject" | "hide" | "restore";

const TRANSITIONS: Record<ModAction, { from: PostStatus[]; to: PostStatus; reasonRequired: boolean }> = {
  approve: { from: ["pending_review", "rejected"], to: "published", reasonRequired: false },
  reject: { from: ["pending_review"], to: "rejected", reasonRequired: true },
  hide: { from: ["published"], to: "hidden", reasonRequired: true },
  restore: { from: ["hidden"], to: "published", reasonRequired: false },
};

/** Moderator decision; atomic on the expected current status. */
export async function moderate(
  env: Bindings,
  moderatorId: string,
  postId: string,
  action: ModAction,
  reason: string | null,
  internalNote: string | null,
): Promise<PostWithAuthor> {
  const db = env.DB;
  const rule = TRANSITIONS[action];
  const p = await getPost(db, postId);
  if (!p) throw notFound();
  if (!rule.from.includes(p.status)) throw conflict(`Bu kayıt "${p.status}" durumunda; işlem uygulanamaz.`);
  if (rule.reasonRequired && !reason?.trim())
    throw badRequest("Gerekçe gerekli.", { reason: "Gerekçe gerekli." });
  const now = nowIso();
  const publishedAt = rule.to === "published" ? (p.published_at ?? now) : p.published_at;
  const r = await db
    .prepare("UPDATE posts SET status = ?, status_reason = ?, published_at = ? WHERE id = ? AND status = ?")
    .bind(rule.to, reason?.trim() || null, publishedAt, postId, p.status)
    .run();
  if (r.meta.changes === 0) throw conflict("Kayıt durumu değişti, tekrar deneyin.");

  const updated = (await getPost(db, postId))!;
  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        "INSERT INTO moderation_actions (id, post_id, moderator_id, action, from_status, to_status, reason, internal_note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(
        newId("ma"),
        postId,
        moderatorId,
        action,
        p.status,
        rule.to,
        reason?.trim() || null,
        internalNote?.trim() || null,
        now,
      ),
    auditStmt(db, moderatorId, `post.${action}`, "post", postId, { from: p.status, to: rule.to }),
  ];
  if (rule.to === "published") stmts.push(...(await publishEffects(db, updated)));
  if (p.status === "published") stmts.push(...unpublishEffects(db, p));

  const authorActive = p.author_status === "active";
  if (authorActive && action === "approve")
    stmts.push(notificationStmt(db, p.author_id, "post_approved", postId));
  if (authorActive && action === "reject")
    stmts.push(notificationStmt(db, p.author_id, "post_rejected", postId));
  if (authorActive && action === "hide") stmts.push(notificationStmt(db, p.author_id, "post_hidden", postId));
  if (action === "hide") {
    // Hiding removes trust automatically (kapsam §4).
    stmts.push(
      db.prepare("UPDATE users SET trusted = 0, trust_mode = 'auto' WHERE id = ?").bind(p.author_id),
    );
  }
  await db.batch(stmts);
  if (rule.to === "published") await evaluateTrust(env, p.author_id);
  return (await getPost(db, postId))!;
}

/** Auto trust rule (kapsam §4). Manual mode is never changed automatically. */
export async function evaluateTrust(env: Bindings, userId: string): Promise<boolean> {
  const db = env.DB;
  const threshold = Number.parseInt(env.TRUST_THRESHOLD || "5", 10);
  const u = await db
    .prepare("SELECT trusted, trust_mode, status, email_verified FROM users WHERE id = ?")
    .bind(userId)
    .first<{ trusted: number; trust_mode: string; status: string; email_verified: number }>();
  if (!u || u.trusted || u.trust_mode === "manual" || u.status !== "active" || !u.email_verified)
    return false;
  const since = new Date(Date.now() - 30 * 86400_000).toISOString();
  const stats = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM posts WHERE author_id = ?1 AND status = 'published') AS published,
         (SELECT COUNT(*) FROM moderation_actions m JOIN posts p ON p.id = m.post_id
            WHERE p.author_id = ?1 AND m.action IN ('reject', 'hide') AND m.created_at > ?2) AS bad`,
    )
    .bind(userId, since)
    .first<{ published: number; bad: number }>();
  if (!stats || stats.published < threshold || stats.bad > 0) return false;
  const r = await db
    .prepare("UPDATE users SET trusted = 1 WHERE id = ? AND trusted = 0 AND trust_mode = 'auto'")
    .bind(userId)
    .run();
  if (r.meta.changes > 0) {
    await auditStmt(db, null, "user.trust_auto_grant", "user", userId, { published: stats.published }).run();
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------------------------
// Accepted reply
// ---------------------------------------------------------------------------------------------

export async function setAcceptedReply(
  env: Bindings,
  viewer: Viewer,
  questionId: string,
  replyId: string | null,
) {
  const db = env.DB;
  const q = await getPost(db, questionId);
  if (!q || q.status !== "published") throw notFound();
  if (q.type !== "question" || q.parent_id)
    throw badRequest("Yalnız soru kayıtlarında yanıt kabul edilebilir.");
  if (q.author_id !== viewer.user.id) throw forbidden("Yalnız sorunun sahibi yanıt kabul edebilir.");
  if (replyId === null) {
    await db.prepare("UPDATE posts SET accepted_reply_id = NULL WHERE id = ?").bind(questionId).run();
    return;
  }
  const reply = await getPost(db, replyId);
  if (!reply || reply.parent_id !== questionId || reply.status !== "published") {
    throw badRequest("Kabul edilecek yanıt bu soruya ait yayımlanmış bir yanıt olmalı.", {
      reply_id: "Geçersiz.",
    });
  }
  if (q.accepted_reply_id === replyId) return;
  const stmts = [db.prepare("UPDATE posts SET accepted_reply_id = ? WHERE id = ?").bind(replyId, questionId)];
  if (reply.author_id !== viewer.user.id && reply.author_status === "active") {
    stmts.push(notificationStmt(db, reply.author_id, "reply_accepted", replyId));
  }
  await db.batch(stmts);
}

// ---------------------------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------------------------

export interface Cursor {
  at: string;
  id: string;
}

export function encodeCursor(c: Cursor): string {
  return btoa(JSON.stringify([c.at, c.id]))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function decodeCursor(s: string | undefined | null): Cursor | null {
  if (!s) return null;
  try {
    const [at, id] = JSON.parse(atob(s.replace(/-/g, "+").replace(/_/g, "/"))) as [string, string];
    if (typeof at !== "string" || typeof id !== "string") throw new Error();
    return { at, id };
  } catch {
    throw badRequest("Geçersiz cursor.");
  }
}

export interface FeedQuery {
  type?: string | null;
  language?: string | null;
  tag?: string | null;
  q?: string | null;
  authorId?: string | null;
  /** include replies (search and profile pages) */
  includeReplies?: boolean;
  cursor?: Cursor | null;
  limit: number;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** Published posts, newest first, stable order published_at + id. */
export async function listPublished(db: D1Database, f: FeedQuery): Promise<Page<PostWithAuthor>> {
  const where: string[] = ["p.status = 'published'", "p.correction_of_id IS NULL"];
  const params: unknown[] = [];
  const fts = f.q ? ftsQuery(f.q) : null;
  if (!f.includeReplies && !fts) where.push("p.parent_id IS NULL");
  if (f.type) {
    where.push("p.type = ?");
    params.push(f.type);
  }
  if (f.language) {
    where.push("(p.language = ? OR p.language LIKE ?)");
    params.push(f.language, `${f.language}-%`);
  }
  if (f.tag) {
    const t = normalizeTag(f.tag) ?? "";
    where.push(
      "p.id IN (SELECT pt.post_id FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE t.name = ? OR t.search_key = ?)",
    );
    params.push(t, tagSearchKey(t));
  }
  if (f.q && !fts) return { items: [], nextCursor: null };
  if (fts) {
    where.push("p.id IN (SELECT post_id FROM posts_fts WHERE posts_fts MATCH ?)");
    params.push(fts);
  }
  if (f.authorId) {
    where.push("p.author_id = ?");
    params.push(f.authorId);
  }
  if (f.cursor) {
    where.push("(p.published_at < ? OR (p.published_at = ? AND p.id < ?))");
    params.push(f.cursor.at, f.cursor.at, f.cursor.id);
  }
  const sql = `${SELECT_POST} WHERE ${where.join(" AND ")} ORDER BY p.published_at DESC, p.id DESC LIMIT ?`;
  params.push(f.limit + 1);
  const r = await db
    .prepare(sql)
    .bind(...params)
    .all<PostWithAuthor>();
  const rows = r.results;
  const hasMore = rows.length > f.limit;
  const items = rows.slice(0, f.limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: hasMore && last ? encodeCursor({ at: last.published_at!, id: last.id }) : null,
  };
}

/** Replies of a root, oldest first. Withdrawn replies stay as tombstones in the thread. */
export async function listReplies(
  db: D1Database,
  parentId: string,
  cursor: Cursor | null,
  limit: number,
): Promise<Page<PostWithAuthor>> {
  const params: unknown[] = [parentId];
  let extra = "";
  if (cursor) {
    extra = " AND (p.published_at > ? OR (p.published_at = ? AND p.id > ?))";
    params.push(cursor.at, cursor.at, cursor.id);
  }
  params.push(limit + 1);
  const r = await db
    .prepare(
      `${SELECT_POST} WHERE p.parent_id = ? AND p.status IN ('published', 'withdrawn') AND p.published_at IS NOT NULL${extra}
       ORDER BY p.published_at ASC, p.id ASC LIMIT ?`,
    )
    .bind(...params)
    .all<PostWithAuthor>();
  const rows = r.results;
  const hasMore = rows.length > limit;
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: hasMore && last ? encodeCursor({ at: last.published_at!, id: last.id }) : null,
  };
}

/** Everything the user wrote, any status, newest first. */
export async function listOwnPosts(
  db: D1Database,
  userId: string,
  cursor: Cursor | null,
  limit: number,
): Promise<Page<PostWithAuthor>> {
  const params: unknown[] = [userId];
  let extra = "";
  if (cursor) {
    extra = " AND (p.created_at < ? OR (p.created_at = ? AND p.id < ?))";
    params.push(cursor.at, cursor.at, cursor.id);
  }
  params.push(limit + 1);
  const r = await db
    .prepare(`${SELECT_POST} WHERE p.author_id = ?${extra} ORDER BY p.created_at DESC, p.id DESC LIMIT ?`)
    .bind(...params)
    .all<PostWithAuthor>();
  const items = r.results.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: r.results.length > limit && last ? encodeCursor({ at: last.created_at, id: last.id }) : null,
  };
}

export async function getTagsFor(db: D1Database, id: string): Promise<string[]> {
  return (await loadTags(db, [id])).get(id) ?? [];
}

export async function popularTags(db: D1Database, limit = 20): Promise<{ name: string; n: number }[]> {
  const r = await db
    .prepare(
      `SELECT t.name, COUNT(*) AS n FROM post_tags pt JOIN tags t ON t.id = pt.tag_id JOIN posts p ON p.id = pt.post_id
       WHERE p.status = 'published' GROUP BY t.id ORDER BY n DESC, t.name LIMIT ?`,
    )
    .bind(limit)
    .all<{ name: string; n: number }>();
  return r.results;
}
