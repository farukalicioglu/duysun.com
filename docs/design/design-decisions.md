> **Arşiv (v3, haber sitesi).** v4 için geçerli tasarım kararları [README.md](README.md) dosyasındadır. Bu dosyanın teknik kayıtları v4 için geçersizdir; içerik değiştirilmeden korunmuştur.

# Duysun.com — tasarım kararları

## Kullanıcının onayladığı marka

Sonraki tüm arayüz ve marka çalışmalarında `duysun-logo-v1/` içindeki mevcut SVG dosyaları kullanılacak.

- Logonun ilk **d** harfi marka ikonudur; ardından **uysun.com** gelir.
- İki ses dalgası d'nin sol kıvrımından sola doğru yayılır.
- İkonun yanına ikinci bir d harfi veya ayrı bir tam kelime logosu eklenmez.
- Logo şekli ve yazı karakteri korunur. Yeni logo üretilmez.
- Açık zeminde `duysun-logo-v1/duysun-logo-erkek.svg`, koyu zeminde `duysun-logo-v1/duysun-logo-disi.svg` kullanılır.
- Faviconların aynı dizinde erkek ve dişi SVG sürümleri vardır.
- Logo dalgalarının amber rengi: `#E5A12B`.

## Arayüz için sabit tercihler

- Masaüstünde üç kolon: sol navigasyon, orta haber akışı, sağ okuma paneli.
- Görsel ve içerik referansı: `duysun-ui-concept-v1.png`. Kullanıcı bu tasarımdaki mevcut görselleri beğendi; ana haber fotoğrafı, minyatürler, kaynak avatarı ve ikon dili korunacak.
- Başlıklar, akış ve gövde dahil arayüzde serif font kullanılmayacak.
- Yazı karakteri yumuşak, rahat okunan, Türkçe karakterleri iyi destekleyen bir sans-serif olacak. Logonun onaylı vektör harfleri bu seçimden bağımsızdır.
- Önce dark mode üzerinde çalışılacak. Light mode ayrı bir tasarım çalışması olacak.

## Dark mode v1 — değerlendirmeye sunulan yön

Konsept: [duysun-ui-dark-concept-v1.png](duysun-ui-dark-concept-v1.png).

Renk referansı, kullanıcının paylaştığı Atom ekran görüntüsüdür: [atom-color-reference-v1.png](references/atom-color-reference-v1.png). Kömür grisi yüzeyler, sıcak açık metin ve soluk mint seçim vurguları temel alınır. Marka amberi logo ve küçük vurgularda korunur.

Aşağıdaki değerler konsept için belirlenen tasarım paletidir:

| Rol | Renk |
| --- | --- |
| Sol navigasyon | `#2D2F31` |
| Haber akışı | `#303234` |
| Okuma paneli | `#353436` |
| Girişler ve yükseltilmiş yüzeyler | `#3D3D40` |
| Ayırıcılar | `#49494D` |
| Ana başlık | `#EADCC4` |
| Gövde ve ana arayüz metni | `#E4E2DA` |
| İkincil metin | `#B9B8B1` |
| Mint vurgu | `#85B6A5` |
| Seçili satır yüzeyi | `#364540` |
| Marka amberi | `#E5A12B` |

Tipografi yönü: Nunito Sans benzeri açık formlu, yumuşak bir sans-serif. Nihai font dosyası ve ağırlıkları henüz uygulama kodunda seçilmedi. Konseptte ana başlık için 46–50 px, akış başlıkları için 19–21 px, gövde için 17–18 px ve yaklaşık 1.5 satır yüksekliği hedeflendi.

Durum: **dark mode v1 görsel konsepti hazır, kullanıcı değerlendirmesi bekleniyor**. Logo onaylıdır; dark mode paleti ve tipografi henüz ayrı bir son onay almadı. Light mode üretilmedi. Bu tur uygulama kodunu değiştirmez.

Üretim promptu ve referans rolleri: [duysun-ui-dark-concept-v1.prompt.md](duysun-ui-dark-concept-v1.prompt.md).

## Logo v3 — onaylandı

`duysun-logo-v3/` içindeki SVG'ler güncel markadır (v1/v2 dosyaları değiştirilmedi, yalnızca referans). v3, v2'nin harf/dalga biçimlerini korur, yalnızca aralıkları optik olarak dengeler (bkz. [duysun-logo-v3/README.md](duysun-logo-v3/README.md)).

- Dosya adlandırması v1/v2'nin "erkek/dişi" yerine **metin rengine göre** "dark/light" kullanır: `duysun-logo-dark.svg` = koyu mürekkep yazı (açık zeminde), `duysun-logo-light.svg` = beyaz yazı (koyu zeminde). Ad, kullanıldığı zemin değil metnin kendi rengini belirtir — kod tarafında karıştırılmaması için burada kayıt altına alınmıştır.
- Logo adı yalnızca **duysun**; alan adı uzantısı (.com) logonun içinde yer almaz.
- Uygulama kodunda kullanım: yeni koyu arayüz (v2) `duysun-logo-light.svg` (beyaz metin) kullanır; F7'nin eski/yedek arayüzü (v1) kendi PNG logolarını (`duysun-logo-v1*.png`) korur, v3'e geçirilmedi (yedek/dondurulmuş arayüz olduğu için kapsam dışı bırakıldı).

## Arayüz yenilemesi v2 — uygulamaya alındı

Konsept: [duysun-ui-dark-concept-v2-4x3.png](duysun-ui-dark-concept-v2-4x3.png) (v1 konseptinin yalnızca 4:3 en-boy oranına uyarlanmış hali — "Do not add or remove UI functions", bkz. [duysun-ui-dark-concept-v2-4x3.prompt.md](duysun-ui-dark-concept-v2-4x3.prompt.md)).

**Durum: uygulandı** (F7 sonrası, `duysun-test-env`). Yalnızca koyu mod — bu tasarım için ayrı bir açık mod tasarımı yok, `Ayarlar`'daki eski açık/koyu anahtarı yalnızca F7'nin **klasik (v1)** arayüzünde kalır.

**Kullanıcıyla netleştirilen kapsam kararı:** Mockup'taki kişiselleştirme/üyelik gerektiren öğeler (Senin için, Takip ettiklerin, Kaydettiklerin, alt profil) gerçek bir arka uca sahip değil (F9 henüz kurulmadı). Karar: **görsel iskelet eklenir, işlevsiz bırakılır** — sessizce hiçbir şey yapmak yerine "Yakında" mesajı gösterilir (`/yakinda`). Ayrıntılar:

| Mockup öğesi | Durum |
|---|---|
| Sol nav kategorileri (Gündem, Bilim & Teknoloji, Finans, Yaşam, Spor) | **Gerçek** — mevcut kategori filtrelemesi |
| "Senin için" | Gerçek ana sayfaya (`/`) yönlendirir; kişiselleştirme yok, yalnızca etiket mockup'a sadık kalınarak korundu |
| Arama kutusu | **Gerçek** — istemci tarafı başlık filtresi |
| Yenile ikonu | **Gerçek** — listeyi yeniden çeker |
| "Tümü" sekmesi | **Gerçek** |
| "Takip ettiklerin" sekmesi/nav öğesi, "Kaydettiklerin" | Görsel — üyelik yok (F9), tıklanınca dürüst bir "yakında" mesajı |
| "N yeni haber" rozeti | Kısmen gerçek — sayı, gerçek `publishedAt` verisine göre son birkaç saatte yayınlanan haber sayısıdır (kişiye özel "okunmadı" durumu değil); tıklamak listeyi yeniden çeker |
| Liste öğelerindeki amber nokta | Görsel — "son birkaç saatte yayınlandı" sinyali (gerçek veri, ama kişiye özel okunmamış takibi değil) |
| Alt profil (avatar + "Faruk" + "@faruk") | Görsel/statik — okuyucu tarafında henüz giriş sistemi yok |
| Kaydet (yer imi) ikonu | Görsel — yerel state, kalıcı değil (üyelik olmadan yarım-gerçek bir "kaydetme" listesi oluşturmamak için bilinçli olarak kalıcılaştırılmadı) |
| Paylaş ikonu | **Gerçek** — Web Share API, yoksa panoya kopyalama |
| "..." (diğer) menüsü | Görsel — henüz bir işlevi yok |
| "Kısa özet" (sparkle ikonlu) | **Gerçek metin, F8 değil** — F5'te üretilen mekanik özet (`content_versions.summary`) gösterilir. Etiket ("Kısa özet") AI'ye özgü bir iddia içermediği için değiştirilmedi; gerçek bir AI özeti F8'de eklendiğinde bu alan doğrudan güncellenecek |
| "X dk okuma" | **Gerçek** — gövde metninin kelime sayısından hesaplanır (200 kelime/dk) |
| Kaynak atfı, "Kaynağında oku", ilişkili kaynaklar | **Gerçek** — F7'de zaten kurulmuştu |

**Teknik seçimler:**
- Yazı tipi: **Nunito Sans**, `@fontsource/nunito-sans` npm paketinden `latin-ext` alt kümesi (Türkçe karakterler için gerekli — düz `latin` yetersiz), build zamanında self-host edilir (K5 uyumlu, CDN yok).
- İkonlar: **lucide-react** (MIT, self-hosted SVG bileşenleri) — mockup'ın ince çizgili ikon diline F7'nin FontAwesome solid setinden daha yakın. FontAwesome, F7'nin klasik (v1) arayüzünde kalmaya devam ediyor.
- Renk paleti: yukarıdaki "dark mode v1" tablosu birebir uygulandı.
- Arayüz anahtarı: `duysun_ui` çerezi (`v2` varsayılan, `v1` klasik) — sunucu bileşenleri `next/headers` `cookies()` ile okur, `Ayarlar`'daki geçiş `router.refresh()` tetikler. İki arayüz aynı kod tabanında yan yana var olur (bkz. `components/v2/` ve mevcut kök `components/*`).

## F8 — AI özetleme ve çeviri — uygulandı

**Sağlayıcı kararı (kullanıcıyla netleştirildi):** Ücretli bulut API'si (K5 istisnası) yerine **kendi sunucumuzda çalışan yerel model — Ollama**. Ollama, kendi işlettiğimiz açık kaynak yazılım olduğu için K5'i ihlal etmez (Keycloak/MinIO ile aynı kategori); harcama sıfırdır ama üretim kapasitesi (aşağıya bkz.) doğrulanmamış bir risktir.

- **Model:** `qwen2.5:3b-instruct` (varsayılan, `OLLAMA_MODEL` ile değiştirilebilir) — küçük boyutlarda göreli olarak güçlü çok dilli/Türkçe desteğiyle bilinen Qwen2.5 ailesinden.
- **ÖNEMLİ AÇIK RİSK — üretim kapasitesi CANLI TESTTE DOĞRULANDI (olumsuz yönde):** Üretim hedefi Hetzner CX21 (2 vCPU / 4GB RAM, `docs/architecture.md`) — GPU yok, RAM zaten Postgres/Redis/Keycloak/MinIO/5 Node servisiyle paylaşılıyor. Bu oturumda geliştirme makinesinde (Docker Desktop, Ollama'ya ~15 çekirdek ayrılabiliyor) canlı olarak test edildi: orta uzunlukta tek bir makalenin (İngilizce→Türkçe çeviri + özet, `num_predict:2048`) üretimi **dakikalarca** sürdü ve bu sırada Node'un varsayılan `fetch` zaman aşımına (~5 dakika) takılıp gerçek bir üretim tamamlanmasını "fetch failed" olarak başarısız gösterdiği bulundu (bkz. aşağıdaki "bulunan gerçek hata"). Çok daha kısıtlı (2 vCPU, GPU'suz) üretim donanımında bu sürenin **çok daha uzun** olması beklenir. Sonuç: bu, teorik değil **kanıtlanmış** bir risktir — F10'da gerçek üretim donanımıyla zamanlama ölçülmeden bu özelliğin üretimde pratik bir yayın hızı sağlayıp sağlamayacağı bilinmiyor. Seçenekler sığmazsa/yavaş kalırsa: daha küçük model (`qwen2.5:1.5b`), Ollama'yı ayrı/güçlü bir makinede çalıştırıp `OLLAMA_HOST` ile göstermek, CX31'e yükseltmek, veya K5 istisnasını kullanıp ücretli bulut API'sine geçmek (kullanıcının bu turda bilinçli olarak ertelediği seçenek).
- **Bulunan ve düzeltilen gerçek hata (canlı testte, iki aşama):** (1) Node'un yerleşik `fetch`'i (undici), açıkça belirtilmezse istekleri ~5 dakika sonra zaman aşımına uğratıyor — Ollama `stream:false` ile yanıt başlıklarını üretim tamamen bitene kadar göndermediğinden bu süre kolayca aşılıyor, BullMQ 3 denemenin **tamamını** bu sahte "fetch failed" hatasıyla tüketip içeriği gerçek bir başarısızlık olmadan `ai_model_meta.error`'a düşürüyordu. İlk düzeltme denemesi (`AbortSignal.timeout`) YETERSİZ kaldı çünkü undici'nin dispatcher-seviyesi `headersTimeout`'u bağımsız çalışıyor; gerçek düzeltme özel `headersTimeout`/`bodyTimeout`'lu bir undici `Agent` kullanmak oldu (`duysun-scraping` artık `undici`'yi doğrudan bağımlılık olarak listeliyor).

**AÇIK, ÇÖZÜLMEMİŞ BULGU — yerel model bu geliştirme ortamında pratikte kullanılamayacak kadar yavaş kaldı:** Zaman aşımı düzeltmesinden sonra bile tek bir makalenin üretimi **10 dakikayı aştı ve yine de bitmedi** (yeni, daha uzun bir `AbortSignal` zaman aşımına takıldı). Çok daha küçük bir model (`qwen2.5:1.5b-instruct`) ve çok kısa bir test istemiyle yapılan hızlı bir kontrol de **5 dakikadan uzun sürdü**, bu da darboğazın model boyutu olmadığını gösteriyor. En olası açıklama: Docker Desktop (macOS), Linux container'larına Apple Silicon GPU'sunu (Metal) hiçbir şekilde açmıyor — konteyner içindeki Ollama, makinenin gerçek işlem gücünden bağımsız olarak her zaman saf CPU çıkarımına düşüyor. Bu, hem geliştirme makinesini hem de GPU'suz üretim hedefini (Hetzner CX21) aynı temel kısıtla karşı karşıya bırakıyor — yani bu bir yalnızca-Mac artefaktı olmayabilir, üretimde de benzer veya daha kötü bir gecikme beklenmelidir.

Mekanizmanın kendisi doğru çalışıyor (kuyruğa alma, deneme/geri çekilme, zaman aşımında **hiçbir zaman** `content_version` durumunu değiştirmeme, hatayı `ai_model_meta.error` üzerinden CMS'e görünür kılma — hepsi canlı olarak kanıtlandı), ama şu ana kadar bu ortamda **tek bir başarılı uçtan uca AI üretimi elde edilemedi**. Bu nedenle F8, "kodu tamam ama gerçek çıktı üretimi henüz kanıtlanmadı" durumunda bırakıldı — sonraki adım kullanıcıyla birlikte karar verilmeli: (a) Ollama'yı Docker dışında/native çalıştırmayı denemek (Metal erişimi olur), (b) tamamen farklı/daha küçük bir çıkarım motoru denemek, (c) K5 istisnasını kullanıp ücretli bulut API'sine geçmek, veya (d) mevcut haliyle bırakıp gerçek üretim donanımında (F10) yeniden ölçmek.

Kullanıcı kararı: F8 şimdilik bırakılıp **F9**'a geçildi.

## F9.1 — Üye kayıt/giriş/oturum — uygulandı, canlı doğrulandı

**Keycloak client ayrımı (yeni kural):** `duysun-web` artık YALNIZCA personel içindir (`duysun-cms`, redirect URI'leri tek port: 4001). Okuyucu/üye girişi için ayrı bir public/PKCE client, **`duysun-reader`** (`duysun-test-env`/`duysun-www`, 4003/4004), eklendi. Aynı realm'i (`duysun`) paylaşırlar — ayrı bir realm açılmadı, çünkü rol/yetki ayrımı zaten `USER_ROLES` (member/editor/admin) ile uygulama katmanında yapılıyor; iki client sadece "kim nereden giriyor" ayrımını temiz tutuyor (personel girişinde self-servis kayıt bağlantısı görünmesin diye).

**Kayıt/giriş/doğrulama/sıfırlama formları bizim değil:** K5 ve F2'nin "kimlik doğrulama sıfırdan yazılmaz" kararına sadık kalınarak, `duysun-test-env` yalnızca Keycloak'ın kendi barındırılan sayfalarına yönlendirir (`registrationAllowed`/`verifyEmail`/`resetPasswordAllowed` realm ayarları). Bizim tarafımızda yalnızca `/giris` (Keycloak'a yönlendiren tek düğme) ve `/cikis` (oturumu kapatan tek düğme) var.

**`member` rolünün otomatik ataması:** `default-roles-duysun` bileşik rolüne `member` eklendi — aksi halde self-servis kaydolan bir kullanıcı hiçbir uygulama rolü taşımaz ve `duysun-api`nin `syncLocalUser`'ı onu hiç `users` tablosuna yazmazdı. Bunun yan etkisi: `worker` (scraping service account) da artık dolaylı olarak "member" taşıyor — `duysun-api/src/lib/auth.ts`'te `syncLocalUser` bu yüzden `worker` rolünü açıkça hariç tutacak şekilde sıkılaştırıldı (F2.4'ün "worker asla users tablosuna yazılmaz" değişmezini korumak için).

**Yeni `GET /api/v1/me` ucu:** Sıradan bir okuyucunun (member) hiçbir admin ucuna dokunmadan `users` tablosuna ilk kez yazılabilmesi için gerekli — `requireRole` zaten `syncLocalUser`'ı tetikliyor, bu uç nokta yalnızca member/editor/admin'in ortak, zararsız bir "ben kimim" çağrısı.

**Mail sunucusu:** Geliştirmede Mailhog (zaten var olan, önceden kullanılmayan bir servis) Keycloak'ın `smtpServer` ayarına bağlandı — gerçek doğrulama/sıfırlama e-postaları artık gönderiliyor ve canlı olarak Mailhog'da görüldü. **Üretim Postfix kurulumu (SPF/DKIM/DMARC, IP itibarı) yapılmadı** — gerçek domain/DNS/sunucu erişimi gerektirir, F11'e (Hetzner yayını) ertelendi. Kod tarafı ortam-bağımsız (host/port env'den okunur), geçiş yalnızca yapılandırma.

**Canlı doğrulama yöntemi:** F6'daki gibi gerçek PKCE akışı elle (Node script, curl değil ama aynı mantık) yürütüldü — tarayıcı otomasyonu yok, ama gerçek Keycloak HTTP uç noktaları kullanıldı, sahte/mock hiçbir şey yok.

## F9.2 — Kaynak/etiket takibi, kaydetme, okunma durumu, tercihler — uygulandı, canlı doğrulandı

**Kişiselleştirme her zaman ayrı uç noktalardan gelir, genel API kişiselleştirilmedi:** `GET /api/v1/news` kimliksiz/önbelleklenebilir kalması gerektiğinden (bkz. Bölüm 3 "Redis... önbellekler ana verinin tek kopyasını tutmaz" ilkesi) kişisel veri (kaydedildi mi, okundu mu) hiçbir zaman bu uç noktaya karışmaz — bunun yerine `duysun-test-env` sunucu tarafında (`ReadingPaneSwitch`, `(reader)/layout.tsx`) genel veriyle kişisel veriyi ayrı çağrılarla çekip birleştirir. Tek istisna: genel `/news` yanıtına nötr bir `source:{id,name}` alanı eklendi (kişiselleştirme değil, yalnızca "Takip ettiklerin" sekmesinin istemci tarafında filtreleyebilmesi için kimlik bilgisi) — geriye uyumlu, additive bir şema değişikliği.

**"Takip ettiklerin" sekmesi neden istemci-taraflı filtreleme kullanıyor:** `FeedListV2` zaten arama kutusunu istemci tarafında (tek seferde çekilen `limit=30` liste üzerinde) filtreliyordu — aynı deseni "Takip ettiklerin" için de kullanmak, `/news`'e yeni bir `onlyFollowed` parametresi eklemekten (genel API'nin sözleşmesini büyütür, kimlik doğrulamayı opsiyonel hale getirmeyi gerektirir) daha tutarlı ve daha az riskli bulundu. Takip edilen kaynak id'leri sunucu tarafında (`(reader)/layout.tsx`, erişim jetonu tarayıcıya hiç sızmadan) önceden çekilip istemci bileşenine prop olarak geçiriliyor.

**Erişim jetonu güvenliği korundu:** Tüm yeni istemci etkileşimleri (kaydet/takip et düğmeleri) Server Action'lar (`lib/actions.ts`) üzerinden çalışır — jeton her zaman sunucuda kalır, `duysun-cms`'teki F6 deseniyle birebir aynı. Giriş yapılmamış bir kullanıcı bir düğmeye tıklarsa istemci tarafında `/giris`'e yönlendirilir (sunucu zaten 401 ile reddeder, ama kullanıcıya anlaşılır bir yol gösterilir).

**Tercih senkronizasyonu bilinçli olarak tek yönlü:** Tema/yazı boyutu zaten çerezle cihaz bazında çalışıyordu (F7); giriş yapılmış bir kullanıcı için bu tercih AYRICA hesaba da yazılır (`user_preferences`), ama yeni bir cihazda girişte otomatik olarak geri okunup çereze yazılmaz — bu, bir Server Action/Route Handler'da çerez yazmayı gerektirir (düz bir sayfa render'ından çerez yazılamaz) ve bu turun kapsamı dışında bırakıldı. Görsel yoğunluğu (`hide_list_images`/`hide_detail_images`, localStorage) hiç senkronize edilmedi — `user_preferences.image_density` sütunu şemada hazır ama şu an hiçbir UI onu yazmıyor, ileride kullanılabilir.

**Canlı doğrulama yöntemi (bu tur bir öncekinden daha kapsamlı):** Yalnızca ham Keycloak PKCE değil, `duysun-test-env`'in KENDİ NextAuth akışının tamamı (CSRF token → `/api/auth/signin/keycloak` → Keycloak yönlendirmesi → giriş formu → `/api/auth/callback/keycloak` → gerçek `authjs.session-token` httpOnly çerezi) elle (Node script) yürütüldü — yani gerçek bir tarayıcının yapacağı her adım, tarayıcı otomasyonu olmadan ama gerçek HTTP çağrılarıyla kanıtlandı.

## F10 — Üretim kalitesi — F10.1-F10.5 uygulandı, canlı doğrulandı

**F10.1 "hafif" gözlemlenebilirlik kararı:** Kullanıcı, yeni bir Prometheus/Grafana yığını yerine mevcut pino JSON logları + basit bir istatistik ucunu seçti (F0'daki "tek yönetici, günde 1-2 saat" ölçeği için tam yığın gereksiz bakım yükü olurdu). `GET /api/v1/admin/stats/system`, üç BullMQ kuyruğunun (`scrape-source`/`extract-content`/`ai-enrich`) derinliğini okumak için her kuyruk adına salt okunur bir `Queue` istemcisi açıyor (`duysun-api/src/lib/extract-queue.ts` — asıl üretici/tüketici hâlâ `duysun-scraping`'te, burası yalnızca `getJobCounts()` çağırıyor, aynı Redis kuyruğuna bağlanarak).

**F10.2 yük testi metodolojisi:** `autocannon` kalıcı bir bağımlılık olarak eklenmedi — `npx --yes autocannon` ile tek seferlik çalıştırıldı (K5 uyumlu: geliştirme aracı, üretim imajına girmiyor). Genel hız sınırlayıcının (F10.4) testin kendisini engellememesi için `RATE_LIMIT_MAX` ortam değişkeni eklendi ve test **ayrı, geçici bir container'da** (`docker compose run --rm`, farklı porta bağlı) çok yüksek bir limitle çalıştırıldı — asıl geliştirme `duysun-api` container'ının hız sınırı hiç değiştirilmedi. Sonuç: izole okuma p99 17-27ms; gerçek bir tarama+çıkarma işi eşzamanlı çalışırken p99 125ms'e çıktı (gerçek kaynak çekişmesi, dürüstçe ölçüldü) — F0'ın p95≤300ms hedefinin hâlâ oldukça altında.

**F10.3'te bulunan gerçek mobil hata:** `app/v2.css`'teki tek `@media (max-width:900px)` sorgusu `.v2-reading`/`.v2-settings`/`.v2-placeholder`'ı hiçbir koşul olmadan gizliyordu. Bu üç sınıfın hiçbiri `.v2-feed` ile aynı sayfada DEĞİL (ayarlar/giriş/çıkış/yakında/kaydettiklerim sayfaları `<NavAreaSwitch/>` + kendi içerikleri dışında hiçbir şey render etmiyor, `<FeedListV2/>` hiç yok) — yani gizlenecek bir "liste" zaten yoktu, kural yalnızca sayfayı BOŞ bırakıyordu. `/haber/[id]` ise `ReadingPaneSwitch` aracılığıyla `/` ve `/tr/[slug]` ile AYNI `.v2-reading` sınıfını render ediyor (üçü de aynı bileşeni kullanıyor) — bu yüzden CSS tek başına "kullanıcı bilinçli olarak bir haberi mi açtı, yoksa ana sayfanın 'ilk haber önizlemesini' mi görüyor" ayrımını yapamıyordu. Çözüm: `/haber/[id]/page.tsx` çıktısını `.v2-haber-page` ile işaretleyip modern `:has()` seçicisini (`.v2-feed:has(~ .v2-haber-page)`) kullanarak SADECE o route'ta listeyi gizleyip okuma panelini tam genişlik gösterdi; `/` ve `/tr/[slug]` eski (liste öncelikli) davranışını korudu. `:has()` güncel taşıyıcılarda (Safari 15.4+/Chrome 105+/Firefox 121+) desteklendiğinden yeni bir JS/istemci bileşeni gerekmedi. **Dürüst sınırlama:** gerçek fiziksel mobil cihaz/tarayıcıda görsel doğrulama yapılamadı — yalnızca derlenmiş CSS/HTML çıktısı incelendi.

**F10.4 bağımlılık taraması ve geri alınan bir düzeltme:** `pnpm audit` 12 gerçek zafiyet buldu. 11'i temiz şekilde düzeltildi (doğrudan bağımlılık yükseltmeleri + `pnpm.overrides` ile transitif zorlamalar). **Bir tanesi canlı testte gerçek bir regresyona yol açtı ve bilinçli olarak geri alındı:** `stream-json`'ı (moderate DoS, minio'nun bir alt bağımlılığı) `^3.5.0`'a zorlamak, `minio`'nun ESM derlemesindeki (`notification.mjs`) sabit kodlanmış bir iç yol varsayımını (`stream-json/src/jsonl/Parser.js`) bozdu — `duysun-api` container'ı `ERR_MODULE_NOT_FOUND` ile başlamayı reddetti (canlı `docker compose up` denemesinde bulundu). Kök neden: bu iç yol muhtemelen hiçbir yayınlanmış `stream-json` sürümünde gerçekten var olmadı (minio'nun ESM derlemesi muhtemelen `stream-json`'ın GitHub deposunun `src/` klasör yapısına göre yazılmış, npm paketi bunu düzleştiriyor) — yalnızca minio'nun kendi beklediği `^1.8.0` aralığında (hangi 1.x sürümü olursa olsun) rastlantısal olarak hiç tetiklenmeyen bir zaten var olan risk. Override geri alınıp `ensure-bucket.ts` yerel olarak yeniden çalıştırılarak düzeltmenin gerçekten işe yaradığı doğrulandı, ardından tüm container'lar yeniden derlenip 12/12 healthy olarak doğrulandı. Bu, "measure twice, cut once" ilkesinin tam bir örneği: bir güvenlik düzeltmesi asıl sistemi bozarsa, düzeltme değil ÇALIŞAN HÂL kazanır — risk dürüstçe kayda geçirilir.

**F10.5 doğrulama titizliği:** Üç veri deposunun (Postgres, MinIO, Keycloak) hiçbiri "yedek alındı" ile yetinilmedi — üçü de TAMAMEN BAĞIMSIZ (paylaşılan ağ/disk/volume olmayan) yeni container'lara geri yüklenip veri bütünlüğü doğrulandı. Keycloak testi özellikle değerliydi: bu oturumda F9.1'de canlı `kcadm.sh` ile yapılan gerçek zamanlı realm değişikliklerinin (`--import-realm` yalnızca ilk kurulumda çalıştığından asla otomatik dosyaya yansımaz) elle `duysun-realm.json`'a doğru aktarıldığını kanıtladı — sıfırdan bir ortamda hiçbir manuel `kcadm` müdahalesi gerekmeden aynı yapılandırmanın kendiliğinden kurulduğu gösterildi.

## F9.3/F9.4/F9.5 — Arama, beğeni/yorum, çoklu-oturum tutarlılığı — uygulandı, canlı doğrulandı

**Türkçe tam metin arama, generated column değil ifade indeksi:** İlk denemem `content_versions`'a `GENERATED ALWAYS AS (to_tsvector(...)) STORED` bir sütun eklemekti — Postgres bunu reddediyor, çünkü generated column ifadeleri yalnızca IMMUTABLE fonksiyon kabul ediyor ve `to_tsvector(regconfig, text)` STABLE olarak işaretli (regconfig zamanla değişebilir varsayımıyla). Doğru/standart çözüm Postgres'in kendi belgelerindeki örnek: doğrudan bir **ifade indeksi** (`CREATE INDEX ... USING GIN (to_tsvector('turkish', ...))`) — CREATE INDEX, generated column'un aksine STABLE fonksiyonlara izin verir. Ekstra bir uzantı gerekmedi (`turkish` yapılandırması Postgres'e gömülü). Gövdedeki HTML etiketleri (F5.5) aramayı kirletmesin diye `regexp_replace` ile düz metne indirgeniyor.

**Sıralama kasıtlı olarak kronolojik kaldı:** Kullanıcı "açıklanabilir akış sıralaması" ihtiyacını netleştirdiğimde basitliği seçti — arama yalnızca sonuçları FİLTRELER, sıralamayı değiştirmez. Bu, F9.3'ün "cursor sayfalama" gereksinimini de bedavaya getirdi: `/api/v1/news` zaten cursor sayfalıydı (F3.2), arama yalnızca ek bir WHERE koşulu.

**Beğeni ve yorum, kullanıcı kararıyla ikisi de bu turda açıldı** (öneri sırasında "yorumlar kapsamı belirgin büyütür" uyarısı yapılmıştı ama kullanıcı yine de istedi — bu nedenle tam ve gerçek bir moderasyon zinciriyle kuruldu, yarım/basitleştirilmiş bir sürüm değil). Yorum moderasyonu, F5-F6'daki içerik incelemesiyle AYNI K6 ilkesini ("insan onayı olmadan hiçbir şey herkese açık olmaz") çok daha basit bir modelle uyguluyor: sürüm/kümeleme yok, tek metin + tek karar. Yetki bölünmesi de F2.4'teki content-review deseniyle birebir: editör kuyruğu görür, yalnızca admin karar verir.

**Beğeni sayısı neden genel API'de:** `likeCount`, o haberi kimin beğendiğini değil YALNIZCA toplam sayıyı ifade eder — bu, kişisel bir veri değil, haberin kendisi hakkında herkese açık bir gerçek (bir gazetenin "125 kişi beğendi" göstermesi gibi). Bu yüzden F9.2'nin "kişisel veri her zaman ayrı `/me/*` uçlarından gelir" kuralını ihlal etmiyor — "ben beğendim mi" kişisel sorusu hâlâ ayrı (`GET /api/v1/me/liked/:id`).

**F9.5 doğrulama kapsamı (kullanıcı kararı):** "İki istemci" aynı hesapla iki cihaz/tarayıcı olarak yorumlandı, `duysun-test-env`/`duysun-www` arası değil (`duysun-www` henüz F9 özelliklerini almadı, bu F11'in işi). Sonuç yapısal olarak garantili: hiçbir F9 verisi çerez/localStorage'da tutulmuyor, hepsi Postgres'te hesaba (Keycloak sub) bağlı — iki oturum aynı satırları okur/yazar. Yine de gerçek iki oturumla (iki ayrı NextAuth çerez seti) canlı doğrulandı, varsayıma güvenilmedi.
- **Bütçe sınırı (kullanıcı kararı):** $20/ay — F8.3 gereği bir güvenlik tavanı olarak kuruldu (aylık harcama bu sınıra ulaşırsa yeni AI işi atlanır, içerik zaten `pending_review`'da kalmaya devam eder). Yerel model için üretici `costUsd`'yi her zaman `0` döndürdüğünden bu sınır **bugün fiilen hiç tetiklenmez** — mekanizma ileride ücretli bir sağlayıcıya geçilirse hazır olsun diye provider-agnostik kuruldu.
- **Mimari:** Sağlayıcıdan bağımsız `AiProvider` arayüzü (`duysun-scraping/src/lib/ai/provider.ts`); tek uygulaması `OllamaProvider` (`ollama-provider.ts`, native `fetch` ile Ollama REST API, `format:"json"` yapılandırılmış çıktı). Ayrı bir BullMQ kuyruğu (`ai-enrich`, `duysun-scraping/src/ai-worker.ts`) extract-content'ten (F5) bağımsız çalışır — CPU/gecikme profili farklı, ve **tamamlayıcıdır**: content_version zaten extraction sonunda `pending_review`'a geçer, AI işi ayrıca ve asenkron çalışır, başarısız/gecikse bile insan incelemesini asla engellemez (durumu hiçbir zaman değiştirmez). Üretici hem extraction sonrası otomatik (yeni içerik) hem yönetici düzenlemesi sonrası (`PATCH .../:id`, başlık/gövde değiştiyse) tetiklenir; `content_hash` eşleşmesiyle değişmeyen içerik gereksiz yeniden üretilmez (F8.2).
- **Depolama:** Mevcut şema (`content_versions.ai_summary`, `.ai_translation`, `.ai_model_meta` jsonb) F8 öncesinden hazırdı, migration gerekmedi. Başlık çevirisi için ayrı bir sütun açılmadı — `ai_model_meta.translatedTitle` içinde tutulur.
- **Çeviri kapsamı:** Yalnızca `source_language !== 'tr'` olan içerikler çevrilir; Türkçe kaynaklar için yalnızca AI özeti üretilir (mekanik özetten daha nitelikli). AI çevirisi/özeti **hiçbir zaman otomatik olarak `body`/`summary`'nin yerine geçmez** — CMS inceleme ekranında ayrı bir bölümde gösterilir, yönetici "uygula" düğmesiyle düzenleme formuna aktarabilir ve yalnızca kendi "Kaydet" işlemiyle kalıcılaştırabilir (K6: insan onayı prensibi korunur).
- **Değerlendirme kümesi (F8.4):** `duysun-scraping/src/lib/ai/eval-fixtures.ts` — 5 elle hazırlanmış örnek (4 İngilizce + 1 Türkçe), özel isim/sayı sadakati kontrolü. Çalıştırma: `pnpm --filter @duysun/scraping eval:ai` (`scripts/eval-ai.ts`, gerçek Ollama'ya karşı çalışır, otomatik CI kapısı değildir).

