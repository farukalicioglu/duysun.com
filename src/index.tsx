import { Hono } from "hono";
import { admin } from "./admin/routes";
import { api } from "./api/v1";
import { createAuth } from "./auth/auth";
import { csrfGuard, loadViewer } from "./auth/viewer";
import type { AppEnv } from "./env";
import { feeds } from "./feeds";
import { AppError, errorBody } from "./lib/errors";
import { randomString } from "./lib/ids";
import { log, redactPath } from "./lib/log";
import { renderError } from "./web/errors";
import { web } from "./web/routes";

const app = new Hono<AppEnv>();

const CSP = [
  "default-src 'self'",
  "script-src 'self' https://challenges.cloudflare.com",
  "frame-src https://challenges.cloudflare.com",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "form-action 'self' https://accounts.google.com",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "object-src 'none'",
].join("; ");

app.use("*", async (c, next) => {
  const started = Date.now();
  const requestId = c.req.header("cf-ray") ?? randomString(12);
  c.set("requestId", requestId);
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("X-Frame-Options", "DENY");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (!c.res.headers.get("Content-Security-Policy")) c.header("Content-Security-Policy", CSP);
  if (c.env.BASE_URL.startsWith("https://"))
    c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  if (c.env.ENVIRONMENT !== "test") {
    log("info", "request", {
      id: requestId,
      method: c.req.method,
      path: redactPath(new URL(c.req.url)),
      status: c.res.status,
      ms: Date.now() - started,
    });
  }
});

app.onError((err, c) => {
  const isApi = c.req.path.startsWith("/api/");
  if (err instanceof AppError) {
    if (isApi) return c.json(errorBody(err), err.status);
    return renderError(c, err.status, err.message);
  }
  log("error", "unhandled", {
    id: c.get("requestId"),
    path: redactPath(new URL(c.req.url)),
    message: String(err),
  });
  const e = new AppError(500, "internal_error", "Beklenmeyen bir hata oluştu.");
  if (isApi) return c.json(errorBody(e), 500);
  return renderError(c, 500, e.message);
});

app.get("/health", async (c) => {
  const db = await c.env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();
  return c.json({ ok: db?.ok === 1, env: c.env.ENVIRONMENT }, 200, { "Cache-Control": "no-store" });
});

// Better Auth: only the GET endpoints that browsers reach through links/redirects are exposed.
// Everything else (sign-up, sign-in, ...) goes through our own handlers that add Turnstile, rate limits
// and validation, calling auth.api.* on the server.
const AUTH_GET = /^\/api\/auth\/(verify-email|reset-password\/[^/]+|callback\/google)$/;
app.on(["GET", "POST"], "/api/auth/*", (c) => {
  if (!(c.req.method === "GET" && AUTH_GET.test(c.req.path))) {
    throw new AppError(404, "not_found", "Bulunamadı.");
  }
  return createAuth(c.env).handler(c.req.raw);
});

app.use("*", loadViewer);
app.use("*", csrfGuard);

app.route("/api/v1", api);
app.route("/", feeds);
app.route("/admin", admin);
app.route("/", web);

export default app;
