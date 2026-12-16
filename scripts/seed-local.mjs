// Seeds the LOCAL dev server (npm run dev must be running) through real HTTP flows:
// register -> verify (dev outbox) -> login, then promotes the admin and creates sample posts.
// Usage: node scripts/seed-local.mjs [http://127.0.0.1:8787]
import { execFileSync } from "node:child_process";

const BASE = process.argv[2] ?? "http://127.0.0.1:8787";
const PASSWORD = "duysun-yerel-123";
const TS = "XXXX.DUMMY.TOKEN.XXXX"; // accepted by Turnstile test secret

function d1(sql) {
  const out = execFileSync(
    "npx",
    ["wrangler", "d1", "execute", "DB", "--local", "--json", "--command", sql],
    { encoding: "utf8" },
  );
  return JSON.parse(out)[0].results;
}

async function http(path, { method = "GET", cookie, form, json, token } = {}) {
  const headers = { origin: BASE };
  if (cookie) headers.cookie = cookie;
  if (token) headers.authorization = `Bearer ${token}`;
  let body;
  if (form) {
    headers["content-type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams(form);
  }
  if (json) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(json);
  }
  return fetch(`${BASE}${path}`, { method, headers, body, redirect: "manual" });
}

async function member(username, email) {
  const exists = d1(`SELECT id FROM users WHERE email = '${email}'`);
  if (!exists.length) {
    const r = await http("/register", {
      method: "POST",
      form: { username, email, password: PASSWORD, license: "on", "cf-turnstile-response": TS },
    });
    if (r.status !== 303) throw new Error(`register ${username}: ${r.status}`);
    const [mail] = d1(
      `SELECT body FROM email_outbox WHERE to_address = '${email}' ORDER BY created_at DESC LIMIT 1`,
    );
    const link = mail.body.match(/https?:\/\/\S+/)[0].replace("http://localhost:8787", BASE);
    const v = await fetch(link, { redirect: "manual" });
    if (v.status !== 302) throw new Error(`verify ${username}: ${v.status}`);
  }
  const login = await http("/login", { method: "POST", form: { email, password: PASSWORD } });
  if (login.status !== 303) throw new Error(`login ${username}: ${login.status}`);
  const cookie = login.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  const t = await http("/api/v1/me/tokens", {
    method: "POST",
    cookie,
    json: { name: "seed", expires_in_days: 30 },
  });
  const token = (await t.json()).data.token;
  return { username, email, cookie, token };
}

async function post(user, body) {
  const r = await http("/api/v1/posts", { method: "POST", token: user.token, json: body });
  if (r.status !== 201) throw new Error(`post: ${r.status} ${await r.text()}`);
  return (await r.json()).data;
}

const admin = await member("yonetici", "admin@duysun.local");
d1(`UPDATE users SET role = 'admin', trusted = 1, trust_mode = 'manual' WHERE email = 'admin@duysun.local'`);
const deniz = await member("deniz", "deniz@duysun.local");
const ece = await member("ece", "ece@duysun.local");
const yeni = await member("yeni_uye", "yeni@duysun.local");
d1(
  `UPDATE users SET trusted = 1, trust_mode = 'manual' WHERE email IN ('deniz@duysun.local', 'ece@duysun.local')`,
);

const q1 = await post(deniz, {
  type: "question",
  language: "tr",
  tags: ["cloudflare", "yazılım"],
  content:
    "Cloudflare Workers üzerinde D1 kullananlar var mı? Üretimde yedekleme ve geri yükleme deneyimleriniz nasıl?",
});
const r1 = await post(ece, {
  parent_id: q1.id,
  content:
    "Time Travel ile son 30 güne dakika hassasiyetinde dönebiliyorsunuz. Ayrıca düzenli export alıp R2'ye koyuyoruz: https://developers.cloudflare.com/d1/",
});
await post(admin, {
  parent_id: q1.id,
  content:
    "Staging ortamında restore provası yapmanızı öneririm; FTS5 tabloları export'ta sorun çıkarabiliyor.",
});
await http(`/api/v1/posts/${q1.id}/accepted-reply`, {
  method: "PUT",
  token: deniz.token,
  json: { reply_id: r1.id },
});
await http(`/api/v1/posts/${q1.id}/like`, { method: "PUT", token: ece.token });

await post(ece, {
  type: "announcement",
  language: "tr",
  tags: ["etkinlik", "istanbul"],
  content:
    "13 Aralık Cumartesi Kadıköy'de açık kaynak buluşması yapıyoruz. Katılım ücretsiz, kayıt gerekmiyor.",
});
await post(deniz, {
  type: "information",
  language: "tr",
  tags: ["erişilebilirlik"],
  content:
    "İpucu: form alanlarında placeholder metni label yerine geçmez. Ekran okuyucular için her alana görünür bir label ekleyin.",
});
await post(ece, {
  type: "question",
  language: "en",
  tags: ["hono"],
  content:
    "Is anyone using Hono JSX for server-side rendering in production? How do you handle forms without client-side JavaScript?",
  ai_assisted: true,
});
await post(yeni, {
  type: "question",
  language: "tr",
  tags: ["kvkk"],
  content: "Açık veri lisansıyla paylaşılan bir içerikte kişisel veri fark edersem ne yapmalıyım?",
});
await post(yeni, {
  type: "information",
  language: "tr",
  content: "Bu kayıt moderatör onayı bekleyen örnek bir kayıttır.",
});

console.log(`Seed tamam. Giriş bilgileri (şifre: ${PASSWORD}):
  admin@duysun.local  (yönetici)
  deniz@duysun.local, ece@duysun.local  (güvenilir üye)
  yeni@duysun.local  (yeni üye; kayıtları onay kuyruğunda)
${BASE}`);
