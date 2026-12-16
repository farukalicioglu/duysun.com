import { type Context, Hono } from "hono";
import { createAuth } from "../auth/auth";
import type { AppEnv } from "../env";
import { AppError } from "../lib/errors";
import { nowIso } from "../lib/ids";
import { log } from "../lib/log";
import { validateUsername } from "../lib/text";
import { usernameTaken } from "../services/accounts";
import { clientIp, hit, LIMITS } from "../services/ratelimit";
import { turnstileEnabled, verifyTurnstile } from "../services/turnstile";
import { navState } from "./feed";
import { FieldError, Flash, Icon, Layout, Notice, RichText, Turnstile } from "./ui";

export const authPages = new Hono<AppEnv>();

export function formStr(body: Record<string, unknown>, key: string): string {
  const v = body[key];
  return typeof v === "string" ? v : "";
}

/** Only same-site relative paths are allowed as redirect targets. */
export function safeNext(next: string | undefined | null, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}

/** Copy Set-Cookie headers from a Better Auth response into a redirect. */
export function redirectWithCookies(c: Context<AppEnv>, from: Response, location: string) {
  const res = c.redirect(location, 303);
  for (const cookie of from.headers.getSetCookie()) res.headers.append("Set-Cookie", cookie);
  return res;
}

async function errorMessage(res: Response): Promise<{ code: string; message: string }> {
  try {
    const j = (await res.json()) as { code?: string; message?: string };
    return { code: j.code ?? "", message: j.message ?? "" };
  } catch {
    return { code: "", message: "" };
  }
}

const googleEnabled = (c: Context<AppEnv>) => Boolean(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET);

const GoogleButton = ({ next }: { next: string }) => (
  <form method="post" action="/auth/google">
    <input type="hidden" name="next" value={next} />
    <button class="btn" type="submit" style="width:100%">
      Google ile devam et
    </button>
  </form>
);

// ------------------------------------------------------------------ login

async function loginPage(
  c: Context<AppEnv>,
  opts: { email?: string; error?: string; status?: 200 | 400 | 401 | 403 | 429 } = {},
) {
  const next = safeNext(c.req.query("next"));
  return c.html(
    <Layout title="Giriş" viewer={c.get("viewer")} nav={await navState(c, "login")} noindex>
      <div class="auth">
        <h1>Giriş yap</h1>
        <Flash code={c.req.query("m")} />
        {opts.error ? (
          <Notice kind="error">
            <p>{opts.error}</p>
          </Notice>
        ) : null}
        <form method="post" action={`/login?next=${encodeURIComponent(next)}`}>
          <div class="field">
            <label for="email">E-posta</label>
            <input
              id="email"
              type="email"
              name="email"
              required
              autocomplete="email"
              value={opts.email ?? ""}
            />
          </div>
          <div class="field">
            <label for="password">Şifre</label>
            <input id="password" type="password" name="password" required autocomplete="current-password" />
          </div>
          <div class="btn-row">
            <button class="btn btn--primary" type="submit">
              <Icon name="log-in" /> Giriş yap
            </button>
            <a href="/forgot-password">Şifremi unuttum</a>
          </div>
        </form>
        {googleEnabled(c) ? (
          <>
            <p class="divider-text">veya</p>
            <GoogleButton next={next} />
          </>
        ) : null}
        <p style="margin-top:24px">
          Hesabın yok mu? <a href="/register">Kayıt ol</a>
        </p>
      </div>
    </Layout>,
    opts.status ?? 200,
  );
}

authPages.get("/login", async (c) => (c.get("viewer") ? c.redirect("/account") : loginPage(c)));

authPages.post("/login", async (c) => {
  const body = await c.req.parseBody();
  const email = formStr(body, "email").trim();
  const password = formStr(body, "password");
  try {
    await hit(c.env.DB, `login:${clientIp(c.req.raw.headers)}`, LIMITS.login);
  } catch {
    return loginPage(c, { email, error: "Çok fazla deneme. Birkaç dakika sonra tekrar dene.", status: 429 });
  }
  const auth = createAuth(c.env);
  const res = await auth.api.signInEmail({
    body: { email, password, callbackURL: "/?m=verified" },
    headers: c.req.raw.headers,
    asResponse: true,
  });
  if (res.ok) return redirectWithCookies(c, res, safeNext(c.req.query("next")));
  const err = await errorMessage(res);
  if (err.code === "EMAIL_NOT_VERIFIED") {
    return loginPage(c, {
      email,
      status: 403,
      error: "E-posta adresin henüz doğrulanmadı. Gelen kutuna yeni bir doğrulama bağlantısı gönderdik.",
    });
  }
  if (res.status === 403)
    return loginPage(c, { email, status: 403, error: err.message || "Bu hesapla giriş yapılamıyor." });
  return loginPage(c, { email, status: 401, error: "E-posta veya şifre hatalı." });
});

authPages.post("/logout", async (c) => {
  const auth = createAuth(c.env);
  const res = await auth.api.signOut({ headers: c.req.raw.headers, asResponse: true });
  return redirectWithCookies(c, res, "/");
});

// ------------------------------------------------------------------ register

interface RegisterValues {
  email?: string;
  username?: string;
}

async function registerPage(
  c: Context<AppEnv>,
  values: RegisterValues = {},
  errors: Record<string, string> = {},
  status: 200 | 400 | 429 = 200,
) {
  const ts = turnstileEnabled(c.env);
  return c.html(
    <Layout
      title="Kayıt ol"
      viewer={c.get("viewer")}
      nav={await navState(c, "register")}
      turnstile={ts}
      noindex
    >
      <div class="auth">
        <h1>Kayıt ol</h1>
        <p class="muted">Okumak için üyelik gerekmez. Yayın, yanıt, beğeni ve rapor için üye olmalısın.</p>
        {errors.form ? (
          <Notice kind="error">
            <p>{errors.form}</p>
          </Notice>
        ) : null}
        <form method="post" action="/register" novalidate>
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
              autocomplete="username"
              value={values.username ?? ""}
              aria-invalid={errors.username ? "true" : undefined}
              aria-describedby="username-hint"
            />
            <p class="hint" id="username-hint">
              3–30 karakter; a–z, 0–9 ve alt çizgi. Herkese görünür ve sonradan değiştirilemez.
            </p>
            <FieldError errors={errors} name="username" />
          </div>
          <div class="field">
            <label for="email">E-posta</label>
            <input
              id="email"
              type="email"
              name="email"
              required
              autocomplete="email"
              value={values.email ?? ""}
              aria-invalid={errors.email ? "true" : undefined}
            />
            <p class="hint">Herkese gösterilmez.</p>
            <FieldError errors={errors} name="email" />
          </div>
          <div class="field">
            <label for="password">Şifre</label>
            <input
              id="password"
              type="password"
              name="password"
              required
              minlength={10}
              maxlength={128}
              autocomplete="new-password"
              aria-invalid={errors.password ? "true" : undefined}
            />
            <p class="hint">En az 10 karakter.</p>
            <FieldError errors={errors} name="password" />
          </div>
          <div class="field">
            <label class="check">
              <input type="checkbox" name="license" required />
              <span>
                <a href="/terms">Kullanım koşullarını</a> ve <a href="/privacy">gizlilik bildirimini</a>{" "}
                okudum; yayınlarımın <a href="/license">CC BY 4.0</a> lisansıyla herkese açık paylaşılacağını
                kabul ediyorum.
              </span>
            </label>
            <FieldError errors={errors} name="license" />
          </div>
          <Turnstile siteKey={c.env.TURNSTILE_SITE_KEY} enabled={ts} />
          <FieldError errors={errors} name="turnstile" />
          <button class="btn btn--primary" type="submit">
            Kayıt ol
          </button>
        </form>
        {googleEnabled(c) ? (
          <>
            <p class="divider-text">veya</p>
            <GoogleButton next="/" />
            <p class="hint">Google ile kayıtta rumuzunu ve lisans onayını ilk girişte alırız.</p>
          </>
        ) : null}
        <p style="margin-top:24px">
          Zaten hesabın var mı? <a href="/login">Giriş yap</a>
        </p>
      </div>
    </Layout>,
    status,
  );
}

authPages.get("/register", async (c) => (c.get("viewer") ? c.redirect("/account") : registerPage(c)));

authPages.post("/register", async (c) => {
  const body = await c.req.parseBody();
  const values = {
    email: formStr(body, "email").trim(),
    username: formStr(body, "username").trim().toLowerCase(),
  };
  const password = formStr(body, "password");
  const errors: Record<string, string> = {};
  const ip = clientIp(c.req.raw.headers);
  try {
    await hit(c.env.DB, `register:${ip}`, LIMITS.register);
  } catch {
    return registerPage(c, values, { form: "Çok fazla kayıt denemesi. Daha sonra tekrar dene." }, 429);
  }
  const u = validateUsername(values.username);
  if (!u.ok) errors.username = u.error;
  else if (await usernameTaken(c.env.DB, u.value)) errors.username = "Bu rumuz kullanılıyor.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email) || values.email.length > 254)
    errors.email = "Geçerli bir e-posta adresi gir.";
  if (password.length < 10 || password.length > 128) errors.password = "Şifre 10–128 karakter olmalı.";
  if (body.license !== "on") errors.license = "Devam etmek için koşulları kabul etmelisin.";
  if (!(await verifyTurnstile(c.env, formStr(body, "cf-turnstile-response"), ip))) {
    errors.turnstile = "İnsan doğrulaması başarısız. Tekrar dene.";
  }
  if (Object.keys(errors).length) return registerPage(c, values, errors, 400);

  const auth = createAuth(c.env);
  const res = await auth.api.signUpEmail({
    body: {
      name: "",
      email: values.email,
      password,
      username: u.ok ? u.value : "",
      licenseAcceptedAt: nowIso(),
      callbackURL: "/?m=verified",
    },
    headers: c.req.raw.headers,
    asResponse: true,
  });
  if (!res.ok) {
    const err = await errorMessage(res);
    // Do not reveal whether an email is registered: same response as success.
    if (err.code === "USER_ALREADY_EXISTS" || err.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") {
      return c.redirect("/verify-sent", 303);
    }
    if (err.code === "PASSWORD_TOO_SHORT" || err.code === "PASSWORD_TOO_LONG") {
      return registerPage(c, values, { password: "Şifre 10–128 karakter olmalı." }, 400);
    }
    if (String(err.message).includes("UNIQUE") || String(err.message).toLowerCase().includes("username")) {
      return registerPage(c, values, { username: "Bu rumuz kullanılıyor." }, 400);
    }
    log("warn", "signup_failed", { status: res.status, code: err.code });
    return registerPage(c, values, { form: err.message || "Kayıt tamamlanamadı." }, 400);
  }
  return c.redirect("/verify-sent", 303);
});

authPages.get("/verify-sent", async (c) =>
  c.html(
    <Layout title="E-postanı kontrol et" viewer={c.get("viewer")} nav={await navState(c)} noindex>
      <div class="auth">
        <h1>E-postanı kontrol et</h1>
        <p>
          Hesabını etkinleştirmek için bir doğrulama bağlantısı gönderdik. Bağlantı 1 saat geçerlidir.
          Gelmediyse istenmeyen klasörüne bak ya da <a href="/login">giriş yapmayı dene</a>; yeni bir bağlantı
          göndeririz.
        </p>
        {c.env.ENVIRONMENT === "development" ? (
          <Notice>
            <p>
              Geliştirme ortamı: e-postalar <a href="/dev/mail">/dev/mail</a> sayfasında.
            </p>
          </Notice>
        ) : null}
      </div>
    </Layout>,
  ),
);

// ------------------------------------------------------------------ password reset

authPages.get("/forgot-password", async (c) =>
  c.html(
    <Layout title="Şifremi unuttum" viewer={c.get("viewer")} nav={await navState(c)} noindex>
      <div class="auth">
        <h1>Şifremi unuttum</h1>
        {c.req.query("sent") ? (
          <Notice kind="ok">
            <p>Bu adresle kayıtlı bir hesap varsa şifre sıfırlama bağlantısı gönderdik.</p>
          </Notice>
        ) : null}
        <form method="post" action="/forgot-password">
          <div class="field">
            <label for="email">E-posta</label>
            <input id="email" type="email" name="email" required autocomplete="email" />
          </div>
          <button class="btn btn--primary" type="submit">
            Sıfırlama bağlantısı gönder
          </button>
        </form>
      </div>
    </Layout>,
  ),
);

authPages.post("/forgot-password", async (c) => {
  const body = await c.req.parseBody();
  const email = formStr(body, "email").trim();
  await hit(c.env.DB, `reset:${clientIp(c.req.raw.headers)}`, LIMITS.passwordReset);
  if (email) {
    try {
      await createAuth(c.env).api.requestPasswordReset({ body: { email, redirectTo: "/reset-password" } });
    } catch (e) {
      log("warn", "password_reset_request_failed", { message: String(e) });
    }
  }
  return c.redirect("/forgot-password?sent=1", 303);
});

async function resetPage(c: Context<AppEnv>, token: string, error?: string, status: 200 | 400 = 200) {
  return c.html(
    <Layout title="Yeni şifre" viewer={c.get("viewer")} nav={await navState(c)} noindex>
      <div class="auth">
        <h1>Yeni şifre belirle</h1>
        {error ? (
          <Notice kind="error">
            <p>{error}</p>
          </Notice>
        ) : null}
        {token ? (
          <form method="post" action="/reset-password">
            <input type="hidden" name="token" value={token} />
            <div class="field">
              <label for="password">Yeni şifre</label>
              <input
                id="password"
                type="password"
                name="password"
                required
                minlength={10}
                maxlength={128}
                autocomplete="new-password"
              />
              <p class="hint">En az 10 karakter. Tüm oturumların kapatılır.</p>
            </div>
            <button class="btn btn--primary" type="submit">
              Şifreyi değiştir
            </button>
          </form>
        ) : (
          <p>
            Bağlantı geçersiz veya süresi dolmuş. <a href="/forgot-password">Yeni bağlantı iste</a>.
          </p>
        )}
      </div>
    </Layout>,
    status,
  );
}

authPages.get("/reset-password", (c) => {
  const error = c.req.query("error");
  return resetPage(c, error ? "" : (c.req.query("token") ?? ""));
});

authPages.post("/reset-password", async (c) => {
  const body = await c.req.parseBody();
  const token = formStr(body, "token");
  const password = formStr(body, "password");
  if (password.length < 10 || password.length > 128)
    return resetPage(c, token, "Şifre 10–128 karakter olmalı.", 400);
  const res = await createAuth(c.env).api.resetPassword({
    body: { newPassword: password, token },
    asResponse: true,
  });
  if (!res.ok) return resetPage(c, "", "Bağlantı geçersiz veya süresi dolmuş.", 400);
  return c.redirect("/login?m=reset_done", 303);
});

// ------------------------------------------------------------------ Google

authPages.post("/auth/google", async (c) => {
  if (!googleEnabled(c)) throw new AppError(404, "not_found", "Google girişi etkin değil.");
  const body = await c.req.parseBody();
  const next = safeNext(formStr(body, "next"));
  const res = await createAuth(c.env).api.signInSocial({
    body: {
      provider: "google",
      callbackURL: next,
      newUserCallbackURL: "/account/username",
      errorCallbackURL: "/login",
    },
    headers: c.req.raw.headers,
    asResponse: true,
  });
  const data = (await res.clone().json()) as { url?: string };
  if (!data.url) throw new AppError(502, "internal_error", "Google girişi başlatılamadı.");
  return redirectWithCookies(c, res, data.url);
});

// ------------------------------------------------------------------ dev outbox

authPages.get("/dev/mail", async (c) => {
  if (c.env.ENVIRONMENT !== "development") throw new AppError(404, "not_found", "Bulunamadı.");
  const r = await c.env.DB.prepare("SELECT * FROM email_outbox ORDER BY created_at DESC LIMIT 20").all<{
    id: string;
    to_address: string;
    subject: string;
    body: string;
    created_at: string;
  }>();
  return c.html(
    <Layout title="Geliştirme e-postaları" viewer={c.get("viewer")} nav={await navState(c)} noindex>
      <h1>Geliştirme e-postaları</h1>
      <p class="muted">Yalnız yerel ortamda; RESEND_API_KEY tanımlı değilken e-postalar buraya yazılır.</p>
      {r.results.map((m) => (
        <div class="card">
          <p class="muted small">
            {m.created_at} · {m.to_address}
          </p>
          <h2>{m.subject}</h2>
          <p style="white-space:pre-wrap;overflow-wrap:anywhere">
            <RichText text={m.body} />
          </p>
        </div>
      ))}
    </Layout>,
  );
});
