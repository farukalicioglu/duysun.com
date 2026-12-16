# Duysun — çalıştırma kılavuzu (runbook)

Sürüm: 1 Aralık 2026 · Durum: staging/production henüz kurulmadı; bu adımlar ilk kurulumda doğrulanacak.

## 1. İlk kurulum (ortam başına bir kez)

Ön koşullar: Cloudflare hesabı, duysun.com zonu Cloudflare'de, **Workers Paid** planı (Better Auth şifre özeti (scrypt) Workers Free'nin 10 ms CPU sınırını aşar), Resend hesabı, Google Cloud OAuth istemcisi.

```sh
npx wrangler login
npx wrangler d1 create duysun-staging        # çıkan database_id → wrangler.jsonc env.staging
npx wrangler d1 create duysun-production     # → env.production
```

Turnstile: Cloudflare panelinde her ortam için bir widget oluştur; site key → `wrangler.jsonc` `TURNSTILE_SITE_KEY`, secret → aşağıda.

Secrets (her ortam için ayrı değerler; production ve staging asla aynı değeri paylaşmaz):

```sh
for E in staging production; do
  npx wrangler secret put BETTER_AUTH_SECRET --env $E      # openssl rand -base64 48
  npx wrangler secret put RESEND_API_KEY --env $E
  npx wrangler secret put TURNSTILE_SECRET_KEY --env $E
  npx wrangler secret put GOOGLE_CLIENT_ID --env $E
  npx wrangler secret put GOOGLE_CLIENT_SECRET --env $E
done
```

Google OAuth yönlendirme adresleri: `https://staging.duysun.com/api/auth/callback/google`, `https://duysun.com/api/auth/callback/google`.

Resend: `duysun.com` (ve staging için `staging.duysun.com`) gönderen alan adını doğrula; SPF, DKIM, DMARC kayıtlarını DNS'e ekle.

Cloudflare Access (önerilen ek koruma): `duysun.com/admin*` yoluna e-posta tabanlı Access politikası.

GitHub: depo ayarlarında `staging` ve `production` environment'ları; `CLOUDFLARE_API_TOKEN` (Workers + D1 düzenleme yetkili) ve `CLOUDFLARE_ACCOUNT_ID` secret'ları. Production environment'a onaylayıcı (required reviewer) ekle.

## 2. Dağıtım

1. `main` dalında CI yeşil olmalı (lint, typecheck, test).
2. GitHub Actions → CI → *Run workflow* → `deploy: staging`. İş akışı migration'ları uygular, deploy eder ve `/health` ile duman testi yapar.
3. Staging'de kontrol listesi (§5).
4. Aynı commit için `deploy: production`.

Elle: `npm run db:migrate:staging && npm run deploy:staging` (production için `:production`).

İlk yönetici: siteye normal kayıt ol, e-postayı doğrula, sonra `npm run set-role -- e-posta@adres admin --env production`.

## 3. Geri alma (rollback)

- Kod: `npx wrangler deployments list --env production` → `npx wrangler rollback <version-id> --env production`.
- Migration'lar ileri yönlüdür. Geri alınacak bir şema değişikliği yeni bir migration ile yapılır; yıkıcı değişiklikten önce §4'teki gibi zaman damgası not edilir.

## 4. D1 yedekleme ve geri yükleme

- **Time Travel** (D1'de varsayılan açık): son 30 gün içinde herhangi bir dakikaya dönülebilir.
  ```sh
  npx wrangler d1 time-travel info DB --env production                   # mevcut bookmark
  npx wrangler d1 time-travel restore DB --env production --timestamp=2026-12-01T12:00:00Z
  ```
- **Dışa aktarma** (ek, uzun süreli yedek): `npx wrangler d1 export DB --remote --env production --output=yedek.sql`.
  Not: D1 export sanal tabloları (FTS5 `posts_fts`) desteklemeyebilir. Bu durumda export öncesi değil, geri yükleme sonrası arama dizini yeniden kurulur:
  ```sql
  DELETE FROM posts_fts;
  -- uygulama tarafında yeniden dizinleme betiği (Faz 7'de staging'de doğrulanacak)
  ```
- **Prova (Faz 7 kabul kriteri):** staging'de örnek veri oluştur → zaman damgası al → veriyi değiştir → Time Travel ile geri dön → kayıt sayıları ve arama sonuçlarını doğrula. Sonucu progress.md'ye yaz.

## 5. Staging kontrol listesi

- [ ] `/health` → `{"ok":true,"env":"staging"}`
- [ ] Kayıt → doğrulama e-postası gerçekten geliyor (Resend) → giriş
- [ ] Google ile giriş, rumuz seçimi; hesap sayfasından Google bağlama
- [ ] Yeni üye yayını onay kuyruğunda; moderatör onayı sonrası akışta ve `/feed.json`'da
- [ ] Rapor → yönetimde görünür → gizleme; yazar bildirimi
- [ ] Token oluşturma → `curl` ile yayın → iptal sonrası 401
- [ ] Geri çekilen kayıt HTML/JSON/arama/RSS'te metin sızdırmıyor
- [ ] Turnstile kayıt formunda görünüyor ve çalışıyor
- [ ] Mobil (gerçek cihaz) ve klavye ile gezinme
- [ ] Workers Observability'de hata yok; loglarda e-posta/token yok

## 6. Olay müdahalesi

- Spam dalgası: yönetimden hesapları askıya al (oturum ve token'lar otomatik iptal). Gerekirse `TRUST_THRESHOLD` değerini yükseltip deploy et; WAF'ta oran sınırı kuralı ekle.
- Sızan token: kullanıcı veya moderatör iptal eder (`Kullanıcılar → Token'ları iptal et`).
- `BETTER_AUTH_SECRET` sızıntısı: secret'ı değiştir ve deploy et; tüm oturumlar geçersiz olur.
