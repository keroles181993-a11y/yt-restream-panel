'use strict';

// اللوحة: HTTP بس. كل حاجة عن ffmpeg في lib/stream.js، وكل أمر ffmpeg في
// lib/pipeline.js. الملف ده بيربط بينهم وبين الصفحات في lib/html.js.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const store = require('./lib/store');
const html = require('./lib/html');
const stream = require('./lib/stream');
const scheduler = require('./lib/scheduler');
const security = require('./lib/security');
const buildinfo = require('./lib/buildinfo');
const multipart = require('./lib/multipart');
const sourceurl = require('./lib/sourceurl');
const probe = require('./lib/probe');
const preview = require('./lib/preview');
const imagecheck = require('./lib/imagecheck');
const notifycfg = require('./lib/notifycfg');
const notify = require('./lib/notify');
const ytsource = require('./lib/ytsource');
const google = require('./lib/google');
const logsafe = require('./lib/logsafe');

const PORT = Number(process.env.PORT || 8080);

// --- نظام OBS الجديد تحت /obs -------------------------------------------------
// بيتقدّم من نفس الدومين عن طريق بروكسي داخلي لخدمة على 127.0.0.1.
// مفيش أي تغيير في سلوك اللوحة القديمة: المسار ده بس هو اللي بيتحوّل.
const OBS_BASE = '/obs';
const OBS_HOST = '127.0.0.1';
const OBS_PORT = Number(process.env.OBS_PORT || 18080);

function proxyObs(req, res) {
  const headers = Object.assign({}, req.headers);
  headers.host = req.headers.host || (OBS_HOST + ':' + OBS_PORT);
  const up = http.request({ host: OBS_HOST, port: OBS_PORT, method: req.method, path: req.url, headers }, (ur) => {
    res.writeHead(ur.statusCode || 502, ur.headers);
    ur.pipe(res);
  });
  up.on('error', () => {
    if (res.headersSent) return res.end();
    res.writeHead(503, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">'
      + '<meta name="viewport" content="width=device-width,initial-scale=1"><title>نظام OBS</title></head>'
      + '<body style="font-family:system-ui;padding:40px;text-align:center;background:#0e1526;color:#e9eef8">'
      + '<h2>نظام OBS بيقوم دلوقتي…</h2><p>حدّث الصفحة بعد ثانية.</p></body></html>');
  });
  req.pipe(up);
}
const PUBLIC_DIR = path.join(__dirname, 'public');
const SESSION_COOKIE = 'soteria_session';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const POLICY = security.sessionPolicy({ days: 7 });

const sessions = new Map();
const loginLimiter = security.createRateLimiter({ max: 8, windowMs: 10 * 60 * 1000, blockMs: 10 * 60 * 1000 });

// صاحب اللوحة: كلمة سر واحدة من البيئة، من غير اسم — نفس القديم بالظبط.
// لو مش متظبطة بنولّد واحدة ونكتبها في اللوج؛ مفيش أي شاشة في الويب بتعمل صاحب.
const OWNER_PASSWORD = (() => {
  const fromEnv = String(process.env.PANEL_PASSWORD || '');
  if (fromEnv) return fromEnv;
  const generated = crypto.randomBytes(9).toString('base64url');
  console.log('PANEL_PASSWORD مش متظبط — كلمة سر صاحب اللوحة في التشغيلة دي: ' + generated);
  return generated;
})();

// أي ملف حالة موجود = اللوحة متظبطة خلاص. ممنوع أي شاشة «أول مستخدم» بعده.
function stateFileExists() {
  try {
    const dir = process.env.DATA_DIR || path.join(__dirname, 'data');
    return fs.existsSync(path.join(dir, 'state.json'));
  } catch { return false; }
}

// ------------------------------------------------------------------ أدوات

function send(res, status, body, headers) {
  const h = Object.assign({ 'Cache-Control': 'no-store' }, headers || {});
  res.writeHead(status, h);
  res.end(body);
}

function sendHtml(res, status, body) {
  send(res, status, body, { 'Content-Type': 'text/html; charset=utf-8' });
}

function sendJson(res, status, obj) {
  send(res, status, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8' });
}

function redirect(res, to) {
  send(res, 303, '', { Location: to });
}

function notice(pathname, text, kind) {
  return pathname + '?notice=' + encodeURIComponent(text || '') + '&kind=' + encodeURIComponent(kind || 'ok');
}

function nowIso() { return new Date().toISOString(); }

function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function isSecure(req) {
  try { return security.requestIsSecure(req, process.env); } catch { return false; }
}

function setSessionCookie(res, req, id, maxAgeSec) {
  const value = security.serializeCookie(SESSION_COOKIE, id, {
    httpOnly: true, secure: isSecure(req), sameSite: 'Lax', path: '/', maxAgeSeconds: maxAgeSec
  });
  res.setHeader('Set-Cookie', value);
}

function clearSessionCookie(res, req) {
  res.setHeader('Set-Cookie', security.clearCookie(SESSION_COOKIE, { path: '/', secure: isSecure(req), sameSite: 'Lax' }));
}

function currentSession(req) {
  const id = cookies(req)[SESSION_COOKIE];
  if (!id) return null;
  const s = sessions.get(id);
  if (!s) return null;
  if (!security.sessionIsValid(s, POLICY, Date.now())) {
    sessions.delete(id);
    return null;
  }
  s.seen = Date.now();
  return s;
}

// كل POST لازم يجي من نفس الأصل. ده اللي بيحمي من CSRF مع كوكي SameSite=Lax.
function sameOrigin(req) {
  try { return security.checkRequestOrigin(req, { allowMissing: false }) !== false; } catch { return true; }
}

async function body(req, limit) {
  return multipart.readBody(req, limit || 512 * 1024);
}

async function form(req, limit) {
  const type = String(req.headers['content-type'] || '');
  if (/multipart\/form-data/i.test(type)) return multipart.readForm(req, { limit: limit || 4 * 1024 * 1024 });
  const raw = await body(req, limit || 512 * 1024);
  return multipart.parseUrlEncoded(raw);
}

// الصورة المصغرة: بتتحفظ في DATA_DIR/thumbs. صورة غلط أو مرفوضة بترجع سبب بس، ومابتوقفش أي حاجة.
async function saveThumbFromForm(fields, files) {
  try {
    if (fields && fields.clear_thumb) { store.clearVideoThumb(); return null; }
    const f = files && files.thumbnail;
    if (!f || !f.data) return null;
    const check = imagecheck.validateImage(f.data, {});
    if (!check.ok) throw new Error(check.reason);
    store.saveVideoThumb(f.data, check.type);
    return null;
  } catch (e) {
    return String((e && e.message) || e);
  }
}

// ------------------------------------------------------------------ صفحات

function cairoNow() {
  // "2026-12-18 07:44" بتوقيت القاهرة — القوالب بتعرضه كنص جاهز
  return new Date().toLocaleString('sv-SE', { timeZone: 'Africa/Cairo' }).slice(0, 16);
}

// اسم القناة مش بيرجع مع التوكن، فبنجيبه أول مرة بعد الربط ونحفظه.
// محاولة كل ٥ دقايق بالكتير عشان ما نضربش يوتيوب مع كل تحديث حالة.
let chanTitleTriedAt = 0;
async function ensureChannelTitle() {
  const st = store.getAuthState();
  if (!st.connected || st.channelTitle || st.expiredAt) return st;
  if (Date.now() - chanTitleTriedAt < 5 * 60 * 1000) return st;
  chanTitleTriedAt = Date.now();
  try {
    const title = await google.getChannel();
    if (title) store.setChannelTitle(title);
  } catch (e) {
    console.log('[auth] مش قادر أقرا اسم القناة: ' + logsafe.line(e.message, 160));
  }
  return store.getAuthState();
}

function pageData(req, session, extra) {
  const status = stream.snapshot();
  const settings = store.getSettings();
  const destinations = store.listDestinations();
  const auth = store.getAuth();
  const mode = scheduler.modeFor(settings, auth, destinations);
  // السر مبيتبعتش للقالب أبدًا؛ القالب بيسأل «متسجل ولا لأ» بس.
  const view = Object.assign({}, settings, {
    hasClientSecret: !!settings.googleClientSecret,
    hasFacebookToken: !!settings.facebookToken
  });
  delete view.googleClientSecret;
  delete view.facebookToken;
  const policy = security.sessionPolicy({});
  const sessionView = session
    ? {
      expiresAt: new Date(security.sessionExpiresAt({ iat: session.iat, seen: session.seen }, policy)).toISOString(),
      ttlHours: Math.round(policy.absoluteTtlMs / 3600000)
    }
    : null;
  return Object.assign({
    sources: store.listSources(),
    destinations,
    settings: view,
    status,
    auth,
    users: store.listUsers(),
    schedules: store.listSchedules(),
    mode,
    isFull: !!session && (session.role === 'owner' || session.role === 'full'),
    session: sessionView,
    role: session ? session.role : 'owner',
    userName: session ? session.name : null,
    now: cairoNow(),
    build: buildinfo.info(),
    buildLine: buildinfo.line(),
    skipped: [],
    tickerItems: store.listTickerItems(),
    tickerError: store.getTickerError()
  }, extra || {});
}

function renderLogin(res, error, status) {
  sendHtml(res, status || 200, html.loginPage(error || null));
}

// ------------------------------------------------------------------ الراوتر

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  const q = url.searchParams;
  const method = req.method || 'GET';

  // --- الجديدة: كل /obs بيروح لنظام OBS، وكل حاجة تانية زي ما هي بالظبط
  if (p === OBS_BASE || p.startsWith(OBS_BASE + '/')) {
    return proxyObs(req, res);
  }

  // --- صحة الخدمة وهوية البناء (من غير تسجيل دخول)
  if (p === '/healthz') {
    const b = buildinfo.info();
    return sendJson(res, 200, {
      ok: true,
      status: stream.snapshot().status,
      uptimeSec: Math.round(process.uptime()),
      rssMb: Math.round(process.memoryUsage().rss / 1048576),
      commit: b.short,
      ffmpeg: ffmpegCaps().version,
      pacing: ffmpegCaps().readrate ? (ffmpegCaps().initialBurst ? 'readrate+burst' : 'readrate') : 're'
    });
  }
  if (p === '/version') {
    return sendJson(res, 200, buildinfo.info());
  }

  // --- ملفات ثابتة
  if (p.startsWith('/assets/')) {
    const name = p.slice('/assets/'.length).replace(/\.\./g, '');
    const file = path.join(PUBLIC_DIR, name);
    if (!file.startsWith(PUBLIC_DIR) || !fs.existsSync(file)) return send(res, 404, 'not found');
    const ext = path.extname(file).toLowerCase();
    const types = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
      '.svg': 'image/svg+xml', '.css': 'text/css', '.js': 'text/javascript', '.ttf': 'font/ttf', '.ico': 'image/x-icon' };
    return send(res, 200, fs.readFileSync(file), {
      'Content-Type': types[ext] || 'application/octet-stream',
      'Cache-Control': 'public, max-age=86400'
    });
  }

  // --- الدخول
  if (p === '/login' && method === 'GET') {
    if (currentSession(req)) return redirect(res, '/');
    return renderLogin(res, null);
  }
  if (p === '/login' && method === 'POST') {
    if (!sameOrigin(req)) return sendHtml(res, 403, html.messagePage('مرفوض', 'الطلب مش من نفس اللوحة.'));
    const ip = req.socket.remoteAddress || '?';
    const gate = loginLimiter.attempt(ip);
    if (!gate.allowed) return renderLogin(res, 'محاولات كتير. استنى شوية وجرب تاني.', 429);
    const { fields } = await form(req);
    const name = String(fields.name || '').trim();
    const password = String(fields.password || '');
    // من غير اسم = صاحب اللوحة، بكلمة سر البيئة بس. باسم = عضو من قايمة المستخدمين.
    if (!name) {
      if (!security.timingSafeEqualStrings(password, OWNER_PASSWORD)) return renderLogin(res, 'كلمة السر غلط.', 401);
      const id = security.newSessionId();
      sessions.set(id, { id, sid: id, name: 'صاحب اللوحة', role: 'owner', iat: Date.now(), seen: Date.now() });
      setSessionCookie(res, req, id, 7 * 24 * 3600);
      return redirect(res, '/');
    }
    const user = store.verifyUser(name, password);
    if (!user) return renderLogin(res, 'الاسم أو كلمة السر غلط.', 401);
    const id = security.newSessionId();
    sessions.set(id, { id, sid: id, name: user.name, role: user.role || 'member', iat: Date.now(), seen: Date.now() });
    setSessionCookie(res, req, id, 7 * 24 * 3600);
    return redirect(res, '/');
  }
  if (p === '/logout') {
    const s = currentSession(req);
    if (s) sessions.delete(s.id);
    clearSessionCookie(res, req);
    return redirect(res, '/login');
  }

  // --- من هنا لازم جلسة
  const session = currentSession(req);
  if (!session) {
    if (p === '/api/status') return sendJson(res, 401, { error: 'unauthorized' });
    return redirect(res, '/login');
  }

  if (method === 'POST' && !sameOrigin(req)) {
    return sendHtml(res, 403, html.messagePage('مرفوض', 'الطلب مش من نفس اللوحة.'));
  }
  // الصلاحيات بتتطبق على السيرفر: «بث فقط» بيبدأ ويوقف البث، وكل تعديل تاني لصاحب اللوحة
  if (method === 'POST') {
    const ownerRole = session.role === 'owner' || session.role === 'full';
    const broadcastOnly = p === '/start' || p === '/stop';
    if (!ownerRole && !(session.role === 'broadcast' && broadcastOnly)) {
      return sendHtml(res, 403, html.messagePage('مرفوض', 'الصلاحية دي مش بتسمح بالتعديل ده.'));
    }
  }

  // --- الصفحات
  if (p === '/' && method === 'GET') {
    const data = pageData(req, session, {
      notice: q.get('notice'), noticeKind: q.get('kind'),
      lastBroadcast: store.getLastBroadcast(),
      buildLine: buildinfo.line()
    });
    // أرقام لوحة التحكم من كاش ساعة؛ لو فشلت اللوحة بتفتح من غيرها
    return require('./lib/stats').get(false)
      .then((stats) => sendHtml(res, 200, html.dashboardPage(Object.assign({}, data, { stats, samples: (data.status && data.status.samples) || [] }))))
      .catch(() => sendHtml(res, 200, html.dashboardPage(Object.assign({}, data, { stats: null, samples: [] }))));
  }
  if (p === '/overlay' && method === 'GET') {
    const data = pageData(req, session, {
      notice: q.get('notice'), noticeKind: q.get('kind'),
      previewV: Date.now(), previewLive: preview.hasLiveFrame ? preview.hasLiveFrame() : false
    });
    return sendHtml(res, 200, html.overlayPage(data));
  }
  if (p === '/channels' && method === 'GET') {
    const data = pageData(req, session, { notice: q.get('notice'), noticeKind: q.get('kind'), redirectUri: redirectUri(req) });
    return sendHtml(res, 200, html.channelsPage(data));
  }
  if (p === '/settings' && method === 'GET') {
    await ensureChannelTitle();
    const data = pageData(req, session, {
      notice: q.get('notice'), noticeKind: q.get('kind'),
      redirectUri: redirectUri(req), backups: store.listBackups(),
      telegram: notifycfg.status()
    });
    return sendHtml(res, 200, html.settingsPage(data));
  }
  if (p === '/source' && method === 'GET') {
    return sendHtml(res, 200, html.sourcePage(pageData(req, session, {
      notice: q.get('notice'), noticeKind: q.get('kind')
    })));
  }
  if (p === '/standby' && method === 'GET') {
    return sendHtml(res, 200, html.standbyPage(pageData(req, session, {
      notice: q.get('notice'), noticeKind: q.get('kind')
    })));
  }
  if (p === '/schedule' && method === 'GET') {
    return sendHtml(res, 200, html.schedulePage(pageData(req, session, {
      notice: q.get('notice'), noticeKind: q.get('kind')
    })));
  }
  if (p === '/log' && method === 'GET') {
    return sendHtml(res, 200, html.logPage(pageData(req, session, {
      notice: q.get('notice'), noticeKind: q.get('kind')
    })));
  }
  if (p === '/stats' && method === 'GET') {
    const data = pageData(req, session, {
      notice: q.get('notice'), noticeKind: q.get('kind'),
      history: store.listBroadcastRecords(), resource: null
    });
    return sendHtml(res, 200, html.statsPage(data));
  }
  if (p === '/standby/image' && method === 'GET') {
    const name = String(store.getSettings().fallbackImage || '');
    if (!name) return send(res, 404, '');
    const file = path.join(process.env.DATA_DIR || path.join(__dirname, 'data'), path.basename(name));
    try {
      const buf = fs.readFileSync(file);
      const type = /\.png$/i.test(file) ? 'image/png' : (/\.webp$/i.test(file) ? 'image/webp' : 'image/jpeg');
      return send(res, 200, buf, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    } catch {
      return send(res, 404, '');
    }
  }
  if (p === '/overlay/preview.png' && method === 'GET') {
    try {
      const info = preview.get(store.getSettings(), store.listTickerItems(), {});
      const buf = fs.readFileSync(info.path);
      return send(res, 200, buf, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
    } catch (e) {
      console.log('preview failed: ' + logsafe.line(e.message, 200));
      return send(res, 500, 'preview failed', { 'Content-Type': 'text/plain; charset=utf-8' });
    }
  }
  if (p === '/api/status') {
    const s = stream.snapshot();
    const authState = await ensureChannelTitle();
    return sendJson(res, 200, {
      status: s.status, legs: s.legs, progress: s.progress, error: s.error, errorCode: s.errorCode,
      watchUrl: s.watchUrl, startedAt: s.startedAt, attempt: s.attempt, nextRetryInSec: s.nextRetryInSec,
      auth: authState,
      // نفس مصدر الحقيقة للمدة اللي الكارت بيستخدمه، واللوج اللي التاب بيعرضه
      uptimeSec: s.startedAt ? Math.max(0, Math.round((Date.now() - new Date(s.startedAt).getTime()) / 1000)) : 0,
      log: Array.isArray(s.log) ? s.log.slice(-60) : [],
      alerts: html.alertsFor({
        settings: store.getSettings(),
        auth: store.getAuth(),
        destinations: store.listDestinations(),
        status: s,
        skipped: [],
        tickerError: null,
        tickerItems: store.listTickerItems(),
        mode: scheduler.modeFor(store.getSettings(), store.getAuth(), store.listDestinations())
      }),
      build: buildinfo.info()
    });
  }

  // --- البدء والإيقاف
  if (p === '/start' && method === 'POST') {
    const { fields } = await form(req);
    // بث واحد بس: الزر مخفي أثناء البث، والروت نفسه بيرفض كمان
    if (stream.busy()) return redirect(res, notice('/', 'في بث شغال بالفعل — وقفه الأول', 'err'));
    const wanted = String(fields.action || '');
    const computed = scheduler.modeFor(store.getSettings(), store.getAuth(), store.listDestinations());
    const mode = (wanted === 'full' || wanted === 'direct') ? wanted : (computed === 'full' ? 'full' : 'direct');
    // في الوضع الكامل: نتأكد إن ربط يوتيوب شغال قبل أي حاجة.
    // من غير الفحص ده كان البث بيتعمل على فيسبوك الأول وبعدين يفشل على يوتيوب،
    // فيسيب فيديو لايف يتيم على الصفحة.
    if (mode === 'full') {
      try {
        await google.accessToken();
      } catch (e) {
        return redirect(res, notice('/', 'مش هينفع أبث على يوتيوب: ' +
          (logsafe.line(e.message, 160) || 'ربط القناة مش شغال') +
          ' — اربط القناة من الإعدادات، أو ابث بوضع direct بمفتاح البث', 'err'));
      }
    }
    try {
      await stream.start({
        sourceId: String(fields.source_id || ''),
        destinationId: String(fields.destination_id || ''),
        title: String(fields.title || '') || undefined,
        description: String(fields.description || '') || undefined,
        privacy: String(fields.privacy || '') || undefined,
        endAt: fields.end_at ? String(fields.end_at) : undefined,
        mode,
        thumbnail: store.getVideoThumb()
      });
      return redirect(res, notice('/', 'البث بدأ'));
    } catch (e) {
      return redirect(res, notice('/', e.message, 'err'));
    }
  }
  if (p === '/stop' && method === 'POST') {
    try {
      await stream.stop('اتوقف من اللوحة');
      return redirect(res, notice('/', 'البث اتوقف'));
    } catch (e) {
      try { await stream.stop('اتوقف من اللوحة'); } catch { /* ignore */ }
      return redirect(res, notice('/', 'البث اتوقف', 'err'));
    }
  }

  // --- المصادر
  if (p === '/sources/add' && method === 'POST') {
    const { fields } = await form(req);
    try {
      const v = await sourceurl.validateSourceUrl(String(fields.url || ''));
      if (!v.ok) throw new Error(v.reason || 'الرابط مش مقبول');
      const name = String(fields.name || '').trim() || 'مصدر';
      const kind = String(fields.kind || '') === 'file' ? 'file' : (String(fields.kind || '') === 'live' ? 'live' : require('./lib/sourceurl').kindOfUrl(v.url));
      store.addSource(name, v.url, kind);
      return redirect(res, notice('/source', 'المصدر «' + name + '» اتحفظ'));
    } catch (e) { return redirect(res, notice('/source', e.message, 'err')); }
  }
  if (p === '/sources/save' && method === 'POST') {
    const { fields } = await form(req);
    try {
      const v = await sourceurl.validateSourceUrl(String(fields.url || ''));
      if (!v.ok) throw new Error(v.reason || 'الرابط مش مقبول');
      store.updateSource(String(fields.id || ''), String(fields.name || '').trim(), v.url, String(fields.kind || '') || undefined);
      return redirect(res, notice('/source', 'المصدر اتحدّث'));
    } catch (e) { return redirect(res, notice('/source', e.message, 'err')); }
  }
  if (p === '/sources/delete' && method === 'POST') {
    const { fields } = await form(req);
    store.deleteSource(String(fields.id || ''));
    return redirect(res, notice('/source', 'المصدر اتشال'));
  }
  if ((p === '/source/test' || p === '/source/ytest') && method === 'POST') {
    const { fields } = await form(req);
    let url = String(fields.url || '').trim();
    if (!url && fields.source_id) {
      const s = store.getSource(String(fields.source_id));
      url = s ? s.url : '';
    }
    try {
      const v = await sourceurl.validateSourceUrl(url);
      if (!v.ok) return sendJson(res, 200, { ok: false, reason: v.reason });
      if (p === '/source/ytest' && ytsource.isSupportedSourceUrl(v.url)) {
        // بنشغّل ffmpeg فعليًا: الصوت اللي بيوصل بيتقاس بالسمع مش بوصف الصيغة
        const r = await ytsource.probe(v.url, { timeoutMs: 60000, ffmpegCheck: true, readSeconds: 3 });
        return sendJson(res, 200, ytsource.resultForUi(r));
      }
      const r = await probe.testSource(v.url, { timeoutMs: 40000 });
      return sendJson(res, 200, r);
    } catch (e) {
      return sendJson(res, 200, { ok: false, reason: logsafe.line(e.message, 200) });
    }
  }
  if (p === '/source/ytdiag' && method === 'POST') {
    try {
      const r = await ytsource.diagnose();
      return sendJson(res, 200, r);
    } catch (e) { return sendJson(res, 200, { ok: false, reason: e.message }); }
  }
  if (p === '/source/ytcookies' && method === 'GET') {
    return sendJson(res, 200, ytsource.cookieStatus());
  }
  if (p === '/source/ytcookies/check' && method === 'POST') {
    try {
      const r = await ytsource.checkCookies({ force: String((await form(req)).fields.force || '') === '1' });
      return sendJson(res, 200, Object.assign({ atLabel: new Date(r.at || Date.now()).toLocaleString('ar-EG', { hour12: false, timeZone: 'Africa/Cairo' }) }, r));
    } catch (e) {
      return sendJson(res, 200, { ok: false, code: 'error', message: logsafe.line(e.message, 160) });
    }
  }
  if (p === '/source/ytcookies/save' && method === 'POST') {
    const { fields } = await form(req, 2 * 1024 * 1024);
    try {
      const r = ytsource.saveCookies(String(fields.cookies || fields.text || ''));
      return redirect(res, notice('/source', r && r.ok === false ? (r.reason || r.error || 'الكوكيز مش مقبولة') : 'الكوكيز اتحفظت', r && r.ok === false ? 'err' : 'ok'));
    } catch (e) { return redirect(res, notice('/source', e.message, 'err')); }
  }
  if (p === '/source/ytcookies/clear' && method === 'POST') {
    try { ytsource.clearCookies(); } catch { /* ignore */ }
    return redirect(res, notice('/source', 'الكوكيز اتشالت'));
  }

  // --- الوجهات
  if (p === '/destinations/add' && method === 'POST') {
    const { fields } = await form(req);
    try {
      const platform = String(fields.platform || 'youtube') === 'facebook' ? 'facebook' : 'youtube';
      const d = store.addDestination({
        name: String(fields.name || '').trim() || (platform === 'facebook' ? 'فيسبوك' : 'يوتيوب'),
        platform,
        serverUrl: String(fields.server_url || '').trim(),
        key: String(fields.key || '').trim()
      });
      return redirect(res, notice('/channels', 'الوجهة اتضافت'));
    } catch (e) { return redirect(res, notice('/channels', e.message, 'err')); }
  }
  if (p === '/destinations/facebook' && method === 'POST') {
    try { store.addDestination({ name: 'فيسبوك', platform: 'facebook', serverUrl: '', key: '' }); } catch { /* ignore */ }
    return redirect(res, notice('/channels', 'فيسبوك اتضاف — حط المفتاح'));
  }
  if (p === '/destinations/delete' && method === 'POST') {
    const { fields } = await form(req);
    store.deleteDestination(String(fields.id || ''));
    return redirect(res, notice('/channels', 'الوجهة اتشالت'));
  }
  if (p === '/destinations/key' && method === 'POST') {
    const { fields } = await form(req);
    store.setDestinationKey(String(fields.id || ''), String(fields.key || '').trim());
    return redirect(res, notice('/channels', 'المفتاح اتحدّث'));
  }
  if (p === '/destinations/toggle' && method === 'POST') {
    const { fields } = await form(req);
    store.setDestinationEnabled(String(fields.id || ''), String(fields.enabled || '') === '1');
    return redirect(res, notice('/channels', 'الوجهة اتظبطت'));
  }

  // --- اللوجو والشريط
  if (p === '/overlay/save' && method === 'POST') {
    const { fields } = await form(req);
    const patch = {
      logoPosition: ['left', 'right', 'off'].includes(String(fields.logo_position)) ? String(fields.logo_position) : 'off',
      logoSize: ['small', 'medium', 'large'].includes(String(fields.logo_size)) ? String(fields.logo_size) : 'medium',
      tickerMode: ['off', 'scroll', 'fixed'].includes(String(fields.ticker_mode)) ? String(fields.ticker_mode) : 'off',
      tickerDirection: String(fields.ticker_direction) === 'rtl' ? 'rtl' : 'ltr'
    };
    // البانر كمان بيتحفظ من الفورم نفسه، عشان الاختيار يفضل حتى لو الجافاسكريبت واقف
    if (['on', 'off'].includes(String(fields.banner_mode))) patch.bannerMode = String(fields.banner_mode);
    if (['5', '10', '15', '20', '30'].includes(String(fields.banner_seconds))) patch.bannerSeconds = String(fields.banner_seconds);
    store.setSettings(patch);
    return redirect(res, notice('/overlay', 'الشكل اتحفظ'));
  }
  if (p === '/overlay/logo' && method === 'POST') {
    const { fields, files } = await form(req);
    try {
      if (fields.clear_logo) {
        store.clearLogo();
        return redirect(res, notice('/overlay', 'اللوجو اتشال'));
      }
      const file = files.logo;
      if (!file || !file.data) throw new Error('اختار صورة الأول');
      const check = imagecheck.validateImage(file.data, {});
      if (!check.ok) throw new Error(check.reason);
      store.saveLogo(file.data, check.type);
      return redirect(res, notice('/overlay', 'اللوجو اتحفظ'));
    } catch (e) { return redirect(res, notice('/overlay', e.message, 'err')); }
  }
  if (p === '/overlay/banner' && method === 'POST') {
    const { fields, files } = await form(req);
    const slot = String(fields.slot || 'A') === 'B' ? 'B' : 'A';
    try {
      if (fields.clear_banner) {
        store.clearBanner(slot);
        return redirect(res, notice('/overlay', 'الصورة اتشالت'));
      }
      const file = files.banner;
      if (!file || !file.data) throw new Error('اختار صورة الأول');
      const check = imagecheck.validateImage(file.data, {});
      if (!check.ok) throw new Error(check.reason);
      store.saveBanner(slot, file.data, check.type);
      return redirect(res, notice('/overlay', 'الصورة اتحفظت'));
    } catch (e) { return redirect(res, notice('/overlay', e.message, 'err')); }
  }
  if (p === '/overlay/items/add' && method === 'POST') {
    const { fields } = await form(req);
    try { store.addTickerItem(String(fields.text || '')); return redirect(res, notice('/overlay', 'الخبر اتضاف')); }
    catch (e) { return redirect(res, notice('/overlay', e.message, 'err')); }
  }
  if (p === '/overlay/items/save' && method === 'POST') {
    const { fields } = await form(req);
    try { store.updateTickerItem(String(fields.id || ''), String(fields.text || '')); return redirect(res, notice('/overlay', 'الخبر اتحدّث')); }
    catch (e) { return redirect(res, notice('/overlay', e.message, 'err')); }
  }
  if (p === '/overlay/items/delete' && method === 'POST') {
    const { fields } = await form(req);
    store.deleteTickerItem(String(fields.id || ''));
    return redirect(res, notice('/overlay', 'الخبر اتشال'));
  }
  if (p === '/overlay/set' && method === 'POST') {
    // الاختيارات (اللوجو، حجمه، الشريط، اتجاهه) بتيجي هنا لحظة التغيير
    const { fields } = await form(req);
    const field = String(fields.field || '');
    const value = String(fields.value || '');
    const spec = {
      logo_position: { key: 'logoPosition', values: ['left', 'right', 'off'] },
      logo_size: { key: 'logoSize', values: ['small', 'medium', 'large'] },
      ticker_mode: { key: 'tickerMode', values: ['off', 'scroll', 'fixed'] },
      ticker_direction: { key: 'tickerDirection', values: ['ltr', 'rtl'] },
      banner_mode: { key: 'bannerMode', values: ['on', 'off'] },
      banner_seconds: { key: 'bannerSeconds', values: ['5', '10', '15', '20', '30'] }
    }[field];
    if (!spec) return sendJson(res, 200, { ok: false, error: 'خيار مش معروف: ' + logsafe.line(field, 40) });
    if (!spec.values.includes(value)) return sendJson(res, 200, { ok: false, error: 'قيمة مش مقبولة' });
    store.setSettings({ [spec.key]: value });
    return sendJson(res, 200, { ok: true, field, value });
  }

  // --- الإعدادات
  if (p === '/settings' && method === 'POST') {
    const { fields } = await form(req);
    const patch = {};
    if (fields.channel_name !== undefined) patch.channelName = String(fields.channel_name || '');
    if (fields.google_client_id !== undefined) patch.googleClientId = String(fields.google_client_id || '').trim();
    if (fields.google_client_secret) patch.googleClientSecret = String(fields.google_client_secret || '').trim();
    if (fields.clear_client_secret) patch.googleClientSecret = '';
    if (fields.clear_stream_key) patch.streamKey = '';
    const max = Number(fields.reconnect_max);
    const interval = Number(fields.reconnect_interval);
    if (String(fields.reconnect_max ?? '').trim() && Number.isInteger(max)) patch.reconnectMax = Math.max(0, Math.min(10, max));
    if (String(fields.reconnect_interval ?? '').trim() && Number.isInteger(interval)) patch.reconnectIntervalSec = Math.max(3, Math.min(300, interval));
    const goneSec = Number(fields.source_gone);
    if (String(fields.source_gone ?? '').trim() && Number.isInteger(goneSec)) patch.sourceGoneSec = Math.max(30, Math.min(1800, goneSec));
    store.setSettings(patch);
    return redirect(res, notice('/settings', 'الإعدادات اتحفظت'));
  }
  if (p === '/settings/fallback' && method === 'POST') {
    const { fields, files } = await form(req);
    try {
      const enabled = String(fields.fallback_enabled || '') === '1';
      if (files.fallback && files.fallback.data) {
        const check = imagecheck.validateImage(files.fallback.data, {});
        if (!check.ok) throw new Error(check.reason);
        const name = 'fallback-' + Date.now() + (check.type === 'image/png' ? '.png' : '.jpg');
        fs.mkdirSync(overlayDir(), { recursive: true });
        fs.writeFileSync(path.join(overlayDir(), name), files.fallback.data);
        store.setSettings({ fallbackImage: name, fallbackEnabled: enabled });
      } else {
        // المتصفح مبيبعتش الخانة خالص لو اتشالت، فبنحفظ الحالة اللي وصلت
        store.setSettings({ fallbackEnabled: enabled });
      }
      return redirect(res, notice('/standby', 'شاشة الانتظار اتظبطت'));
    } catch (e) { return redirect(res, notice('/standby', e.message, 'err')); }
  }
  if (p === '/settings/fallback-clear' && method === 'POST') {
    store.setSettings({ fallbackImage: '' });
    return redirect(res, notice('/overlay', 'صورة الانتظار اتشالت'));
  }
  if (p === '/settings/restore' && method === 'POST') {
    const { fields } = await form(req, 8 * 1024 * 1024);
    try {
      const text = String(fields.backup || '');
      if (!text) throw new Error('الصق نسخة الاحتياطي الأول');
      store.importState(text);
      return redirect(res, notice('/settings', 'النسخة اترجعت'));
    } catch (e) { return redirect(res, notice('/settings', e.message, 'err')); }
  }

  // --- نسخة احتياطية من غير أسرار
  if (p === '/settings/backup.json' && method === 'GET') {
    return sendJson(res, 200, publicBackup());
  }

  // --- تيليجرام
  if (p === '/settings/facebook' && method === 'POST') {
    const { fields } = await form(req);
    const raw = String(fields.facebook_token || '').trim();
    if (!raw) return redirect(res, notice('/settings', 'الصق التوكن الأول', 'err'));
    // مفيش حفظ قبل ما فيسبوك يقبله — السر اللي بياخد أي حاجة أسوأ من مفيش خانة
    let verdict;
    try {
      verdict = await require('./lib/facebook').checkToken(raw);
    } catch (e) {
      verdict = { ok: false, message: logsafe.line(e.message, 200) };
    }
    if (!verdict.ok) {
      return redirect(res, notice('/settings', 'التوكن مش مقبول: ' + (verdict.message || 'فيسبوك رفضه'), 'err'));
    }
    store.setSettings({ facebookToken: raw });
    return redirect(res, notice('/settings', 'توكن فيسبوك اتحفظ — ' + (verdict.message || 'شغال')));
  }
  if (p === '/settings/facebook/clear' && method === 'POST') {
    store.setSettings({ facebookToken: '' });
    return redirect(res, notice('/settings', 'توكن فيسبوك اتشال'));
  }
  if (p === '/settings/facebook/check' && method === 'POST') {
    try {
      const r = await require('./lib/facebook').checkToken(store.getSettings().facebookToken);
      return sendJson(res, 200, Object.assign({ atLabel: new Date().toLocaleString('ar-EG', { hour12: false, timeZone: 'Africa/Cairo' }) }, r));
    } catch (e) {
      return sendJson(res, 200, { ok: false, code: 'error', message: logsafe.line(e.message, 160) });
    }
  }
  if (p === '/settings/telegram' && method === 'GET') {
    return sendJson(res, 200, notifycfg.status());
  }
  if (p === '/settings/telegram/save' && method === 'POST') {
    const { fields } = await form(req);
    try {
      const token = String(fields.token || '').trim();
      const chat = String(fields.chat || '').trim();
      // توكن + شات مكتوبين: بنحفظهم زي ما هم. من غير شات: بنجيب الشات لوحده من آخر رسالة للبوت.
      const r = chat ? notifycfg.save(token || notifycfg.tokenOnly(), chat) : await notifycfg.saveAndDetect(token);
      if (r && r.ok === false) return redirect(res, notice('/settings', r.error || 'مش قادر أتأكد', 'err'));
      const hint = r && r.detected === false && r.hint ? ' — ' + r.hint : '';
      return redirect(res, notice('/settings', 'تيليجرام اتظبط' + hint));
    } catch (e) { return redirect(res, notice('/settings', e.message, 'err')); }
  }
  if (p === '/settings/telegram/test' && method === 'POST') {
    try {
      const r = await notify.sendTest();
      if (r && r.ok === false) return redirect(res, notice('/settings', r.error || 'مش قادر أبعت', 'err'));
      return redirect(res, notice('/settings', 'رسالة تجربة اتبعتت'));
    } catch (e) { return redirect(res, notice('/settings', e.message, 'err')); }
  }
  if (p === '/settings/telegram/clear' && method === 'POST') {
    notifycfg.clear();
    return redirect(res, notice('/settings', 'تيليجرام اتشال'));
  }

  // --- الجدولة
  if (p === '/schedules/add' && method === 'POST') {
    const { fields } = await form(req);
    try {
      store.addSchedule({
        startAt: String(fields.start_at || ''),
        endAt: String(fields.end_at || ''),
        sourceId: String(fields.source_id || ''),
        destinationId: String(fields.destination_id || ''),
        title: String(fields.title || '')
      });
      return redirect(res, notice('/schedule', 'الموعد اتضاف'));
    } catch (e) { return redirect(res, notice('/schedule', e.message, 'err')); }
  }
  if (p === '/schedules/delete' && method === 'POST') {
    const { fields } = await form(req);
    store.deleteSchedule(String(fields.id || ''));
    return redirect(res, notice('/schedule', 'الموعد اتشال'));
  }

  // --- المستخدمين
  if (p === '/users/add' && method === 'POST') {
    const { fields } = await form(req);
    try {
      store.addUser(String(fields.name || '').trim(), String(fields.password || ''), String(fields.role || 'viewer'));
      return redirect(res, notice('/settings', 'المستخدم اتضاف'));
    } catch (e) { return redirect(res, notice('/settings', e.message, 'err')); }
  }
  if (p === '/users/delete' && method === 'POST') {
    const { fields } = await form(req);
    store.deleteUser(String(fields.id || ''));
    return redirect(res, notice('/settings', 'المستخدم اتشال'));
  }

  // --- فيديو يوتيوب
  if (p === '/video/thumb.png' && method === 'GET') {
    const thumb = store.getVideoThumb();
    if (!thumb || !thumb.data) return send(res, 404, 'not found');
    return send(res, 200, thumb.data, { 'Content-Type': thumb.type || 'image/png', 'Cache-Control': 'no-store' });
  }
  if (p === '/video/save' && method === 'POST') {
    const { fields, files } = await form(req);
    const thumbProblem = await saveThumbFromForm(fields, files);
    if (thumbProblem) return redirect(res, notice('/', 'الصورة: ' + thumbProblem, 'warn'));
    store.saveVideoMeta({ title: fields.title, description: fields.description, privacy: fields.privacy });
    return redirect(res, notice('/', 'بيانات الفيديو اتحفظت'));
  }
  if (p === '/video/apply' && method === 'POST') {
    const { fields } = await form(req);
    if (typeof fields.title !== 'string' || !fields.title.trim() || typeof fields.description !== 'string' ||
        !['private', 'unlisted', 'public'].includes(fields.privacy)) {
      return sendJson(res, 400, { ok: false, reason: 'لازم تبعت العنوان والوصف واختيار الخصوصية.' });
    }
    const live = stream.snapshot();
    const stillLive = () => {
      const current = stream.snapshot();
      return current.status === 'live' && current.mode === 'full' && current.broadcastId === live.broadcastId;
    };
    if (!live.broadcastId || !stillLive()) {
      return sendJson(res, 409, { ok: false, reason: 'مفيش بث يوتيوب شغال بالوضع الكامل دلوقتي.' });
    }
    try {
      await google.updateVideo(live.broadcastId, {
        title: fields.title, description: fields.description, privacy: fields.privacy, stillLive
      });
      // الصورة المصغرة كمان: لو محفوظة، بنرفعها على البث الشغال بدل ما نستنى رفعها من الصفحة
      const thumbOk = await stream.ensureThumb(true).catch(() => false);
      return sendJson(res, 200, { ok: true, thumb: thumbOk ? 'ok' : (store.getVideoThumb() ? 'failed' : 'none') });
    } catch (e) {
      return sendJson(res, 200, { ok: false, reason: logsafe.line(e.message, 160) || 'تعذّر تطبيق البيانات على البث.' });
    }
  }
  if (p === '/video/check' && (method === 'POST' || method === 'GET')) {
    try {
      const channel = await google.channelStatus();
      if (!channel.id) return sendJson(res, 200, { ok: false, reason: 'مفيش قناة يوتيوب متاحة للحساب المربوط.' });
      const scopes = await google.grantedScopes();
      const canWrite = ['youtube', 'youtube.force-ssl', 'youtubepartner'].some(scope =>
        scopes.includes('https://www.googleapis.com/auth/' + scope));
      return sendJson(res, 200, { ok: true, channel: { title: channel.title }, canWrite });
    } catch (e) {
      return sendJson(res, 200, { ok: false, reason: logsafe.line(e.message, 160) || 'مش قادر أتأكد من ربط يوتيوب.' });
    }
  }

  // --- جوجل
  if (p === '/auth/google/token' && method === 'POST') {
    // التوكن بيتجاب عند الطلب بس — مش بيتحط في الصفحة
    const a = store.getAuth();
    if (!a || !a.refreshToken || a.fromEnv) return sendJson(res, 200, { ok: false, reason: 'مفيش توكن محفوظ في اللوحة' });
    return sendJson(res, 200, { ok: true, token: a.refreshToken });
  }
  if (p === '/auth/google' && method === 'GET') {
    try { return redirect(res, google.authUrl(redirectUri(req))); }
    catch (e) { return redirect(res, notice('/settings', e.message, 'err')); }
  }
  if (p === '/auth/google/callback' && method === 'GET') {
    try {
      // جوجل بيرجع error بدل code لما المستخدم يرفض أو الإعدادات غلط
      const gErr = String(q.get('error') || '').trim();
      if (gErr) {
        const desc = String(q.get('error_description') || gErr).trim();
        throw new Error('جوجل رفض الربط: ' + desc);
      }
      const code = String(q.get('code') || '');
      if (!code) throw new Error('جوجل رجع من غير كود الربط — اضغط «اربط قناة يوتيوب» وجرب تاني');
      const tokens = await google.exchangeCode(code, redirectUri(req));
      const chk = google.checkTokens(tokens);
      if (!chk.ok) throw new Error(chk.reason);
      // بنسأل جوجل على اسم القناة بنفس التوكن: كده «اتوصل» معناها اتأكدنا فعلاً، مش مجرد redirect
      google.forgetToken();
      store.setAuth(tokens);
      let title = null;
      try {
        title = await google.getChannel();
      } catch (e) {
        return redirect(res, notice('/settings', 'التوكن اتحفظ، بس مش قادر أقرا القناة: ' +
          (logsafe.line(e.message, 140) || 'خطأ غير معروف'), 'err'));
      }
      store.setAuth(Object.assign({}, tokens, { channelTitle: title || null }));
      if (!title) {
        return redirect(res, notice('/settings', 'التوكن اتحفظ، بس الحساب اللي وافقت عليه مفيهوش قناة يوتيوب — اختار الحساب الصح', 'err'));
      }
      return redirect(res, notice('/settings', 'يوتيوب اتوصل — القناة: ' + title));
    } catch (e) {
      return redirect(res, notice('/settings', logsafe.line(e.message, 220) || 'الربط فشل', 'err'));
    }
  }

  return sendHtml(res, 404, html.messagePage('مش موجود', 'الصفحة دي مش موجودة.'));
}

// نسخة احتياطية من غير أسرار: مفاتيح البث وكلام جوجل السري بيتشالوا.
function ffmpegCaps() {
  try { return require('./lib/ffmpeg').capabilities(); } catch { return { version: null, readrate: false, initialBurst: false }; }
}

function publicBackup() {
  const raw = JSON.parse(store.exportState());
  const scrubDest = (list) => (list || []).map((d) => Object.assign({}, d, {
    key: d.key ? '••••' + String(d.key).slice(-4) : '',
    hasKey: !!d.key
  }));
  if (raw.destinations) raw.destinations = scrubDest(raw.destinations);
  if (raw.settings) {
    const s = Object.assign({}, raw.settings);
    delete s.googleClientSecret;
    delete s.streamKey;
    raw.settings = s;
  }
  if (raw.auth) {
    const a = store.getAuthState();
    raw.auth = {
      connected: a.connected,
      channelTitle: a.channelTitle || null,
      connectedAt: a.connectedAt || null,
      expiredAt: a.expiredAt || null,
      expiredReason: a.expiredReason || null
    };
  }
  raw._exportedAt = nowIso();
  raw._secrets = 'excluded';
  return raw;
}

function overlayDir() {
  const overlay = require('./lib/overlay');
  return overlay.dataDir();
}

function redirectUri(req) {
  const proto = isSecure(req) ? 'https' : 'http';
  return proto + '://' + (req.headers.host || 'localhost') + '/auth/google/callback';
}

// ------------------------------------------------------------------ التشغيل

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    try {
      console.error('route failed: ' + logsafe.line(e && e.message, 200));
      if (!res.headersSent) sendHtml(res, 500, html.messagePage('خطأ', 'حصل خطأ غير متوقع. جرّب تاني.'));
      else res.end();
    } catch { /* ignore */ }
  });
});

server.listen(PORT, () => {
  console.log('اللوحة شغالة على المنفذ ' + PORT + ' · بناء ' + buildinfo.line());
  try { scheduler.start(); } catch (e) { console.log('الجدولة مش اشتغلت: ' + e.message); }
  setTimeout(() => {
    stream.resumeOnBoot().catch((e) => console.log('الاستكمال مش اشتغل: ' + (e && e.message)));
  }, 8000);
});

// أي خطأ غير متوقع بيتسجل ومش بيوقّع اللوحة — قبل كده كان ممكن اللوحة تعيد التشغيل وتضيّع الجلسات
process.on('uncaughtException', (e) => {
  try { console.error('[panel] خطأ غير متوقع: ' + (e && e.stack ? e.stack : e)); } catch { /* ignore */ }
});
process.on('unhandledRejection', (e) => {
  try { console.error('[panel] رفض غير معالج: ' + (e && e.message ? e.message : e)); } catch { /* ignore */ }
});

process.on('SIGTERM', () => {
  try { stream.pauseForRestart(); } catch { /* ignore */ }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000);
});
