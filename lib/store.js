'use strict';

// تخزين بسيط في ملف JSON على الديسك. Railway بيمسح الديسك مع كل نشر،
// فالمصادر محتاجة تتحفظ تاني بعد أي نشر (شرحها في README).

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// على Railway بنحدد /data، وعلى استضافة زي Wispbyte الملفات هي الديسك نفسه
const DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DIR, 'state.json');
const BACKUP_FILE = FILE + '.bak';

let data = null;
let lastSaveAt = 0;

function emptyState() {
  return { sources: [], destinations: [], auth: null, lastBroadcast: null };
}

function normalize(d) {
  if (!d || typeof d !== 'object') return emptyState();
  if (!Array.isArray(d.sources)) d.sources = [];
  if (!Array.isArray(d.destinations)) d.destinations = [];
  if (!Array.isArray(d.users)) d.users = [];
  if (!Array.isArray(d.ticker)) d.ticker = [];
  if (!Array.isArray(d.history)) d.history = [];
  if (!Array.isArray(d.schedules)) d.schedules = [];
  // جوجل بيرجّع أسماء بحروف صغيرة وشُرَط (refresh_token) والكود بيقرا (refreshToken).
  // من غير السطر ده الربط بيتحفظ وبيتقرا فاضي — فبنوحّد الشكل وقت التحميل.
  if (d.auth) d.auth = normalizeAuth(d.auth);
  return d;
}

// بياخد أي شكل توكن (من جوجل أو من الملف) ويرجّعه بالشكل اللي الكود بيقراه.
// الشكل القديم بيتساب زي ما هو عشان مفيش معلومة تضيع.
function normalizeAuth(auth) {
  if (!auth || typeof auth !== 'object') return auth;
  const a = Object.assign({}, auth);
  const map = [
    ['refresh_token', 'refreshToken'],
    ['access_token', 'accessToken'],
    ['expires_in', 'expiresIn'],
    ['token_type', 'tokenType'],
    ['id_token', 'idToken']
  ];
  for (const [snake, camel] of map) {
    if (a[snake] && !a[camel]) a[camel] = a[snake];
  }
  return a;
}

// بنقرا الملف الأساسي، ولو اتلخبط أو ضاع بنرجع لآخر نسخة سليمة
function load() {
  if (data) return data;
  for (const file of [FILE, BACKUP_FILE]) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      data = normalize(parsed);
      if (file === BACKUP_FILE) {
        console.log('[store] الملف الأساسي كان تالف، اشتغلت على النسخة الاحتياطية');
      }
      return data;
    } catch (e) {
      if (e && e.code === 'ENOENT') continue;
      console.log('[store] مش قادر أقرا ' + path.basename(file) + ': ' + (e && e.message ? e.message : e));
    }
  }
  data = emptyState();
  return data;
}

// كتابة آمنة: ملف مؤقت + fsync + استبدال، ونسخة احتياطية من اللي قبله.
// كل الكتابات متسلسلة على نفس الـ event loop، فمفيش كتابتين بيتلخبطوا.
function save() {
  fs.mkdirSync(DIR, { recursive: true });
  const json = JSON.stringify(data, null, 2);
  const tmp = FILE + '.tmp';
  let fd = null;
  try {
    fd = fs.openSync(tmp, 'w', 0o600);
    fs.writeFileSync(fd, json);
    fs.fsyncSync(fd);
  } finally {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch { /* ignore */ }
    }
  }
  try {
    if (fs.existsSync(FILE)) {
      const current = fs.readFileSync(FILE);
      if (current.length && current.length < 8 * 1024 * 1024) fs.writeFileSync(BACKUP_FILE, current);
    }
  } catch { /* النسخة الاحتياطية مش أساسية */ }
  fs.renameSync(tmp, FILE);
  lastSaveAt = Date.now();
}

function backupDir() {
  return path.join(DIR, 'backups');
}

// نسخة احتياطية مؤرخة، بنحتفظ بآخر ٧
function snapshotBackup(reason) {
  try {
    fs.mkdirSync(backupDir(), { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(backupDir(), 'state-' + stamp + '.json');
    fs.writeFileSync(file, JSON.stringify(load(), null, 2), { mode: 0o600 });
    const files = fs.readdirSync(backupDir()).filter((f) => f.endsWith('.json')).sort();
    for (const old of files.slice(0, Math.max(0, files.length - 7))) {
      try { fs.unlinkSync(path.join(backupDir(), old)); } catch { /* ignore */ }
    }
    return file;
  } catch (e) {
    console.log('[store] النسخة الاحتياطية فشلت (' + (reason || '') + '): ' + (e && e.message ? e.message : e));
    return null;
  }
}

function listBackups() {
  try {
    return fs.readdirSync(backupDir()).filter((f) => f.endsWith('.json')).sort().reverse().map((f) => {
      const st = fs.statSync(path.join(backupDir(), f));
      return { name: f, bytes: st.size, at: st.mtime.toISOString() };
    });
  } catch {
    return [];
  }
}

function exportState() {
  return JSON.stringify(load(), null, 2);
}

// استرجاع نسخة: بيتحقق من الشكل الأول، وبياخد نسخة من الحالة الحالية قبل الاستبدال
function importState(text) {
  let parsed;
  try {
    parsed = JSON.parse(String(text || ''));
  } catch {
    throw new Error('الملف مش JSON صحيح');
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.sources)) {
    throw new Error('الملف ده مش نسخة إعدادات اللوحة');
  }
  snapshotBackup('before-restore');
  data = normalize(parsed);
  save();
  return {
    sources: data.sources.length,
    destinations: (data.destinations || []).length,
    users: (data.users || []).length,
    ticker: (data.ticker || []).length
  };
}

// تنظيف الملفات المؤقتة والقديمة في مجلد البيانات
function pruneFiles(options) {
  const opts = options || {};
  const keepDays = Number(opts.keepDays || 7);
  const removed = { preview: 0, thumbs: 0, logs: 0, temp: 0, other: 0 };
  const cutoff = Date.now() - keepDays * 24 * 60 * 60 * 1000;
  const st = getSettings();
  const keepLogo = st.logoFile ? path.basename(st.logoFile) : '';
  const keepThumb = st.videoThumb ? path.basename(st.videoThumb) : '';

  function old(file) {
    try { return fs.statSync(file).mtimeMs < cutoff; } catch { return false; }
  }

  try {
    const prev = path.join(DIR, 'preview');
    if (fs.existsSync(prev)) {
      const files = fs.readdirSync(prev).map((f) => path.join(prev, f)).sort((a, b) => {
        const ta = fs.statSync(a).mtimeMs; const tb = fs.statSync(b).mtimeMs; return tb - ta;
      });
      for (const file of files.slice(12)) {
        try { fs.unlinkSync(file); removed.preview += 1; } catch { /* ignore */ }
      }
    }
  } catch { /* ignore */ }

  try {
    const thumbs = path.join(DIR, 'thumbs');
    if (fs.existsSync(thumbs)) {
      for (const f of fs.readdirSync(thumbs)) {
        if (f === keepThumb) continue;
        const file = path.join(thumbs, f);
        if (old(file)) { try { fs.unlinkSync(file); removed.thumbs += 1; } catch { /* ignore */ } }
      }
    }
  } catch { /* ignore */ }

  try {
    for (const f of fs.readdirSync(DIR)) {
      const file = path.join(DIR, f);
      if (!fs.statSync(file).isFile()) continue;
      if (f === path.basename(FILE) || f === path.basename(BACKUP_FILE)) continue;
      if (f === keepLogo || f === keepThumb) continue;
      if (/^logo-/.test(f) && f !== keepLogo) { try { fs.unlinkSync(file); removed.other += 1; } catch { /* ignore */ } continue; }
      if (/\.(tmp|part\.jpg)$/.test(f)) { try { fs.unlinkSync(file); removed.temp += 1; } catch { /* ignore */ } continue; }
      if (f === 'preview-source.jpg' && old(file)) { try { fs.unlinkSync(file); removed.other += 1; } catch { /* ignore */ } continue; }
      if (/\.log$/.test(f) && old(file)) { try { fs.unlinkSync(file); removed.logs += 1; } catch { /* ignore */ } }
    }
  } catch { /* ignore */ }

  return removed;
}

function listSources() {
  return load().sources;
}

function getSource(id) {
  return load().sources.find((s) => s.id === id) || null;
}

function addSource(name, url, kind) {
  const s = {
    id: crypto.randomUUID(),
    name: String(name || '').trim(),
    url: String(url || '').trim(),
    kind: kind === 'file' ? 'file' : 'live',
    createdAt: new Date().toISOString()
  };
  load().sources.push(s);
  save();
  return s;
}

function updateSource(id, name, url, kind) {
  const s = getSource(id);
  if (!s) return null;
  if (name) s.name = String(name).trim();
  if (url) s.url = String(url).trim();
  if (kind === 'file' || kind === 'live') s.kind = kind;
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
  facebookToken: '',
  logoPosition: 'off', // off | left | right
  logoSize: 'medium', // small ٧٠ | medium ١١٥ | large ١٦٠ عرض على ٤٨٠
  tickerMode: 'off', // off | scroll | fixed
  tickerDirection: 'ltr', // ltr زي ctv، أو rtl معكوس
  logoFile: '', // اسم ملف اللوجو جوه DATA_DIR، فاضي = علامة سوتيريا
  bannerMode: 'on', // off | on — بانر المناسبات في الركن
  bannerSeconds: '10', // كل قد إيه يتبدل بين الصورتين
  bannerA: '', // اسم ملف صورة ١ جوه DATA_DIR، فاضي = البانر الافتراضي
  bannerB: '', // اسم ملف صورة ٢ جوه DATA_DIR، فاضي = بانر كيهك
  videoTitle: '', // عنوان البث المحفوظ قبل ما يبدأ
  videoDescription: '',
  videoThumb: '', // اسم ملف الصورة المصغرة جوه DATA_DIR/thumbs
  videoThumbType: '',
  videoPrivacy: 'unlisted', // private | unlisted | public — الافتراضي غير مدرج عشان التجارب
};

// ---------- بيانات الفيديو (عنوان/وصف/صورة) ----------
function thumbDir() {
  return path.join(DIR, 'thumbs');
}

const PRIVACY_VALUES = ['private', 'unlisted', 'public'];

function saveVideoMeta({ title, description, privacy } = {}) {
  const patch = {};
  if (title !== undefined) patch.videoTitle = String(title || '').slice(0, 100);
  if (description !== undefined) patch.videoDescription = String(description || '').slice(0, 5000);
  if (privacy !== undefined && PRIVACY_VALUES.includes(privacy)) patch.videoPrivacy = privacy;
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

function saveBanner(slot, data, type) {
  const key = slot === 'B' ? 'bannerB' : 'bannerA';
  const tag = slot === 'B' ? 'b' : 'a';
  const ext = type === 'image/png' ? '.png' : type === 'image/webp' ? '.webp' : '.jpg';
  const name = 'banner-' + tag + '-' + crypto.createHash('sha1').update(data).digest('hex').slice(0, 10) + ext;
  const dir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), data);
  const d = load();
  const before = (d.settings && d.settings[key]) || '';
  d.settings = Object.assign(getSettings(), { [key]: name });
  save();
  if (before && before !== name) {
    try { fs.unlinkSync(path.join(dir, path.basename(before))); } catch { /* مش مشكلة */ }
  }
  return name;
}

function clearBanner(slot) {
  const key = slot === 'B' ? 'bannerB' : 'bannerA';
  const d = load();
  const before = (d.settings && d.settings[key]) || '';
  d.settings = Object.assign(getSettings(), { [key]: '' });
  save();
  if (before) {
    const dir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
    try { fs.unlinkSync(path.join(dir, path.basename(before))); } catch { /* مش مشكلة */ }
  }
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
  const saved = normalizeAuth(d.auth);
  if (saved && saved.refreshToken) return saved;
  if (process.env.GOOGLE_REFRESH_TOKEN) {
    return { refreshToken: process.env.GOOGLE_REFRESH_TOKEN, channelTitle: d.auth && d.auth.channelTitle, fromEnv: true };
  }
  return null;
}

function setAuth(auth) {
  const d = load();
  // أي ربط جديد بيمسح أثر أي انتهاء قديم — الحالة بتبدأ نضيفة
  d.auth = auth ? Object.assign(normalizeAuth(auth), {
    connectedAt: new Date().toISOString(),
    expiredAt: null,
    expiredReason: null
  }) : null;
  save();
}

// جوجل رفض التوكن (invalid_grant): بنعلّم الحالة إنها منتهية عشان الواجهة
// تقول الحقيقة بدل ما تفضل تقول «قناة غير مربوطة» من غير سبب.
function markAuthExpired(reason) {
  const d = load();
  d.auth = normalizeAuth(d.auth);
  if (!d.auth || !d.auth.refreshToken) return false;
  d.auth.expiredAt = new Date().toISOString();
  d.auth.expiredReason = String(reason || '');
  save();
  return true;
}

// حالة الربط اللي الواجهة بتقراها — من غير أي توكنات
function getAuthState() {
  const d = load();
  const a = normalizeAuth(d.auth) || null;
  return {
    connected: !!(a && a.refreshToken),
    channelTitle: (a && a.channelTitle) || null,
    connectedAt: (a && a.connectedAt) || null,
    expiredAt: (a && a.expiredAt) || null,
    expiredReason: (a && a.expiredReason) || null
  };
}

// اسم القناة مش بيرجع مع التوكن — بيتجاب من يوتيوب بعد الربط وبيتحفظ هنا.
function setChannelTitle(title) {
  const d = load();
  d.auth = normalizeAuth(d.auth);
  if (!d.auth || !title) return false;
  const t = String(title).trim();
  if (!t || d.auth.channelTitle === t) return false;
  d.auth.channelTitle = t;
  save();
  return true;
}

function getLastBroadcast() {
  return load().lastBroadcast || null;
}

function setLastBroadcast(info) {
  const d = load();
  d.lastBroadcast = info;
  save();
}

// ---------- سجل البثوث ----------
function addBroadcastRecord(rec) {
  const d = load();
  if (!Array.isArray(d.history)) d.history = [];
  const row = Object.assign({ id: crypto.randomUUID() }, rec || {});
  d.history.unshift(row);
  if (d.history.length > 60) d.history.length = 60;
  save();
  return row;
}

function listBroadcastRecords(limit) {
  const d = load();
  const rows = Array.isArray(d.history) ? d.history : [];
  return rows.slice(0, Number(limit || 25));
}

function clearBroadcastRecords() {
  const d = load();
  d.history = [];
  save();
}

// ---------- جدولة البث ----------
function listSchedules() {
  const d = load();
  return Array.isArray(d.schedules) ? d.schedules : [];
}

function addSchedule(input) {
  const d = load();
  const start = new Date(input.startAt);
  if (!input.startAt || Number.isNaN(start.getTime())) throw new Error('اكتب وقت البداية بصيغة 2026-12-20 19:00');
  if (input.endAt) {
    const end = new Date(input.endAt);
    if (Number.isNaN(end.getTime())) throw new Error('وقت النهاية مش مفهوم — اكتبه زي 2026-12-20 21:00 أو سيبه فاضي');
    if (end.getTime() <= start.getTime()) throw new Error('وقت النهاية لازم يكون بعد وقت البداية');
  }
  if (!Array.isArray(d.schedules)) d.schedules = [];
  const row = {
    id: crypto.randomUUID(),
    startAt: new Date(input.startAt).toISOString(),
    endAt: input.endAt ? new Date(input.endAt).toISOString() : null,
    sourceId: String(input.sourceId || ''),
    destinationId: String(input.destinationId || ''),
    title: String(input.title || '').slice(0, 100),
    privacy: ['private', 'unlisted', 'public'].includes(String(input.privacy || '')) ? String(input.privacy) : (d.settings && d.settings.videoPrivacy) || 'unlisted',
    createdAt: new Date().toISOString(),
    firedAt: null,
    status: 'pending'
  };
  d.schedules.push(row);
  save();
  return row;
}

function updateSchedule(id, patch) {
  const d = load();
  const row = (d.schedules || []).find((x) => x.id === id);
  if (!row) return null;
  Object.assign(row, patch || {});
  save();
  return row;
}

function deleteSchedule(id) {
  const d = load();
  d.schedules = (d.schedules || []).filter((x) => x.id !== id);
  save();
}

module.exports = {
  snapshotBackup,
  listBackups,
  exportState,
  importState,
  pruneFiles,
  addBroadcastRecord,
  listBroadcastRecords,
  clearBroadcastRecords,
  listSchedules,
  addSchedule,
  updateSchedule,
  deleteSchedule,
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
  saveBanner,
  clearBanner,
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
  markAuthExpired,
  setChannelTitle,
  getAuthState,
  getLastBroadcast,
  setLastBroadcast
};
