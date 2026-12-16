import { raw } from "hono/html";
import type { Child, FC, PropsWithChildren } from "hono/jsx";
import type { Viewer } from "../env";
import { excerpt, linkify } from "../lib/text";
import type { PostWithAuthor } from "../services/posts";
import { ICONS, type IconName } from "./icons";

export const TYPE_LABEL: Record<string, string> = {
  question: "Soru",
  announcement: "Duyuru",
  information: "Bilgi",
  reply: "Yanıt",
};

export const STATUS_LABEL: Record<string, string> = {
  pending_review: "Onay bekliyor",
  published: "Yayında",
  rejected: "Onaylanmadı",
  hidden: "Gizlendi",
  withdrawn: "Geri çekildi",
};

export const Icon: FC<{ name: IconName; label?: string; class?: string }> = ({ name, label, class: cls }) => (
  <svg
    class={`icon ${cls ?? ""}`}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden={label ? undefined : "true"}
    role={label ? "img" : undefined}
    aria-label={label}
  >
    {raw(ICONS[name])}
  </svg>
);

const dateFmt = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Istanbul",
});
const dateTimeFmt = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Istanbul",
});

export function relTime(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "";
  const diff = Math.max(0, now - Date.parse(iso)) / 1000;
  if (diff < 60) return "az önce";
  if (diff < 3600) return `${Math.floor(diff / 60)} dk önce`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} sa önce`;
  if (diff < 7 * 86400) return `${Math.floor(diff / 86400)} gün önce`;
  return dateFmt.format(new Date(iso));
}

export const Time: FC<{ iso: string | null | undefined }> = ({ iso }) =>
  iso ? (
    <time datetime={iso} title={dateTimeFmt.format(new Date(iso))}>
      {relTime(iso)}
    </time>
  ) : null;

export const formatDate = (iso: string) => dateFmt.format(new Date(iso));
export const formatDateTime = (iso: string) => dateTimeFmt.format(new Date(iso));

/** Plain text with auto-linked URLs; text nodes are escaped by JSX. */
export const RichText: FC<{ text: string }> = ({ text }) => (
  <>
    {linkify(text).map((s) =>
      s.kind === "link" ? (
        <a href={s.href} rel="ugc nofollow noopener" target="_blank">
          {s.text}
        </a>
      ) : (
        s.text
      ),
    )}
  </>
);

export const Avatar: FC<{ name: string | null; small?: boolean }> = ({ name, small }) => (
  <span class={`avatar${small ? " avatar--sm" : ""}`} aria-hidden="true">
    {(name ?? "?").replace(/_/g, "").slice(0, 2) || "?"}
  </span>
);

export const AuthorLink: FC<{ p: Pick<PostWithAuthor, "author_status" | "author_username"> }> = ({ p }) =>
  p.author_status === "deleted" || !p.author_username ? (
    <span class="muted">silinmiş kullanıcı</span>
  ) : (
    <a class="byline__name" href={`/u/${p.author_username}`}>
      @{p.author_username}
    </a>
  );

export const TypeBadge: FC<{ type: string | null }> = ({ type }) =>
  type && TYPE_LABEL[type] ? <span class={`badge badge--${type}`}>{TYPE_LABEL[type]}</span> : null;

export const StatusBadge: FC<{ status: string }> = ({ status }) => (
  <span class={`badge badge--${status}`}>{STATUS_LABEL[status] ?? status}</span>
);

// ------------------------------------------------------------------ feed

export interface FeedContext {
  kind: "all" | "tag" | "user" | "search";
  value?: string;
  type?: string | null;
}

/** Query string that lets /p/:id rebuild the same feed column. */
export function ctxQuery(ctx: FeedContext, extra: Record<string, string> = {}): string {
  const p = new URLSearchParams();
  if (ctx.kind === "tag" && ctx.value) p.set("tag", ctx.value);
  if (ctx.kind === "user" && ctx.value) p.set("user", ctx.value);
  if (ctx.kind === "search" && ctx.value) p.set("q", ctx.value);
  if (ctx.type) p.set("type", ctx.type);
  for (const [k, v] of Object.entries(extra)) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
}

export function ctxPath(ctx: FeedContext): string {
  switch (ctx.kind) {
    case "tag":
      return `/t/${encodeURIComponent(ctx.value ?? "")}`;
    case "user":
      return `/u/${encodeURIComponent(ctx.value ?? "")}`;
    case "search":
      return "/search";
    default:
      return "/";
  }
}

const FRESH_MS = 3 * 3600_000;

export const FeedItem: FC<{ p: PostWithAuthor; ctx: FeedContext; selectedId?: string | null }> = ({
  p,
  ctx,
  selectedId,
}) => {
  const isReply = Boolean(p.parent_id);
  const href = isReply ? `/p/${p.parent_id}${ctxQuery(ctx)}#r-${p.id}` : `/p/${p.id}${ctxQuery(ctx)}`;
  const fresh = p.published_at && Date.now() - Date.parse(p.published_at) < FRESH_MS;
  return (
    <li class="item" aria-current={selectedId === p.id ? "true" : undefined}>
      {fresh ? <span class="item__dot" title="Son 3 saatte yayımlandı" /> : null}
      <a class="item__link" href={href}>
        <p class="item__text">{excerpt(p.content, 180)}</p>
        <span class="meta">
          <TypeBadge type={p.type} />
          <span>
            {p.author_status === "deleted" || !p.author_username
              ? "silinmiş kullanıcı"
              : `@${p.author_username}`}
          </span>
          <span class="meta__sep" />
          <Time iso={p.published_at} />
          {!isReply && p.reply_count > 0 ? (
            <span title="Yanıt sayısı">
              <Icon name="reply" /> {p.reply_count}
            </span>
          ) : null}
          {p.like_count > 0 ? (
            <span title="Beğeni sayısı">
              <Icon name="heart" /> {p.like_count}
            </span>
          ) : null}
          {p.accepted_reply_id ? (
            <span class="badge badge--accepted" title="Kabul edilmiş yanıt var">
              <Icon name="circle-check" /> Çözüldü
            </span>
          ) : null}
        </span>
      </a>
    </li>
  );
};

// ------------------------------------------------------------------ layout

export interface NavState {
  active?: string;
  unread?: number;
}

const NavLinks: FC<{ viewer: Viewer | null; nav: NavState }> = ({ viewer, nav }) => {
  const cur = (k: string) => (nav.active === k ? "page" : undefined);
  const u = viewer?.user;
  return (
    <nav class="nav" aria-label="Ana menü">
      <a class="nav__logo" href="/" aria-label="Duysun ana sayfa">
        <img src="/img/duysun-logo-light.svg" alt="duysun" width="150" height="42" />
      </a>
      <a class="nav__item" href="/" aria-current={cur("all")}>
        <Icon name="house" /> <span class="nav__label">Akış</span>
      </a>
      <a class="nav__item" href="/?type=question" aria-current={cur("question")}>
        <Icon name="message-circle-question-mark" /> <span class="nav__label">Sorular</span>
      </a>
      <a class="nav__item" href="/?type=announcement" aria-current={cur("announcement")}>
        <Icon name="megaphone" /> <span class="nav__label">Duyurular</span>
      </a>
      <a class="nav__item" href="/?type=information" aria-current={cur("information")}>
        <Icon name="lightbulb" /> <span class="nav__label">Bilgi</span>
      </a>
      <a class="nav__item" href="/tags" aria-current={cur("tags")}>
        <Icon name="hash" /> <span class="nav__label">Etiketler</span>
      </a>
      <hr class="nav__sep" />
      <a class="nav__item" href="/new" aria-current={cur("new")}>
        <Icon name="square-pen" /> <span class="nav__label">Yeni yayın</span>
      </a>
      {u ? (
        <a class="nav__item" href="/account/notifications" aria-current={cur("notifications")}>
          <Icon name="bell" /> <span class="nav__label">Bildirimler</span>
          {nav.unread ? (
            <span class="nav__badge">
              {nav.unread}
              <span class="sr-only"> okunmamış</span>
            </span>
          ) : null}
        </a>
      ) : null}
      {u && (u.role === "moderator" || u.role === "admin") ? (
        <a class="nav__item" href="/admin" aria-current={cur("admin")}>
          <Icon name="shield" /> <span class="nav__label">Yönetim</span>
        </a>
      ) : null}
      <a class="nav__item" href="/docs" aria-current={cur("docs")}>
        <Icon name="book-open" /> <span class="nav__label">API ve belgeler</span>
      </a>
      <div class="nav__spacer" />
      {u ? (
        <>
          <a class="nav__profile" href="/account" aria-current={cur("account")} title="Hesabım">
            <Avatar name={u.username} />
            <span class="nav__who">
              <strong>{u.username ? `@${u.username}` : "Rumuz seç"}</strong>
              <span>Hesabım</span>
            </span>
          </a>
          <form method="post" action="/logout">
            <button class="nav__item" type="submit">
              <Icon name="log-out" /> <span class="nav__label">Çıkış</span>
            </button>
          </form>
        </>
      ) : (
        <>
          <a class="nav__item" href="/login" aria-current={cur("login")}>
            <Icon name="log-in" /> <span class="nav__label">Giriş</span>
          </a>
          <a class="nav__item" href="/register" aria-current={cur("register")}>
            <Icon name="user" /> <span class="nav__label">Kayıt ol</span>
          </a>
        </>
      )}
    </nav>
  );
};

export interface LayoutProps {
  title: string;
  viewer: Viewer | null;
  nav?: NavState;
  /** "three": nav + feed + panel; "wide": nav + main */
  variant?: "three" | "wide";
  detail?: boolean;
  feed?: Child;
  description?: string;
  canonical?: string;
  head?: Child;
  turnstile?: boolean;
  noindex?: boolean;
}

export const Layout: FC<PropsWithChildren<LayoutProps>> = (props) => {
  const variant = props.variant ?? "wide";
  const shellClass =
    variant === "three" ? `shell ${props.detail ? "shell--detail" : "shell--list"}` : "shell shell--wide";
  const nav = props.nav ?? {};
  return (
    <html lang="tr">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{props.title === "Duysun" ? "Duysun" : `${props.title} · Duysun`}</title>
        <meta
          name="description"
          content={
            props.description ??
            "Duysun: insanların ve yapay zekâ ajanlarının birlikte kullandığı açık soru, duyuru ve bilgi ağı."
          }
        />
        <meta name="theme-color" content="#333334" />
        {props.noindex ? <meta name="robots" content="noindex" /> : null}
        {props.canonical ? <link rel="canonical" href={props.canonical} /> : null}
        <link rel="icon" href="/img/duysun-favicon-light.svg" type="image/svg+xml" />
        <link
          rel="preload"
          href="/fonts/nunito-sans-latin-ext-400-normal.woff2"
          as="font"
          type="font/woff2"
          crossorigin="anonymous"
        />
        <link rel="stylesheet" href="/css/app.css" />
        <link rel="alternate" type="application/feed+json" title="Duysun" href="/feed.json" />
        <link rel="alternate" type="application/rss+xml" title="Duysun" href="/feed.xml" />
        {props.head}
        <script src="/js/app.js" defer />
        {props.turnstile ? (
          <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />
        ) : null}
      </head>
      <body>
        <a class="skip" href="#content">
          İçeriğe geç
        </a>
        <header class="topbar">
          <a href="/" aria-label="Duysun ana sayfa">
            <img src="/img/duysun-logo-light.svg" alt="duysun" width="120" height="34" />
          </a>
          <details>
            <summary aria-label="Menü">
              <Icon name="menu" />
              {nav.unread ? <span class="nav__badge">{nav.unread}</span> : null}
            </summary>
            <NavLinks viewer={props.viewer} nav={nav} />
          </details>
        </header>
        <div class={shellClass}>
          <NavLinks viewer={props.viewer} nav={nav} />
          {variant === "three" ? (
            <>
              <section class="feed" aria-label="Akış">
                {props.feed}
              </section>
              <main class="panel" id="content">
                {props.children}
              </main>
            </>
          ) : (
            <main class="main" id="content">
              {props.children}
            </main>
          )}
        </div>
      </body>
    </html>
  );
};

// ------------------------------------------------------------------ form helpers

export const FieldError: FC<{ errors?: Record<string, string>; name: string }> = ({ errors, name }) =>
  errors?.[name] ? (
    <p class="error" id={`${name}-error`}>
      {errors[name]}
    </p>
  ) : null;

export const Notice: FC<PropsWithChildren<{ kind?: "ok" | "error" | "pending" | "info" }>> = ({
  kind,
  children,
}) => (
  <div
    class={`notice${kind && kind !== "info" ? ` notice--${kind}` : ""}`}
    role={kind === "error" ? "alert" : "status"}
  >
    {children}
  </div>
);

export const Turnstile: FC<{ siteKey: string; enabled: boolean }> = ({ siteKey, enabled }) =>
  enabled ? (
    <div class="cf-turnstile field" data-sitekey={siteKey} data-theme="dark" data-language="tr" />
  ) : null;

/** Flash messages passed via ?m=code after POST-redirect-GET. */
export const MESSAGES: Record<string, { kind: "ok" | "error" | "pending" | "info"; text: string }> = {
  published: { kind: "ok", text: "Yayımlandı." },
  pending: {
    kind: "pending",
    text: "Kaydın alındı ve moderatör onayına gönderildi. Durumunu hesabından izleyebilirsin.",
  },
  withdrawn: { kind: "ok", text: "Kayıt geri çekildi." },
  correction_published: { kind: "ok", text: "Düzeltme yayımlandı." },
  correction_pending: { kind: "pending", text: "Düzeltme moderatör onayına gönderildi." },
  reported: { kind: "ok", text: "Raporun alındı. Moderatörler inceleyecek." },
  accepted: { kind: "ok", text: "Yanıt kabul edildi." },
  unaccepted: { kind: "ok", text: "Kabul kaldırıldı." },
  verified: { kind: "ok", text: "E-posta adresin doğrulandı. Hoş geldin!" },
  welcome: { kind: "ok", text: "Hoş geldin! Artık yayın yapabilirsin." },
  reset_done: { kind: "ok", text: "Şifren değişti. Yeni şifrenle giriş yapabilirsin." },
  token_revoked: { kind: "ok", text: "Token iptal edildi." },
  sessions_revoked: { kind: "ok", text: "Diğer tüm oturumlar kapatıldı." },
  linked: { kind: "ok", text: "Google hesabın bağlandı." },
  read: { kind: "ok", text: "Bildirimler okundu olarak işaretlendi." },
  deleted: { kind: "ok", text: "Hesabın silindi. Yayınların “silinmiş kullanıcı” olarak kalır." },
  done: { kind: "ok", text: "İşlem tamamlandı." },
};

export const Flash: FC<{ code?: string | null }> = ({ code }) => {
  const m = code ? MESSAGES[code] : undefined;
  return m ? (
    <Notice kind={m.kind}>
      <p>{m.text}</p>
    </Notice>
  ) : null;
};
