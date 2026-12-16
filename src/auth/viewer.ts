import type { Context, MiddlewareHandler } from "hono";
import type { AppEnv, Role, Scope, Viewer } from "../env";
import { AppError, forbidden, unauthorized } from "../lib/errors";
import { resolveToken } from "../services/tokens";
import { getUserRow, toCurrentUser } from "../services/users";
import { createAuth } from "./auth";

const SESSION_COOKIE_RE = /(?:^|;\s*)(?:__Secure-)?duysun\.session_token=/;

/** Resolves the viewer from a bearer token or the session cookie. Never throws for anonymous requests. */
export const loadViewer: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set("viewer", null);
  const authz = c.req.header("authorization");
  if (authz) {
    const m = authz.match(/^Bearer\s+(\S+)$/i);
    const resolved = m ? await resolveToken(c.env.DB, m[1]!) : null;
    if (!resolved)
      throw new AppError(401, "unauthorized", "Geçersiz, süresi dolmuş veya iptal edilmiş token.");
    const row = await getUserRow(c.env.DB, resolved.userId);
    if (!row || row.status !== "active") throw new AppError(401, "unauthorized", "Hesap etkin değil.");
    c.set("viewer", { user: toCurrentUser(row), via: "token", scopes: resolved.scopes });
    return next();
  }
  const cookie = c.req.header("cookie");
  if (cookie && SESSION_COOKIE_RE.test(cookie)) {
    const auth = createAuth(c.env);
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (session) {
      const row = await getUserRow(c.env.DB, session.user.id);
      if (row && row.status === "active") {
        c.set("viewer", {
          user: toCurrentUser(row),
          via: "session",
          scopes: ["read", "write"],
          sessionCreatedAt: new Date(session.session.createdAt).toISOString(),
        });
      }
    }
  }
  return next();
};

/**
 * CSRF protection for cookie-authenticated unsafe requests: the request must be same-origin
 * (Origin header, or Sec-Fetch-Site when Origin is absent). Bearer-token requests are exempt.
 */
export const csrfGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  const m = c.req.method;
  if (m === "GET" || m === "HEAD" || m === "OPTIONS") return next();
  if (c.req.header("authorization")) return next();
  const allowed = new Set([new URL(c.req.url).origin, new URL(c.env.BASE_URL).origin]);
  const origin = c.req.header("origin");
  if (origin) {
    if (!allowed.has(origin)) throw forbidden("Geçersiz istek kaynağı (CSRF).");
  } else {
    const site = c.req.header("sec-fetch-site");
    if (site !== "same-origin" && site !== "none") throw forbidden("Geçersiz istek kaynağı (CSRF).");
  }
  return next();
};

export function requireViewer(
  c: Context<AppEnv>,
  opts: { scope?: Scope; needUsername?: boolean } = {},
): Viewer {
  const v = c.get("viewer");
  if (!v) throw unauthorized();
  if (opts.scope && !v.scopes.includes(opts.scope))
    throw forbidden(`Bu işlem "${opts.scope}" kapsamı gerektirir.`);
  if (opts.needUsername && !v.user.username) {
    throw new AppError(403, "username_required", "Önce bir rumuz belirlemelisin (/account/username).");
  }
  return v;
}

export function requireRole(c: Context<AppEnv>, roles: Role[]): Viewer {
  const v = requireViewer(c);
  if (v.via !== "session") throw forbidden("Yönetim işlemleri API token'ı ile yapılamaz.");
  if (!roles.includes(v.user.role)) throw forbidden();
  return v;
}

export const isStaff = (v: Viewer | null) =>
  Boolean(v && (v.user.role === "moderator" || v.user.role === "admin"));
