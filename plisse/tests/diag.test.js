import { clean, addErr } from '../js/diag.js';
let ok = 0, bad = 0; const T = (n, c) => { c ? ok++ : bad++; if (!c) console.log('✗ ' + n); };
T('المفتاح مابيتسجلش', !/SECRET/.test(clean('x https://script.google.com/macros/s/AB/exec|SECRET y #link=https%3A|SECRET')));
T('اسم الملف بس', clean('https://a.io/p/js/x.js?v=1') === 'x.js');
let L = []; const e = { k: 'app', m: 'a', s: '', v: 'v1' };
L = addErr(L, e, 1); L = addErr(L, e, 2); T('المتكرر بيتجمع', L.length === 1 && L[0].n === 2 && L[0].t0 === 1 && L[0].t === 2);
for (let i = 0; i < 30; i++) L = addErr(L, { ...e, m: 'm' + i }, 10 + i); T('آخر 20 بس', L.length === 20 && L[0].m === 'm29');
console.log(`${ok} ✓  ${bad} ✗`); process.exit(bad ? 1 : 0);
