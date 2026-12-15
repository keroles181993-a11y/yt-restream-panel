'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const store = require('./lib/store');
const google = require('./lib/google');
const stream = require('./lib/stream');
const overlay = require('./lib/overlay');
const preview = require('./lib/preview');
const ticker = require('./lib/ticker');
const security = require('./lib/security');
const logsafe = require('./lib/logsafe');
const probe = require('./lib/probe');
const scheduler = require('./lib/scheduler');
const { validateSourceUrl } = require('./lib/sourceurl');
const { validateImage } = require('./lib/imagecheck');
const { panelPage, statsPage, channelsPage, settingsPage, overlayPage, loginPage, messagePage } = require('./lib/html');

const PANEL_PAGES = new Map([['/', panelPage], ['/stats', statsPage], ['/channels', channelsPage], ['/settings', settingsPage], ['/overlay', overlayPage]]);
const { readForm } = require('./lib/multipart');
const { parseCairoDateTime, nowHHMM } = require('./lib/time');

// Wispbyte / Pterodactyl بيدّي البورت في SERVER_PORT، وRailway في PORT
const PORT = Number(process.env.SERVER_PORT || process.env.PORT || 8080);
const PUBLIC_URL = String(process.env.PUBLIC_URL || '').replace(/\/+$/, '');
const PANEL_PASSWORD = String(process.env.PANEL_PASSWORD || '');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');

// اللوحة محتاجة تسجيل دخول دايمًا: مفيش أي متغير ولا مسار بيفتح اللوحة من جلسة.
// كلمة السر المؤقتة بتتكتب في ملف بصلاحية 600، ومش بتتطبع في اللوج أبدًا.
const TMP_PASSWORD = crypto.randomBytes(6).toString('hex');
const PASSWORD = PANEL_PASSWORD || TMP_PASSWORD;

const SESSION_SECRET = crypto.createHash('sha256')
  .update('panel-session:' + PASSWORD + ':' + String(process.env.SESSION_SECRET || '')).digest();
const CSRF_SECRET = crypto.createHash('sha256')
  .update('panel-csrf:' + PASSWORD + ':' + String(process.env.SESSION_SECRET || '')).digest().toString('hex');

const SESSION_HOURS = Number(process.env.SESSION_TTL_HOURS || 24 * 7);
const SESSION_IDLE_HOURS = Number(process.env.SESSION_IDLE_HOURS || 24);
const SESSION_POLICY = security.sessionPolicy({
  absoluteTtlMs: Math.max(0.001, SESSION_HOURS) * security.HOUR,
  idleTtlMs: Math.max(1, SESSION_IDLE_HOURS) * security.HOUR
});
const ALLOWED_ORIGINS = String(process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
const SOURCE_ALLOW_PRIVATE = ['1', 'true', 'on'].includes(String(process.env.SOURCE_ALLOW_PRIVATE || '').toLowerCase());
const SOURCE_ALLOWED_HOSTS = String(process.env.SOURCE_ALLOWED_HOSTS || '');

const loginLimiter = security.createRateLimiter({
  max: Number(process.env.LOGIN_MAX_ATTEMPTS || 5),
  windowMs: 10 * security.MINUTE,
  blockMs: Number(process.env.LOGIN_BLOCK_MINUTES || 15) * security.MINUTE
});
const actionLimiter = security.createRateLimiter({
  max: Number(process.env.ACTION_MAX_ATTEMPTS || 120),
  windowMs: 5 * security.MINUTE,
  blockMs: 5 * security.MINUTE
});

if (!PANEL_PASSWORD) {
  // بنكتبها في ملف محمي بدل اللوج: اللوج بيتقرا من ناس كتير ومينفعش فيه كلمة سر
  const file = path.join(DATA_DIR, 'panel-password.txt');
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(file, TMP_PASSWORD + '\n', { mode: 0o600 });
    fs.chmodSync(file, 0o600);
    console.log('[panel] PANEL_PASSWORD مش متظبط. كلمة سر مؤقتة اتحفظت في ' + file + ' (اقراها من السيرفر، وشيل الملف بعد أول دخول)');
  } catch (e) {
    console.log('[panel] PANEL_PASSWORD مش متظبط ومش قادر أكتب ملف كلمة السر: ' + logsafe.line(e.message, 160));
  }
}

function parseCookies(req) {
  const out = {};
  const raw = String(req.headers.cookie || '');
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) {
      try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* ignore */ }
    }
  }
  return out;
}

function signSession(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return body + '.' + mac;
}

// الجلسة بتتحقق من التوقيع ومن الصلاحية الحقيقية (مدة مطلقة + مدة خمول)
function readSession(req) {
  const raw = parseCookies(req).sess;
  if (!raw || raw.indexOf('.') < 0) return null;
  const i = raw.lastIndexOf('.');
  const body = raw.slice(0, i);
  const mac = raw.slice(i + 1);
  const expect = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  if (!security.timingSafeEqualStrings(mac, expect)) return null;
  let p;
  try { p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { return null; }
  if (!p || !p.r || !p.sid) return null;
  if (!security.sessionIsValid(p, SESSION_POLICY, Date.now())) return null;
  // حساب اتشال من اللوحة = الجلسة بتاعته بتبطل
  if (p.uid) {
    const still = store.listUsers().some((u) => u.id === p.uid);
    if (!still) return null;
  }
  return p;
}

function cookieOpts(req, maxAgeSeconds) {
  return {
    httpOnly: true,
    sameSite: 'Lax',
    secure: security.requestIsSecure(req, process.env),
    path: '/',
    maxAgeSeconds
  };
}

function setCookie(res, req, name, value, maxAgeSeconds) {
  res.setHeader('set-cookie', security.serializeCookie(name, encodeURIComponent(value), cookieOpts(req, maxAgeSeconds)));
}

function appendCookie(res, req, name, value, maxAgeSeconds) {
  const line = security.serializeCookie(name, encodeURIComponent(value), cookieOpts(req, maxAgeSeconds));
  const prev = res.getHeader('set-cookie');
  const list = Array.isArray(prev) ? prev.slice() : prev ? [String(prev)] : [];
  list.push(line);
  res.setHeader('set-cookie', list);
}

function issueSession(res, req, payload) {
  const now = Date.now();
  const full = Object.assign({}, payload, { sid: security.newSessionId(), iat: now, seen: now });
  setCookie(res, req, 'sess', signSession(full), Math.floor(SESSION_POLICY.absoluteTtlMs / 1000));
  return full;
}

function refreshSession(res, req, sess) {
  const now = Date.now();
  if (now - Number(sess.seen || 0) < 5 * security.MINUTE) return sess;
  const next = Object.assign({}, sess, { seen: now });
  setCookie(res, req, 'sess', signSession(next), Math.floor((security.sessionExpiresAt(next, SESSION_POLICY) - now) / 1000));
  return next;
}

// توكن CSRF مربوط بكوكي عشوائي، فبيشتغل قبل الدخول وبعده
function csrfBinding(req, res) {
  const cookies = parseCookies(req);
  let id = cookies.csrfid;
  if (!id || id.length < 16) {
    id = crypto.randomBytes(16).toString('hex');
    appendCookie(res, req, 'csrfid', id, 7 * 24 * 60 * 60);
  }
  return id;
}

function csrfTokenFor(req, res) {
  return security.csrfToken(CSRF_SECRET, csrfBinding(req, res));
}

function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || String(req.socket && req.socket.remoteAddress || 'unknown');
}

function redirectUri(req) {
  if (process.env.REDIRECT_URI) return process.env.REDIRECT_URI;
  if (PUBLIC_URL) return PUBLIC_URL + '/auth/google/callback';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = req.headers['x-forwarded-proto'] || 'https';
  return proto + '://' + host + '/auth/google/callback';
}

function send(res, statusCode, body, type) {
  res.writeHead(statusCode, {
    'content-type': type || 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'same-origin',
    'x-frame-options': 'DENY'
  });
  res.end(body);
}

function redirect(res, location) {
  res.writeHead(303, { location, 'cache-control': 'no-store' });
  res.end();
}

function jsonOut(res, obj, statusCode) {
  const body = JSON.stringify(obj);
  res.writeHead(statusCode || 200, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  });
  res.end(body);
}

function wantsJson(fields) {
  return !!(fields && fields._json);
}

function maskSecret(v) {
  const t = String(v || '');
  if (!t) return '';
  if (t.length <= 4) return '••••';
  return '••••' + t.slice(-4);
}

function refreshSkipped() {
  try {
    const items = store.listTickerItems().slice(0, 20);
    const bad = [];
    for (const it of items) {
      const v = ticker.validateItem(it.text);
      if (!v.ok) bad.push({ text: it.text, reason: v.error });
    }
    store.setTickerSkipped(bad);
    return bad;
  } catch {
    return store.getTickerSkipped();
  }
}

function renderPanel(pathname, data) {
  const fn = PANEL_PAGES.get(pathname);
  return fn ? fn(data) : null;
}

function resolveMode(settings, auth, destinations) {
  const hasGoogleCreds = !!(settings.googleClientId && settings.googleClientSecret);
  const hasDests = Array.isArray(destinations) ? destinations.length > 0 : false;
  if (hasGoogleCreds && auth && hasDests) return 'full';
  if (hasDests) return 'direct';
  if (hasGoogleCreds) return 'oauth-needed';
  return 'none';
}

// حقن توكن CSRF في كل فورم + في fetch، من مكان واحد، عشان مفيش صفحة تنساه
function withCsrf(html, token) {
  const meta = '<meta name="csrf-token" content="' + token + '">';
  const patch = `<script>(function(){var m=document.querySelector('meta[name="csrf-token"]');if(!m)return;var t=m.getAttribute('content');var f=window.fetch;window.fetch=function(u,o){o=o||{};var meth=String(o.method||'GET').toUpperCase();if(meth!=='GET'&&meth!=='HEAD'){var h=o.headers;if(typeof Headers!=='undefined'&&h instanceof Headers){h.set('x-csrf-token',t);}else{o.headers=Object.assign({},h||{},{'x-csrf-token':t});}}return f.call(this,u,o);};})();</script>`;
  return String(html)
    .replace(/<form\b[^>]*>/g, (m) => m + '<input type="hidden" name="_csrf" value="' + token + '">')
    .replace('</head>', meta + patch + '</head>');
}

function page(res, html) {
  return send(res, 200, html);
}

// بوابة كل طلب POST: فحص الأصل، وبعدها التوكن
async function readPost(req, res, options) {
  const opts = options || {};
  const origin = security.checkRequestOrigin(req, { allowedOrigins: ALLOWED_ORIGINS });
  if (!origin.ok) {
    send(res, 403, messagePage('الطلب مرفوض', 'الطلب ده جاي من مصدر مش معروف. حدّث الصفحة وجرّب تاني.'));
    return null;
  }
  const ip = clientIp(req);
  const limit = actionLimiter.attempt('post:' + ip);
  if (!limit.allowed) {
    send(res, 429, messagePage('طلبات كتير', 'فيه طلبات كتير في وقت قصير. استنى دقيقة وجرّب تاني.'));
    return null;
  }
  let form;
  try {
    form = await readForm(req, { limit: opts.limit });
  } catch (e) {
    if (e && e.code === 'too_large') {
      send(res, 413, messagePage('الملف كبير', e.message));
      return null;
    }
    send(res, 400, messagePage('الطلب مش مفهوم', logsafe.line(e && e.message ? e.message : e, 200)));
    return null;
  }
  const token = (form.fields && (form.fields._csrf || form.fields.csrf)) || String(req.headers['x-csrf-token'] || '');
  const binding = parseCookies(req).csrfid || '';
  if (!security.verifyCsrf(CSRF_SECRET, binding, token)) {
    send(res, 403, messagePage('التوكن الأمني مش صحيح', 'حدّث الصفحة وجرّب تاني، أو سجّل الدخول من جديد.'));
    return null;
  }
  return form;
}

function resourceInfo() {
  const mem = process.memoryUsage();
  return {
    uptimeSec: Math.round(process.uptime()),
    rssMb: Math.round(mem.rss / (1024 * 1024)),
    heapMb: Math.round(mem.heapUsed / (1024 * 1024)),
    load1: Math.round((os.loadavg()[0] || 0) * 100) / 100,
    cpus: os.cpus().length,
    freeMemMb: Math.round(os.freemem() / (1024 * 1024))
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  const method = req.method || 'GET';

  try {
    if (p === '/healthz') {
      const snap = stream.snapshot();
      return send(res, 200, JSON.stringify({
        ok: true,
        status: snap.status,
        uptimeSec: Math.round(process.uptime()),
        rssMb: resourceInfo().rssMb
      }), 'application/json; charset=utf-8');
    }

    if (p === '/assets/') return send(res, 404, 'not found', 'text/plain; charset=utf-8');
    if (p.startsWith('/assets/')) {
      const name = path.basename(p);
      const types = { '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
      const type = types[path.extname(name).toLowerCase()];
      if (!type) return send(res, 404, 'not found', 'text/plain; charset=utf-8');
      try {
        const buf = fs.readFileSync(path.join(__dirname, 'public', name));
        res.writeHead(200, { 'content-type': type, 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' });
        return res.end(buf);
      } catch {
        return send(res, 404, 'not found', 'text/plain; charset=utf-8');
      }
    }

    if (p === '/overlay/logo.png') {
      const file = overlay.logoPathFor(store.getSettings());
      try {
        const buf = fs.readFileSync(file);
        res.writeHead(200, { 'content-type': file.endsWith('.png') ? 'image/png' : file.endsWith('.webp') ? 'image/webp' : 'image/jpeg', 'cache-control': 'no-store' });
        return res.end(buf);
      } catch {
        return send(res, 404, 'not found', 'text/plain; charset=utf-8');
      }
    }

    if (p === '/login') {
      if (method === 'POST') {
        const ip = clientIp(req);
        const gate = loginLimiter.attempt('login:' + ip);
        if (!gate.allowed) {
          const mins = Math.max(1, Math.ceil(gate.retryAfterMs / 60000));
          console.log('[panel] محاولة دخول مرفوضة (تجاوز الحد) من ' + ip);
          return send(res, 429, withCsrf(loginPage('محاولات كتير. استنى ' + mins + ' دقيقة وجرّب تاني.'), csrfTokenFor(req, res)));
        }
        const form = await readPost(req, res, { limit: 64 * 1024 });
        if (!form) return;
        const name = String(form.fields.name || '').trim();
        const password = String(form.fields.password || '');
        let who = null;
        if (!name && security.timingSafeEqualStrings(password, PASSWORD)) {
          who = { n: 'المالك', r: 'full', uid: null };
        } else if (name) {
          const u = store.verifyUser(name, password);
          if (u) who = { n: u.name, r: u.role, uid: u.id };
        }
        if (who) {
          loginLimiter.reset('login:' + ip);
          issueSession(res, req, who);
          return redirect(res, '/');
        }
        console.log('[panel] محاولة دخول فاشلة من ' + ip);
        return send(res, 401, withCsrf(loginPage('الاسم أو كلمة السر غلط'), csrfTokenFor(req, res)));
      }
      return send(res, 200, withCsrf(loginPage(null), csrfTokenFor(req, res)));
    }

    // كل صفحة وكل إجراء تحت بيرجّع للدخول لو مفيش جلسة سارية
    let sess = readSession(req);
    if (!sess) return redirect(res, '/login');
    sess = refreshSession(res, req, sess);
    const isFull = sess.r === 'full';
    const forbid = () => send(res, 403, messagePage('مش مسموح', 'الحساب ده صلاحيته بث فقط، ومش مسموح له بالتعديل هنا.'));
    const token = csrfTokenFor(req, res);

    if (p === '/logout' && method === 'POST') {
      const form = await readPost(req, res, { limit: 64 * 1024 });
      if (!form) return;
      res.setHeader('set-cookie', [
        security.clearCookie('sess', cookieOpts(req)),
        security.clearCookie('csrfid', cookieOpts(req))
      ]);
      return redirect(res, '/login');
    }

    if (p === '/auth/google') {
      if (!isFull) return forbid();
      const state = crypto.randomBytes(16).toString('hex');
      setCookie(res, req, 'ostate', state, 600);
      return redirect(res, google.authUrl(redirectUri(req), state));
    }

    if (p === '/auth/google/callback') {
      if (!isFull) return forbid();
      const oauthNotice = (text) => redirect(res, '/channels?notice=' + encodeURIComponent(text));
      const params = Object.fromEntries(url.searchParams);
      if (params.error) return oauthNotice('الإذن اتلغى. جوجل رجّع: ' + params.error);
      if (!params.code) return oauthNotice('مفيش كود من جوجل. دوس اربط قناة يوتيوب وحاول تاني.');
      const cookies = parseCookies(req);
      const expected = cookies.ostate || '';
      // الحالة إلزامية: من غيرها الطلب بيترفض
      if (!expected || !params.state || !security.timingSafeEqualStrings(String(params.state), expected)) {
        return oauthNotice('رابط الإذن قديم أو مش من نفس المتصفح. دوس «اربط قناة يوتيوب» من جديد.');
      }
      appendCookie(res, req, 'ostate', '', 0);
      try {
        const tok = await google.exchangeCode(params.code, redirectUri(req));
        if (!tok.refresh_token) {
          return oauthNotice('جوجل مدّاش refresh token. شيل إذن اللوحة من myaccount.google.com/permissions وبعدين اربط تاني.');
        }
        let channelTitle = null;
        try { channelTitle = await google.getChannel(); } catch { /* مش مشكلة */ }
        store.setAuth({ refreshToken: tok.refresh_token, channelTitle, at: new Date().toISOString() });
        return redirect(res, '/channels?ok=1');
      } catch (e) {
        return oauthNotice('الإذن فشل: ' + logsafe.line(e.message, 200));
      }
    }

    if (p === '/api/status') {
      const auth = store.getAuth();
      const snap = stream.snapshot();
      snap.auth = auth ? { connected: true, channelTitle: auth.channelTitle || null } : { connected: false };
      snap.resource = resourceInfo();
      return send(res, 200, JSON.stringify(snap), 'application/json; charset=utf-8');
    }

    if (p === '/api/health') {
      const snap = stream.snapshot();
      return jsonOut(res, {
        ok: true,
        stream: { status: snap.status, legs: snap.legs, progress: snap.progress },
        resource: resourceInfo(),
        disk: (() => { try { const st = fs.statfsSync ? fs.statfsSync(DATA_DIR) : null; return st ? { freeMb: Math.round(st.bfree * st.bsize / (1024 * 1024)) } : null; } catch { return null; } })()
      });
    }

    // اختبار المصدر قبل البث: رابط، صورة، صوت، دقة، ومعدل إطارات
    if (p === '/source/test' && method === 'POST') {
      const form = await readPost(req, res, { limit: 256 * 1024 });
      if (!form) return;
      const rawUrl = String(form.fields.url || '').trim();
      let target = rawUrl;
      if (!target && form.fields.source_id) {
        const src = store.getSource(String(form.fields.source_id));
        target = src ? src.url : '';
      }
      const check = await validateSourceUrl(target, { allowPrivate: SOURCE_ALLOW_PRIVATE, allowedHosts: SOURCE_ALLOWED_HOSTS });
      if (!check.ok) return jsonOut(res, { ok: false, reason: check.reason, code: check.code }, 200);
      const result = await probe.testSource(check.url, { timeoutMs: 25000 });
      return jsonOut(res, result, 200);
    }

    if (p === '/sources/add' && method === 'POST') {
      if (!isFull) return forbid();
      const form = await readPost(req, res, { limit: 256 * 1024 });
      if (!form) return;
      const name = String(form.fields.name || '').trim();
      const srcUrl = String(form.fields.url || '').trim();
      if (!name || !srcUrl) return redirect(res, '/?notice=' + encodeURIComponent('الاسم والرابط مطلوبين'));
      const check = await validateSourceUrl(srcUrl, { allowPrivate: SOURCE_ALLOW_PRIVATE, allowedHosts: SOURCE_ALLOWED_HOSTS });
      if (!check.ok) return redirect(res, '/?notice=' + encodeURIComponent('الرابط مرفوض: ' + check.reason));
      store.addSource(name, check.url);
      return redirect(res, '/');
    }

    if (p === '/sources/save' && method === 'POST') {
      if (!isFull) return forbid();
      const form = await readPost(req, res, { limit: 256 * 1024 });
      if (!form) return;
      const nextUrl = String(form.fields.url || '').trim();
      if (nextUrl) {
        const check = await validateSourceUrl(nextUrl, { allowPrivate: SOURCE_ALLOW_PRIVATE, allowedHosts: SOURCE_ALLOWED_HOSTS });
        if (!check.ok) return redirect(res, '/?notice=' + encodeURIComponent('الرابط مرفوض: ' + check.reason));
      }
      store.updateSource(String(form.fields.id || ''), form.fields.name, nextUrl ? String(form.fields.url).trim() : '');
      return redirect(res, '/');
    }

    if (p === '/sources/delete' && method === 'POST') {
      if (!isFull) return forbid();
      const form = await readPost(req, res, { limit: 64 * 1024 });
      if (!form) return;
      store.deleteSource(String(form.fields.id || ''));
      return redirect(res, '/');
    }

    if (p === '/settings' && method === 'POST') {
      if (!isFull) return forbid();
      const form = await readPost(req, res, { limit: 256 * 1024 });
      if (!form) return;
      const fields = form.fields;
      const patch = {};
      if (typeof fields.channel_name === 'string') patch.channelName = String(fields.channel_name).trim();
      if (typeof fields.google_client_id === 'string') patch.googleClientId = String(fields.google_client_id).trim();
      if (String(fields.stream_key || '').trim()) patch.streamKey = String(fields.stream_key).trim();
      if (String(fields.google_client_secret || '').trim()) patch.googleClientSecret = String(fields.google_client_secret).trim();
      if (fields.clear_stream_key) patch.streamKey = '';
      if (fields.clear_client_secret) patch.googleClientSecret = '';
      if (fields.reconnect_max !== undefined) patch.reconnectMax = Math.min(10, Math.max(0, Number(fields.reconnect_max) || 0));
      if (fields.reconnect_interval !== undefined) patch.reconnectIntervalSec = Math.min(300, Math.max(3, Number(fields.reconnect_interval) || 10));
      if (fields.auto_reconnect !== undefined) patch.autoReconnect = String(fields.auto_reconnect) === '1';
      store.setSettings(patch);
      return redirect(res, '/settings?saved=1');
    }

    if (p === '/settings/backup.json' && method === 'GET') {
      if (!isFull) return forbid();
      const body = store.exportState();
      res.writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': 'attachment; filename="panel-backup-' + new Date().toISOString().slice(0, 10) + '.json"',
        'cache-control': 'no-store'
      });
      return res.end(body);
    }

    if (p === '/settings/restore' && method === 'POST') {
      if (!isFull) return forbid();
      const form = await readPost(req, res, { limit: 8 * 1024 * 1024 });
      if (!form) return;
      const f = form.files.backup;
      if (!f || !f.data || !f.data.length) {
        return redirect(res, '/settings?notice=' + encodeURIComponent('اختار ملف النسخة الاحتياطية الأول'));
      }
      try {
        const out = store.importState(f.data.toString('utf8'));
        return redirect(res, '/settings?notice=' + encodeURIComponent('اتسترجع: ' + out.sources + ' مصدر، ' + out.destinations + ' وجهة، ' + out.users + ' مستخدم'));
      } catch (e) {
        return redirect(res, '/settings?notice=' + encodeURIComponent('الاسترجاع فشل: ' + e.message));
      }
    }

    if (p === '/overlay/save' && method === 'POST') {
      if (!isFull) return forbid();
      const form = await readPost(req, res, { limit: 256 * 1024 });
      if (!form) return;
      const fields = form.fields;
      const patch = {};
      if (typeof fields.logo_position === 'string') patch.logoPosition = ['left', 'right'].includes(fields.logo_position) ? fields.logo_position : 'off';
      if (typeof fields.logo_size === 'string') patch.logoSize = ['small', 'medium', 'large'].includes(fields.logo_size) ? fields.logo_size : 'medium';
      if (typeof fields.ticker_mode === 'string') patch.tickerMode = ['scroll', 'fixed'].includes(fields.ticker_mode) ? fields.ticker_mode : 'off';
      if (typeof fields.ticker_direction === 'string') patch.tickerDirection = fields.ticker_direction === 'rtl' ? 'rtl' : 'ltr';
      store.setSettings(patch);
      return redirect(res, '/overlay?saved=1');
    }

    if (p === '/overlay/set' && method === 'POST') {
      if (!isFull) return jsonOut(res, { ok: false, error: 'الحساب ده مش مسموح له بالتعديل' }, 403);
      const form = await readPost(req, res, { limit: 64 * 1024 });
      if (!form) return;
      const field = String(form.fields.field || '');
      const value = String(form.fields.value || '');
      const patch = {};
      if (field === 'logo_position') patch.logoPosition = ['left', 'right'].includes(value) ? value : 'off';
      else if (field === 'logo_size') patch.logoSize = ['small', 'medium', 'large'].includes(value) ? value : 'medium';
      else if (field === 'ticker_mode') patch.tickerMode = ['scroll', 'fixed'].includes(value) ? value : 'off';
      else if (field === 'ticker_direction') patch.tickerDirection = value === 'rtl' ? 'rtl' : 'ltr';
      else return jsonOut(res, { ok: false, error: 'إعداد مش معروف' }, 400);
      store.setSettings(patch);
      return jsonOut(res, { ok: true, v: Date.now().toString(36) });
    }

    if (p === '/overlay/logo' && method === 'POST') {
      if (!isFull) return forbid();
      const form = await readPost(req, res, { limit: 4 * 1024 * 1024 });
      if (!form) return;
      if (form.fields.clear_logo) {
        store.clearLogo();
        return redirect(res, '/overlay?saved=1');
      }
      const f = form.files.logo;
      if (!f || !f.data || !f.data.length) {
        return redirect(res, '/overlay?notice=' + encodeURIComponent('اختار صورة اللوجو الأول'));
      }
      // الفحص من محتوى الملف نفسه، مش من النوع اللي المتصفح بيقوله
      const check = validateImage(f.data, { maxBytes: 3 * 1024 * 1024 });
      if (!check.ok) {
        return redirect(res, '/overlay?notice=' + encodeURIComponent(check.reason));
      }
      try {
        store.saveLogo(f.data, check.type);
      } catch (e) {
        return redirect(res, '/overlay?notice=' + encodeURIComponent('مش قادر أحفظ اللوجو: ' + logsafe.line(e.message, 160)));
      }
      return redirect(res, '/overlay?saved=1');
    }

    if (p === '/overlay/items/add' && method === 'POST') {
      if (!isFull) return forbid();
      const form = await readPost(req, res, { limit: 256 * 1024 });
      if (!form) return;
      const fields = form.fields;
      const asJson = wantsJson(fields);
      let added = null;
      try {
        added = store.addTickerItem(fields.text);
      } catch (e) {
        if (asJson) return jsonOut(res, { ok: false, error: e.message }, 400);
        return redirect(res, '/overlay?notice=' + encodeURIComponent(e.message));
      }
      const skipped = refreshSkipped();
      const st = store.getSettings();
      if (st.tickerMode !== 'scroll' && st.tickerMode !== 'fixed') {
        store.setSettings({ tickerMode: 'scroll' });
      }
      if (asJson) {
        return jsonOut(res, {
          ok: true,
          item: { id: added.id, text: added.text },
          tickerMode: store.getSettings().tickerMode,
          skipped,
          v: Date.now().toString(36)
        });
      }
      return redirect(res, '/overlay?added=1#ticker_new');
    }

    if (p === '/overlay/items/save' && method === 'POST') {
      if (!isFull) return forbid();
      const form = await readPost(req, res, { limit: 256 * 1024 });
      if (!form) return;
      const asJson = wantsJson(form.fields);
      try {
        store.updateTickerItem(String(form.fields.id || ''), form.fields.text);
      } catch (e) {
        if (asJson) return jsonOut(res, { ok: false, error: e.message }, 400);
        return redirect(res, '/overlay?notice=' + encodeURIComponent(e.message));
      }
      const skipped = refreshSkipped();
      if (asJson) return jsonOut(res, { ok: true, skipped, v: Date.now().toString(36) });
      return redirect(res, '/overlay?saved=1#ticker');
    }

    if (p === '/overlay/items/delete' && method === 'POST') {
      if (!isFull) return forbid();
      const form = await readPost(req, res, { limit: 64 * 1024 });
      if (!form) return;
      const asJson = wantsJson(form.fields);
      store.deleteTickerItem(String(form.fields.id || ''));
      const skipped = refreshSkipped();
      if (asJson) return jsonOut(res, { ok: true, skipped, v: Date.now().toString(36) });
      return redirect(res, '/overlay?saved=1#ticker');
    }

    if (p === '/destinations/add' && method === 'POST') {
      if (!isFull) return forbid();
      const form = await readPost(req, res, { limit: 256 * 1024 });
      if (!form) return;
      try {
        store.addDestination({
          name: form.fields.name,
          platform: form.fields.platform,
          serverUrl: form.fields.server_url,
          key: form.fields.key
        });
        return redirect(res, '/channels?saved=1');
      } catch (e) {
        return redirect(res, '/channels?notice=' + encodeURIComponent(e.message));
      }
    }

    if (p === '/destinations/facebook' && method === 'POST') {
      if (!isFull) return forbid();
      const form = await readPost(req, res, { limit: 64 * 1024 });
      if (!form) return;
      try {
        store.addDestination({ name: 'فيسبوك', platform: 'facebook', serverUrl: '', key: '' });
      } catch (e) {
        return redirect(res, '/channels?notice=' + encodeURIComponent(e.message));
      }
      return redirect(res, '/channels?saved=1#channels');
    }

    if (p === '/destinations/toggle' && method === 'POST') {
      if (!isFull) return jsonOut(res, { ok: false, error: 'الحساب ده مش مسموح له بالتعديل' }, 403);
      const form = await readPost(req, res, { limit: 64 * 1024 });
      if (!form) return;
      const out = store.setDestinationEnabled(String(form.fields.id || ''), String(form.fields.enabled || '') === '1');
      if (!out) return jsonOut(res, { ok: false, error: 'الوجهة مش موجودة' }, 404);
      return jsonOut(res, { ok: true, enabled: out.enabled });
    }

    if (p === '/destinations/key' && method === 'POST') {
      if (!isFull) return jsonOut(res, { ok: false, error: 'الحساب ده مش مسموح له بالتعديل' }, 403);
      const form = await readPost(req, res, { limit: 64 * 1024 });
      if (!form) return;
      try {
        const out = store.setDestinationKey(String(form.fields.id || ''), form.fields.key);
        if (!out) return jsonOut(res, { ok: false, error: 'الوجهة مش موجودة' }, 404);
        return jsonOut(res, { ok: true, keyMasked: out.keyMasked });
      } catch (e) {
        return jsonOut(res, { ok: false, error: e.message }, 400);
      }
    }

    if (p === '/destinations/delete' && method === 'POST') {
      if (!isFull) return forbid();
      const form = await readPost(req, res, { limit: 64 * 1024 });
      if (!form) return;
      store.deleteDestination(String(form.fields.id || ''));
      return redirect(res, '/channels?saved=1');
    }

    if (p === '/users/add' && method === 'POST') {
      if (!isFull) return forbid();
      const form = await readPost(req, res, { limit: 256 * 1024 });
      if (!form) return;
      try {
        store.addUser(form.fields.name, form.fields.password, form.fields.role);
        return redirect(res, '/settings?saved=1');
      } catch (e) {
        return redirect(res, '/settings?notice=' + encodeURIComponent(e.message));
      }
    }

    if (p === '/users/delete' && method === 'POST') {
      if (!isFull) return forbid();
      const form = await readPost(req, res, { limit: 64 * 1024 });
      if (!form) return;
      store.deleteUser(String(form.fields.id || ''));
      return redirect(res, '/settings?saved=1');
    }

    if (p === '/schedules/add' && method === 'POST') {
      if (!isFull) return forbid();
      const form = await readPost(req, res, { limit: 256 * 1024 });
      if (!form) return;
      const start = parseCairoDateTime(form.fields.start_at);
      if (start.error || !start.value) {
        return redirect(res, '/?notice=' + encodeURIComponent(start.error || 'وقت البداية مطلوب'));
      }
      if (start.value.getTime() < Date.now() - 60000) {
        return redirect(res, '/?notice=' + encodeURIComponent('وقت البداية لازم يكون في المستقبل'));
      }
      const end = parseCairoDateTime(form.fields.end_at);
      if (end.error) return redirect(res, '/?notice=' + encodeURIComponent(end.error));
      const source = store.getSource(String(form.fields.source_id || ''));
      const destination = store.getDestination(String(form.fields.destination_id || ''));
      if (!source || !destination) {
        return redirect(res, '/?notice=' + encodeURIComponent('اختار المصدر والوجهة للجدولة'));
      }
      store.addSchedule({
        startAt: start.value,
        endAt: end.value,
        sourceId: source.id,
        destinationId: destination.id,
        title: form.fields.title || '',
        privacy: form.fields.privacy
      });
      return redirect(res, '/?notice=' + encodeURIComponent('اتجدول البث على الساعة ' + start.value.toISOString().slice(11, 16) + ' UTC'));
    }

    if (p === '/schedules/delete' && method === 'POST') {
      if (!isFull) return forbid();
      const form = await readPost(req, res, { limit: 64 * 1024 });
      if (!form) return;
      store.deleteSchedule(String(form.fields.id || ''));
      return redirect(res, '/?notice=' + encodeURIComponent('اتشالت الجدولة'));
    }

    if (p === '/start' && method === 'POST') {
      const form = await readPost(req, res, { limit: 15 * 1024 * 1024 });
      if (!form) return;
      const fields = form.fields;
      const files = form.files;

      if (String(fields.action || '') === 'save') {
        store.saveVideoMeta({ title: fields.title, description: fields.description });
        if (String(fields.clear_thumb || '') === '1') store.clearVideoThumb();
        const f = files.thumbnail;
        if (f && f.data && f.data.length) {
          const check = validateImage(f.data, { maxBytes: 8 * 1024 * 1024 });
          if (!check.ok) {
            return redirect(res, '/?notice=' + encodeURIComponent('الصورة ما اتحفظتش: ' + check.reason));
          }
          try {
            store.saveVideoThumb(f.data, check.type);
          } catch (e) {
            return redirect(res, '/?notice=' + encodeURIComponent('الصورة ما اتحفظتش: ' + e.message));
          }
        }
        return redirect(res, '/?notice=' + encodeURIComponent('اتحفظت بيانات الفيديو. هتترفع مع البث الجاي، أو اضغط «طبّق على البث الحالي» لو فيه بث شغال.'));
      }

      if (!isFull && fields.source_id === undefined) return forbid();
      const source = store.getSource(String(fields.source_id || ''));
      if (!source) {
        return redirect(res, '/?notice=' + encodeURIComponent('اختار مصدر الأول'));
      }
      if (stream.busy()) {
        return redirect(res, '/?notice=' + encodeURIComponent('في بث شغال بالفعل'));
      }
      // فحص رابط المصدر مرة أخيرة قبل ما يوصل لـ ffmpeg
      const srcCheck = await validateSourceUrl(source.url, { allowPrivate: SOURCE_ALLOW_PRIVATE, allowedHosts: SOURCE_ALLOWED_HOSTS });
      if (!srcCheck.ok) {
        return redirect(res, '/?notice=' + encodeURIComponent('رابط المصدر مرفوض: ' + srcCheck.reason));
      }
      const parsedEnd = parseCairoDateTime(fields.end_at);
      if (parsedEnd.error) {
        return redirect(res, '/?notice=' + encodeURIComponent(parsedEnd.error));
      }
      const endAt = parsedEnd.value;
      const settings = store.getSettings();
      const auth = store.getAuth();
      const mode = resolveMode(settings, auth, store.listDestinations());
      const destination = store.getDestination(String(fields.destination_id || ''));
      if (!destination) {
        return redirect(res, '/?notice=' + encodeURIComponent(isFull ? 'اختار وجهة البث الأول، أو ضيفها من صفحة القنوات.' : 'اختار وجهة البث الأول، أو اطلب من المسؤول يضيفها.'));
      }
      if (!destination.key) {
        return redirect(res, '/channels?notice=' + encodeURIComponent('الوجهة «' + destination.name + '» مفيهاش مفتاح بث، مش هتستقبل البث'));
      }
      const useApi = destination.platform === 'youtube' && mode === 'full';
      const title = String(fields.title || '').trim() || String(settings.videoTitle || '').trim() || 'بث مباشر';
      const description = String(fields.description || '').trim() || String(settings.videoDescription || '');
      const privacy = fields.privacy === 'unlisted' ? 'unlisted' : 'public';

      let thumbnail = null;
      if (files.thumbnail && files.thumbnail.data && files.thumbnail.data.length) {
        const check = validateImage(files.thumbnail.data, { maxBytes: 8 * 1024 * 1024 });
        thumbnail = check.ok ? { data: files.thumbnail.data, type: check.type } : null;
      } else {
        thumbnail = store.getVideoThumb();
      }

      try {
        await stream.start({
          mode: useApi ? 'full' : 'direct',
          destination,
          source: { id: source.id, name: source.name, url: srcCheck.url },
          title,
          description,
          privacy,
          endAt,
          thumbnail
        });
      } catch (e) {
        console.log('[panel] start error: ' + logsafe.line(e.message, 200));
        return redirect(res, '/?notice=' + encodeURIComponent('البث مبدأش: ' + e.message));
      }
      return redirect(res, '/');
    }

    if (p === '/stop' && method === 'POST') {
      const form = await readPost(req, res, { limit: 64 * 1024 });
      if (!form) return;
      stream.stop('طلبت الإيقاف').catch(() => {});
      return redirect(res, '/');
    }

    if (p === '/video/thumb.png') {
      const t = store.getVideoThumb();
      if (!t) return send(res, 404, 'not found', 'text/plain; charset=utf-8');
      res.writeHead(200, { 'content-type': t.type, 'cache-control': 'no-store' });
      return res.end(t.data);
    }

    if (p === '/video/check') {
      try {
        const scopes = await google.grantedScopes();
        const channel = await google.channelStatus();
        const write = ['https://www.googleapis.com/auth/youtube', 'https://www.googleapis.com/auth/youtube.force-ssl'];
        const canWrite = scopes.some((x) => write.includes(x));
        const verified = channel.longUploadsStatus === 'allowed';
        return send(res, 200, JSON.stringify({ ok: true, canWrite, verified, channel, scopes }), 'application/json; charset=utf-8');
      } catch (e) {
        return send(res, 200, JSON.stringify({ ok: false, error: logsafe.line(e.message, 200) }), 'application/json; charset=utf-8');
      }
    }

    if (p === '/video/apply' && method === 'POST') {
      const form = await readPost(req, res, { limit: 64 * 1024 });
      if (!form) return;
      const st = stream.snapshot ? stream.snapshot() : null;
      const bid = st && st.broadcastId;
      if (!bid) return redirect(res, '/?notice=' + encodeURIComponent('مفيش بث معمول على يوتيوب دلوقتي. البيانات محفوظة وهتترفع مع البث الجاي.'));
      const settings2 = store.getSettings();
      let msg = '';
      try {
        await google.updateVideo(bid, { title: settings2.videoTitle || 'بث مباشر', description: settings2.videoDescription || '' });
        msg = 'العنوان والوصف اتظبطوا على البث الحالي';
      } catch (e) {
        return redirect(res, '/?notice=' + encodeURIComponent('يوتيوب رفض تعديل العنوان: ' + logsafe.line(e.message, 200)));
      }
      const t = store.getVideoThumb();
      if (t) {
        try {
          await google.setThumbnail(bid, t.data, t.type);
          msg += '، والصورة اترفعت';
        } catch (e) {
          const why = e.body && e.body.error && e.body.error.errors && e.body.error.errors[0] ? e.body.error.errors[0].reason : '';
          return redirect(res, '/?notice=' + encodeURIComponent(msg + '. الصورة اترفضت: ' + logsafe.line(e.message, 160) + (why ? ' (' + why + ')' : '') + ' — غالباً القناة محتاجة تأكيد برقم تليفون.'));
        }
      }
      return redirect(res, '/?notice=' + encodeURIComponent(msg));
    }

    if (p === '/overlay/preview.png') {
      let shot;
      try {
        shot = preview.get(store.getSettings(), store.listTickerItems());
        const buf = fs.readFileSync(shot.path);
        res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store', 'content-length': buf.length });
        return res.end(buf);
      } catch (e) {
        return send(res, 500, messagePage('مش قادر أرسم شاشة البث', logsafe.line(e && e.message ? e.message : e, 200)));
      }
    }

    const renderPage = method === 'GET' && PANEL_PAGES.get(p);
    if (renderPage) {
      if (p === '/settings' && !isFull) return forbid();
      const auth = store.getAuth();
      const settings = store.getSettings();
      const destinations = store.listDestinations();
      const mode = resolveMode(settings, auth, destinations);
      const savedText = p === '/channels' ? 'تم حفظ الوجهات' : p === '/overlay' ? 'تم الحفظ' : 'تم حفظ الإعدادات';
      const saved = url.searchParams.get('saved') ? savedText : null;
      const notice = url.searchParams.get('notice') || (url.searchParams.get('ok') ? 'تم ربط القناة' : null) || saved;
      const html = renderPage({
        sources: store.listSources(),
        status: stream.snapshot(),
        auth,
        lastBroadcast: store.getLastBroadcast(),
        mode,
        destinations,
        settings: {
          channelName: settings.channelName,
          googleClientId: settings.googleClientId,
          hasStreamKey: !!settings.streamKey,
          streamKeyMasked: maskSecret(settings.streamKey),
          hasClientSecret: !!settings.googleClientSecret,
          clientSecretMasked: maskSecret(settings.googleClientSecret),
          logoPosition: settings.logoPosition,
          logoSize: settings.logoSize,
          tickerMode: settings.tickerMode,
          tickerDirection: settings.tickerDirection,
          logoFile: settings.logoFile,
          videoTitle: settings.videoTitle,
          videoDescription: settings.videoDescription,
          videoThumb: settings.videoThumb,
          reconnectMax: settings.reconnectMax == null ? 3 : settings.reconnectMax,
          reconnectIntervalSec: settings.reconnectIntervalSec == null ? 10 : settings.reconnectIntervalSec
        },
        tickerItems: store.listTickerItems(),
        skipped: store.getTickerSkipped(),
        tickerError: store.getTickerError(),
        added: url.searchParams.get('added') === '1',
        previewV: Date.now().toString(36),
        previewLive: preview.hasLiveFrame(),
        role: sess.r,
        userName: sess.n,
        users: isFull ? store.listUsers() : [],
        notice,
        noticeKind: url.searchParams.get('notice') ? 'warn' : (saved || url.searchParams.has('ok') ? 'ok' : null),
        redirectUri: redirectUri(req),
        now: nowHHMM(),
        history: store.listBroadcastRecords(20),
        schedules: store.listSchedules().slice(-10).reverse(),
        backups: isFull ? store.listBackups().slice(0, 5) : [],
        resource: resourceInfo(),
        session: { expiresAt: security.sessionExpiresAt(sess, SESSION_POLICY), ttlHours: SESSION_HOURS }
      });
      return page(res, withCsrf(html, token));
    }

    return send(res, 404, messagePage('مش موجود', 'الصفحة دي مش موجودة.'));
  } catch (e) {
    console.log('[panel] error: ' + logsafe.line(e && e.stack ? e.stack : e, 600));
    try {
      return send(res, 500, messagePage('حصل خطأ', logsafe.line(e && e.message ? e.message : e, 300)));
    } catch {
      return res.end();
    }
  }
});

try { store.migrateDestinations(); } catch (e) { console.log('[panel] migrate: ' + logsafe.line(e.message, 200)); }

server.listen(PORT, '0.0.0.0', () => {
  console.log('[panel] شغال على البورت ' + PORT);
  try { store.snapshotBackup('boot'); } catch { /* ignore */ }
  try {
    const pruned = store.pruneFiles({ keepDays: 7 });
    console.log('[panel] تنظيف الملفات المؤقتة: ' + JSON.stringify(pruned));
  } catch (e) { console.log('[panel] تنظيف الملفات فشل: ' + logsafe.line(e.message, 160)); }
  scheduler.start();
  stream.resumeOnBoot().catch((e) => console.log('[panel] resume error: ' + logsafe.line(e.message, 200)));
});

function shutdown(signal) {
  // بنقتل ffmpeg بس ونسيب حالة البث على الديسك، عشان أول ما الحاوية تقوم تاني تكمّل لوحدها
  console.log('[panel] ' + signal + '، بوقف ffmpeg مؤقتًا (البث هيكمل بعد إعادة التشغيل)');
  scheduler.stop();
  try { stream.pauseForRestart(); } catch { /* ignore */ }
  setTimeout(() => process.exit(0), 1500);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
