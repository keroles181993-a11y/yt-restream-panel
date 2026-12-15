'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const store = require('./lib/store');
const google = require('./lib/google');
const stream = require('./lib/stream');
const overlay = require('./lib/overlay');
const preview = require('./lib/preview');
const previewMode = require('./lib/preview-mode');
const ticker = require('./lib/ticker');
const { panelPage, statsPage, channelsPage, settingsPage, overlayPage, loginPage, messagePage } = require('./lib/html');

// صفحات اللوحة: نفس الدوال هي اللي بترسم اللوحة ونفسها اللي بترسم المعاينة،
// فأي تطوير في اللوحة بيظهر في المعاينة على طول.
const PANEL_PAGES = new Map([['/', panelPage], ['/stats', statsPage], ['/channels', channelsPage], ['/settings', settingsPage], ['/overlay', overlayPage]]);
const { readForm } = require('./lib/multipart');
const { parseCairoDateTime, nowHHMM } = require('./lib/time');

// Wispbyte / Pterodactyl بيدّي البورت في SERVER_PORT، وRailway في PORT
const PORT = Number(process.env.SERVER_PORT || process.env.PORT || 8080);
const PUBLIC_URL = String(process.env.PUBLIC_URL || '').replace(/\/+$/, '');
const PANEL_PASSWORD = String(process.env.PANEL_PASSWORD || '');
// اللوحة محتاجة تسجيل دخول دايمًا: مفيش أي متغير ولا مسار بيفتح اللوحة من غير جلسة.
// الاستثناء الوحيد هو /preview (معاينة ببيانات تجريبية ومن غير أي كتابة).
const TMP_PASSWORD = crypto.randomBytes(3).toString('hex');
const PASSWORD = PANEL_PASSWORD || TMP_PASSWORD;
const SESSION_KEY = crypto.createHash('sha256').update('panel-session:' + PASSWORD).digest();

if (!PANEL_PASSWORD) {
  console.log('[panel] PANEL_PASSWORD مش متظبط. كلمة سر مؤقتة للدخول: ' + TMP_PASSWORD);
}

function parseCookies(req) {
  const out = {};
  const raw = String(req.headers.cookie || '');
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function signSession(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', SESSION_KEY).update(body).digest('base64url');
  return body + '.' + mac;
}

function readSession(req) {
  const raw = parseCookies(req).sess;
  if (!raw || raw.indexOf('.') < 0) return null;
  const i = raw.lastIndexOf('.');
  const body = raw.slice(0, i);
  const mac = raw.slice(i + 1);
  const expect = crypto.createHmac('sha256', SESSION_KEY).update(body).digest('base64url');
  const a = Buffer.from(mac);
  const b = Buffer.from(expect);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!p || !p.r) return null;
    return p;
  } catch {
    return null;
  }
}

function setCookie(res, name, value, maxAge) {
  const bits = [name + '=' + encodeURIComponent(value), 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (maxAge) bits.push('Max-Age=' + maxAge);
  res.setHeader('set-cookie', bits.join('; '));
}

function redirectUri(req) {
  if (process.env.REDIRECT_URI) return process.env.REDIRECT_URI;
  if (PUBLIC_URL) return PUBLIC_URL + '/auth/google/callback';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = req.headers['x-forwarded-proto'] || 'https';
  return proto + '://' + host + '/auth/google/callback';
}

function send(res, statusCode, body, type) {
  const headers = { 'content-type': type || 'text/html; charset=utf-8', 'cache-control': 'no-store' };
  res.writeHead(statusCode, headers);
  res.end(body);
}

function redirect(res, location) {
  res.writeHead(303, { location, 'cache-control': 'no-store' });
  res.end();
}

// رد JSON للطلبات اللي بتيجي من الصفحة نفسها من غير ما تترجع تتعبأ
function jsonOut(res, obj, statusCode) {
  const body = JSON.stringify(obj);
  res.writeHead(statusCode || 200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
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

// الوضع بيتحدد من اللي محفوظ: مفتاح بس = دفع مباشر، مفتاح + جوجل = المسار الكامل
// بيفحص كل الأخبار الحالية ويعيد تسجيل اللي مش بيترسم، عشان التنبيه يروح لوحده لما يتصلح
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

// ---------- وضع المعاينة: نفس الصفحات ببيانات تجريبية، من غير تسجيل دخول ----------

function previewSend(res, statusCode, body, type) {
  res.writeHead(statusCode, {
    'content-type': type || 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-robots-tag': 'noindex, nofollow'
  });
  res.end(body);
}

function handlePreview(req, res, url) {
  const method = req.method || 'GET';
  const sub = url.pathname.replace(/^\/preview/, '') || '/';

  // مفيش أي إجراء حقيقي جوه المعاينة: بنقرا الجسم وبنرجّع الصفحة مع تنبيه
  if (method !== 'GET' && method !== 'HEAD') {
    req.resume();
    const back = previewMode.pageForAction(sub);
    return redirect(res, '/preview' + (back === '/' ? '' : back) + '?notice=' + encodeURIComponent('دي معاينة: الإجراء ده مش بيتنفذ، ومفيش أي حاجة بتتحفظ ولا بتتبعت للبث.'));
  }

  const state = previewMode.pickState(url.searchParams.get('state'));

  // صورة الشريط واللوجو: نفس كود الرسم، بس على الصورة التجريبية مش على فريم بث حقيقي
  if (sub === '/overlay/preview.png') {
    try {
      const shot = preview.get(previewMode.demoOverlaySettings(), previewMode.demoTickerItems(), { sourcePath: preview.SAMPLE });
      const buf = fs.readFileSync(shot.path);
      res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' });
      return res.end(buf);
    } catch (e) {
      return previewSend(res, 500, messagePage('مش قادر أرسم شاشة البث', String(e && e.message ? e.message : e)));
    }
  }

  // الصورة المصغرة في المعاينة: نفس صورة صفحة الشريط (اللوجو والشريط على فريم تجريبي)
  // عشان كارت «البث الحالي» في وضع مباشر يبان زي بث حقيقي مش مربع فاضي
  if (sub === '/video/thumb.png') {
    try {
      const shot = preview.get(previewMode.demoOverlaySettings(), previewMode.demoTickerItems(), { sourcePath: preview.SAMPLE });
      const buf = fs.readFileSync(shot.path);
      res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' });
      return res.end(buf);
    } catch {
      try {
        const buf = fs.readFileSync(preview.SAMPLE);
        res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' });
        return res.end(buf);
      } catch {
        return previewSend(res, 404, 'not found', 'text/plain; charset=utf-8');
      }
    }
  }

  if (sub === '/api/status') {
    return jsonOut(res, previewMode.demoStatus(state));
  }

  const pagePath = previewMode.pageFor(sub);
  if (!pagePath) {
    const back = previewMode.pageForAction(sub);
    return redirect(res, '/preview' + (back === '/' ? '' : back) + '?notice=' + encodeURIComponent('دي معاينة: الخطوة دي مش بتشتغل هنا.'));
  }

  const notice = url.searchParams.get('notice') || null;
  const html = renderPanel(pagePath, previewMode.pageData(pagePath, state, { notice, now: nowHHMM() }));
  return previewSend(res, 200, previewMode.decorate(html, { state, pagePath }));
}

function resolveMode(settings, auth, destinations) {
  const hasGoogleCreds = !!(settings.googleClientId && settings.googleClientSecret);
  const hasDests = Array.isArray(destinations) ? destinations.length > 0 : false;
  if (hasGoogleCreds && auth && hasDests) return 'full';
  if (hasDests) return 'direct';
  if (hasGoogleCreds) return 'oauth-needed';
  return 'none';
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  const method = req.method || 'GET';

  try {
    // فحص صحة للسيرفر، Railway بيستخدمه
    if (p === '/healthz') {
      return send(res, 200, 'ok', 'text/plain; charset=utf-8');
    }

    // وضع المعاينة: صفحة مفتوحة من غير تسجيل دخول، ببيانات تجريبية، ومفيش فيها أي إجراء حقيقي
    if (p === '/preview' || p.startsWith('/preview/')) {
      return handlePreview(req, res, url);
    }

    // ملفات الواجهة (شعار وفافيكون)
    if (p.startsWith('/assets/')) {
      const name = path.basename(p);
      const types = { '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
      const type = types[path.extname(name).toLowerCase()];
      if (!type) return send(res, 404, 'not found', 'text/plain; charset=utf-8');
      try {
        const buf = fs.readFileSync(path.join(__dirname, 'public', name));
        res.writeHead(200, { 'content-type': type, 'cache-control': 'public, max-age=86400' });
        return res.end(buf);
      } catch {
        return send(res, 404, 'not found', 'text/plain; charset=utf-8');
      }
    }

    // اللوجو الحالي اللي على البث (بيتعرض في صفحة الشريط واللوجو)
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
      // شاشة الدخول دايمًا موجودة، مفيش أي طريقة تفتح اللوحة من غيرها
      if (method === 'POST') {
        const { fields } = await readForm(req);
        const name = String(fields.name || '').trim();
        const password = String(fields.password || '');
        if (!name && password === PASSWORD) {
          setCookie(res, 'sess', signSession({ n: 'المالك', r: 'full', t: Date.now() }), 60 * 60 * 24 * 30);
          return redirect(res, '/');
        }
        if (name) {
          const u = store.verifyUser(name, password);
          if (u) {
            setCookie(res, 'sess', signSession({ n: u.name, r: u.role, t: Date.now() }), 60 * 60 * 24 * 30);
            return redirect(res, '/');
          }
        }
        return send(res, 401, loginPage('الاسم أو كلمة السر غلط'));
      }
      return send(res, 200, loginPage(null));
    }

    // كل صفحة وكل إجراء تحت بيرجّع للدخول لو مفيش جلسة
    const sess = readSession(req);
    if (!sess) return redirect(res, '/login');
    const isFull = sess.r === 'full';
    const forbid = () => send(res, 403, messagePage('مش مسموح', 'الحساب ده صلاحيته بث فقط، ومش مسموح له بالتعديل هنا.'));

    if (p === '/auth/google') {
      if (!isFull) return forbid();
      const state = crypto.randomBytes(8).toString('hex');
      setCookie(res, 'ostate', state, 600);
      return redirect(res, google.authUrl(redirectUri(req), state));
    }

    if (p === '/auth/google/callback') {
      if (!isFull) return forbid();
      const oauthNotice = (text) => redirect(res, '/channels?notice=' + encodeURIComponent(text));
      const params = Object.fromEntries(url.searchParams);
      if (params.error) {
        return oauthNotice('الإذن اتلغى. جوجل رجّع: ' + params.error);
      }
      if (!params.code) {
        return oauthNotice('مفيش كود من جوجل. دوس اربط قناة يوتيوب وحاول تاني.');
      }
      const cookies = parseCookies(req);
      if (cookies.ostate && params.state && cookies.ostate !== params.state) {
        return oauthNotice('الرابط قديم أو مش من نفس المتصفح. جرّب تاني.');
      }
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
        return oauthNotice('الإذن فشل: ' + e.message);
      }
    }

    if (p === '/api/status') {
      const auth = store.getAuth();
      const snap = stream.snapshot();
      snap.auth = auth ? { connected: true, channelTitle: auth.channelTitle || null } : { connected: false };
      return send(res, 200, JSON.stringify(snap), 'application/json; charset=utf-8');
    }

    if (p === '/sources/add' && method === 'POST') {
      if (!isFull) return forbid();
      const { fields } = await readForm(req);
      const name = String(fields.name || '').trim();
      const srcUrl = String(fields.url || '').trim();
      if (!name || !srcUrl) return redirect(res, '/?notice=' + encodeURIComponent('الاسم والرابط مطلوبين'));
      store.addSource(name, srcUrl);
      return redirect(res, '/');
    }

    if (p === '/sources/save' && method === 'POST') {
      if (!isFull) return forbid();
      const { fields } = await readForm(req);
      store.updateSource(String(fields.id || ''), fields.name, fields.url);
      return redirect(res, '/');
    }

    if (p === '/sources/delete' && method === 'POST') {
      if (!isFull) return forbid();
      const { fields } = await readForm(req);
      store.deleteSource(String(fields.id || ''));
      return redirect(res, '/');
    }

    if (p === '/settings' && method === 'POST') {
      if (!isFull) return forbid();
      const { fields } = await readForm(req);
      const patch = {};
      if (typeof fields.channel_name === 'string') patch.channelName = String(fields.channel_name).trim();
      if (typeof fields.google_client_id === 'string') patch.googleClientId = String(fields.google_client_id).trim();
      if (String(fields.stream_key || '').trim()) patch.streamKey = String(fields.stream_key).trim();
      if (String(fields.google_client_secret || '').trim()) patch.googleClientSecret = String(fields.google_client_secret).trim();
      if (fields.clear_stream_key) patch.streamKey = '';
      if (fields.clear_client_secret) patch.googleClientSecret = '';
      store.setSettings(patch);
      return redirect(res, '/settings?saved=1');
    }

    if (p === '/overlay/save' && method === 'POST') {
      if (!isFull) return forbid();
      const { fields } = await readForm(req);
      const patch = {};
      if (typeof fields.logo_position === 'string') {
        patch.logoPosition = ['left', 'right'].includes(fields.logo_position) ? fields.logo_position : 'off';
      }
      if (typeof fields.logo_size === 'string') {
        patch.logoSize = ['small', 'medium', 'large'].includes(fields.logo_size) ? fields.logo_size : 'medium';
      }
      if (typeof fields.ticker_mode === 'string') {
        patch.tickerMode = ['scroll', 'fixed'].includes(fields.ticker_mode) ? fields.ticker_mode : 'off';
      }
      if (typeof fields.ticker_direction === 'string') {
        patch.tickerDirection = fields.ticker_direction === 'rtl' ? 'rtl' : 'ltr';
      }
      store.setSettings(patch);
      return redirect(res, '/overlay?saved=1');
    }

    // إعداد واحد بيتغير في مكانه: الصفحة بتبعت الاختيار في الخلفية وما بتترجعش تتعبأ
    if (p === '/overlay/set' && method === 'POST') {
      if (!isFull) return jsonOut(res, { ok: false, error: 'الحساب ده مش مسموح له بالتعديل' }, 403);
      const { fields } = await readForm(req);
      const field = String(fields.field || '');
      const value = String(fields.value || '');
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
      const { fields, files } = await readForm(req);
      if (fields.clear_logo) {
        store.clearLogo();
        return redirect(res, '/overlay?saved=1');
      }
      const f = files.logo;
      if (!f || !f.data || !f.data.length) {
        return redirect(res, '/overlay?notice=' + encodeURIComponent('اختار صورة اللوجو الأول'));
      }
      const type = String(f.type || '');
      if (!/^image\/(png|jpeg|webp)$/.test(type)) {
        return redirect(res, '/overlay?notice=' + encodeURIComponent('الصورة لازم تكون PNG أو JPG أو WebP'));
      }
      if (f.data.length > 3 * 1024 * 1024) {
        return redirect(res, '/overlay?notice=' + encodeURIComponent('الصورة كبيرة، خليها أقل من ٣ ميجا'));
      }
      try {
        store.saveLogo(f.data, type);
      } catch (e) {
        return redirect(res, '/overlay?notice=' + encodeURIComponent('مش قادر أحفظ اللوجو: ' + e.message));
      }
      return redirect(res, '/overlay?saved=1');
    }

    if (p === '/overlay/items/add' && method === 'POST') {
      if (!isFull) return forbid();
      const { fields } = await readForm(req);
      const asJson = wantsJson(fields);
      let added = null;
      try {
        added = store.addTickerItem(fields.text);
      } catch (e) {
        if (asJson) return jsonOut(res, { ok: false, error: e.message }, 400);
        return redirect(res, '/overlay?notice=' + encodeURIComponent(e.message));
      }
      // فحص الأخبار فورًا، عشان لو خبر مش بيترسم يبان في اللوحة على طول
      const skipped = refreshSkipped();
      // لو الشريط مقفول، أول خبر بيشغّله لوحده عشان ما يتحطش خبر ومش يبان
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
          v: Date.now().toString(36),
        });
      }
      return redirect(res, '/overlay?added=1#ticker_new');
    }

    if (p === '/overlay/items/save' && method === 'POST') {
      if (!isFull) return forbid();
      const { fields } = await readForm(req);
      const asJson = wantsJson(fields);
      try {
        store.updateTickerItem(String(fields.id || ''), fields.text);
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
      const { fields } = await readForm(req);
      const asJson = wantsJson(fields);
      store.deleteTickerItem(String(fields.id || ''));
      const skipped = refreshSkipped();
      if (asJson) return jsonOut(res, { ok: true, skipped, v: Date.now().toString(36) });
      return redirect(res, '/overlay?saved=1#ticker');
    }

    if (p === '/destinations/add' && method === 'POST') {
      if (!isFull) return forbid();
      const { fields } = await readForm(req);
      try {
        store.addDestination({
          name: fields.name,
          platform: fields.platform,
          serverUrl: fields.server_url,
          key: fields.key
        });
        return redirect(res, '/channels?saved=1');
      } catch (e) {
        return redirect(res, '/channels?notice=' + encodeURIComponent(e.message));
      }
    }

    // وجهة فيسبوك جاهزة: العنوان الثابت، وبيلزق مفتاحه بعدين في مكانه
    if (p === '/destinations/facebook' && method === 'POST') {
      if (!isFull) return forbid();
      try {
        store.addDestination({ name: 'فيسبوك', platform: 'facebook', serverUrl: '', key: '' });
      } catch (e) {
        return redirect(res, '/channels?notice=' + encodeURIComponent(e.message));
      }
      return redirect(res, '/channels?saved=1#channels');
    }

    // تشغيل/إيقاف وجهة من غير ما الصفحة تترجع تتعبأ
    if (p === '/destinations/toggle' && method === 'POST') {
      if (!isFull) return jsonOut(res, { ok: false, error: 'الحساب ده مش مسموح له بالتعديل' }, 403);
      const { fields } = await readForm(req);
      const out = store.setDestinationEnabled(String(fields.id || ''), String(fields.enabled || '') === '1');
      if (!out) return jsonOut(res, { ok: false, error: 'الوجهة مش موجودة' }, 404);
      return jsonOut(res, { ok: true, enabled: out.enabled });
    }

    // مفتاح وجهة بيتحفظ أول ما يسيب الخانة، من غير زرار حفظ
    if (p === '/destinations/key' && method === 'POST') {
      if (!isFull) return jsonOut(res, { ok: false, error: 'الحساب ده مش مسموح له بالتعديل' }, 403);
      const { fields } = await readForm(req);
      try {
        const out = store.setDestinationKey(String(fields.id || ''), fields.key);
        if (!out) return jsonOut(res, { ok: false, error: 'الوجهة مش موجودة' }, 404);
        return jsonOut(res, { ok: true, keyMasked: out.keyMasked });
      } catch (e) {
        return jsonOut(res, { ok: false, error: e.message }, 400);
      }
    }

    if (p === '/destinations/delete' && method === 'POST') {
      if (!isFull) return forbid();
      const { fields } = await readForm(req);
      store.deleteDestination(String(fields.id || ''));
      return redirect(res, '/channels?saved=1');
    }

    if (p === '/users/add' && method === 'POST') {
      if (!isFull) return forbid();
      const { fields } = await readForm(req);
      try {
        store.addUser(fields.name, fields.password, fields.role);
        return redirect(res, '/settings?saved=1');
      } catch (e) {
        return redirect(res, '/settings?notice=' + encodeURIComponent(e.message));
      }
    }

    if (p === '/users/delete' && method === 'POST') {
      if (!isFull) return forbid();
      const { fields } = await readForm(req);
      store.deleteUser(String(fields.id || ''));
      return redirect(res, '/settings?saved=1');
    }

    if (p === '/start' && method === 'POST') {
      const { fields, files } = await readForm(req);
      // زرار «احفظ البيانات»: بيحفظ العنوان والوصف والصورة من غير ما يبدأ البث
      if (String(fields.action || '') === 'save') {
        store.saveVideoMeta({ title: fields.title, description: fields.description });
        if (String(fields.clear_thumb || '') === '1') store.clearVideoThumb();
        const f = files.thumbnail;
        if (f && f.data && f.data.length) {
          try {
            store.saveVideoThumb(f.data, f.type);
          } catch (e) {
            return redirect(res, '/?notice=' + encodeURIComponent('الصورة ما اتحفظتش: ' + e.message));
          }
        }
        return redirect(res, '/?notice=' + encodeURIComponent('اتحفظت بيانات الفيديو. هتترفع مع البث الجاي، أو اضغط «طبّق على البث الحالي» لو فيه بث شغال.'));
      }
      const source = store.getSource(String(fields.source_id || ''));
      if (!source) {
        return redirect(res, '/?notice=' + encodeURIComponent('اختار مصدر الأول'));
      }
      if (stream.busy()) {
        return redirect(res, '/?notice=' + encodeURIComponent('في بث شغال بالفعل'));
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
      // المسار الكامل بيشتغل على يوتيوب بس، ولما بيانات جوجل تكون محفوظة
      const useApi = destination.platform === 'youtube' && mode === 'full';
      const title = String(fields.title || '').trim() || String(settings.videoTitle || '').trim() || 'بث مباشر';
      const description = String(fields.description || '').trim() || String(settings.videoDescription || '').trim();
      const privacy = fields.privacy === 'unlisted' ? 'unlisted' : 'public';
      stream.start({
        mode: useApi ? 'full' : 'direct',
        destination,
        source,
        title,
        description,
        privacy,
        endAt,
        thumbnail: files.thumbnail && files.thumbnail.data && files.thumbnail.data.length
          ? files.thumbnail
          : store.getVideoThumb()
      }).catch((e) => console.log('[panel] start error: ' + e.message));
      return redirect(res, '/');
    }

    if (p === '/stop' && method === 'POST') {
      stream.stop('طلبت الإيقاف').catch(() => {});
      return redirect(res, '/');
    }

    // الصورة المصغرة المحفوظة
    if (p === '/video/thumb.png') {
      const t = store.getVideoThumb();
      if (!t) return send(res, 404, 'not found', 'text/plain; charset=utf-8');
      res.writeHead(200, { 'content-type': t.type, 'cache-control': 'no-store' });
      return res.end(t.data);
    }

    // فحص الصلاحيات الممنوحة وحالة القناة من جوجل نفسها
    if (p === '/video/check') {
      try {
        const scopes = await google.grantedScopes();
        const channel = await google.channelStatus();
        const write = ['https://www.googleapis.com/auth/youtube', 'https://www.googleapis.com/auth/youtube.force-ssl'];
        const canWrite = scopes.some((x) => write.includes(x));
        const verified = channel.longUploadsStatus === 'allowed';
        return send(res, 200, JSON.stringify({ ok: true, canWrite, verified, channel, scopes }), 'application/json; charset=utf-8');
      } catch (e) {
        return send(res, 200, JSON.stringify({ ok: false, error: e.message }), 'application/json; charset=utf-8');
      }
    }

    // تطبيق العنوان والوصف والصورة على البث القائم من غير ما نوقفه
    if (p === '/video/apply' && method === 'POST') {
      const st = stream.snapshot ? stream.snapshot() : null;
      const bid = st && st.broadcastId;
      if (!bid) return redirect(res, '/?notice=' + encodeURIComponent('مفيش بث معمول على يوتيوب دلوقتي. البيانات محفوظة وهتترفع مع البث الجاي.'));
      const settings2 = store.getSettings();
      let msg = '';
      try {
        await google.updateVideo(bid, { title: settings2.videoTitle || 'بث مباشر', description: settings2.videoDescription || '' });
        msg = 'العنوان والوصف اتظبطوا على البث الحالي';
      } catch (e) {
        return redirect(res, '/?notice=' + encodeURIComponent('يوتيوب رفض تعديل العنوان: ' + e.message));
      }
      const t = store.getVideoThumb();
      if (t) {
        try {
          await google.setThumbnail(bid, t.data, t.type);
          msg += '، والصورة اترفعت';
        } catch (e) {
          const why = e.body && e.body.error && e.body.error.errors && e.body.error.errors[0] ? e.body.error.errors[0].reason : '';
          return redirect(res, '/?notice=' + encodeURIComponent(msg + '. الصورة اترفضت: ' + e.message + (why ? ' (' + why + ')' : '') + ' — غالباً القناة محتاجة تأكيد برقم تليفون.'));
        }
      }
      return redirect(res, '/?notice=' + encodeURIComponent(msg));
    }

    // صورة واحدة من شاشة البث: نفس اللوجو والشريط اللي الترميز بيرسمهم
    if (p === '/overlay/preview.png') {
      let shot;
      try {
        shot = preview.get(store.getSettings(), store.listTickerItems());
        const buf = fs.readFileSync(shot.path);
        res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store', 'content-length': buf.length });
        return res.end(buf);
      } catch (e) {
        return send(res, 500, messagePage('مش قادر أرسم شاشة البث', String(e && e.message ? e.message : e)));
      }
    }

    const renderPage = method === 'GET' && PANEL_PAGES.get(p);
    if (renderPage) {
      if (p === '/settings' && !isFull) return forbid();
      const auth = store.getAuth();
      const authForPage = auth;
      const settings = store.getSettings();
      const destinations = store.listDestinations();
      const mode = resolveMode(settings, auth, destinations);
      const savedText = p === '/channels' ? 'تم حفظ الوجهات' : p === '/overlay' ? 'تم الحفظ' : 'تم حفظ الإعدادات';
      const saved = url.searchParams.get('saved') ? savedText : null;
      const notice = url.searchParams.get('notice') || (url.searchParams.get('ok') ? 'تم ربط القناة' : null) || saved;
      return send(res, 200, renderPage({
        sources: store.listSources(),
        status: stream.snapshot(),
        auth: authForPage,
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
          videoThumb: settings.videoThumb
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
        now: nowHHMM()
      }));
    }

    return send(res, 404, messagePage('مش موجود', 'الصفحة دي مش موجودة.'));
  } catch (e) {
    console.log('[panel] error: ' + (e && e.stack ? e.stack : e));
    try {
      return send(res, 500, messagePage('حصل خطأ', String(e && e.message ? e.message : e)));
    } catch {
      return res.end();
    }
  }
});

try { store.migrateDestinations(); } catch (e) { console.log('[panel] migrate: ' + e.message); }

server.listen(PORT, '0.0.0.0', () => {
  console.log('[panel] شغال على البورت ' + PORT);
  stream.resumeOnBoot().catch((e) => console.log('[panel] resume error: ' + e.message));
});

function shutdown(signal) {
  // بنقتل ffmpeg بس ونسيب حالة البث على الديسك، عشان أول ما الحاوية تقوم تاني تكمّل لوحدها
  console.log('[panel] ' + signal + '، بوقف ffmpeg مؤقتًا (البث هيكمل بعد إعادة التشغيل)');
  try { stream.pauseForRestart(); } catch { /* ignore */ }
  setTimeout(() => process.exit(0), 1500);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
