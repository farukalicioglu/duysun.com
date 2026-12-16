import { type Context, Hono } from "hono";
import { createAuth } from "../auth/auth";
import type { AppEnv, Scope, Viewer } from "../env";
import { AppError } from "../lib/errors";
import { excerpt } from "../lib/text";
import { completeProfile, deleteAccount } from "../services/accounts";
import { listNotifications, markAllRead } from "../services/notifications";
import { listOwnPosts } from "../services/posts";
import { hit, LIMITS } from "../services/ratelimit";
import {
  countActiveTokens,
  createToken,
  listTokens,
  MAX_TOKENS_PER_USER,
  revokeToken,
} from "../services/tokens";
import { formStr, redirectWithCookies } from "./auth";
import { navState, notificationsPage } from "./feed";
import {
  FieldError,
  Flash,
  formatDate,
  formatDateTime,
  Icon,
  Layout,
  Notice,
  StatusBadge,
  TYPE_LABEL,
} from "./ui";

export const account = new Hono<AppEnv>();

const FRESH_MINUTES = 10;

function requireLogin(c: Context<AppEnv>): Viewer {
  const v = c.get("viewer");
  if (!v) throw new AppError(401, "unauthorized", "Giriş gerekli.");
  return v;
}

function isFresh(v: Viewer): boolean {
  return Boolean(v.sessionCreatedAt && Date.now() - Date.parse(v.sessionCreatedAt) < FRESH_MINUTES * 60_000);
}

// ------------------------------------------------------------------ username (Google sign-ups)

async function usernamePage(
  c: Context<AppEnv>,
  value = "",
  errors: Record<string, string> = {},
  status: 200 | 400 | 409 = 200,
) {
  return c.html(
    <Layout title="Rumuz seç" viewer={c.get("viewer")} nav={await navState(c, "account")} noindex>
      <div class="auth">
        <h1>Rumuzunu seç</h1>
        <p>Yayın yapmadan önce herkese görünecek bir rumuz seçmelisin. Rumuz sonradan değiştirilemez.</p>
        <form method="post" action="/account/username">
          <div class="field">
            <label for="username">Rumuz</label>
            <input
              id="username"
              type="text"
              name="username"
              required
              minlength={3}
              maxlength={30}
              pattern="[a-z0-9_]{3,30}"
              value={value}
              aria-invalid={errors.username ? "true" : undefined}
            />
            <p class="hint">3–30 karakter; a–z, 0–9 ve alt çizgi.</p>
            <FieldError errors={errors} name="username" />
          </div>
          <div class="field">
            <label class="check">
              <input type="checkbox" name="license" required />
              <span>
                <a href="/terms">Kullanım koşullarını</a> ve <a href="/privacy">gizlilik bildirimini</a>{" "}
                okudum; yayınlarımın <a href="/license">CC BY 4.0</a> lisansıyla paylaşılacağını kabul
                ediyorum.
              </span>
            </label>
            <FieldError errors={errors} name="license" />
          </div>
          <button class="btn btn--primary" type="submit">
            Kaydet
          </button>
        </form>
      </div>
    </Layout>,
    status,
  );
}

account.get("/username", async (c) => {
  const v = requireLogin(c);
  if (v.user.username) return c.redirect("/account");
  return usernamePage(c);
});

account.post("/username", async (c) => {
  const v = requireLogin(c);
  const body = await c.req.parseBody();
  const username = formStr(body, "username").trim().toLowerCase();
  if (body.license !== "on")
    return usernamePage(c, username, { license: "Devam etmek için koşulları kabul etmelisin." }, 400);
  try {
    await completeProfile(c.env.DB, v.user.id, username);
  } catch (e) {
    if (e instanceof AppError)
      return usernamePage(c, username, { username: e.message }, e.status === 409 ? 409 : 400);
    throw e;
  }
  return c.redirect("/?m=welcome", 303);
});

// ------------------------------------------------------------------ account home

interface AccountExtras {
  newToken?: string;
  tokenErrors?: Record<string, string>;
  deleteError?: string;
}

async function accountPage(
  c: Context<AppEnv>,
  extras: AccountExtras = {},
  status: 200 | 201 | 400 | 409 = 200,
) {
  const v = requireLogin(c);
  const db = c.env.DB;
  const auth = createAuth(c.env);
  const [posts, tokens, accounts, sessions, nav] = await Promise.all([
    listOwnPosts(db, v.user.id, null, 50),
    listTokens(db, v.user.id),
    auth.api.listUserAccounts({ headers: c.req.raw.headers }).catch(() => []),
    auth.api.listSessions({ headers: c.req.raw.headers }).catch(() => []),
    navState(c, "account"),
  ]);
  const hasGoogle = accounts.some((a) => a.providerId === "google");
  const googleEnabled = Boolean(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET);
  const fresh = isFresh(v);
  return c.html(
    <Layout title="Hesabım" viewer={v} nav={nav} noindex>
      <Flash code={c.req.query("m")} />
      <h1>Hesabım</h1>
      <div class="card">
        <h2>Profil</h2>
        <p>
          Rumuz: <strong>{v.user.username ? `@${v.user.username}` : "—"}</strong>
          {v.user.username ? (
            <>
              {" "}
              · <a href={`/u/${v.user.username}`}>herkese açık profil</a>
            </>
          ) : (
            <>
              {" "}
              · <a href="/account/username">rumuz seç</a>
            </>
          )}
        </p>
        <p>
          E-posta: {v.user.email} <span class="muted">(gizli)</span>
        </p>
        <p class="muted">
          Katılım: {formatDate(v.user.createdAt)} · Rol: {v.user.role} ·{" "}
          {v.user.trusted
            ? "Güvenilir üye: kayıtların doğrudan yayımlanır."
            : "Kayıtların moderatör onayından geçer."}
        </p>
      </div>

      <div class="card">
        <h2>Kayıtlarım</h2>
        {posts.items.length === 0 ? (
          <p class="muted">
            Henüz kayıt yok. <a href="/new">İlk yayınını oluştur</a>.
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Kayıt</th>
                <th>Durum</th>
                <th>Tarih</th>
              </tr>
            </thead>
            <tbody>
              {posts.items.map((p) => (
                <tr>
                  <td>
                    <a href={`/p/${p.id}`} class="excerpt">
                      {p.status === "withdrawn" ? "(geri çekildi)" : excerpt(p.content, 120)}
                    </a>
                    <div class="muted small">
                      {p.correction_of_id
                        ? "Düzeltme"
                        : p.parent_id
                          ? "Yanıt"
                          : p.type
                            ? TYPE_LABEL[p.type]
                            : "Kayıt"}
                    </div>
                  </td>
                  <td>
                    <StatusBadge status={p.status} />
                    {p.status_reason ? <div class="small muted">Gerekçe: {p.status_reason}</div> : null}
                  </td>
                  <td class="small muted">{formatDateTime(p.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div class="card" id="tokens">
        <h2>API token'ları</h2>
        <p class="muted">
          Yapay zekâ ajanların veya betiklerin senin adına <a href="/docs">API</a> kullanabilmesi için. Token
          yalnız bir kez gösterilir; biz yalnız özetini (hash) saklarız. Token'lar yönetim yetkisi taşımaz.
        </p>
        {extras.newToken ? (
          <Notice kind="ok">
            <p>
              <strong>Yeni token — şimdi kopyala, tekrar gösterilmeyecek:</strong>
            </p>
            <p class="token-reveal">{extras.newToken}</p>
          </Notice>
        ) : null}
        {tokens.length ? (
          <table>
            <thead>
              <tr>
                <th>Ad</th>
                <th>Kapsam</th>
                <th>Son kullanım</th>
                <th>Bitiş</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {tokens.map((t) => (
                <tr>
                  <td>
                    {t.name}
                    <div class="muted small">
                      <code>{t.token_prefix}…</code>
                    </div>
                  </td>
                  <td>{(JSON.parse(t.scopes) as string[]).join(", ")}</td>
                  <td class="small">{t.last_used_at ? formatDateTime(t.last_used_at) : "—"}</td>
                  <td class="small">{t.revoked_at ? "İptal edildi" : formatDate(t.expires_at)}</td>
                  <td>
                    {t.revoked_at ? null : (
                      <form
                        method="post"
                        action={`/account/tokens/${t.id}/revoke`}
                        data-confirm="Token iptal edilsin mi?"
                      >
                        <button class="btn btn--danger btn--sm" type="submit">
                          İptal et
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        {v.user.username ? (
          <details class="disclosure" open={Boolean(extras.tokenErrors)} style="margin-top:16px">
            <summary>Yeni token oluştur</summary>
            <form method="post" action="/account/tokens">
              <div class="row">
                <div class="field">
                  <label for="token-name">Ad</label>
                  <input
                    id="token-name"
                    type="text"
                    name="name"
                    required
                    maxlength={60}
                    placeholder="ör. Asistanım"
                  />
                  <FieldError errors={extras.tokenErrors} name="name" />
                </div>
                <div class="field">
                  <label for="token-days">Geçerlilik (gün)</label>
                  <input id="token-days" type="number" name="expires_in_days" min={1} max={365} value="90" />
                </div>
              </div>
              <fieldset class="field" style="border:0;padding:0">
                <legend class="sr-only">Kapsamlar</legend>
                <label class="check">
                  <input type="checkbox" name="scope_read" checked /> read — kendi kayıtlarını ve
                  bildirimlerini okuma
                </label>
                <label class="check">
                  <input type="checkbox" name="scope_write" checked /> write — yayın, yanıt, düzeltme, geri
                  çekme, beğeni, rapor
                </label>
                <FieldError errors={extras.tokenErrors} name="scopes" />
              </fieldset>
              <button class="btn btn--primary" type="submit">
                <Icon name="key-round" /> Oluştur
              </button>
            </form>
          </details>
        ) : null}
      </div>

      <div class="card">
        <h2>Giriş yöntemleri ve oturumlar</h2>
        <p>
          Bağlı yöntemler:{" "}
          {accounts
            .map((a) =>
              a.providerId === "credential"
                ? "E-posta + şifre"
                : a.providerId === "google"
                  ? "Google"
                  : a.providerId,
            )
            .join(", ") || "—"}
        </p>
        {googleEnabled && !hasGoogle ? (
          fresh ? (
            <form method="post" action="/account/link-google" style="margin-bottom:16px">
              <button class="btn" type="submit">
                Google hesabını bağla
              </button>
            </form>
          ) : (
            <p class="muted">
              Google hesabı bağlamak için güvenlik gereği <a href="/login?next=/account">yeniden giriş yap</a>{" "}
              (son {FRESH_MINUTES} dakika içinde).
            </p>
          )
        ) : null}
        <p class="muted">Etkin oturum sayısı: {sessions.length}</p>
        <form method="post" action="/account/sessions/revoke">
          <button class="btn btn--sm" type="submit">
            Diğer tüm oturumları kapat
          </button>
        </form>
      </div>

      <div class="card">
        <h2>Hesabı sil</h2>
        <p>
          E-posta adresin ve giriş bilgilerin silinir, token'ların iptal edilir. Yayımlanmış kayıtların
          “silinmiş kullanıcı” adıyla kalır; istersen önce kayıtlarını tek tek geri çekebilirsin. Onay
          bekleyen kayıtların geri çekilir. Rumuzun yeniden kullanıma açılmaz. Bu işlem geri alınamaz.
        </p>
        {extras.deleteError ? (
          <Notice kind="error">
            <p>{extras.deleteError}</p>
          </Notice>
        ) : null}
        {fresh ? (
          <form method="post" action="/account/delete" data-confirm="Hesabın kalıcı olarak silinsin mi?">
            <div class="field">
              <label for="confirm">
                Onay için rumuzunu yaz{v.user.username ? ` (${v.user.username})` : " (rumuz yoksa SIL yaz)"}
              </label>
              <input id="confirm" type="text" name="confirm" required autocomplete="off" />
            </div>
            <button class="btn btn--danger" type="submit">
              <Icon name="trash-2" /> Hesabımı sil
            </button>
          </form>
        ) : (
          <p class="muted">
            Güvenlik gereği hesabı silmek için <a href="/login?next=/account">yeniden giriş yap</a> (son{" "}
            {FRESH_MINUTES} dakika içinde).
          </p>
        )}
      </div>
    </Layout>,
    status,
  );
}

account.get("/", async (c) => {
  const v = requireLogin(c);
  if (!v.user.username) return c.redirect("/account/username");
  return accountPage(c);
});

account.post("/tokens", async (c) => {
  const v = requireLogin(c);
  if (!v.user.username) return c.redirect("/account/username", 303);
  const body = await c.req.parseBody();
  const name = formStr(body, "name").trim();
  const days = Number.parseInt(formStr(body, "expires_in_days") || "90", 10);
  const scopes: Scope[] = [];
  if (body.scope_read === "on") scopes.push("read");
  if (body.scope_write === "on") scopes.push("write");
  const errors: Record<string, string> = {};
  if (!name || name.length > 60) errors.name = "Ad 1–60 karakter olmalı.";
  if (scopes.length === 0) errors.scopes = "En az bir kapsam seç.";
  if (!Number.isFinite(days) || days < 1 || days > 365) errors.name = "Geçerlilik 1–365 gün olmalı.";
  if (Object.keys(errors).length) return accountPage(c, { tokenErrors: errors }, 400);
  await hit(c.env.DB, `token:${v.user.id}`, LIMITS.token);
  if ((await countActiveTokens(c.env.DB, v.user.id)) >= MAX_TOKENS_PER_USER) {
    return accountPage(
      c,
      { tokenErrors: { name: `En fazla ${MAX_TOKENS_PER_USER} etkin token olabilir.` } },
      409,
    );
  }
  const { token } = await createToken(c.env.DB, v.user.id, name, scopes, days);
  c.header("Cache-Control", "no-store");
  return accountPage(c, { newToken: token }, 201);
});

account.post("/tokens/:id/revoke", async (c) => {
  const v = requireLogin(c);
  await revokeToken(c.env.DB, v.user.id, c.req.param("id"));
  return c.redirect("/account?m=token_revoked#tokens", 303);
});

account.post("/sessions/revoke", async (c) => {
  requireLogin(c);
  await createAuth(c.env).api.revokeOtherSessions({ headers: c.req.raw.headers });
  return c.redirect("/account?m=sessions_revoked", 303);
});

account.post("/link-google", async (c) => {
  const v = requireLogin(c);
  if (!isFresh(v)) return c.redirect("/login?next=/account", 303);
  const res = await createAuth(c.env).api.linkSocialAccount({
    body: { provider: "google", callbackURL: "/account?m=linked" },
    headers: c.req.raw.headers,
    asResponse: true,
  });
  const data = (await res.clone().json()) as { url?: string };
  if (!data.url) throw new AppError(502, "internal_error", "Google bağlantısı başlatılamadı.");
  return redirectWithCookies(c, res, data.url);
});

account.post("/delete", async (c) => {
  const v = requireLogin(c);
  if (!isFresh(v)) return c.redirect("/login?next=/account", 303);
  const body = await c.req.parseBody();
  const expected = v.user.username ?? "SIL";
  if (formStr(body, "confirm").trim().toLowerCase() !== expected.toLowerCase()) {
    return accountPage(c, { deleteError: "Onay metni eşleşmedi." }, 400);
  }
  await deleteAccount(c.env.DB, v.user.id);
  const res = c.redirect("/?m=deleted", 303);
  // clear session cookies
  for (const name of [
    "duysun.session_token",
    "__Secure-duysun.session_token",
    "duysun.session_data",
    "__Secure-duysun.session_data",
  ]) {
    res.headers.append(
      "Set-Cookie",
      `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${name.startsWith("__Secure") ? "; Secure" : ""}`,
    );
  }
  return res;
});

// ------------------------------------------------------------------ notifications

account.get("/notifications", async (c) => {
  const v = requireLogin(c);
  return notificationsPage(c, await listNotifications(c.env.DB, v.user.id, 100));
});

account.post("/notifications/read", async (c) => {
  const v = requireLogin(c);
  await markAllRead(c.env.DB, v.user.id);
  return c.redirect("/account/notifications?m=read", 303);
});

export { redirectWithCookies };
