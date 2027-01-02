// المعادلات الأم — كل الحسابات هنا، من غير أي واجهة. الوحدة: سم.
export const MATS = { screen: { ps: 2.9, look: 'screen' }, cell: { ps: 2.9, look: 'cell' }, curtain: { ps: 2.9, look: 'curtain' }, blackout: { ps: 1, look: 'blackout' } };
const BASE_MATS = JSON.parse(JSON.stringify(MATS));
// المعادلات اللي تتعدل من تبويب «المعادلات» (بتتزامن مع الدرايف)
export const FORM_DEFAULTS = { dW: 2.5, dL: 6, dI: 8, dS: 3, hole: 11, maxSp: 35, tolSp: 35.5, minN: 2, cordAdd: 10, cordRound: 10 };
export const FORM = { ...FORM_DEFAULTS };
// o = {..أرقام, mats: {id: {ps, name, look}}}
export function setForm(o = {}) {
  Object.keys(FORM).forEach(k => delete FORM[k]); Object.assign(FORM, FORM_DEFAULTS);
  Object.keys(FORM_DEFAULTS).forEach(k => { if (o[k] !== undefined && o[k] !== '' && isFinite(+o[k])) FORM[k] = +o[k]; });
  Object.keys(MATS).forEach(k => delete MATS[k]); Object.assign(MATS, JSON.parse(JSON.stringify(BASE_MATS)));
  Object.entries(o.mats || {}).forEach(([id, m]) => { if (m && m.deleted) { if (!BASE_MATS[id]) delete MATS[id]; return; } MATS[id] = Object.assign({ look: 'curtain' }, MATS[id], m, { ps: +m.ps > 0 ? +m.ps : (MATS[id]?.ps || 2.9) }); });
}
export const PRICE_DEFAULTS = { screen: 55, cell: 95, curtain: 270, blackout: 500, kit1: 35, kit2: 60, strip1: 16, strip2: 32, cordm: 1.25, perim: 64.25, inl: 108, mag: 70 };
const ceil10 = x => Math.ceil(x / (FORM.cordRound || 1)) * (FORM.cordRound || 1);
// أطوال خيط بتتكتب برقم أسهل للي بيقطع (قرار Mo): المعادلة → الطول. لأطول بس، عمره ما يقصر عن المعادلة
export const CORD_EASY = { 390: 400 };
const cordBase = x => { const c = ceil10(x); return CORD_EASY[c] || c; };
export const tcode = w => (w.type === 'single' ? 0 : 2);

// samples = [[العرض, الارتفاع, النوع, عدد المسافات, فرق الخيط, تصليح؟], ...] مرتبة من الأقدم للأحدث — من ملف الخبرة (الـ AI) أو من الدفتر
// تصليح: 0 = لا · 1 = المسافات اتصلّحت بالإيد · 2 = الخيط · 3 = الاتنين
export const FIX_N = 1, FIX_CORD = 2;
export const fixFlag = r => (r.ov?.n ? FIX_N : 0) | (r.ov?.cord ? FIX_CORD : 0);
// الأقرب الأول، ولو نفس القرب: الأحدث الأول
const nearest = list => list.sort((a, b) => a[0] - b[0] || b[2] - a[2]);
export const suggestN = (H, tc, samples) => { const { n, src } = explainN(H, tc, samples); return { n, src }; };
// ارتفاعات الدفتر فيها بيعمل مسافات أكتر من «المتاح ÷ أقصى مسافة»: [من, لحد, أقل عدد]. 151 في الدفتر 5 · 181–186 تقدير بين 172 (5) و190 (6)، ووافق عليهم Mo
export const N_BANDS = [[148, 151, 5], [181, 186, 6]];
// ارتفاعات عدد مسافاتها ثابت بقرار Mo (الدفتر فيها مرة 6 ومرة 7): [من, لحد, العدد]. بتكسب التعلّم، وتعديل الشباك نفسه بالإيد بس اللي بيغيّرها
export const N_FIXED = [[205, 213, 7]];
const formulaN = H => Math.max(FORM.minN, Math.ceil((H - FORM.hole) / FORM.maxSp), ...N_BANDS.filter(([a, b]) => H >= a && H <= b).map(x => x[2]));
// نفس الاقتراح ومعاه السبب (شاشة المطوّر بتعرضه): why = rule | fix | vote | formula
export function explainN(H, tc, samples) {
  const rule = N_FIXED.find(([a, b]) => H >= a && H <= b);
  if (rule) return { n: Math.max(FORM.minN, rule[2]), src: 'formula', why: 'rule', near: [], votes: {} };
  const av = H - FORM.hole;
  const all = nearest(samples.map((r, i) => [Math.abs(r[1] - H) + (r[2] === tc ? 0 : 1.5), r, i]));
  // تصليح بالإيد لنفس النوع وفي حدود 1 سم: آخر تصليح يكسب على طول
  const fx = all.find(([d, r]) => (r[5] & FIX_N) && r[2] === tc && d <= 1);
  if (fx && fx[1][3] >= FORM.minN && av / fx[1][3] <= FORM.tolSp) return { n: fx[1][3], src: 'exp', why: 'fix', near: [{ d: fx[0], r: fx[1], n: fx[1][3] }], votes: {} };
  const near = all.slice(0, 7).filter(x => x[0] <= 6), list = near.map(([d, r]) => ({ d, r, n: Math.round(r[3] * av / (r[1] - FORM.hole)), w: 1 / (1 + d) }));
  let votes = {};
  if (near.length >= 3) {
    const c = votes; list.forEach(x => (c[x.n] = (c[x.n] || 0) + x.w));
    const best = +Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
    if (best >= FORM.minN && av / best <= FORM.tolSp) return { n: best, src: 'exp', why: 'vote', near: list, votes };
  }
  return { n: formulaN(H), src: 'formula', why: 'formula', near: list, votes };
}
export const suggestCord = (Wo, H, tc, samples) => explainCord(Wo, H, tc, samples).cd;
export function explainCord(Wo, H, tc, samples) {
  // الدفتر مابيفيدش في الخيط (المعادلة لوحدها أدق)، فبنمشي بالمعادلة لحد ما يبقى فيه 3 تصليحات بالإيد متفقين
  const near = nearest(samples.map((r, i) => [Math.abs(r[0] - Wo) / 2 + Math.abs(r[1] - H) / 4 + (r[2] === tc ? 0 : 2), r[4], i, r[5]]).filter(x => x[3] & FIX_CORD)).slice(0, 5).filter(x => x[0] <= 6);
  if (near.length < 3) return { cd: 0, near: near.length };
  const c = {}; near.forEach(([, v]) => (c[v] = (c[v] || 0) + 1));
  const [v, k] = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
  return { cd: k >= 3 ? +v : 0, near: near.length };
}

// w = {type:'single'|'double', mat, mat2, motion:'mid'|'full', mag, w, h, qty, ov:{n,cord,pl}}
// لو الشباك «تم» وأرقامه متثبتة: بيرجّع الأرقام اللي اتعمل بيها، مهما التعلّم أو المعادلات اتغيروا
export function calc(w, samples) { return isFrozen(w) ? thaw(w) : w.done && w.fz ? amend(w, samples) : calcLive(w, samples); }
function calcLive(w, samples) {
  const Wo = +w.w || 0, H = +w.h || 0, q = +w.qty || 1, two = w.type === 'double', sets = two ? 2 : 1, inlN = +w.inl || sets, tc = tcode(w); // inlN: عدد أعواد inL في الشباك (1 أو 2)
  const sn = suggestN(H, tc, samples), n = Math.max(FORM.minN, w.ov?.n || sn.n), av = H - FORM.hole;
  const sp = Math.floor(av / n * 10) / 10, N = n + 1, L = H - FORM.dL;
  const cd = suggestCord(Wo, H, tc, samples), base = cordBase(2 * (L + Wo + FORM.cordAdd)), longLen = w.ov?.cord || base + cd;
  const pleats = m => { const all = Math.ceil(Wo / (MATS[m]?.ps || 2.9)); return two && w.motion === 'mid' ? Math.ceil(all / 2) : all; };
  const pl = w.ov?.pl || pleats(w.mat), pl2 = two ? pleats(w.mat2 || w.mat) : null;
  return {
    Wo, H, q, sets, inlN, n, nsrc: w.ov?.n ? 'edit' : sn.src, sp, N, av, over35: sp > FORM.maxSp,
    rows: [['W', Wo - FORM.dW, 2 * q], ['L', L, 2 * q], ['inL', H - FORM.dI, inlN * q], ['strip', H - FORM.dS, 2 * sets * q]],
    nLong: Math.floor(N / 2) * sets * q, nShort: (N % 2) * sets * q, longLen, shortLen: longLen / 2, cd, base, pl, pl2,
    area: Wo * H / 1e4 * q
  };
}

// تكلفة التصنيع بس (الربح بيتحسب بره البرنامج)
function rates(w, P) {
  const two = w.type === 'double', k = two ? 2 : 1, pr = m => +P[m] || 0;
  return [two ? (pr(w.mat) + pr(w.mat2 || w.mat)) / (w.motion === 'mid' ? 2 : 1) : pr(w.mat), P['kit' + k], P.cordm, P.mag, P['strip' + k], P.perim, P.inl];
}
export function cost(w, c, P) {
  const two = w.type === 'double', [fabRate, kit, cordm, mag, strip, perim, inl] = heldRates(w, P);
  const lines = [];
  const add = (key, qty, unit, price) => lines.push({ key, qty, unit, price, total: qty * price });
  add('fabric', c.area, 'm2', fabRate);                                   // الخامة بالمتر المربع
  add('kit', c.q, 'pc', kit);                                              // المجمعات ثابتة للشباك
  add('cord', (c.nLong * c.longLen + c.nShort * c.shortLen) / 100, 'm', cordm); // أمتار الخيط × سعر المتر
  if (two && w.mag) add('mag', c.H / 100 * c.q, 'm', mag);              // المغناطيس على الارتفاع
  add('strip', c.H / 100 * c.q, 'm', strip);                      // الشريط على الارتفاع
  add('perim', 2 * (c.Wo + c.H) / 100 * c.q, 'm', perim);                // ألومنيوم المحيط من مقاس الشباك (بالهالك)
  add('inl', c.H / 100 * (c.inlN || c.sets) * c.q, 'm', inl);                         // ألومنيوم inL
  return { lines, total: lines.reduce((a, l) => a + l.total, 0) };
}

// ---------- تثبيت أرقام الشباك بعد «تم» ----------
// fz = {k: بصمة بيانات الشباك, v: أرقام التقطيع, p: أسعار يومها}. لو بيانات الشباك نفسها اتغيرت، البصمة بتختلف والتثبيت القديم بيتلغي
const stamp = w => { const two = w.type === 'double', o = w.ov || {}; return [+w.w || 0, +w.h || 0, +w.qty || 1, two ? 2 : 1, w.mat, two ? (w.mat2 || w.mat) : '', two ? w.motion : '', two && w.mag ? 1 : 0, +w.inl || (two ? 2 : 1), o.n || 0, o.cord || 0, o.pl || 0].join('|'); };
export const isFrozen = w => !!(w.done && w.fz && w.fz.k === stamp(w));
export function freeze(w, samples, P) {
  const c = calc(w, samples), p = heldRates(w, P);
  w.fz = { k: stamp(w), v: [c.n, c.nsrc, c.sp, c.av, c.over35 ? 1 : 0, c.longLen, c.base, c.cd, c.pl, c.pl2, ...c.rows.map(r => r[1])], p };
  return w;
}
// تعديل شباك «تم»: اللي إنت عدّلته بس هو اللي يتغير، والباقي يفضل زي ما اتثبت
const same = (a, b, ...ix) => ix.every(i => a[i] === b[i]);
function heldRates(w, P) {
  const now = rates(w, P); if (!w.done || !w.fz) return now;
  const a = w.fz.k.split('|'), b = stamp(w).split('|'), type = same(a, b, 3), fab = type && same(a, b, 4, 5, 6);
  return w.fz.p.map((old, i) => (i === 0 ? fab : i === 1 || i === 4 ? type : true) ? old : now[i]);
}
function amend(w, samples) {
  const a = w.fz.k.split('|'), b = stamp(w).split('|'), live = calcLive(w, samples);
  if (!same(a, b, 0, 1, 3)) return live; // المقاس أو النوع اتغير: حساب جديد
  const c = thaw(w), o = w.ov || {}, mats = same(a, b, 4, 5, 6), S = c.sets * c.q;
  const pick = (i, k, f) => (+o[k] ? +o[k] : a[i] !== '0' ? live[f] : c[f]); // كان متصلّح بالإيد واتشال التصليح: نرجع للاقتراح
  c.nsrc = o.n ? 'edit' : a[9] !== '0' ? live.nsrc : c.nsrc;
  const n = Math.max(FORM.minN, pick(9, 'n', 'n')); if (n !== c.n) { c.n = n; c.sp = Math.floor(c.av / n * 10) / 10; c.over35 = c.sp > FORM.maxSp; }
  c.N = c.n + 1; c.nLong = Math.floor(c.N / 2) * S; c.nShort = (c.N % 2) * S;
  c.longLen = pick(10, 'cord', 'longLen'); c.shortLen = c.longLen / 2;
  c.pl = mats ? pick(11, 'pl', 'pl') : live.pl; if (!mats) c.pl2 = live.pl2;
  return c;
}
function thaw(w) {
  const [n, nsrc, sp, av, over, longLen, base, cd, pl, pl2, W, L, I, S] = w.fz.v, Wo = +w.w || 0, H = +w.h || 0, q = +w.qty || 1, sets = w.type === 'double' ? 2 : 1, inlN = +w.inl || sets, N = n + 1;
  return {
    Wo, H, q, sets, inlN, n, nsrc, sp, N, av, over35: !!over,
    rows: [['W', W, 2 * q], ['L', L, 2 * q], ['inL', I, inlN * q], ['strip', S, 2 * sets * q]],
    nLong: Math.floor(N / 2) * sets * q, nShort: (N % 2) * sets * q, longLen, shortLen: longLen / 2, cd, base, pl, pl2, area: Wo * H / 1e4 * q
  };
}
