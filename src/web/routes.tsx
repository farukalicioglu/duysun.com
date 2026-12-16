import { type Context, Hono } from "hono";
import type { AppEnv, Viewer } from "../env";
import { AppError } from "../lib/errors";
import { normalizeTag } from "../lib/text";
import { setLike } from "../services/likes";
import { createCorrection, createPost, getPost, setAcceptedReply, withdrawPost } from "../services/posts";
import { clientIp, hit, LIMITS } from "../services/ratelimit";
import { createReport } from "../services/reports";
import { verifyTurnstile } from "../services/turnstile";
import {
  type PostInput,
  REPORT_CATEGORIES,
  type ReportCategory,
  validatePostInput,
} from "../services/validation";
import { account } from "./account";
import { authPages, formStr, safeNext } from "./auth";
import { feedPage, navState, postPage, tagsPage } from "./feed";
import { pages } from "./pages";
import { FieldError, Icon, Layout, Notice, Turnstile } from "./ui";

export const web = new Hono<AppEnv>();

// Members who signed up with Google must pick a username before anything else.
web.use("*", async (c, next) => {
  const v = c.get("viewer");
  if (
    v &&
    v.via === "session" &&
    !v.user.username &&
    c.req.method === "GET" &&
    !c.req.path.startsWith("/account/username") &&
    !["/logout", "/terms", "/privacy", "/license"].includes(c.req.path)
  ) {
    return c.redirect("/account/username");
  }
  await next();
});

web.route("/", authPages);
web.route("/account", account);
web.route("/", pages);

// ------------------------------------------------------------------ reading

web.get("/", (c) => {
  const type = c.req.query("type");
  const t = type && ["question", "announcement", "information"].includes(type) ? type : null;
  return feedPage(c, { kind: "all", type: t }, t ?? "all");
});
web.get("/p/:id", (c) => postPage(c));
web.get("/t/:tag", (c) => {
  const tag = normalizeTag(c.req.param("tag")) ?? c.req.param("tag");
  const type = c.req.query("type");
  return feedPage(c, { kind: "tag", value: tag, type: type || null }, "tags");
});
web.get("/u/:username", (c) =>
  feedPage(c, { kind: "user", value: c.req.param("username"), type: c.req.query("type") || null }, ""),
);
web.get("/search", async (c) => {
  const q = (c.req.query("q") ?? "").trim().slice(0, 200);
  if (!q) return c.redirect("/");
  return feedPage(c, { kind: "search", value: q, type: c.req.query("type") || null }, "");
});
web.get("/tags", (c) => tagsPage(c));

// ------------------------------------------------------------------ writing

function requireWriter(c: Context<AppEnv>): Viewer {
  const v = c.get("viewer");
  if (!v) throw new AppError(401, "unauthorized", "Giriş gerekli.");
  if (!v.user.username) throw new AppError(403, "username_required", "Önce rumuz seçmelisin.");
  return v;
}

async function guardPosting(
  c: Context<AppEnv>,
  v: Viewer,
  body: Record<string, unknown>,
): Promise<string | null> {
  await hit(c.env.DB, `post:${v.user.id}`, v.user.trusted ? LIMITS.postTrusted : LIMITS.postUntrusted);
  await hit(c.env.DB, `post-ip:${clientIp(c.req.raw.headers)}`, LIMITS.postIp);
  if (
    !v.user.trusted &&
    !(await verifyTurnstile(c.env, formStr(body, "cf-turnstile-response"), clientIp(c.req.raw.headers)))
  ) {
    return "İnsan doğrulaması başarısız. Tekrar dene.";
  }
  return null;
}

function formToRaw(body: Record<string, unknown>) {
  return {
    content: formStr(body, "content"),
    type: formStr(body, "type") || null,
    language:
      formStr(body, "language") === "other"
        ? formStr(body, "language_other")
        : formStr(body, "language") || null,
    tags: formStr(body, "tags"),
    source_url: formStr(body, "source_url") || null,
    ai_assisted: body.ai_assisted === "on",
    parent_id: formStr(body, "parent_id") || null,
  };
}

interface NewFormValues {
  content?: string;
  type?: string;
  language?: string;
  language_other?: string;
  tags?: string;
  source_url?: string;
  ai_assisted?: boolean;
}

async function newPage(
  c: Context<AppEnv>,
  values: NewFormValues = {},
  errors: Record<string, string> = {},
  status: 200 | 400 | 429 = 200,
) {
  const v = c.get("viewer")!;
  const ts = !v.user.trusted && Boolean(c.env.TURNSTILE_SECRET_KEY);
  const lang = values.language ?? "tr";
  const type = values.type ?? "question";
  return c.html(
    <Layout title="Yeni yayın" viewer={v} nav={await navState(c, "new")} turnstile={ts} noindex>
      <h1>Yeni yayın</h1>
      {v.user.trusted ? (
        <p class="muted">Güvenilir üyesin; yayının doğrudan yayımlanır.</p>
      ) : (
        <Notice kind="pending">
          <p>Yayının moderatör onayından sonra herkese açık olur. Durumunu hesabından izleyebilirsin.</p>
        </Notice>
      )}
      {errors.form ? (
        <Notice kind="error">
          <p>{errors.form}</p>
        </Notice>
      ) : null}
      <form method="post" action="/new" style="max-width:760px">
        <fieldset class="field" style="border:0;padding:0;margin:0 0 18px">
          <legend style="font-weight:700;color:var(--heading);margin-bottom:6px">Tür</legend>
          <div class="btn-row">
            {[
              ["question", "Soru"],
              ["announcement", "Duyuru"],
              ["information", "Bilgi"],
              ["", "Belirtme"],
            ].map(([val, label]) => (
              <label class="check" style="margin:0">
                <input type="radio" name="type" value={val} checked={type === val} /> {label}
              </label>
            ))}
          </div>
          <FieldError errors={errors} name="type" />
        </fieldset>
        <div class="field">
          <label for="content">Metin</label>
          <textarea
            id="content"
            name="content"
            required
            maxlength={2000}
            data-counter
            placeholder="Düz metin; bağlantılar otomatik tıklanabilir olur. Başlık gerekmez."
            aria-invalid={errors.content ? "true" : undefined}
            aria-describedby="content-hint"
          >
            {values.content ?? ""}
          </textarea>
          <p class="hint" id="content-hint">
            En fazla 2000 karakter. Yayımlandıktan sonra metin değiştirilemez; düzeltme ekleyebilir veya geri
            çekebilirsin.
          </p>
          <FieldError errors={errors} name="content" />
        </div>
        <div class="row">
          <div class="field">
            <label for="language">Dil</label>
            <select id="language" name="language">
              <option value="tr" selected={lang === "tr"}>
                Türkçe (tr)
              </option>
              <option value="en" selected={lang === "en"}>
                English (en)
              </option>
              <option value="de" selected={lang === "de"}>
                Deutsch (de)
              </option>
              <option value="other" selected={lang === "other"}>
                Diğer (BCP 47 kodu)
              </option>
              <option value="" selected={lang === ""}>
                Belirtme
              </option>
            </select>
            <input
              type="text"
              name="language_other"
              placeholder="ör. fr, ar, pt-BR"
              value={values.language_other ?? ""}
              aria-label="Diğer dil kodu"
              style="margin-top:8px"
            />
            <FieldError errors={errors} name="language" />
          </div>
          <div class="field">
            <label for="tags">Etiketler</label>
            <input
              id="tags"
              type="text"
              name="tags"
              placeholder="ör. cloudflare, yazılım"
              value={values.tags ?? ""}
              aria-invalid={errors.tags ? "true" : undefined}
            />
            <p class="hint">En fazla 5 etiket, her biri en fazla 32 karakter; virgülle ayır.</p>
            <FieldError errors={errors} name="tags" />
          </div>
        </div>
        <div class="field">
          <label for="source_url">Kaynak bağlantısı (isteğe bağlı)</label>
          <input
            id="source_url"
            type="url"
            name="source_url"
            placeholder="https://"
            value={values.source_url ?? ""}
            aria-invalid={errors.source_url ? "true" : undefined}
          />
          <FieldError errors={errors} name="source_url" />
        </div>
        <label class="check field">
          <input type="checkbox" name="ai_assisted" checked={values.ai_assisted} /> Bu metin yapay zekâ
          desteğiyle yazıldı
        </label>
        <p class="hint field">
          Yayınların <a href="/license">CC BY 4.0</a> lisansıyla herkese açık olur. Kişisel veri ve özel
          yazışma paylaşma.
        </p>
        <Turnstile siteKey={c.env.TURNSTILE_SITE_KEY} enabled={ts} />
        <FieldError errors={errors} name="turnstile" />
        <button class="btn btn--primary" type="submit">
          <Icon name="square-pen" /> Gönder
        </button>
      </form>
    </Layout>,
    status,
  );
}

web.get("/new", async (c) => {
  const v = c.get("viewer");
  if (!v) return c.redirect("/login?next=/new");
  return newPage(c);
});

web.post("/new", async (c) => {
  const v = requireWriter(c);
  const body = await c.req.parseBody();
  const values: NewFormValues = {
    content: formStr(body, "content"),
    type: formStr(body, "type"),
    language: formStr(body, "language"),
    language_other: formStr(body, "language_other"),
    tags: formStr(body, "tags"),
    source_url: formStr(body, "source_url"),
    ai_assisted: body.ai_assisted === "on",
  };
  let input: PostInput;
  try {
    input = validatePostInput({ ...formToRaw(body), parent_id: null }, { allowParent: false });
  } catch (e) {
    if (e instanceof AppError)
      return newPage(c, values, (e.details as Record<string, string>) ?? { form: e.message }, 400);
    throw e;
  }
  try {
    const guard = await guardPosting(c, v, body);
    if (guard) return newPage(c, values, { turnstile: guard }, 400);
  } catch (e) {
    if (e instanceof AppError && e.status === 429) return newPage(c, values, { form: e.message }, 429);
    throw e;
  }
  const p = await createPost(c.env, v, input, "web");
  return c.redirect(`/p/${p.id}?m=${p.status === "published" ? "published" : "pending"}`, 303);
});

/** Error page for reply/correction forms submitted from the post panel. */
async function retryPage(
  c: Context<AppEnv>,
  action: string,
  content: string,
  message: string,
  status: 400 | 429,
) {
  const v = c.get("viewer")!;
  const ts = !v.user.trusted && Boolean(c.env.TURNSTILE_SECRET_KEY);
  return c.html(
    <Layout title="Gönderilemedi" viewer={v} nav={await navState(c)} turnstile={ts} noindex>
      <h1>Gönderilemedi</h1>
      <Notice kind="error">
        <p>{message}</p>
      </Notice>
      <form method="post" action={action} style="max-width:760px">
        <div class="field">
          <label for="content">Metin</label>
          <textarea id="content" name="content" required maxlength={2000} data-counter>
            {content}
          </textarea>
        </div>
        <Turnstile siteKey={c.env.TURNSTILE_SITE_KEY} enabled={ts} />
        <button class="btn btn--primary" type="submit">
          Tekrar gönder
        </button>
      </form>
    </Layout>,
    status,
  );
}

web.post("/p/:id/reply", async (c) => {
  const v = requireWriter(c);
  const id = c.req.param("id");
  const body = await c.req.parseBody();
  const action = `/p/${id}/reply`;
  let input: PostInput;
  try {
    input = validatePostInput(
      { content: formStr(body, "content"), ai_assisted: body.ai_assisted === "on", parent_id: id },
      { allowParent: true },
    );
    const guard = await guardPosting(c, v, body);
    if (guard) return retryPage(c, action, formStr(body, "content"), guard, 400);
  } catch (e) {
    if (e instanceof AppError && (e.status === 400 || e.status === 429)) {
      const d = e.details as Record<string, string> | undefined;
      return retryPage(c, action, formStr(body, "content"), d?.content ?? e.message, e.status);
    }
    throw e;
  }
  const p = await createPost(c.env, v, input, "web");
  return c.redirect(`/p/${id}?m=${p.status === "published" ? "published" : "pending"}#r-${p.id}`, 303);
});

web.post("/p/:id/correction", async (c) => {
  const v = requireWriter(c);
  const id = c.req.param("id");
  const body = await c.req.parseBody();
  const action = `/p/${id}/correction`;
  let input: PostInput;
  try {
    input = validatePostInput({ content: formStr(body, "content") }, { allowParent: false });
    const guard = await guardPosting(c, v, body);
    if (guard) return retryPage(c, action, formStr(body, "content"), guard, 400);
  } catch (e) {
    if (e instanceof AppError && (e.status === 400 || e.status === 429)) {
      const d = e.details as Record<string, string> | undefined;
      return retryPage(c, action, formStr(body, "content"), d?.content ?? e.message, e.status);
    }
    throw e;
  }
  const p = await createCorrection(c.env, v, id, input, "web");
  const original = await getPost(c.env.DB, id);
  const target = original?.parent_id ? `/p/${original.parent_id}` : `/p/${id}`;
  return c.redirect(
    `${target}?m=${p.status === "published" ? "correction_published" : "correction_pending"}`,
    303,
  );
});

web.post("/p/:id/withdraw", async (c) => {
  const v = requireWriter(c);
  const p = await withdrawPost(c.env, v, c.req.param("id"));
  const target = p.parent_id
    ? `/p/${p.parent_id}`
    : p.correction_of_id
      ? `/p/${p.correction_of_id}`
      : `/p/${p.id}`;
  return c.redirect(`${target}?m=withdrawn`, 303);
});

web.post("/p/:id/like", async (c) => {
  const v = requireWriter(c);
  const body = await c.req.parseBody();
  await hit(c.env.DB, `like:${v.user.id}`, LIMITS.like);
  await setLike(c.env.DB, v, c.req.param("id"), formStr(body, "liked") === "1");
  return c.redirect(safeNext(formStr(body, "back"), `/p/${c.req.param("id")}`), 303);
});

for (const [path, accept] of [
  ["accept", true],
  ["unaccept", false],
] as const) {
  web.post(`/p/:id/${path}`, async (c) => {
    const v = requireWriter(c);
    const body = await c.req.parseBody();
    const replyId = formStr(body, "reply_id");
    await setAcceptedReply(c.env, v, c.req.param("id"), accept ? replyId : null);
    return c.redirect(`/p/${c.req.param("id")}?m=${accept ? "accepted" : "unaccepted"}#r-${replyId}`, 303);
  });
}

web.post("/p/:id/report", async (c) => {
  const v = requireWriter(c);
  const body = await c.req.parseBody();
  const category = formStr(body, "category") as ReportCategory;
  if (!(REPORT_CATEGORIES as readonly string[]).includes(category))
    throw new AppError(400, "validation_error", "Geçersiz kategori.");
  const note = formStr(body, "note").slice(0, 500);
  await hit(c.env.DB, `report:${v.user.id}`, LIMITS.report);
  const back = safeNext(formStr(body, "back"), `/p/${c.req.param("id")}`);
  try {
    await createReport(c.env.DB, v, c.req.param("id"), category, note || null);
  } catch (e) {
    if (e instanceof AppError && e.status === 409) {
      const [path, hash] = back.split("#");
      return c.redirect(`${path}${path?.includes("?") ? "&" : "?"}m=reported${hash ? `#${hash}` : ""}`, 303);
    }
    throw e;
  }
  const [path, hash] = back.split("#");
  return c.redirect(`${path}${path?.includes("?") ? "&" : "?"}m=reported${hash ? `#${hash}` : ""}`, 303);
});

web.all("*", async () => {
  throw new AppError(404, "not_found", "Aradığın sayfa bulunamadı.");
});
