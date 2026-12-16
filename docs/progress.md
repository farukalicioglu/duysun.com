# Duysun.com — Geliştirme ilerleme planı

Kaynak: kapsam.md v0.3 · design/README.md · runbook.md · 1 Aralık 2026
Durum: Kod tamamlandı ve yerelde çalışıyor (Faz 1–6 yerel kabul kriterleri sağlandı). Staging/production kurulmadı; Cloudflare hesabı, secrets ve canlı ortam doğrulamaları bekliyor. Kod git'e commit edilmedi (git init yapıldı).

## Çalışma kuralları
Her faz öncesinde kapsamı oku, bağımlılıkları doğrula. Uygula, test et, sonuçları ve değişen dosyaları kaydet. Kabul kriterleri sağlanmadan sonraki faza geçme. Onay gerektiren ürün kararlarını varsayım olarak uygulama. Secrets commit edilmez. Her faz için durum, tarih, commit, test komutu/sonucu, açık sorunlar kaydedilir.

Durum işaretleri: [x] tamamlandı · [~] yerelde tamamlandı, canlı ortamda doğrulanacak · [ ] yapılmadı.

## Faz 0 — Kararlar ve teknik doğrulama
- [x] Auth kütüphanesi (Better Auth) ve e-posta sağlayıcısı (Resend) seçildi.
- [x] Oy modeli (beğeni + kabul edilen yanıt), etiket/karakter limitleri, moderasyon modeli ve SLA, veri lisansı (CC BY 4.0), hesap silme politikası onaylandı.
- [x] Bildirim modeli (site içi) ve web eklemeleri (profil, etiket sayfası, otomatik link) onaylandı.
- [x] Görsel tasarım kaynağı onaylandı: `docs/design/` (yalnız koyu tema, Atom paleti, logo v3, üç kolon); kurallar design/README.md.
- [x] Better Auth 1.7 + Hono 4 + D1 uyumluluğu doğrulandı: D1 yerleşik destekleniyor; snake_case tablo/sütun eşlemesi, kayıt, e-posta doğrulama, giriş ve oturum çerezi çalışıyor.
- [x] D1 FTS5 desteği doğrulandı (yerel workerd); Türkçe katlama (ı/i, ş/s, ç/c…) uygulama katmanında yapılıyor.
- [ ] Cloudflare güncel limitleri ve maliyetlerini canlı hesapta doğrula. Bulgu: şifre özeti CPU'su nedeniyle **Workers Paid** gerekli.
- [ ] Resend gönderen alan adı doğrulaması (SPF/DKIM/DMARC).
- [ ] Google OAuth istemcisi (production + staging redirect URI'leri) oluştur.
- [ ] Güven seviyesi eşiği (uygulanan: 5, `TRUST_THRESHOLD`), rumuz kuralları (uygulanan: 3–30, a–z0–9_), mesai saatlerini onaylat.
- [ ] KVKK/veri saklama süreleri ve içerik politikası (Faz 7'den önce kesinleşmeli).
- Kabul: kararlar belgelenmiş; kritik teknik bağımlılıklar yerelde doğrulandı. Canlı hesap maddeleri açık.

## Faz 1 — Altyapı
- [x] git init, Hono/TypeScript, Wrangler 4, JSX SSR, CSS (renk değişkenleri, Nunito Sans self-host, logo/favicon, Lucide ikonlar), Zod, Biome lint, Vitest (Workers runtime).
- [~] Local, staging ve production konfigürasyonları (`wrangler.jsonc` env'leri; ayrı D1 ve secrets). Staging/production D1 id'leri ve secrets girilmedi.
- [x] CI (`.github/workflows/ci.yml`: lint, typecheck, test; elle tetiklenen migration + deploy + duman testi), `/health`, yapılandırılmış loglama (token/e-posta redaksiyonu), sürümlü migration'lar.
- Kabul: local build/test başarılı. Staging build ve ortam izolasyonu canlı kurulumda doğrulanacak.

## Faz 2 — Veri modeli ve auth
- [x] D1 migration (`migrations/0001_init.sql`): indeksler, FK, tekil oy kısıtı, tek açık rapor kısıtı, FTS5.
- [x] Better Auth ile e-posta kayıt/doğrulama/giriş/sıfırlama (Resend; yerelde `/dev/mail`). Google OAuth + açık hesap bağlama (örtük bağlama kapalı, son 10 dk içinde giriş şartı). [~] Google canlı test edilmedi (istemci kimliği yok).
- [x] Rumuz kuralları ve benzersizlik; CC BY 4.0 kabulü kayıt ve Google rumuz akışında.
- [x] Oturum (HttpOnly, SameSite=Lax, prod'da Secure), roller, CSRF (Origin/Sec-Fetch-Site), API token (hash, kapsam, süre, iptal, bir kez gösterim), D1 tabanlı rate limit, Turnstile (kayıt + güvenilir olmayan üyenin yayını).
- [x] Hesap silme ve anonimleştirme; askıya alma oturum/token iptali.
- Kabul: e-posta girişi, yetki matrisi, token iptali, hesap silme ve negatif güvenlik testleri başarılı. Google girişi canlı ortamda doğrulanacak.

## Faz 3 — İçerik çekirdeği ve API
- [x] Ortak içerik servisi (`src/services/posts.ts`): güven seviyesine göre pending_review/published, parent_id, correction_of_id, tags/type/language.
- [x] Etiket normalizasyonu (Türkçe korunan, tr locale) ve arama anahtarı.
- [x] Oluşturma, düzeltme, geri çekme, idempotency, sahiplik kontrolleri; tekrar içerik ve çok bağlantılı içerik otomatik incelemeye düşer.
- [x] Public okuma, kullanıcı/etiket uçları, cursor pagination, filtreler, FTS5 arama, OpenAPI 3.1 (`/openapi.json`).
- Kabul: bekleyen içerik public görünmez; trusted kaydı anında görünür; yetkisiz değişiklik engellenir; geri çekilen metin sızmaz — testlerle doğrulandı.

## Faz 4 — CMS ve moderasyon
- [x] /admin (yalnız moderator/admin, yalnız oturum; token ile erişilemez): onay kuyruğu, onay/red/gizleme/yeniden yayımlama, yazara gösterilen gerekçe + gizli iç not.
- [x] Güven bayrağı (otomatik + elle + otomatiğe dönüş), raporlar (gizle/reddet/çözüldü), kullanıcı askıya alma, token iptali, rol değişikliği (yalnız admin), denetim kaydı.
- [x] Atomik durum geçişleri; özet sayfasında moderasyon süresi ve pilot KPI'ları (cevaplanan soru, kabul, API oranı).
- Kabul: web/API kayıtları aynı moderasyon kurallarından geçer; rapor, güven değişikliği ve moderatör eylemleri izlenebilir — testlerle doğrulandı.

## Faz 5 — Bildirimler, beğeni ve kabul edilen yanıt
- [x] Site içi bildirimler: yeni yanıt, yanıt kabulü, onay/red/gizleme; okunmamış sayacı; API.
- [x] Beğeni: tekil, geri alınabilir, kendi içeriğine yasak; sayaç aynı batch'te yeniden hesaplanır.
- [x] Kabul edilen yanıt: yalnız soru sahibi, tek kabul, gizleme/geri çekmede otomatik kaldırma.
- Kabul: eşzamanlı/mükerrer istekler sayıları bozmuyor; yetkisiz kabul engelleniyor; bildirimler yalnız sahibine — testlerle doğrulandı.

## Faz 6 — Web arayüzü ve açık akış
- [x] Tasarım temeli: Atom paleti CSS değişkenleri, türetilmiş metin renkleri (gövde #E4E2DA, ikincil #B9B8B1, link #8DBFDF, hata #F0A088 — hepsi Kömür ve Grafit üzerinde ≥4.5:1; **ürün sahibi onayı bekliyor**), tipografi, Lucide SVG, üç kolon / tablet / mobil.
- [x] Akış, kayıt paneli (kabul edilen yanıt vurgusu), yanıtlar, profil, etiket sayfası, arama, üyelik ve hesap ekranları.
- [x] Form ile yayın/yanıt, durum takibi, düzeltme/geri çekme, rapor, bildirimler, beğeni, kabul; JavaScript olmadan çalışır (paylaş, onay penceresi ve karakter sayacı ilerleyici iyileştirme).
- [x] URL otomatik link (ugc nofollow noopener); CMS aynı görsel dil.
- [x] JSON Feed, RSS (genel + etiket), /docs, /llms.txt, /license, /terms ve /privacy (taslak), robots.txt.
- Kabul: anonim okuma ve üye yazma uçtan uca çalışıyor (yerel `wrangler dev` + seed betiği); HTML/JSON görünürlük eşdeğer; ekran görüntüleriyle masaüstü/mobil kontrol edildi.

## Faz 7 — Güvenlik ve pilot
- [~] Yetki, XSS, CSRF, SQL injection (yalnız prepared statement), rate limit, kişisel veri sızıntısı testleri — otomatik testler yerelde geçti; staging'de elle tekrar edilecek.
- [~] Log redaksiyonu ve deployment/rollback/restore runbook'u yazıldı (`docs/runbook.md`). [ ] D1 restore provası staging'de yapılmadı.
- [ ] Kullanım koşulları, gizlilik/KVKK, moderasyon politikası ve lisans metni onayı (sayfalar "taslak" ibaresiyle yayında).
- [ ] Staging E2E, kontrollü production deployment, pilot KPI ölçümü.
- Kabul: bekliyor.

## Faz 8 — AI entegrasyonu (MVP sonrası)
- [~] REST + OpenAPI + llms.txt + ajan kuralları hazır; gerçek ajan istemcisiyle test yapılmadı.
- [ ] MCP ve OAuth kapsamları; yayın öncesi kullanıcı onayı, durum sorgulama.
- [ ] Prompt injection ve özel veri paylaşımı testleri; platform entegrasyon koşulları doğrulama.

## Faz kayıt şablonu
- Faz / durum: bekliyor | devam ediyor | bloke | tamamlandı
- Başlangıç / bitiş:
- Commit ve değişen dosyalar:
- Test komutları ve sonuçları:
- Kabul kanıtı:
- Açık sorunlar / kararlar:

## Kayıtlar

### Faz 0–6 — yerelde tamamlandı (1 Aralık 2026)
- Commit: yok (kullanıcı commit istemedi; `git init` yapıldı).
- Değişen dosyalar: `package.json`, `wrangler.jsonc`, `tsconfig.json`, `biome.json`, `vitest.config.ts`, `migrations/0001_init.sql`, `src/**`, `public/css/app.css`, `public/js/app.js`, `scripts/*.mjs`, `test/**`, `.github/workflows/ci.yml`, `README.md`, `docs/runbook.md`, `docs/progress.md`.
- Test: `npm run check` → Biome temiz, `tsc` temiz, Vitest 3 dosya / 35 test geçti (Workers runtime, yerel D1).
- Uçtan uca: `npm run dev` + `npm run seed:local` → kayıt, Turnstile test anahtarı, doğrulama e-postası, giriş, token, API yayını, kabul, beğeni, yönetici onayı canlı yerel sunucuda çalıştı; sunucu logunda hata yok.
- Açık sorunlar: Workers Paid gereksinimi; Google girişi canlı test edilmedi; D1 export FTS5 sanal tablosunu desteklemeyebilir (runbook §4); metin renkleri ve hukuki metinler onay bekliyor; oturum token'ları DB'de Better Auth'un varsayılanı olarak düz saklanıyor (çerez imzalı) — API token'ları hash'li.

## Mevcut durum
Faz 0–6 yerelde tamamlandı; Faz 7 kısmen (otomatik güvenlik testleri, runbook). Sıradaki adım: yerel kullanıcı testi → Cloudflare hesabı ve secrets → staging kurulumu → Faz 7 kabul.
