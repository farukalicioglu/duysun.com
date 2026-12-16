import type { Bindings } from "../env";

/** Verifies a Turnstile token. Disabled when no secret is configured (tests). */
export async function verifyTurnstile(
  env: Bindings,
  token: string | undefined,
  ip: string,
): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY) return env.ENVIRONMENT !== "production" && env.ENVIRONMENT !== "staging";
  if (!token) return false;
  const body = new FormData();
  body.append("secret", env.TURNSTILE_SECRET_KEY);
  body.append("response", token);
  if (ip !== "local") body.append("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
    });
    const data = (await res.json()) as { success: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

export function turnstileEnabled(env: Bindings): boolean {
  return Boolean(env.TURNSTILE_SECRET_KEY);
}
