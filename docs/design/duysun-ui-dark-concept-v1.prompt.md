# Duysun.com — dark mode konsepti v1

Üretim yöntemi: yerleşik image_gen aracı, mevcut arayüz görselini referanslarla düzenleme.

Çıktı: `duysun-ui-dark-concept-v1.png`. Bu çıktı değerlendirme için görsel konsepttir.

## Referanslar

1. Düzenlenen arayüz ve mevcut görseller: `duysun-ui-concept-v1.png`.
2. Renk referansı: `references/atom-color-reference-v1.png` (kullanıcının paylaştığı Atom ekran görüntüsü).
3. Onaylı logo: `duysun-logo-v1/duysun-logo-disi.svg`. Üretime bu SVG'nin PNG gösterimi verildi.

## Kullanılan prompt

```text
Use case: style-transfer.
Asset type: a high-fidelity DARK MODE desktop interface concept for duysun.com.
Input images:
1. EDIT TARGET: the original light duysun.com UI, duysun-ui-concept-v1.png. This is the authoritative layout, content and asset reference.
2. COLOR REFERENCE ONLY: the user's Atom website screenshot. Use its warm charcoal, soft cream and dusty mint atmosphere. Do NOT copy its layout, mascot, Atom mark, rings, download button, code-editor styling or text.
3. APPROVED BRAND ASSET: the exact current duysun.com logo rendered from its approved SVG. Its FIRST lowercase d is the icon; two amber sound waves emerge from the LEFT curve of that d and travel LEFT. The text immediately continues "uysun.com". Reproduce this approved wordmark, with no separate symbol and no second leading d.

Primary request: EDIT image 1 into a polished, comfortable dark interface, replace its old logo with image 3, and replace ALL serif typography with soft readable sans-serif typography. Produce ONLY this one dark interface screenshot.

Preserve strictly:
- The exact three-column structure and approximate proportions of image 1: narrow full-height left navigation at about 15.6%, middle feed about 31%, right reading pane about 53.4%. No fourth column.
- The existing asset identities: the big urban park photograph showing a walking person, trees and distant city architecture; the same selected-news thumbnail; the solar architecture thumbnail; gallery thumbnail; laptop/city thumbnail; runners-by-the-water thumbnail; the little botanical source avatar; all existing fine line navigation/action icons and the FA user avatar. KEEP THESE SAME IMAGES AND THEIR COMPOSITIONS, do not replace them with newly invented scenes. Preserve the photographs' natural colors and exposure, with no dark overlay or palette recoloring of the photos. Keep the big photo crop and size.
- The news content, order, Turkish labels, source names, timestamps, actions and reading flow from image 1. This is a theme and typography revision, not a new dashboard.
- Maintain uncluttered rows, generous reading space, thin dividers, current small corner radii, existing search/tab/navigation patterns. Keep the active news clearly selected.

Dark palette direction, inspired specifically by image 2:
- Sidebar: soft deep charcoal #2D2F31.
- Feed surface: #303234.
- Main reading surface: warm charcoal #353436, close to the dominant gray in image 2.
- Inputs and gently raised controls: #3D3D40.
- Quiet separators: #49494D, with enough definition to distinguish the three columns.
- Main article headline: soft light cream #EADCC4, not brown or dim beige.
- Main UI/body text: warm off-white #E4E2DA; metadata #B9B8B1. Essential text must be clearly readable.
- Dusty mint #85B6A5 for active navigation, active tab underline, selected-row indicator and restrained source/link accents. Selected surfaces use a subtle dark mint-gray #364540, never bright blocks.
- Keep the APPROVED logo's white letterforms and AMBER #E5A12B waves. Use the same amber sparingly for unread dots and the small summary accent. Do not recolor the logo.
- Render a subtle source button/link and secondary icons in a calm readable treatment. No glow, gradients, glassmorphism, pitch-black slabs, neon or prominent drop shadows.

Typography:
- NO SERIFS ANYWHERE. Specifically replace the large serif headline, all feed story headlines, and the article subheading.
- Use a soft contemporary humanist sans-serif similar in spirit to Nunito Sans: open letterforms, gently rounded details, excellent Turkish diacritics, comfortable line spacing; polished and mature, not bubbly.
- Sidebar and small controls around 15–16 px equivalent, feed story headings around 19–21 px medium/semibold, article body around 17–18 px with generous 1.5 line spacing.
- Right-pane headline about 46–50 px equivalent, medium/semibold with balanced two-line wrapping and clear hierarchy, less dense than the original serif headline.
- Preserve the approved logo's own bold custom typography from reference image 3; this is a brand mark and must not be re-typeset.

Exact visible content includes:
Left navigation: "Senin için", "Gündem", "Bilim & Teknoloji", "Finans", "Yaşam", "Spor", "Kaydettiklerin", "Takip ettiklerin", "Ayarlar", "Faruk", "@faruk".
Middle header: "Akışın", "Bugün", "Haberlerde ara"; tabs "Tümü", "Takip ettiklerin"; update pill "8 yeni haber".
Feed:
"Şehirlerin geleceği daha yeşil, daha serin" — "Kent Atlası · 12 dk önce"
"Güneş enerjisinde yeni dönem" — "Bilim Notları · 28 dk önce"
"Piyasalarda günün görünümü" — "Ekonomi Gündemi · 42 dk önce"
"Hafta sonu için kültür rotası" — "Kültür Ajandası · 1 saat önce"
"Teknoloji gündeminde bugün" — "Teknoloji Notları · 1 saat önce"
"Sporun birleştirdiği şehirler" — "Spor Günlüğü · 2 saat önce".
Reading panel:
"YAŞAM"
"Şehirlerin geleceği\ndaha yeşil, daha serin"
"Kent Atlası"
"12 dk önce · 4 dk okuma"
"Kısa özet"
"Yeşil alanlar, kent yaşamını daha sağlıklı ve dengeli hale getiriyor."
"Yeni projelerde gölge, yürünebilirlik ve doğayla temas öne çıkıyor."
"Daha yaşanabilir bir şehir"
"Kentlerin dönüşümü yalnızca yeni binalarla değil, insanların gündelik yaşamına açılan alanlarla da şekilleniyor. Parklar, ağaçlı yollar ve küçük mahalle bahçeleri bu değişimin merkezinde yer alıyor."
"İyi tasarlanmış kamusal alanlar, şehrin ritmini yavaşlatırken insanları bir araya getiriyor. Daha fazla gölge ve doğayla temas, günlük yaşamın içinde küçük ama değerli bir fark yaratıyor."
"Kaynağında oku".

Composition/output: preserve image 1's full rectangular desktop screenshot framing and aspect ratio (1586 × 992 reference), with no browser chrome, device mockup, surrounding presentation, annotations, palette swatches or comparison panels. The complete canvas must be fully OPAQUE. Only the finished dark mode interface.
```

