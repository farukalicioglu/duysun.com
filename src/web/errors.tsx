import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppEnv } from "../env";
import { Layout } from "./ui";

const TITLES: Partial<Record<number, string>> = {
  400: "Geçersiz istek",
  401: "Giriş gerekli",
  403: "Yetkin yok",
  404: "Bulunamadı",
  409: "Çakışma",
  429: "Çok fazla istek",
  500: "Bir sorun oluştu",
};

export function renderError(c: Context<AppEnv>, status: ContentfulStatusCode, message: string) {
  if (status === 401) {
    const back =
      c.req.method === "GET" ? c.req.path + (new URL(c.req.url).search || "") : c.req.header("referer");
    let next = "/";
    try {
      next = back ? new URL(back, c.env.BASE_URL).pathname : "/";
    } catch {}
    return c.redirect(`/login?next=${encodeURIComponent(next)}`, 303);
  }
  let viewer = null;
  try {
    viewer = c.get("viewer") ?? null;
  } catch {}
  return c.html(
    <Layout title={TITLES[status] ?? "Hata"} viewer={viewer} noindex>
      <h1>{TITLES[status] ?? "Hata"}</h1>
      <p>{message}</p>
      <p class="btn-row">
        <a class="btn" href="/">
          Akışa dön
        </a>
        {status === 403 && message.includes("rumuz") ? (
          <a class="btn btn--primary" href="/account/username">
            Rumuz seç
          </a>
        ) : null}
      </p>
    </Layout>,
    status,
  );
}
