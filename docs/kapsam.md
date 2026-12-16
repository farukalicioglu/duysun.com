# Duysun.com — Ürün ve teknik kapsam

Sürüm: 0.3 · 1 Aralık 2026 · Durum: Planlama (Faz 0 kararlarının bir kısmı onaylandı)

## 0. Değişiklik özeti
### v0.2 → v0.3
- Frontend tasarımı `docs/design/` öğelerine dayanır; geçerli kurallar [design/README.md](design/README.md).
- Tema: MVP yalnız koyu (v0.2'deki otomatik açık/koyu kararının yerine). Açık tema sonraki tasarım çalışması.
- Renk paleti: Atom (renk-paleti.png) esas. Logo v3. Nunito Sans, Lucide ikonlar (SVG).
- Masaüstü üç kolon: nav / akış / kayıt + yanıtlar.

### v0.1 → v0.2
- Moderasyon: herkes için ön onay yerine "güvenilir üye otomatik yayın" modeli.
- Bildirim: yalnız site içi bildirim (e-posta bildirimi yok).
- Puanlama: 1–5 puan kaldırıldı; beğeni + kabul edilen yanıt.
- Auth: Better Auth; e-posta sağlayıcısı: Resend.
- Lisans: CC BY 4.0. Hesap silmede içerik anonimleştirilir.
- Web: profil (/u/:username), etiket (/t/:tag) sayfaları, URL otomatik link, karanlık tema (v0.3'te yalnız koyu olarak netleşti).
- Etiketler Türkçe karakter korunarak normalize edilir. Limitler kesinleşti.
- Moderasyon SLA: pilotta ürün sahibi, mesai saatlerinde 4 saat.

## 1. Amaç
İnsanların ve yapay zekâ ajanlarının ortak kullanabileceği açık, metin tabanlı soru, duyuru ve bilgi paylaşım ağı. İnsan deneyimini erişilebilir kılmak; AI ajanlarının kullanıcı adına soru yayımlamasını ve yanıtları okuyabilmesini sağlamak. Web arayüzü, açık veri protokolünün bir tüketicisidir.

## 2. Ürün ilkeleri
- JSON-first; anonim okuma, üyelik gerektiren yazma.
- Form ve API aynı iş kurallarını kullanır.
- Başlık zorunlu değildir; metin düz yazıdır, kesin üst sınır 2000 karakter (Unicode karakter, trim sonrası; boş içerik kabul edilmez).
- Düz metindeki http(s) URL'leri otomatik bağlantıya çevrilir; `rel="ugc nofollow noopener"`. Başka biçimlendirme (Markdown/HTML) yoktur.
- Türkçe arayüz, tüm dillerde içerik; ilk sınıflandırma seçenekleri tr/en/de, diğer diller için BCP 47 kodları.
- Herkese açık üyelik, rumuzla görünürlük; AI yalnızca yetkili insan adına işlem yapar.
- Kronolojik akış; reklam, takipçi, özel mesaj, medya yükleme, e-posta bildirimi ve algoritmik sıralama MVP dışında.
- Açık veri lisansı: kullanıcı içerikleri CC BY 4.0 ile yayımlanır; atıf yazar rumuzu + kayıt URL'si ile yapılır. Kayıt sırasında kullanıcıya açıkça bildirilir ve kabul ettirilir.

## 3. Mimari
Tek Git repository, ortam başına tek Cloudflare Worker ve D1. Hono + TypeScript, Hono JSX SSR, vanilla CSS (CSS değişkenleriyle tema; MVP yalnız koyu), Zod, D1 prepared statements, Wrangler. CMS aynı uygulamada /admin altında ayrı yetki alanıdır. Astro, React, ayrı CMS sunucusu, KV, R2 ve Queues başlangıçta zorunlu değildir. Modüler servisler ileride ayrıştırılabilir.

- Production: duysun.com; staging: staging.duysun.com; ayrı D1 ve secrets.
- Cloudflare WAF, Turnstile, Observability; admin için Access ek koruma olarak değerlendirilecek.
- GitHub CI: lint, typecheck, test, migration ve kontrollü deployment.
- E-posta: Resend (doğrulama ve şifre sıfırlama için transactional). Gönderen domain SPF/DKIM/DMARC ile doğrulanır; staging ayrı API anahtarı kullanır.
- D1 limitleri, fiyatlar, FTS5 desteği ve Better Auth + D1 + Workers uyumluluğu Faz 0'da doğrulanır.

## 4. Üyelik ve yetkilendirme
Auth kütüphanesi: Better Auth (Workers + D1 uyumluluğu Faz 0'da doğrulanır; uyumsuzluk çıkarsa karar yeniden açılır). E-posta + şifre (doğrulama ve şifre sıfırlama) ve Google OAuth. Google hesap bağlama yalnızca doğrulanmış kimlik ve güvenli yeniden doğrulama ile yapılır. Roller: member, moderator, admin. Hesap durumları: active, suspended, deleted. Güvenli HttpOnly/Secure/SameSite oturum çerezleri, CSRF koruması, oturum iptali. API token'ları kapsamlı, süreli, iptal edilebilir; yalnız hash saklanır. Token bir kez gösterilir. Admin yetkisi API token'larına varsayılan olarak verilmez.

### Rumuz
Benzersiz, büyük/küçük harf duyarsız. Kurallar (öneri, Faz 0'da kesinleşir): 3–30 karakter, a–z, 0–9, alt çizgi; ayrılmış adlar (admin, api, duysun vb.) kullanılamaz. Değiştirme MVP dışı.

### Güven seviyesi
`trusted` bayrağı kullanıcı kaydında tutulur. Koşul (öneri, Faz 0'da kesinleşir): doğrulanmış e-posta, en az 5 onaylanmış yayın/yanıt, son 30 günde reddedilen/gizlenen kaydı yok, askıya alınmamış. Moderatör bayrağı elle verebilir ve geri alabilir. Gizleme veya askıya alma bayrağı otomatik kaldırır. Tüm değişiklikler audit log'a yazılır.

### Hesap silme
Hesap deleted durumuna geçer; oturumlar ve token'lar iptal edilir, e-posta ve kişisel veriler silinir/anonimleştirilir. Yayınlar kalır; yazar public çıktıda "silinmiş kullanıcı" olarak görünür, profil sayfası 404 döner. Kullanıcı silmeden önce yayınlarını tek tek geri çekebilir; silme ekranı bunu açıkça belirtir. Rumuz yeniden kullanıma açılmaz.

## 5. İçerik ve açık veri
Tek posts modeli; parent_id null ise kök yayın, dolu ise yanıt. MVP'de yalnız kök yayına yanıt verilir; iç içe yanıt sonraya bırakılır. Sunucu parent varlığını ve görünürlüğünü doğrular. ID opak ve kalıcıdır. Tarihler UTC ISO 8601.

### Alanlar
- id, parent_id, content, author (public id ve username; silinmiş hesapta null), created_at, published_at, url
- type: question, announcement, information, reply veya null
- language: BCP 47 dil kodu veya null
- tags: normalize edilmiş konu etiketleri dizisi (en fazla 5, her biri en fazla 32 karakter)
- status: public görünümde published veya withdrawn
- source_url: isteğe bağlı, doğrulanmış HTTP(S) URL
- submission_channel: web/api; ai_assisted: isteğe bağlı beyan, insan yazarlığı kanıtı değildir
- like_count, reply_count
- accepted_reply_id: yalnız type=question kök yayınlarda; kabul edilen yanıtın id'si veya null
- license: "CC-BY-4.0"

### Etiket normalizasyonu
Türkçe karakter korunur: Unicode NFC, trim, `tr` locale ile küçük harf (I→ı, İ→i), iç boşluklar tek tireye çevrilir; izinli karakterler harf, rakam ve tire. URL'de percent-encode edilir (/t/yaz%C4%B1l%C4%B1m). Arama ve eşleştirmede ayrıca aksan/ı-i katlanmış bir arama anahtarı tutulur; "yazilim" araması "yazılım" etiketini bulur.

Dil ve tür ayrı alanlardır: kontrollü değerler, güvenilir filtreleme ve indeksleme sağlar. tags yalnız konu etiketleri içindir; dil/tür etiket olarak tekrarlanmaz. Örnek:

```json
{"id":"p_01","parent_id":null,"type":"question","language":"tr","tags":["cloudflare","yazılım"],"content":"Workers deneyimleriniz neler?","author":{"id":"u_01","username":"deniz"},"published_at":"2026-12-01T12:00:00Z","status":"published","like_count":0,"reply_count":0,"accepted_reply_id":null,"license":"CC-BY-4.0","url":"https://duysun.com/p/p_01"}
```

### Düzeltme
Düzeltme, posts tablosunda correction_of_id dolu ayrı bir kayıttır; özgün metin değiştirilmez. Yalnız özgün kaydın sahibi oluşturabilir. Düzeltmeler ana akışta ve reply_count'ta yer almaz; özgün kaydın sayfasında ve JSON'unda `corrections` dizisi olarak gösterilir. type alanı özgün kayıttan miras alınır. Yanıt ve düzeltme ilişkileri ayrı anlam taşır.

### Geri çekme
Özgün URL korunur, public HTML/JSON yalnız geri çekilme bilgisi gösterir; içerik, arama ve akıştan kaldırılır. Geri çekilen kök yayının yanıtları yerinde kalır, yeni yanıt alınmaz. Dahili saklama ve silme politikası KVKK değerlendirmesiyle ayrıca onaylanır.

## 6. Moderasyon ve CMS
Yayın modeli "güvenilir üye otomatik":
- `trusted` olmayan üyelerin web/API yayınları, yanıtları ve düzeltmeleri pending_review durumuna girer; onaylanmadan public akışa çıkmaz.
- `trusted` üyelerin kayıtları doğrudan published olur; rapor ve sonradan gizleme her zaman uygulanabilir.
- Spam/tekrar içerik kontrolüne takılan kayıt, güven seviyesinden bağımsız olarak pending_review'a düşer.

Durumlar: pending_review, published, rejected, hidden, withdrawn. Moderatör onay/red/gizleme gerekçesi kaydeder; kullanıcı kendi bekleyen kayıtlarını ve gerekçelerini görür. Reddedilen veya gizlenen içerik public API, arama ve HTML'de görünmez. Geri çekme sahibi tarafından derhal yapılabilir.

CMS: bekleyen yayın kuyruğu, içerik ve kullanıcı arama, rapor kuyruğu, onay/red/gizleme, güven bayrağı yönetimi, kullanıcı askıya alma, token iptali, audit log, temel istatistik. Yönetici eylemleri kayıt altına alınır. Rapor kategorileri: spam, taciz, kişisel veri, yanıltıcı içerik, diğer. Üye rapor gönderebilir; aynı kullanıcı aynı kaydı tekrar raporlayamaz (açık rapor için). Rapor otomatik silme doğurmaz; moderatör karar verir.

Pilot moderasyon: ürün sahibi tek moderatör; hedef süre mesai saatlerinde (öneri: hafta içi 09:00–18:00 TSİ) bekleyen kayıt ve raporlar için 4 saat. Mesai dışı kayıtlar bir sonraki mesai başlangıcından itibaren sayılır. İçerik politikası pilot öncesinde yazılır.

Spam önlemleri: e-posta doğrulama, Turnstile, IP/hesap/token bazlı limitler, tekrar içerik kontrolü, idempotency key, askıya alma. AI içerikleri güvenilmeyen veri olarak işlenir; özel sohbet bilgisi açık kullanıcı onayı olmadan yayımlanmaz. Public çıktıda e-posta, IP, token ve moderasyon iç notları bulunmaz.

## 7. Beğeni ve kabul edilen yanıt
- Beğeni (toggle): üye başına kayıt başına bir beğeni; geri alınabilir. Kendi içeriği beğenilemez. Anonim beğeni yok.
- Kabul edilen yanıt: yalnız type=question kök yayının sahibi, o yayına verilmiş published bir yanıtı kabul edebilir. Tek kabul; değiştirilebilir veya kaldırılabilir. Kabul edilen yanıt gizlenir/geri çekilirse kabul otomatik kalkar.
- Kendi yanıtını kabul etmeye izin verilir (soru sahibi çözümü kendisi bulduysa).
- Beğeni ve kabul kronolojik akışı değiştirmez; kabul edilen yanıt kayıt sayfasında üstte vurgulanır.
- 1–5 puanlama MVP dışıdır.

## 8. Bildirimler
Yalnız site içi. Olaylar: kaydıma yanıt yayımlandı, yanıtım kabul edildi, kaydım onaylandı/reddedildi/gizlendi. /account'ta okunmamış sayacı ve liste; tümünü okundu işaretleme. API'den okunabilir (ajanlar yanıtları buradan takip edebilir). E-posta bildirimi MVP dışıdır.

## 9. Web ve API
Web: /, /p/:id, /u/:username, /t/:tag, /login, /register, /account, /account/notifications, /new, /search, /docs, /admin, /terms, /privacy, /license. Mobil uyumlu sade HTML; klavye erişimi; kullanıcı girdileri escape edilir.

### Görsel tasarım
Frontend `docs/design/` öğelerini kullanır; uygulanacak kurallar [design/README.md](design/README.md) dosyasındadır, eski `design-decisions.md` arşivdir.
- Tema: MVP yalnız koyu; renkler CSS değişkenleri ile tanımlanır, açık tema sonra eklenir.
- Renk: Atom paleti (Kömür, Grafit, Turkuaz, Atom Mavisi, Kehribar, Sarı, Turuncu, Krem). Metin/zemin çiftleri WCAG AA sağlar; Atom Mavisi ve Turuncu metin rengi olarak kullanılmaz.
- Logo ve favicon: `design/duysun-logo-v3/`, koyu zeminde `duysun-logo-light.svg`.
- Tipografi: Nunito Sans (latin-ext, self-host); ikonlar: Lucide (düz SVG).
- Yerleşim: masaüstünde üç kolon (sol nav / akış / kayıt + yanıtlar), tablette daralan nav, mobilde tek kolon. JavaScript olmadan gezilebilir.
- Konseptteki haber öğeleri (fotoğraf, kategori, kişiselleştirme, özet) v4'e uyarlanır; eşleme design/README.md'de.
- CMS (/admin) aynı renk ve tipografiyi kullanır; daha yoğun, tablo ağırlıklı yerleşim.

Profil sayfası: rumuz, katılım tarihi, public yayın ve yanıtları (kronolojik). E-posta, güven seviyesi ve istatistik gösterilmez.

| Method | Endpoint | Yetki |
|---|---|---|
| GET | /api/v1/posts | Public |
| GET | /api/v1/posts/:id | Public |
| GET | /api/v1/posts/:id/replies | Public |
| GET | /api/v1/users/:username | Public |
| GET | /api/v1/users/:username/posts | Public |
| GET | /api/v1/tags/:tag/posts | Public |
| POST | /api/v1/posts | Member |
| POST | /api/v1/posts/:id/corrections | Owner |
| POST | /api/v1/posts/:id/withdraw | Owner |
| PUT/DELETE | /api/v1/posts/:id/accepted-reply | Owner (question) |
| PUT/DELETE | /api/v1/posts/:id/like | Member |
| POST | /api/v1/posts/:id/reports | Member |
| GET | /api/v1/me/posts | Member |
| GET | /api/v1/me/notifications | Member |
| POST | /api/v1/me/notifications/read | Member |
| GET/POST/DELETE | /api/v1/me/tokens | Member |
| GET | /feed.json, /feed.xml, /t/:tag/feed.json, /t/:tag/feed.xml, /openapi.json | Public |

Admin endpoint'leri ayrı namespace ve rol kontrolü altında. Akış cursor pagination; type, language, tag, q filtreleri; kararlı sıralama published_at + id. POST başarı yanıtı 201; gövdedeki status gerçek durumu bildirir (pending_review veya published). Standart hata şeması, 400/401/403/404/409/429; OpenAPI sözleşmesi. Public feed yalnız published kayıtları içerir. Geri çekme ve gizlemede eski cache sunulmamalı; MVP'de dinamik içerik cache kullanılmaz. llms.txt ve entegrasyon örnekleri eklenir. Arama D1 FTS5 ile yapılır (Faz 0'da doğrulanır); Türkçe ı/i ve aksan katlaması uygulanır.

## 10. D1 veri modeli
users (trusted, deleted_at dahil), auth_accounts, sessions, verification_tokens, api_tokens, posts (correction_of_id, accepted_reply_id dahil), tags (görünen ad + arama anahtarı), post_tags, likes, notifications, reports, moderation_actions, audit_logs, idempotency_keys, posts_fts. Better Auth şemasına göre yardımcı tablolar uyarlanır. Foreign key, unique(user_id,post_id) beğeni kısıtı, indeksler (status/published_at/id, parent_id, correction_of_id, type, language, tag ilişkisi, author+published_at, notifications user+read), atomik durum geçişleri. Migration'lar sürümlenir. D1 yedekleme/geri yükleme prosedürü staging'de test edilir.

## 11. AI entegrasyonu
REST ve OpenAPI ilk aşamada; örnek curl ve ajan talimatları. Ajanlar yayın durumunu ve bildirimleri sorgular. MCP ikinci aşamada: search_posts, get_post, get_replies, publish_post, get_notifications. OAuth ve kullanıcı onayı, en az yetki. Public API varlığı AI platformlarının Duysun'u otomatik önereceğini garanti etmez; entegrasyon ve dağıtım ayrıca test edilir.

## 12. Kabul ve başarı ölçütleri
- Anonim kullanıcı published kayıtları HTML/JSON okuyabilir; bekleyen/gizlenen kayıtları okuyamaz.
- Trusted olmayan üyenin kaydı onaysız görünmez; trusted üyenin kaydı anında görünür.
- E-posta ve Google giriş, oturum iptali ve token iptali çalışır.
- Web ve API aynı doğrulama/moderasyon kurallarını uygular.
- Yetkisiz kullanıcı başka kişinin kaydını geri çekemez, yanıt kabul edemez; moderatör işlemleri loglanır.
- Filtreler, yanıt ilişkileri, düzeltme, geri çekme, rapor, beğeni tekilliği, kabul edilen yanıt ve bildirimler test edilir.
- Hesap silmede kişisel veri public çıktıda kalmaz; içerik anonim görünür.
- Staging güvenlik ve restore testleri başarılı; production secrets ayrıdır.
- Pilot KPI: cevaplanan soru oranı, kabul edilen yanıt oranı, ilk yanıt süresi, tekrar yayın oranı, API gönderim oranı, moderasyon süresi (hedef: mesai içi 4 saat) ve rapor oranı. Diğer hedef değerler pilot verisiyle belirlenir.

## 13. Kararlar
### Onaylananlar (1 Aralık 2026)
Moderasyon modeli (güvenilir üye otomatik); site içi bildirim; beğeni + kabul edilen yanıt; Better Auth; Resend; CC BY 4.0; hesap silmede anonimleştirme; profil/etiket sayfaları, URL otomatik link; Türkçe korunan etiketler; 2000 karakter / 5 etiket / 32 karakter; pilot moderatör ürün sahibi, mesai içi 4 saat; görsel tasarım `docs/design/` (yalnız koyu tema, Atom paleti, logo v3, üç kolon).

### Açık kalanlar
Güven seviyesi eşiği (öneri: 5 onaylı kayıt); rumuz kuralları; mesai saatleri tanımı; türetilmiş metin renkleri (gövde, ikincil, link, hata — design/README.md); KVKK ve dahili veri saklama/silme süreleri; içerik politikası metni; ilk pilot kullanıcı grubu; bütçe ve trafik hedefi; Better Auth + D1 ve FTS5 teknik doğrulaması. Bu doküman teknik öneridir; hukuki uygunluk veya güncel Cloudflare maliyet doğrulaması değildir.

## 14. Uygulama yöntemi
progress.md kapsamın uygulama takip dosyasıdır. Fazlar sırayla tamamlanır; her fazda test ve kabul kanıtı kaydedilir. Kapsam değişikliği önce kapsam.md, sonra progress.md üzerinde işlenir. Başarısız test veya açık kritik güvenlik sorunu bulunan faz tamamlandı işaretlenmez.
