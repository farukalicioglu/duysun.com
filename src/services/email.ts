import type { Bindings } from "../env";
import { newId, nowIso } from "../lib/ids";
import { log } from "../lib/log";

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

/**
 * Sends a transactional email through Resend. Without RESEND_API_KEY (local/test) the message is stored
 * in email_outbox and visible at /dev/mail in development.
 */
export async function sendEmail(env: Bindings, mail: Mail): Promise<void> {
  if (!env.RESEND_API_KEY) {
    if (env.ENVIRONMENT === "production" || env.ENVIRONMENT === "staging") {
      log("error", "email_provider_missing", { subject: mail.subject });
      throw new Error("Email provider is not configured");
    }
    await env.DB.prepare(
      "INSERT INTO email_outbox (id, to_address, subject, body, created_at) VALUES (?, ?, ?, ?, ?)",
    )
      .bind(newId("m"), mail.to, mail.subject, mail.text, nowIso())
      .run();
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [mail.to], subject: mail.subject, text: mail.text }),
  });
  if (!res.ok) {
    log("error", "email_send_failed", { status: res.status, subject: mail.subject });
    throw new Error(`Email send failed: ${res.status}`);
  }
}

export const mailTemplates = {
  verify: (url: string): Omit<Mail, "to"> => ({
    subject: "Duysun — e-posta adresini doğrula",
    text: `Merhaba,\n\nDuysun hesabını etkinleştirmek için aşağıdaki bağlantıyı aç:\n\n${url}\n\nBağlantı 1 saat geçerlidir. Bu isteği sen yapmadıysan bu e-postayı yok sayabilirsin.\n\nDuysun`,
  }),
  reset: (url: string): Omit<Mail, "to"> => ({
    subject: "Duysun — şifre sıfırlama",
    text: `Merhaba,\n\nŞifreni sıfırlamak için aşağıdaki bağlantıyı aç:\n\n${url}\n\nBağlantı 1 saat geçerlidir. Bu isteği sen yapmadıysan bu e-postayı yok sayabilirsin; şifren değişmez.\n\nDuysun`,
  }),
};
