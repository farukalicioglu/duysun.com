import { env, SELF } from "cloudflare:test";
import { createAuth } from "../src/auth/auth";
import type { Role, Scope } from "../src/env";
import { createToken } from "../src/services/tokens";

export const BASE = "http://localhost:8787";
let seq = 0;

export interface TestUser {
  id: string;
  username: string;
  email: string;
  password: string;
  cookie: string;
  token: string;
}

export async function req(
  path: string,
  init: RequestInit & { cookie?: string; token?: string; json?: unknown } = {},
) {
  const headers = new Headers(init.headers);
  const method = (init.method ?? "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD" && !headers.has("origin")) headers.set("origin", BASE);
  if (init.cookie) headers.set("cookie", init.cookie);
  if (init.token) headers.set("authorization", `Bearer ${init.token}`);
  let body = init.body;
  if (init.json !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(init.json);
  }
  return SELF.fetch(`${BASE}${path}`, { ...init, method, headers, body, redirect: "manual" });
}

export function form(data: Record<string, string>): {
  body: URLSearchParams;
  headers: Record<string, string>;
} {
  return {
    body: new URLSearchParams(data),
    headers: { "content-type": "application/x-www-form-urlencoded" },
  };
}

export function cookieFrom(res: Response): string {
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .filter((c) => !c!.endsWith("="))
    .join("; ");
}

/** Creates a verified member with a session cookie and an API token. */
export async function createUser(
  opts: { username?: string; role?: Role; trusted?: boolean; scopes?: Scope[]; noUsername?: boolean } = {},
): Promise<TestUser> {
  seq += 1;
  const username = opts.username ?? `user${seq}_${Math.random().toString(36).slice(2, 7)}`;
  const email = `${username}@example.com`;
  const password = "correct-horse-battery";
  const auth = createAuth(env);
  await auth.api.signUpEmail({
    body: {
      email,
      password,
      name: "",
      username: opts.noUsername ? undefined : username,
      licenseAcceptedAt: new Date().toISOString(),
    } as never,
  });
  const row = await env.DB.prepare("SELECT id FROM users WHERE email = ?")
    .bind(email)
    .first<{ id: string }>();
  await env.DB.prepare("UPDATE users SET email_verified = 1, role = ?, trusted = ? WHERE id = ?")
    .bind(opts.role ?? "member", opts.trusted ? 1 : 0, row!.id)
    .run();
  const res = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
  const cookie = cookieFrom(res);
  const { token } = await createToken(env.DB, row!.id, "test", opts.scopes ?? ["read", "write"], 30);
  return { id: row!.id, username, email, password, cookie, token };
}

export async function json<T = any>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

/** Create a post via API and return the parsed body.data */
export async function post(user: TestUser, body: Record<string, unknown>) {
  const res = await req("/api/v1/posts", { method: "POST", token: user.token, json: body });
  if (res.status !== 201) throw new Error(`post failed ${res.status}: ${await res.text()}`);
  return (await json(res)).data as { id: string; status: string; [k: string]: unknown };
}

export async function moderate(mod: TestUser, postId: string, action: string, reason = "gerekçe") {
  return req(`/admin/posts/${postId}/${action}`, {
    method: "POST",
    cookie: mod.cookie,
    ...form({ reason, back: "/admin/queue" }),
  });
}
