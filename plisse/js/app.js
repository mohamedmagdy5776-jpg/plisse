import { logErr, setDiagCtx, diagId, diagErrs } from './diag.js';
import { FILES as CODE_FILES, editUrl, search as codeSearch } from './code.js';
import { T, LANGS, RTL } from './i18n.js';
import { calc, cost, PRICE_DEFAULTS, tcode, MATS, FORM, FORM_DEFAULTS, setForm, freeze, isFrozen, fixFlag, explainN, explainCord, N_BANDS, N_FIXED, CORD_EASY } from './engine.js';
import { HISTORY } from './history.js';
import { store, uid, withStockList, hashId } from './store.js';
import { initSync, signIn, syncSoon, syncNow, pending, isLinked } from './sync-drive.js';
const VER = 'v39';
import { draw2d, draw3d } from './viz.js';
import { printSheets as ps } from './print.js';
const printSheets = (h, ti) => ps(h, ti, SET());
import { parse as chatParse } from './chat.js';
import { planBars, planPaired, fillStock, countBars } from './optimize.js';
import { sumWins, byPeriod, barJobs } from './summary.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// رقم التليفون: أرقام عربي (٠١٢) بتتحفظ إنجليزي
const telNum = v => String(v ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const r2 = x => Math.round(x * 100) / 100;
const U = Object.assign({ lang: 'ar', view: 'calc', cur: null, showCost: false, mode: '2', A: 1, q: '', withCost: false, day: '', dayCost: true }, store.ui);
delete U.signedIn; delete U.lastSync; delete U.sentAt; // دول بتوع المزامنة، مش بتوع الشاشة
setDiagCtx(() => ({ v: VER, view: U.view }));
const t = k => T[U.lang][k] ?? T.ar[k] ?? MATS[k]?.name ?? k;
const matIds = () => Object.keys(MATS);
// المعادلات المحفوظة (بتتزامن): أرقام الخصومات والفتحات والخيط + الخامات
const FORMV = () => store.prices?.values?.form || {};
function applyForm() { setForm(FORMV()); }
applyForm();
function saveForm(patch) { const v = Object.assign({}, store.prices?.values || {}); v.form = Object.assign({}, FORMV(), patch); store.prices = { values: v, updatedAt: Date.now() }; store.savePrices(); applyForm(); syncSoon(); }
const saveUI = () => { Object.assign(store.ui, U); store.saveUI(); };
const P = () => Object.assign({}, PRICE_DEFAULTS, store.prices?.values || {});
// إعدادات بتتزامن (اسم الورشة، اللوجو، العملة) + إعدادات الجهاز ده بس (الخط، الشكل، اسم الجهاز)
const SET = () => Object.assign({ shop: '', logo: '', cur: '' }, store.prices?.values?.set || {});
const CUR = () => SET().cur || t('cur');
function saveSet(patch) { const v = Object.assign({}, store.prices?.values || {}); v.set = Object.assign(SET(), patch); store.prices = { values: v, updatedAt: Date.now() }; store.savePrices(); syncSoon(); }
function applyLook() { const d = document.documentElement; d.style.colorScheme = U.theme === 'light' ? 'light' : U.theme === 'dark' ? 'dark' : ''; d.style.fontSize = U.font === 'l' ? '19px' : U.font === 'xl' ? '22px' : ''; }
const isEdit = r => !!(r.ov && (r.ov.n || r.ov.cord));
function samples(skip) { // skip: شباك مانحسبوش (وإحنا بنثبّت أرقامه هو)
  const base = store.expertise?.samples || HISTORY, since = store.expertise?.updatedAt || 0, flagged = store.expertise?.v >= 2;
  const at = r => r.fz?.u || r.updatedAt || 0;
  // بيتعلم من: أي رقم اتصلّح بإيدك (آخر تصليح يكسب)، وأي شباك اتعلّم "تم" (يعني اتعمل فعلًا بالأرقام دي)
  const extra = [];
  // ملف خبرة قديم (قبل v2) مفيهوش علامة التصليح، فبناخد التصليحات كلها من السجل
  store.live().filter(r => valid(r) && r.id !== skip && (isEdit(r) ? !flagged || at(r) > since : r.done && at(r) > since)).sort((a, b) => at(a) - at(b))
    .forEach(r => { const c = calc(r, base); extra.push([c.Wo, c.H, tcode(r), c.n, c.longLen - c.base, fixFlag(r)]); });
  return base.concat(extra);
}
const blank = (cust = '', custId = uid()) => ({ id: uid(), custId, cust, phone: '', date: today(), createdAt: Date.now(), type: 'single', mat: 'screen', mat2: 'screen', motion: 'mid', mag: false, color: '', color2: '', w: '', h: '', qty: 1, room: '', note: '', ov: {} });
let cur = blank(); // الحساب بيفتح فاضي دايمًا؛ الشبابيك اللي اتدخلت في السجل وشغل اليوم
const valid = r => +r.w > 0 && +r.h > 0;
// «تم» = المقاسات والتكلفة بيتثبتوا بأرقام وأسعار وقتها. لو بيانات الشباك اتعدلت بعدها، بيتثبت من جديد
store.before = r => { if (!r.done) delete r.fz; else if (valid(r) && !isFrozen(r)) freeze(r, samples(r.id), P()); };
// الشبابيك اللي كانت «تم» قبل v34: بتتثبت بأرقام النهارده (بعد أول مزامنة، عشان مانكتبش فوق تعديل أحدث)
function freezeOld() {
  const list = store.live().filter(r => r.done && valid(r) && !isFrozen(r)); if (!list.length) return;
  const s = samples(), p = P(), now = Date.now(); list.forEach(r => { const u = r.fz?.u || r.updatedAt; freeze(r, s, p).fz.u = u; r.updatedAt = now; });
  store.saveRecords(); syncSoon();
}
let saveT = null;
function autosave() {
  clearTimeout(saveT);
  saveT = setTimeout(() => { if (!valid(cur) && !store.records.some(r => r.id === cur.id)) return; store.upsert(cur); U.cur = cur.id; saveUI(); flash(); syncSoon(); }, 600);
}
function flush() { clearTimeout(saveT); if (valid(cur) || store.records.some(r => r.id === cur.id)) { store.upsert(cur); syncSoon(); } }
addEventListener('pagehide', flush);
function flash() { const s = $('savedTag'); if (s) { s.hidden = false; clearTimeout(s._t); s._t = setTimeout(() => (s.hidden = true), 1500); } }

/* ---------- الحساب ---------- */
const opt = (v, c, l) => `<option value="${v}"${v === c ? ' selected' : ''}>${esc(l)}</option>`;
const sel = (k, vals, lab, val) => `<label>${esc(lab)}<select id="f_${k}" data-k="${k}">${vals.map(v => opt(v, val ?? cur[k], t(v))).join('')}</select></label>`;
const num = (k, st, sty = '') => `<label${sty}>${t(k)}<input id="f_${k}" data-k="${k}" type="number" inputmode="decimal" step="${st}" value="${esc(cur[k])}"></label>`;
function colorOpts() { return [...new Set(store.live().flatMap(r => [r.color, r.color2]).map(v => (v || '').trim()).filter(Boolean))].slice(-200).map(v => `<option value="${esc(v)}">`).join(''); }
function form() {
  const two = cur.type === 'double', mats = matIds();
  return `<div class="row">${num('w', 0.1)}${num('h', 0.1)}${num('qty', 1, ' class="sm"')}</div>
  <div class="row">${sel('type', ['single', 'double'], t('type'))}${sel('mat', mats, two ? t('s1') : t('mat'))}${two ? sel('mat2', mats, t('s2'), cur.mat2 || cur.mat) : ''}${two ? sel('motion', ['mid', 'full'], t('motion')) : ''}${sel('inl', ['1', '2'], t('inlN'), String(cur.inl || (two ? 2 : 1)))}
  ${two ? `<label class="chk"><input type="checkbox" id="f_mag" data-k="mag"${cur.mag ? ' checked' : ''}> ${t('mag')}</label>` : ''}</div>
  <div class="row"><label>${two ? t('color') + ' · ' + t('s1') : t('color')}<input id="f_color" data-k="color" list="dlCol" autocomplete="off" value="${esc(cur.color || '')}"><datalist id="dlCol">${colorOpts()}</datalist></label>${two ? `<label>${t('color') + ' · ' + t('s2')}<input id="f_color2" data-k="color2" list="dlCol" autocomplete="off" value="${esc(cur.color2 || '')}"></label>` : ''}</div>
  <div class="row"><label>${t('room')}<input id="f_room" data-k="room" value="${esc(cur.room)}"></label><label>${t('note')}<input id="f_note" data-k="note" value="${esc(cur.note)}"></label></div>`;
}
function table(r, c, editable) {
  const inp = (f, v, src) => editable ? `<input class="ed${r.ov?.[f] ? ' chg' : ''}" data-f="${f}" type="number" value="${v}"> <span class="hint">${src}</span>` : v;
  const srcN = c.nsrc === 'exp' ? t('fromExp') : c.nsrc === 'edit' ? t('edited') : t('formula');
  const srcC = r.ov?.cord ? t('edited') : c.cd ? `${t('fromExp')} (${c.cd > 0 ? '+' : ''}${c.cd})` : t('formula');
  return `<table><thead><tr><th>${t('piece')}</th><th>${t('size')}</th><th>${t('count')}</th></tr></thead><tbody>
  ${c.rows.map(x => `<tr><td>${x[0] === 'strip' ? t('strip') : x[0]}</td><td>${r2(x[1])}</td><td>${x[2]}</td></tr>`).join('')}
  <tr><td>${t('cordL')}</td><td>${inp('cord', c.longLen, srcC)}</td><td>${c.nLong}</td></tr>
  <tr><td>${t('cordS')}</td><td>${c.nShort ? c.shortLen : '—'}</td><td>${c.nShort}</td></tr>
  <tr><td>${t('intervals')}</td><td>${inp('n', c.n, srcN)}</td><td>${c.N} ${t('holes')}</td></tr>
  <tr><td>${t('spacing')}</td><td class="${c.over35 ? 'warn' : ''}">${c.sp}${c.over35 ? ' — ' + t('over35') : ''}</td><td></td></tr>
  <tr><td>${t('pleats')}${r.type === 'double' ? ' · ' + t('s1') : ''}</td><td>${inp('pl', c.pl, '')}</td><td>${c.q}</td></tr>
  ${c.pl2 ? `<tr><td>${t('pleats')} · ${t('s2')}</td><td>${c.pl2}</td><td>${c.q}</td></tr>` : ''}</tbody></table>`;
}
function costHTML(r, c) {
  const k = cost(r, c, P());
  return `<table class="cost"><tbody>${k.lines.map(l => `<tr><td>${t(l.key)}</td><td>${r2(l.qty)} ${t(l.unit)} × ${l.price}</td><td>${r2(l.total)}</td></tr>`).join('')}
  <tr class="tot"><td>${t('total')}</td><td></td><td>${r2(k.total).toLocaleString()} ${CUR()}</td></tr></tbody></table>`;
}
function specs(r) { return `${t(r.type)} · ${t(r.mat)}${r.type === 'double' ? ' + ' + t(r.mat2 || r.mat) + ' · ' + t(r.motion) + (r.mag ? ' · ' + t('mag') : '') : ''} · ${r.w} × ${r.h} ${t('cm')}${r.qty > 1 ? ' × ' + r.qty : ''}${r.color ? ' · ' + t('color') + ': ' + esc(r.color) + (r.type === 'double' && r.color2 ? ' / ' + esc(r.color2) : '') : (r.type === 'double' && r.color2 ? ' · ' + t('color') + ': — / ' + esc(r.color2) : '')}${r.inl && +r.inl !== (r.type === 'double' ? 2 : 1) ? ' · inL ×' + r.inl : ''}${r.room ? ' · ' + esc(r.room) : ''}`; }
// رقم الشباك عند العميل نفسه (كل عميل ترقيمه من 1)
function winNo(r) { return custWins(r.custId).findIndex(x => x.id === r.id) + 1; }
function custWins(custId) { return store.live().filter(r => r.custId === custId).sort((a, b) => a.createdAt - b.createdAt); }
function viewCalc() {
  const wins = custWins(cur.custId), idx = wins.findIndex(r => r.id === cur.id);
  return `<section class="panel">
  <div class="row"><label class="grow">${t('name')}<input id="f_cust" list="dlCust" autocomplete="off" value="${esc(cur.cust)}"><datalist id="dlCust">${[...new Set(store.live().map(r => (r.cust || '').trim()).filter(Boolean))].slice(-300).map(v => `<option value="${esc(v)}">`).join('')}</datalist></label><label>${t('phone')}<input id="f_phone" type="tel" inputmode="tel" dir="ltr" autocomplete="off" value="${esc(cur.phone)}"></label><label class="sm">${t('date')}<input id="f_date" type="date" value="${esc(cur.date)}"></label></div>
  <p class="hint">${wins.length ? `${idx < 0 ? wins.length + 1 : idx + 1} / ${Math.max(wins.length, idx < 0 ? wins.length + 1 : wins.length)}` : ''} <span id="savedTag" class="tag" hidden>${t('saved')} ✓</span></p>
  ${cur.done ? `<p class="hint"><span class="tag okk">✓</span> ${t('doneEdit')}</p>` : ''}
  ${form()}
  <div id="out"></div>
  <div class="btns"><button class="btn pri" id="bNewWin">${t('newWin')}</button><button class="btn" id="bDup">${t('dup')}</button><button class="btn" id="bNewCust">${t('newCust')}</button><button class="btn" id="bCost">${t('showCost')}</button><button class="btn" id="bPdf">${t('pdf')}</button><label class="chk"><input type="checkbox" id="withCost"${U.withCost ? ' checked' : ''}> ${t('withCost')}</label><button class="btn danger" id="bDel">${t('del')}</button></div>
  <details id="drawBox"${U.drawOpen ? ' open' : ''}><summary>${t('draw')}</summary><div class="tabs"><button class="btn${U.mode === '2' ? ' pri' : ''}" id="m2">${t('v2')}</button><button class="btn${U.mode === '3' ? ' pri' : ''}" id="m3">${t('v3')}</button></div>
  <div class="stage"><svg id="svg2d"${U.mode === '3' ? ' hidden' : ''}></svg><canvas id="c3d"${U.mode === '2' ? ' hidden' : ''}></canvas></div><div class="slid">${t('openClose')}<input type="range" id="openA" min="0" max="1" step="0.01" value="${U.A}"></div></details>
  </section>`;
}
function out() {
  if (!valid(cur)) { $('out').innerHTML = ''; return; }
  const c = calc(cur, samples());
  const odd = [cur.w, cur.h].some(v => +v < 30 || +v > 400);
  $('out').innerHTML = `${odd ? `<p class="warn">⚠ ${t('oddSize')}</p>` : ''}<h3>${t('cutSheet')}</h3>${table(cur, c, true)}${U.showCost ? `<h3>${t('cost')}</h3>${costHTML(cur, c)}` : ''}`;
  if ($('drawBox').open) U.mode === '2' ? draw2d($('svg2d'), cur, c, U.A, t('cm')) : draw3d($('c3d'), cur, c, U.A);
}
function bindCalc() {
  const fv = document.querySelector('.panel');
  fv.addEventListener('change', e => {
    const el = e.target, k = el.dataset.k, f = el.dataset.f;
    if (f) { cur.ov = cur.ov || {}; const c0 = calc({ ...cur, ov: {} }, samples()), def = { cord: c0.longLen, n: c0.n, pl: c0.pl }[f], v = +el.value; if (v && v !== def) cur.ov[f] = v; else delete cur.ov[f]; autosave(); out(); return; }
    if (!k) return;
    cur[k] = el.type === 'checkbox' ? el.checked : ['w', 'h', 'qty'].includes(k) ? (+el.value || '') : el.value;
    if (['w', 'h', 'type', 'mat', 'mat2', 'motion'].includes(k)) cur.ov = {};
    if (k === 'type' && cur.type === 'double' && !cur.mat2) cur.mat2 = cur.mat;
    if (k === 'type') cur.inl = '';
    if (k === 'inl') cur.inl = +el.value;
    autosave();
    if (['type', 'mat', 'mat2'].includes(k)) render(); else out();
  });
  fv.addEventListener('input', e => { const k = e.target.dataset.k; if (['w', 'h', 'qty'].includes(k)) { cur[k] = +e.target.value || ''; out(); autosave(); } });
  // الاسم والتليفون بتوع العميل كله: بيتغيروا في كل شبابيكه
  const setCust = (k, v) => { cur[k] = v; store.records.filter(r => r.custId === cur.custId && r.id !== cur.id).forEach(r => { r[k] = v; store.upsert(r); }); autosave(); };
  $('f_cust').oninput = e => setCust('cust', e.target.value);
  $('f_phone').oninput = e => setCust('phone', telNum(e.target.value));
  $('f_date').onchange = e => { cur.date = e.target.value; autosave(); };
  $('bNewWin').onclick = () => { if (valid(cur)) store.upsert(cur); const n = blank(cur.cust, cur.custId); ['phone', 'type', 'mat', 'mat2', 'color', 'color2', 'inl', 'motion', 'mag', 'date'].forEach(k => (n[k] = cur[k])); cur = n; render(); $('f_w')?.focus(); };
  $('bDup').onclick = () => { if (!valid(cur)) return; store.upsert(cur); const n = Object.assign(JSON.parse(JSON.stringify(cur)), { id: uid(), createdAt: Date.now(), done: 0, deleted: false }); cur = n; store.upsert(cur); render(); flash(); syncSoon(); $('f_w')?.focus(); };
  // Enter = الخانة اللي بعدها
  fv.addEventListener('keydown', e => { if (e.key !== 'Enter' || !e.target.matches('input')) return; e.preventDefault(); const f = [...fv.querySelectorAll('input:not([type=checkbox]):not([type=range]),select')].filter(x => x.offsetParent); const i = f.indexOf(e.target); (f[i + 1] || e.target).focus(); });
  $('bNewCust').onclick = () => { if (valid(cur)) store.upsert(cur); cur = blank(); render(); $('f_cust')?.focus(); };
  $('bCost').onclick = () => { U.showCost = !U.showCost; saveUI(); out(); };
  $('withCost').onchange = e => { U.withCost = e.target.checked; saveUI(); };
  $('bPdf').onclick = () => { if (valid(cur)) store.upsert(cur); pdfCustomer(cur.custId); };
  $('bDel').onclick = () => confirmBox(t('confirmDel'), () => { cur.deleted = true; store.upsert(cur); syncSoon(); const w = custWins(cur.custId); cur = w[w.length - 1] || blank(); render(); });
  $('drawBox').ontoggle = () => { U.drawOpen = $('drawBox').open; saveUI(); out(); };
  $('m2').onclick = () => { U.mode = '2'; saveUI(); render(); }; $('m3').onclick = () => { U.mode = '3'; saveUI(); render(); };
  $('openA').oninput = e => { U.A = +e.target.value; out(); };
  out();
}
function confirmBox(msg, yes) {
  const d = document.createElement('div'); d.className = 'modal';
  d.innerHTML = `<div class="card"><p>${esc(msg)}</p><button class="btn danger" id="cy">${t('yes')}</button> <button class="btn" id="cn">${t('no')}</button></div>`;
  document.body.append(d); d.querySelector('#cn').onclick = () => d.remove(); d.querySelector('#cy').onclick = () => { d.remove(); yes(); };
}
/* ---------- PDF ---------- */
function pdfCustomer(custId) {
  const wins = custWins(custId); if (!wins.length) return; const s = samples();
  let tot = 0;
  const html = wins.map((r, i) => { const c = calc(r, s); const k = cost(r, c, P()); tot += k.total; return `<div class="pw"><h2>${i + 1}) ${specs(r)}</h2>${r.note ? `<p>${esc(r.note)}</p>` : ''}${table(r, c, false)}${U.withCost ? costHTML(r, c) : ''}</div>`; }).join('');
  printSheets(`<p>${t('date')}: ${esc(wins[0].date)} · ${wins.length} ${t('windows')}</p>${html}${U.withCost ? `<h2>${t('total')}: ${r2(tot).toLocaleString()} ${CUR()}</h2>` : ''}`, esc(wins[0].cust || '—'));
}
/* ---------- شغل اليوم ---------- */
// كل الشبابيك اللي تاريخها = اليوم المختار، ملخص تقطيع مجمّع + PDF
const dayOf = () => U.day || today();
// done = اتقطع خلاص: بيتشال من شغل اليوم وأقصى استفادة ويفضل في السجل
function dayWins(d, which = 'todo') { return store.live().filter(r => r.date === d && valid(r) && (which === 'all' || (which === 'done') === !!r.done)).sort((a, b) => a.createdAt - b.createdAt); }
function setDone(ids, v) { const days = new Set(), s = samples(), p = P(); ids.forEach(id => { const r = store.records.find(x => x.id === id); if (r) { r.done = v ? Date.now() : 0; if (v) freeze(r, s, p); store.upsert(r); days.add(r.date); } }); if (v) days.forEach(processOffcuts); syncSoon(); render(); }
function daySummary(wins, s) {
  const cut = new Map(), cords = new Map(), fab = new Map(); let area = 0, nW = 0, tot = 0;
  const addCut = (piece, size, n) => { const k = piece + '|' + r2(size); const o = cut.get(k) || { piece, size: r2(size), n: 0 }; o.n += n; cut.set(k, o); };
  const addCord = (kind, len, n) => { if (!n) return; const k = kind + '|' + r2(len); const o = cords.get(k) || { kind, len: r2(len), n: 0 }; o.n += n; cords.set(k, o); };
  const addFab = (mat, color, a, pl) => { const k = mat + '|' + (color || '').trim(); const o = fab.get(k) || { mat, color: (color || '').trim(), n: 0, a: 0, pl: [] }; o.n += 1; o.a += a; o.pl.push(pl); fab.set(k, o); };
  wins.forEach(r => {
    const c = calc(r, s); nW += c.q; area += c.area; tot += cost(r, c, P()).total;
    c.rows.forEach(x => addCut(x[0], x[1], x[2]));
    addCord('cordL', c.longLen, c.nLong); addCord('cordS', c.shortLen, c.nShort);
    if (r.type === 'double') { const sh = r.motion === 'mid' ? c.area / 2 : c.area; addFab(r.mat, r.color, sh, (c.q > 1 ? `${c.pl}×${c.q}` : `${c.pl}`)); addFab(r.mat2 || r.mat, r.color2, sh, (c.q > 1 ? `${c.pl2}×${c.q}` : `${c.pl2}`)); }
    else addFab(r.mat, r.color, c.area, (c.q > 1 ? `${c.pl}×${c.q}` : `${c.pl}`));
  });
  const order = { W: 0, L: 1, inL: 2, strip: 3 };
  return { cut: [...cut.values()].sort((a, b) => order[a.piece] - order[b.piece] || b.size - a.size), cords: [...cords.values()].sort((a, b) => a.kind.localeCompare(b.kind) || b.len - a.len), fab: [...fab.values()], area, nW, tot };
}
function summaryHTML(S) {
  const len = {}; S.cut.forEach(x => (len[x.piece] = (len[x.piece] || 0) + x.size * x.n));
  const nm = p => (p === 'strip' ? t('strip') : p);
  return `<div class="sum"><span><b>${S.nW}</b>${t('windows')}</span><span><b>${r2(S.area)}</b>${t('m2')}</span></div>
  <h3>${t('cutSum')}</h3><table><thead><tr><th>${t('piece')}</th><th>${t('size')}</th><th>${t('count')}</th></tr></thead><tbody>
  ${S.cut.map(x => `<tr><td>${nm(x.piece)}</td><td>${x.size}</td><td>${x.n}</td></tr>`).join('')}</tbody></table>
  <p class="hint">${t('totalLen')}: ${Object.entries(len).map(([k, v]) => `${nm(k)} ${r2(v / 100)} ${t('m')}`).join(' · ')}</p>
  <h3>${t('cord')}</h3><table><thead><tr><th></th><th>${t('size')}</th><th>${t('count')}</th></tr></thead><tbody>
  ${S.cords.map(x => `<tr><td>${t(x.kind)}</td><td>${x.len}</td><td>${x.n}</td></tr>`).join('')}</tbody></table>
  <h3>${t('fabric')}</h3><table><thead><tr><th>${t('mat')}</th><th>${t('color')}</th><th>${t('m2')}</th><th>${t('pleats')}</th></tr></thead><tbody>
  ${S.fab.map(x => `<tr><td>${t(x.mat)}</td><td>${esc(x.color) || '—'}</td><td>${r2(x.a)}</td><td>${x.pl.join(' · ')}</td></tr>`).join('')}</tbody></table>`;
}
function winCard(r, i, c, withCost) {
  return `<div class="card pw"><div class="ch"><b>${esc(r.cust || '—')} — ${t('winN')} ${winNo(r)}</b><span class="hint">${specs(r)}</span>${withCost === null ? '' : `<button class="btn sm" data-open="${r.id}">${t(r.done ? 'editDone' : 'open')}</button><button class="btn sm ${r.done ? '' : 'pri'}" data-done="${r.id}">${r.done ? t('undo') : t('doneB')}</button>`}</div>
  ${r.note ? `<p>${esc(r.note)}</p>` : ''}${table(r, c, false)}${withCost !== false ? `<h3>${t('cost')}</h3>${costHTML(r, c)}` : ''}</div>`;
}
function viewDay() {
  const d = dayOf(), wins = dayWins(d), done = dayWins(d, 'done'), s = samples();
  const doneTot = done.reduce((a, r) => a + cost(r, calc(r, s), P()).total, 0);
  return `<section class="panel"><div class="row"><label class="sm">${t('date')}<input id="dayD" type="date" value="${esc(d)}"></label>
  <div class="btns"><button class="btn" id="dPrev">‹ ${t('prevDay')}</button><button class="btn" id="dToday">${t('todayB')}</button><button class="btn" id="dNext">${t('nextDay')} ›</button></div></div>
  ${wins.length ? `<h3>${t('dayWins')} (${wins.length})</h3>${wins.map((r, i) => winCard(r, i, calc(r, s), true)).join('')}
  <h2>${t('daySum')}</h2>${(S => summaryHTML(S) + `<h2>${t('dayTotal')}: ${r2(S.tot).toLocaleString()} ${CUR()}</h2>`)(daySummary(wins, s))}
  <div class="btns"><button class="btn pri" id="dPdf">${t('dayPdf')}</button><label class="chk"><input type="checkbox" id="dCost"${U.dayCost ? ' checked' : ''}> ${t('withCost')}</label><button class="btn" id="dAllDone">${t('allDone')}</button><button class="btn" id="dCsv">${t('csv')}</button></div>`
  : `<p class="hint">${done.length ? t('allDoneMsg') : t('noDay')}</p>`}
  ${done.length ? `<details class="donebox"><summary>${t('doneList')} (${done.length}) · ${r2(doneTot).toLocaleString()} ${CUR()}</summary>${done.map((r, i) => winCard(r, i, calc(r, s), true)).join('')}</details>` : ''}</section>`;
}
function shiftDay(n) { const x = new Date(dayOf() + 'T12:00:00'); x.setDate(x.getDate() + n); U.day = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; saveUI(); render(); }
function bindDay() {
  $('dayD').onchange = e => { U.day = e.target.value; saveUI(); render(); };
  $('dPrev').onclick = () => shiftDay(-1); $('dNext').onclick = () => shiftDay(1); $('dToday').onclick = () => { U.day = ''; saveUI(); render(); };
  $('app').querySelectorAll('[data-open]').forEach(b => (b.onclick = () => { cur = store.records.find(r => r.id === b.dataset.open); U.view = 'calc'; U.cur = cur.id; saveUI(); render(); }));
  if ($('dCost')) $('dCost').onchange = e => { U.dayCost = e.target.checked; saveUI(); };
  if ($('dPdf')) $('dPdf').onclick = pdfDay;
  $('app').querySelectorAll('[data-done]').forEach(b => (b.onclick = () => { const r = store.records.find(x => x.id === b.dataset.done); setDone([r.id], !r.done); }));
  if ($('dCsv')) $('dCsv').onclick = () => csvExport(dayWins(dayOf(), 'all'), 'plisse-' + dayOf());
  if ($('dAllDone')) $('dAllDone').onclick = () => confirmBox(t('allDoneQ'), () => finishDay()); // نفس أقصى استفادة: بيسأل عن الفضلات
}
function pdfDay() {
  const d = dayOf(), wins = dayWins(d), s = samples(); if (!wins.length) return;
  const S = daySummary(wins, s), wc = U.dayCost;
  const det = wins.map((r, i) => winCard(r, i, calc(r, s), wc ? undefined : false).replace(/<button[^>]*data-open[^>]*>.*?<\/button>/, '')).join('');
  printSheets(`<p>${t('date')}: ${esc(d)} · ${S.nW} ${t('windows')}</p>${det}<h2 class="pb">${t('daySum')}</h2>${summaryHTML(S)}${wc ? `<h2>${t('dayTotal')}: ${r2(S.tot).toLocaleString()} ${CUR()}</h2>` : ''}`, `${t('day')} — ${esc(d)}`);
}
/* ---------- أقصى استفادة ---------- */
// بيرتّب قطع الفريم (W و L) وقطع الـ inL على أعواد 6.5 متر بأقل هالك، لكل لون لوحده
const OPTD = { barF: 650, barI: 650, kerf: 0.5, trim: 2, pair: false, keep: 30 };
// الفضلات المحفوظة: [{id, prof:'F'|'I', color, len, at}] — بتتزامن مع الدرايف
const STOCK = () => store.prices?.values?.stock || [];
function saveStock(list) { const v = withStockList(store.prices?.values || {}, list); store.prices = { values: v, updatedAt: Date.now() }; store.savePrices(); syncSoon(); }
const okStock = () => new Set(U.okStock || []);
// السولفر الرياضي (HiGHS) بيشتغل في الخلفية لما الحل السريع مايبقاش مثبت، أو لما فيه فضلات
const EXACT = new Map(); let exMod = null, exTimer = null;
function exactFor(list, use, op) {
  const key = JSON.stringify([list.map(p => [p.len, p.label]), use.map(x => [x.id, x.len]), op]);
  if (EXACT.has(key)) return EXACT.get(key);
  EXACT.set(key, 'pending');
  (async () => { try { exMod = exMod || await import('./exact.js'); EXACT.set(key, (await exMod.solveExact(list, op, use)) || 'fail'); } catch (e) { console.warn(e); logErr('solver', e); EXACT.set(key, 'fail'); }
    if (U.view === 'dev' && XP.or) orDraw();
    if (U.view === 'opt') { clearTimeout(exTimer); exTimer = setTimeout(() => { if (!document.activeElement || !document.activeElement.matches('input')) render(); }, 60); } })();
  return 'pending';
}
function fromExact(ex, base, bar) { const used = ex.bars.reduce((a, b) => a + b.used, 0); return { bars: ex.bars, stockBars: ex.stockBars, useStock: ex.useStock, count: ex.count, eff: ex.count ? used / (ex.count * bar) : 0, proven: ex.proven, lb: ex.lb, gap: ex.gap, tooLong: base.tooLong, solver: true }; }
const OPT = () => Object.assign({}, OPTD, store.prices?.values?.opt || {});
const colorKey = r => (r.color || '').trim().toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ');
function optPlans(d) { return optPlansW(dayWins(d)); }
function optPlansW(wins) {
  const s = samples(), o = OPT(), groups = new Map();
  wins.forEach((r, i) => { const k = colorKey(r); if (!groups.has(k)) groups.set(k, { name: (r.color || '').trim(), F: [], I: [] }); const g = groups.get(k), c = calc(r, s), tag = `${r.cust || '—'} #${winNo(r)}`;
    c.rows.forEach(([piece, len, n]) => { const list = piece === 'inL' ? g.I : piece === 'strip' ? null : g.F; if (list) for (let q = 0; q < n; q++) list.push({ len: r2(len), label: `${tag} ${piece}`, who: tag, piece }); }); });
  const run = (list, bar, pair = o.pair) => { const op = { bar, kerf: o.kerf, trim: o.trim }; const S = planBars(list, op); if (!pair) return S; const P = planPaired(list, op); P.alone = S.count; return P; };
  // قبل الأعواد الجديدة: الفضلات اللي إنت أكدت إنها لسه عندك
  const ok = okStock(), minLen = list => Math.min(...list.map(x => x.len));
  const withStock = (list, cands, bar, pair) => {
    if (!list.length) return run(list, bar, pair);
    const op = { bar, kerf: o.kerf, trim: o.trim }, base = run(list, bar, pair), fit = cands.filter(x => x.len - o.trim >= minLen(list));
    // من غير فضلات: لو الحل السريع مش مثبت، السولفر يتأكد
    const exact0 = () => { if (pair || base.proven) return base; const ex = exactFor(list, [], op); if (ex === 'pending') { base.checking = true; return base; } if (ex && ex !== 'fail' && ex.count <= base.count) return Object.assign(fromExact(ex, base, bar), { ask: base.ask }); return base; };
    // الفضلة تتستخدم بس لو هتوفّر عود جديد واحد على الأقل
    // بيسألك عن أي فضلة ممكن يتقطع منها، حتى لو مش هتوفّر عود (عشان المخزن يخلص أول بأول)
    if (!fit.length) return exact0();
    const H = fillStock(list, fit, o), helpful = fit.filter(x => H.bars.some(b => b.stock.id === x.id)), use = helpful.filter(x => ok.has(x.id));
    if (!use.length) { const r = exact0(); r.ask = helpful; return r; }
    const S = fillStock(list, use, o), P = run(S.left, bar, pair);
    if (P.count > base.count) { base.ask = helpful.filter(x => !ok.has(x.id)); return base; }
    P.stockBars = S.bars; P.ask = helpful.filter(x => !ok.has(x.id)); P.useStock = use.filter(x => S.bars.some(b => b.stock.id === x.id)); P.saved = base.count - P.count;
    P.proven = false; P.lb = null;
    // مع الفضلات: السولفر بيحسب أحسن استخدام ليها مع الأعواد الجديدة ويثبت الحل
    if (!pair) { const ex = exactFor(list, use, op); if (ex === 'pending') P.checking = true; else if (ex && ex !== 'fail' && ex.count <= P.count) return Object.assign(fromExact(ex, base, bar), { ask: P.ask }); }
    return P;
  };
  const st = STOCK();
  // الـ inL بنفس لون الفريم: كل لون ليه فريم وinL، والـ inL دايمًا عود لوحده (من غير عودين فوق بعض)
  const same = (x, g) => colorKey(x) === colorKey({ color: g.name });
  return [...groups.values()].map(g => ({ name: g.name, F: withStock(g.F, st.filter(x => x.prof === 'F' && same(x, g)), o.barF), I: withStock(g.I, st.filter(x => x.prof === 'I' && same(x, g)), o.barI, false), bf: o.barF, bi: o.barI }));
}
// بعد ما تقطع: اشيل الفضلات اللي اتستخدمت، واسألك عن الفضلات الجديدة تحتفظ بأنهي
// بعد "تم": الفضلات بتتحفظ لوحدها. لكل لون: أول ما كل شبابيك اليوم باللون ده تخلص، بنحسب أعوادها ونحفظ الباقي
// والـ inL أول ما كل شبابيك اليوم تخلص. الفضلات اللي اتقطع منها بتتشال من المخزن.
function processOffcuts(d) {
  const all = dayWins(d, 'all'), o = OPT(), news = [], used = new Set(), mark = [];
  const take = (P, prof, color, src) => { let i = 0; (P.useStock || []).forEach(x => used.add(x.id)); [...(P.stockBars || []), ...P.bars].forEach(b => { if (b.rest >= o.keep) for (let q = 0; q < (b.x2 ? 2 : 1); q++) news.push({ id: hashId([src, prof, colorKey({ color }), i++].join('|')), prof, color, len: b.rest, at: d }); }); };
  const keys = [...new Set(all.map(colorKey))];
  keys.forEach(k => { const g = all.filter(r => colorKey(r) === k); if (g.some(r => !r.done)) return; const fresh = g.filter(r => !r.offF); if (!fresh.length) return;
    const src = fresh.map(r => r.id).sort().join(','), P = optPlansW(fresh); P.forEach(x => { take(x.F, 'F', x.name, src); take(x.I, 'I', x.name, src); }); fresh.forEach(r => mark.push([r, 'offF'])); });
  if (!mark.length) return 0;
  mark.forEach(([r, f]) => { r[f] = 1; store.upsert(r); });
  saveStock([...STOCK().filter(x => !used.has(x.id)), ...news]); U.okStock = (U.okStock || []).filter(id => !used.has(id)); saveUI();
  if (news.length) toast(`♻ ${t('savedOff').replace('{n}', news.length)}: ${news.map(x => x.len).join(' · ')} ${t('cm')}`);
  return news.length;
}
function toast(msg) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; document.body.append(d); setTimeout(() => d.remove(), 5000); }
function finishDay() { setDone(dayWins(dayOf()).map(r => r.id), true); }
function rodHTML(P, bar, title) {
  if (!P.bars.length && !P.tooLong.length) return '';
  // الرسمة: كل حتة عليها رقمها والمقاس (والاسم لو فيه مكان)، وتحتها جدول واضح بكل الحتت
  const one = (b, name, L = b.stock ? b.stock.len : bar) => `<div class="rodw${b.x2 ? ' x2' : ''}"><div class="hint"><b>${name}</b> — ${t('restL')} <b>${b.rest}</b> ${t('cm')}${b.x2 ? ` ${t('each')}` : ''}</div>
  <div class="rod">${b.cuts.map((c, j) => { const w = c.len / L * 100; return `<i class="${c.piece}${w < 16 ? ' nar' : ''}" style="width:${w}%" title="${esc(c.label)}"><b>${c.len} <span>${c.piece}</span></b><small>${esc(c.who || '')}</small></i>`; }).join('')}<i class="rest" style="width:${Math.max(0, b.rest) / L * 100}%"></i></div>
  <table class="cuts"><tbody>${b.cuts.map((c, j) => `<tr><td><b>${c.len}</b>${b.x2 ? ' ×2' : ''}</td><td>${c.piece}</td><td>${esc(c.who || '')}</td></tr>`).join('')}<tr class="rst"><td>${b.rest}</td><td colspan="2">${t('restL')}</td></tr></tbody></table></div>`;
  const dbl = P.bars.filter(b => b.x2), sgl = P.bars.filter(b => !b.x2), sb = P.stockBars || [];
  const ask = P.ask?.length ? `<div class="askbox">♻ <b>${t('askStock')}</b><div class="chips">${P.ask.map(x => `<label class="chk"><input type="checkbox" data-ask="${x.id}" checked> ${x.len} ${t('cm')}${x.color ? ' · ' + esc(x.color) : ''} <span class="hint">(${esc(x.at || '')})</span></label><button class="btn sm" data-gone="${x.id}">${t('notHave')}</button>`).join('')}</div><button class="btn pri sm" data-useask>${t('yesUse')}</button></div>` : '';
  const stk = sb.length ? `<div class="pairbox stockbox"><div class="pairhd">♻ ${t('fromStock')}</div>${sb.map(b => one(b, `${t('offcut')} ${b.stock.len} ${t('cm')}`)).join('')}</div>` : '';
  let k = 0, h = `<h3>${title}: ${P.count} ${t('newRods')}${(P.stockBars || []).length ? ` + ${P.stockBars.length} ${t('offcutN')}` : ''} · ${t('eff')} ${Math.round(P.eff * 100)}%${P.proven ? ` <span class="tag okk">${t('proven')}</span>` : P.checking ? ` <span class="tag">${t('checking')}</span>` : P.lb != null && P.count > P.lb ? ` <span class="tag fix">${t('nearOpt').replace('{g}', P.count - P.lb).replace('{lb}', P.lb)}</span>` : ''}</h3>`;
  if (P.paired) h += `<p class="hint">${t('pairNote')} ${P.alone} ${t('rods')}${P.count > P.alone ? ` — <b class="warn">${t('pairMore')} ${P.count - P.alone}</b>` : ''}</p>`;
  h += ask + stk;
  if (P.tooLong.length) h += `<p class="warn">${t('tooLong')}: ${P.tooLong.map(x => x.len).join(' · ')}</p>`;
  if (dbl.length) h += `<div class="pairbox"><div class="pairhd">${t('pairHead')}</div>${dbl.map(b => { const a = ++k, z = ++k; return one(b, `${t('rod')} ${a} + ${z}`); }).join('')}</div>`;
  if (sgl.length) h += (dbl.length ? `<div class="pairhd sgl">${t('singleHead')}</div>` : '') + sgl.map(b => one(b, `${t('rod')} ${++k}`)).join('');
  return h;
}
function optHTML(plans) {
  return plans.map(g => `<div class="card pw"><h2>${t('color')}: ${esc(g.name) || t('noColor')}</h2>${rodHTML(g.F, g.bf, t('frameRod'))}${rodHTML(g.I, g.bi, t('inlRod'))}</div>`).join('')
    + `<p><b>${t('totalRods')}:</b> ${t('frameRod')} ${plans.reduce((a, g) => a + g.F.count, 0)} · ${t('inlRod')} ${plans.reduce((a, g) => a + g.I.count, 0)}</p>`;
}
function viewOpt() {
  const d = dayOf(), o = OPT(), plans = optPlans(d);
  const f = (k, lab) => `<label class="sm">${t(lab)}<input type="number" step="0.1" data-o="${k}" value="${o[k]}"></label>`;
  return `<section class="panel"><div class="row"><label class="sm">${t('date')}<input id="dayD" type="date" value="${esc(d)}"></label>
  <div class="btns"><button class="btn" id="dPrev">‹ ${t('prevDay')}</button><button class="btn" id="dToday">${t('todayB')}</button><button class="btn" id="dNext">${t('nextDay')} ›</button></div></div>
  <div class="row">${f('barF', 'barF')}${f('barI', 'barI')}${f('kerf', 'kerf')}${f('trim', 'trim')}<label class="chk"><input type="checkbox" id="oPair"${o.pair ? ' checked' : ''}> ${t('pair')}</label></div>
  ${plans.length ? optHTML(plans) + `<div class="btns"><button class="btn pri" id="oPdf">${t('pdf')}</button><button class="btn" id="oDone">${t('allDone')}</button></div>` : `<p class="hint">${dayWins(d, 'done').length ? t('allDoneMsg') : t('noDay')}</p>`}</section>`;
}
function bindOpt() {
  $('dayD').onchange = e => { U.day = e.target.value; saveUI(); render(); };
  $('dPrev').onclick = () => shiftDay(-1); $('dNext').onclick = () => shiftDay(1); $('dToday').onclick = () => { U.day = ''; saveUI(); render(); };
  document.querySelectorAll('[data-o]').forEach(el => (el.onchange = () => { const v = Object.assign({}, store.prices?.values || {}); v.opt = Object.assign(OPT(), { [el.dataset.o]: +el.value || 0 }); store.prices = { values: v, updatedAt: Date.now() }; store.savePrices(); syncSoon(); setTimeout(render, 0); }));
  $('oPair').onchange = e => { const v = Object.assign({}, store.prices?.values || {}); v.opt = Object.assign(OPT(), { pair: e.target.checked }); store.prices = { values: v, updatedAt: Date.now() }; store.savePrices(); syncSoon(); setTimeout(render, 0); };
  document.querySelectorAll('[data-useask]').forEach(b => (b.onclick = () => { const ids = [...b.parentElement.querySelectorAll('[data-ask]:checked')].map(x => x.dataset.ask); U.okStock = [...okStock(), ...ids]; saveUI(); render(); }));
  document.querySelectorAll('[data-gone]').forEach(b => (b.onclick = () => { saveStock(STOCK().filter(x => x.id !== b.dataset.gone)); render(); }));
  if ($('oDone')) $('oDone').onclick = () => confirmBox(t('allDoneQ'), () => finishDay());
  if ($('oPdf')) $('oPdf').onclick = () => { const d = dayOf(); printSheets(`<p>${t('date')}: ${esc(d)}</p>${optHTML(optPlans(d))}`, `${t('opt')} — ${esc(d)}`); };
}
/* ---------- إعادة الاستخدام ---------- */
function viewReuse() {
  const st = STOCK(), o = OPT(), grp = {};
  st.forEach(x => { const k = x.prof + '|' + colorKey(x); (grp[k] = grp[k] || { prof: x.prof, color: x.color, list: [] }).list.push(x); });
  return `<section class="panel"><h2>${t('reuse')}</h2><p class="hint">${t('reuseNote')}</p>
  <div class="row"><label class="sm">${t('prof')}<select id="rProf"><option value="F">${t('frameRod')}</option><option value="I">inL</option></select></label><label>${t('color')}<input id="rCol" list="dlCol" autocomplete="off"><datalist id="dlCol">${colorOpts()}</datalist></label><label class="sm">${t('lenCm')}<input id="rLen" type="number" step="0.1" inputmode="decimal"></label><label class="sm">${t('count')}<input id="rN" type="number" value="1" min="1"></label><button class="btn pri" id="rAdd">${t('addOff')}</button></div>
  <div class="row"><label class="sm">${t('keepMin')}<input type="number" step="1" data-o="keep" value="${o.keep}"></label></div>
  ${st.length ? Object.values(grp).map(g => `<div class="card"><b>${g.prof === 'F' ? t('frameRod') : 'inL'}${g.color ? ' · ' + esc(g.color) : ''}</b> <span class="hint">${g.list.length} · ${r2(g.list.reduce((a, x) => a + x.len, 0) / 100)} ${t('m')}</span>
  <div class="chips">${g.list.sort((a, b) => b.len - a.len).map(x => `<span class="tag">${x.len} ${t('cm')} <span class="hint">${esc(x.at || '')}</span> <button class="btn sm" data-rdel="${x.id}">✕</button></span>`).join('')}</div></div>`).join('') : `<p class="hint">${t('empty')}</p>`}</section>`;
}
function bindReuse() {
  $('rAdd').onclick = () => { const len = +$('rLen').value, n = Math.max(1, +$('rN').value || 1); if (!(len > 0)) return; const add = [...Array(n)].map(() => ({ id: uid(), prof: $('rProf').value, color: $('rCol').value.trim(), len, at: today() })); saveStock([...STOCK(), ...add]); render(); };
  document.querySelectorAll('[data-rdel]').forEach(b => (b.onclick = () => { saveStock(STOCK().filter(x => x.id !== b.dataset.rdel)); render(); }));
  document.querySelectorAll('[data-o]').forEach(el => (el.onchange = () => { const v = Object.assign({}, store.prices?.values || {}); v.opt = Object.assign(OPT(), { [el.dataset.o]: +el.value || 0 }); store.prices = { values: v, updatedAt: Date.now() }; store.savePrices(); syncSoon(); }));
}
/* ---------- السجل ---------- */
// كل عميل معاه ملخصه، وتبويبات للشهور والسنين. الأعواد بتتحسب في الخلفية عشان الشاشة ماتقفش
const HV = ['hCust', 'hMonth', 'hYear'], hView = () => (HV.includes(U.histTab) ? U.histTab : 'hCust');
const BARS = new Map(); // عدد الأعواد لكل مجموعة قطع اتحسبت قبل كده
const HS = { jobs: [], run: 0, open: new Set(), calc: new Map(), sm: null };
const whole = x => Math.round(x).toLocaleString();
// الحساب بيتعمل مرة واحدة لكل شباك في الفتحة الواحدة للسجل
function hGet(r) { let x = HS.calc.get(r.id); if (!x) { const c = calc(r, HS.sm ??= samples()); HS.calc.set(r.id, x = { c, k: cost(r, c, P()) }); } return x; }
function barOne(j, peek) {
  const o = OPT(), key = JSON.stringify([j.prof === 'F' && o.pair ? 2 : 1, j.prof === 'F' ? o.barF : o.barI, o.kerf, o.trim, j.lens]);
  if (!BARS.has(key) && !peek) BARS.set(key, countBars(j.lens.map(len => ({ len })), { bar: j.prof === 'F' ? o.barF : o.barI, kerf: o.kerf, trim: o.trim }, j.prof === 'F' && !!o.pair, 300).count);
  return BARS.get(key);
}
// مكان رقم الأعواد: بيتملي لما الحساب يخلص. prof فاضي = الفريم + inL
const barSlot = (id, prof = '') => `<span data-bars="${id}" data-prof="${prof}">…</span>`;
function fillBars() {
  document.querySelectorAll('#hl [data-bars]').forEach(el => {
    let n = 0; for (const j of HS.jobs[+el.dataset.bars]) { if (el.dataset.prof && j.prof !== el.dataset.prof) continue; const v = barOne(j, true); if (v === undefined) return; n += v; }
    el.textContent = n.toLocaleString(); el.removeAttribute('data-bars');
  });
}
function runBars() {
  const run = ++HS.run, todo = HS.jobs.flat(); let i = 0;
  const step = () => { if (run !== HS.run || U.view !== 'hist') return; const until = Date.now() + 25; try { while (i < todo.length && Date.now() < until) barOne(todo[i++]); } catch (e) { logErr('app', e); return; } fillBars(); if (i < todo.length) setTimeout(step, 0); };
  step();
}
function sumTiles(S, id, cls = '') {
  return `<div class="tiles ${cls}"><span><b>${S.n.toLocaleString()}</b>${t('windows')}</span><span><b>${barSlot(id)}</b>${t('rods')}</span><span><b>${r2(S.area).toLocaleString()}</b>${t('m2')}</span><span><b>${whole(S.cost)}</b>${t('hCost')} (${esc(CUR())})</span></div>`;
}
function sumMore(S, id, key) {
  const row = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`, U3 = { m2: t('m2'), m: t('m') };
  return `<details data-ho="${esc(key)}"${HS.open.has(key) ? ' open' : ''}><summary>${t('hMore')}</summary><table class="cost"><tbody>
  ${key[0] === 'c' ? row(t('hDone'), S.done) : ''}${S.single ? row(t('single'), S.single) : ''}${S.double ? row(t('double'), S.double) : ''}${row(t('frameRod'), `${barSlot(id, 'F')} ${t('rods')}`)}${row(t('inlRod'), `${barSlot(id, 'I')} ${t('rods')}`)}</tbody></table>
  <h3>${t('cost')}</h3><table class="cost"><tbody>${Object.entries(S.lines).map(([k, l]) => `<tr><td>${t(k)}</td><td class="hint">${U3[l.unit] ? `${r2(l.qty).toLocaleString()} ${U3[l.unit]}` : ''}</td><td>${whole(l.total)}</td></tr>`).join('')}<tr class="tot"><td>${t('total')}</td><td></td><td>${whole(S.cost)} ${esc(CUR())}</td></tr></tbody></table></details>`;
}
const addJobs = wins => HS.jobs.push(barJobs(wins, hGet, colorKey)) - 1;
const perName = k => (!k ? t('hNoDate') : k.length === 4 ? k : new Date(k + '-15T12:00:00').toLocaleDateString(U.lang === 'ar' ? 'ar-EG-u-nu-latn' : U.lang, { month: 'long', year: 'numeric' }));
function viewHist() { HS.calc.clear(); HS.sm = null; const v = hView(), del = store.records.filter(r => r.deleted && valid(r)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return `<section class="panel"><div class="tabs">${HV.map(k => `<button class="btn${k === v ? ' pri' : ''}" data-ht="${k}" aria-pressed="${k === v}">${t(k)}</button>`).join('')}</div>
  ${v === 'hCust' ? `<label>${t('search')}<input id="q" value="${esc(U.q)}"></label>` : ''}<p class="hint">${t(v === 'hCust' ? 'hBarsCust' : 'hBarsPer')}</p><div id="hl"></div>
  <div class="btns"><button class="btn" id="hCsv">${t('csvAll')}</button></div>
  ${del.length ? `<details class="donebox"><summary>${t('trash')} (${del.length})</summary><table><tbody>${del.slice(0, 100).map(r => `<tr><td>${esc(r.cust || '—')}</td><td dir="ltr">${r.w}×${r.h}</td><td>${esc(r.date)}</td><td class="hint">${esc(r.by || '')}</td><td><button class="btn sm" data-restore="${r.id}">${t('restore')}</button></td></tr>`).join('')}</tbody></table></details>` : ''}</section>`; }
function histList() {
  HS.jobs = []; $('hl').innerHTML = (hView() === 'hCust' ? histCust() : histPer(hView() === 'hYear' ? 4 : 7)) || `<p class="hint">${t(hView() === 'hCust' ? 'empty' : 'hNoDone')}</p>`; runBars();
}
function histCust() {
  const q = U.q.trim().toLowerCase(), groups = new Map();
  store.live().forEach(r => { if (!groups.has(r.custId)) groups.set(r.custId, []); groups.get(r.custId).push(r); });
  const G = [...groups.values()].map(w => w.sort((a, b) => a.createdAt - b.createdAt)).filter(w => !q || w.some(r => `${r.cust} ${r.date} ${r.w}x${r.h} ${r.w}×${r.h} ${r.w} ${r.h} ${r.room} ${r.color || ''} ${r.color2 || ''}`.toLowerCase().includes(q)))
    .sort((a, b) => Math.max(...b.map(r => r.updatedAt || 0)) - Math.max(...a.map(r => r.updatedAt || 0)));
  return G.slice(0, 200).map(w => { const ok = w.filter(valid), S = sumWins(ok, hGet), id = addJobs(ok);
    return `<div class="card"><div class="ch"><b>${esc(w[0].cust || '—')}</b><span class="hint">${esc(w[0].date)}</span><button class="btn sm" data-pdf="${w[0].custId}">${t('pdf')}</button></div>
    ${ok.length ? sumTiles(S, id) : ''}<div class="chips">${w.map(r => `<button class="btn sm" data-open="${r.id}" title="${esc(r.by || '')}">${r.done ? '✓ ' : ''}${r.w}×${r.h}${r.qty > 1 ? ' ×' + r.qty : ''} · ${t(r.type)}</button>`).join('')}</div>${ok.length ? sumMore(S, id, 'c' + w[0].custId) : ''}</div>`; }).join('');
}
function histPer(len) {
  // الشهور والسنين: اللي اتعلّم «تم» بس
  return byPeriod(store.live().filter(r => r.done && valid(r)), len).map(([k, w]) => { const S = sumWins(w, hGet), id = addJobs(w);
    const months = len === 4 && k ? `<div class="scx"><table class="mon"><thead><tr><th>${t('hMon')}</th><th>${t('windows')}</th><th>${t('rods')}</th><th>${t('hCost')}</th></tr></thead><tbody>${byPeriod(w, 7).map(([m, x]) => { const s = sumWins(x, hGet); return `<tr><td>${esc(perName(m).replace(k, '').trim())}</td><td>${s.n}</td><td>${barSlot(addJobs(x))}</td><td>${whole(s.cost)}</td></tr>`; }).join('')}</tbody></table></div>` : '';
    return `<div class="card"><div class="ch"><b class="per">${esc(perName(k))}</b><span class="hint">${t('hCust')}: ${S.custs}</span></div>${sumTiles(S, id, 'big')}${months}${sumMore(S, id, 'p' + k)}</div>`; }).join('');
}
function bindHist() {
  if ($('q')) $('q').oninput = e => { U.q = e.target.value; saveUI(); histList(); };
  document.querySelectorAll('[data-ht]').forEach(b => (b.onclick = () => { U.histTab = b.dataset.ht; saveUI(); render(); }));
  $('hCsv').onclick = () => csvExport(store.live().filter(valid), 'plisse-sijil');
  document.querySelectorAll('[data-restore]').forEach(b => (b.onclick = () => { const r = store.records.find(x => x.id === b.dataset.restore); r.deleted = false; store.upsert(r); syncSoon(); render(); }));
  $('hl').onclick = e => { const o = e.target.closest('[data-open]'), p = e.target.closest('[data-pdf]');
    if (o) { cur = store.records.find(r => r.id === o.dataset.open); U.view = 'calc'; U.cur = cur.id; saveUI(); render(); }
    if (p) pdfCustomer(p.dataset.pdf); };
  // التفاصيل المفتوحة تفضل مفتوحة لما المزامنة تحدّث الشاشة
  $('hl').addEventListener('toggle', e => { const k = e.target.dataset?.ho; if (k) HS.open[e.target.open ? 'add' : 'delete'](k); }, true);
  histList();
}
/* ---------- الأسعار ---------- */
const PK_REST = ['kit1', 'kit2', 'strip1', 'strip2', 'cordm', 'perim', 'inl', 'mag'];
const PKf = () => [...matIds(), ...PK_REST];
const PL = { cordm: 'cordP', perim: 'perimP', inl: 'inlP', mag: 'magP' };
function viewPrices() { const p = P(); return `<section class="panel"><h2>${t('prices')}</h2><div class="row">${PKf().map(k => `<label>${t(PL[k] || k)}<input type="number" step="0.01" data-p="${k}" value="${p[k]}"></label>`).join('')}</div><p class="hint">${t('pricesNote')}</p></section>`; }
function bindPrices() { document.querySelectorAll('[data-p]').forEach(el => (el.onchange = () => { const v = P(); v[el.dataset.p] = +el.value || 0; store.prices = { values: v, updatedAt: Date.now() }; store.savePrices(); syncSoon(); })); }
/* ---------- المعادلات ---------- */
const FK = [['dW', 'fdW'], ['dL', 'fdL'], ['dI', 'fdI'], ['dS', 'fdS'], ['hole', 'fHole'], ['maxSp', 'fMaxSp'], ['tolSp', 'fTolSp'], ['minN', 'fMinN'], ['cordAdd', 'fCordAdd'], ['cordRound', 'fCordRound']];
const LOOKS = ['screen', 'cell', 'curtain', 'blackout'];
let FEX = { type: 'single', mat: 'screen', w: 100, h: 200, qty: 1, motion: 'mid' };
function viewForm() {
  const p = P(), base = ['screen', 'cell', 'curtain', 'blackout'];
  const c = calc(Object.assign({}, FEX, { ov: {} }), samples());
  return `<section class="panel"><h2>${t('form')}</h2><p class="hint">${t('formNote')}</p>
  <h3>${t('fPieces')}</h3><div class="row">${FK.map(([k, l]) => `<label class="sm">${t(l)}<input type="number" step="0.1" data-fk="${k}" value="${FORM[k]}"${FORM[k] !== FORM_DEFAULTS[k] ? ' class="chg"' : ''}><span class="hint">${t('fDef')}: ${FORM_DEFAULTS[k]}</span></label>`).join('')}</div>
  <h3>${t('fMats')}</h3><table><thead><tr><th>${t('mat')}</th><th>${t('fPs')}</th><th>${t('fPrice')} (${CUR()}/${t('m2')})</th><th>${t('fLook')}</th><th></th></tr></thead><tbody>
  ${matIds().map(id => `<tr><td>${base.includes(id) ? esc(t(id)) : `<input data-mn="${id}" value="${esc(MATS[id].name || '')}">`}</td><td><input type="number" step="0.1" data-mps="${id}" value="${MATS[id].ps}"></td><td><input type="number" step="0.01" data-mpr="${id}" value="${p[id] ?? ''}"></td>
  <td>${base.includes(id) ? '' : `<select data-ml="${id}">${LOOKS.map(l => opt(l, MATS[id].look, t(l))).join('')}</select>`}</td><td>${base.includes(id) ? '' : `<button class="btn sm danger" data-mdel="${id}">✕</button>`}</td></tr>`).join('')}</tbody></table>
  <div class="row"><label>${t('fNewMat')}<input id="nmName"></label><label class="sm">${t('fPs')}<input id="nmPs" type="number" step="0.1" value="2.9"></label><label class="sm">${t('fPrice')}<input id="nmPr" type="number" step="0.01"></label><label class="sm">${t('fLook')}<select id="nmLook">${LOOKS.map(l => opt(l, 'curtain', t(l))).join('')}</select></label><button class="btn pri" id="nmAdd">${t('fAdd')}</button></div>
  <h3>${t('fTry')}</h3><div class="row"><label class="sm">${t('w')}<input type="number" id="fxW" value="${FEX.w}"></label><label class="sm">${t('h')}<input type="number" id="fxH" value="${FEX.h}"></label><label class="sm">${t('type')}<select id="fxT">${['single', 'double'].map(v => opt(v, FEX.type, t(v))).join('')}</select></label><label class="sm">${t('mat')}<select id="fxM">${matIds().map(v => opt(v, FEX.mat, t(v))).join('')}</select></label></div>
  ${table(FEX, c, false)}<p><b>${t('cost')}:</b> ${r2(cost(FEX, c, p).total).toLocaleString()} ${CUR()}</p>
  <div class="btns"><button class="btn danger" id="fReset">${t('fReset')}</button></div><p class="hint">${t('fWarn')}</p></section>`;
}
function bindForm() {
  const later = () => setTimeout(render, 0);
  document.querySelectorAll('[data-fk]').forEach(el => (el.onchange = () => { saveForm({ [el.dataset.fk]: el.value === '' ? undefined : +el.value }); later(); }));
  const mset = (id, patch) => { const m = Object.assign({}, FORMV().mats || {}); m[id] = Object.assign({}, m[id] || {}, patch); saveForm({ mats: m }); later(); };
  document.querySelectorAll('[data-mps]').forEach(el => (el.onchange = () => mset(el.dataset.mps, { ps: +el.value })));
  document.querySelectorAll('[data-mn]').forEach(el => (el.onchange = () => mset(el.dataset.mn, { name: el.value.trim() })));
  document.querySelectorAll('[data-ml]').forEach(el => (el.onchange = () => mset(el.dataset.ml, { look: el.value })));
  document.querySelectorAll('[data-mpr]').forEach(el => (el.onchange = () => { const v = P(); v[el.dataset.mpr] = +el.value || 0; store.prices = { values: v, updatedAt: Date.now() }; store.savePrices(); syncSoon(); later(); }));
  document.querySelectorAll('[data-mdel]').forEach(b => (b.onclick = () => { const id = b.dataset.mdel; if (store.live().some(r => r.mat === id || r.mat2 === id)) { alert(t('fInUse')); return; } confirmBox(t('fDelQ'), () => mset(id, { deleted: true })); }));
  $('nmAdd').onclick = () => { const name = $('nmName').value.trim(); if (!name) return; const id = 'm_' + uid(); mset(id, { name, ps: +$('nmPs').value || 2.9, look: $('nmLook').value }); const v = P(); v[id] = +$('nmPr').value || 0; store.prices = { values: v, updatedAt: Date.now() }; store.savePrices(); syncSoon(); };
  $('fxW').onchange = e => { FEX.w = +e.target.value || 100; render(); }; $('fxH').onchange = e => { FEX.h = +e.target.value || 200; render(); };
  $('fxT').onchange = e => { FEX.type = e.target.value; FEX.mat2 = FEX.mat; render(); }; $('fxM').onchange = e => { FEX.mat = e.target.value; FEX.mat2 = e.target.value; render(); };
  $('fReset').onclick = () => confirmBox(t('fResetQ'), () => { const keepMats = Object.fromEntries(Object.entries(FORMV().mats || {}).filter(([id]) => id.startsWith('m_'))); const v = Object.assign({}, store.prices?.values || {}); v.form = { mats: keepMats }; store.prices = { values: v, updatedAt: Date.now() }; store.savePrices(); applyForm(); syncSoon(); render(); });
}
/* ---------- الإعدادات ---------- */
function viewSet() {
  const S = SET(), o = (k, v, l) => opt(v, U[k] || '', l);
  return `<section class="panel"><h2>${t('set')}</h2>
  <h3>${t('setShop')}</h3><div class="row"><label class="grow">${t('shopName')}<input id="sShop" value="${esc(S.shop)}"></label><label class="sm">${t('curSym')}<input id="sCur" value="${esc(S.cur)}" placeholder="${t('cur')}"></label></div>
  <div class="row"><label>${t('logo')}<input type="file" id="sLogo" accept="image/*"></label>${S.logo ? `<img src="${S.logo}" alt="" style="max-height:60px"> <button class="btn sm" id="sLogoDel">${t('del')}</button>` : ''}</div>
  <h3>${t('setDev')}</h3><div class="row">
  <label>${t('lang')}<select id="sLang">${Object.entries(LANGS).map(([k, l]) => opt(k, U.lang, l)).join('')}</select></label>
  <label>${t('fontSz')}<select id="sFont">${o('font', '', t('fN'))}${o('font', 'l', t('fL'))}${o('font', 'xl', t('fXL'))}</select></label>
  <label>${t('theme')}<select id="sTheme">${o('theme', '', t('thAuto'))}${o('theme', 'light', t('thLight'))}${o('theme', 'dark', t('thDark'))}</select></label>
  <label>${t('devName')}<input id="sDev" value="${esc(store.ui.device || '')}" placeholder="${t('devPh')}"></label></div>
  <h3>${t('setSync')}</h3><p>${isLinked() ? '✓ ' + t('linked') : t('syncOff')}</p><div class="btns"><button class="btn" id="sRelink">${t('relink')}</button></div>
  <h3>${t('setFiles')}</h3><div class="btns"><button class="btn" id="sCsv">${t('csvAll')}</button><button class="btn" id="sTpl">${t('csvTpl')}</button><label class="btn">${t('csvImp')}<input type="file" id="sImp" accept=".csv,text/csv" hidden></label></div>
  <p class="hint">${t('csvNote')}</p><p class="hint">${t('backupNote')}</p></section>`;
}
function bindSet() {
  $('sShop').onchange = e => saveSet({ shop: e.target.value.trim() });
  $('sCur').onchange = e => saveSet({ cur: e.target.value.trim() });
  $('sLogo').onchange = e => { const f = e.target.files[0]; if (!f) return; const img = new Image(); img.onload = () => { const k = Math.min(1, 240 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); saveSet({ logo: c.toDataURL('image/png') }); render(); }; img.src = URL.createObjectURL(f); };
  if ($('sLogoDel')) $('sLogoDel').onclick = () => { saveSet({ logo: '' }); render(); };
  $('sLang').onchange = e => { U.lang = e.target.value; saveUI(); render(); };
  $('sFont').onchange = e => { U.font = e.target.value; saveUI(); render(); };
  $('sTheme').onchange = e => { U.theme = e.target.value; saveUI(); render(); };
  $('sDev').onchange = e => { store.ui.device = e.target.value.trim(); store.saveUI(); };
  $('sRelink').onclick = () => signIn();
  $('sCsv').onclick = () => csvExport(store.live().filter(valid), 'plisse-sijil');
  $('sTpl').onclick = () => csvExport([], 'plisse-template');
  $('sImp').onchange = e => { const f = e.target.files[0]; if (f) f.text().then(txt => { const n = csvImport(txt); alert(t('csvDone').replace('{n}', n)); render(); }); };
}
/* ---------- إكسيل (CSV) ---------- */
const COLS = ['cust', 'phone', 'date', 'w', 'h', 'qty', 'type', 'mat', 'mat2', 'motion', 'mag', 'inl', 'color', 'color2', 'room', 'note', 'done'];
const ARf = () => ({ type: ['single', 'double'], mat: matIds(), mat2: matIds(), motion: ['mid', 'full'] });
function csvExport(recs, name) {
  const AR = ARf();
  const q = v => { v = String(v ?? ''); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  const head = COLS.map(k => t('col_' + k)).concat(t('cost'));
  const s = samples(), lines = recs.map(r => COLS.map(k => AR[k] ? t(r[k] || AR[k][0]) : k === 'mag' || k === 'done' ? (r[k] ? '✓' : '') : k === 'inl' ? (r.inl || (r.type === 'double' ? 2 : 1)) : r[k]).concat(r2(cost(r, calc(r, s), P()).total)));
  const csv = '\ufeff' + [head, ...lines].map(l => l.map(q).join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function csvParse(txt) { const rows = [[]]; let f = '', q = false; txt = txt.replace(/^\ufeff/, ''); for (let i = 0; i < txt.length; i++) { const ch = txt[i]; if (q) { if (ch === '"' && txt[i + 1] === '"') { f += '"'; i++; } else if (ch === '"') q = false; else f += ch; } else if (ch === '"') q = true; else if (ch === ',' || ch === ';' || ch === '\t') { rows[rows.length - 1].push(f); f = ''; } else if (ch === '\n') { rows[rows.length - 1].push(f.replace(/\r$/, '')); f = ''; rows.push([]); } else f += ch; } rows[rows.length - 1].push(f); return rows.filter(r => r.some(x => x.trim())); }
function csvImport(txt) {
  const AR = ARf();
  const rows = csvParse(txt); if (rows.length < 2) return 0;
  const names = {}; COLS.forEach(k => Object.values(T).forEach(L => (names[(L['col_' + k] || '').trim()] = k)));
  const idx = rows[0].map(h => names[h.trim()]), back = {}; Object.values(T).forEach(L => Object.entries(L).forEach(([k, v]) => (back[String(v).trim()] = k))); Object.entries(MATS).forEach(([id, m]) => { if (m.name) back[m.name.trim()] = id; });
  const custIds = {}; let n = 0;
  rows.slice(1).forEach(cells => { const r = blank(); idx.forEach((k, j) => { if (!k) return; let v = (cells[j] || '').trim(); if (AR[k]) v = AR[k].includes(back[v]) ? back[v] : AR[k].includes(v) ? v : AR[k][0]; else if (['w', 'h', 'qty', 'inl'].includes(k)) v = +v.replace(',', '.') || ''; else if (k === 'phone') v = telNum(v).replace(/^1\d{9}$/, '0$&'); /* إكسيل بيشيل الصفر اللي في الأول */ else if (k === 'mag' || k === 'done') v = v ? (k === 'done' ? Date.now() : true) : (k === 'done' ? 0 : false); r[k] = v; });
    if (!valid(r)) return; if (!r.date) r.date = today(); const ck = (r.cust || '') + '|' + r.date; r.custId = custIds[ck] || (custIds[ck] = (store.live().find(x => x.cust === r.cust && x.date === r.date) || {}).custId || uid()); if (r.type === 'single') r.inl = r.inl === 2 ? 2 : ''; store.upsert(r); n++; });
  syncSoon(); return n;
}
/* ---------- المطور ---------- */
function viewDev() {
  const s = samples(), ex = store.expertise, bands = [[60, 100], [100, 130], [130, 180], [180, 200], [200, 206], [206, 215], [215, 300]];
  const br = bands.map(([a, b]) => { const r = s.filter(x => x[1] >= a && x[1] < b); if (!r.length) return ''; const c = {}; r.forEach(x => (c[x[3]] = (c[x[3]] || 0) + 1)); const [n, k] = Object.entries(c).sort((p, q) => q[1] - p[1])[0]; const p = Math.round(k / r.length * 100);
    return `<tr><td dir="ltr">${a}–${b}</td><td>${n}</td><td class="bar"><i style="width:${p}%"></i></td><td>${p}% · ${r.length}</td></tr>`; }).join('');
  const p10 = Math.round(s.filter(x => x[4] > 0).length / s.length * 100), m10 = Math.round(s.filter(x => x[4] < 0).length / s.length * 100);
  // الشبابيك الجديدة: اللي اتدخلت في البرنامج، والبرنامج اقترح إيه واتعمل إيه
  const base = store.expertise?.samples || HISTORY;
  const mine = store.live().filter(valid).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const edits = mine.filter(isEdit), done = mine.filter(r => r.done), okAsIs = done.filter(r => !isEdit(r));
  const acc = done.length ? Math.round(okAsIs.length / done.length * 100) : null;
  const rows = mine.slice(0, 60).map(r => { const c = calc(r, s), g = calc({ ...r, ov: {}, done: 0 }, base);
    const st = isEdit(r) ? `<span class="tag fix">${t('lrnFix')}</span>` : r.done ? `<span class="tag okk">${t('lrnDone')}</span>` : `<span class="hint">${t('lrnWait')}</span>`;
    const ch = (a, b) => (a !== b ? `<s>${a}</s> → <b>${b}</b>` : `${b}`);
    return `<tr><td>${esc(r.date)}</td><td>${esc(r.cust || '—')}</td><td dir="ltr">${r.w}×${r.h}</td><td>${ch(g.n, c.n)}</td><td>${ch(g.longLen, c.longLen)}</td><td>${st}</td></tr>`; }).join('');
  return `<section class="panel">${U.devMode ? diagHTML() : ''}<h2>${t('learned')}</h2>
  <div class="sum"><span><b>${s.length}</b>${t('samples')}</span><span><b>${HISTORY.length}</b>${t('fromBook')}</span><span><b>${edits.length + done.filter(r => !isEdit(r)).length}</b>${t('lrnNew')}</span><span><b>${acc === null ? '—' : acc + '%'}</b>${t('lrnAcc')}</span></div>
  <p class="hint">${t('lrnHow')}</p>
  <h3>${t('newWins')} (${mine.length})</h3>
  ${mine.length ? `<table><thead><tr><th>${t('date')}</th><th>${t('name')}</th><th>${t('size')}</th><th>${t('intervals')}</th><th>${t('cordL')}</th><th></th></tr></thead><tbody>${rows}</tbody></table><p class="hint">${t('lrnLegend')}</p>` : `<p class="hint">${t('empty')}</p>`}
  <h3>${t('bands')}</h3><table><tbody>${br}</tbody></table><h3>${t('cordStats')}</h3><p>+10: ${p10}% · −10: ${m10}% · ${t('formula')}: ${100 - p10 - m10}%</p>
  <p class="hint">${t('aiFile')}: ${ex ? `${t('aiDate')} ${new Date(ex.updatedAt).toLocaleString()}` : t('aiNone')}</p></section>`;
}
/* ---------- وضع المطوّر: حالة الأجهزة والأعطال ---------- */
// بيتفتح بـ 5 دوسات على رقم النسخة. ده إخفاء مش حماية: الكود منشور للكل، فمفيش هنا أي سر.
// كل جهاز بينشر سجل واحد عن نفسه (kind: 'dev') مع المزامنة. deleted عشان مايظهرش في أي مكان تاني، حتى في النسخ القديمة.
const uaShort = () => { const a = navigator.userAgent; return [/iPhone|iPad/.exec(a)?.[0] || /Android/.exec(a)?.[0] || /Windows|Mac|Linux/.exec(a)?.[0], /Edg|Firefox|Chrome|Safari/.exec(a)?.[0]].filter(Boolean).join(' · '); };
const kb = () => { let n = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); n += k.length + localStorage.getItem(k).length; } } catch {} return Math.round(n / 1024); };
const mySnap = () => ({ id: 'dev_' + diagId, kind: 'dev', deleted: true, custId: 'dev_' + diagId, by: store.ui.device || '', ver: VER, ua: uaShort(), linked: isLinked(), pend: pending(), wins: store.live().length, kb: kb(), errs: diagErrs().map(e => ({ ...e })) });
let pubAt = 0, pubSig = '';
// بينشر لو فيه عطل جديد (بحد أقصى مرة في الدقيقة)، أو كل نص ساعة عشان نعرف إن الجهاز شغال
function publishDiag() {
  const s = mySnap(), sig = JSON.stringify([s.by, s.errs.map(e => [e.k, e.m, e.s, e.v])]), age = Date.now() - pubAt;
  if (age < 60000 || (sig === pubSig && age < 30 * 60000)) return;
  pubAt = Date.now(); pubSig = sig; store.upsert(s);
}
function devices() {
  const others = store.records.filter(r => r.kind === 'dev' && r.id !== 'dev_' + diagId && Date.now() - r.updatedAt < 60 * 864e5).sort((a, b) => b.updatedAt - a.updatedAt);
  return [{ ...mySnap(), updatedAt: Date.now(), me: true }, ...others];
}
const devLabel = d => d.by || d.ua || '—';
const allErrs = () => devices().flatMap(d => (d.errs || []).map(e => ({ ...e, d }))).sort((a, b) => b.t - a.t);
const newErrs = () => allErrs().filter(e => e.t > (U.diagSeen || 0)).length;
const when = ms => new Date(ms).toLocaleString(U.lang === 'ar' ? 'ar-EG' : U.lang, { dateStyle: 'short', timeStyle: 'short' });
// عيوب في الشبابيك نفسها (اللي لسه ماتعملتش)
function dataIssues() {
  const s = samples(), o = OPT(), res = [];
  store.live().filter(r => !r.done).forEach(r => {
    const w = [];
    if (!valid(r)) w.push(t('dgNoSize')); else {
      if ([r.w, r.h].some(v => +v < 30 || +v > 400)) w.push(t('oddSize'));
      if (!MATS[r.mat] || (r.type === 'double' && r.mat2 && !MATS[r.mat2])) w.push(t('dgNoMat'));
      const c = calc(r, s); if (c.over35) w.push(t('over35'));
      if (c.rows.some(([p, len]) => p !== 'strip' && len > (p === 'inL' ? o.barI : o.barF) - 2 * o.trim)) w.push(t('tooLong'));
    }
    if (!(r.cust || '').trim()) w.push(t('dgNoName'));
    if (w.length) res.push({ r, w });
  });
  return res;
}
// شرح القص (OR) والتعلّم (ML) بأرقام حقيقية من نفس الدوال اللي البرنامج شغال بيها
const XP = { or: false, ml: false, w: 100, h: 200, type: 'single' };
const eqs = L => `<div class="eq" dir="ltr">${L.map(x => `<div>${x}</div>`).join('')}</div>`;
const steps = L => `<ol>${L.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`;
function orDraw() { if ($('orIn')) $('orIn').innerHTML = orHTML(); }
function orHTML() {
  const o = OPT(), cap = b => r2(b - 2 * o.trim + o.kerf);
  // اليوم المختار، ولو فاضي: آخر يوم فيه شبابيك
  const days = [...new Set(store.live().filter(valid).map(r => r.date))].sort(), d = days.includes(dayOf()) ? dayOf() : days[days.length - 1], wins = d ? dayWins(d, 'all') : [];
  const rows = wins.length ? optPlansW(wins).flatMap(g => [['F', t('frameRod'), g.bf], ['I', 'inL', g.bi]].map(([k, nm]) => { const P = g[k], n = [...P.bars, ...(P.stockBars || [])].reduce((a, b) => a + b.cuts.length * (b.x2 ? 2 : 1), 0); if (!n) return '';
    const st = P.proven ? `<span class="tag okk">${t('orProven')}</span>` : P.checking ? `<span class="tag">${t('checking')}</span>` : `<span class="tag fix">${t('orOpen')}</span>`;
    return `<tr><td>${esc(g.name) || t('noColor')} · ${nm}</td><td>${n}</td><td>${P.count}</td><td>${P.lb ?? '—'}</td><td>${Math.round(P.eff * 100)}%</td><td>${st}${P.solver ? ' HiGHS' : ''}</td></tr>`; })).join('') : '';
  return `<p>${t('orWhat')}</p><h3>${t('xpEq')}</h3>${eqs(['min &Sigma;<sub>p</sub> x<sub>p</sub>', '&Sigma;<sub>p</sub> a<sub>ip</sub> &middot; x<sub>p</sub> &ge; d<sub>i</sub>', `&Sigma;<sub>i</sub> a<sub>ip</sub> &middot; (len<sub>i</sub> + ${o.kerf}) &le; ${o.barF} &minus; 2&times;${o.trim} + ${o.kerf} = ${cap(o.barF)}`, 'x<sub>p</sub> = 0, 1, 2, &hellip;', `LB = &lceil; &Sigma;(len + ${o.kerf}) / ${cap(o.barF)} &rceil;`])}
  <p class="hint">${t('orKey')}</p><h3>${t('xpSteps')}</h3>${steps(t('orSteps'))}
  <h3>${t('orLive')}${d ? ` — ${esc(d)}` : ''}</h3>${rows ? `<div class="scx"><table><thead><tr><th></th><th>${t('orPcs')}</th><th>${t('rods')}</th><th>${t('orLB')}</th><th>${t('eff')}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div><p class="hint">${t('orLBnote')}</p>` : `<p class="hint">${t('empty')}</p>`}`;
}
// اختبار الدقة: كل شباك في الدفتر بيتخبّى، والبرنامج يخمّنه من الباقي
let looC = null;
function loo() {
  const key = JSON.stringify(FORM); if (looC?.key === key) return looC;
  let ml = 0, fo = 0; HISTORY.forEach((r, i) => { if (explainN(r[1], r[2], HISTORY.filter((_, j) => j !== i)).n === r[3]) ml++; if (explainN(r[1], r[2], []).n === r[3]) fo++; });
  return (looC = { key, ml, fo, all: HISTORY.length });
}
function mlDraw() {
  if (!$('mlIn')) return; $('mlIn').innerHTML = mlHTML(); mlTry();
  $('mxW').oninput = e => { XP.w = +e.target.value; mlTry(); }; $('mxH').oninput = e => { XP.h = +e.target.value; mlTry(); }; $('mxT').onchange = e => { XP.type = e.target.value; mlTry(); };
}
function mlHTML() {
  const F = FORM, A = loo(), s = samples(), base = store.expertise?.samples || HISTORY;
  const fixes = store.live().filter(r => valid(r) && isEdit(r)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const line = (nm, was, now, hand) => `<tr><td>${nm}</td><td>${was}</td><td><b>${hand}</b></td><td>${now} ${now === hand ? '<span class="tag okk">✓</span>' : `<span class="tag fix">${t('mlNot')}</span>`}</td></tr>`;
  const rows = fixes.slice(0, 40).map(r => { const raw = { ...r, ov: {}, done: 0, fz: null }, a = calc(raw, base), b = calc(raw, s), nm = `${esc(r.cust || '—')}<br><span dir="ltr">${r.w}×${r.h}</span>`;
    return (r.ov.n ? line(`${nm} · ${t('intervals')}`, a.n, b.n, +r.ov.n) : '') + (r.ov.cord ? line(`${nm} · ${t('cordL')}`, a.longLen, b.longLen, +r.ov.cord) : ''); }).join('');
  return `<p>${t('mlWhat')}</p><h3>${t('intervals')}</h3>${eqs([`d = |H &minus; H<sub>i</sub>| + 1.5 &middot; [type &ne; type<sub>i</sub>]`, `n<sub>i</sub>&prime; = round( n<sub>i</sub> &middot; (H &minus; ${F.hole}) / (H<sub>i</sub> &minus; ${F.hole}) )`, 'vote(n) = &Sigma; 1 / (1 + d)', `formula: n = max( ${F.minN}, &lceil; (H &minus; ${F.hole}) / ${F.maxSp} &rceil; )`, ...N_BANDS.map(([a, b, n]) => `${a} &le; H &le; ${b}: n &ge; ${n}`), ...N_FIXED.map(([a, b, n]) => `${a} &le; H &le; ${b}: n = ${n}`)])}${steps(t('mlSteps'))}
  <h3>${t('cordL')}</h3>${eqs([`cord = &lceil; 2 &middot; (H &minus; ${F.dL} + W + ${F.cordAdd}) &rceil;<sub>${F.cordRound}</sub> + &Delta;`, ...Object.entries(CORD_EASY).map(([a, b]) => `${a} &rarr; ${b}`), 'd = |W &minus; W<sub>i</sub>| / 2 + |H &minus; H<sub>i</sub>| / 4 + 2 &middot; [type &ne; type<sub>i</sub>]'])}<p class="hint">${t('mlCord')}</p>
  <h3>${t('mlTry')}</h3><div class="row"><label class="sm">${t('w')}<input id="mxW" type="number" inputmode="decimal" value="${XP.w}"></label><label class="sm">${t('h')}<input id="mxH" type="number" inputmode="decimal" value="${XP.h}"></label><label class="sm">${t('type')}<select id="mxT">${['single', 'double'].map(v => opt(v, XP.type, t(v))).join('')}</select></label></div><div id="mxOut"></div>
  <h3>${t('mlAcc')}</h3><div class="sum"><span><b dir="ltr">${A.ml} / ${A.all}</b>${t('mlAccMl')}</span><span><b dir="ltr">${A.fo} / ${A.all}</b>${t('mlAccF')}</span></div><p class="hint">${t('mlAccNote')}</p>
  <h3>${t('mlFix')} (${fixes.length})</h3>${rows ? `<div class="scx"><table><thead><tr><th></th><th>${t('mlWas')}</th><th>${t('mlHand')}</th><th>${t('mlNow')}</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="hint">${t('mlNoFix')}</p>`}`;
}
function mlTry() {
  const { w, h, type } = XP, el = $('mxOut'); if (!(w > 0 && h > FORM.hole)) { el.innerHTML = ''; return; }
  const s = samples(), tc = tcode({ type }), E = explainN(h, tc, s), C = explainCord(w, h, tc, s), c = calc({ type, mat: 'screen', w, h, qty: 1 }, s);
  el.innerHTML = `<p><b>${t('intervals')}: ${E.n}</b> — ${t('mlWhy_' + E.why)}</p>${E.near.length ? `<table><thead><tr><th>${t('mlNear')}</th><th>${t('intervals')}</th><th>d</th><th>${t('mlVote')}</th></tr></thead><tbody>${E.near.map(x => `<tr><td><span dir="ltr">${x.r[0]}×${x.r[1]}</span> · ${t(x.r[2] ? 'double' : 'single')}</td><td>${x.n}</td><td>${r2(x.d)}</td><td>${x.w ? r2(x.w) : '—'}</td></tr>`).join('')}</tbody></table>` : ''}
  ${Object.keys(E.votes).length ? `<p class="hint">${t('mlVotes')}: ${Object.entries(E.votes).sort((a, b) => b[1] - a[1]).map(([n, v]) => `<b>${n}</b> = ${r2(v)}`).join(' · ')}</p>` : ''}
  <p><b>${t('cordL')}: ${c.longLen}</b> — ${C.cd ? `${c.base} ${C.cd > 0 ? '+' : '−'} ${Math.abs(C.cd)}` : t('mlWhy_formula')}</p>`;
}
// كود البرنامج: عرض وبحث، والتعديل بيفتح في GitHub
const CD = { open: false, f: '', line: 0, q: '', txt: new Map() };
// مكان العطل "app.js:120" → ['js/app.js', 120]
const codeAt = s => { const m = /^([\w-]+\.js):(\d+)$/.exec(s || ''); return m && CODE_FILES.includes('js/' + m[1]) ? ['js/' + m[1], +m[2]] : null; };
async function codeText(f) { if (!CD.txt.has(f)) { const r = await fetch(f); if (!r.ok) throw new Error(`${f} ${r.status}`); CD.txt.set(f, (await r.text()).replace(/\r/g, '')); } return CD.txt.get(f); }
const codeEdit = f => `<a class="btn pri" href="${esc(editUrl(f))}" target="_blank" rel="noopener">${t('cdEdit')}</a>`;
async function codeDraw() {
  const box = $('cdIn'); if (!box) return;
  if (!CD.f) {
    box.innerHTML = `<p class="hint">${t('cdNote')}</p><p class="warn">⚠ ${t('cdWarn')}</p><label>${t('cdSearch')}<input id="cdQ" autocomplete="off" value="${esc(CD.q)}" placeholder="${esc(t('opt'))}"></label><div id="cdRes"></div>`;
    $('cdQ').oninput = e => { CD.q = e.target.value; codeList(); };
    return codeList();
  }
  const f = CD.f; box.innerHTML = `<p class="hint">${t('checking0')}</p>`;
  let L; try { L = (await codeText(f)).split('\n'); } catch { L = null; }
  if (CD.f !== f || !box.isConnected) return;
  box.innerHTML = `<div class="btns"><button class="btn" id="cdBack">${t('cdBack')}</button>${codeEdit(f)}</div><b dir="ltr">${esc(f)}</b>${CD.line ? ` <span class="hint">${t('cdLine')} ${CD.line}</span>` : ''}
  ${L ? `<div class="code" dir="ltr">${L.map((x, i) => `<div${i + 1 === CD.line ? ' class="on"' : ''}><i>${i + 1}</i><span>${esc(x) || ' '}</span></div>`).join('')}</div>` : `<p class="warn">${t('cdFail')}</p>`}`;
  $('cdBack').onclick = () => { CD.f = ''; CD.line = 0; codeDraw(); };
  const on = box.querySelector('.code .on'); if (on) { const c = on.parentElement; c.scrollTop = on.offsetTop - 40; }
}
async function codeList() {
  const q = CD.q, d = t('cdF'), open = () => $('cdRes').querySelectorAll('[data-cf]').forEach(b => (b.onclick = () => { CD.f = b.dataset.cf; CD.line = +b.dataset.cl || 0; codeDraw(); }));
  if (q.trim().length < 2) { $('cdRes').innerHTML = CODE_FILES.map(f => `<button class="cfile" data-cf="${f}"><b dir="ltr">${f}</b><span class="hint">${esc(d[f] || '')}</span></button>`).join(''); return open(); }
  const texts = (await Promise.all(CODE_FILES.map(async f => { try { return [f, await codeText(f)]; } catch { return null; } }))).filter(Boolean);
  if (CD.q !== q || !$('cdRes')) return;
  const R = codeSearch(texts, q);
  $('cdRes').innerHTML = R.length ? R.map(x => `<button class="cfile" data-cf="${x.f}" data-cl="${x.line}"><b dir="ltr">${x.f}:${x.line}</b><span class="snip" dir="auto">${esc(x.pre)}<mark>${esc(x.hit)}</mark>${esc(x.post)}</span></button>`).join('') : `<p class="hint">${t('cdNo')}</p>`;
  open();
}
function diagHTML() {
  const D = devices(), E = allErrs(), I = dataIssues(), seen = U.diagSeen || 0, chg = Object.keys(FORM_DEFAULTS).filter(k => FORM[k] !== FORM_DEFAULTS[k]);
  return `<h2>${t('dgTitle')}</h2>
  <div class="sum"><span><b>${newErrs()}</b>${t('dgNew')}</span><span><b>${D.length}</b>${t('dgDevs')}</span><span><b>${I.length}</b>${t('dgData')}</span></div>
  <h3>${t('dgDevs')}</h3>${D.map(d => `<div class="card"><div class="ch"><b>${esc(devLabel(d))}${d.me ? ` (${t('setDev')})` : ''}</b><span class="tag${d.ver === VER ? ' okk' : ' fix'}">${esc(d.ver)}</span></div>
  <div class="hint">${d.me ? `${t(STAT[syncState])}` : `${t('dgSeen')}: ${when(d.updatedAt)}`} · ${+d.wins || 0} ${t('windows')} · ${+d.pend || 0} ${t('notSynced')} · ${+d.kb || 0} KB${d.by ? ' · ' + esc(d.ua) : ''}</div></div>`).join('')}
  <p class="hint">${t('dgDevNote')}</p>
  <h3>${t('dgErrs')} (${E.length})</h3>${E.length ? E.map(e => `<div class="card"><div class="ch"><b>${t('dgK_' + e.k)}</b>${e.t > seen ? `<span class="tag fix">${t('dgNewTag')}</span>` : ''}<span class="hint">${esc(devLabel(e.d))} · ${when(e.t)}${e.n > 1 ? ` · ×${+e.n}` : ''}</span></div>
  <div class="errm" dir="ltr">${esc(e.m)}</div><div class="hint" dir="ltr">${esc([e.v, e.s, e.view].filter(Boolean).join(' · '))}</div>${codeAt(e.s) ? `<button class="btn sm" data-cat="${esc(e.s)}">${t('cdAt')}</button>` : ''}</div>`).join('') : `<p class="hint">${t('dgNone')}</p>`}
  <div class="btns"><button class="btn pri" id="dgCopy">${t('dgCopy')}</button><button class="btn" id="dgSeen">${t('dgMark')}</button><button class="btn" id="dgOff">${t('dgOff')}</button></div>
  <details id="cdBox"${CD.open ? ' open' : ''}><summary>${t('cdTitle')}</summary><div id="cdIn"></div></details>
  <details id="orBox"${XP.or ? ' open' : ''}><summary>${t('orTitle')}</summary><div id="orIn"></div></details>
  <details id="mlBox"${XP.ml ? ' open' : ''}><summary>${t('mlTitle')}</summary><div id="mlIn"></div></details>
  <h3>${t('dgData')} (${I.length})</h3>${I.length ? I.slice(0, 50).map(({ r, w }) => `<div class="card"><div class="ch"><b>${esc(r.cust || '—')} · <span dir="ltr">${esc(r.w)}×${esc(r.h)}</span></b><button class="btn sm" data-open="${esc(r.id)}">${t('open')}</button></div><div class="warn">${w.join(' · ')}</div><div class="hint">${esc(r.date)}${r.by ? ' · ' + esc(r.by) : ''}</div></div>`).join('') : `<p class="hint">${t('dgDataOk')}</p>`}
  ${chg.length ? `<p class="hint">${t('dgForm')}: <span dir="ltr">${chg.map(k => `${k} ${FORM_DEFAULTS[k]}→${FORM[k]}`).join(' · ')}</span></p>` : ''}<hr>`;
}
// تقرير نص يتبعت للمبرمج: من غير أسماء عملاء
const diagText = () => `Plisse ${VER} · ${new Date().toISOString()}\n` + devices().map(d => `\n[${devLabel(d)}] ${d.ver} · ${d.ua} · seen ${new Date(d.updatedAt).toISOString()} · windows ${d.wins} · unsynced ${d.pend} · ${d.kb}KB${d.me ? ' · sync ' + syncState : ''}\n` + ((d.errs || []).map(e => `- ${e.k} ×${e.n} ${new Date(e.t).toISOString()} ${e.v} ${e.s} ${e.view}: ${e.m}`).join('\n') || '- no errors')).join('\n') + `\n\nwindows with issues: ${dataIssues().length}`;
async function copyText(s) {
  try { await navigator.clipboard.writeText(s); } catch { const a = document.createElement('textarea'); a.value = s; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); if (!ok) { prompt(t('dgCopy'), s); return; } }
  toast(t('dgCopied'));
}
function bindDev() {
  if (!U.devMode) return;
  $('dgCopy').onclick = () => copyText(diagText());
  const box = (id, k, draw) => { $(id).ontoggle = () => { if (XP[k] === $(id).open) return; XP[k] = $(id).open; if (XP[k]) draw(); }; if (XP[k]) draw(); };
  box('orBox', 'or', orDraw); box('mlBox', 'ml', mlDraw);
  $('cdBox').ontoggle = () => { CD.open = $('cdBox').open; if (CD.open && !$('cdIn').innerHTML) codeDraw(); };
  if (CD.open) codeDraw();
  $('app').querySelectorAll('[data-cat]').forEach(b => (b.onclick = () => { [CD.f, CD.line] = codeAt(b.dataset.cat); CD.open = true; $('cdBox').open = true; codeDraw(); $('cdBox').scrollIntoView(); }));
  $('dgSeen').onclick = () => { U.diagSeen = Date.now(); saveUI(); render(); };
  $('dgOff').onclick = () => { U.devMode = false; saveUI(); render(); };
  $('app').querySelectorAll('[data-open]').forEach(b => (b.onclick = () => { cur = store.records.find(r => r.id === b.dataset.open); U.view = 'calc'; U.cur = cur.id; saveUI(); render(); }));
}
let taps = 0, tapT = null;
function verTap() { clearTimeout(tapT); tapT = setTimeout(() => (taps = 0), 2000); if (++taps < 5) return; taps = 0; if (U.view === 'calc') { flush(); cur = blank(); U.cur = null; } U.devMode = true; U.view = 'dev'; saveUI(); render(); }
/* ---------- الشات ---------- */
// الفهم في chat.js، وهنا الردود. أي طلب بيغيّر بيانات بيستنى تأكيد بزرار
const CH = { log: [], draft: '' };
const ltr = x => `<bdi dir="ltr">${esc(x)}</bdi>`;
const fill = (k, o) => Object.entries(o).reduce((a, [x, v]) => a.replace(`{${x}}`, () => v), t(k));
const money = x => `${r2(x).toLocaleString()} ${CUR()}`;
const pName = id => t(PL[id] || id);
function goCalc(r) { cur = r; U.view = 'calc'; U.cur = r.id; saveUI(); render(); }
const say = (html, acts = []) => CH.log.push({ html, acts });
const exActs = () => t('cEx').map(x => ({ l: x, f: () => chatAsk(x), keep: true }));
function winList(list, max = 8) { return { html: list.length > max ? `<p class="hint">${fill('cMore', { n: list.length - max })}</p>` : '', acts: list.slice(0, max).map(r => ({ l: `${r.done ? '✓ ' : ''}${r.cust || '—'} · ${r.w}×${r.h}${r.qty > 1 ? ' ×' + r.qty : ''}`, f: () => { const x = store.live().find(y => y.id === r.id); x ? goCalc(x) : say(esc(t('cStale'))); }, keep: true })) }; }
// أي زرار تأكيد بيشتغل مرة واحدة
const confirmActs = (yes, l = t('cYes')) => [{ l, pri: true, f: yes }, { l: t('no'), f: () => say(esc(t('cCancel'))) }];
function chatAsk(text) {
  CH.log.push({ me: true, html: esc(text) });
  try { chatReply(text); } catch (e) { console.warn(e); logErr('app', e); say(esc(t('cUnknown')), exActs()); }
  CH.log = CH.log.slice(-60);
}
function chatReply(text) {
  const all = store.live().filter(valid), s = samples(), costOf = r => cost(r, calc(r, s), P()).total;
  const mats = matIds().map(id => ({ id, names: [...Object.values(T).map(L => L[id]), MATS[id].name].filter(Boolean).concat(id === 'blackout' ? ['معتمة', 'بلاك اوت'] : id === 'curtain' ? ['ستارة'] : []) }));
  const q = chatParse(text, { today: today(), mats, custs: all.map(r => r.cust || ''), colors: all.flatMap(r => [r.color || '', r.color2 || '']) });
  const sum = list => { const S = daySummary(list, s), n = f => list.filter(f).reduce((a, r) => a + (+r.qty || 1), 0); return `<p><b>${S.nW}</b> ${t('windows')} · ${n(r => r.done)} ${t('cMade')} · ${n(r => !r.done)} ${t('cLeft')}<br>${r2(S.area)} ${t('m2')} · ${t('cost')}: <b>${money(S.tot)}</b></p>`; };
  const newest = list => [...list].sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt);
  const which = f => say(esc(t('cWhich')), q.cust.slice(0, 8).map(n => ({ l: n, f: () => f(n) })));
  const winCheck = r => { const c = calc(r, s); return c.rows.every(x => x[1] > 0) && c.av > 0 ? c : null; };
  if (q.k === 'help') return say(esc(t('cHelp')), exActs());
  if (q.k === 'badDate') return say(esc(t('cBadDate')));
  if (q.k === 'calc') {
    const r = Object.assign(blank(), q.win), c = winCheck(r); if (!c) return say(esc(t('cBadSize')));
    return say(`<p>${specs(r)}</p>${[r.w, r.h].some(v => v < 30 || v > 400) ? `<p class="warn">⚠ ${t('oddSize')}</p>` : ''}${table(r, c, false)}<p>${t('cost')}: <b>${money(cost(r, c, P()).total)}</b></p>`, [{ l: t('cOpenCalc'), f: () => goCalc(r) }]);
  }
  if (q.k === 'add') {
    if (!q.cust.length) return say(esc(t('cWho')));
    const ask = name => {
      const r = Object.assign(blank(name), q.win, { date: q.date }); if (!winCheck(r)) return say(esc(t('cBadSize')));
      const same = newest(all.filter(x => x.cust === name)), day = same.find(x => x.date === r.date); // نفس قاعدة الإكسيل: نفس الاسم والتاريخ = نفس الطلب
      if (day) r.custId = day.custId; r.phone = (day || same[0])?.phone || '';
      say(`<p>${esc(t('cAddQ'))}</p><p><b>${esc(name)}</b> · ${ltr(r.date)}<br>${specs(r)}</p>${[r.w, r.h].some(v => v < 30 || v > 400) ? `<p class="warn">⚠ ${t('oddSize')}</p>` : ''}<p>${t('cost')}: <b>${money(costOf(r))}</b></p>`,
        confirmActs(() => { store.upsert(r); syncSoon(); say(esc(t('cAdded')), [{ l: t('open'), f: () => goCalc(r), keep: true }]); }));
    };
    return q.cust.length > 1 ? which(ask) : ask(q.cust[0]);
  }
  if (q.k === 'prices') {
    const p = P(), ids = q.id ? [q.id] : PKf();
    return say(`${q.id ? '' : `<p>${t('cPrices')}:</p>`}<table><tbody>${ids.map(id => `<tr><td>${esc(pName(id))}</td><td><b>${money(+p[id] || 0)}</b></td></tr>`).join('')}</tbody></table>`);
  }
  if (q.k === 'setPrice') {
    if (!q.id || q.v === null) return say(esc(t('cSetWhat')));
    const n = pName(q.id);
    return say(esc(fill('cSetQ', { n, a: +P()[q.id] || 0, b: q.v })), confirmActs(() => { store.prices = { values: Object.assign({}, store.prices?.values || {}, { [q.id]: q.v }), updatedAt: Date.now() }; store.savePrices(); syncSoon(); say(esc(fill('cSetOk', { n, b: q.v }))); }));
  }
  if (q.k === 'stock') {
    const st = STOCK(); if (!st.length) return say(esc(t('cStockNone')));
    const g = {}; st.forEach(x => (g[`${x.prof === 'F' ? t('frameRod') : 'inL'}${x.color ? ' · ' + x.color : ''}`] ??= []).push(x.len));
    return say(`<table><tbody>${Object.entries(g).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v.sort((a, b) => b - a).join(' · ')} ${t('cm')}</td></tr>`).join('')}</tbody></table>`);
  }
  if (q.k === 'status') {
    const at = store.ui.lastSync;
    return say(`<table><tbody><tr><td>${t('cVer')}</td><td>${ltr(VER)}</td></tr><tr><td>${t('setSync')}</td><td>${esc(syncText(syncState))}</td></tr>${isLinked() ? `<tr><td>${t('cUnsent')}</td><td>${pending()}</td></tr>${at ? `<tr><td>${t('cLastSync')}</td><td>${ltr(new Date(at).toLocaleString())}</td></tr>` : ''}` : ''}</tbody></table>${sum(all)}`);
  }
  if ((q.k === 'bars' || q.k === 'done') && q.range) return say(esc(t('cOneDay')));
  if (q.k === 'bars') {
    const pl = optPlans(q.day); if (!pl.length) return say(`${ltr(q.day)}: ${dayWins(q.day, 'done').length ? t('allDoneMsg') : t('noDay')}`);
    const cell = X => X.count + (X.stockBars?.length ? ` + ${X.stockBars.length} ${t('offcutN')}` : ''), long = pl.flatMap(g => [...g.F.tooLong, ...g.I.tooLong]);
    return say(`<p>${ltr(q.day)}</p><table><thead><tr><th>${t('color')}</th><th>${t('frameRod')}</th><th>inL</th></tr></thead><tbody>${pl.map(g => `<tr><td>${esc(g.name) || t('noColor')}</td><td>${cell(g.F)}</td><td>${cell(g.I)}</td></tr>`).join('')}<tr><td><b>${t('totalRods')}</b></td><td><b>${pl.reduce((a, g) => a + g.F.count, 0)}</b></td><td><b>${pl.reduce((a, g) => a + g.I.count, 0)}</b></td></tr></tbody></table>${long.length ? `<p class="warn">${t('tooLong')}: ${long.map(x => x.len).join(' · ')}</p>` : ''}${pl.some(g => g.F.checking || g.I.checking) ? `<p class="hint">${t('cApprox')}</p>` : ''}`,
      [{ l: t('opt'), f: () => { U.day = q.day; U.view = 'opt'; saveUI(); render(); }, keep: true }]);
  }
  if (q.k === 'done') {
    const ids = dayWins(q.day).map(r => r.id); if (!ids.length) return say(`${ltr(q.day)}: ${dayWins(q.day, 'done').length ? t('allDoneMsg') : t('noDay')}`);
    return say(esc(fill('cDoneQ', { n: ids.length, d: q.day })), confirmActs(() => { say(esc(t('cDoneOk'))); setDone(ids.filter(id => store.live().some(r => r.id === id && !r.done)), true); }));
  }
  if (q.k === 'cust' || q.k === 'phone') {
    const show = name => { const list = newest(all.filter(r => (r.cust || '').trim() === name)), tel = list.find(r => r.phone)?.phone;
      const head = `<p><b>${esc(name)}</b> · ${tel ? `<a href="tel:${esc(tel.replace(/[^\d+]/g, ''))}">${ltr(tel)}</a>` : t('cNoPhone')}</p>`;
      if (q.k === 'phone') return say(head); const L = winList(list); say(head + sum(list) + L.html, L.acts); };
    return q.cust.length > 1 ? which(show) : show(q.cust[0]);
  }
  if (q.k === 'todo') { const list = newest(all.filter(r => !r.done)); if (!list.length) return say(esc(t('cAllDone'))); const L = winList(list); return say(sum(list) + L.html, L.acts); }
  if (q.k === 'work') {
    const list = newest(all.filter(r => r.date >= q.from && r.date <= q.to)), head = `<p>${t(q.from === q.to ? 'date' : 'cPer')}: ${ltr(q.from)}${q.to !== q.from ? (RTL.includes(U.lang) ? ' ← ' : ' → ') + ltr(q.to) : ''}</p>`;
    if (!list.length) return say(head + esc(t('cNoWork'))); const L = winList(list); return say(head + sum(list) + L.html, L.acts);
  }
  if (q.k === 'totals') return say(`<p>${new Set(all.map(r => (r.cust || '').trim()).filter(Boolean)).size} ${t('cCusts')}</p>` + sum(all));
  say(esc(t('cUnknown')), exActs());
}
function viewChat() {
  const b = (a, i, j) => `<button class="btn sm${a.pri ? ' pri' : ''}" data-ca="${i}.${j}">${esc(a.l)}</button>`;
  const first = `<div class="msg"><p>${t('cIntro')}</p><div class="chips">${t('cEx').map((x, j) => `<button class="btn sm" data-ex="${j}">${esc(x)}</button>`).join('')}</div><p class="hint">${t('cHelp')}</p></div>`;
  return `<section class="panel chat"><div id="cLog" aria-live="polite">${first}${CH.log.map((m, i) => `<div class="msg${m.me ? ' me' : ''}">${m.html}${m.acts?.length ? `<div class="chips">${m.acts.map((a, j) => b(a, i, j)).join('')}</div>` : ''}</div>`).join('')}</div>
  <form id="cForm"><input id="cIn" autocomplete="off" enterkeyhint="send" aria-label="${t('chat')}" placeholder="${esc(t('cPh'))}" value="${esc(CH.draft)}"><button class="btn pri">${t('cSend')}</button></form></section>`;
}
function bindChat() {
  const again = () => { if (U.view === 'chat') render(); };
  $('cIn').oninput = e => { CH.draft = e.target.value; };
  $('cForm').onsubmit = e => { e.preventDefault(); const x = $('cIn').value.trim(); if (!x) return; CH.draft = ''; chatAsk(x); again(); $('cIn')?.focus(); };
  document.querySelectorAll('[data-ex]').forEach(b => (b.onclick = () => { chatAsk(t('cEx')[+b.dataset.ex]); again(); }));
  document.querySelectorAll('[data-ca]').forEach(b => (b.onclick = () => { const [i, j] = b.dataset.ca.split('.').map(Number), m = CH.log[i], a = m.acts[j]; if (!a.keep) m.acts = []; a.f(); again(); }));
  // آخر رد يبان من أوله
  if (CH.log.length) { const ms = document.querySelectorAll('#cLog .msg'), me = [...ms].reverse().find(x => x.classList.contains('me')); const last = ms[ms.length - 1]; (last.offsetHeight > innerHeight * .6 && me ? me : last).scrollIntoView({ block: last.offsetHeight > innerHeight * .6 ? 'start' : 'end' }); }
}
/* ---------- الهيكل ---------- */
const STAT = { ok: 'syncOk', off: 'syncOff', syncing: 'syncing', err: 'syncErr', setup: 'setup', expired: 'syncExpired', badkey: 'badKey' };
let syncState = 'off';
function syncText(s) { const n = pending(); return t(STAT[s]) + (n && s === 'err' ? ` · ${n} ${t('notSynced')}` : ''); }
function status(s) { syncState = s; if (s === 'ok') { try { freezeOld(); } catch (e) { logErr('app', e); } publishDiag(); } const e = $('sync'); if (e) { e.textContent = syncText(s); e.className = 'sync ' + s; } const b = $('bLogin'); if (b) b.hidden = isLinked(); if (s === 'ok' && arguments[1] && U.view !== 'calc' && U.view !== 'chat') safeRender(); }
// عطل في الشاشة مايتحسبش عطل مزامنة
function safeRender() { try { render(); } catch (e) { console.error(e); logErr('app', e); } }
function render() {
  applyLook(); applyForm();
  document.documentElement.lang = U.lang; document.documentElement.dir = RTL.includes(U.lang) ? 'rtl' : 'ltr';
  const nErr = U.devMode ? newErrs() : 0;
  $('hdr').innerHTML = `<div><h1>${t('title')}</h1><span id="sync" class="sync ${syncState}">${syncText(syncState)}</span> <span class="hint ver" id="ver">${VER}</span></div>
  <nav>${['calc', 'day', 'chat', 'opt', 'reuse', 'hist', 'prices', 'form', 'set', 'dev'].map(v => `<button data-v="${v}" aria-pressed="${U.view === v}">${t(v)}${v === 'dev' && nErr ? ` (${nErr})` : ''}</button>`).join('')}
  <button id="bLogin"${isLinked() ? ' hidden' : ''}>${t('login')}</button></nav>`;
  $('hdr').querySelectorAll('[data-v]').forEach(b => (b.onclick = () => { if (U.view === 'calc' && b.dataset.v !== 'calc') { flush(); cur = blank(); U.cur = null; } U.view = b.dataset.v; saveUI(); render(); syncNow(); }));
  $('bLogin').onclick = () => signIn();
  $('sync').onclick = () => syncNow();
  $('ver').onclick = verTap;
  const v = { calc: [viewCalc, bindCalc], day: [viewDay, bindDay], chat: [viewChat, bindChat], form: [viewForm, bindForm], reuse: [viewReuse, bindReuse], set: [viewSet, bindSet], opt: [viewOpt, bindOpt], hist: [viewHist, bindHist], prices: [viewPrices, bindPrices], dev: [viewDev, bindDev] }[U.view] || [viewCalc, bindCalc];
  $('app').innerHTML = v[0](); v[1]();
}
// لو الشاشة وقعت في الأول، المزامنة والتحديث يفضلوا شغالين عشان العطل يوصل والتصليح ينزل
safeRender();
initSync(status);
if (!isLinked()) freezeOld();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // لما تنزل نسخة جديدة: بتشتغل لوحدها من غير ما تمسح حاجة
  const had = !!navigator.serviceWorker.controller; let done = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !done) { done = true; flush(); location.reload(); } });
  navigator.serviceWorker.register('sw.js').then(r => { r.update(); setInterval(() => r.update(), 30 * 60000); });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
