// اختبارات المعادلات على شبابيك من الدفتر ومن حسابات Mo
import { calc, cost, PRICE_DEFAULTS as P } from '../js/engine.js';
import { HISTORY as H } from '../js/history.js';
let ok = 0, bad = 0; const eq = (a, b, m) => { if (Math.abs(a - b) < 0.01) ok++; else { bad++; console.log('✗', m, a, '≠', b); } };
let w = { type: 'single', mat: 'screen', w: 96, h: 215, qty: 1 }, c = calc(w, H);
eq(c.rows[0][1], 93.5, 'W'); eq(c.rows[1][1], 209, 'L'); eq(c.rows[2][1], 207, 'inL'); eq(c.rows[3][1], 212, 'strip'); eq(c.longLen, 630, 'cord'); eq(c.n, 7, 'intervals'); eq(c.sp, 29.1, 'spacing'); eq(c.pl, 34, 'pleats');
w = { type: 'single', mat: 'screen', w: 100, h: 200, qty: 1 }; eq(cost(w, calc(w, H), P).total, 805.19, 'cost 100x200');
w = { type: 'double', mat: 'screen', mat2: 'curtain', motion: 'full', mag: true, w: 88, h: 203.5, qty: 1 }; eq(cost(w, calc(w, H), P).total, 1716.22, 'cost 88x203.5');
w = { type: 'single', mat: 'screen', w: 50, h: 40, qty: 1 }; eq(calc(w, H).N, 3, 'min 3 holes');
console.log(`${ok} ✓  ${bad} ✗`); process.exit(bad ? 1 : 0);
