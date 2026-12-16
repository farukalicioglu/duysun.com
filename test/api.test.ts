import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { createUser, json, moderate, post, req } from "./helpers";

describe("visibility and moderation flow", () => {
  it("untrusted post is pending and invisible to the public until approved", async () => {
    const author = await createUser();
    const mod = await createUser({ role: "moderator" });
    const p = await post(author, {
      content: "Workers deneyimleriniz neler?",
      type: "question",
      language: "tr",
      tags: ["Cloudflare", "Yazılım"],
    });
    expect(p.status).toBe("pending_review");
    expect(p.tags).toEqual(["cloudflare", "yazılım"]);

    // anonymous: 404 in API, HTML, list, search and feed
    expect((await req(`/api/v1/posts/${p.id}`)).status).toBe(404);
    expect((await req(`/p/${p.id}`)).status).toBe(404);
    expect((await json(await req("/api/v1/posts"))).data.map((x: { id: string }) => x.id)).not.toContain(
      p.id,
    );
    expect((await json(await req("/api/v1/posts?q=workers"))).data).toHaveLength(0);
    expect(await (await req("/feed.json")).text()).not.toContain(p.id);

    // owner sees status through the API
    const own = await json(await req(`/api/v1/posts/${p.id}`, { token: author.token }));
    expect(own.data.status).toBe("pending_review");

    // other members cannot see it
    const other = await createUser();
    expect((await req(`/api/v1/posts/${p.id}`, { token: other.token })).status).toBe(404);

    const r = await moderate(mod, p.id, "approve");
    expect(r.status).toBe(303);
    const pub = await json(await req(`/api/v1/posts/${p.id}`));
    expect(pub.data).toMatchObject({
      status: "published",
      type: "question",
      license: "CC-BY-4.0",
      author: { username: author.username },
    });
    expect(pub.data.published_at).toBeTruthy();
    expect((await json(await req("/api/v1/posts?q=yazilim"))).data[0].id).toBe(p.id);

    const notes = await json(await req("/api/v1/me/notifications", { token: author.token }));
    expect(notes.data[0]).toMatchObject({ kind: "post_approved", post_id: p.id, read: false });
    expect(notes.unread_count).toBe(1);
  });

  it("trusted member publishes immediately; duplicates still go to review", async () => {
    const t = await createUser({ trusted: true });
    const p = await post(t, { content: "Duyuru: yarın bakım var.", type: "announcement" });
    expect(p.status).toBe("published");
    const dup = await post(t, { content: "duyuru:   yarın bakım var.", type: "announcement" });
    expect(dup.status).toBe("pending_review");
    const links = await post(t, { content: "https://a.com https://b.com https://c.com https://d.com" });
    expect(links.status).toBe("pending_review");
  });

  it("rejected and hidden posts never leak; reasons are visible to the owner only", async () => {
    const author = await createUser({ trusted: true });
    const mod = await createUser({ role: "moderator" });
    const p = await post(author, { content: "Gizlenecek içerik XYZ123" });
    expect((await moderate(mod, p.id, "hide", "Kişisel veri")).status).toBe(303);
    expect((await req(`/api/v1/posts/${p.id}`)).status).toBe(404);
    expect((await json(await req("/api/v1/posts?q=xyz123"))).data).toHaveLength(0);
    const mine = await json(await req("/api/v1/me/posts", { token: author.token }));
    expect(mine.data[0]).toMatchObject({ id: p.id, status: "hidden", status_reason: "Kişisel veri" });
    // hiding removes trust
    const u = await env.DB.prepare("SELECT trusted FROM users WHERE id = ?")
      .bind(author.id)
      .first<{ trusted: number }>();
    expect(u?.trusted).toBe(0);
    // reason is required for hide/reject
    const p2 = await post(author, { content: "ikinci" });
    expect((await moderate(mod, p2.id, "reject", "")).status).toBe(400);
  });

  it("members and tokens cannot use admin routes", async () => {
    const m = await createUser();
    const mod = await createUser({ role: "moderator" });
    expect((await req("/admin", { cookie: m.cookie })).status).toBe(403);
    expect((await req("/admin", { token: mod.token })).status).toBe(403);
    expect((await req("/admin", { cookie: mod.cookie })).status).toBe(200);
    expect((await req("/admin")).status).toBe(303); // anonymous -> login
  });

  it("auto-grants trust after the threshold of approved posts", async () => {
    const author = await createUser();
    const mod = await createUser({ role: "moderator" });
    for (let i = 0; i < 5; i++) {
      const p = await post(author, { content: `onaylı kayıt ${i}` });
      await moderate(mod, p.id, "approve");
    }
    const next = await post(author, { content: "artık güvenilir" });
    expect(next.status).toBe("published");
    const audit = await env.DB.prepare(
      "SELECT action FROM audit_logs WHERE target_id = ? AND action = 'user.trust_auto_grant'",
    )
      .bind(author.id)
      .first();
    expect(audit).toBeTruthy();
  });
});

describe("validation and errors", () => {
  it("returns the standard error schema", async () => {
    const u = await createUser();
    const bad = await req("/api/v1/posts", {
      method: "POST",
      token: u.token,
      json: {
        content: "x".repeat(2001),
        type: "poll",
        language: "türkçe",
        tags: ["a", "b", "c", "d", "e", "f"],
        source_url: "javascript:1",
      },
    });
    expect(bad.status).toBe(400);
    const body = await json(bad);
    expect(body.error.code).toBe("validation_error");
    expect(Object.keys(body.error.details).sort()).toEqual([
      "content",
      "language",
      "source_url",
      "tags",
      "type",
    ]);
    // 2000 Turkish characters (multi-byte) are allowed
    const ok = await req("/api/v1/posts", {
      method: "POST",
      token: u.token,
      json: { content: "ş".repeat(2000) },
    });
    expect(ok.status).toBe(201);
    expect((await req("/api/v1/posts", { method: "POST", json: { content: "x" } })).status).toBe(401);
    expect(
      (await req("/api/v1/posts", { method: "POST", token: "dsy_invalid", json: { content: "x" } })).status,
    ).toBe(401);
    expect((await req("/api/v1/posts?limit=500")).status).toBe(400);
    expect((await req("/api/v1/posts?cursor=@@@")).status).toBe(400);
    expect((await req("/api/v1/nope")).status).toBe(404);
  });

  it("read-only tokens cannot write; revoked tokens stop working", async () => {
    const u = await createUser({ scopes: ["read"] });
    const r = await req("/api/v1/posts", { method: "POST", token: u.token, json: { content: "x" } });
    expect(r.status).toBe(403);
    expect((await req("/api/v1/me/posts", { token: u.token })).status).toBe(200);
    const list = await json(await req("/api/v1/me/tokens", { token: u.token }));
    const id = list.data[0].id;
    expect(list.data[0].token).toBeUndefined();
    const w = await createUser();
    // a token can not be revoked by another user
    expect((await req(`/api/v1/me/tokens/${id}`, { method: "DELETE", token: w.token })).status).toBe(404);
    const rw = await env.DB.prepare("UPDATE api_tokens SET revoked_at = ? WHERE id = ?")
      .bind(new Date().toISOString(), id)
      .run();
    expect(rw.success).toBe(true);
    expect((await req("/api/v1/me/posts", { token: u.token })).status).toBe(401);
  });

  it("tokens are created only from a browser session and shown once", async () => {
    const u = await createUser();
    const viaToken = await req("/api/v1/me/tokens", { method: "POST", token: u.token, json: { name: "x" } });
    expect(viaToken.status).toBe(403);
    const viaSession = await req("/api/v1/me/tokens", {
      method: "POST",
      cookie: u.cookie,
      json: { name: "ajan", scopes: ["read"] },
    });
    expect(viaSession.status).toBe(201);
    const t = (await json(viaSession)).data;
    expect(t.token).toMatch(/^dsy_/);
    const row = await env.DB.prepare("SELECT token_hash FROM api_tokens WHERE id = ?")
      .bind(t.id)
      .first<{ token_hash: string }>();
    expect(row?.token_hash).not.toContain(t.token);
    expect((await req("/api/v1/me", { token: t.token })).status).toBe(200);
  });
});

describe("feed, filters and pagination", () => {
  it("filters by type, language and tag; cursor pagination is stable", async () => {
    const t = await createUser({ trusted: true });
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      ids.push(
        (
          await post(t, {
            content: `filtre testi ${i} ${Math.random()}`,
            type: i % 2 ? "question" : "information",
            language: i < 3 ? "tr" : "en",
            tags: ["filtre"],
          })
        ).id,
      );
    }
    const q = await json(await req("/api/v1/posts?type=question&tag=filtre"));
    expect(q.data.every((p: { type: string }) => p.type === "question")).toBe(true);
    expect(q.data).toHaveLength(2);
    const en = await json(await req("/api/v1/posts?language=en&tag=filtre"));
    expect(en.data).toHaveLength(2);
    const page1 = await json(await req("/api/v1/posts?tag=filtre&limit=2"));
    const page2 = await json(await req(`/api/v1/posts?tag=filtre&limit=2&cursor=${page1.next_cursor}`));
    const page3 = await json(await req(`/api/v1/posts?tag=filtre&limit=2&cursor=${page2.next_cursor}`));
    const seen = [...page1.data, ...page2.data, ...page3.data].map((p: { id: string }) => p.id);
    expect(new Set(seen).size).toBe(5);
    expect(page3.next_cursor).toBeNull();
    const byTag = await json(await req("/api/v1/tags/filtre/posts?limit=100"));
    expect(byTag.data).toHaveLength(5);
  });

  it("tag search matches dotless-i and ASCII forms", async () => {
    const t = await createUser({ trusted: true });
    const p = await post(t, { content: "etiket", tags: ["Işıklı"] });
    expect((await json(await req("/api/v1/posts?tag=isikli"))).data[0].id).toBe(p.id);
    expect((await json(await req(`/api/v1/posts?tag=${encodeURIComponent("ışıklı")}`))).data[0].id).toBe(
      p.id,
    );
  });
});

describe("replies, corrections and withdrawals", () => {
  it("handles replies, notifications, accepted reply and nested-reply rules", async () => {
    const asker = await createUser({ trusted: true });
    const helper = await createUser({ trusted: true });
    const q = await post(asker, { content: "Soru?", type: "question" });
    const r1 = await post(helper, { content: "Yanıt 1", parent_id: q.id });
    expect(r1).toMatchObject({ status: "published", type: "reply", parent_id: q.id });
    // nested replies are not allowed
    expect(
      (
        await req("/api/v1/posts", {
          method: "POST",
          token: asker.token,
          json: { content: "x", parent_id: r1.id },
        })
      ).status,
    ).toBe(400);

    const notes = await json(await req("/api/v1/me/notifications", { token: asker.token }));
    expect(notes.data[0]).toMatchObject({ kind: "reply_published", post_id: r1.id });

    // only the question owner can accept
    expect(
      (
        await req(`/api/v1/posts/${q.id}/accepted-reply`, {
          method: "PUT",
          token: helper.token,
          json: { reply_id: r1.id },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await req(`/api/v1/posts/${q.id}/accepted-reply`, {
          method: "PUT",
          token: asker.token,
          json: { reply_id: r1.id },
        })
      ).status,
    ).toBe(200);
    expect((await json(await req(`/api/v1/posts/${q.id}`))).data.accepted_reply_id).toBe(r1.id);
    expect((await json(await req("/api/v1/me/notifications", { token: helper.token }))).data[0].kind).toBe(
      "reply_accepted",
    );

    const replies = await json(await req(`/api/v1/posts/${q.id}/replies`));
    expect(replies.data.map((r: { id: string }) => r.id)).toEqual([r1.id]);
    expect((await json(await req(`/api/v1/posts/${q.id}`))).data.reply_count).toBe(1);

    // withdrawing the accepted reply clears acceptance and count; content no longer served
    expect(
      (await req(`/api/v1/posts/${r1.id}/withdraw`, { method: "POST", token: helper.token })).status,
    ).toBe(200);
    const after = await json(await req(`/api/v1/posts/${q.id}`));
    expect(after.data.accepted_reply_id).toBeNull();
    expect(after.data.reply_count).toBe(0);
    const tomb = await json(await req(`/api/v1/posts/${r1.id}`));
    expect(tomb.data).toEqual({
      id: r1.id,
      parent_id: q.id,
      status: "withdrawn",
      withdrawn_at: expect.any(String),
      url: expect.any(String),
    });

    // announcements cannot have an accepted reply
    const a = await post(asker, { content: "Duyuru", type: "announcement" });
    const ar = await post(helper, { content: "ok", parent_id: a.id });
    expect(
      (
        await req(`/api/v1/posts/${a.id}/accepted-reply`, {
          method: "PUT",
          token: asker.token,
          json: { reply_id: ar.id },
        })
      ).status,
    ).toBe(400);
  });

  it("withdrawal hides text everywhere and only the owner can withdraw", async () => {
    const owner = await createUser({ trusted: true });
    const other = await createUser({ trusted: true });
    const p = await post(owner, { content: "GIZLI-METIN-777 geri çekilecek", tags: ["cekme"] });
    const r = await post(other, { content: "yanıt kalır", parent_id: p.id });
    expect((await req(`/api/v1/posts/${p.id}/withdraw`, { method: "POST", token: other.token })).status).toBe(
      403,
    );
    expect((await req(`/api/v1/posts/${p.id}/withdraw`, { method: "POST", token: owner.token })).status).toBe(
      200,
    );

    const api = await req(`/api/v1/posts/${p.id}`);
    expect(api.status).toBe(200);
    expect(await api.text()).not.toContain("GIZLI-METIN-777");
    const html = await req(`/p/${p.id}`);
    expect(html.status).toBe(200);
    const page = await html.text();
    expect(page).not.toContain("GIZLI-METIN-777");
    expect(page).toContain("yanıt kalır"); // replies stay in place
    expect((await json(await req("/api/v1/posts?q=gizli"))).data).toHaveLength(0);
    expect((await json(await req("/api/v1/posts?tag=cekme"))).data).toHaveLength(0);
    expect(await (await req("/feed.xml")).text()).not.toContain("GIZLI-METIN-777");
    // no new replies to a withdrawn post
    expect(
      (
        await req("/api/v1/posts", {
          method: "POST",
          token: other.token,
          json: { content: "x", parent_id: p.id },
        })
      ).status,
    ).toBe(400);
    // the reply is still readable
    expect((await json(await req(`/api/v1/posts/${p.id}/replies`))).data[0].id).toBe(r.id);
  });

  it("corrections are separate records shown under the original", async () => {
    const owner = await createUser({ trusted: true });
    const other = await createUser({ trusted: true });
    const p = await post(owner, { content: "Toplantı saat 14:00", type: "announcement" });
    expect(
      (
        await req(`/api/v1/posts/${p.id}/corrections`, {
          method: "POST",
          token: other.token,
          json: { content: "x" },
        })
      ).status,
    ).toBe(403);
    const c = await req(`/api/v1/posts/${p.id}/corrections`, {
      method: "POST",
      token: owner.token,
      json: { content: "Saat 15:00 olarak değişti" },
    });
    expect(c.status).toBe(201);
    const corr = (await json(c)).data;
    expect(corr).toMatchObject({ correction_of_id: p.id, status: "published", type: "announcement" });
    const orig = await json(await req(`/api/v1/posts/${p.id}`));
    expect(orig.data.content).toBe("Toplantı saat 14:00");
    expect(orig.data.corrections[0]).toMatchObject({ id: corr.id, content: "Saat 15:00 olarak değişti" });
    expect(orig.data.reply_count).toBe(0);
    // corrections are not in the feed
    expect(
      (await json(await req("/api/v1/posts?limit=100"))).data.map((x: { id: string }) => x.id),
    ).not.toContain(corr.id);
    // no correction of a correction
    expect(
      (
        await req(`/api/v1/posts/${corr.id}/corrections`, {
          method: "POST",
          token: owner.token,
          json: { content: "x" },
        })
      ).status,
    ).toBe(400);
  });
});

describe("idempotency, likes and reports", () => {
  it("replays the same response for the same Idempotency-Key", async () => {
    const u = await createUser({ trusted: true });
    const send = (content: string) =>
      req("/api/v1/posts", {
        method: "POST",
        token: u.token,
        json: { content },
        headers: { "Idempotency-Key": "k-1" },
      });
    const a = await send("tek kayıt");
    const b = await send("tek kayıt");
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect(b.headers.get("Idempotent-Replayed")).toBe("true");
    expect((await json(a)).data.id).toBe((await json(b)).data.id);
    expect((await send("farklı gövde")).status).toBe(409);
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM posts WHERE author_id = ?")
      .bind(u.id)
      .first<{ n: number }>();
    expect(n?.n).toBe(1);
  });

  it("likes are unique per member, concurrent requests do not drift counts, self-like is forbidden", async () => {
    const owner = await createUser({ trusted: true });
    const fans = await Promise.all([createUser(), createUser(), createUser()]);
    const p = await post(owner, { content: "beğen" });
    expect((await req(`/api/v1/posts/${p.id}/like`, { method: "PUT", token: owner.token })).status).toBe(403);
    await Promise.all(
      fans.flatMap((f) =>
        [1, 2, 3].map(() => req(`/api/v1/posts/${p.id}/like`, { method: "PUT", token: f.token })),
      ),
    );
    expect((await json(await req(`/api/v1/posts/${p.id}`))).data.like_count).toBe(3);
    const un = await json(
      await req(`/api/v1/posts/${p.id}/like`, { method: "DELETE", token: fans[0]!.token }),
    );
    expect(un.data).toEqual({ liked: false, like_count: 2 });
    await req(`/api/v1/posts/${p.id}/like`, { method: "DELETE", token: fans[0]!.token });
    expect((await json(await req(`/api/v1/posts/${p.id}`))).data.like_count).toBe(2);
    expect((await req("/api/v1/posts/p_missing/like", { method: "PUT", token: fans[1]!.token })).status).toBe(
      404,
    );
  });

  it("one open report per member per post; reports never delete automatically", async () => {
    const owner = await createUser({ trusted: true });
    const reporter = await createUser();
    const p = await post(owner, { content: "raporlanacak" });
    const r1 = await req(`/api/v1/posts/${p.id}/reports`, {
      method: "POST",
      token: reporter.token,
      json: { category: "spam", note: "reklam" },
    });
    expect(r1.status).toBe(201);
    const r2 = await req(`/api/v1/posts/${p.id}/reports`, {
      method: "POST",
      token: reporter.token,
      json: { category: "other" },
    });
    expect(r2.status).toBe(409);
    expect(
      (
        await req(`/api/v1/posts/${p.id}/reports`, {
          method: "POST",
          token: reporter.token,
          json: { category: "bad" },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await req(`/api/v1/posts/${p.id}/reports`, {
          method: "POST",
          token: owner.token,
          json: { category: "spam" },
        })
      ).status,
    ).toBe(400);
    expect((await json(await req(`/api/v1/posts/${p.id}`))).data.status).toBe("published");
  });
});

describe("public output never contains private fields", () => {
  it("does not expose email, ip, token or internal notes", async () => {
    const t = await createUser({ trusted: true });
    const mod = await createUser({ role: "moderator" });
    const p = await post(t, { content: "kamu çıktısı" });
    await req(`/admin/posts/${p.id}/hide`, {
      method: "POST",
      cookie: mod.cookie,
      body: new URLSearchParams({ reason: "r", internal_note: "GIZLI-NOT", back: "/admin" }),
      headers: { "content-type": "application/x-www-form-urlencoded" },
    });
    await req(`/admin/posts/${p.id}/restore`, {
      method: "POST",
      cookie: mod.cookie,
      body: new URLSearchParams({ back: "/admin" }),
      headers: { "content-type": "application/x-www-form-urlencoded" },
    });
    for (const path of [
      `/api/v1/posts/${p.id}`,
      "/api/v1/posts",
      `/api/v1/users/${t.username}`,
      `/api/v1/users/${t.username}/posts`,
      "/feed.json",
      "/feed.xml",
      `/p/${p.id}`,
    ]) {
      const text = await (await req(path)).text();
      expect(text, path).not.toContain(t.email);
      expect(text, path).not.toContain("GIZLI-NOT");
      expect(text, path).not.toContain(t.token);
    }
  });
});
