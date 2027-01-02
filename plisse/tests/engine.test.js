// اختبارات المعادلات على شبابيك من الدفتر ومن حسابات Mo
import { calc, cost, freeze, isFrozen, suggestN, setForm, PRICE_DEFAULTS as P } from '../js/engine.js';
import { HISTORY as H } from '../js/history.js';
let ok = 0, bad = 0; const eq = (a, b, m) => { if (Math.abs(a - b) < 0.01) ok++; else { bad++; console.log('✗', m, a, '≠', b); } };
let w = { type: 'single', mat: 'screen', w: 96, h: 215, qty: 1 }, c = calc(w, H);
eq(c.rows[0][1], 93.5, 'W'); eq(c.rows[1][1], 209, 'L'); eq(c.rows[2][1], 207, 'inL'); eq(c.rows[3][1], 212, 'strip'); eq(c.longLen, 630, 'cord'); eq(c.n, 7, 'intervals'); eq(c.sp, 29.1, 'spacing'); eq(c.pl, 34, 'pleats');
w = { type: 'single', mat: 'screen', w: 100, h: 200, qty: 1 }; eq(cost(w, calc(w, H), P).total, 805.19, 'cost 100x200');
w = { type: 'double', mat: 'screen', mat2: 'curtain', motion: 'full', mag: true, w: 88, h: 203.5, qty: 1 }; eq(cost(w, calc(w, H), P).total, 1716.22, 'cost 88x203.5');
w = { type: 'single', mat: 'screen', w: 50, h: 40, qty: 1 }; eq(calc(w, H).N, 3, 'min 3 holes');
// تثبيت «تم»: التعلّم والأسعار والمعادلات يتغيروا والشباك مايتغيرش
for (const base of [{ type: 'single', mat: 'screen', w: 90, h: 203, qty: 2, ov: {} }, { type: 'double', mat: 'screen', mat2: 'curtain', motion: 'full', mag: true, w: 88, h: 203.5, qty: 1, inl: 1, ov: { n: 5 } }]) {
  const live = calc(base, H), tot = cost(base, live, P).total, r = freeze({ ...base, done: 1 }, H, P);
  const fix = [[90, 203, 0, 9, 0, 1]], P2 = { ...P, screen: 999, perim: 1 }; setForm({ dW: 9, dL: 9, maxSp: 20 });
  eq(JSON.stringify(calc(r, H.concat(fix))) === JSON.stringify(live), 1, 'frozen calc'); eq(cost(r, calc(r, H), P2).total, tot, 'frozen cost');
  eq(isFrozen({ ...r, note: 'x' }), 1, 'note keeps freeze'); eq(isFrozen({ ...r, h: 210 }), 0, 'new size drops freeze'); eq(isFrozen({ ...r, done: 0 }), 0, 'undo drops freeze'); setForm();
}
// تعديل شباك «تم»: بيتغير اللي اتعدل بس، وبأسعار يومها
{ const r = freeze({ type: 'single', mat: 'screen', w: 90, h: 203, qty: 1, ov: {}, done: 1 }, H, P), c0 = calc(r, H), S7 = H.concat([[90, 203, 0, 7, 0, 1]]), P2 = { ...P, perim: 999, cell: 1 };
  const e = { ...r, ov: { cord: 700 } }, c1 = calc(e, S7); eq(c1.n, c0.n, 'edit cord keeps n'); eq(c1.longLen, 700, 'edited cord');
  eq(cost(e, c1, P2).lines.find(l => l.key === 'perim').price, P.perim, 'edit keeps old price'); freeze(e, S7, P2); eq(isFrozen(e), 1, 're-frozen'); eq(calc(e, H).longLen, 700, 're-frozen cord');
  eq(calc({ ...e, ov: {} }, H).longLen, c0.longLen, 'clear cord fix'); const q = { ...r, qty: 2 }; eq(calc(q, S7).nLong, 2 * c0.nLong, 'edit qty');
  const m = { ...r, mat: 'cell' }; eq(cost(m, calc(m, H), P2).lines[0].price, 1, 'new material uses its price'); const h = { ...r, h: 100 }; eq(calc(h, H).rows[1][1], 94, 'new size recalculated'); }
// التعلّم: آخر تصليح بالإيد يكسب حتى لو قبله شبابيك كتير بنفس الارتفاع
const olds = Array(10).fill([90, 203, 0, 6, 0, 0]), F = (n, d = 0, f = 1) => [90, 203, 0, n, d, f];
eq(suggestN(203, 0, H.concat(olds, [F(7)])).n, 7, 'one fix wins'); eq(suggestN(203, 0, H.concat(olds, [F(7), F(6)])).n, 6, 'latest fix wins'); eq(suggestN(100, 0, H.concat([F(7)])).n, 3, 'far height untouched');
w = { type: 'single', mat: 'screen', w: 90, h: 203, qty: 1 };
eq(calc(w, H.concat([F(7, 10, 2), F(7, 10, 2)])).cd, 0, 'cord: 2 fixes not enough'); eq(calc(w, H.concat(Array(3).fill(F(7, 10, 2)))).cd, 10, 'cord: 3 fixes');
// ارتفاعات متفق عليها: 148–151 = 5 و181–186 = 6، واللي حواليها زي ما هي، والتصليح بالإيد لسه بيكسب
for (const tc of [0, 2]) for (const [h, n] of [[147.5, 4], [148, 5], [151, 5], [151.5, 5], [180.5, 5], [181, 6], [186, 6], [186.5, 6]]) eq(suggestN(h, tc, H).n, n, 'band ' + h);
eq(suggestN(150, 0, H.concat([[90, 150, 0, 4, 0, 1]])).n, 4, 'hand fix beats band');
// 205–213: دايمًا 7 حتى لو التعلّم بيقول 6، وتعديل الشباك نفسه بيكسب، واللي بره المدى زي ما هو
for (const tc of [0, 2]) for (const h of [205, 206.2, 207, 209, 212, 213]) eq(suggestN(h, tc, H.concat(Array(10).fill([90, h, tc, 6, 0, 1]))).n, 7, 'fixed 7 at ' + h);
eq(suggestN(204.5, 0, H).n, 6, '204.5 stays 6'); eq(calc({ type: 'single', mat: 'screen', w: 90, h: 207, qty: 1, ov: { n: 6 } }, H).n, 6, 'own edit beats fixed 7');
// الخيط: 390 بيبقى 400 (أسهل في القص)، و380 و410 زي ما هم، والتعديل بالإيد بيكسب
for (const [W, h, cord] of [[94, 94, 400], [91, 90.5, 380], [97, 100, 410], [96.5, 99.5, 400]]) { const x = calc({ type: 'single', mat: 'screen', w: W, h, qty: 1 }, H); eq(x.longLen, cord, `cord ${W}x${h}`); eq(x.shortLen, cord / 2, `short ${W}x${h}`); }
eq(calc({ type: 'single', mat: 'screen', w: 94, h: 94, qty: 1, ov: { cord: 390 } }, H).longLen, 390, 'own cord edit wins');
const hit = H.filter((r, i) => suggestN(r[1], r[2], H.filter((_, j) => j !== i)).n === r[3]).length; eq(hit >= 190, 1, 'notebook accuracy ' + hit);
console.log(`${ok} ✓  ${bad} ✗`); process.exit(bad ? 1 : 0);
