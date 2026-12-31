// الشات: بيفهم الطلب بقواعد ثابتة على الجهاز نفسه (مش ذكاء اصطناعي، ومفيش أي بيانات بتطلع بره).
// parse بترجع نية الطلب بس، من غير ما تلمس أي بيانات؛ التنفيذ والردود في app.js
const DIG = { '٠': 0, '١': 1, '٢': 2, '٣': 3, '٤': 4, '٥': 5, '٦': 6, '٧': 7, '٨': 8, '٩': 9 };
// توحيد الكتابة: أرقام عربي، همزات، تشكيل، تاء مربوطة
export const norm = s => String(s ?? '').toLowerCase().replace(/[٠-٩]/g, d => DIG[d]).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  .replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/(\d)[٫,](\d)/g, '$1.$2').replace(/[؟?!،؛;"]/g, ' ').replace(/\s+/g, ' ').trim();
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shift = (day, n) => { const d = new Date(day + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
// كلمة كاملة، ومسموح قبلها بـ و/ف/ب/ل/ال (العربي مالوش \b في الـ regex)
const has = (s, words) => new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:[وفبل]?(?:ال|لل)?)(?:${words})(?![\\p{L}\\p{N}])`, 'u').test(s);

// الفترة المقصودة: {from, to, k} أو null لو مش مكتوبة
export function period(s, today) {
  let m = /(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s), y, mo, d;
  if (m) [, y, mo, d] = m; else if ((m = /(?:^|\s)(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?!\d)/.exec(s))) { [, d, mo, y] = m; y = y || today.slice(0, 4); }
  if (m) {
    const x = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`, t = new Date(x + 'T12:00:00');
    return !isNaN(t) && iso(t) === x ? { from: x, to: x, k: 'day' } : { bad: true };
  }
  const one = (n) => ({ from: shift(today, n), to: shift(today, n), k: 'day' });
  if (has(s, 'اول امبارح')) return one(-2);
  if (has(s, 'امبارح|yesterday|gisteren')) return one(-1);
  if (has(s, 'بعد بكره')) return one(2);
  if (has(s, 'بكره|tomorrow|morgen')) return one(1);
  if (has(s, 'نهارده|انهارده|النهارده|اليوم|today|vandaag')) return one(0);
  const last = /اللي فات|الماضي|last|vorige/.test(s);
  if (has(s, 'اسبوع|week')) { // الأسبوع عندنا بيبدأ السبت
    const from = shift(today, -((new Date(today + 'T12:00:00').getDay() + 1) % 7) - (last ? 7 : 0)); return { from, to: shift(from, 6), k: 'range' };
  }
  if (has(s, 'شهر|month|maand')) {
    const [Y, M] = today.split('-').map(Number), a = new Date(Y, M - 1 - (last ? 1 : 0), 1, 12); return { from: iso(a), to: iso(new Date(a.getFullYear(), a.getMonth() + 1, 0, 12)), k: 'range' };
  }
  return null;
}
// المقاس: 100×200 · 100 في 200 · 100 على 200 · عرض 100 ارتفاع 200
export function sizeOf(s) {
  const N = '(\\d+(?:\\.\\d+)?)';
  const w = new RegExp(`(?:عرض|width)\\D{0,6}${N}`).exec(s), h = new RegExp(`(?:ارتفاع|طول|height)\\D{0,6}${N}`).exec(s);
  if (w && h) return { w: +w[1], h: +h[1] };
  const m = new RegExp(`${N}\\s*(?:سم|cm)?\\s*(?:[x×*]|في|علي|by)\\s*${N}`).exec(s);
  return m ? { w: +m[1], h: +m[2] } : null;
}
// أطول اسم معروف موجود في الكلام. الاسم الأول لوحده يكفي لو مفيش غيره
export function findName(s, names) {
  const q = ` ${s} `, toks = s.split(' '), hit = (n) => q.includes(` ${n} `) || q.includes(` ل${n} `) || q.includes(` ول${n} `);
  const L = [...new Set(names.map(x => x.trim()).filter(Boolean))].map(raw => ({ raw, n: norm(raw) })).filter(x => x.n.length > 1).sort((a, b) => b.n.length - a.n.length);
  const full = L.filter(x => hit(x.n)); if (full.length) return [full[0].raw];
  return L.filter(x => { const f = x.n.split(' ')[0]; return f.length > 2 && x.n.includes(' ') && toks.some(k => k === f || k === 'ل' + f); }).map(x => x.raw);
}
// mats = [{id, names:[...]}] · custs/colors = أسماء معروفة · today = yyyy-mm-dd
export function parse(text, { today, mats = [], custs = [], colors = [] }) {
  const s = norm(text), size = sizeOf(s), per = period(s, today);
  if (!s) return { k: 'help' };
  if (per?.bad) return { k: 'badDate' };
  // الخامات بالترتيب من الأطول للأقصر، عشان «سلك خلية» ماتتفهمش «سلك»
  const M = []; let rest = ` ${s} `;
  mats.flatMap(m => m.names.map(n => [norm(n), m.id])).filter(x => x[0]).sort((a, b) => b[0].length - a[0].length).forEach(([n, id]) => {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:و|ب|ل)?(?:ال)?${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu');
    rest = rest.replace(re, (x, at) => { M.push([at, id]); return ' '.repeat(x.length); });
  });
  const mat = M.sort((a, b) => a[0] - b[0]).map(x => x[1]), cust = findName(s, custs);
  const add = has(s, 'ضيف|اضف|سجل|زود|add|toevoegen'), set = has(s, 'غير|خلي|عدل|change|set|wijzig'), price = has(s, 'سعر|اسعار|price|prices|prijs|prijzen');
  if (size) {
    const two = has(s, 'ضلفتين|دبل|double|dubbel') || mat.length > 1, q = /(?:عدد|qty)\s*(\d+)/.exec(s) || /(\d+)\s*(?:شبابيك|windows)/.exec(s);
    const win = { ...size, type: two ? 'double' : 'single', mat: mat[0] || 'screen', mat2: mat[1] || mat[0] || 'screen', qty: q ? Math.max(1, +q[1]) : has(s, 'شباكين') ? 2 : 1, motion: /للاخر|full/.test(s) ? 'full' : 'mid', mag: has(s, 'مغناطيس|magnet'), color: findName(s, colors)[0] || '' };
    if (add) { // الاسم الجديد: الكلام اللي بعد «لـ» أو «باسم» أو «للعميل»
      const m = /(?:باسم|للعميل|لعميل|العميل|customer|for)\s+([\p{L} ]+)/u.exec(s) || /(?:^|\s)ل(?!لاخر|ون|لون)([\p{L}]{2,}(?: [\p{L}]+)?)/u.exec(rest.replace(/ضلفه واحده|ضلفتين|للاخر|شباك\S*/g, ' '));
      return { k: 'add', win, cust: cust.length ? cust : m ? [m[1].trim()] : [], date: per?.k === 'day' ? per.from : today };
    }
    return { k: 'calc', win };
  }
  if (price && set) { const v = /(\d+(?:\.\d+)?)(?!.*\d)/.exec(s); return { k: 'setPrice', id: mat[0] || other(s), v: v ? +v[1] : null }; }
  if (price) return { k: 'prices', id: mat[0] || other(s) };
  if (has(s, 'فضله|فضلات|offcut|offcuts|reststuk|reststukken')) return { k: 'stock' };
  if (/(حاله|وضع|status).*(برنامج|مزامنه|app|sync)/.test(s) || has(s, 'مزامنه|متزامن|نسخه|مشاكل|مشكله|عيوب|اعطال|version|sync|status')) return { k: 'status' };
  const day = per || { from: today, to: today, k: 'day' };
  if (has(s, 'عود|عيدان|اعواد|bars|rods|staven')) return { k: 'bars', day: day.from, range: day.k === 'range' };
  if (/(?:^| )(علم|خلص|خلي|mark)/.test(s) && has(s, 'تم|خلصان|اتعمل|done') && !cust.length) return { k: 'done', day: day.from, range: day.k === 'range' };
  if (cust.length) return { k: has(s, 'تليفون|تلفون|رقم|نمره|موبايل|phone') ? 'phone' : 'cust', cust };
  if (has(s, 'لسه|ناقص|متاخر|باقي|pending|left') && !per) return { k: 'todo' };
  if (per || has(s, 'شغل|تكلفه|تكاليف|work|cost|werk|kosten')) return { k: 'work', from: day.from, to: day.to };
  if (has(s, 'شباك|شبابيك|عميل|عملاء|windows|customers')) return { k: 'totals' };
  return { k: 'unknown' };
}
// بنود الأسعار اللي مش خامات
function other(s) {
  const two = has(s, 'ضلفتين|double');
  if (has(s, 'خيط|cord')) return 'cordm';
  if (has(s, 'مغناطيس|magnet')) return 'mag';
  if (has(s, 'محيط|perimeter')) return 'perim';
  if (has(s, 'inl')) return 'inl';
  if (has(s, 'مجمعات|kit')) return two ? 'kit2' : 'kit1';
  if (has(s, 'شريط|strip')) return two ? 'strip2' : 'strip1';
  return null;
}
