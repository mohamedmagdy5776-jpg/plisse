// كود البرنامج جوه شاشة المطوّر: عرض وبحث بس. التعديل نفسه بيتفتح في GitHub بحساب صاحب المشروع،
// لأن البرنامج منشور للكل ومينفعش يبقى فيه مفتاح بيكتب على GitHub.
export const REPO = 'https://github.com/mohamedmagdy5776-jpg/plisse', BRANCH = 'main', DIR = 'plisse/';
export const FILES = ['js/i18n.js', 'js/engine.js', 'css/app.css', 'js/app.js', 'js/chat.js', 'js/optimize.js', 'js/exact.js', 'js/summary.js', 'js/history.js', 'js/store.js', 'js/sync-drive.js', 'js/viz.js', 'js/print.js', 'js/diag.js', 'js/code.js', 'js/config.js', 'index.html', 'manifest.webmanifest', 'sw.js'];
export const editUrl = f => `${REPO}/edit/${BRANCH}/${DIR}${f}`;
// كل النتايج: السطر، والكلام اللي حوالين الكلمة (سطور الترجمة طويلة جدًا)
export function search(texts, q, max = 40) {
  const k = q.trim().toLowerCase(), out = []; if (k.length < 2) return out;
  for (const [f, txt] of texts) {
    const L = txt.split('\n');
    for (let i = 0; i < L.length; i++) {
      const low = L[i].toLowerCase(); let p = low.indexOf(k);
      while (p >= 0) {
        out.push({ f, line: i + 1, pre: (p > 35 ? '…' : '') + L[i].slice(Math.max(0, p - 35), p), hit: L[i].slice(p, p + k.length), post: L[i].slice(p + k.length, p + k.length + 45) });
        if (out.length >= max) return out;
        p = low.indexOf(k, p + k.length);
      }
    }
  }
  return out;
}
