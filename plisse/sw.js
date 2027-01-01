// بيخلّي التطبيق يفتح من غير نت. لما تغيّر أي ملف، زوّد رقم النسخة.
const V = 'plisse-v37';
const FILES = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'js/app.js', 'js/diag.js', 'js/code.js', 'js/chat.js', 'js/engine.js', 'js/history.js', 'js/i18n.js', 'js/store.js', 'js/sync-drive.js', 'js/viz.js', 'js/print.js', 'js/optimize.js', 'js/summary.js', 'js/exact.js', 'js/vendor/highs.mjs', 'js/vendor/highs.wasm', 'js/config.js', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/vendor/three.min.js', 'js/vendor/OrbitControls.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.hostname.endsWith('googleapis.com') || u.hostname.startsWith('script.google') || u.hostname === 'accounts.google.com') return; // الدرايف دايمًا من النت
  e.respondWith(fetch(e.request, u.origin === location.origin ? { cache: 'no-cache' } : {}).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
