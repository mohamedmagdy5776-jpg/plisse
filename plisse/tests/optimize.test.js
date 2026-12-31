import { planBars } from '../js/optimize.js';
let ok = 0, bad = 0; const T = (n, c) => { c ? ok++ : bad++; console.log((c ? '✓ ' : '✗ ') + n); };
// 6 قطع 200 + 3 قطع 240: الأحسن 240+200+200 = 640+1.5 ≤ 646.5 → 3 أعواد
const p = [...Array(6)].map(() => ({ len: 200, label: 'a' })).concat([...Array(3)].map(() => ({ len: 240, label: 'b' })));
const r = planBars(p);
T('3 أعواد', r.count === 3);
T('كل القطع اتحطت', r.bars.reduce((s, b) => s + b.cuts.length, 0) === 9);
T('مفيش عود زاد عن 646', r.bars.every(b => b.cuts.reduce((s, c) => s + c.len + 0.5, 0) - 0.5 <= 646 + 1e-9));
const r2 = planBars([{ len: 646, label: 'x' }, { len: 647, label: 'y' }]);
T('646 تدخل بالظبط و647 طويلة', r2.count === 1 && r2.tooLong.length === 1);
// عشوائي: مقارنة بالحد الأدنى النظري
let worst = 0; for (let k = 0; k < 50; k++) { const q = [...Array(30)].map(() => ({ len: 80 + Math.round(Math.random() * 1500) / 10, label: '' })); const R = planBars(q); const lb = Math.ceil(q.reduce((s, x) => s + x.len + 0.5, 0) / 646.5); worst = Math.max(worst, R.count - lb); if (R.bars.some(b => b.rest < -1e-9)) bad++; }
T('قريب من أقل عدد ممكن (فرق ' + worst + ')', worst <= 1);
console.log(`${ok} ✓  ${bad} ✗`);
const g = [97.5, 97.5, 127.5, 127.5, 137.5, 137.5, 194, 194, 194, 194, 204, 204].map(len => ({ len, label: '' }));
const G = planBars(g); console.log((G.count === 3 ? '✓' : '✗') + ' مثال الرمادي 3 أعواد بدل 4 (' + G.count + ')');
let big = [...Array(60)].map(() => ({ len: 80 + Math.round(Math.random() * 1500) / 10, label: '' })); let t0 = Date.now(); planBars(big); console.log('60 قطعة في ' + (Date.now() - t0) + 'ms');
import { planPaired } from '../js/optimize.js';
const pp = planPaired(g, { bar: 650, kerf: 0.5, trim: 2 });
console.log((pp.bars.every(b => b.x2) ? '✓' : '✗') + ' كل القطع اتقسمت أزواج');
console.log((pp.bars.reduce((s, b) => s + b.cuts.length * (b.x2 ? 2 : 1), 0) === 12 ? '✓' : '✗') + ' 12 قطعة طلعت كلها · ' + pp.count + ' عود');
const odd = planPaired([{ len: 200, label: 'a' }, { len: 200, label: 'b' }, { len: 150, label: 'c' }], {});
console.log((odd.bars.length === 2 && odd.count === 3 ? '✓' : '✗') + ' القطعة الفردية لوحدها');
// «مثبت» مايتقالش بحد أدنى غلط لما الوقت يخلص بدري
import { solveExact } from '../js/exact.js';
let sd = 5; const rnd = () => (sd = (sd * 1103515245 + 12345) % 2147483648) / 2147483648; let wrong = 0, full = 0;
for (let i = 0; i < 6; i++) { const q = [...Array(24)].map(() => ({ len: 80 + Math.round(rnd() * 1500) / 10, label: '' })), best = planBars(q); if (!best.proven) continue;
  for (const ms of [15, 4000]) { const e = await solveExact(q, {}, [], ms); if (e && (e.lb > best.count || (e.proven && e.count > best.count))) wrong++; if (e && ms === 4000 && e.proven) full++; } }
T('الحد الأدنى عمره ما يعدّي الحل الأحسن', wrong === 0); T('ولما الوقت يكفي بيثبت (' + full + ')', full > 0);
const cutOff = await solveExact(g, {}, [{ id: 's', len: 300 }], 0.001); T('فضلات + وقت خلص: مش مثبت', !cutOff || !cutOff.proven);
process.exit(bad ? 1 : 0);
