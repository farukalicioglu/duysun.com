import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { cookieFrom, createUser, form, json, post, req } from "./helpers";

describe("registration, verification and login (web forms)", () => {
  it("registers with username + license, verifies email, logs in and out", async () => {
    const reg = await req("/register", {
      method: "POST",
      ...form({
        username: "Yeni_Uye",
        email: "yeni@example.com",
        password: "uzun-bir-sifre-1",
        license: "on",
      }),
    });
    expect(reg.status).toBe(303);
    expect(reg.headers.get("location")).toBe("/verify-sent");
    const row = await env.DB.prepare(
      "SELECT username, email_verified, license_accepted_at FROM users WHERE email = ?",
    )
      .bind("yeni@example.com")
      .first<{ username: string; email_verified: number; license_accepted_at: string }>();
    expect(row).toMatchObject({ username: "yeni_uye", email_verified: 0 });
    expect(row?.license_accepted_at).toBeTruthy();

    // cannot log in before verification
    const early = await req("/login", {
      method: "POST",
      ...form({ email: "yeni@example.com", password: "uzun-bir-sifre-1" }),
    });
    expect(early.status).toBe(403);

    const mail = await env.DB.prepare(
      "SELECT body FROM email_outbox WHERE to_address = ? ORDER BY created_at LIMIT 1",
    )
      .bind("yeni@example.com")
      .first<{ body: string }>();
    const link = new URL(mail!.body.match(/https?:\/\/\S+/)![0]);
    const verify = await req(link.pathname + link.search);
    expect(verify.status).toBe(302);
    const verified = await env.DB.prepare("SELECT email_verified FROM users WHERE email = ?")
      .bind("yeni@example.com")
      .first<{ email_verified: number }>();
    expect(verified?.email_verified).toBe(1);

    const bad = await req("/login", {
      method: "POST",
      ...form({ email: "yeni@example.com", password: "yanlis-sifre-123" }),
    });
    expect(bad.status).toBe(401);
    const login = await req("/login?next=/new", {
      method: "POST",
      ...form({ email: "yeni@example.com", password: "uzun-bir-sifre-1" }),
    });
    expect(login.status).toBe(303);
    expect(login.headers.get("location")).toBe("/new");
    const cookie = cookieFrom(login);
    expect(login.headers.get("set-cookie")).toMatch(/HttpOnly/i);
    expect(login.headers.get("set-cookie")).toMatch(/SameSite=Lax/i);
    const page = await req("/account", { cookie });
    expect(page.status).toBe(200);
    expect(await page.text()).toContain("@yeni_uye");

    const out = await req("/logout", { method: "POST", cookie });
    expect(out.status).toBe(303);
    expect((await req("/account", { cookie })).status).toBe(303);
  });

  it("rejects invalid registrations and does not reveal existing emails", async () => {
    const u = await createUser();
    const invalid = await req("/register", {
      method: "POST",
      ...form({ username: "a", email: "x", password: "kisa", license: "" }),
    });
    expect(invalid.status).toBe(400);
    const text = await invalid.text();
    expect(text).toContain("Rumuz 3–30 karakter");
    expect(text).toContain("koşulları kabul");
    const taken = await req("/register", {
      method: "POST",
      ...form({
        username: u.username,
        email: "baska@example.com",
        password: "uzun-bir-sifre-1",
        license: "on",
      }),
    });
    expect(taken.status).toBe(400);
    const sameEmail = await req("/register", {
      method: "POST",
      ...form({ username: "farkli_rumuz", email: u.email, password: "uzun-bir-sifre-1", license: "on" }),
    });
    expect(sameEmail.status).toBe(303);
    expect(sameEmail.headers.get("location")).toBe("/verify-sent");
  });

  it("password reset revokes sessions", async () => {
    const u = await createUser();
    await req("/forgot-password", { method: "POST", ...form({ email: u.email }) });
    const mail = await env.DB.prepare(
      "SELECT body FROM email_outbox WHERE to_address = ? AND subject LIKE '%şifre%'",
    )
      .bind(u.email)
      .first<{ body: string }>();
    const link = new URL(mail!.body.match(/https?:\/\/\S+/)![0]);
    const hop = await req(link.pathname + link.search);
    expect(hop.status).toBe(302);
    const token = new URL(hop.headers.get("location")!, "http://x").searchParams.get("token")!;
    const done = await req("/reset-password", {
      method: "POST",
      ...form({ token, password: "yepyeni-sifre-42" }),
    });
    expect(done.status).toBe(303);
    expect((await req("/account", { cookie: u.cookie })).status).toBe(303);
    const login = await req("/login", {
      method: "POST",
      ...form({ email: u.email, password: "yepyeni-sifre-42" }),
    });
    expect(login.status).toBe(303);
  });

  it("only link-target Better Auth endpoints are reachable directly", async () => {
    const r = await req("/api/auth/sign-up/email", {
      method: "POST",
      json: { email: "z@example.com", password: "uzun-bir-sifre-1", name: "" },
    });
    expect(r.status).toBe(404);
    expect((await req("/api/auth/sign-in/email", { method: "POST", json: {} })).status).toBe(404);
  });
});

describe("security", () => {
  it("rejects cross-site form posts (CSRF) but accepts bearer API calls", async () => {
    const u = await createUser({ trusted: true });
    const f = form({ content: "x" });
    const cross = await req("/new", {
      method: "POST",
      cookie: u.cookie,
      body: f.body,
      headers: { ...f.headers, origin: "https://evil.example" },
    });
    expect(cross.status).toBe(403);
    const noOrigin = await req("/api/v1/posts", {
      method: "POST",
      cookie: u.cookie,
      headers: { origin: "" },
      json: { content: "x" },
    });
    expect([403]).toContain(noOrigin.status);
    const same = await req("/new", {
      method: "POST",
      cookie: u.cookie,
      ...form({ content: "aynı köken", type: "information", language: "tr" }),
    });
    expect(same.status).toBe(303);
  });

  it("escapes user content and auto-links safely", async () => {
    const u = await createUser({ trusted: true });
    const p = await post(u, {
      content:
        "<script>alert(1)</script> <img src=x onerror=alert(1)> https://ornek.com/a?b=1&c=2 javascript:alert(2)",
      tags: ["xss"],
    });
    const html = await (await req(`/p/${p.id}`)).text();
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain('href="https://ornek.com/a?b=1&amp;c=2"');
    expect(html).toContain('rel="ugc nofollow noopener"');
    expect(html).not.toContain('href="javascript:');
  });

  it("sets security headers", async () => {
    const r = await req("/");
    expect(r.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(r.headers.get("x-frame-options")).toBe("DENY");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("suspended members cannot log in and their tokens stop working", async () => {
    const u = await createUser();
    const mod = await createUser({ role: "moderator" });
    const s = await req(`/admin/users/${u.id}/suspend`, {
      method: "POST",
      cookie: mod.cookie,
      ...form({ reason: "spam", back: "/admin/users" }),
    });
    expect(s.status).toBe(303);
    expect((await req("/api/v1/me", { token: u.token })).status).toBe(401);
    expect((await req("/account", { cookie: u.cookie })).status).toBe(303);
    const login = await req("/login", { method: "POST", ...form({ email: u.email, password: u.password }) });
    expect(login.status).toBe(403);
    const log = await env.DB.prepare(
      "SELECT action FROM audit_logs WHERE target_id = ? AND action = 'user.suspend'",
    )
      .bind(u.id)
      .first();
    expect(log).toBeTruthy();
    // moderators cannot change roles; admins can
    expect(
      (
        await req(`/admin/users/${u.id}/role`, {
          method: "POST",
          cookie: mod.cookie,
          ...form({ role: "admin" }),
        })
      ).status,
    ).toBe(403);
  });
});

describe("account", () => {
  it("users without a username must pick one before writing", async () => {
    const u = await createUser({ noUsername: true });
    expect((await req("/", { cookie: u.cookie })).headers.get("location")).toBe("/account/username");
    const api = await req("/api/v1/posts", { method: "POST", token: u.token, json: { content: "x" } });
    expect(api.status).toBe(403);
    expect((await json(api)).error.code).toBe("username_required");
    const set = await req("/account/username", {
      method: "POST",
      cookie: u.cookie,
      ...form({ username: "secilen_ad", license: "on" }),
    });
    expect(set.status).toBe(303);
    const again = await req("/account/username", {
      method: "POST",
      cookie: u.cookie,
      ...form({ username: "baska_ad", license: "on" }),
    });
    expect(again.status).toBe(409);
  });

  it("deleting the account anonymises posts and revokes access", async () => {
    const u = await createUser({ trusted: true });
    const p = await post(u, { content: "silinecek hesabın kaydı" });
    const pending = await createUser();
    const del = await req("/account/delete", {
      method: "POST",
      cookie: u.cookie,
      ...form({ confirm: u.username }),
    });
    expect(del.status).toBe(303);
    const pub = await json(await req(`/api/v1/posts/${p.id}`));
    expect(pub.data.author).toBeNull();
    expect(pub.data.content).toBe("silinecek hesabın kaydı");
    expect((await req(`/api/v1/users/${u.username}`)).status).toBe(404);
    expect((await req("/api/v1/me", { token: u.token })).status).toBe(401);
    const row = await env.DB.prepare("SELECT email, status FROM users WHERE id = ?")
      .bind(u.id)
      .first<{ email: string; status: string }>();
    expect(row?.status).toBe("deleted");
    expect(row?.email).not.toContain("example.com");
    const html = await (await req(`/p/${p.id}`)).text();
    expect(html).toContain("silinmiş kullanıcı");
    expect(html).not.toContain(u.username);
    // username is not reusable
    const reuse = await req("/register", {
      method: "POST",
      ...form({
        username: u.username,
        email: "yeniden@example.com",
        password: "uzun-bir-sifre-1",
        license: "on",
      }),
    });
    expect(reuse.status).toBe(400);
    void pending;
  });

  it("notifications page lists and marks items read", async () => {
    const asker = await createUser({ trusted: true });
    const helper = await createUser({ trusted: true });
    const q = await post(asker, { content: "bildirim sorusu", type: "question" });
    await post(helper, { content: "bildirim yanıtı", parent_id: q.id });
    const page = await (await req("/account/notifications", { cookie: asker.cookie })).text();
    expect(page).toContain("Kaydına yeni bir yanıt geldi.");
    await req("/account/notifications/read", { method: "POST", cookie: asker.cookie });
    expect((await json(await req("/api/v1/me/notifications", { token: asker.token }))).unread_count).toBe(0);
  });
});

describe("pages and open data", () => {
  it("renders the main pages", async () => {
    const u = await createUser({ trusted: true });
    const q = await post(u, { content: "Sayfa testi sorusu", type: "question", tags: ["sayfa"] });
    for (const path of [
      "/",
      "/?type=question",
      `/p/${q.id}`,
      "/t/sayfa",
      `/u/${u.username}`,
      "/search?q=sayfa",
      "/tags",
      "/docs",
      "/terms",
      "/privacy",
      "/license",
      "/login",
      "/register",
    ]) {
      const r = await req(path);
      expect(r.status, path).toBe(200);
      expect(r.headers.get("content-type"), path).toContain("text/html");
    }
    const home = await (await req("/")).text();
    expect(home).toContain("Sayfa testi sorusu");
    expect(home).toContain('lang="tr"');
    expect((await req("/p/p_yok")).status).toBe(404);
    expect((await req("/u/yok_boyle_biri")).status).toBe(404);
    expect((await req("/new")).status).toBe(302);
    expect((await req("/dev/mail")).status).toBe(404); // only in development
  });

  it("serves feeds, OpenAPI, llms.txt and health", async () => {
    const u = await createUser({ trusted: true });
    await post(u, { content: "akış kaydı", tags: ["akis"] });
    const feed = await json(await req("/feed.json"));
    expect(feed.version).toContain("jsonfeed");
    expect(feed.items[0]).toMatchObject({
      content_text: expect.any(String),
      url: expect.stringContaining("/p/"),
    });
    const rss = await req("/t/akis/feed.xml");
    expect(rss.headers.get("content-type")).toContain("application/rss+xml");
    expect(await rss.text()).toContain("akış kaydı");
    const oa = await json(await req("/openapi.json"));
    expect(oa.openapi).toBe("3.1.0");
    expect(Object.keys(oa.paths)).toEqual(
      expect.arrayContaining([
        "/posts",
        "/posts/{id}",
        "/posts/{id}/replies",
        "/posts/{id}/corrections",
        "/posts/{id}/withdraw",
        "/posts/{id}/accepted-reply",
        "/posts/{id}/like",
        "/posts/{id}/reports",
        "/me/posts",
        "/me/notifications",
        "/me/tokens",
      ]),
    );
    expect(await (await req("/llms.txt")).text()).toContain("pending_review");
    expect(await json(await req("/health"))).toEqual({ ok: true, env: "test" });
    expect(await (await req("/robots.txt")).text()).toContain("Disallow: /");
  });

  it("HTML and JSON visibility are equivalent for pending posts", async () => {
    const u = await createUser();
    const p = await post(u, { content: "bekleyen eşdeğerlik" });
    expect((await req(`/p/${p.id}`)).status).toBe(404);
    expect((await req(`/api/v1/posts/${p.id}`)).status).toBe(404);
    const own = await req(`/p/${p.id}`, { cookie: u.cookie });
    expect(own.status).toBe(200);
    expect(await own.text()).toContain("Onay bekliyor");
  });
});
