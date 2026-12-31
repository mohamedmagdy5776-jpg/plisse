// المزامنة مع الدرايف عن طريق Google Apps Script (شغال باسم صاحب الدرايف على طول)
// مفيش تسجيل دخول ولا بيخلص كل ساعة: كل جهاز بيتربط مرة واحدة بلينك الربط
import { store, mergeRecords, mergePrices } from './store.js';
import { logErr } from './diag.js';
const LK = 'plisse.link';
let link = (() => { try { return JSON.parse(localStorage.getItem(LK)); } catch { return null; } })(); // {url, key}
let onStatus = () => {}, busy = false, again = false, timer = null, fails = 0;

// لينك الربط: ...#link=<url>|<key>
function readHash() {
  const m = /#link=([^&]+)/.exec(location.hash); if (!m) return;
  const [url, key] = decodeURIComponent(m[1]).split('|');
  if (/^https:\/\/script\.google(usercontent)?\.com\//.test(url) && key) { link = { url, key }; localStorage.setItem(LK, JSON.stringify(link)); store.ui.lastSync = 0; store.saveUI(); }
  history.replaceState(null, '', location.pathname + location.search);
}
export function initSync(cb) {
  onStatus = cb; readHash();
  addEventListener('hashchange', () => { if (/#link=/.test(location.hash)) { readHash(); location.reload(); } });
  if (!link) { onStatus('off'); return; }
  addEventListener('online', () => syncNow());
  document.addEventListener('visibilitychange', () => syncNow());
  setInterval(() => syncNow(), 20000);
  syncNow();
}
export const isLinked = () => !!link;
export function signIn() { const v = prompt('الصق لينك الربط هنا'); if (!v) return; const h = v.slice(v.indexOf('#')); location.hash = h; readHash(); if (link) location.reload(); }
export function signOut() {}
export const reconnect = () => syncNow();
export const pending = () => store.records.filter(r => r.kind !== 'dev' && (r.updatedAt || 0) > (store.ui.sentAt || 0)).length;
export function syncSoon() { clearTimeout(timer); timer = setTimeout(syncNow, 1000); }
export async function syncNow() {
  if (!link) return;
  if (busy) { again = true; return; }
  if (!navigator.onLine) { onStatus('err'); return; }
  busy = true; onStatus('syncing');
  const sentAt = Date.now(), since = store.ui.lastSync || 0;
  const changed = store.records.filter(r => !since || (r.updatedAt || 0) > (store.ui.sentAt || 0));
  try {
    const r = await fetch(link.url, { method: 'POST', body: JSON.stringify({ key: link.key, since, records: changed, prices: store.prices, expAt: store.expertise?.updatedAt || 0 }) });
    const d = await r.json();
    if (d.error === 'key') { busy = false; logErr('sync', 'badkey'); onStatus('badkey'); return; }
    if (d.error) throw new Error(d.error);
    if (d.records?.length) { store.records = mergeRecords(store.records, d.records); store.saveRecords(); }
    if (d.prices) { const m = mergePrices(store.prices, d.prices); if (m.prices !== store.prices) { store.prices = m.prices; store.savePrices(); } if (m.push) again = true; }
    if (d.expertise) { store.expertise = d.expertise; store.saveExp(); }
    store.ui.lastSync = d.now; store.ui.sentAt = sentAt; store.saveUI(); fails = 0;
    onStatus('ok', d.records?.filter(r => r.kind !== 'dev').length);
  } catch (e) { console.warn(e); fails++; if (!(e instanceof TypeError) || fails === 3) logErr('sync', e); /* قطعة نت عابرة مش عطل: بتتسجل لو اتكررت 3 مرات ورا بعض */ onStatus('err'); setTimeout(syncNow, Math.min(60000, 3000 * fails)); }
  busy = false;
  if (again) { again = false; setTimeout(syncNow, 500); }
}
