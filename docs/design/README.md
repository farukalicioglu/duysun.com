# Duysun v4 — tasarım kaynakları

Sürüm: 1 Aralık 2026 · Bağlı kapsam: [../kapsam.md](../kapsam.md) v0.3

Bu dosya, `docs/design/` altındaki öğelerden **v4'te geçerli olanları** tanımlar. Buradaki kararlar ile eski dosyalar çelişirse bu dosya esastır.

## Dosyaların durumu

| Dosya | v4 durumu |
|---|---|
| `renk-paleti.png` / `.svg` (Atom) | **Esas renk paleti** |
| `duysun-logo-v3/` | **Geçerli logo ve favicon** |
| `duysun-ui-dark-concept-v2-4x3.png` | Yerleşim, tipografi ve ikon dili referansı; haber öğeleri uyarlanır (aşağıda) |
| `duysun-ui-dark-concept-v1.png`, `duysun-ui-concept-v1.png` | Yalnız görsel referans |
| `*.prompt.md` | Görsel üretim kayıtları; uygulama kuralı değildir |
| `design-decisions.md` | **Arşiv (v3, haber sitesi)**. Logo, tipografi ve yerleşim notları bilgi amaçlıdır; teknik kayıtları (Next.js, Keycloak, Postgres, F7–F10) v4 için geçersizdir. Koyu mod renk tablosu yerini Atom paletine bırakmıştır. |

Eksik: `design-decisions.md`'nin andığı `references/atom-color-reference-v1.png` klasörde yok; gerekli değil.

## Logo
- Koyu zeminde `duysun-logo-v3/duysun-logo-light.svg` (beyaz yazı), açık zeminde `duysun-logo-dark.svg`.
- Favicon: `duysun-favicon-dark.svg` / `duysun-favicon-light.svg`; ad, simgedeki **yazı rengini** belirtir.
- Not: `duysun-logo-v3/README.md` dosyaları eski "erkek/dişi" adlarıyla anar; gerçek adlar `dark/light`'tır.
- Logo yalnız "duysun" yazar; ".com" eklenmez. Logo geometrisi ve dalga amberi (`#E5A12B`) değiştirilmez.

## Tema
MVP yalnız koyu tema. Tüm renkler CSS değişkeni (`--color-*`) olarak tanımlanır; açık tema sonra ayrı bir tasarım çalışmasıyla eklenir.

## Renk paleti (Atom) ve roller

| Ad | Renk | Rol | Kömür üzerinde kontrast |
|---|---|---|---|
| Kömür | `#333334` | Ana zemin (akış, kayıt paneli) | — |
| Grafit | `#424246` | Arayüz yüzeyi: sol nav, girişler, kartlar, seçili satır, ayırıcı | — |
| Krem | `#F1DEB3` | Başlıklar, rumuzlar | 9.5:1 |
| Turkuaz | `#70B3A5` | Birincil vurgu: aktif nav/sekme, odak halkası, birincil düğme, kabul edilen yanıt | 5.2:1 |
| Kehribar | `#D99A2B` | Marka vurgusu: beğeni, yeni içerik noktası, küçük işaretler | 5.2:1 |
| Sarı | `#FFD35A` | Durum: pending_review (onay bekliyor) | 8.9:1 |
| Atom Mavisi | `#4F91B8` | Bilgi: duyuru türü rozeti zemini, ikon | 3.7:1 — **metin için kullanılmaz** |
| Turuncu | `#B94F2D` | Hata, reddedildi, gizlendi, rapor: rozet zemini, kenarlık | 2.5:1 — **metin için kullanılmaz** |

Palette gövde metni ve ikincil metin yok. Aşağıdaki türetilmiş değerler uygulamada kullanılıyor (`public/css/app.css`); **ürün sahibi onayı bekliyor**:

| Rol | Öneri | Kontrast |
|---|---|---|
| Gövde metni | `#E4E2DA` | 9.7:1 |
| İkincil metin (zaman, sayaçlar) | `#B9B8B1` | 6.3:1 |
| Link metni (Atom Mavisi'nin açık tonu) | `#8DBFDF` | 6.3:1 (Grafit üzerinde 5.1:1) |
| Hata metni (Turuncu'nun açık tonu) | `#F0A088` | 6.1:1 (Grafit üzerinde 4.8:1) |

Kural: metin/zemin çiftleri WCAG AA (normal metin 4.5:1, büyük metin 3:1) sağlar. Durumlar yalnız renkle değil, metin etiketiyle de belirtilir.

## Tipografi
- Nunito Sans, `latin-ext` alt kümesi (Türkçe karakterler), self-host WOFF2; CDN yok. Serif yok.
- Konsept ölçüleri: sayfa başlığı 46–50 px, akış öğesi 19–21 px, gövde 17–18 px, satır yüksekliği ~1.5. Mobilde ölçek küçültülür.
- v4'te başlık zorunlu olmadığından akış öğesinde içeriğin ilk satırları (2–3 satır, kesilmiş) başlık gibi gösterilir.

## İkonlar
Lucide ikon seti (ISC lisansı), ince çizgi. React kullanılmadığı için ikonlar düz SVG olarak (sprite veya inline) projeye eklenir; yalnız kullanılanlar alınır.

## Yerleşim (konsept v2'nin v4 uyarlaması)
Masaüstü üç kolon:
1. **Sol nav (Grafit):** logo; Akış, Sorular, Duyurular, Bilgi; Etiketler; ayırıcı; Bildirimler (okunmamış sayacı), Yeni yayın; altta profil (avatar baş harfleri + @rumuz) ve hesap. Girişsiz kullanıcıda profil yerine Giriş / Kayıt.
2. **Akış (Kömür):** "Akış" başlığı, arama kutusu, tür sekmeleri (Tümü / Sorular / Duyurular / Bilgi), "N yeni kayıt" rozeti, kronolojik liste. Öğe: içerik ilk satırları, @rumuz · göreli zaman, tür rozeti, yanıt ve beğeni sayısı, kabul edilmiş yanıt işareti.
3. **Kayıt paneli (Kömür, Grafit ayırıcı):** tür etiketi, içerik, yazar, tarih, etiketler, beğeni/paylaş/rapor/diğer; düzeltmeler; kabul edilen yanıt (Turkuaz vurgulu, üstte); yanıtlar; yanıt formu.

Tablet: sol nav ikon çubuğuna daralır. Mobil: tek kolon; kayıt `/p/:id` sayfasında açılır; nav alt çubuk veya menüdür. Üç kolon SSR ile çalışır; seçili kayıt URL'dedir (`/p/:id` masaüstünde panelde açılır), JavaScript olmadan da gezilebilir.

### Konseptten çıkarılan / değiştirilen öğeler
| Konsept öğesi | v4 |
|---|---|
| Haber fotoğrafı, minyatürler | Yok (medya yüklemesi MVP dışı) |
| Kategoriler (Gündem, Finans…) | Türler + etiketler |
| Senin için, Takip ettiklerin, Kaydettiklerin | Yok (takip/kişiselleştirme MVP dışı) |
| Kısa özet, X dk okuma | Yok |
| Kaynağında oku | `source_url` varsa "Kaynak" bağlantısı |
| Kaynak avatarı | Yazar baş harfi avatarı (görsel yükleme yok) |
| Kaydet (yer imi) | Yok; yerine beğeni |
| Paylaş | Web Share API, yoksa panoya kopyala |
| Ayarlar | Hesap sayfası (/account) |

## Erişilebilirlik
Klavye ile tüm eylemler; görünür odak halkası (Turkuaz); `prefers-reduced-motion`'a saygı; ikon düğmelerinde `aria-label`; renk tek bilgi taşıyıcı değildir.
