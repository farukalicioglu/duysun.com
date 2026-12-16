# Duysun.com — dark mode 4:3 sürümü

Üretim yöntemi: yerleşik image_gen görsel düzenleme aracı.

Kaynak: `duysun-ui-dark-concept-v1.png`.

İstek: Mevcut üç kolonlu koyu arayüzü 4:3 en-boy oranına uyarlamak.

Teslim edilen görsel: 1448 × 1086 piksel. En-boy oranının tam 4:3 olduğu dosya boyutlarından doğrulandı.

## Kullanılan prompt

```text
Use case: precise-object-edit.
Edit target: the attached dark-mode duysun.com interface.
Make ONLY an aspect-ratio adaptation: output an EXACTLY 4:3 landscape image, 1536 pixels wide by 1152 pixels tall.

Preserve the existing design faithfully: the same three columns, approved logo with waves LEFT of its initial d, charcoal/cream/mint/amber palette, soft sans-serif typography, Turkish content, icon shapes, selected states, main park photograph and all feed thumbnails. Do not change the identity or content of any photo. Do not add or remove UI functions.

Reflow this interface naturally into the taller 4:3 viewport. Keep approximate column proportions: sidebar 15.6%, feed 31%, reading pane 53.4%. Keep all three columns completely visible, with enough width for the logo and labels. Preserve text legibility and natural letter proportions. Retain the complete news feed and reading content. Allow the increased vertical space to provide comfortable natural spacing; keep the user profile and settings anchored near the bottom of the sidebar. Keep the reading photo undistorted, with its existing natural composition. No stretching, no squeezing, no cropping off a column, no letterboxing or external frame.

This is the SAME dark UI, only laid out for a 4:3 viewport. The image must fill the entire 1536 × 1152 canvas with the opaque interface. No browser chrome, no device mockup, no design annotations, no additional panels.
Critical output requirement: width:height = 4:3 exactly.
```
