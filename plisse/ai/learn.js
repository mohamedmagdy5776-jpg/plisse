// الـ AI (منفصل عن التطبيق): بيقرا السجل من فولدر الدرايف ويكتب expertise.json
// التشغيل:  node ai/learn.js "G:\My Drive\Plissé"     (أو مسار الفولدر على الماك)
import fs from 'node:fs';
import path from 'node:path';
import { calc, tcode } from '../js/engine.js';
import { HISTORY } from '../js/history.js';

const dir = process.argv[2] || process.env.PLISSE_DRIVE;
if (!dir || !fs.existsSync(dir)) { console.error('اكتب مسار فولدر Plissé في الدرايف. مثال: node ai/learn.js "G:\\My Drive\\Plissé"'); process.exit(1); }
const ordersFile = path.join(dir, 'orders.json');
const records = fs.existsSync(ordersFile) ? JSON.parse(fs.readFileSync(ordersFile, 'utf8')).records || [] : [];

// 1) كل تعديل عمله الصنايعي = مثال صح اتأكد. 2) الدفتر = الخبرة القديمة.
const isEdit = r => !!(r.ov && (r.ov.n || r.ov.cord));
const done = records.filter(r => !r.deleted && r.done && !isEdit(r) && +r.w > 0 && +r.h > 0).map(r => { const c = calc(r, HISTORY); return [c.Wo, c.H, tcode(r), c.n, c.longLen - c.base]; });
const edits = records.filter(r => !r.deleted && isEdit(r) && +r.w > 0 && +r.h > 0)
  .map(r => { const c = calc(r, HISTORY); return [c.Wo, c.H, tcode(r), c.n, c.longLen - c.base]; });
// التعديلات الأحدث ليها وزن أكبر: بنكررها مرتين
const samples = HISTORY.concat(edits, edits, done);

const bands = [[60, 100], [100, 130], [130, 180], [180, 200], [200, 206], [206, 215], [215, 300]].map(([a, b]) => {
  const r = samples.filter(x => x[1] >= a && x[1] < b); if (!r.length) return null;
  const c = {}; r.forEach(x => (c[x[3]] = (c[x[3]] || 0) + 1));
  const [n, k] = Object.entries(c).sort((p, q) => q[1] - p[1])[0];
  return { from: a, to: b, intervals: +n, share: +(k / r.length).toFixed(2), count: r.length };
}).filter(Boolean);
const cordPlus = samples.filter(x => x[4] > 0).length / samples.length, cordMinus = samples.filter(x => x[4] < 0).length / samples.length;

const out = { app: 'plisse', kind: 'expertise', updatedAt: Date.now(), notebook: HISTORY.length, edits: edits.length, samples, bands, cord: { plus10: +cordPlus.toFixed(2), minus10: +cordMinus.toFixed(2) } };
fs.writeFileSync(path.join(dir, 'expertise.json'), JSON.stringify(out));
console.log(`✓ expertise.json: ${HISTORY.length} من الدفتر + ${edits.length} تعديل`);
bands.forEach(b => console.log(`  ${b.from}–${b.to}: ${b.intervals} مسافات (${Math.round(b.share * 100)}% من ${b.count})`));
