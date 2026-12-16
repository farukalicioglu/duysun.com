/** Structured logs. Never pass emails, tokens, passwords or IPs in fields. */
export function log(level: "info" | "warn" | "error", event: string, fields: Record<string, unknown> = {}) {
  const line = JSON.stringify({ level, event, ...fields, ts: new Date().toISOString() });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

/** Remove secrets from a path before logging (reset tokens, verification tokens). */
export function redactPath(url: URL): string {
  let p = url.pathname.replace(/(\/reset-password\/)[^/]+/, "$1[redacted]");
  if (url.search) {
    const params = new URLSearchParams(url.search);
    for (const k of [...params.keys()]) {
      if (/token|code|state|key|secret/i.test(k)) params.set(k, "[redacted]");
    }
    const s = params.toString();
    if (s) p += `?${s}`;
  }
  return p;
}
