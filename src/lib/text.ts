/** Text helpers: content normalisation, Turkish-aware folding, tags, URLs. */

export const CONTENT_MAX = 2000;
export const TAG_MAX_COUNT = 5;
export const TAG_MAX_LENGTH = 32;

/** NFC, normalised newlines, control characters removed, trimmed. */
export function normalizeContent(input: string): string {
  return (
    input
      .normalize("NFC")
      .replace(/\r\n?/g, "\n")
      // biome-ignore lint/suspicious/noControlCharactersInRegex: intentionally stripping control chars
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      .replace(/\n{4,}/g, "\n\n\n")
      .trim()
  );
}

export function charLength(s: string): number {
  return [...s].length;
}

/**
 * Folding for search keys: Turkish lower-case, ı/i merged, diacritics removed.
 * "Yazılım" -> "yazilim", "İSTANBUL" -> "istanbul", "Çağrı" -> "cagri".
 */
export function fold(input: string): string {
  return input
    .normalize("NFC")
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .normalize("NFC");
}

/**
 * Tag normalisation (kapsam §5): NFC, trim, Turkish lower-case, inner whitespace/underscores -> "-",
 * only letters, digits and "-". Returns null if nothing valid remains.
 */
export function normalizeTag(input: string): string | null {
  const t = input
    .normalize("NFC")
    .trim()
    .replace(/^#+/, "")
    .toLocaleLowerCase("tr")
    .replace(/[\s_]+/g, "-")
    .replace(/[^\p{L}\p{N}-]/gu, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "");
  if (!t) return null;
  return t;
}

export function tagSearchKey(tag: string): string {
  return fold(tag);
}

/** Parse "a, b c" or array into unique normalised tags (order kept). */
export function parseTags(input: string | string[] | undefined | null): string[] {
  if (!input) return [];
  const parts = Array.isArray(input) ? input : input.split(/[,\s]+/);
  const out: string[] = [];
  for (const p of parts) {
    const t = normalizeTag(p);
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

/** Validate an http(s) URL; returns normalised href or null. */
export function validHttpUrl(input: string): string | null {
  if (input.length > 2048) return null;
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (u.username || u.password) return null;
  if (!u.hostname.includes(".") && u.hostname !== "localhost") return null;
  return u.href;
}

const URL_RE = /https?:\/\/[^\s<>"'`]+/g;
const TRAILING = /[.,;:!?)\]}'"»]$/;

export type Segment = { kind: "text"; text: string } | { kind: "link"; text: string; href: string };

/** Split plain text into text and link segments (rendering escapes text). */
export function linkify(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    let raw = m[0];
    // trim trailing punctuation; keep ")" only while it balances an "(" inside the URL
    for (;;) {
      const last = raw.at(-1) ?? "";
      if (last === ")" && raw.split("(").length > raw.split(")").length - 1) break;
      if (!TRAILING.test(last)) break;
      raw = raw.slice(0, -1);
    }
    const start = m.index ?? 0;
    const href = validHttpUrl(raw);
    if (!href) continue;
    if (start > last) out.push({ kind: "text", text: text.slice(last, start) });
    out.push({ kind: "link", text: raw, href });
    last = start + raw.length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

export function countLinks(text: string): number {
  return linkify(text).filter((s) => s.kind === "link").length;
}

/** Canonical BCP 47 tag or null. */
export function canonicalLanguage(input: string): string | null {
  const v = input.trim();
  if (!v || v.length > 35 || !/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{1,8})*$/.test(v)) return null;
  try {
    return Intl.getCanonicalLocales(v)[0] ?? null;
  } catch {
    return null;
  }
}

/** Search query -> FTS5 MATCH expression with prefix terms; null when empty. */
export function ftsQuery(q: string): string | null {
  const terms = fold(q)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length > 0)
    .slice(0, 8);
  if (terms.length === 0) return null;
  return terms.map((t) => `"${t}"*`).join(" ");
}

/** First line(s) of content used as a heading in lists. */
export function excerpt(content: string, max = 160): string {
  const flat = content.replace(/\s+/g, " ").trim();
  const chars = [...flat];
  return chars.length > max
    ? `${chars
        .slice(0, max - 1)
        .join("")
        .trimEnd()}…`
    : flat;
}

export const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "api",
  "duysun",
  "root",
  "system",
  "support",
  "destek",
  "moderator",
  "moderatör",
  "mod",
  "help",
  "yardim",
  "account",
  "hesap",
  "login",
  "logout",
  "register",
  "new",
  "search",
  "docs",
  "feed",
  "static",
  "assets",
  "null",
  "undefined",
  "anonymous",
  "anonim",
  "silinmis",
  "deleted",
  "me",
  "www",
  "mail",
  "noreply",
  "security",
  "guvenlik",
  "staff",
  "team",
  "official",
  "resmi",
]);

export const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

export function validateUsername(input: string): { ok: true; value: string } | { ok: false; error: string } {
  const v = input.trim().toLowerCase();
  if (!USERNAME_RE.test(v)) {
    return { ok: false, error: "Rumuz 3–30 karakter olmalı; yalnız a–z, 0–9 ve alt çizgi kullanılabilir." };
  }
  if (RESERVED_USERNAMES.has(v) || /^_|_$/.test(v)) return { ok: false, error: "Bu rumuz kullanılamaz." };
  return { ok: true, value: v };
}
