// ملخصات السجل: لكل عميل، لكل شهر، ولكل سنة. حساب بس، من غير واجهة.
// الشباك بيتحسب في الشهر بتاريخ الشغل (date)
export const periodOf = (r, len) => (/^\d{4}-\d{2}/.test(r.date || '') ? r.date.slice(0, len) : ''); // len: 7 شهر · 4 سنة
export function byPeriod(wins, len) {
  const m = new Map(); wins.forEach(r => { const k = periodOf(r, len); if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
  return [...m].sort((a, b) => (a[0] < b[0] ? 1 : -1)); // الأحدث الأول، واللي من غير تاريخ في الآخر
}
// get(r) → {c: من calc, k: من cost}
export function sumWins(wins, get) {
  const S = { n: 0, done: 0, single: 0, double: 0, area: 0, cost: 0, custs: 0, lines: {} }, names = new Set();
  wins.forEach(r => {
    const { c, k } = get(r); S.n += c.q; if (r.done) S.done += c.q; S[r.type === 'double' ? 'double' : 'single'] += c.q; S.area += c.area; S.cost += k.total;
    if ((r.cust || '').trim()) names.add(r.cust.trim());
    k.lines.forEach(l => { const o = S.lines[l.key] ??= { qty: 0, unit: l.unit, total: 0 }; o.qty += l.qty; o.total += l.total; });
  });
  S.custs = names.size; return S;
}
// القطع اللي بتتقطع مع بعض: نفس اليوم ونفس اللون ونفس العود (زي «أقصى استفادة») → [{prof: 'F'|'I', lens}]
export function barJobs(wins, get, colorKey) {
  const m = new Map();
  wins.forEach(r => get(r).c.rows.forEach(([piece, len, n]) => {
    if (piece === 'strip') return; const prof = piece === 'inL' ? 'I' : 'F', k = [prof, r.date, colorKey(r)].join('|');
    if (!m.has(k)) m.set(k, { prof, lens: [] }); const L = m.get(k).lens; for (let q = 0; q < n; q++) L.push(Math.round(len * 100) / 100);
  }));
  return [...m.values()].map(j => ({ prof: j.prof, lens: j.lens.sort((a, b) => b - a) }));
}
