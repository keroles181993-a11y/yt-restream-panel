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
    createdAt: d.createdAt
  }));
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
  if (!k) throw new Error('مفتاح البث مطلوب');
  const dest = { id: crypto.randomUUID(), name: n, platform: plat, serverUrl: url, key: k, createdAt: new Date().toISOString() };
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

const DEFAULT_SETTINGS = { channelName: '', streamKey: '', googleClientId: '', googleClientSecret: '' };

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
  getActiveBroadcast,
  setActiveBroadcast,
  clearActiveBroadcast,
  listDestinations,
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
