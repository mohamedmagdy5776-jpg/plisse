// سجل الأعطال: بيمسك أي مشكلة تحصل في البرنامج ويحفظها على الجهاز (من غير أسماء عملاء ولا لينك الربط)
// app.js بينشر ملخص كل جهاز مع المزامنة، وشاشة المطوّر بتعرضه
const K = 'plisse.diag', MAX = 20;
let D; try { D = JSON.parse(localStorage.getItem(K)); } catch {}
if (!D || !D.id || !Array.isArray(D.errs)) D = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), errs: [] };
const save = () => { try { localStorage.setItem(K, JSON.stringify(D)); } catch {} };
save();
let ctx = () => ({});
export const setDiagCtx = f => { ctx = f; };
export const diagId = D.id;
export const diagErrs = () => D.errs;
// نشيل أي لينك من الرسالة (لينك الربط فيه المفتاح)
export const clean = s => String(s ?? '').replace(/#link=\S*/g, '#link').replace(/https?:\/\/[^\s)'"]+/g, u => u.split(/[?#|]/)[0].split('/').pop() || 'url').slice(0, 200);
export function addErr(list, e, now = Date.now()) {
  const o = list.find(x => x.k === e.k && x.m === e.m && x.s === e.s && x.v === e.v);
  if (o) { o.n++; o.t = now; o.view = e.view; } else list.push({ ...e, n: 1, t0: now, t: now });
  return list.sort((a, b) => b.t - a.t).slice(0, MAX);
}
// k: app = عطل في البرنامج · sync = المزامنة · store = الحفظ على الجهاز · solver = السولفر · file = ملف مانزلش
export function logErr(k, err) {
  try {
    const c = ctx(), at = /([\w-]+\.m?js)[^\s:]*:(\d+)/.exec(err?.stack || '');
    D.errs = addErr(D.errs, { k, m: clean(err?.message || err), s: at ? at[1] + ':' + at[2] : '', v: c.v || '', view: c.view || '' }); save();
  } catch {}
}
if (typeof addEventListener === 'function') {
  addEventListener('error', e => {
    if (e.target && e.target !== globalThis && (e.target.src || e.target.href)) { if (/^https?:/.test(e.target.src || e.target.href)) logErr('file', e.target.src || e.target.href); return; }
    if (/ResizeObserver/.test(e.message || '')) return;
    logErr('app', e.error || { message: e.message, stack: `${e.filename}:${e.lineno}` });
  }, true);
  addEventListener('unhandledrejection', e => logErr('app', e.reason || 'unhandledrejection'));
}
