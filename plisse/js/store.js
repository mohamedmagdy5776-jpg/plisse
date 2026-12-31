// التخزين على الجهاز + الدمج مع الدرايف. كل شباك سجل لوحده بـ id و updatedAt.
import { logErr } from './diag.js';
const K = { recs: 'plisse.records', prices: 'plisse.prices', exp: 'plisse.expertise', ui: 'plisse.ui' };
const ld = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { logErr('store', e); return d; } };
const sv = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { logErr('store', e); } };
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const store = {
  records: ld(K.recs, []),           // [{id, cust, custId, date, updatedAt, deleted?, ...window}]
  prices: ld(K.prices, null),        // {values:{...}, updatedAt}
  expertise: ld(K.exp, null),        // ملف الـ AI {updatedAt, samples:[...], bands:[...]}
  ui: ld(K.ui, {}),
  saveRecords() { sv(K.recs, this.records); },
  savePrices() { sv(K.prices, this.prices); },
  saveExp() { sv(K.exp, this.expertise); },
  saveUI() { sv(K.ui, this.ui); },
  before: null, // app.js: بيثبّت أرقام الشباك «تم» قبل الحفظ
  upsert(r) { this.before?.(r); r.updatedAt = Date.now(); r.by = this.ui.device || r.by || ''; const i = this.records.findIndex(x => x.id === r.id); if (i < 0) this.records.push(r); else this.records[i] = r; this.saveRecords(); },
  live() { return this.records.filter(r => !r.deleted); }
};
// دمج: الأحدث يكسب لكل سجل
export function mergeRecords(a, b) {
  const m = new Map(); [...a, ...b].forEach(r => { const o = m.get(r.id); if (!o || (r.updatedAt || 0) > (o.updatedAt || 0)) m.set(r.id, r); });
  return [...m.values()];
}
// ---------- مخزن الفضلات ----------
// الفضلات جوه prices.values.stock، واللي اتشال منها رقمه في stockDel {id: وقت الشيل}. كده تعديلات جهازين بتتجمع ومحدش يمسح شغل التاني
export function withStockList(values, list, now = Date.now()) {
  const keep = new Set(list.map(x => x.id)), del = { ...(values.stockDel || {}) };
  (values.stock || []).forEach(x => { if (!keep.has(x.id)) del[x.id] = now; });
  return { ...values, stock: list, stockDel: del };
}
// الأسعار والإعدادات: الأحدث يكسب. الفضلات: اتحاد الاتنين ناقص اللي اتشال → {prices, push: لازم يتبعت تاني؟}
export function mergePrices(a, b, now = Date.now()) {
  if (!a || !b) return { prices: a || b || null, push: false };
  const [win, lose] = (b.updatedAt || 0) > (a.updatedAt || 0) ? [b, a] : [a, b], W = win.values || {}, L = lose.values || {};
  if (!L.stockDel) return { prices: win, push: false }; // نسخة قديمة من قبل الحماية: مانرجّعش منها فضلات اتستخدمت
  const del = { ...L.stockDel, ...(W.stockDel || {}) }, m = new Map();
  [...(L.stock || []), ...(W.stock || [])].forEach(x => { if (!del[x.id]) m.set(x.id, x); });
  const had = new Set((W.stock || []).map(x => x.id)), hadDel = W.stockDel || {};
  if (m.size === had.size && [...m.keys()].every(id => had.has(id)) && Object.keys(del).every(id => hadDel[id])) return { prices: win, push: false };
  return { prices: { values: { ...W, stock: [...m.values()], stockDel: del }, updatedAt: Math.max(now, (win.updatedAt || 0) + 1) }, push: true };
}
// رقم ثابت للفضلة: لو جهازين علّموا «تم» على نفس الشبابيك، الفضلة تتسجل مرة واحدة
export function hashId(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  return 'o' + (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
