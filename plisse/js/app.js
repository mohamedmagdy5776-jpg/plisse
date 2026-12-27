import { T, LANGS, RTL } from './i18n.js';
import { calc, cost, PRICE_DEFAULTS, tcode } from './engine.js';
import { HISTORY } from './history.js';
import { store, uid } from './store.js';
import { initSync, signIn, syncSoon, syncNow, pending, isLinked } from './sync-drive.js';
const VER = 'v18';
import { draw2d, draw3d } from './viz.js';
import { printSheets } from './print.js';
import { planBars, planPaired } from './optimize.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const r2 = x => Math.round(x * 100) / 100;
const U = Object.assign({ lang: 'ar', view: 'calc', cur: null, showCost: false, mode: '2', A: 1, q: '', withCost: false, day: '', dayCost: true }, store.ui);
delete U.signedIn; delete U.lastSync; delete U.sentAt; // دول بتوع المزامنة، مش بتوع الشاشة
const t = k => T[U.lang][k] ?? T.ar[k] ?? k;
const saveUI = () => { Object.assign(store.ui, U); store.saveUI(); };
const P = () => Object.assign({}, PRICE_DEFAULTS, store.prices?.values || {});
const isEdit = r => !!(r.ov && (r.ov.n || r.ov.cord));
function samples() {
  const base = store.expertise?.samples || HISTORY, since = store.expertise?.updatedAt || 0;
  // بيتعلم من: أي رقم اتصلّح بإيدك (وزنه مرتين)، وأي شباك اتعلّم "تم" (يعني اتعمل فعلًا بالأرقام دي)
  const extra = [];
  store.live().filter(r => valid(r) && (r.updatedAt || 0) > since && (isEdit(r) || r.done)).forEach(r => { const c = calc(r, base), x = [c.Wo, c.H, tcode(r), c.n, c.longLen - c.base]; extra.push(x); if (isEdit(r)) extra.push(x); });
  return base.concat(extra);
}
const blank = (cust = '', custId = uid()) => ({ id: uid(), custId, cust, date: today(), createdAt: Date.now(), type: 'single', mat: 'screen', mat2: 'screen', motion: 'mid', mag: false, color: '', color2: '', w: '', h: '', qty: 1, room: '', note: '', ov: {} });
let cur = blank(); // الحساب بيفتح فاضي دايمًا؛ الشبابيك اللي اتدخلت في السجل وشغل اليوم
const valid = r => +r.w > 0 && +r.h > 0;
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
function form() {
  const two = cur.type === 'double', mats = ['screen', 'cell', 'curtain', 'blackout'];
  return `<div class="row">${num('w', 0.1)}${num('h', 0.1)}${num('qty', 1, ' class="sm"')}</div>
  <div class="row">${sel('type', ['single', 'double'], t('type'))}${sel('mat', mats, two ? t('s1') : t('mat'))}${two ? sel('mat2', mats, t('s2'), cur.mat2 || cur.mat) : ''}${two ? sel('motion', ['mid', 'full'], t('motion')) : ''}${sel('inl', ['1', '2'], t('inlN'), String(cur.inl || (two ? 2 : 1)))}
  ${two ? `<label class="chk"><input type="checkbox" id="f_mag" data-k="mag"${cur.mag ? ' checked' : ''}> ${t('mag')}</label>` : ''}</div>
  <div class="row"><label>${two ? t('color') + ' · ' + t('s1') : t('color')}<input id="f_color" data-k="color" value="${esc(cur.color || '')}"></label>${two ? `<label>${t('color') + ' · ' + t('s2')}<input id="f_color2" data-k="color2" value="${esc(cur.color2 || '')}"></label>` : ''}</div>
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
  <tr><td>${t('pleats')}${r.type === 'double' ? ' · ' + t('s1') : ''}</td><td>${inp('pl', c.pl, '')}</td><td>1</td></tr>
  ${c.pl2 ? `<tr><td>${t('pleats')} · ${t('s2')}</td><td>${c.pl2}</td><td>1</td></tr>` : ''}</tbody></table>`;
}
function costHTML(r, c) {
  const k = cost(r, c, P());
  return `<table class="cost"><tbody>${k.lines.map(l => `<tr><td>${t(l.key)}</td><td>${r2(l.qty)} ${t(l.unit)} × ${l.price}</td><td>${r2(l.total)}</td></tr>`).join('')}
  <tr class="tot"><td>${t('total')}</td><td></td><td>${r2(k.total).toLocaleString()} ${t('cur')}</td></tr></tbody></table>`;
}
function specs(r) { return `${t(r.type)} · ${t(r.mat)}${r.type === 'double' ? ' + ' + t(r.mat2 || r.mat) + ' · ' + t(r.motion) + (r.mag ? ' · ' + t('mag') : '') : ''} · ${r.w} × ${r.h} ${t('cm')}${r.qty > 1 ? ' × ' + r.qty : ''}${r.color ? ' · ' + t('color') + ': ' + esc(r.color) + (r.type === 'double' && r.color2 ? ' / ' + esc(r.color2) : '') : (r.type === 'double' && r.color2 ? ' · ' + t('color') + ': — / ' + esc(r.color2) : '')}${r.inl && +r.inl !== (r.type === 'double' ? 2 : 1) ? ' · inL ×' + r.inl : ''}${r.room ? ' · ' + esc(r.room) : ''}`; }
// رقم الشباك عند العميل نفسه (كل عميل ترقيمه من 1)
function winNo(r) { return custWins(r.custId).findIndex(x => x.id === r.id) + 1; }
function custWins(custId) { return store.live().filter(r => r.custId === custId).sort((a, b) => a.createdAt - b.createdAt); }
function viewCalc() {
  const wins = custWins(cur.custId), idx = wins.findIndex(r => r.id === cur.id);
  return `<section class="panel">
  <div class="row"><label class="grow">${t('name')}<input id="f_cust" value="${esc(cur.cust)}"></label><label class="sm">${t('date')}<input id="f_date" type="date" value="${esc(cur.date)}"></label></div>
  <p class="hint">${wins.length ? `${idx < 0 ? wins.length + 1 : idx + 1} / ${Math.max(wins.length, idx < 0 ? wins.length + 1 : wins.length)}` : ''} <span id="savedTag" class="tag" hidden>${t('saved')} ✓</span></p>
  ${form()}
  <div id="out"></div>
  <div class="btns"><button class="btn pri" id="bNewWin">${t('newWin')}</button><button class="btn" id="bNewCust">${t('newCust')}</button><button class="btn" id="bCost">${t('showCost')}</button><button class="btn" id="bPdf">${t('pdf')}</button><label class="chk"><input type="checkbox" id="withCost"${U.withCost ? ' checked' : ''}> ${t('withCost')}</label><button class="btn danger" id="bDel">${t('del')}</button></div>
  <details id="drawBox"${U.drawOpen ? ' open' : ''}><summary>${t('draw')}</summary><div class="tabs"><button class="btn${U.mode === '2' ? ' pri' : ''}" id="m2">${t('v2')}</button><button class="btn${U.mode === '3' ? ' pri' : ''}" id="m3">${t('v3')}</button></div>
  <div class="stage"><svg id="svg2d"${U.mode === '3' ? ' hidden' : ''}></svg><canvas id="c3d"${U.mode === '2' ? ' hidden' : ''}></canvas></div><div class="slid">${t('openClose')}<input type="range" id="openA" min="0" max="1" step="0.01" value="${U.A}"></div></details>
  </section>`;
}
function out() {
  if (!valid(cur)) { $('out').innerHTML = ''; return; }
  const c = calc(cur, samples());
  $('out').innerHTML = `<h3>${t('cutSheet')}</h3>${table(cur, c, true)}${U.showCost ? `<h3>${t('cost')}</h3>${costHTML(cur, c)}` : ''}`;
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
  $('f_cust').oninput = e => { cur.cust = e.target.value; store.records.filter(r => r.custId === cur.custId && r.id !== cur.id).forEach(r => { r.cust = cur.cust; store.upsert(r); }); autosave(); };
  $('f_date').onchange = e => { cur.date = e.target.value; autosave(); };
  $('bNewWin').onclick = () => { if (valid(cur)) store.upsert(cur); const n = blank(cur.cust, cur.custId); ['type', 'mat', 'mat2', 'color', 'color2', 'inl', 'motion', 'mag', 'date'].forEach(k => (n[k] = cur[k])); cur = n; render(); $('f_w')?.focus(); };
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
  printSheets(`<p>${t('date')}: ${esc(wins[0].date)} · ${wins.length} ${t('windows')}</p>${html}${U.withCost ? `<h2>${t('total')}: ${r2(tot).toLocaleString()} ${t('cur')}</h2>` : ''}`, esc(wins[0].cust || '—'));
}
/* ---------- شغل اليوم ---------- */
// كل الشبابيك اللي تاريخها = اليوم المختار، ملخص تقطيع مجمّع + PDF
const dayOf = () => U.day || today();
// done = اتقطع خلاص: بيتشال من شغل اليوم وأقصى استفادة ويفضل في السجل
function dayWins(d, which = 'todo') { return store.live().filter(r => r.date === d && valid(r) && (which === 'all' || (which === 'done') === !!r.done)).sort((a, b) => a.createdAt - b.createdAt); }
function setDone(ids, v) { ids.forEach(id => { const r = store.records.find(x => x.id === id); if (r) { r.done = v ? Date.now() : 0; store.upsert(r); } }); syncSoon(); render(); }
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
  return `<div class="card pw"><div class="ch"><b>${esc(r.cust || '—')} — ${t('winN')} ${winNo(r)}</b><span class="hint">${specs(r)}</span>${withCost === null ? '' : `<button class="btn sm" data-open="${r.id}">${t('open')}</button><button class="btn sm ${r.done ? '' : 'pri'}" data-done="${r.id}">${r.done ? t('undo') : t('doneB')}</button>`}</div>
  ${r.note ? `<p>${esc(r.note)}</p>` : ''}${table(r, c, false)}${withCost !== false ? `<h3>${t('cost')}</h3>${costHTML(r, c)}` : ''}</div>`;
}
function viewDay() {
  const d = dayOf(), wins = dayWins(d), done = dayWins(d, 'done'), s = samples();
  const doneTot = done.reduce((a, r) => a + cost(r, calc(r, s), P()).total, 0);
  return `<section class="panel"><div class="row"><label class="sm">${t('date')}<input id="dayD" type="date" value="${esc(d)}"></label>
  <div class="btns"><button class="btn" id="dPrev">‹ ${t('prevDay')}</button><button class="btn" id="dToday">${t('todayB')}</button><button class="btn" id="dNext">${t('nextDay')} ›</button></div></div>
  ${wins.length ? `<h3>${t('dayWins')} (${wins.length})</h3>${wins.map((r, i) => winCard(r, i, calc(r, s), true)).join('')}
  <h2>${t('daySum')}</h2>${(S => summaryHTML(S) + `<h2>${t('dayTotal')}: ${r2(S.tot).toLocaleString()} ${t('cur')}</h2>`)(daySummary(wins, s))}
  <div class="btns"><button class="btn pri" id="dPdf">${t('dayPdf')}</button><label class="chk"><input type="checkbox" id="dCost"${U.dayCost ? ' checked' : ''}> ${t('withCost')}</label><button class="btn" id="dAllDone">${t('allDone')}</button></div>`
  : `<p class="hint">${done.length ? t('allDoneMsg') : t('noDay')}</p>`}
  ${done.length ? `<details class="donebox"><summary>${t('doneList')} (${done.length}) · ${r2(doneTot).toLocaleString()} ${t('cur')}</summary>${done.map((r, i) => winCard(r, i, calc(r, s), true)).join('')}</details>` : ''}</section>`;
}
function shiftDay(n) { const x = new Date(dayOf() + 'T12:00:00'); x.setDate(x.getDate() + n); U.day = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; saveUI(); render(); }
function bindDay() {
  $('dayD').onchange = e => { U.day = e.target.value; saveUI(); render(); };
  $('dPrev').onclick = () => shiftDay(-1); $('dNext').onclick = () => shiftDay(1); $('dToday').onclick = () => { U.day = ''; saveUI(); render(); };
  $('app').querySelectorAll('[data-open]').forEach(b => (b.onclick = () => { cur = store.records.find(r => r.id === b.dataset.open); U.view = 'calc'; U.cur = cur.id; saveUI(); render(); }));
  if ($('dCost')) $('dCost').onchange = e => { U.dayCost = e.target.checked; saveUI(); };
  if ($('dPdf')) $('dPdf').onclick = pdfDay;
  $('app').querySelectorAll('[data-done]').forEach(b => (b.onclick = () => { const r = store.records.find(x => x.id === b.dataset.done); setDone([r.id], !r.done); }));
  if ($('dAllDone')) $('dAllDone').onclick = () => confirmBox(t('allDoneQ'), () => setDone(dayWins(dayOf()).map(r => r.id), true));
}
function pdfDay() {
  const d = dayOf(), wins = dayWins(d), s = samples(); if (!wins.length) return;
  const S = daySummary(wins, s), wc = U.dayCost;
  const det = wins.map((r, i) => winCard(r, i, calc(r, s), wc ? undefined : false).replace(/<button[^>]*data-open[^>]*>.*?<\/button>/, '')).join('');
  printSheets(`<p>${t('date')}: ${esc(d)} · ${S.nW} ${t('windows')}</p>${det}<h2 class="pb">${t('daySum')}</h2>${summaryHTML(S)}${wc ? `<h2>${t('dayTotal')}: ${r2(S.tot).toLocaleString()} ${t('cur')}</h2>` : ''}`, `${t('day')} — ${esc(d)}`);
}
/* ---------- أقصى استفادة ---------- */
// بيرتّب قطع الفريم (W و L) وقطع الـ inL على أعواد 6.5 متر بأقل هالك، لكل لون لوحده
const OPTD = { barF: 650, barI: 650, kerf: 0.5, trim: 2, pair: false };
const OPT = () => Object.assign({}, OPTD, store.prices?.values?.opt || {});
const colorKey = r => (r.color || '').trim().toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ');
function optPlans(d) {
  const wins = dayWins(d), s = samples(), o = OPT(), groups = new Map(), allI = [];
  wins.forEach((r, i) => { const k = colorKey(r); if (!groups.has(k)) groups.set(k, { name: (r.color || '').trim(), F: [], I: [] }); const g = groups.get(k), c = calc(r, s), tag = `${r.cust || '—'} #${winNo(r)}`;
    c.rows.forEach(([piece, len, n]) => { const list = piece === 'inL' ? allI : piece === 'strip' ? null : g.F; if (list) for (let q = 0; q < n; q++) list.push({ len: r2(len), label: `${tag} ${piece}`, who: tag, piece }); }); });
  const run = (list, bar, pair = o.pair) => { const op = { bar, kerf: o.kerf, trim: o.trim }; const S = planBars(list, op); if (!pair) return S; const P = planPaired(list, op); P.alone = S.count; return P; };
  const plans = [...groups.values()].map(g => ({ name: g.name, F: run(g.F, o.barF), bf: o.barF }));
  // الـ inL: كل شبابيك اليوم مع بعض على نفس العود، من غير ألوان ومن غير عودين فوق بعض
  plans.inl = run(allI, o.barI, false); plans.bi = o.barI;
  return plans;
}
function rodHTML(P, bar, title) {
  if (!P.bars.length && !P.tooLong.length) return '';
  const one = (b, name) => `<div class="rodw${b.x2 ? ' x2' : ''}"><div class="hint"><b>${name}</b> — ${t('restL')} <b>${b.rest}</b> ${t('cm')}${b.x2 ? ` ${t('each')}` : ''}</div>
  <div class="rod">${b.cuts.map(c => `<i class="${c.piece}" style="width:${c.len / bar * 100}%" title="${esc(c.label)}"><b>${c.len}${b.x2 ? ' ×2' : ''} · ${c.piece}</b><small>${esc(c.who || '')}</small></i>`).join('')}<i class="rest" style="width:${Math.max(0, b.rest) / bar * 100}%"></i></div>
  <div class="hint">${b.cuts.map(c => `${c.len}${b.x2 ? ' ×2' : ''} (${esc(c.label)})`).join(' + ')}</div></div>`;
  const dbl = P.bars.filter(b => b.x2), sgl = P.bars.filter(b => !b.x2);
  let k = 0, h = `<h3>${title}: ${P.count} ${t('rods')} · ${t('eff')} ${Math.round(P.eff * 100)}%${P.proven ? ` <span class="tag okk">${t('proven')}</span>` : ''}</h3>`;
  if (P.paired) h += `<p class="hint">${t('pairNote')} ${P.alone} ${t('rods')}${P.count > P.alone ? ` — <b class="warn">${t('pairMore')} ${P.count - P.alone}</b>` : ''}</p>`;
  if (P.tooLong.length) h += `<p class="warn">${t('tooLong')}: ${P.tooLong.map(x => x.len).join(' · ')}</p>`;
  if (dbl.length) h += `<div class="pairbox"><div class="pairhd">${t('pairHead')}</div>${dbl.map(b => { const a = ++k, z = ++k; return one(b, `${t('rod')} ${a} + ${z}`); }).join('')}</div>`;
  if (sgl.length) h += (dbl.length ? `<div class="pairhd sgl">${t('singleHead')}</div>` : '') + sgl.map(b => one(b, `${t('rod')} ${++k}`)).join('');
  return h;
}
function optHTML(plans) {
  return plans.map(g => `<div class="card pw"><h2>${t('color')}: ${esc(g.name) || t('noColor')}</h2>${rodHTML(g.F, g.bf, t('frameRod'))}</div>`).join('')
    + (plans.inl ? `<div class="card pw"><h2>${t('inlAll')}</h2>${rodHTML(plans.inl, plans.bi, t('inlRod'))}</div>` : '')
    + `<p><b>${t('totalRods')}:</b> ${t('frameRod')} ${plans.reduce((a, g) => a + g.F.count, 0)} · ${t('inlRod')} ${plans.inl ? plans.inl.count : 0}</p>`;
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
  if ($('oDone')) $('oDone').onclick = () => confirmBox(t('allDoneQ'), () => setDone(dayWins(dayOf()).map(r => r.id), true));
  if ($('oPdf')) $('oPdf').onclick = () => { const d = dayOf(); printSheets(`<p>${t('date')}: ${esc(d)}</p>${optHTML(optPlans(d))}`, `${t('opt')} — ${esc(d)}`); };
}
/* ---------- السجل ---------- */
function viewHist() { return `<section class="panel"><label>${t('search')}<input id="q" value="${esc(U.q)}"></label><div id="hl"></div></section>`; }
function histList() {
  const q = U.q.trim().toLowerCase(), groups = new Map();
  store.live().forEach(r => { if (!groups.has(r.custId)) groups.set(r.custId, []); groups.get(r.custId).push(r); });
  const G = [...groups.values()].map(w => w.sort((a, b) => a.createdAt - b.createdAt)).filter(w => !q || w.some(r => `${r.cust} ${r.date} ${r.w}x${r.h} ${r.w}×${r.h} ${r.w} ${r.h} ${r.room} ${r.color || ''} ${r.color2 || ''}`.toLowerCase().includes(q)))
    .sort((a, b) => Math.max(...b.map(r => r.updatedAt || 0)) - Math.max(...a.map(r => r.updatedAt || 0)));
  $('hl').innerHTML = G.length ? G.slice(0, 200).map(w => `<div class="card"><div class="ch"><b>${esc(w[0].cust || '—')}</b><span class="hint">${esc(w[0].date)} · ${w.length} ${t('windows')}</span><button class="btn sm" data-pdf="${w[0].custId}">${t('pdf')}</button></div>
    <div class="chips">${w.map(r => `<button class="btn sm" data-open="${r.id}">${r.done ? '✓ ' : ''}${r.w}×${r.h}${r.qty > 1 ? ' ×' + r.qty : ''} · ${t(r.type)}</button>`).join('')}</div></div>`).join('') : `<p class="hint">${t('empty')}</p>`;
}
function bindHist() {
  $('q').oninput = e => { U.q = e.target.value; saveUI(); histList(); };
  $('hl').onclick = e => { const o = e.target.closest('[data-open]'), p = e.target.closest('[data-pdf]');
    if (o) { cur = store.records.find(r => r.id === o.dataset.open); U.view = 'calc'; U.cur = cur.id; saveUI(); render(); }
    if (p) pdfCustomer(p.dataset.pdf); };
  histList();
}
/* ---------- الأسعار ---------- */
const PK = ['screen', 'cell', 'curtain', 'blackout', 'kit1', 'kit2', 'strip1', 'strip2', 'cordm', 'perim', 'inl', 'mag'];
const PL = { cordm: 'cordP', perim: 'perimP', inl: 'inlP', mag: 'magP' };
function viewPrices() { const p = P(); return `<section class="panel"><h2>${t('prices')}</h2><div class="row">${PK.map(k => `<label>${t(PL[k] || k)}<input type="number" step="0.01" data-p="${k}" value="${p[k]}"></label>`).join('')}</div><p class="hint">${t('pricesNote')}</p></section>`; }
function bindPrices() { document.querySelectorAll('[data-p]').forEach(el => (el.onchange = () => { const v = P(); v[el.dataset.p] = +el.value || 0; store.prices = { values: v, updatedAt: Date.now() }; store.savePrices(); syncSoon(); })); }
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
  const rows = mine.slice(0, 60).map(r => { const c = calc(r, s), g = calc({ ...r, ov: {} }, base);
    const st = isEdit(r) ? `<span class="tag fix">${t('lrnFix')}</span>` : r.done ? `<span class="tag okk">${t('lrnDone')}</span>` : `<span class="hint">${t('lrnWait')}</span>`;
    const ch = (a, b) => (a !== b ? `<s>${a}</s> → <b>${b}</b>` : `${b}`);
    return `<tr><td>${esc(r.date)}</td><td>${esc(r.cust || '—')}</td><td dir="ltr">${r.w}×${r.h}</td><td>${ch(g.n, c.n)}</td><td>${ch(g.longLen, c.longLen)}</td><td>${st}</td></tr>`; }).join('');
  return `<section class="panel"><h2>${t('learned')}</h2>
  <div class="sum"><span><b>${s.length}</b>${t('samples')}</span><span><b>${HISTORY.length}</b>${t('fromBook')}</span><span><b>${edits.length + done.filter(r => !isEdit(r)).length}</b>${t('lrnNew')}</span><span><b>${acc === null ? '—' : acc + '%'}</b>${t('lrnAcc')}</span></div>
  <p class="hint">${t('lrnHow')}</p>
  <h3>${t('newWins')} (${mine.length})</h3>
  ${mine.length ? `<table><thead><tr><th>${t('date')}</th><th>${t('name')}</th><th>${t('size')}</th><th>${t('intervals')}</th><th>${t('cordL')}</th><th></th></tr></thead><tbody>${rows}</tbody></table><p class="hint">${t('lrnLegend')}</p>` : `<p class="hint">${t('empty')}</p>`}
  <h3>${t('bands')}</h3><table><tbody>${br}</tbody></table><h3>${t('cordStats')}</h3><p>+10: ${p10}% · −10: ${m10}% · ${t('formula')}: ${100 - p10 - m10}%</p>
  <p class="hint">${t('aiFile')}: ${ex ? `${t('aiDate')} ${new Date(ex.updatedAt).toLocaleString()}` : t('aiNone')}</p></section>`;
}
/* ---------- الهيكل ---------- */
const STAT = { ok: 'syncOk', off: 'syncOff', syncing: 'syncing', err: 'syncErr', setup: 'setup', expired: 'syncExpired', badkey: 'badKey' };
let syncState = 'off';
function syncText(s) { const n = pending(); return t(STAT[s]) + (n && s === 'err' ? ` · ${n} ${t('notSynced')}` : ''); }
function status(s) { syncState = s; const e = $('sync'); if (e) { e.textContent = syncText(s); e.className = 'sync ' + s; } const b = $('bLogin'); if (b) b.hidden = isLinked(); if (s === 'ok' && arguments[1] && U.view !== 'calc') render(); }
function render() {
  document.documentElement.lang = U.lang; document.documentElement.dir = RTL.includes(U.lang) ? 'rtl' : 'ltr';
  $('hdr').innerHTML = `<div><h1>${t('title')}</h1><span id="sync" class="sync ${syncState}">${syncText(syncState)}</span> <span class="hint">${VER}</span></div>
  <nav>${['calc', 'day', 'opt', 'hist', 'prices', 'dev'].map(v => `<button data-v="${v}" aria-pressed="${U.view === v}">${t(v)}</button>`).join('')}
  <select id="lang">${Object.entries(LANGS).map(([k, l]) => opt(k, U.lang, l)).join('')}</select><button id="bLogin"${isLinked() ? ' hidden' : ''}>${t('login')}</button></nav>`;
  $('hdr').querySelectorAll('[data-v]').forEach(b => (b.onclick = () => { if (U.view === 'calc' && b.dataset.v !== 'calc') { flush(); cur = blank(); U.cur = null; } U.view = b.dataset.v; saveUI(); render(); syncNow(); }));
  $('lang').onchange = e => { U.lang = e.target.value; saveUI(); render(); };
  $('bLogin').onclick = () => signIn();
  $('sync').onclick = () => syncNow();
  const v = { calc: [viewCalc, bindCalc], day: [viewDay, bindDay], opt: [viewOpt, bindOpt], hist: [viewHist, bindHist], prices: [viewPrices, bindPrices], dev: [viewDev, () => {}] }[U.view] || [viewCalc, bindCalc];
  $('app').innerHTML = v[0](); v[1]();
}
render();
initSync(status);
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // لما تنزل نسخة جديدة: بتشتغل لوحدها من غير ما تمسح حاجة
  const had = !!navigator.serviceWorker.controller; let done = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !done) { done = true; flush(); location.reload(); } });
  navigator.serviceWorker.register('sw.js').then(r => { r.update(); setInterval(() => r.update(), 30 * 60000); });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
