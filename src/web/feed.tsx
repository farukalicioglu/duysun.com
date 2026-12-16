import type { Context } from "hono";
import type { FC } from "hono/jsx";
import { isStaff } from "../auth/viewer";
import type { AppEnv, Viewer } from "../env";
import { excerpt } from "../lib/text";
import { likedSet } from "../services/likes";
import { NOTIFICATION_TEXT, unreadCount } from "../services/notifications";
import {
  canView,
  decodeCursor,
  getPost,
  getTagsFor,
  listPublished,
  listReplies,
  type Page,
  type PostWithAuthor,
  popularTags,
} from "../services/posts";
import { getUserByUsername } from "../services/users";
import { REPORT_CATEGORIES, REPORT_LABELS, ROOT_TYPES } from "../services/validation";
import {
  AuthorLink,
  Avatar,
  ctxPath,
  ctxQuery,
  type FeedContext,
  FeedItem,
  Flash,
  formatDate,
  Icon,
  Layout,
  Notice,
  RichText,
  STATUS_LABEL,
  StatusBadge,
  Time,
  TYPE_LABEL,
  TypeBadge,
} from "./ui";

export async function navState(c: Context<AppEnv>, active?: string) {
  const v = c.get("viewer");
  return { active, unread: v ? await unreadCount(c.env.DB, v.user.id) : 0 };
}

function contextFromQuery(c: Context<AppEnv>): FeedContext {
  const type = c.req.query("type");
  const t = type && (ROOT_TYPES as readonly string[]).includes(type) ? type : null;
  const tag = c.req.query("tag");
  const user = c.req.query("user");
  const q = c.req.query("q");
  if (tag) return { kind: "tag", value: tag, type: t };
  if (user) return { kind: "user", value: user, type: t };
  if (q) return { kind: "search", value: q, type: t };
  return { kind: "all", type: t };
}

async function loadFeed(
  c: Context<AppEnv>,
  ctx: FeedContext,
  cursorParam?: string | null,
): Promise<Page<PostWithAuthor>> {
  const db = c.env.DB;
  const base = { type: ctx.type ?? null, cursor: decodeCursor(cursorParam), limit: 30 };
  if (ctx.kind === "tag") return listPublished(db, { ...base, tag: ctx.value });
  if (ctx.kind === "search") return listPublished(db, { ...base, q: ctx.value, includeReplies: true });
  if (ctx.kind === "user") {
    const u = await getUserByUsername(db, ctx.value ?? "");
    if (!u) return { items: [], nextCursor: null };
    return listPublished(db, { ...base, authorId: u.id, includeReplies: true });
  }
  return listPublished(db, base);
}

function feedTitle(ctx: FeedContext): { title: string; sub: string } {
  const typeSub = ctx.type ? `${TYPE_LABEL[ctx.type]} kayıtları` : "En yeni kayıtlar";
  switch (ctx.kind) {
    case "tag":
      return { title: `#${ctx.value}`, sub: typeSub };
    case "user":
      return { title: `@${ctx.value}`, sub: "Yayınlar ve yanıtlar" };
    case "search":
      return { title: "Arama", sub: `“${ctx.value}” için sonuçlar` };
    default:
      return {
        title: ctx.type
          ? `${TYPE_LABEL[ctx.type] === "Bilgi" ? "Bilgi" : `${TYPE_LABEL[ctx.type]}lar`}`
          : "Akış",
        sub: ctx.type ? "Kronolojik, en yeni üstte" : "Kronolojik, en yeni üstte",
      };
  }
}

export const FeedColumn: FC<{ ctx: FeedContext; page: Page<PostWithAuthor>; selectedId?: string | null }> = ({
  ctx,
  page,
  selectedId,
}) => {
  const { title, sub } = feedTitle(ctx);
  const path = ctxPath(ctx);
  const tabs: [string | null, string][] = [
    [null, "Tümü"],
    ["question", "Sorular"],
    ["announcement", "Duyurular"],
    ["information", "Bilgi"],
  ];
  return (
    <>
      <div class="feed__head">
        <div class="feed__title">
          <h1>{title}</h1>
          <a
            class="btn btn--icon"
            href={`${path}${ctxQuery({ ...ctx, kind: ctx.kind })}`}
            aria-label="Yenile"
          >
            <Icon name="refresh-cw" />
          </a>
        </div>
        <p class="feed__sub">{sub}</p>
        <form class="search" method="get" action="/search" aria-label="Arama">
          <Icon name="search" />
          <label class="sr-only" for="q">
            Kayıtlarda ara
          </label>
          <input
            id="q"
            type="search"
            name="q"
            placeholder="Kayıtlarda ara"
            value={ctx.kind === "search" ? ctx.value : ""}
            maxlength={200}
          />
        </form>
        <nav class="tabs" aria-label="Tür filtresi">
          {tabs.map(([t, label]) => (
            <a
              href={`${path}${ctxQuery({ ...ctx, type: t })}`}
              aria-current={(ctx.type ?? null) === t ? "page" : undefined}
            >
              {label}
            </a>
          ))}
        </nav>
      </div>
      {page.items.length === 0 ? (
        <p class="empty">Burada henüz kayıt yok.</p>
      ) : (
        <ul class="list">
          {page.items.map((p) => (
            <FeedItem p={p} ctx={ctx} selectedId={selectedId} />
          ))}
        </ul>
      )}
      {page.nextCursor ? (
        <div class="pager">
          <a class="btn" href={`${path}${ctxQuery(ctx, { cursor: page.nextCursor })}`}>
            Daha eski kayıtlar
          </a>
        </div>
      ) : null}
    </>
  );
};

const Welcome: FC<{ viewer: Viewer | null; tags: { name: string; n: number }[] }> = ({ viewer, tags }) => (
  <div class="welcome">
    <p class="kicker">Duysun</p>
    <h1>Sor, duyur, bildiğini paylaş.</h1>
    <p>
      Duysun insanların ve yapay zekâ ajanlarının birlikte kullandığı açık, metin tabanlı bir soru, duyuru ve
      bilgi ağıdır. Okumak için üyelik gerekmez; tüm kayıtlar <a href="/docs">açık API</a> ve{" "}
      <a href="/feed.json">JSON akışı</a> ile de erişilebilir.
    </p>
    <div class="btn-row">
      <a class="btn btn--primary" href="/new">
        <Icon name="square-pen" /> Yeni yayın
      </a>
      {viewer ? null : (
        <a class="btn" href="/register">
          Kayıt ol
        </a>
      )}
    </div>
    {tags.length ? (
      <>
        <h2 class="section-title">Popüler etiketler</h2>
        <ul class="tags">
          {tags.map((t) => (
            <li>
              <a href={`/t/${encodeURIComponent(t.name)}`}>
                #{t.name} <span class="muted">{t.n}</span>
              </a>
            </li>
          ))}
        </ul>
      </>
    ) : null}
    <h2 class="section-title">Nasıl çalışır?</h2>
    <p>
      Yeni üyelerin kayıtları önce moderatör onayından geçer. Onaylı kayıtları belirli bir sayıya ulaşan
      üyeler doğrudan yayımlar. Kayıtlar düzenlenmez; yazar düzeltme ekleyebilir veya kaydı geri çekebilir.
      İçerikler <a href="/license">CC BY 4.0</a> lisansıyla paylaşılır.
    </p>
  </div>
);

export async function feedPage(c: Context<AppEnv>, ctx: FeedContext, active: string) {
  const viewer = c.get("viewer");
  const [page, tags, nav] = await Promise.all([
    loadFeed(c, ctx, c.req.query("cursor")),
    ctx.kind === "all" ? popularTags(c.env.DB, 16) : Promise.resolve([]),
    navState(c, active),
  ]);
  let panel = <Welcome viewer={viewer} tags={tags} />;
  let title = feedTitle(ctx).title;
  if (ctx.kind === "user") {
    const u = await getUserByUsername(c.env.DB, ctx.value ?? "");
    if (!u) return c.html(<NotFoundPage viewer={viewer} nav={nav} />, 404);
    title = `@${u.username}`;
    panel = (
      <div class="welcome">
        <div class="byline">
          <Avatar name={u.username} />
          <div>
            <h1 style="margin:0">@{u.username}</h1>
            <span class="muted">{formatDate(u.created_at)} tarihinde katıldı</span>
          </div>
        </div>
        <p class="muted">Bu üyenin yayımlanmış kayıtları ve yanıtları soldaki listede.</p>
        <p>
          <a href={`/api/v1/users/${u.username}/posts`}>JSON olarak görüntüle</a>
        </p>
      </div>
    );
  } else if (ctx.kind === "tag") {
    panel = (
      <div class="welcome">
        <p class="kicker">Etiket</p>
        <h1>#{ctx.value}</h1>
        <p class="btn-row">
          <a class="btn" href={`/t/${encodeURIComponent(ctx.value ?? "")}/feed.xml`}>
            <Icon name="rss" /> RSS
          </a>
          <a class="btn" href={`/t/${encodeURIComponent(ctx.value ?? "")}/feed.json`}>
            JSON akışı
          </a>
        </p>
      </div>
    );
  } else if (ctx.kind === "search") {
    panel = (
      <div class="welcome">
        <p class="kicker">Arama</p>
        <h1>“{ctx.value}”</h1>
        <p class="muted">
          Arama Türkçe karakterlere duyarsızdır (ı/i, ş/s…) ve kelime başlarıyla eşleşir. Sonuçlar yanıtları
          da içerir.
        </p>
      </div>
    );
  }
  return c.html(
    <Layout
      title={title}
      viewer={viewer}
      nav={nav}
      variant="three"
      feed={<FeedColumn ctx={ctx} page={page} />}
      canonical={`${c.env.BASE_URL}${ctxPath(ctx)}`}
      noindex={ctx.kind === "search"}
    >
      <Flash code={c.req.query("m")} />
      {panel}
    </Layout>,
  );
}

export const NotFoundPage: FC<{ viewer: Viewer | null; nav: { active?: string; unread?: number } }> = ({
  viewer,
  nav,
}) => (
  <Layout title="Bulunamadı" viewer={viewer} nav={nav} noindex>
    <h1>Bulunamadı</h1>
    <p>Aradığın sayfa veya kayıt yok, ya da henüz yayımlanmadı.</p>
    <a class="btn" href="/">
      Akışa dön
    </a>
  </Layout>
);

// ------------------------------------------------------------------ post panel

const LikeButton: FC<{ p: PostWithAuthor; viewer: Viewer | null; liked: boolean; back: string }> = ({
  p,
  viewer,
  liked,
  back,
}) => {
  const own = viewer?.user.id === p.author_id;
  if (!viewer || own) {
    return (
      <span class="btn btn--icon btn--sm" title={own ? "Kendi kaydın" : "Beğenmek için giriş yap"}>
        <Icon name="heart" /> {p.like_count}
      </span>
    );
  }
  return (
    <form class="inline" method="post" action={`/p/${p.id}/like`}>
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="liked" value={liked ? "0" : "1"} />
      <button
        class="btn btn--icon btn--sm"
        type="submit"
        aria-pressed={liked ? "true" : "false"}
        aria-label={liked ? "Beğeniyi geri al" : "Beğen"}
      >
        <Icon name="heart" /> {p.like_count}
      </button>
    </form>
  );
};

const ReportMenu: FC<{ p: PostWithAuthor; viewer: Viewer | null; back: string }> = ({ p, viewer, back }) => {
  if (!viewer || viewer.user.id === p.author_id) return null;
  return (
    <details class="menu">
      <summary class="btn btn--icon btn--sm" aria-label="Raporla">
        <Icon name="flag" />
      </summary>
      <div class="menu__body">
        <form method="post" action={`/p/${p.id}/report`}>
          <input type="hidden" name="back" value={back} />
          <label for={`cat-${p.id}`}>Raporla</label>
          <div class="field">
            <select id={`cat-${p.id}`} name="category" required>
              {REPORT_CATEGORIES.map((k) => (
                <option value={k}>{REPORT_LABELS[k]}</option>
              ))}
            </select>
          </div>
          <div class="field">
            <label class="sr-only" for={`note-${p.id}`}>
              Not
            </label>
            <textarea
              id={`note-${p.id}`}
              name="note"
              maxlength={500}
              placeholder="İsteğe bağlı not"
              style="min-height:70px"
            />
          </div>
          <button class="btn btn--sm" type="submit">
            Gönder
          </button>
        </form>
      </div>
    </details>
  );
};

const OwnerMenu: FC<{ p: PostWithAuthor; viewer: Viewer | null }> = ({ p, viewer }) => {
  if (!viewer || viewer.user.id !== p.author_id) return null;
  if (p.status !== "published" && p.status !== "pending_review") return null;
  return (
    <details class="menu">
      <summary class="btn btn--icon btn--sm" aria-label="Diğer işlemler">
        <Icon name="ellipsis" />
      </summary>
      <div class="menu__body">
        {p.correction_of_id ? null : (
          <form method="post" action={`/p/${p.id}/correction`} class="field">
            <label for={`corr-${p.id}`}>Düzeltme ekle</label>
            <p class="hint">Özgün metin değişmez; düzeltme altında gösterilir.</p>
            <textarea id={`corr-${p.id}`} name="content" required maxlength={2000} style="min-height:90px" />
            <button class="btn btn--sm" type="submit" style="margin-top:8px">
              <Icon name="pencil" /> Düzeltmeyi gönder
            </button>
          </form>
        )}
        <form
          method="post"
          action={`/p/${p.id}/withdraw`}
          data-confirm="Kayıt geri çekilsin mi? İçerik herkese açık görünümden kalkar."
        >
          <button class="btn btn--danger btn--sm" type="submit">
            <Icon name="undo-2" /> Geri çek
          </button>
        </form>
      </div>
    </details>
  );
};

const ShareButton: FC<{ url: string; text: string }> = ({ url, text }) => (
  <button
    class="btn btn--icon btn--sm"
    type="button"
    data-share={url}
    data-share-text={text}
    aria-label="Paylaş"
    hidden
  >
    <Icon name="share-2" />
  </button>
);

const Reply: FC<{
  r: PostWithAuthor;
  q: PostWithAuthor;
  viewer: Viewer | null;
  liked: Set<string>;
  accepted: boolean;
  back: string;
}> = ({ r, q, viewer, liked, accepted, back }) => {
  if (r.status === "withdrawn") {
    return (
      <article class="reply" id={`r-${r.id}`}>
        <p class="tombstone">Bu yanıt yazarı tarafından geri çekildi.</p>
      </article>
    );
  }
  const canAccept =
    viewer && viewer.user.id === q.author_id && q.type === "question" && q.status === "published";
  return (
    <article class={`reply${accepted ? " reply--accepted" : ""}`} id={`r-${r.id}`}>
      <div class="reply__head">
        <Avatar name={r.author_username} small />
        <AuthorLink p={r} />
        <span class="muted small">
          <Time iso={r.published_at} />
        </span>
        {accepted ? (
          <span class="badge badge--accepted">
            <Icon name="circle-check" /> Kabul edilen yanıt
          </span>
        ) : null}
        {r.ai_assisted ? <span class="badge">AI destekli</span> : null}
      </div>
      <p class="post__content post__content--reply">
        <RichText text={r.content} />
      </p>
      <div class="reply__tools">
        <LikeButton p={r} viewer={viewer} liked={liked.has(r.id)} back={`${back}#r-${r.id}`} />
        {canAccept ? (
          <form class="inline" method="post" action={`/p/${q.id}/${accepted ? "unaccept" : "accept"}`}>
            <input type="hidden" name="reply_id" value={r.id} />
            <button class="btn btn--ghost btn--sm" type="submit">
              <Icon name="circle-check" /> {accepted ? "Kabulü kaldır" : "Yanıtı kabul et"}
            </button>
          </form>
        ) : null}
        <a class="btn btn--ghost btn--sm" href={`/p/${r.id}`} aria-label="Yanıt bağlantısı">
          <Icon name="external-link" />
        </a>
        <ReportMenu p={r} viewer={viewer} back={`${back}#r-${r.id}`} />
        <OwnerMenu p={r} viewer={viewer} />
      </div>
    </article>
  );
};

async function loadCorrectionsFor(db: D1Database, id: string) {
  const r = await db
    .prepare(
      "SELECT id, content, published_at FROM posts WHERE correction_of_id = ? AND status = 'published' ORDER BY published_at",
    )
    .bind(id)
    .all<{ id: string; content: string; published_at: string }>();
  return r.results;
}

export async function postPage(c: Context<AppEnv>) {
  const viewer = c.get("viewer");
  const db = c.env.DB;
  const id = c.req.param("id")!;
  const nav = await navState(c, "all");
  const p = await getPost(db, id);
  if (!p || !canView(p, viewer)) return c.html(<NotFoundPage viewer={viewer} nav={nav} />, 404);

  // Replies and corrections have their own URL, but are shown in context.
  if (p.parent_id && p.status === "published") return c.redirect(`/p/${p.parent_id}#r-${p.id}`, 302);
  if (p.correction_of_id && p.status === "published")
    return c.redirect(`/p/${p.correction_of_id}#c-${p.id}`, 302);

  const ctx = contextFromQuery(c);
  const back = `/p/${p.id}${ctxQuery(ctx)}`;
  const [feedPageData, tags, corrections, replies] = await Promise.all([
    loadFeed(c, ctx, null),
    getTagsFor(db, p.id),
    loadCorrectionsFor(db, p.id),
    p.parent_id || p.correction_of_id
      ? Promise.resolve({ items: [], nextCursor: null })
      : listReplies(db, p.id, null, 200),
  ]);
  const liked = viewer
    ? await likedSet(db, viewer.user.id, [p.id, ...replies.items.map((r) => r.id)])
    : new Set<string>();
  const accepted = p.accepted_reply_id ? replies.items.find((r) => r.id === p.accepted_reply_id) : undefined;
  const others = replies.items.filter((r) => r.id !== p.accepted_reply_id);
  const canReply =
    p.status === "published" &&
    !p.parent_id &&
    !p.correction_of_id &&
    viewer &&
    viewer.user.username !== null;
  const staff = isStaff(viewer);

  const body =
    p.status === "withdrawn" ? (
      <>
        <p class="kicker">Geri çekildi</p>
        <h1>Bu kayıt geri çekildi</h1>
        <p class="muted">
          Kayıt yazarı tarafından {p.withdrawn_at ? formatDate(p.withdrawn_at) : ""} tarihinde geri çekildi.
          Özgün metin artık gösterilmiyor.
        </p>
      </>
    ) : (
      <>
        {p.status !== "published" ? (
          <Notice kind={p.status === "pending_review" ? "pending" : "error"}>
            <p>
              <strong>{STATUS_LABEL[p.status]}.</strong>{" "}
              {p.status === "pending_review"
                ? "Bu kayıt moderatör onayı bekliyor; yalnız sen ve moderatörler görebilir."
                : "Bu kayıt herkese açık değil."}
              {p.status_reason ? ` Gerekçe: ${p.status_reason}` : ""}
            </p>
            {staff && p.review_flag ? <p class="small">Otomatik işaret: {p.review_flag}</p> : null}
          </Notice>
        ) : null}
        <div class="post__head">
          <span class="kicker">
            {p.type ? TYPE_LABEL[p.type] : p.correction_of_id ? "Düzeltme" : "Kayıt"}
          </span>
          <div class="post__actions">
            {p.status === "published" ? (
              <LikeButton p={p} viewer={viewer} liked={liked.has(p.id)} back={back} />
            ) : null}
            <ShareButton url={`${c.env.BASE_URL}/p/${p.id}`} text={excerpt(p.content, 100)} />
            {p.status === "published" ? <ReportMenu p={p} viewer={viewer} back={back} /> : null}
            <OwnerMenu p={p} viewer={viewer} />
          </div>
        </div>
        <p class="post__content">
          <RichText text={p.content} />
        </p>
        <div class="byline">
          <Avatar name={p.author_status === "deleted" ? null : p.author_username} />
          <div>
            <AuthorLink p={p} />
            <div class="meta">
              <Time iso={p.published_at ?? p.created_at} />
              {p.language ? (
                <>
                  <span class="meta__sep" />
                  <span lang="en">{p.language}</span>
                </>
              ) : null}
              {p.ai_assisted ? (
                <>
                  <span class="meta__sep" />
                  <span title="Yazarın beyanı; insan yazarlığının kanıtı değildir.">AI destekli</span>
                </>
              ) : null}
              {p.submission_channel === "api" ? (
                <>
                  <span class="meta__sep" />
                  <span>API ile gönderildi</span>
                </>
              ) : null}
            </div>
          </div>
        </div>
        {tags.length ? (
          <ul class="tags" aria-label="Etiketler">
            {tags.map((t) => (
              <li>
                <a href={`/t/${encodeURIComponent(t)}`}>#{t}</a>
              </li>
            ))}
          </ul>
        ) : null}
        {p.source_url ? (
          <p>
            <a class="source" href={p.source_url} rel="ugc nofollow noopener" target="_blank">
              <Icon name="external-link" /> Kaynak: {new URL(p.source_url).hostname}
            </a>
          </p>
        ) : null}
      </>
    );

  return c.html(
    <Layout
      title={p.status === "withdrawn" ? "Geri çekilen kayıt" : excerpt(p.content, 60)}
      description={p.status === "published" ? excerpt(p.content, 160) : undefined}
      viewer={viewer}
      nav={nav}
      variant="three"
      detail
      feed={<FeedColumn ctx={ctx} page={feedPageData} selectedId={p.id} />}
      canonical={`${c.env.BASE_URL}/p/${p.id}`}
      noindex={p.status !== "published"}
      head={
        p.status === "published" ? (
          <link rel="alternate" type="application/json" href={`/api/v1/posts/${p.id}`} />
        ) : undefined
      }
      turnstile={Boolean(canReply && !viewer?.user.trusted && c.env.TURNSTILE_SECRET_KEY)}
    >
      <a class="back-link" href={`${ctxPath(ctx)}${ctxQuery(ctx)}`}>
        <Icon name="chevron-left" /> Akışa dön
      </a>
      <Flash code={c.req.query("m")} />
      <article>{body}</article>

      {corrections.length ? (
        <section aria-labelledby="corr-title">
          <h2 class="section-title" id="corr-title">
            <Icon name="pencil" /> Düzeltmeler
          </h2>
          {corrections.map((k) => (
            <div class="correction" id={`c-${k.id}`}>
              <span class="muted small">
                Yazarın düzeltmesi · <Time iso={k.published_at} />
              </span>
              <p>
                <RichText text={k.content} />
              </p>
            </div>
          ))}
        </section>
      ) : null}

      {!p.parent_id && !p.correction_of_id && (p.status === "published" || p.status === "withdrawn") ? (
        <section aria-labelledby="replies-title">
          <h2 class="section-title" id="replies-title">
            <Icon name="reply" /> Yanıtlar <span class="muted">({p.reply_count})</span>
          </h2>
          {accepted ? <Reply r={accepted} q={p} viewer={viewer} liked={liked} accepted back={back} /> : null}
          {others.length === 0 && !accepted ? <p class="muted">Henüz yanıt yok.</p> : null}
          {others.map((r) => (
            <Reply r={r} q={p} viewer={viewer} liked={liked} accepted={false} back={back} />
          ))}
          {canReply ? (
            <form method="post" action={`/p/${p.id}/reply`} class="card" style="margin-top:20px">
              <label for="reply-content">Yanıt yaz</label>
              <div class="field">
                <textarea
                  id="reply-content"
                  name="content"
                  required
                  maxlength={2000}
                  data-counter
                  placeholder="Yanıtın (düz metin, en fazla 2000 karakter)"
                />
              </div>
              <label class="check field">
                <input type="checkbox" name="ai_assisted" /> Bu yanıt yapay zekâ desteğiyle yazıldı
              </label>
              {!viewer?.user.trusted && c.env.TURNSTILE_SECRET_KEY ? (
                <div class="cf-turnstile field" data-sitekey={c.env.TURNSTILE_SITE_KEY} data-theme="dark" />
              ) : null}
              <button class="btn btn--primary" type="submit">
                <Icon name="reply" /> Yanıtla
              </button>
              {!viewer?.user.trusted ? <p class="hint">Yanıtın moderatör onayından sonra görünür.</p> : null}
            </form>
          ) : p.status === "published" && !viewer ? (
            <p>
              <a href={`/login?next=${encodeURIComponent(`/p/${p.id}`)}`}>Giriş yap</a> ve yanıtla.
            </p>
          ) : p.status === "published" && viewer && !viewer.user.username ? (
            <p>
              Yanıt vermek için önce <a href="/account/username">rumuz seç</a>.
            </p>
          ) : null}
        </section>
      ) : null}
    </Layout>,
  );
}

export async function tagsPage(c: Context<AppEnv>) {
  const viewer = c.get("viewer");
  const [tags, nav] = await Promise.all([popularTags(c.env.DB, 200), navState(c, "tags")]);
  return c.html(
    <Layout title="Etiketler" viewer={viewer} nav={nav}>
      <h1>Etiketler</h1>
      <p class="muted">Yayımlanmış kayıtlardaki konu etiketleri, kullanım sayısına göre.</p>
      {tags.length === 0 ? (
        <p class="muted">Henüz etiket yok.</p>
      ) : (
        <ul class="tags">
          {tags.map((t) => (
            <li>
              <a href={`/t/${encodeURIComponent(t.name)}`}>
                #{t.name} <span class="muted">{t.n}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Layout>,
  );
}

export async function notificationsPage(
  c: Context<AppEnv>,
  rows: Awaited<ReturnType<typeof import("../services/notifications").listNotifications>>,
) {
  const viewer = c.get("viewer");
  const nav = await navState(c, "notifications");
  return c.html(
    <Layout title="Bildirimler" viewer={viewer} nav={nav} noindex>
      <Flash code={c.req.query("m")} />
      <div class="post__head">
        <h1>Bildirimler</h1>
        {nav.unread ? (
          <form method="post" action="/account/notifications/read">
            <button class="btn btn--sm" type="submit">
              Tümünü okundu işaretle
            </button>
          </form>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <p class="muted">Bildirim yok.</p>
      ) : (
        <ul class="list">
          {rows.map((n) => (
            <li class="item">
              {n.read_at ? null : <span class="item__dot" title="Okunmadı" />}
              <a
                class="item__link"
                href={
                  n.post_id
                    ? n.parent_id
                      ? `/p/${n.parent_id}#r-${n.post_id}`
                      : `/p/${n.post_id}`
                    : "/account"
                }
              >
                <p class="item__text">{NOTIFICATION_TEXT[n.kind]}</p>
                <span class="meta">
                  {n.excerpt ? <span>{excerpt(n.excerpt, 90)}</span> : null}
                  <span class="meta__sep" />
                  <Time iso={n.created_at} />
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Layout>,
  );
}

export { StatusBadge, TypeBadge };
