// حماية مخزن الفضلات: تعديلات جهازين بتتجمع
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
const { mergePrices, withStockList, hashId } = await import('../js/store.js');
let ok = 0, bad = 0; const T = (n, c) => { c ? ok++ : bad++; if (!c) console.log('✗ ' + n); };
const ids = p => (p.values.stock || []).map(x => x.id).sort().join(), x = id => ({ id, len: 100 });
const base = { values: { screen: 55, ...withStockList({}, [x('a'), x('b')], 1) }, updatedAt: 1 };
const edit = (p, list, at, more = {}) => ({ values: { ...withStockList(p.values, list, at), ...more }, updatedAt: at });
const A = edit(base, [x('a'), x('b'), x('c')], 10), B = edit(base, [x('b'), x('d')], 20, { screen: 60 }); // A زوّد c · B شال a وزوّد d وغيّر سعر
for (const [n, m] of [['A+B', mergePrices(A, B, 30)], ['B+A', mergePrices(B, A, 30)]]) { T(n + ' stock', ids(m.prices) === 'b,c,d'); T(n + ' price', m.prices.values.screen === 60); T(n + ' push', m.push && m.prices.updatedAt === 30); }
const M = mergePrices(A, B, 30).prices, back = mergePrices(A, M, 40);
T('بيستقر من غير لف', !back.push && back.prices === M && !mergePrices(M, M).push);
T('ساعة الجهاز متأخرة', mergePrices(A, B, 5).prices.updatedAt === 21);
const old = { values: { stock: [x('used')] }, updatedAt: 2 }; T('نسخة قديمة مابترجّعش فضلة مستخدمة', ids(mergePrices(old, B).prices) === 'b,d');
T('جهاز جديد', mergePrices(null, B).prices === B && mergePrices(A, null).prices === A);
T('رقم ثابت', hashId('w1|F|0') === hashId('w1|F|0') && hashId('w1|F|0') !== hashId('w1|F|1'));
console.log(`sync: ${ok} ✓  ${bad} ✗`); process.exit(bad ? 1 : 0);
