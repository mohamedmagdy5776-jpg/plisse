# Plissé — notes for Claude Code

Workshop app for plissé insect screens / pleated curtains (Egypt). Owner: Mo; main user: his father (Arabic, phone or PC).

## Structure
- `index.html`, `css/app.css`, `js/app.js` — UI (vanilla JS modules, no build step). Views: calc / hist / prices / dev.
- `js/engine.js` — ALL formulas (cut list, holes, cords, pleats, cost). Pure functions. Change formulas only here and add a case to `tests/engine.test.js`.
- `js/history.js` — 208 windows transcribed from the 2025 notebook `[Wo, H, type(0 single/2 double), intervals, cordDelta]`.
- `js/store.js` — localStorage records (one record = one window, `custId` groups a customer), merge by `updatedAt`.
- `js/sync-drive.js` — Google Drive sync (GIS token client, Drive v3 REST). Files in folder `Plissé`: `orders.json`, `prices.json`, `expertise.json`.
- `js/viz.js` — 2D SVG + 3D three.js r128 drawing. `js/print.js` — print → "Save as PDF".
- `ai/learn.js` — separate Node script: reads orders.json from the Drive folder, writes expertise.json (samples + bands). App works without it.
- `sw.js` + `manifest.webmanifest` — PWA/offline. Bump cache version on every change.

## Confirmed rules (cm) — see Mo's spec
W = Wo−2.5 ×2 · L = H−6 ×2 · inL = H−8 ×1 (single) / ×2 (double) · strip = H−3 ×2 / ×4
Holes: available = H−11, spacing = floor(available/n, 0.1), max 35 (35.5 special), min 3 holes. n suggested from nearest samples.
Long cord = ceil10(2×(L+Wo+10)) (±10 normal, learned); short = long/2; pairs of holes → long, odd → short.
Pleats = ceil(Wo/size) (screen/cell/curtain 2.9, blackout 1); double "mid" = ceil(all/2) per sash, "full" = all per sash.
Cost (EGP): material per m² (double full = sum of both sashes, mid = average) · kit fixed per window (35/60) · cord metres × 1.25 · magnet height m × 70 · strip height m × 16/32 · perimeter aluminium 2×(Wo+H) m × 64.25 · inL height m × count × 108.
Ignore maintenance ("صيانة") rows and the codes next to orders.

## Commands
`node tests/engine.test.js` · `npx serve -l 8080 .` · `node ai/learn.js "<Drive>/Plissé"`

## المزامنة (من v11)
- مش بتستخدم تسجيل دخول جوجل. فيه Apps Script (apps-script/Code.gs) متنشر Web app "Execute as: Me" و"Anyone"، بيدمج الشبابيك في orders.json تحت قفل (LockService) فمفيش حاجة تضيع لو جهازين كتبوا مع بعض.
- كل جهاز بيتربط مرة واحدة بلينك: <app>/#link=<web app url>|<KEY>. الـ KEY موجود في Code.gs بس، مش في الريبو العام.
- js/config.js ملوش لازمة دلوقتي (كان للـ OAuth القديم).
