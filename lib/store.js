'use strict';

// تخزين بسيط في ملف JSON على الديسك. Railway بيمسح الديسك مع كل نشر،
// فالمصادر محتاجة تتحفظ تاني بعد أي نشر (شرحها في README).

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// على Railway بنحدد /data، وعلى استضافة زي Wispbyte الملفات هي الديسك نفسه
const DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DIR, 'state.json');

let data = null;

function load() {
  if (data) return data;
  try {
    data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch {
    data = { sources: [], auth: null, lastBroadcast: null };
  }
  if (!Array.isArray(data.sources)) data.sources = [];
  return data;
}

function save() {
  fs.mkdirSync(DIR, { recursive: true });
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, FILE);
}

function listSources() {
  return load().sources;
}

function getSource(id) {
  return load().sources.find((s) => s.id === id) || null;
}

function addSource(name, url) {
  const s = {
    id: crypto.randomUUID(),
    name: String(name || '').trim(),
    url: String(url || '').trim(),
    createdAt: new Date().toISOString()
  };
  load().sources.push(s);
  save();
  return s;
}

function updateSource(id, name, url) {
  const s = getSource(id);
  if (!s) return null;
  if (name) s.name = String(name).trim();
  if (url) s.url = String(url).trim();
  save();
  return s;
}

function deleteSource(id) {
  const d = load();
  const before = d.sources.length;
  d.sources = d.sources.filter((s) => s.id !== id);
  if (d.sources.length !== before) save();
}

const DEFAULT_SERVERS = {
  youtube: 'rtmps://a.rtmp.youtube.com:443/live2/',
  facebook: 'rtmps://live-api-s.facebook.com:443/rtmp/'
};

function maskKey(key) {
  const t = String(key || '');
  if (!t) return '';
  if (t.length <= 4) return '••••';
  return '••••' + t.slice(-4);
}

function listDestinations() {
  return (load().destinations || []).map((d) => ({
    id: d.id,
    name: d.name,
    platform: d.platform,
    serverUrl: d.serverUrl,
    keyMasked: maskKey(d.key),
    hasKey: !!d.key,
    // الوجهة بتاخد البث معاها إلا لو اتقفلت
    enabled: d.enabled !== false,
    createdAt: d.createdAt
  }));
}

// تشغيل/إيقاف وجهة من غير أي زرار حفظ
function setDestinationEnabled(id, on) {
  const d = load();
  const dest = (d.destinations || []).find((x) => x.id === id);
  if (!dest) return null;
  dest.enabled = !!on;
  save();
  return { id: dest.id, enabled: dest.enabled };
}

// تغيير مفتاح وجهة (بيتحفظ أول ما يسيب الخانة)
function setDestinationKey(id, key) {
  const d = load();
  const dest = (d.destinations || []).find((x) => x.id === id);
  if (!dest) return null;
  const k = String(key || '').trim();
  if (!k) throw new Error('مفتاح البث مطلوب');
  if (k.length > 300) throw new Error('المفتاح طويل، اتأكد إنك لزقت المفتاح بس');
  dest.key = k;
  save();
  return { id: dest.id, keyMasked: maskKey(dest.key), hasKey: true };
}

// الوجهات اللي هتاخد البث مع بعض: المختارة + أي وجهة مفتوحة ليها مفتاح
function streamTargets(primaryId) {
  const all = (load().destinations || []);
  const out = [];
  for (const d of all) {
    if (!d || !d.key) continue;
    const isPrimary = primaryId && d.id === primaryId;
    if (!isPrimary && d.enabled === false) continue;
    out.push({
      id: d.id,
      name: d.name,
      platform: d.platform,
      serverUrl: d.serverUrl,
      key: d.key,
      primary: !!isPrimary
    });
  }
  return out;
}

function getDestination(id) {
  return (load().destinations || []).find((d) => d.id === id) || null;
}

function addDestination({ name, platform, serverUrl, key }) {
  const d = load();
  if (!Array.isArray(d.destinations)) d.destinations = [];
  const n = String(name || '').trim();
  const plat = platform === 'facebook' ? 'facebook' : 'youtube';
  let url = String(serverUrl || '').trim() || DEFAULT_SERVERS[plat];
  if (!/^rtmps?:\/\//i.test(url)) throw new Error('عنوان السيرفر لازم يبدأ بـ rtmp:// أو rtmps://');
  if (!url.endsWith('/')) url += '/';
  const k = String(key || '').trim();
  if (!n) throw new Error('اسم الوجهة مطلوب');
  // المفتاح ممكن يتساب فاضي (وجهة جاهزة زي فيسبوك) ويلزقه بعدين من نفس الصفحة
  const dest = { id: crypto.randomUUID(), name: n, platform: plat, serverUrl: url, key: k, enabled: true, createdAt: new Date().toISOString() };
  d.destinations.push(dest);
  save();
  return { id: dest.id, name: dest.name, platform: dest.platform };
}

function deleteDestination(id) {
  const d = load();
  d.destinations = (d.destinations || []).filter((x) => x.id !== id);
  save();
}

// ترحيل مفتاح البث القديم (المفرد) لوجهة يوتيوب
function migrateDestinations() {
  const d = load();
  const settings = d.settings || {};
  if (settings.streamKey) {
    if (!Array.isArray(d.destinations)) d.destinations = [];
    if (!d.destinations.length) {
      d.destinations.push({
        id: crypto.randomUUID(),
        name: 'يوتيوب',
        platform: 'youtube',
        serverUrl: DEFAULT_SERVERS.youtube,
        key: settings.streamKey,
        createdAt: new Date().toISOString()
      });
    }
    d.settings.streamKey = '';
    save();
  }
}

const DEFAULT_SETTINGS = {
  channelName: '',
  streamKey: '',
  googleClientId: '',
  googleClientSecret: '',
  logoPosition: 'off', // off | left | right
  logoSize: 'medium', // small ٧٠ | medium ١١٥ | large ١٦٠ عرض على ٤٨٠
  tickerMode: 'off', // off | scroll | fixed
  tickerDirection: 'ltr', // ltr زي ctv، أو rtl معكوس
  logoFile: '', // اسم ملف اللوجو جوه DATA_DIR، فاضي = علامة سوتيريا
  videoTitle: '', // عنوان البث المحفوظ قبل ما يبدأ
  videoDescription: '',
  videoThumb: '', // اسم ملف الصورة المصغرة جوه DATA_DIR/thumbs
  videoThumbType: ''
};

// ---------- بيانات الفيديو (عنوان/وصف/صورة) ----------
function thumbDir() {
  return path.join(DIR, 'thumbs');
}

function saveVideoMeta({ title, description } = {}) {
  const patch = {};
  if (title !== undefined) patch.videoTitle = String(title || '').slice(0, 100);
  if (description !== undefined) patch.videoDescription = String(description || '').slice(0, 5000);
  return setSettings(patch);
}

function saveVideoThumb(buffer, mimeType) {
  const type = /png/i.test(mimeType || '') ? 'image/png' : /webp/i.test(mimeType || '') ? 'image/webp' : 'image/jpeg';
  const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
  fs.mkdirSync(thumbDir(), { recursive: true });
  const name = 'video-thumb.' + ext;
  fs.writeFileSync(path.join(thumbDir(), name), buffer);
  setSettings({ videoThumb: name, videoThumbType: type });
  return name;
}

function clearVideoThumb() {
  return setSettings({ videoThumb: '', videoThumbType: '' });
}

// الصورة المحفوظة، أو null لو مفيش
// الأخبار اللي فشلت في الرسم، عشان تبان في اللوحة بدل ما الشريط يختفي
function setTickerSkipped(list) {
  const d = load();
  d.tickerSkipped = Array.isArray(list) ? list.slice(0, 50) : [];
  save();
  return d.tickerSkipped;
}

// آخر مشكلة منعت رسم الشريط (بتتعرض في اللوحة بدل ما الشريط يختفي من غير سبب)
function setTickerError(text) {
  const d = load();
  const next = String(text || '').slice(0, 400);
  const prev = String(d.tickerError && d.tickerError.text ? d.tickerError.text : '');
  if (prev === next) return d.tickerError || null;
  d.tickerError = next ? { text: next, at: new Date().toISOString() } : null;
  save();
  return d.tickerError;
}

function getTickerError() {
  const d = load();
  return d.tickerError && d.tickerError.text ? d.tickerError : null;
}

function getTickerSkipped() {
  const d = load();
  const texts = new Set((Array.isArray(d.ticker) ? d.ticker : []).map((t) => t.text));
  return (Array.isArray(d.tickerSkipped) ? d.tickerSkipped : []).filter((x) => x && texts.has(x.text));
}

function getVideoThumb() {
  const st = getSettings();
  if (!st.videoThumb) return null;
  const file = path.join(thumbDir(), st.videoThumb);
  try {
    return { path: file, type: st.videoThumbType || 'image/jpeg', data: fs.readFileSync(file) };
  } catch {
    return null;
  }
}

function getSettings() {
  const d = load();
  return Object.assign({}, DEFAULT_SETTINGS, d.settings || {});
}

function setSettings(patch) {
  const d = load();
  d.settings = Object.assign(getSettings(), patch || {});
  save();
  return d.settings;
}

// ---------- المستخدمون ----------
function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 32).toString('hex');
}

function listUsers() {
  return (load().users || []).map((u) => ({ id: u.id, name: u.name, role: u.role, createdAt: u.createdAt }));
}

function addUser(name, password, role) {
  const d = load();
  if (!Array.isArray(d.users)) d.users = [];
  const n = String(name || '').trim();
  const pw = String(password || '');
  if (n.length < 2) throw new Error('الاسم قصير');
  if (pw.length < 6) throw new Error('كلمة السر لازم ٦ حروف على الأقل');
  if (d.users.some((u) => u.name.toLowerCase() === n.toLowerCase())) throw new Error('الاسم ده مستخدم بالفعل');
  const salt = crypto.randomBytes(16).toString('hex');
  const u = {
    id: crypto.randomUUID(),
    name: n,
    role: role === 'broadcast' ? 'broadcast' : 'full',
    salt,
    hash: hashPassword(pw, salt),
    createdAt: new Date().toISOString()
  };
  d.users.push(u);
  save();
  return { id: u.id, name: u.name, role: u.role };
}

function deleteUser(id) {
  const d = load();
  d.users = (d.users || []).filter((u) => u.id !== id);
  save();
}

function verifyUser(name, password) {
  const d = load();
  const n = String(name || '').trim().toLowerCase();
  const u = (d.users || []).find((x) => x.name.toLowerCase() === n);
  if (!u) return null;
  const a = Buffer.from(hashPassword(password, u.salt), 'hex');
  const b = Buffer.from(u.hash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return { id: u.id, name: u.name, role: u.role };
}

// ---------- شريط الأخبار ----------
function listTickerItems() {
  const d = load();
  if (!Array.isArray(d.ticker)) d.ticker = [];
  return d.ticker;
}

function addTickerItem(text) {
  const t = String(text || '').trim();
  if (!t) throw new Error('اكتب الخبر الأول');
  if (t.length > 160) throw new Error('الخبر طويل، خليه أقل من ١٦٠ حرف');
  const d = load();
  if (!Array.isArray(d.ticker)) d.ticker = [];
  const item = { id: crypto.randomUUID(), text: t, createdAt: new Date().toISOString() };
  d.ticker.push(item);
  save();
  return item;
}

function updateTickerItem(id, text) {
  const t = String(text || '').trim();
  if (!t) throw new Error('اكتب الخبر الأول');
  if (t.length > 160) throw new Error('الخبر طويل، خليه أقل من ١٦٠ حرف');
  const item = listTickerItems().find((x) => x.id === id);
  if (!item) return null;
  item.text = t;
  save();
  return item;
}

function deleteTickerItem(id) {
  const d = load();
  d.ticker = (d.ticker || []).filter((x) => x.id !== id);
  save();
}

// اللوجو المرفوع بيتحفظ على الديسك، والاسم بس اللي بيتحفظ في الإعدادات
function saveLogo(data, type) {
  const ext = type === 'image/png' ? '.png' : type === 'image/webp' ? '.webp' : '.jpg';
  const name = 'logo-' + crypto.createHash('sha1').update(data).digest('hex').slice(0, 10) + ext;
  const dir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), data);
  const d = load();
  const before = (d.settings && d.settings.logoFile) || '';
  d.settings = Object.assign(getSettings(), { logoFile: name });
  save();
  if (before && before !== name) {
    try { fs.unlinkSync(path.join(dir, path.basename(before))); } catch { /* مش مشكلة */ }
  }
  return name;
}

function clearLogo() {
  const d = load();
  const before = (d.settings && d.settings.logoFile) || '';
  d.settings = Object.assign(getSettings(), { logoFile: '' });
  save();
  if (before) {
    const dir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
    try { fs.unlinkSync(path.join(dir, path.basename(before))); } catch { /* مش مشكلة */ }
  }
}

function getActiveBroadcast() {
  return load().activeBroadcast || null;
}

function setActiveBroadcast(rec) {
  const d = load();
  d.activeBroadcast = rec;
  save();
}

function clearActiveBroadcast() {
  const d = load();
  if (d.activeBroadcast) {
    d.activeBroadcast = null;
    save();
  }
}

function getAuth() {
  const d = load();
  if (d.auth && d.auth.refreshToken) return d.auth;
  if (process.env.GOOGLE_REFRESH_TOKEN) {
    return { refreshToken: process.env.GOOGLE_REFRESH_TOKEN, channelTitle: d.auth && d.auth.channelTitle, fromEnv: true };
  }
  return null;
}

function setAuth(auth) {
  const d = load();
  d.auth = auth;
  save();
}

function getLastBroadcast() {
  return load().lastBroadcast || null;
}

function setLastBroadcast(info) {
  const d = load();
  d.lastBroadcast = info;
  save();
}

module.exports = {
  listSources,
  getSource,
  addSource,
  updateSource,
  deleteSource,
  getSettings,
  setSettings,
  listTickerItems,
  addTickerItem,
  updateTickerItem,
  deleteTickerItem,
  saveLogo,
  clearLogo,
  saveVideoMeta,
  saveVideoThumb,
  clearVideoThumb,
  getVideoThumb,
  setTickerSkipped,
  getTickerSkipped,
  setTickerError,
  getTickerError,
  getActiveBroadcast,
  setActiveBroadcast,
  clearActiveBroadcast,
  listDestinations,
  setDestinationEnabled,
  setDestinationKey,
  streamTargets,
  getDestination,
  addDestination,
  deleteDestination,
  migrateDestinations,
  DEFAULT_SERVERS,
  listUsers,
  addUser,
  deleteUser,
  verifyUser,
  getAuth,
  setAuth,
  getLastBroadcast,
  setLastBroadcast
};
