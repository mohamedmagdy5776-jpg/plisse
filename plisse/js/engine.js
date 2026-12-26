// المعادلات الأم — كل الحسابات هنا، من غير أي واجهة. الوحدة: سم.
export const MATS = { screen: { ps: 2.9 }, cell: { ps: 2.9 }, curtain: { ps: 2.9 }, blackout: { ps: 1 } };
export const PRICE_DEFAULTS = { screen: 55, cell: 95, curtain: 270, blackout: 500, kit1: 35, kit2: 60, strip1: 16, strip2: 32, cordm: 1.25, perim: 64.25, inl: 108, mag: 70 };
const ceil10 = x => Math.ceil(x / 10) * 10;
export const tcode = w => (w.type === 'single' ? 0 : 2);

// samples = [[العرض, الارتفاع, النوع, عدد المسافات, فرق الخيط], ...] — من ملف الخبرة (الـ AI) أو من الدفتر
export function suggestN(H, tc, samples) {
  const av = H - 11;
  const near = samples.map(r => [Math.abs(r[1] - H) + (r[2] === tc ? 0 : 1.5), r]).sort((a, b) => a[0] - b[0]).slice(0, 7).filter(x => x[0] <= 6);
  if (near.length >= 3) {
    const c = {};
    near.forEach(([d, r]) => { const n = Math.round(r[3] * av / (r[1] - 11)); c[n] = (c[n] || 0) + 1 / (1 + d); });
    const best = +Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
    if (best >= 2 && av / best <= 35.5) return { n: best, src: 'exp' };
  }
  return { n: Math.max(2, Math.ceil(av / 35)), src: 'formula' };
}
export function suggestCord(Wo, H, tc, samples) {
  const near = samples.map(r => [Math.abs(r[0] - Wo) / 2 + Math.abs(r[1] - H) / 4 + (r[2] === tc ? 0 : 2), r[4]]).sort((a, b) => a[0] - b[0]).slice(0, 5).filter(x => x[0] <= 6);
  if (near.length < 3) return 0;
  const c = {}; near.forEach(([, v]) => (c[v] = (c[v] || 0) + 1));
  const [v, k] = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
  return k >= 3 ? +v : 0;
}

// w = {type:'single'|'double', mat, mat2, motion:'mid'|'full', mag, w, h, qty, ov:{n,cord,pl}}
export function calc(w, samples) {
  const Wo = +w.w || 0, H = +w.h || 0, q = +w.qty || 1, two = w.type === 'double', sets = two ? 2 : 1, inlN = +w.inl || sets, tc = tcode(w); // inlN: عدد أعواد inL في الشباك (1 أو 2)
  const sn = suggestN(H, tc, samples), n = Math.max(2, w.ov?.n || sn.n), av = H - 11;
  const sp = Math.floor(av / n * 10) / 10, N = n + 1, L = H - 6;
  const cd = suggestCord(Wo, H, tc, samples), base = ceil10(2 * (L + Wo + 10)), longLen = w.ov?.cord || base + cd;
  const pleats = m => { const all = Math.ceil(Wo / MATS[m].ps); return two && w.motion === 'mid' ? Math.ceil(all / 2) : all; };
  const pl = w.ov?.pl || pleats(w.mat), pl2 = two ? pleats(w.mat2 || w.mat) : null;
  return {
    Wo, H, q, sets, inlN, n, nsrc: w.ov?.n ? 'edit' : sn.src, sp, N, av, over35: sp > 35,
    rows: [['W', Wo - 2.5, 2 * q], ['L', L, 2 * q], ['inL', H - 8, inlN * q], ['strip', H - 3, 2 * sets * q]],
    nLong: Math.floor(N / 2) * sets * q, nShort: (N % 2) * sets * q, longLen, shortLen: longLen / 2, cd, base, pl, pl2,
    area: Wo * H / 1e4 * q
  };
}

// تكلفة التصنيع بس (الربح بيتحسب بره البرنامج)
export function cost(w, c, P) {
  const two = w.type === 'double', k = two ? 2 : 1;
  const fabRate = two ? (P[w.mat] + P[w.mat2 || w.mat]) / (w.motion === 'mid' ? 2 : 1) : P[w.mat];
  const lines = [];
  const add = (key, qty, unit, price) => lines.push({ key, qty, unit, price, total: qty * price });
  add('fabric', c.area, 'm2', fabRate);                                   // الخامة بالمتر المربع
  add('kit', c.q, 'pc', P['kit' + k]);                                     // المجمعات ثابتة للشباك
  add('cord', (c.nLong * c.longLen + c.nShort * c.shortLen) / 100, 'm', P.cordm); // أمتار الخيط × سعر المتر
  if (two && w.mag) add('mag', c.H / 100 * c.q, 'm', P.mag);              // المغناطيس على الارتفاع
  add('strip', c.H / 100 * c.q, 'm', P['strip' + k]);                      // الشريط على الارتفاع
  add('perim', 2 * (c.Wo + c.H) / 100 * c.q, 'm', P.perim);                // ألومنيوم المحيط من مقاس الشباك (بالهالك)
  add('inl', c.H / 100 * (c.inlN || c.sets) * c.q, 'm', P.inl);                         // ألومنيوم inL
  return { lines, total: lines.reduce((a, l) => a + l.total, 0) };
}
