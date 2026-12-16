import type { Context } from "hono";
import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { requireViewer } from "../auth/viewer";
import type { AppEnv } from "../env";
import { AppError, badRequest, forbidden, notFound } from "../lib/errors";
import { canonicalLanguage } from "../lib/text";
import { withIdempotency } from "../services/idempotency";
import { likedSet, setLike } from "../services/likes";
import { listNotifications, markAllRead, unreadCount } from "../services/notifications";
import {
  canView,
  createCorrection,
  createPost,
  decodeCursor,
  getPost,
  listOwnPosts,
  listPublished,
  listReplies,
  serializeOwnPosts,
  serializePosts,
  setAcceptedReply,
  withdrawPost,
} from "../services/posts";
import { clientIp, hit, LIMITS } from "../services/ratelimit";
import { createReport } from "../services/reports";
import {
  countActiveTokens,
  createToken,
  listTokens,
  MAX_TOKENS_PER_USER,
  publicToken,
  revokeToken,
} from "../services/tokens";
import { getUserByUsername, publicUser } from "../services/users";
import {
  parseOrThrow,
  ROOT_TYPES,
  reportSchema,
  tokenSchema,
  validatePostInput,
} from "../services/validation";

export const api = new Hono<AppEnv>();

api.use("*", async (c, next) => {
  await hit(c.env.DB, `api:${clientIp(c.req.raw.headers)}`, LIMITS.api);
  await next();
  c.header("Cache-Control", "no-store");
});

async function readJson(c: Context<AppEnv>): Promise<{ data: unknown; text: string }> {
  const text = await c.req.text();
  if (!text) return { data: {}, text };
  try {
    return { data: JSON.parse(text), text };
  } catch {
    throw badRequest("Gövde geçerli JSON olmalı.");
  }
}

function limitParam(c: Context<AppEnv>, def = 20): number {
  const raw = c.req.query("limit");
  if (!raw) return def;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 1 || n > 100) throw badRequest("limit 1 ile 100 arasında olmalı.");
  return n;
}

function feedFilters(c: Context<AppEnv>) {
  const type = c.req.query("type") || null;
  if (type && !(ROOT_TYPES as readonly string[]).includes(type) && type !== "reply") {
    throw badRequest("type question, announcement, information veya reply olmalı.");
  }
  const langRaw = c.req.query("language");
  const language = langRaw ? canonicalLanguage(langRaw) : null;
  if (langRaw && !language) throw badRequest("language geçerli bir BCP 47 kodu olmalı.");
  const q = c.req.query("q")?.trim() || null;
  if (q && q.length > 200) throw badRequest("q en fazla 200 karakter olabilir.");
  return { type, language, tag: c.req.query("tag") || null, q };
}

const base = (c: Context<AppEnv>) => c.env.BASE_URL;

// ------------------------------------------------------------------ public reads

api.get("/posts", async (c) => {
  const page = await listPublished(c.env.DB, {
    ...feedFilters(c),
    cursor: decodeCursor(c.req.query("cursor")),
    limit: limitParam(c),
  });
  return c.json({ data: await serializePosts(c.env.DB, base(c), page.items), next_cursor: page.nextCursor });
});

api.get("/posts/:id", async (c) => {
  const p = await getPost(c.env.DB, c.req.param("id"));
  const viewer = c.get("viewer");
  if (!p || !canView(p, viewer)) throw notFound();
  if (p.status === "published" || p.status === "withdrawn") {
    const [out] = await serializePosts(c.env.DB, base(c), [p]);
    return c.json({ data: out });
  }
  // owner (or staff) sees the moderation status of non-public posts
  const [own] = await serializeOwnPosts(c.env.DB, base(c), [p]);
  return c.json({ data: own });
});

api.get("/posts/:id/replies", async (c) => {
  const p = await getPost(c.env.DB, c.req.param("id"));
  if (!p || (p.status !== "published" && p.status !== "withdrawn") || p.parent_id) throw notFound();
  const page = await listReplies(c.env.DB, p.id, decodeCursor(c.req.query("cursor")), limitParam(c, 50));
  return c.json({ data: await serializePosts(c.env.DB, base(c), page.items), next_cursor: page.nextCursor });
});

api.get("/users/:username", async (c) => {
  const u = await getUserByUsername(c.env.DB, c.req.param("username"));
  if (!u) throw notFound("Kullanıcı bulunamadı.");
  const counts = await c.env.DB.prepare(
    "SELECT SUM(parent_id IS NULL) AS posts, SUM(parent_id IS NOT NULL) AS replies FROM posts WHERE author_id = ? AND status = 'published' AND correction_of_id IS NULL",
  )
    .bind(u.id)
    .first<{ posts: number | null; replies: number | null }>();
  return c.json({
    data: { ...publicUser(u), post_count: counts?.posts ?? 0, reply_count: counts?.replies ?? 0 },
  });
});

api.get("/users/:username/posts", async (c) => {
  const u = await getUserByUsername(c.env.DB, c.req.param("username"));
  if (!u) throw notFound("Kullanıcı bulunamadı.");
  const page = await listPublished(c.env.DB, {
    authorId: u.id,
    includeReplies: true,
    cursor: decodeCursor(c.req.query("cursor")),
    limit: limitParam(c),
  });
  return c.json({ data: await serializePosts(c.env.DB, base(c), page.items), next_cursor: page.nextCursor });
});

api.get("/tags/:tag/posts", async (c) => {
  const page = await listPublished(c.env.DB, {
    ...feedFilters(c),
    tag: c.req.param("tag"),
    cursor: decodeCursor(c.req.query("cursor")),
    limit: limitParam(c),
  });
  return c.json({ data: await serializePosts(c.env.DB, base(c), page.items), next_cursor: page.nextCursor });
});

// ------------------------------------------------------------------ writes

async function postRateLimit(c: Context<AppEnv>) {
  const v = c.get("viewer")!;
  await hit(c.env.DB, `post:${v.user.id}`, v.user.trusted ? LIMITS.postTrusted : LIMITS.postUntrusted);
  await hit(c.env.DB, `post-ip:${clientIp(c.req.raw.headers)}`, LIMITS.postIp);
}

api.post("/posts", async (c) => {
  const v = requireViewer(c, { scope: "write", needUsername: true });
  const { data, text } = await readJson(c);
  const input = validatePostInput(data, { allowParent: true });
  const res = await withIdempotency(
    c.env.DB,
    v.user.id,
    c.req.header("idempotency-key"),
    `POST /posts ${text}`,
    async () => {
      await postRateLimit(c);
      const p = await createPost(c.env, v, input, "api");
      const [own] = await serializeOwnPosts(c.env.DB, base(c), [p]);
      return { status: 201, body: { data: own } };
    },
  );
  if (res.replayed) c.header("Idempotent-Replayed", "true");
  return c.json(res.body as object, res.status as ContentfulStatusCode);
});

api.post("/posts/:id/corrections", async (c) => {
  const v = requireViewer(c, { scope: "write", needUsername: true });
  const id = c.req.param("id");
  const { data, text } = await readJson(c);
  const input = validatePostInput(data, { allowParent: false });
  const res = await withIdempotency(
    c.env.DB,
    v.user.id,
    c.req.header("idempotency-key"),
    `POST /posts/${id}/corrections ${text}`,
    async () => {
      await postRateLimit(c);
      const p = await createCorrection(c.env, v, id, input, "api");
      const [own] = await serializeOwnPosts(c.env.DB, base(c), [p]);
      return { status: 201, body: { data: own } };
    },
  );
  if (res.replayed) c.header("Idempotent-Replayed", "true");
  return c.json(res.body as object, res.status as ContentfulStatusCode);
});

api.post("/posts/:id/withdraw", async (c) => {
  const v = requireViewer(c, { scope: "write" });
  const p = await withdrawPost(c.env, v, c.req.param("id"));
  const [own] = await serializeOwnPosts(c.env.DB, base(c), [p]);
  return c.json({ data: own });
});

api.put("/posts/:id/accepted-reply", async (c) => {
  const v = requireViewer(c, { scope: "write" });
  const { data } = await readJson(c);
  const replyId = (data as { reply_id?: unknown })?.reply_id;
  if (typeof replyId !== "string" || !replyId)
    throw badRequest("reply_id gerekli.", { reply_id: "Gerekli." });
  await setAcceptedReply(c.env, v, c.req.param("id"), replyId);
  return c.json({ data: { id: c.req.param("id"), accepted_reply_id: replyId } });
});

api.delete("/posts/:id/accepted-reply", async (c) => {
  const v = requireViewer(c, { scope: "write" });
  await setAcceptedReply(c.env, v, c.req.param("id"), null);
  return c.json({ data: { id: c.req.param("id"), accepted_reply_id: null } });
});

for (const method of ["put", "delete"] as const) {
  api[method]("/posts/:id/like", async (c) => {
    const v = requireViewer(c, { scope: "write" });
    await hit(c.env.DB, `like:${v.user.id}`, LIMITS.like);
    const r = await setLike(c.env.DB, v, c.req.param("id"), method === "put");
    return c.json({ data: r });
  });
}

api.post("/posts/:id/reports", async (c) => {
  const v = requireViewer(c, { scope: "write" });
  const { data } = await readJson(c);
  const body = parseOrThrow(reportSchema, data);
  await hit(c.env.DB, `report:${v.user.id}`, LIMITS.report);
  const r = await createReport(c.env.DB, v, c.req.param("id"), body.category, body.note ?? null);
  return c.json({ data: r }, 201);
});

// ------------------------------------------------------------------ me

api.get("/me", (c) => {
  const v = requireViewer(c, { scope: "read" });
  return c.json({
    data: {
      id: v.user.id,
      username: v.user.username,
      role: v.user.role,
      trusted: v.user.trusted,
      joined_at: v.user.createdAt,
      auth: v.via,
      scopes: v.scopes,
    },
  });
});

api.get("/me/posts", async (c) => {
  const v = requireViewer(c, { scope: "read" });
  const page = await listOwnPosts(c.env.DB, v.user.id, decodeCursor(c.req.query("cursor")), limitParam(c));
  return c.json({
    data: await serializeOwnPosts(c.env.DB, base(c), page.items),
    next_cursor: page.nextCursor,
  });
});

api.get("/me/notifications", async (c) => {
  const v = requireViewer(c, { scope: "read" });
  const [rows, unread] = await Promise.all([
    listNotifications(c.env.DB, v.user.id, limitParam(c, 50)),
    unreadCount(c.env.DB, v.user.id),
  ]);
  return c.json({
    data: rows.map((n) => ({
      id: n.id,
      kind: n.kind,
      post_id: n.post_id,
      post_url: n.post_id ? `${base(c)}/p/${n.post_id}` : null,
      created_at: n.created_at,
      read: n.read_at !== null,
    })),
    unread_count: unread,
  });
});

api.post("/me/notifications/read", async (c) => {
  const v = requireViewer(c, { scope: "write" });
  const { data } = await readJson(c);
  const ids = (data as { ids?: unknown })?.ids;
  if (
    ids !== undefined &&
    (!Array.isArray(ids) || ids.some((x) => typeof x !== "string") || ids.length > 200)
  ) {
    throw badRequest("ids metin dizisi olmalı (en fazla 200).");
  }
  const n = await markAllRead(c.env.DB, v.user.id, ids as string[] | undefined);
  return c.json({ data: { marked: n } });
});

api.get("/me/tokens", async (c) => {
  const v = requireViewer(c, { scope: "read" });
  return c.json({ data: (await listTokens(c.env.DB, v.user.id)).map(publicToken) });
});

api.post("/me/tokens", async (c) => {
  const v = requireViewer(c, { needUsername: true });
  if (v.via !== "session") throw forbidden("Token yalnız tarayıcı oturumuyla oluşturulabilir.");
  const { data } = await readJson(c);
  const body = parseOrThrow(tokenSchema, data);
  await hit(c.env.DB, `token:${v.user.id}`, LIMITS.token);
  if ((await countActiveTokens(c.env.DB, v.user.id)) >= MAX_TOKENS_PER_USER) {
    throw new AppError(409, "conflict", `En fazla ${MAX_TOKENS_PER_USER} etkin token olabilir.`);
  }
  const { token, row } = await createToken(c.env.DB, v.user.id, body.name, body.scopes, body.expires_in_days);
  return c.json({ data: { ...publicToken(row), token } }, 201);
});

api.delete("/me/tokens/:id", async (c) => {
  const v = requireViewer(c, { scope: "write" });
  if (!(await revokeToken(c.env.DB, v.user.id, c.req.param("id")))) throw notFound("Token bulunamadı.");
  return c.json({ data: { id: c.req.param("id"), revoked: true } });
});

// liked state helper for clients (not personal data of others)
api.get("/me/likes", async (c) => {
  const v = requireViewer(c, { scope: "read" });
  const ids = (c.req.query("post_ids") ?? "").split(",").filter(Boolean).slice(0, 100);
  const set = await likedSet(c.env.DB, v.user.id, ids);
  return c.json({ data: ids.map((id) => ({ post_id: id, liked: set.has(id) })) });
});

api.all("*", () => {
  throw notFound("Uç nokta bulunamadı.");
});
