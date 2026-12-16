const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz"; // Crockford-like base32, lowercase

export function randomString(length: number, alphabet = ALPHABET): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

/** Opaque, permanent ids such as p_01k2..., u_... */
export function newId(prefix: string): string {
  // time-ordered prefix (ms, base32) + randomness keeps ids roughly sortable but opaque enough
  const t = Date.now().toString(32).padStart(10, "0");
  return `${prefix}_${t}${randomString(10)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const TOKEN_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
export function newApiToken(): string {
  return `dsy_${randomString(40, TOKEN_ALPHABET)}`;
}
