// أقصى استفادة: ترتيب تقطيع القطع على أعواد الألومنيوم بأقل هالك
// العود: طول L، بيتشال من أوله trim ومن آخره trim، وكل قطعة بتاكل kerf من المنشار
// pieces = [{len, label}] → bars = [{cuts:[piece], used, rest}]
const U = 10; // بنحسب بالمللي عشان الدقة
const memo = new Map();
export function planBars(pieces, opts = {}) {
  const key = JSON.stringify([pieces, opts]); if (memo.has(key)) return memo.get(key);
  const r = plan(pieces, opts); if (memo.size > 200) memo.clear(); memo.set(key, r); return r;
}
// أقل عدد أعواد من غير ترتيب الهالك (ده اللي بياخد وقت) — plan و countBars بيبدأوا من هنا
function fewest(pieces, { bar = 650, kerf = 0.5, trim = 2 } = {}, ms = 700) {
  const cap = Math.round((bar - 2 * trim + kerf) * U), k = Math.round(kerf * U);
  const items = pieces.map((p, i) => ({ ...p, i, w: Math.round(p.len * U) + k }));
  const tooLong = items.filter(x => x.w > cap), rest = items.filter(x => x.w <= cap);
  const a = bestFill(rest, cap), b = ffd(rest, cap);
  let pick = (b.length < a.length || (b.length === a.length && maxRest(b, cap) > maxRest(a, cap))) ? b : a;
  const lb = Math.max(Math.ceil(rest.reduce((t, x) => t + x.w, 0) / cap), lowerBound(rest, { bar, kerf, trim }));
  let proven = pick.length === lb;
  for (let kk = lb; kk < pick.length; kk++) { const ex = exact(rest, cap, kk, 2000000, Date.now() + ms); if (ex) { pick = ex; proven = true; break; } if (ex === null) break; if (kk === pick.length - 1) proven = true; }
  return { pick, proven, lb, cap, rest, tooLong };
}
// العدد بس، لملخصات السجل: نفس عدد «أقصى استفادة» من غير رسم ولا فضلات
export function countBars(pieces, opts = {}, pair = false, ms = 700) {
  const one = list => { const r = fewest(list, opts, ms); return { count: r.pick.length, proven: r.proven }; };
  if (!pair) return one(pieces);
  const { half, single } = twins(pieces), A = one(half), B = one(single);
  return { count: A.count * 2 + B.count, proven: A.proven && B.proven };
}
function plan(pieces, opts = {}) {
  const { bar = 650, kerf = 0.5, trim = 2 } = opts, f = fewest(pieces, opts), { proven, lb, cap, rest, tooLong } = f; let pick = f.pick;
  // نفس عدد الأعواد، بس نلم الهالك كله في عود واحد عشان تطلع فضلة كبيرة تنفع بعدين
  if (pick.length > 1) {
    const k = pick.length, until = Date.now() + 400; let lo = 0, hi = Math.min(...pick.map(g => g.reduce((t, x) => t + x.w, 0))), best = null;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (Date.now() > until) break; const ex = exactCaps(rest, [...Array(k - 1).fill(cap), mid], 60000, until); if (ex) { best = ex; hi = mid; } else lo = mid + 1; }
    if (best) pick = best;
  }
  const bars = pick.map(g => {
    const cuts = g.sort((x, y) => y.len - x.len).map(({ w, i, ...p }) => p);
    const used = cuts.reduce((s, c) => s + c.len, 0), kerfs = cuts.length * kerf;
    return { cuts, used: r1(used), waste: r1(bar - used), rest: r1(bar - 2 * trim - used - kerfs + kerf) };
  }).sort((x, y) => x.rest - y.rest);
  const total = bars.length * bar, used = bars.reduce((s, b) => s + b.used, 0);
  return { bars, tooLong: tooLong.map(({ w, i, ...p }) => p), count: bars.length, eff: total ? used / total : 0, proven, lb };
}
const r1 = x => Math.round(x * 10) / 10;
const maxRest = (G, cap) => Math.max(0, ...G.map(g => cap - g.reduce((s, x) => s + x.w, 0)));
// First Fit Decreasing
function ffd(items, cap) {
  const G = [], left = [];
  [...items].sort((a, b) => b.w - a.w).forEach(x => { const j = left.findIndex(l => l >= x.w); if (j < 0) { G.push([x]); left.push(cap - x.w); } else { G[j].push(x); left[j] -= x.w; } });
  return G;
}
// كل عود: أحسن مجموعة قطع تملاه لآخره (subset-sum)، وبعدين اللي بعده
function bestFill(items, cap) {
  let left = [...items].sort((a, b) => b.w - a.w); const G = [];
  while (left.length) {
    const n = left.length, reach = new Int32Array(cap + 1).fill(-1); reach[0] = n; // reach[s] = آخر قطعة وصلت للمجموع s
    const from = new Int32Array(cap + 1).fill(-1);
    for (let j = 0; j < n; j++) { const w = left[j].w; for (let s = cap; s >= w; s--) if (reach[s] < 0 && reach[s - w] >= 0) { reach[s] = j; from[s] = s - w; } }
    let s = cap; while (s > 0 && reach[s] < 0) s--;
    const take = new Set(); for (let t = s; t > 0; t = from[t]) take.add(reach[t]);
    if (!take.size) take.add(0);
    G.push(left.filter((_, j) => take.has(j))); left = left.filter((_, j) => !take.has(j));
  }
  return G;
}

// بحث كامل: هل القطع تدخل في k أعواد؟ (بحد أقصى للمحاولات عشان مايهنجش)
function exact(items, cap, k, limit = 300000, until = Infinity) { return exactCaps(items, new Array(k).fill(cap), limit, until); }
function exactCaps(items, caps, limit, until = Infinity) {
  const k = caps.length, it = [...items].sort((a, b) => b.w - a.w), load = new Array(k).fill(0), who = new Array(it.length);
  let steps = 0;
  const go = j => {
    if (j === it.length) return true; if (++steps > limit || ((steps & 1023) === 0 && Date.now() > until)) return null;
    const seen = new Set();
    for (let b = 0; b < k; b++) {
      const key = load[b] + ':' + caps[b]; if (seen.has(key) || load[b] + it[j].w > caps[b]) continue; seen.add(key);
      load[b] += it[j].w; who[j] = b; const r = go(j + 1); load[b] -= it[j].w;
      if (r) return true; if (r === null) return null;
    }
    return false;
  };
  const res = go(0); if (!res) return res;
  const G = [...Array(k)].map(() => []); it.forEach((x, j) => G[who[j]].push(x));
  return G.filter(g => g.length);
}

// عودين مع بعض: القطع اللي ليها توأم بنفس الطول بتتقسم نصين متطابقين؛
// النص بيترتب على أعواد وكل عود منهم بيتقطع ×2 (عودين فوق بعض). القطع الفردية بتتقطع لوحدها.
function twins(pieces) {
  const by = new Map(); pieces.forEach(p => { const k = String(p.len); if (!by.has(k)) by.set(k, []); by.get(k).push(p); });
  const half = [], single = [];
  by.forEach(list => { for (let i = 0; i + 1 < list.length; i += 2) half.push({ ...list[i], label: list[i].label === list[i + 1].label ? list[i].label : `${list[i].label} / ${list[i + 1].label}`, who: list[i].who === list[i + 1].who ? list[i].who : `${list[i].who} / ${list[i + 1].who}` }); if (list.length % 2) single.push(list[list.length - 1]); });
  return { half, single };
}
export function planPaired(pieces, opts) {
  const { half, single } = twins(pieces);
  const A = planBars(half, opts), B = planBars(single, opts);
  const bars = A.bars.map(b => ({ ...b, x2: true })).concat(B.bars);
  const count = A.count * 2 + B.count, bar = opts.bar || 650, used = pieces.reduce((s, p) => s + p.len, 0) - B.tooLong.reduce((s, p) => s + p.len, 0) - A.tooLong.reduce((s, p) => s + 2 * p.len, 0);
  return { bars, tooLong: A.tooLong.concat(A.tooLong, B.tooLong), count, eff: count ? used / (count * bar) : 0, paired: true, proven: A.proven && B.proven, lb: A.lb * 2 + B.lb };
}

// الفضلات: كل فضلة بتتملى بأحسن قطع تدخل فيها، والباقي يتقطع من أعواد جديدة
// stock = [{id, len}] → {bars:[{cuts, rest, stock}], left:[pieces]}
export function fillStock(pieces, stock, { kerf = 0.5, trim = 2 } = {}) {
  const k = Math.round(kerf * U); let left = pieces.map((p, i) => ({ ...p, i, w: Math.round(p.len * U) + k })); const bars = [];
  [...stock].sort((a, b) => a.len - b.len).forEach(st => {
    const cap = Math.round((st.len - trim + kerf) * U); if (!left.length || cap <= 0) return;
    const fit = left.filter(x => x.w <= cap); if (!fit.length) return;
    const g = bestFill(fit, cap)[0]; if (!g || !g.length) return;
    const ids = new Set(g.map(x => x.i)); left = left.filter(x => !ids.has(x.i));
    const cuts = g.sort((x, y) => y.len - x.len).map(({ w, i, ...p }) => p), used = cuts.reduce((s, c) => s + c.len, 0);
    bars.push({ cuts, used: r1(used), rest: r1(st.len - trim - used - cuts.length * kerf + kerf), stock: st });
  });
  return { bars, left: left.map(({ w, i, ...p }) => p) };
}

// الحد الأدنى (Martello–Toth L2): أقل عدد أعواد مستحيل تنزل عنه، أقوى من مجرد (مجموع الأطوال ÷ العود)
export function lowerBound(pieces, { bar = 650, kerf = 0.5, trim = 2 } = {}) {
  const C = Math.round((bar - 2 * trim + kerf) * U), k = Math.round(kerf * U), w = pieces.map(p => Math.round(p.len * U) + k).filter(x => x <= C);
  if (!w.length) return 0;
  const L1 = Math.ceil(w.reduce((s, x) => s + x, 0) / C);
  let L2 = L1; const ks = [0, ...new Set(w.filter(x => x <= C / 2))];
  ks.forEach(kk => { let n1 = 0, n2 = 0, s2 = 0, s3 = 0; w.forEach(x => { if (x > C - kk) n1++; else if (x > C / 2) { n2++; s2 += x; } else if (x >= kk) s3 += x; }); L2 = Math.max(L2, n1 + n2 + Math.max(0, Math.ceil((s3 - (n2 * C - s2)) / C))); });
  return L2;
}
