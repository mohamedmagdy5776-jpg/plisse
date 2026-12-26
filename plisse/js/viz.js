// الرسم 2D و 3D للشباك
import { MATS } from './engine.js';
export const FAB = { screen: { gray: '#7d8590', black: '#2b2d31' }, cell: { gray: '#6f7780', black: '#26282c' }, curtain: { white: '#f3f1ea', cream: '#e8dcc0', beige: '#cdb894', gray: '#9aa1ab', blue: '#5b7db8' }, blackout: { white: '#e9e7e1', beige: '#b9a37c', gray: '#5f6670', brown: '#5b4030', black: '#202124' } };
export const FRAMES = { white: '#f4f4f2', gray: '#8a8f96', black: '#232427', brown: '#6b4a2f', wood: '#a87443' };
const col = (m, c) => FAB[m][c] || Object.values(FAB[m])[0];
const mesh = m => m === 'screen' || m === 'cell';
export function sashes(w, c, A) {
  const Wo = c.Wo, st = x => Math.max(2, x * 0.32), m1 = w.mat, m2 = w.mat2 || w.mat;
  const a = { p: c.pl, ps: MATS[m1].ps, col: col(m1, w.color), sc: mesh(m1) };
  if (w.type === 'single') { const s = st(c.pl); return [{ x0: 0, x1: s + A * (Wo - s), ...a }]; }
  const b = { p: c.pl2, ps: MATS[m2].ps, col: col(m2, w.color2 || w.color), sc: mesh(m2) }, s = st(c.pl);
  if (w.motion === 'mid') { const e = s + A * (Wo / 2 - s); return [{ x0: 0, x1: e, ...a }, { x0: Wo, x1: Wo - e, ...b }]; }
  return [{ x0: 0, x1: s + A * (Wo - 2 * s), ...a }, { x0: Wo, x1: Wo - st(c.pl2), ...b }];
}
export function draw2d(svg, w, c, A, cmLabel) {
  const F = 6, Wo = c.Wo, H = c.H, fc = FRAMES[w.frame] || FRAMES.white, o = 20 + F;
  if (!Wo || !H) { svg.innerHTML = ''; return; }
  let g = `<rect x="20" y="20" width="${Wo + 2 * F}" height="${H + 2 * F}" rx="1.5" fill="${fc}" stroke="#0003"/><rect x="${o}" y="${o}" width="${Wo}" height="${H}" fill="#cfe3f2"/>`;
  sashes(w, c, A).forEach(s => {
    const a = Math.min(s.x0, s.x1), fw = Math.abs(s.x1 - s.x0), n = Math.max(1, s.p), sw = fw / n; let st = '';
    for (let k = 0; k < n; k++) st += `<rect x="${o + a + k * sw}" y="${o}" width="${sw / 2 + 0.05}" height="${H}" fill="#fff" opacity="${s.sc ? 0.18 : 0.28}"/>`;
    g += `<g opacity="${s.sc ? 0.8 : 0.97}"><rect x="${o + a}" y="${o}" width="${fw}" height="${H}" fill="${s.col}" ${s.sc ? 'fill-opacity=".55"' : ''}/>${st}</g><rect x="${o + s.x1 - (s.x1 > s.x0 ? 2.5 : 0)}" y="${o}" width="2.5" height="${H}" fill="${fc}" stroke="#0004" stroke-width=".3"/>`;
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
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: s.col, side: THREE.DoubleSide, transparent: s.sc, opacity: s.sc ? 0.55 : 1, roughness: 0.8, flatShading: true }));
}
export function draw3d(cv, w, c, A) {
  if (!R || R.cv !== cv) R = init3d(cv); if (!R || !c.Wo || !c.H) return;
  const { sc, cam, ctl } = R; if (R.grp) sc.remove(R.grp);
  const G = new THREE.Group(), Wo = c.Wo, H = c.H, F = 6, fc = new THREE.Color(FRAMES[w.frame] || FRAMES.white);
  const box = (x, y, z, bw, bh, bd) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), new THREE.MeshStandardMaterial({ color: fc, roughness: 0.6 })); m.position.set(x, y, z); G.add(m); };
  box(Wo / 2, -F / 2, 0, Wo + 2 * F, F, 12); box(Wo / 2, H + F / 2, 0, Wo + 2 * F, F, 12); box(-F / 2, H / 2, 0, F, H, 12); box(Wo + F / 2, H / 2, 0, F, H, 12);
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(Wo, H), new THREE.MeshStandardMaterial({ color: 0xbcd8ee, transparent: true, opacity: 0.45 })); gl.position.set(Wo / 2, H / 2, -5); G.add(gl);
  box(Wo / 2, 1.25, 2, Wo, 2.5, 4); box(Wo / 2, H - 1.25, 2, Wo, 2.5, 4);
  sashes(w, c, A).forEach(s => { G.add(pleat(s, H, 1.5)); box(s.x1 + (s.x1 > s.x0 ? -1.25 : 1.25), H / 2, 1.5, 2.5, H, 4); });
  G.position.set(-Wo / 2, -H / 2, 0); sc.add(G); R.grp = G;
  const key = Wo + 'x' + H; if (R.key !== key) { const d = Math.max(Wo, H) * 2.1; cam.position.set(d * 0.35, d * 0.12, d); cam.lookAt(0, 0, 0); ctl && ctl.target.set(0, 0, 0); R.key = key; }
}
