import { type Context, Hono } from "hono";
import type { FC, PropsWithChildren } from "hono/jsx";
import { requireRole } from "../auth/viewer";
import type { AppEnv, Role } from "../env";
import { badRequest } from "../lib/errors";
import { resetTrustAuto, setRole, setTrust, suspendUser, unsuspendUser } from "../services/accounts";
import { auditStmt } from "../services/audit";
import { type ModAction, moderate, type PostWithAuthor } from "../services/posts";
import { closeReportsForPost, resolveReport } from "../services/reports";
import { revokeAllTokens } from "../services/tokens";
import type { UserRow } from "../services/users";
import { REPORT_LABELS, type ReportCategory } from "../services/validation";
import { formStr, safeNext } from "../web/auth";
import { navState } from "../web/feed";
import { Flash, formatDateTime, Layout, RichText, StatusBadge, Time, TYPE_LABEL } from "../web/ui";

export const admin = new Hono<AppEnv>();

admin.use("*", async (c, next) => {
  requireRole(c, ["moderator", "admin"]);
  await next();
  c.header("Cache-Control", "no-store");
  c.header("X-Robots-Tag", "noindex");
});

const AdminTabs: FC<{ active: string; counts: { pending: number; reports: number } }> = ({
  active,
  counts,
}) => (
  <nav class="tabs" aria-label="Yönetim" style="margin-bottom:24px">
    {[
      ["", "Özet"],
      ["queue", `Onay kuyruğu (${counts.pending})`],
      ["reports", `Raporlar (${counts.reports})`],
      ["posts", "İçerik"],
      ["users", "Kullanıcılar"],
      ["audit", "Denetim kaydı"],
    ].map(([k, label]) => (
      <a href={`/admin${k ? `/${k}` : ""}`} aria-current={active === k ? "page" : undefined}>
        {label}
      </a>
    ))}
  </nav>
);

async function counts(db: D1Database) {
  const r = await db
    .prepare(
      "SELECT (SELECT COUNT(*) FROM posts WHERE status = 'pending_review') AS pending, (SELECT COUNT(*) FROM reports WHERE status = 'open') AS reports",
    )
    .first<{ pending: number; reports: number }>();
  return r ?? { pending: 0, reports: 0 };
}

async function adminPage(c: Context<AppEnv>, title: string, active: string, body: unknown) {
  const [nav, cnt] = await Promise.all([navState(c, "admin"), counts(c.env.DB)]);
  return c.html(
    <Layout title={`Yönetim · ${title}`} viewer={c.get("viewer")} nav={nav} noindex>
      <h1>Yönetim</h1>
      <AdminTabs active={active} counts={cnt} />
      <Flash code={c.req.query("m")} />
      {body as never}
    </Layout>,
  );
}

const Section: FC<PropsWithChildren<{ title: string }>> = ({ title, children }) => (
  <section class="card">
    <h2>{title}</h2>
    {children}
  </section>
);

// ------------------------------------------------------------------ dashboard

admin.get("/", async (c) => {
  const db = c.env.DB;
  const since30 = new Date(Date.now() - 30 * 86400_000).toISOString();
  const since7 = new Date(Date.now() - 7 * 86400_000).toISOString();
  const s = await db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM posts WHERE status = 'published') AS published,
        (SELECT COUNT(*) FROM posts WHERE status = 'pending_review') AS pending,
        (SELECT COUNT(*) FROM posts WHERE status = 'hidden') AS hidden,
        (SELECT COUNT(*) FROM posts WHERE status = 'rejected') AS rejected,
        (SELECT COUNT(*) FROM posts WHERE created_at > ?2) AS new7,
        (SELECT COUNT(*) FROM reports WHERE status = 'open') AS open_reports,
        (SELECT COUNT(*) FROM users WHERE status = 'active') AS users,
        (SELECT COUNT(*) FROM users WHERE trusted = 1 AND status = 'active') AS trusted,
        (SELECT MIN(created_at) FROM posts WHERE status = 'pending_review') AS oldest_pending,
        (SELECT AVG((julianday(m.created_at) - julianday(p.created_at)) * 24)
           FROM moderation_actions m JOIN posts p ON p.id = m.post_id
           WHERE m.action IN ('approve', 'reject') AND m.created_at > ?1) AS avg_wait_h,
        (SELECT COUNT(*) FROM posts WHERE parent_id IS NULL AND type = 'question' AND status = 'published') AS questions,
        (SELECT COUNT(*) FROM posts WHERE parent_id IS NULL AND type = 'question' AND status = 'published' AND reply_count > 0) AS answered,
        (SELECT COUNT(*) FROM posts WHERE parent_id IS NULL AND type = 'question' AND status = 'published' AND accepted_reply_id IS NOT NULL) AS accepted,
        (SELECT COUNT(*) FROM posts WHERE submission_channel = 'api' AND created_at > ?1) AS api30,
        (SELECT COUNT(*) FROM posts WHERE created_at > ?1) AS all30`,
    )
    .bind(since30, since7)
    .first<Record<string, number | string | null>>();
  const n = (k: string) => Number(s?.[k] ?? 0);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
  const stats: [string, string | number][] = [
    ["Onay bekleyen", n("pending")],
    ["Açık rapor", n("open_reports")],
    ["Yayında", n("published")],
    ["Son 7 gün yeni kayıt", n("new7")],
    ["Gizlenen / reddedilen", `${n("hidden")} / ${n("rejected")}`],
    ["Etkin üye (güvenilir)", `${n("users")} (${n("trusted")})`],
    ["Ort. moderasyon süresi (30 g)", s?.avg_wait_h != null ? `${Number(s.avg_wait_h).toFixed(1)} sa` : "—"],
    ["Cevaplanan soru oranı", pct(n("answered"), n("questions"))],
    ["Kabul edilen yanıt oranı", pct(n("accepted"), n("questions"))],
    ["API gönderim oranı (30 g)", pct(n("api30"), n("all30"))],
  ];
  return adminPage(
    c,
    "Özet",
    "",
    <>
      <div class="stats">
        {stats.map(([label, value]) => (
          <div class="stat">
            <b>{value}</b>
            <span>{label}</span>
          </div>
        ))}
      </div>
      {s?.oldest_pending ? (
        <p>
          En eski bekleyen kayıt: <Time iso={String(s.oldest_pending)} /> · Hedef: mesai saatlerinde 4 saat.{" "}
          <a href="/admin/queue">Kuyruğa git</a>
        </p>
      ) : (
        <p class="muted">Onay bekleyen kayıt yok.</p>
      )}
    </>,
  );
});

// ------------------------------------------------------------------ queue

const SELECT_ADMIN_POST = `SELECT p.*, u.username AS author_username, u.status AS author_status, u.trusted AS author_trusted,
  u.created_at AS author_created_at FROM posts p JOIN users u ON u.id = p.author_id`;

type AdminPost = PostWithAuthor & { author_trusted: number; author_created_at: string };

const ModForms: FC<{ p: AdminPost; back: string }> = ({ p, back }) => {
  const actions: [ModAction, string, boolean][] = [];
  if (p.status === "pending_review") actions.push(["approve", "Onayla", false], ["reject", "Reddet", true]);
  if (p.status === "rejected") actions.push(["approve", "Yine de onayla", false]);
  if (p.status === "published") actions.push(["hide", "Gizle", true]);
  if (p.status === "hidden") actions.push(["restore", "Yeniden yayımla", false]);
  return (
    <div class="btn-row">
      {actions.map(([action, label, needsReason]) =>
        needsReason ? (
          <details class="menu">
            <summary class="btn btn--danger btn--sm">{label}</summary>
            <div class="menu__body">
              <form method="post" action={`/admin/posts/${p.id}/${action}`}>
                <input type="hidden" name="back" value={back} />
                <label for={`reason-${action}-${p.id}`}>Gerekçe (yazara gösterilir)</label>
                <div class="field">
                  <input id={`reason-${action}-${p.id}`} type="text" name="reason" required maxlength={300} />
                </div>
                <label for={`note-${action}-${p.id}`}>İç not (gizli)</label>
                <div class="field">
                  <input id={`note-${action}-${p.id}`} type="text" name="internal_note" maxlength={500} />
                </div>
                <button class="btn btn--danger btn--sm" type="submit">
                  {label}
                </button>
              </form>
            </div>
          </details>
        ) : (
          <form method="post" action={`/admin/posts/${p.id}/${action}`} class="inline">
            <input type="hidden" name="back" value={back} />
            <button class="btn btn--primary btn--sm" type="submit">
              {label}
            </button>
          </form>
        ),
      )}
    </div>
  );
};

const PostRowView: FC<{ p: AdminPost; back: string }> = ({ p, back }) => (
  <tr>
    <td>
      <div class="excerpt">
        <RichText text={p.content} />
      </div>
      <div class="muted small" style="margin-top:6px">
        {p.correction_of_id ? (
          <>
            Düzeltme → <a href={`/p/${p.correction_of_id}`}>özgün kayıt</a>
          </>
        ) : p.parent_id ? (
          <>
            Yanıt → <a href={`/p/${p.parent_id}`}>soru/kayıt</a>
          </>
        ) : p.type ? (
          TYPE_LABEL[p.type]
        ) : (
          "Kayıt"
        )}{" "}
        · {p.submission_channel === "api" ? "API" : "web"}
        {p.ai_assisted ? " · AI destekli" : ""}
        {p.language ? ` · ${p.language}` : ""}
        {p.source_url ? (
          <>
            {" "}
            ·{" "}
            <a href={p.source_url} rel="noopener nofollow" target="_blank">
              kaynak
            </a>
          </>
        ) : null}
        {p.review_flag ? (
          <strong>
            {" "}
            · Otomatik işaret: {p.review_flag === "duplicate" ? "tekrar içerik" : "çok bağlantı"}
          </strong>
        ) : null}
      </div>
    </td>
    <td class="small">
      {p.author_username ? (
        <a href={`/admin/users?q=${encodeURIComponent(p.author_username)}`}>@{p.author_username}</a>
      ) : (
        "—"
      )}
      <div class="muted">
        {p.author_trusted ? "güvenilir" : "yeni"} · üye {formatDateTime(p.author_created_at)}
      </div>
    </td>
    <td class="small">
      <StatusBadge status={p.status} />
      <div class="muted">
        <Time iso={p.created_at} />
      </div>
      {p.status_reason ? <div class="muted">Gerekçe: {p.status_reason}</div> : null}
    </td>
    <td>
      <ModForms p={p} back={back} />
      <a class="small" href={`/p/${p.id}`}>
        Görüntüle
      </a>
    </td>
  </tr>
);

const PostTable: FC<{ rows: AdminPost[]; back: string }> = ({ rows, back }) =>
  rows.length === 0 ? (
    <p class="muted">Kayıt yok.</p>
  ) : (
    <table>
      <thead>
        <tr>
          <th>İçerik</th>
          <th>Yazar</th>
          <th>Durum</th>
          <th>İşlem</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => (
          <PostRowView p={p} back={back} />
        ))}
      </tbody>
    </table>
  );

admin.get("/queue", async (c) => {
  const r = await c.env.DB.prepare(
    `${SELECT_ADMIN_POST} WHERE p.status = 'pending_review' ORDER BY p.created_at ASC LIMIT 100`,
  ).all<AdminPost>();
  return adminPage(
    c,
    "Onay kuyruğu",
    "queue",
    <Section title="Onay bekleyen kayıtlar (en eski üstte)">
      <PostTable rows={r.results} back="/admin/queue" />
    </Section>,
  );
});

admin.post("/posts/:id/:action", async (c) => {
  const v = requireRole(c, ["moderator", "admin"]);
  const action = c.req.param("action") as ModAction;
  if (!["approve", "reject", "hide", "restore"].includes(action)) throw badRequest("Geçersiz işlem.");
  const body = await c.req.parseBody();
  const p = await moderate(
    c.env,
    v.user.id,
    c.req.param("id"),
    action,
    formStr(body, "reason") || null,
    formStr(body, "internal_note") || null,
  );
  if (action === "hide") await closeReportsForPost(c.env.DB, v.user.id, p.id);
  return c.redirect(
    `${safeNext(formStr(body, "back"), "/admin/queue")}${formStr(body, "back").includes("?") ? "&" : "?"}m=done`,
    303,
  );
});

// ------------------------------------------------------------------ reports

admin.get("/reports", async (c) => {
  const r = await c.env.DB.prepare(
    `SELECT r.*, ru.username AS reporter, p.content, p.status AS post_status, p.parent_id, au.username AS author
     FROM reports r JOIN posts p ON p.id = r.post_id JOIN users ru ON ru.id = r.reporter_id JOIN users au ON au.id = p.author_id
     WHERE r.status = 'open' ORDER BY r.created_at ASC LIMIT 100`,
  ).all<{
    id: string;
    post_id: string;
    category: ReportCategory;
    note: string | null;
    created_at: string;
    reporter: string | null;
    content: string;
    post_status: string;
    parent_id: string | null;
    author: string | null;
  }>();
  return adminPage(
    c,
    "Raporlar",
    "reports",
    <Section title="Açık raporlar">
      {r.results.length === 0 ? (
        <p class="muted">Açık rapor yok.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Kayıt</th>
              <th>Rapor</th>
              <th>İşlem</th>
            </tr>
          </thead>
          <tbody>
            {r.results.map((x) => (
              <tr>
                <td>
                  <div class="excerpt">
                    <RichText text={x.content} />
                  </div>
                  <div class="muted small">
                    @{x.author} · <StatusBadge status={x.post_status} /> ·{" "}
                    <a href={x.parent_id ? `/p/${x.parent_id}#r-${x.post_id}` : `/p/${x.post_id}`}>
                      görüntüle
                    </a>
                  </div>
                </td>
                <td class="small">
                  <strong>{REPORT_LABELS[x.category]}</strong>
                  {x.note ? <div>{x.note}</div> : null}
                  <div class="muted">
                    @{x.reporter} · <Time iso={x.created_at} />
                  </div>
                </td>
                <td>
                  <div class="btn-row">
                    {x.post_status === "published" ? (
                      <details class="menu">
                        <summary class="btn btn--danger btn--sm">Kaydı gizle</summary>
                        <div class="menu__body">
                          <form method="post" action={`/admin/posts/${x.post_id}/hide`}>
                            <input type="hidden" name="back" value="/admin/reports" />
                            <label for={`hr-${x.id}`}>Gerekçe (yazara gösterilir)</label>
                            <div class="field">
                              <input
                                id={`hr-${x.id}`}
                                type="text"
                                name="reason"
                                required
                                maxlength={300}
                                value={REPORT_LABELS[x.category]}
                              />
                            </div>
                            <button class="btn btn--danger btn--sm" type="submit">
                              Gizle
                            </button>
                          </form>
                        </div>
                      </details>
                    ) : null}
                    <form method="post" action={`/admin/reports/${x.id}/dismiss`} class="inline">
                      <button class="btn btn--sm" type="submit">
                        Reddet (işlem yok)
                      </button>
                    </form>
                    <form method="post" action={`/admin/reports/${x.id}/actioned`} class="inline">
                      <button class="btn btn--sm" type="submit">
                        Çözüldü
                      </button>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>,
  );
});

admin.post("/reports/:id/:outcome", async (c) => {
  const v = requireRole(c, ["moderator", "admin"]);
  const outcome = c.req.param("outcome");
  if (outcome !== "dismiss" && outcome !== "actioned") throw badRequest("Geçersiz işlem.");
  const body = await c.req.parseBody();
  await resolveReport(
    c.env.DB,
    v.user.id,
    c.req.param("id"),
    outcome === "dismiss" ? "dismissed" : "actioned",
    formStr(body, "note") || null,
  );
  return c.redirect("/admin/reports?m=done", 303);
});

// ------------------------------------------------------------------ content search

admin.get("/posts", async (c) => {
  const q = (c.req.query("q") ?? "").trim();
  const status = c.req.query("status") ?? "";
  const where: string[] = [];
  const params: unknown[] = [];
  if (q) {
    where.push("(p.content LIKE ? OR p.id = ? OR u.username = ? COLLATE NOCASE)");
    params.push(`%${q.replace(/[%_]/g, "")}%`, q, q.replace(/^@/, ""));
  }
  if (["pending_review", "published", "rejected", "hidden", "withdrawn"].includes(status)) {
    where.push("p.status = ?");
    params.push(status);
  }
  const r = await c.env.DB.prepare(
    `${SELECT_ADMIN_POST}${where.length ? ` WHERE ${where.join(" AND ")}` : ""} ORDER BY p.created_at DESC LIMIT 100`,
  )
    .bind(...params)
    .all<AdminPost>();
  const back = `/admin/posts?q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}`;
  return adminPage(
    c,
    "İçerik",
    "posts",
    <>
      <form method="get" action="/admin/posts" class="row" style="margin-bottom:20px">
        <div>
          <label for="aq">Metin, id veya @rumuz</label>
          <input id="aq" type="search" name="q" value={q} />
        </div>
        <div>
          <label for="as">Durum</label>
          <select id="as" name="status">
            <option value="">Tümü</option>
            {["pending_review", "published", "rejected", "hidden", "withdrawn"].map((s) => (
              <option value={s} selected={s === status}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div>
          <button class="btn" type="submit">
            Ara
          </button>
        </div>
      </form>
      <Section title="Sonuçlar (en yeni 100)">
        <PostTable rows={r.results} back={back} />
      </Section>
    </>,
  );
});

// ------------------------------------------------------------------ users

admin.get("/users", async (c) => {
  const q = (c.req.query("q") ?? "").trim().replace(/^@/, "");
  const r = q
    ? await c.env.DB.prepare(
        `SELECT u.*, (SELECT COUNT(*) FROM posts WHERE author_id = u.id AND status = 'published') AS published,
                (SELECT COUNT(*) FROM api_tokens WHERE user_id = u.id AND revoked_at IS NULL AND expires_at > ?) AS tokens
         FROM users u WHERE u.username LIKE ? OR u.email = ? COLLATE NOCASE OR u.id = ? ORDER BY u.created_at DESC LIMIT 50`,
      )
        .bind(new Date().toISOString(), `%${q.replace(/[%_]/g, "")}%`, q, q)
        .all<UserRow & { published: number; tokens: number }>()
    : await c.env.DB.prepare(
        `SELECT u.*, (SELECT COUNT(*) FROM posts WHERE author_id = u.id AND status = 'published') AS published,
                (SELECT COUNT(*) FROM api_tokens WHERE user_id = u.id AND revoked_at IS NULL AND expires_at > ?) AS tokens
         FROM users u ORDER BY u.created_at DESC LIMIT 50`,
      )
        .bind(new Date().toISOString())
        .all<UserRow & { published: number; tokens: number }>();
  const me = c.get("viewer")!;
  const isAdmin = me.user.role === "admin";
  const back = `/admin/users?q=${encodeURIComponent(q)}`;
  return adminPage(
    c,
    "Kullanıcılar",
    "users",
    <>
      <form method="get" action="/admin/users" style="margin-bottom:20px;max-width:480px">
        <label for="uq">Rumuz, e-posta veya id</label>
        <div class="btn-row">
          <input id="uq" type="search" name="q" value={q} style="flex:1" />
          <button class="btn" type="submit">
            Ara
          </button>
        </div>
      </form>
      <Section title={q ? "Sonuçlar" : "En yeni üyeler"}>
        <table>
          <thead>
            <tr>
              <th>Üye</th>
              <th>Durum</th>
              <th>İşlemler</th>
            </tr>
          </thead>
          <tbody>
            {r.results.map((u) => (
              <tr>
                <td>
                  <strong>{u.username ? `@${u.username}` : "(rumuz yok)"}</strong>
                  <div class="muted small">
                    {u.status === "deleted" ? "silinmiş" : u.email} · {u.id}
                  </div>
                  <div class="muted small">
                    Üye: {formatDateTime(u.created_at)} · Yayında: {u.published} · Etkin token: {u.tokens}
                  </div>
                </td>
                <td class="small">
                  {u.status} · {u.role}
                  <div>
                    {u.trusted ? "güvenilir" : "güvenilir değil"} (
                    {u.trust_mode === "manual" ? "elle" : "otomatik"})
                  </div>
                  <div class="muted">{u.email_verified ? "e-posta doğrulandı" : "e-posta doğrulanmadı"}</div>
                </td>
                <td>
                  {u.status === "deleted" ? null : (
                    <div class="btn-row">
                      {u.status === "active" ? (
                        <details class="menu">
                          <summary class="btn btn--danger btn--sm">Askıya al</summary>
                          <div class="menu__body">
                            <form method="post" action={`/admin/users/${u.id}/suspend`}>
                              <input type="hidden" name="back" value={back} />
                              <label for={`sr-${u.id}`}>Gerekçe</label>
                              <div class="field">
                                <input id={`sr-${u.id}`} type="text" name="reason" required maxlength={300} />
                              </div>
                              <button class="btn btn--danger btn--sm" type="submit">
                                Askıya al
                              </button>
                            </form>
                          </div>
                        </details>
                      ) : (
                        <UserAction id={u.id} action="unsuspend" label="Askıyı kaldır" back={back} />
                      )}
                      {u.trusted ? (
                        <UserAction id={u.id} action="untrust" label="Güveni kaldır" back={back} />
                      ) : (
                        <UserAction id={u.id} action="trust" label="Güvenilir yap" back={back} />
                      )}
                      {u.trust_mode === "manual" ? (
                        <UserAction id={u.id} action="trust-auto" label="Otomatiğe dön" back={back} />
                      ) : null}
                      {u.tokens > 0 ? (
                        <UserAction
                          id={u.id}
                          action="revoke-tokens"
                          label="Token'ları iptal et"
                          back={back}
                        />
                      ) : null}
                      {isAdmin && u.id !== me.user.id ? (
                        <form method="post" action={`/admin/users/${u.id}/role`} class="btn-row">
                          <input type="hidden" name="back" value={back} />
                          <label class="sr-only" for={`role-${u.id}`}>
                            Rol
                          </label>
                          <select id={`role-${u.id}`} name="role" style="width:auto;padding:6px 10px">
                            {(["member", "moderator", "admin"] as Role[]).map((r) => (
                              <option value={r} selected={u.role === r}>
                                {r}
                              </option>
                            ))}
                          </select>
                          <button class="btn btn--sm" type="submit">
                            Rolü kaydet
                          </button>
                        </form>
                      ) : null}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </>,
  );
});

const UserAction: FC<{ id: string; action: string; label: string; back: string }> = ({
  id,
  action,
  label,
  back,
}) => (
  <form method="post" action={`/admin/users/${id}/${action}`} class="inline">
    <input type="hidden" name="back" value={back} />
    <button class="btn btn--sm" type="submit">
      {label}
    </button>
  </form>
);

admin.post("/users/:id/:action", async (c) => {
  const v = requireRole(c, ["moderator", "admin"]);
  const id = c.req.param("id");
  const body = await c.req.parseBody();
  const db = c.env.DB;
  switch (c.req.param("action")) {
    case "suspend":
      await suspendUser(db, v.user.id, id, formStr(body, "reason"));
      break;
    case "unsuspend":
      await unsuspendUser(db, v.user.id, id);
      break;
    case "trust":
      await setTrust(db, v.user.id, id, true);
      break;
    case "untrust":
      await setTrust(db, v.user.id, id, false);
      break;
    case "trust-auto":
      await resetTrustAuto(db, v.user.id, id);
      break;
    case "revoke-tokens": {
      const n = await revokeAllTokens(db, id);
      await auditStmt(db, v.user.id, "user.revoke_tokens", "user", id, { count: n }).run();
      break;
    }
    case "role":
      requireRole(c, ["admin"]);
      await setRole(db, v.user.id, id, formStr(body, "role") as Role);
      break;
    default:
      throw badRequest("Geçersiz işlem.");
  }
  const back = safeNext(formStr(body, "back"), "/admin/users");
  return c.redirect(`${back}${back.includes("?") ? "&" : "?"}m=done`, 303);
});

// ------------------------------------------------------------------ audit

admin.get("/audit", async (c) => {
  const r = await c.env.DB.prepare(
    `SELECT a.*, u.username AS actor FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.created_at DESC LIMIT 200`,
  ).all<{
    id: string;
    actor: string | null;
    action: string;
    target_type: string;
    target_id: string | null;
    meta: string | null;
    created_at: string;
  }>();
  const mods = await c.env.DB.prepare(
    `SELECT m.*, u.username AS moderator FROM moderation_actions m LEFT JOIN users u ON u.id = m.moderator_id
     WHERE m.action != 'auto_publish' ORDER BY m.created_at DESC LIMIT 100`,
  ).all<{
    id: string;
    post_id: string;
    moderator: string | null;
    action: string;
    from_status: string;
    to_status: string;
    reason: string | null;
    internal_note: string | null;
    created_at: string;
  }>();
  return adminPage(
    c,
    "Denetim kaydı",
    "audit",
    <>
      <Section title="Moderasyon kararları">
        <table>
          <thead>
            <tr>
              <th>Zaman</th>
              <th>Kim</th>
              <th>İşlem</th>
              <th>Kayıt</th>
              <th>Gerekçe / iç not</th>
            </tr>
          </thead>
          <tbody>
            {mods.results.map((m) => (
              <tr>
                <td class="small">{formatDateTime(m.created_at)}</td>
                <td class="small">{m.moderator ? `@${m.moderator}` : "sistem"}</td>
                <td class="small">
                  {m.action} ({m.from_status} → {m.to_status})
                </td>
                <td class="small">
                  <a href={`/admin/posts?q=${m.post_id}`}>{m.post_id}</a>
                </td>
                <td class="small">
                  {m.reason ?? "—"}
                  {m.internal_note ? <div class="muted">İç not: {m.internal_note}</div> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section title="Yönetim ve hesap olayları">
        <table>
          <thead>
            <tr>
              <th>Zaman</th>
              <th>Kim</th>
              <th>Olay</th>
              <th>Hedef</th>
            </tr>
          </thead>
          <tbody>
            {r.results.map((a) => (
              <tr>
                <td class="small">{formatDateTime(a.created_at)}</td>
                <td class="small">{a.actor ? `@${a.actor}` : "sistem"}</td>
                <td class="small">
                  {a.action}
                  {a.meta ? <div class="muted">{a.meta}</div> : null}
                </td>
                <td class="small">
                  {a.target_type}: {a.target_id}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </>,
  );
});
