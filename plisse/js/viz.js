// الرسم 2D و 3D للشباك
import { MATS } from './engine.js';
export const FAB = { screen: '#7d8590', cell: '#565e68', curtain: '#efe6d2', blackout: '#4a4f57' };
// اللون اللي بيتكتب يدوي: لو اسم معروف بيترسم بيه، غير كده لون الخامة
const NAMED = { 'أبيض': '#f4f2ec', 'ابيض': '#f4f2ec', white: '#f4f2ec', wit: '#f4f2ec', 'أسود': '#232427', 'اسود': '#232427', black: '#232427', zwart: '#232427', 'رمادي': '#8b919a', 'رصاصي': '#8b919a', 'سلفر': '#b8bcc2', 'فضي': '#b8bcc2', gray: '#8b919a', grey: '#8b919a', grijs: '#8b919a', 'بيج': '#d2bf9a', beige: '#d2bf9a', 'كريمي': '#ece0c4', 'كريم': '#ece0c4', cream: '#ece0c4', 'بني': '#6b4a33', brown: '#6b4a33', bruin: '#6b4a33', 'أزرق': '#4f6fa8', 'ازرق': '#4f6fa8', 'كحلي': '#27365a', blue: '#4f6fa8', blauw: '#4f6fa8', 'أخضر': '#5d8a5a', 'اخضر': '#5d8a5a', green: '#5d8a5a', groen: '#5d8a5a', 'أحمر': '#a8423b', 'احمر': '#a8423b', red: '#a8423b', rood: '#a8423b', 'نبيتي': '#6e2430', 'رملي': '#c9b48a', 'زيتي': '#6b6b3a', 'موف': '#8a6aa0', 'بمبي': '#e3a6b8', 'وردي': '#e3a6b8', 'اصفر': '#d9b84a', 'أصفر': '#d9b84a', 'برتقالي': '#d98a3a', 'دهبي': '#c9a44a', 'ذهبي': '#c9a44a', 'شامبين': '#e2cfa8', 'خشبي': '#a87443', 'انثراسيت': '#3d4147', 'أنثراسيت': '#3d4147', anthracite: '#3d4147', antraciet: '#3d4147' };
function named(txt) { const v = String(txt || '').trim().toLowerCase(); if (!v) return null; if (/^#[0-9a-f]{3,6}$/.test(v)) return v; if (NAMED[v]) return NAMED[v]; for (const k of Object.keys(NAMED)) if (v.includes(k)) return NAMED[k]; return null; }
export const FRAMES = { white: '#f4f4f2', gray: '#8a8f96', black: '#232427', brown: '#6b4a2f', wood: '#a87443' };
const lk = m => (FAB[m] ? m : MATS[m]?.look || 'curtain');
const col = (m, txt) => named(txt) || FAB[lk(m)];
const mesh = m => lk(m) === 'screen' || lk(m) === 'cell';
const OP = { screen: 0.5, cell: 0.68, curtain: 0.88, blackout: 1 };
export function sashes(w, c, A) {
  const Wo = c.Wo, st = (x, ps = 2.9) => Math.max(2, x * 0.11 * ps), m1 = w.mat, m2 = w.mat2 || w.mat;
  const a = { p: c.pl, ps: (MATS[m1]?.ps || 2.9), col: col(m1, w.color), sc: mesh(m1), op: OP[lk(m1)] };
  if (w.type === 'single') { const s = st(c.pl, (MATS[m1]?.ps || 2.9)); return [{ x0: 0, x1: s + A * (Wo - s), ...a }]; }
  const b = { p: c.pl2, ps: (MATS[m2]?.ps || 2.9), col: col(m2, w.color2), sc: mesh(m2), op: OP[lk(m2)] }, s = st(c.pl, (MATS[m1]?.ps || 2.9));
  if (w.motion === 'mid') { const e = s + A * (Wo / 2 - s); return [{ x0: 0, x1: e, ...a }, { x0: Wo, x1: Wo - e, ...b }]; }
  const s2 = st(c.pl2, (MATS[m2]?.ps || 2.9)); return [{ x0: 0, x1: s + A * (Wo - s2 - s), ...a }, { x0: Wo, x1: Wo - s2, ...b }];
}
export function draw2d(svg, w, c, A, cmLabel) {
  const F = 6, Wo = c.Wo, H = c.H, fc = FRAMES.white, o = 20 + F;
  if (!Wo || !H) { svg.innerHTML = ''; return; }
  let g = `<rect x="20" y="20" width="${Wo + 2 * F}" height="${H + 2 * F}" rx="1.5" fill="${fc}" stroke="#0003"/><rect x="${o}" y="${o}" width="${Wo}" height="${H}" fill="#cfe3f2"/>`;
  sashes(w, c, A).forEach(s => {
    const a = Math.min(s.x0, s.x1), fw = Math.abs(s.x1 - s.x0), n = Math.max(1, s.p), sw = fw / n; let st = '';
    for (let k = 0; k < n; k++) st += `<rect x="${o + a + k * sw}" y="${o}" width="${sw / 2 + 0.05}" height="${H}" fill="#fff" opacity="${s.sc ? 0.18 : 0.28}"/>`;
    g += `<g><rect x="${o + a}" y="${o}" width="${fw}" height="${H}" fill="${s.col}" fill-opacity="${s.op}"/>${st}</g><rect x="${o + s.x1 - (s.x1 > s.x0 ? 2.5 : 0)}" y="${o}" width="2.5" height="${H}" fill="${fc}" stroke="#0004" stroke-width=".3"/>`;
  });
  g += `<rect x="${o}" y="${o}" width="${Wo}" height="2.5" fill="${fc}"/><rect x="${o}" y="${o + H - 2.5}" width="${Wo}" height="2.5" fill="${fc}"/>`;
  const fs = Math.max(5, Math.min(Wo, H) / 14);
  g += `<text x="${o + Wo / 2}" y="14" font-size="${fs}" text-anchor="middle" fill="currentColor">${Wo} ${cmLabel}</text><text x="12" y="${o + H / 2}" font-size="${fs}" text-anchor="middle" fill="currentColor" transform="rotate(-90 12 ${o + H / 2})">${H} ${cmLabel}</text>`;
  svg.setAttribute('viewBox', `0 0 ${Wo + 2 * F + 40} ${H + 2 * F + 40}`); svg.innerHTML = g;
}
let R = null;
function init3d(cv) {
  if (!window.THREE) return null;
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, devicePixelRatio));
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, 1, 5000);
  sc.add(new THREE.HemisphereLight(0xffffff, 0x667788, 0.9)); const dl = new THREE.DirectionalLight(0xffffff, 0.7); dl.position.set(-200, 300, 400); sc.add(dl);
  const ctl = THREE.OrbitControls ? new THREE.OrbitControls(cam, cv) : null; if (ctl) ctl.enableDamping = true;
  const o = { r, sc, cam, ctl, cv, grp: null, key: '' };
  const fit = () => { const w = cv.clientWidth, h = cv.clientHeight; if (!w) return; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  new ResizeObserver(fit).observe(cv); fit();
  (function loop() { requestAnimationFrame(loop); if (!cv.isConnected || cv.offsetParent === null) return; ctl && ctl.update(); r.render(sc, cam); })();
  return o;
}
function pleat(s, H, z) {
  const n = Math.max(1, s.p), fw = Math.max(1, Math.abs(s.x1 - s.x0)), dir = s.x1 > s.x0 ? 1 : -1, half = fw / (2 * n), a = Math.min(6, Math.sqrt(Math.max(0, (s.ps / 2) ** 2 - half ** 2)) + 0.15), p = [];
  for (let i = 0; i < 2 * n; i++) { const xa = s.x0 + dir * i * half, xb = s.x0 + dir * (i + 1) * half, za = (i % 2 ? a : 0) - a / 2 + z, zb = ((i + 1) % 2 ? a : 0) - a / 2 + z; p.push(xa, 0, za, xb, 0, zb, xb, H, zb, xa, 0, za, xb, H, zb, xa, H, za); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: s.col, side: THREE.DoubleSide, transparent: s.op < 1, opacity: s.op, roughness: 0.8, flatShading: true }));
}
export function draw3d(cv, w, c, A) {
  if (!R || R.cv !== cv) R = init3d(cv); if (!R || !c.Wo || !c.H) return;
  const { sc, cam, ctl } = R; if (R.grp) sc.remove(R.grp);
  const G = new THREE.Group(), Wo = c.Wo, H = c.H, F = 6, fc = new THREE.Color(FRAMES.white);
  const box = (x, y, z, bw, bh, bd) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), new THREE.MeshStandardMaterial({ color: fc, roughness: 0.6 })); m.position.set(x, y, z); G.add(m); };
  box(Wo / 2, -F / 2, 0, Wo + 2 * F, F, 12); box(Wo / 2, H + F / 2, 0, Wo + 2 * F, F, 12); box(-F / 2, H / 2, 0, F, H, 12); box(Wo + F / 2, H / 2, 0, F, H, 12);
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(Wo, H), new THREE.MeshStandardMaterial({ color: 0xbcd8ee, transparent: true, opacity: 0.45 })); gl.position.set(Wo / 2, H / 2, -5); G.add(gl);
  box(Wo / 2, 1.25, 2, Wo, 2.5, 4); box(Wo / 2, H - 1.25, 2, Wo, 2.5, 4);
  sashes(w, c, A).forEach(s => { G.add(pleat(s, H, 1.5)); box(s.x1 + (s.x1 > s.x0 ? -1.25 : 1.25), H / 2, 1.5, 2.5, H, 4); });
  G.position.set(-Wo / 2, -H / 2, 0); sc.add(G); R.grp = G;
  const key = Wo + 'x' + H; if (R.key !== key) { const d = Math.max(Wo, H) * 2.1; cam.position.set(d * 0.35, d * 0.12, d); cam.lookAt(0, 0, 0); ctl && ctl.target.set(0, 0, 0); R.key = key; }
}
