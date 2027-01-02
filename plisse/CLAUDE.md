# Plissé — notes for Claude Code

Workshop app for plissé insect screens / pleated curtains (Egypt). Owner: Mo (developer, talks in Egyptian Arabic — answer him in Egyptian Arabic). Main user: his father (Arabic, phone or PC).
Hosted on GitHub Pages: https://mohamedmagdy5776-jpg.github.io/plisse/plisse/ — the app lives in the `plisse/` folder of the repo. Pushing to `main` deploys (1–2 min).

## Every change — checklist
1. Bump `VER` in `js/app.js` (shown in the header, e.g. `v31`) **and** `const V = 'plisse-vNN'` in `sw.js` (same number). Without this phones keep the old cached version.
2. New JS/asset files must be added to the `FILES` list in `sw.js` (offline cache).
3. Run tests: `npm test` (engine, optimize, sync, chat, diag, code, summary — all ✓).
4. Check in a browser (`npx serve -l 8080 .` inside `plisse/`), RTL Arabic + phone width ~360px.
5. Commit with a short message, push to `main`.
Never commit secrets: the Apps Script KEY / `apps-script/Code.gs` is NOT in the repo and must stay out.

## Structure (vanilla JS ES modules, no build step)
- `index.html`, `css/app.css`, `js/app.js` — UI. Tabs: calc (الحساب) / day (شغل اليوم) / chat (الشات) / opt (أقصى استفادة) / reuse (إعادة الاستخدام) / hist (السجل) / prices (الأسعار) / form (المعادلات) / set (الإعدادات) / dev (المطور).
- `js/engine.js` — ALL formulas (cut list, holes, cords, pleats, cost). Numbers come from `FORM` (editable in the «المعادلات» tab, synced in `prices.values.form`), materials from `MATS` (built-in + custom `m_*`). Change defaults only here and add a case to `tests/engine.test.js`.
- `js/optimize.js` — 1D cutting stock: FFD / best-fill / branch & bound, Martello–Toth L2 bound, waste consolidation, two-bars-together (`planPaired`), offcuts (`fillStock`).
- `js/exact.js` — exact solver: Gilmore–Gomory column generation + HiGHS (WASM in `js/vendor/`), lexicographic: fewest new bars → use confirmed offcuts → consolidate waste. Runs async only when the fast plan isn't proven or offcuts are confirmed.
- `js/summary.js` — pure totals for the «السجل» tab (customers = all windows; monthly / yearly = only windows marked done, by work `date`). Bars come from `countBars` (optimize.js): per day and colour, new bars only, no offcuts; counted in background slices and cached (`runBars` in app.js).
- `js/history.js` — 208 windows from the 2025 notebook `[Wo, H, type(0 single/2 double), intervals, cordDelta]`.
- `js/store.js` — localStorage records (one record = one window, `custId` groups a customer). Fields include `done`, `offF` (offcuts processed), `color`, `color2`, `inl`, `ov` (manual overrides n/cord/pl = learning signal), `by` (device name).
- `js/sync-drive.js` — sync through Google Apps Script web app (no Google sign-in). Device links once via `<app>/#link=<url>|<KEY>`. Server merges under LockService and makes a daily backup.
- `js/diag.js` — problem log (`plisse.diag`, last 20, no customer data, links stripped). Developer mode = 5 taps on the version number (`U.devMode`, per device; hidden, not protected). Each device publishes one record `{id:'dev_*', kind:'dev', deleted:true}` through the normal sync; it must stay `deleted` and without w/h so older versions ignore it.
- `js/code.js` — code view in developer mode: file list, search, link to GitHub's editor. Read-only by design (the site is public, no GitHub key). A new JS file must be added to its `FILES` with a description in `cdF` (i18n), checked by `tests/code.test.js`.
- Developer mode also explains the cutting (OR) and the learning (ML) with live numbers (`orHTML`, `mlHTML` in app.js, texts `or*`/`ml*` in i18n). If the algorithm changes, update those texts; votes come from `explainN`/`explainCord` in engine.js, so they always match.
- `js/viz.js` 2D/3D drawing (three.js r128 vendored) · `js/print.js` print/PDF · `js/i18n.js` ar/en/nl strings (add every new key to all three).
- `js/chat.js` — rule-based request parser for the chat tab (Arabic, some en/nl; no AI, nothing leaves the device). Pure: text → intent. Replies live in `app.js` (`chatReply`); anything that changes data waits for a confirm button. New phrasing = add a case to `tests/chat.test.js`.
- `ai/learn.js` — optional Node script producing `expertise.json`.

## Confirmed business rules (cm) — defaults, editable in «المعادلات»
W = Wo−2.5 ×2 · L = H−6 ×2 · inL = H−8 ×1 single / ×2 double (per-window 1/2 choice) · strip = H−3 ×2 / ×4
Holes: available = H−11, spacing = floor(available/n, 0.1), max 35 (35.5 special), min 3 holes (n ≥ 2). Exceptions from the notebook (`N_BANDS`): H 148–151 → at least 5 intervals, H 181–186 → at least 6. Fixed by Mo (`N_FIXED`): H 205–213 → always 7, beats learning; only the window's own manual number (`ov.n`) changes it.
Long cord = ceil10(2×(L+Wo+10)) (±10 learned); a result of 390 becomes 400 (`CORD_EASY`, easier for the cutter; 410 stays 410); short = long/2.
Pleats = ceil(Wo/size) (screen/cell/curtain 2.9, blackout 1); double "mid" = ceil(all/2) per sash, "full" = all per sash; count × qty.
Cost (EGP): material per m² (double full = sum, mid = average) · kit fixed per window (35/60) · cord metres × 1.25 · magnet height m × 70 · strip height m × 16/32 · perimeter aluminium 2×(Wo+H) m × 64.25 · inL height m × count × 108. Manufacturing cost only (Mo adds profit himself).
Cutting (أقصى استفادة): bar 650, kerf 0.5 per piece, trim 2 each end. Frame (W+L) and inL are separate profiles, both split by colour (exact colour code text). inL never "two bars together". Customer window numbers are per customer (#1, #2…). Offcuts ≥ 30 cm saved automatically when all windows of a colour that day are marked done; app asks before using an offcut.
Learning: sample rows are `[Wo, H, type, n, cordDelta, fix]` oldest→newest (`fix` bit 1 = intervals corrected by hand, bit 2 = cord). Intervals (outside `N_FIXED` heights): the latest hand correction of the same type within 1 cm wins, else 7 nearest (newest wins ties). Cord: formula, unless 3 hand corrections nearby agree (the notebook does not improve cord).
Done windows are frozen: `fz` on the record keeps the numbers and prices of that moment (`freeze`/`isFrozen` in engine.js); editing the window's own data changes only what was edited, keeps the old prices (except a changed material/type), and re-freezes it.
Offcuts: always save through `saveStock` — removals are kept in `stockDel` and `mergePrices` (store.js) unions both devices; other prices/settings are newest-wins.
