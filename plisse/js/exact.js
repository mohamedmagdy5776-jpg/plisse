// السولفر الرياضي: Cutting Stock بالأنماط (Gilmore–Gomory) + HiGHS
// الهدف بالترتيب: (1) أقل أعواد جديدة  (2) استخدم الفضلات المؤكدة  (3) لمّ الهالك (بعدين في optimize.js)
// بيرجّع الحل + حد أدنى مثبت (LP)، فنعرف: الحل مثبت ولا فاضل فرق قد إيه
import { planBars, lowerBound } from './optimize.js';
const U = 10, EPS = 1e-4;
let H = null;
async function highs() {
  if (!H) { const m = await import('./vendor/highs.mjs'); H = await m.default({ locateFile: f => new URL('./vendor/' + f, import.meta.url).href }); }
  return H;
}
// شنطة محدودة: أحسن مجموعة قطع (بأعداد محدودة) في سعة cap — DP بالمللي
function knapsack(types, vals, cap) {
  const parts = []; // تقسيم ثنائي للأعداد
  types.forEach((t, i) => { let n = t.d, k = 1; while (n > 0) { const m = Math.min(k, n); parts.push({ i, m, w: t.w * m, v: vals[i] * m }); n -= m; k *= 2; } });
  const best = new Float64Array(cap + 1), from = new Int32Array(cap + 1).fill(-1), prev = [];
  parts.forEach((p, j) => { const keep = new Int8Array(cap + 1); for (let c = cap; c >= p.w; c--) if (best[c - p.w] + p.v > best[c] + 1e-12) { best[c] = best[c - p.w] + p.v; keep[c] = 1; } prev.push(keep); });
  let c = 0; for (let x = 1; x <= cap; x++) if (best[x] > best[c] + 1e-12) c = x;
  const a = new Array(types.length).fill(0);
  for (let j = parts.length - 1; j >= 0; j--) if (prev[j][c]) { a[parts[j].i] += parts[j].m; c -= parts[j].w; }
  return { a, v: a.reduce((s, n, i) => s + n * vals[i], 0) };
}
function lp(cols, types, bins, integer) {
  const v = cols.map((_, j) => 'x' + j);
  let s = 'Minimize\n obj: ' + cols.map((c, j) => `${c.cost >= 0 ? '+' : '-'} ${Math.abs(c.cost)} ${v[j]}`).join(' ') + '\nSubject To\n';
  types.forEach((t, i) => { const terms = cols.map((c, j) => (c.a[i] ? `+ ${c.a[i]} ${v[j]}` : '')).filter(Boolean); s += ` d${i}: ${terms.join(' ') || '0 x0'} >= ${t.d}\n`; });
  bins.forEach((b, k) => { if (b.ub == null) return; const terms = cols.map((c, j) => (c.bin === k ? `+ 1 ${v[j]}` : '')).filter(Boolean); if (terms.length) s += ` u${k}: ${terms.join(' ')} <= ${b.ub}\n`; });
  s += 'Bounds\n' + v.map(x => ` 0 <= ${x}`).join('\n') + '\n' + (integer ? 'General\n ' + v.join(' ') + '\n' : '') + 'End\n';
  return s;
}
// pieces=[{len,...}] · stock=[{id,len}] الفضلات اللي اتأكدت
export async function solveExact(pieces, { bar = 650, kerf = 0.5, trim = 2 } = {}, stock = [], ms = 4000) {
  const k = Math.round(kerf * U), capNew = Math.round((bar - 2 * trim + kerf) * U);
  const byW = new Map(); pieces.forEach(p => { const w = Math.round(p.len * U) + k; if (w > capNew) return; if (!byW.has(w)) byW.set(w, []); byW.get(w).push(p); });
  const types = [...byW.entries()].sort((a, b) => b[0] - a[0]).map(([w, list]) => ({ w, d: list.length, list }));
  if (!types.length) return null;
  const bins = [{ cap: capNew, cost: 1, ub: null }].concat(stock.map(s => ({ cap: Math.round((s.len - trim + kerf) * U), cost: -EPS, ub: 1, stock: s })));
  const cols = [], key = new Set(), add = (bin, a) => { const kk = bin + ':' + a.join(','); if (key.has(kk) || !a.some(Boolean)) return false; key.add(kk); cols.push({ bin, a, cost: bins[bin].cost }); return true; };
  types.forEach((t, i) => { const a = types.map(() => 0); a[i] = Math.min(t.d, Math.floor(capNew / t.w)); add(0, a); });
  const H = await highs(), t0 = Date.now();
  let z = null, it = 0, full = false; // full: مفيش نمط جديد يحسّن، يعني الحد الأدنى صحيح
  while (Date.now() - t0 < ms * 0.6 && it++ < 300) {
    const r = H.solve(lp(cols, types, bins, false));
    if (r.Status !== 'Optimal') break;
    z = r.ObjectiveValue;
    const rows = r.Rows, pi = types.map((_, i) => Math.max(0, rows.find(x => x.Name === 'd' + i)?.Dual || 0));
    let added = 0;
    bins.forEach((b, bi) => { if (b.cap <= 0) return; const sg = b.ub == null ? 0 : Math.min(0, rows.find(x => x.Name === 'u' + bi)?.Dual || 0);
      // في الفضلات: لو القيمة متساوية، نفضّل اللي يملا الفضلة أكتر (عشان تتستخدم)
      const vals = b.ub == null ? pi : pi.map((p, i) => p + 1e-7 * types[i].w / b.cap);
      const kn = knapsack(types, vals, b.cap), real = kn.a.reduce((t, n, i) => t + n * pi[i], 0);
      if (real - b.cost + sg > 1e-9 && add(bi, kn.a)) added++; });
    if (!added) { full = true; break; }
  }
  if (z == null) return null;
  // لو الوقت خلص قبل ما الأنماط تكمل، z مش حد أدنى ومايتبنيش عليه «مثبت»
  const lpBound = !full ? 0 : Math.max(0, Math.ceil(z + EPS * stock.length - 1e-6));
  // الحل الصحيح (Integer) على الأنماط اللي اتولدت
  const r = H.solve(lp(cols, types, bins, true), { time_limit: Math.max(0.5, (ms - (Date.now() - t0)) / 1000), mip_rel_gap: 0 });
  if (!r.Columns) return null;
  const use = cols.map((c, j) => Math.round(r.Columns['x' + j]?.Primal || 0));
  // نوزّع القطع الحقيقية على الأنماط ونشيل الزيادة
  const pool = types.map(t => [...t.list]), newBars = [], stockBars = [];
  // الفضلات الأول تاخد قطعها، والأعواد الجديدة تاخد الباقي
  [...cols.keys()].sort((x, y) => (cols[y].bin ? 1 : 0) - (cols[x].bin ? 1 : 0)).forEach(j => { const c = cols[j]; for (let n = 0; n < use[j]; n++) { const cuts = []; c.a.forEach((cnt, i) => { for (let q = 0; q < cnt && pool[i].length; q++) cuts.push(pool[i].shift()); }); if (!cuts.length) continue; (c.bin ? stockBars : newBars).push({ cuts, bin: bins[c.bin] }); } });
  if (pool.some(p => p.length)) return null; // احتياط: لو حاجة ماتوزعتش نرجع للطريقة العادية
  // الهدف التالت: نفس عدد الأعواد الجديدة، والهالك يتلم (planBars بيعمل ده) لو مايزودش
  const newPieces = newBars.flatMap(b => b.cuts), re = planBars(newPieces, { bar, kerf, trim });
  const count = Math.min(newBars.length, re.count);
  const r1 = x => Math.round(x * 10) / 10;
  const sb = stockBars.map(b => { const used = b.cuts.reduce((s, c) => s + c.len, 0); return { cuts: b.cuts.sort((x, y) => y.len - x.len), used: r1(used), rest: r1(b.bin.stock.len - trim - used - b.cuts.length * kerf + kerf), stock: b.bin.stock }; });
  const nb = re.count <= newBars.length ? re.bars : newBars.map(b => { const used = b.cuts.reduce((s, c) => s + c.len, 0); return { cuts: b.cuts, used: r1(used), rest: r1(bar - 2 * trim - used - b.cuts.length * kerf + kerf) }; });
  const lb = Math.max(lpBound, stock.length ? 0 : lowerBound(pieces, { bar, kerf, trim }));
  const known = full || !stock.length;
  return { bars: nb, stockBars: sb, count, lb: known ? lb : null, proven: known && count <= lb, gap: known ? Math.max(0, count - lb) : null, useStock: sb.map(b => b.stock) };
}
