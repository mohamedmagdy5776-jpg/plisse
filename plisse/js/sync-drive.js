// المزامنة مع Google Drive: فولدر واحد فيه orders.json و prices.json و expertise.json
import { GOOGLE_CLIENT_ID, DRIVE_FOLDER } from './config.js';
import { store, mergeRecords } from './store.js';
const SCOPE = 'https://www.googleapis.com/auth/drive';
const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3';
let token = null, tokenExp = 0, client = null, folderId = null, ids = {}, onStatus = () => {}, busy = false;

export function initSync(statusCb) {
  onStatus = statusCb;
  if (!GOOGLE_CLIENT_ID) { onStatus('setup'); return; }
  const wait = () => window.google?.accounts?.oauth2 ? ready() : setTimeout(wait, 300);
  wait();
}
function ready() {
  client = google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID, scope: SCOPE,
    callback: r => { if (r.access_token) { token = r.access_token; tokenExp = Date.now() + (r.expires_in - 60) * 1000; store.ui.signedIn = true; store.saveUI(); syncNow(); } },
    error_callback: () => { if (store.ui.signedIn) onStatus('expired'); }
  });
  if (store.ui.signedIn) client.requestAccessToken({ prompt: '' }); else onStatus('off');
  addEventListener('online', () => syncNow());
  // الموبايل بيوقّف البرنامج في الخلفية: نزامن أول ما يتقفل وأول ما يرجع
  document.addEventListener('visibilitychange', () => syncNow());
  setInterval(() => syncNow(), 30000);
}
export const signIn = () => client?.requestAccessToken({ prompt: 'consent' });
// لما الدخول بيخلص (كل ساعة تقريبًا) بنجدده بضغطة من غير ما يسأل تاني
export const reconnect = () => client?.requestAccessToken({ prompt: '' });
export const pending = () => store.records.filter(r => (r.updatedAt || 0) > (store.ui.lastSync || 0)).length;
export function signOut() { if (token) google.accounts.oauth2.revoke(token); token = null; store.ui.signedIn = false; store.saveUI(); onStatus('off'); }
export const isOn = () => !!token && Date.now() < tokenExp;

async function api(url, opt = {}) {
  const r = await fetch(url, { ...opt, headers: { Authorization: 'Bearer ' + token, ...(opt.headers || {}) } });
  if (r.status === 401) { token = null; tokenExp = 0; throw new Error('auth'); }
  if (!r.ok) throw new Error('drive ' + r.status);
  return r;
}
async function ensureFolder() {
  if (folderId) return folderId;
  const q = encodeURIComponent(`name='${DRIVE_FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const r = await (await api(`${API}/files?q=${q}&fields=files(id)&includeItemsFromAllDrives=true&supportsAllDrives=true`)).json();
  if (r.files.length) return (folderId = r.files[0].id);
  const c = await (await api(`${API}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: DRIVE_FOLDER, mimeType: 'application/vnd.google-apps.folder' }) })).json();
  return (folderId = c.id);
}
async function fileId(name) {
  if (ids[name]) return ids[name];
  const q = encodeURIComponent(`name='${name}' and '${folderId}' in parents and trashed=false`);
  const r = await (await api(`${API}/files?q=${q}&fields=files(id)`)).json();
  return (ids[name] = r.files[0]?.id || null);
}
async function readJSON(name) { const id = await fileId(name); if (!id) return null; return (await api(`${API}/files/${id}?alt=media`)).json(); }
async function writeJSON(name, data) {
  const id = await fileId(name), body = JSON.stringify(data);
  if (id) return api(`${UP}/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
  const meta = { name, parents: [folderId], mimeType: 'application/json' }, b = 'plisse' + Date.now();
  const multi = `--${b}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--`;
  const r = await (await api(`${UP}/files?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: multi })).json();
  ids[name] = r.id;
}
let timer = null;
export function syncSoon() { clearTimeout(timer); timer = setTimeout(syncNow, 1200); }
let again = false;
export async function syncNow() {
  if (busy) { again = true; return; }
  if (!isOn()) { if (GOOGLE_CLIENT_ID) onStatus(store.ui.signedIn ? 'expired' : 'off'); return; }
  if (!navigator.onLine) { onStatus('err'); return; }
  busy = true; onStatus('syncing'); const started = Date.now();
  try {
    await ensureFolder();
    const remote = (await readJSON('orders.json'))?.records || [];
    store.records = mergeRecords(store.records, remote); store.saveRecords();
    await writeJSON('orders.json', { app: 'plisse', version: 1, updatedAt: Date.now(), records: store.records });
    // اتأكد إن مفيش جهاز تاني كتب في نفس اللحظة ومسح حاجة: اقرا تاني وادمج
    const check = (await readJSON('orders.json'))?.records || [];
    const ids2 = new Set(check.map(r => r.id + ':' + (r.updatedAt || 0)));
    if (store.records.some(r => !ids2.has(r.id + ':' + (r.updatedAt || 0)))) again = true;
    store.records = mergeRecords(store.records, check); store.saveRecords();
    store.ui.lastSync = started; store.saveUI();
    const rp = await readJSON('prices.json');
    if (rp && (!store.prices || rp.updatedAt > store.prices.updatedAt)) { store.prices = rp; store.savePrices(); }
    else if (store.prices && (!rp || store.prices.updatedAt > rp.updatedAt)) await writeJSON('prices.json', store.prices);
    const ex = await readJSON('expertise.json');
    if (ex && (!store.expertise || ex.updatedAt !== store.expertise.updatedAt)) { store.expertise = ex; store.saveExp(); }
    onStatus('ok');
  } catch (e) { console.warn(e); onStatus(isOn() ? 'err' : 'expired'); }
  busy = false;
  if (again) { again = false; setTimeout(syncNow, 1500); }
}
