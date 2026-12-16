import { rateLimited } from "../lib/errors";

export interface Limit {
  /** max requests per window */
  max: number;
  /** window length in seconds */
  window: number;
}

export const LIMITS = {
  register: { max: 5, window: 3600 },
  login: { max: 10, window: 600 },
  passwordReset: { max: 5, window: 3600 },
  postUntrusted: { max: 10, window: 3600 },
  postTrusted: { max: 60, window: 3600 },
  postIp: { max: 60, window: 3600 },
  like: { max: 300, window: 3600 },
  report: { max: 20, window: 86400 },
  token: { max: 10, window: 3600 },
  api: { max: 600, window: 600 },
} satisfies Record<string, Limit>;

/** Fixed-window counter in D1. Throws 429 when the limit is exceeded. */
export async function hit(db: D1Database, key: string, limit: Limit): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - (now % limit.window);
  const row = await db
    .prepare(
      "INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1) ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1 RETURNING count",
    )
    .bind(key, windowStart)
    .first<{ count: number }>();
  if ((row?.count ?? 0) > limit.max) throw rateLimited();
  // opportunistic cleanup of old windows (cheap, indexed by PK prefix scan avoided: small table)
  if (Math.random() < 0.01) {
    await db
      .prepare("DELETE FROM rate_limits WHERE window_start < ?")
      .bind(now - 2 * 86400)
      .run();
  }
}

export function clientIp(headers: Headers): string {
  return headers.get("cf-connecting-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}
