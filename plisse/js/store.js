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
  upsert(r) { r.updatedAt = Date.now(); r.by = this.ui.device || r.by || ''; const i = this.records.findIndex(x => x.id === r.id); if (i < 0) this.records.push(r); else this.records[i] = r; this.saveRecords(); },
  live() { return this.records.filter(r => !r.deleted); }
};
// دمج: الأحدث يكسب لكل سجل
export function mergeRecords(a, b) {
  const m = new Map(); [...a, ...b].forEach(r => { const o = m.get(r.id); if (!o || (r.updatedAt || 0) > (o.updatedAt || 0)) m.set(r.id, r); });
  return [...m.values()];
}
