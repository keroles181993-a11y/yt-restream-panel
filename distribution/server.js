'use strict';
/*
 * server.js - distribution service (service B)
 *
 * Independent service. Pulls the live stream from the MediaMTX mediator with
 * stream copy (no re-encode) and pushes it to the enabled destinations
 * (YouTube / Facebook). It owns its own state file, its own logs and its own
 * panel. It never touches the ingest service and the ingest service never
 * depends on it: stopping, restarting or redeploying this service cannot
 * interrupt source ingest.
 *
 * No dependencies. Node >= 18. ffmpeg must be on PATH.
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Broker } = require('./broker');

const cfg = {
  port: Number(process.env.PORT || 8080),
  password: String(process.env.DIST_PASSWORD || ''),
  api: String(process.env.MEDIAMTX_API || 'http://127.0.0.1:9997').replace(/\/+$/, ''),
  rtmp: String(process.env.MEDIAMTX_RTMP || 'rtmp://127.0.0.1:1935').replace(/\/+$/, ''),
  sourcePath: String(process.env.SOURCE_PATH || ''),
  dataDir: String(process.env.DATA_DIR || '/data'),
  ffmpeg: String(process.env.FFMPEG_PATH || 'ffmpeg'),
  pollMs: Number(process.env.SOURCE_POLL_MS || 2000),
  ringBytes: Number(process.env.BUFFER_BYTES || 1572864),
  standbyText: process.env.STANDBY_TEXT === undefined ? 'سنعود قريبًا' : process.env.STANDBY_TEXT,
  standbyFont: String(process.env.STANDBY_FONT || '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'),
  standbyColor: String(process.env.STANDBY_COLOR || '0x0b1f3a'),
  standbySize: String(process.env.STANDBY_SIZE || '1280x720'),
  standbyFps: Number(process.env.STANDBY_FPS || 25),
  standbyBitrate: String(process.env.STANDBY_BITRATE || '600k'),
};

const STATE_DIR = path.join(cfg.dataDir, 'dist');
const STATE_FILE = path.join(STATE_DIR, 'state.json');
const LOG_DIR = path.join(STATE_DIR, 'logs');
const LOG_FILE = path.join(LOG_DIR, 'distribution.log');

function fatal(msg) {
  process.stderr.write(JSON.stringify({ ts: new Date().toISOString(), svc: 'distribution', event: 'fatal', error: msg }) + '\n');
  process.exit(1);
}

if (!cfg.password) fatal('DIST_PASSWORD is required and must not be empty');
if (cfg.password.length < 6) fatal('DIST_PASSWORD must be at least 6 characters');

for (const d of [STATE_DIR, LOG_DIR]) {
  try { fs.mkdirSync(d, { recursive: true }); } catch (e) { fatal('cannot create ' + d + ': ' + e.message); }
}

// ---------------------------------------------------------------- logging --
const ring = [];
function sanitize(text) {
  let out = String(text);
  for (const d of state.destinations) {
    if (d.key && d.key.length >= 4) out = out.split(d.key).join('***');
  }
  return out;
}
function log(event, fields) {
  const line = Object.assign({ ts: new Date().toISOString(), svc: 'distribution', event }, fields || {});
  const text = sanitize(JSON.stringify(line));
  ring.push(text);
  if (ring.length > 400) ring.shift();
  process.stdout.write(text + '\n');
  try { fs.appendFileSync(LOG_FILE, text + '\n'); } catch (e) { /* log dir full: keep running */ }
}
function rotateLog() {
  try {
    const st = fs.statSync(LOG_FILE);
    if (st.size > 2 * 1024 * 1024) fs.renameSync(LOG_FILE, LOG_FILE + '.1');
  } catch (e) { /* no file yet */ }
}

// ------------------------------------------------------------------ state --
function defaults() {
  return {
    version: 1,
    running: true,
    destinations: [
      { id: 'youtube', name: 'YouTube', url: 'rtmp://a.rtmp.youtube.com/live2', key: '', enabled: false },
      { id: 'facebook', name: 'Facebook', url: 'rtmps://live-api-s.facebook.com:443/rtmp', key: '', enabled: false },
    ],
  };
}
function load() {
  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const d = JSON.parse(raw);
    if (!Array.isArray(d.destinations)) d.destinations = [];
    if (typeof d.running !== 'boolean') d.running = true;
    return d;
  } catch (e) {
    return defaults();
  }
}
function save() {
  const tmp = STATE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, STATE_FILE);
  try { fs.chmodSync(STATE_FILE, 0o600); } catch (e) {}
}

const state = load();
let source = { available: false, path: '', url: '', since: 0 };
let pendingPath = null;
let startedAt = Date.now();

function maskKey(k) {
  if (!k) return '';
  if (k.length <= 6) return '***';
  return k.slice(0, 3) + '***' + k.slice(-2);
}
function destUrl(d) {
  const base = d.url.endsWith('/') ? d.url : d.url + '/';
  return base + d.key;
}
function publicDest(d, bs) {
  const p = (bs && bs.destinations && bs.destinations[d.id]) || null;
  return {
    id: d.id,
    name: d.name,
    url: d.url,
    key_masked: maskKey(d.key),
    has_key: Boolean(d.key),
    enabled: Boolean(d.enabled),
    mode: p ? p.mode : 'idle',
    process: p ? p.process : 'stopped',
    pid: p ? p.pid : null,
    restarts: p ? p.restarts : 0,
    bytes_pushed: p ? p.bytes : 0,
    last_error: p ? p.last_error : '',
  };
}

// ------------------------------------------------------- source discovery --
function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { timeout: 3000 }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; if (body.length > 2e6) req.destroy(); });
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error('status ' + res.statusCode));
        try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
      });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

async function discover() {
  if (cfg.sourcePath) {
    const url = cfg.rtmp + '/' + cfg.sourcePath.replace(/^\/+/, '');
    if (!source.available || source.url !== url) {
      source = { available: true, path: cfg.sourcePath, url, since: Date.now() };
      log('source_fixed', { path: cfg.sourcePath });
    }
    return;
  }
  try {
    const data = await httpGetJson(cfg.api + '/v3/paths/list');
    const live = (data.items || []).filter((i) => i.ready && i.source && i.source.type === 'rtmpConn');
    if (!live.length) {
      if (source.available) log('source_gone', { path: source.path });
      source = { available: false, path: '', url: '', since: 0 };
      return;
    }
    live.sort((a, b) => String(a.availableTime || '').localeCompare(String(b.availableTime || '')));
    const pick = live[live.length - 1];
    const url = cfg.rtmp + '/' + pick.name;
    const current = live.find((p) => p.name === source.path);
    const currentHasPublisher = Boolean(current && current.source && current.source.type === 'rtmpConn');
    const sinceSwitch = Date.now() - (source.since || 0);
    if (!source.available) {
      source = { available: true, path: pick.name, url, since: Date.now() };
      log('source_live', { path: pick.name, tracks: (pick.tracks || []).join(',') });
    } else if (!currentHasPublisher && sinceSwitch > 5000) {
      // the path we were pulling lost its publisher (or vanished): move to the
      // newest live path, but never faster than once every 5s
      log('source_switch', { from: source.path, to: pick.name, reason: current ? 'publisher_gone' : 'path_gone' });
      pendingPath = null;
      source = { available: true, path: pick.name, url, since: Date.now() };
      log('source_live', { path: pick.name, tracks: (pick.tracks || []).join(',') });
    }
    if (broker && pick && pick.tracks2) {
      const v = (pick.tracks2 || []).find((t) => t.codec && /H264|H265|HEVC/i.test(t.codec));
      if (v && v.codecProps && v.codecProps.width) {
        broker.setLiveParams({ width: v.codecProps.width, height: v.codecProps.height, fps: cfg.standbyFps });
      }
    }
  } catch (e) {
    if (source.available) log('source_lost', { reason: sanitize(e.message) });
    source = { available: false, path: '', url: '', since: 0 };
  }
}

// ------------------------------------------------------- single-pull broker --
// One ffmpeg pulls the source; every destination is a separate ffmpeg reading
// the shared pipe on stdin. See broker.js.
let broker = null;

function brokerStatus() {
  if (!broker) return { reader: { process: 'stopped', pid: null, restarts: 0, buffered_bytes: 0, has_headers: false }, destinations: {} };
  return broker.status();
}

function ensureBroker() {
  if (!broker) {
    broker = new Broker({
      ffmpeg: cfg.ffmpeg,
      sourceUrl: source.url || '',
      ringBytes: cfg.ringBytes,
      log: (event, fields) => log(event, fields),
      standby: {
        dir: cfg.dataDir,
        text: cfg.standbyText,
        font: cfg.standbyFont,
        color: cfg.standbyColor,
        size: cfg.standbySize,
        fps: cfg.standbyFps,
        bitrate: cfg.standbyBitrate,
      },
    });
    log('broker_start', { source_path: source.path || null, ring_bytes: cfg.ringBytes });
  }
  return broker;
}

function stopBroker(reason) {
  if (!broker) return;
  broker.stop();
  broker = null;
  log('broker_stop', { reason });
}

// thin wrappers kept for the call sites that manage one destination
function startDest(d) {
  if (!broker) return;
  if (broker.dests.has(d.id)) broker.setUrl(d.id, destUrl(d));
  else broker.addDest(d.id, destUrl(d));
}
function stopDest(d, reason) {
  if (broker) broker.removeDest(d.id);
}
function stopAll(reason) {
  if (broker) for (const d of state.destinations) broker.removeDest(d.id);
}

let shuttingDown = false;

function reconcile() {
  if (shuttingDown) return;
  if (!state.running) { stopBroker('panel_stop'); return; }
  const active = state.destinations.filter((d) => d.enabled && d.key);
  if (!active.length) { stopBroker('no_destinations'); return; }

  const b = ensureBroker();
  for (const d of active) {
    if (!b.dests.has(d.id)) b.addDest(d.id, destUrl(d));
    else b.setUrl(d.id, destUrl(d));
  }
  for (const d of state.destinations) {
    if ((!d.enabled || !d.key) && b.dests.has(d.id)) b.removeDest(d.id);
  }

  if (source.available && source.url) b.setSource(source.url);
  else if (!source.available) b.sourceLost();
}

// ---------------------------------------------------------------- helpers --
const sessions = new Map(); // token -> { csrf, at }
const loginAttempts = new Map(); // ip -> [timestamps]
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const LOGIN_MAX = 8;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;

function newSession() {
  const token = crypto.randomBytes(24).toString('hex');
  const csrf = crypto.randomBytes(24).toString('hex');
  sessions.set(token, { csrf, at: Date.now() });
  return { token, csrf };
}
function sessionOf(req) {
  const raw = req.headers.cookie || '';
  const m = raw.match(/(?:^|;\s*)dist=([a-f0-9]{48})/);
  if (!m) return null;
  const s = sessions.get(m[1]);
  if (!s) return null;
  if (Date.now() - s.at > SESSION_TTL_MS) { sessions.delete(m[1]); return null; }
  return s;
}
function authed(req) { return Boolean(sessionOf(req)); }

function clientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim().replace(/^::ffff:/, '');
}
function loginBlocked(ip) {
  const now = Date.now();
  const arr = (loginAttempts.get(ip) || []).filter((t) => now - t < LOGIN_WINDOW_MS);
  loginAttempts.set(ip, arr);
  return arr.length >= LOGIN_MAX;
}
function noteLoginFail(ip) {
  const arr = loginAttempts.get(ip) || [];
  arr.push(Date.now());
  loginAttempts.set(ip, arr);
}
// Same-origin check: a browser sends Origin on cross-site POSTs. A request with
// no Origin (curl, same-origin form) is allowed and still needs the CSRF token.
function originOk(req) {
  const o = req.headers.origin;
  if (!o) return true;
  try {
    const u = new URL(o);
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    return u.host === host;
  } catch (e) { return false; }
}
function cookieFlags(req) {
  const https = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' || Boolean(req.socket.encrypted);
  return https ? '; Secure' : '';
}
function send(res, code, body, type) {
  res.writeHead(code, { 'content-type': type || 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve) => {
    let b = '';
    req.on('data', (c) => { b += c; if (b.length > 1e5) req.destroy(); });
    req.on('end', () => {
      const type = String(req.headers['content-type'] || '');
      if (type.includes('application/x-www-form-urlencoded')) {
        const out = {};
        for (const pair of b.split('&')) {
          if (!pair) continue;
          const i = pair.indexOf('=');
          const k = decodeURIComponent((i < 0 ? pair : pair.slice(0, i)).replace(/\+/g, ' '));
          const v = i < 0 ? '' : decodeURIComponent(pair.slice(i + 1).replace(/\+/g, ' '));
          out[k] = v;
        }
        return resolve(out);
      }
      try { resolve(JSON.parse(b || '{}')); } catch (e) { resolve({}); }
    });
  });
}

// --------------------------------------------------------------------- UI --
const PAGE = (logged) => `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>لوحة التوزيع</title>
<style>
:root{--navy:#0b1f3a;--gold:#c9a227;--bg:#0e1526;--card:#152039;--txt:#e9eef8;--mut:#93a3bf}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,"Segoe UI",Tahoma,sans-serif;background:var(--bg);color:var(--txt)}
header{background:var(--navy);border-bottom:3px solid var(--gold);padding:14px 20px;display:flex;justify-content:space-between;align-items:center}
h1{font-size:18px;margin:0}main{padding:18px;max-width:980px;margin:0 auto}
.card{background:var(--card);border:1px solid #24314f;border-radius:10px;padding:14px;margin-bottom:14px}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.pill{padding:3px 9px;border-radius:99px;font-size:12px;border:1px solid #33415f}
.on{background:#12351f;border-color:#1f6b3a;color:#8ff0b0}.off{background:#3a1420;border-color:#7a2740;color:#ffb3c4}
button{background:var(--gold);color:#12100a;border:0;border-radius:7px;padding:8px 14px;font-weight:700;cursor:pointer}
button.ghost{background:transparent;color:var(--txt);border:1px solid #3a4a6b}
input{background:#0b1220;border:1px solid #2a3a5e;color:var(--txt);border-radius:7px;padding:8px;width:100%}
label{font-size:12px;color:var(--mut);display:block;margin-bottom:4px}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:right;padding:8px;border-bottom:1px solid #223050}
pre{background:#0a1020;border:1px solid #223050;border-radius:8px;padding:10px;max-height:260px;overflow:auto;font-size:12px;white-space:pre-wrap}
.mut{color:var(--mut);font-size:12px}
</style></head><body>
<header><h1>لوحة التوزيع — خدمة مستقلة</h1><div id="hd" class="mut"></div></header>
<main>
${logged ? `
<div class="card"><div class="row" style="justify-content:space-between">
  <div><div class="mut">حالة التوزيع</div><div id="st" class="row" style="margin-top:6px"></div></div>
  <div class="row"><button id="start">تشغيل</button><button class="ghost" id="stop">إيقاف</button><button class="ghost" id="logout">خروج</button></div>
</div></div>
<div class="card"><div class="mut" style="margin-bottom:8px">المقاصد</div>
<table><thead><tr><th>المقصد</th><th>الحالة</th><th>مفتاح</th><th>محاولات</th><th></th></tr></thead><tbody id="dests"></tbody></table>
<div class="row" style="margin-top:12px"><input id="dname" placeholder="اسم المقصد (مثلاً YouTube)" style="max-width:220px">
<input id="durl" placeholder="rtmp://..." style="max-width:320px"><input id="dkey" placeholder="stream key" style="max-width:220px">
<button id="add">إضافة</button></div>
<div class="mut" style="margin-top:6px">المفتاح بيتخزن في state.json بصلاحيات 600 ومش بيظهر في اللوج.</div></div>
<div class="card"><div class="mut">آخر السجلات</div><pre id="logs"></pre></div>
<script>
let CSRF='';
const j=async(u,o)=>{o=o||{};o.headers=Object.assign({'content-type':'application/json','x-csrf':CSRF},o.headers||{});const r=await fetch(u,o);return r.json()};
async function refresh(){const s=await j('/api/status');CSRF=s.csrf||CSRF;
 document.getElementById('hd').textContent='مدة التشغيل: '+s.uptime_s+' ث';
 document.getElementById('st').innerHTML='<span class="pill '+(s.running?'on':'off')+'">'+(s.running?'شغالة':'موقوفة')+'</span>'+
  '<span class="pill '+(s.source.available?'on':'off')+'">المصدر: '+(s.source.available?('متاح — '+s.source.path):'غير متاح')+'</span>'+
  '<span class="pill '+(s.mediator.reachable?'on':'off')+'">الوسيط: '+(s.mediator.reachable?'متصل':'غير متصل')+'</span>';
 document.getElementById('dests').innerHTML=s.destinations.map(d=>'<tr><td>'+d.name+'<div class="mut">'+d.url+'</div></td>'+
  '<td><span class="pill '+(d.process==='running'?'on':'off')+'">'+(d.process==='running'?'يعمل':'متوقف')+'</span></td>'+
  '<td>'+d.key_masked+'</td><td>'+d.restarts+'</td>'+
  '<td><button class="ghost" onclick="tog(\\''+d.id+'\\')">'+(d.enabled?'إيقاف':'تفعيل')+'</button></td></tr>').join('');
 const l=await j('/api/logs?lines=40');document.getElementById('logs').textContent=l.lines.join('\\n');}
async function tog(id){const s=await j('/api/status');const d=s.destinations.find(x=>x.id===id);
 await j('/api/destinations/'+id,{method:'POST',body:JSON.stringify({enabled:!d.enabled})});refresh()}
document.getElementById('start').onclick=async()=>{await j('/api/control',{method:'POST',body:JSON.stringify({action:'start'})});refresh()};
document.getElementById('stop').onclick=async()=>{await j('/api/control',{method:'POST',body:JSON.stringify({action:'stop'})});refresh()};
document.getElementById('logout').onclick=async()=>{await j('/api/logout',{method:'POST'});location.reload()};
document.getElementById('add').onclick=async()=>{const name=dname.value.trim(),url=durl.value.trim(),key=dkey.value.trim();
 if(!name||!url)return;await j('/api/destinations',{method:'POST',body:JSON.stringify({name,url,key})});
 dname.value=durl.value=dkey.value='';refresh()};
refresh();setInterval(refresh,3000);
</script>` : `
<div class="card"><div class="mut" style="margin-bottom:8px">دخول لوحة التوزيع</div>
<form method="post" action="/login"><label>كلمة السر</label><input type="password" name="password" autofocus>
<div style="margin-top:10px"><button type="submit">دخول</button></div></form>
<div id="err" class="mut" style="margin-top:8px;color:#ffb3c4"></div></div>`}
</main></body></html>`;

// -------------------------------------------------------------- http app --
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;

  if (req.method === 'GET' && p === '/healthz') {
    return send(res, 200, { ok: true, running: state.running, source: source.available, uptime_s: Math.round((Date.now() - startedAt) / 1000) });
  }
  if (req.method === 'GET' && p === '/') return send(res, 200, PAGE(authed(req)), 'text/html; charset=utf-8');

  if (req.method === 'POST' && p === '/login') {
    if (!originOk(req)) { log('login_fail', { reason: 'origin' }); return send(res, 403, { error: 'bad_origin' }); }
    const ip = clientIp(req);
    if (loginBlocked(ip)) {
      log('login_fail', { reason: 'rate_limited', ip });
      return send(res, 429, PAGE(false).replace('<div id="err" class="mut" style="margin-top:8px;color:#ffb3c4"></div>', '<div id="err" class="mut" style="margin-top:8px;color:#ffb3c4">محاولات كتير — استنى 10 دقايق</div>'), 'text/html; charset=utf-8');
    }
    const body = await readBody(req);
    const pw = typeof body.password === 'string' ? body.password : '';
    if (pw && pw.length === cfg.password.length && crypto.timingSafeEqual(Buffer.from(pw), Buffer.from(cfg.password))) {
      const { token } = newSession();
      res.writeHead(302, { 'set-cookie': 'dist=' + token + '; Path=/; HttpOnly; SameSite=Lax' + cookieFlags(req), location: '/' });
      log('login_ok', { ip });
      return res.end();
    }
    noteLoginFail(ip);
    log('login_fail', { reason: 'bad_password', ip });
    return send(res, 401, PAGE(false).replace('<div id="err" class="mut" style="margin-top:8px;color:#ffb3c4"></div>', '<div id="err" class="mut" style="margin-top:8px;color:#ffb3c4">كلمة السر غلط</div>'), 'text/html; charset=utf-8');
  }

  const sess = sessionOf(req);
  if (!sess) return send(res, 401, { error: 'unauthorized' });

  if (req.method === 'POST') {
    if (!originOk(req)) { log('request_blocked', { reason: 'origin', path: p }); return send(res, 403, { error: 'bad_origin' }); }
    const tok = String(req.headers['x-csrf'] || '');
    if (!tok || tok.length !== sess.csrf.length || !crypto.timingSafeEqual(Buffer.from(tok), Buffer.from(sess.csrf))) {
      log('request_blocked', { reason: 'csrf', path: p });
      return send(res, 403, { error: 'bad_csrf' });
    }
  }

  if (req.method === 'POST' && p === '/api/logout') {
    const raw = req.headers.cookie || '';
    const m = raw.match(/dist=([a-f0-9]{48})/);
    if (m) sessions.delete(m[1]);
    res.writeHead(200, { 'set-cookie': 'dist=; Path=/; Max-Age=0' + cookieFlags(req), 'content-type': 'application/json' });
    return res.end('{"ok":true}');
  }

  if (req.method === 'GET' && p === '/api/status') {
    let reachable = false;
    try { await httpGetJson(cfg.api + '/v3/paths/list'); reachable = true; } catch (e) { reachable = false; }
    const bs = brokerStatus();
    return send(res, 200, {
      csrf: sess.csrf,
      running: state.running,
      uptime_s: Math.round((Date.now() - startedAt) / 1000),
      mediator: { api: cfg.api, rtmp: cfg.rtmp, reachable },
      source: { available: source.available, path: source.path, since: source.since },
      destinations: state.destinations.map((d) => publicDest(d, bs)),
      pull: bs.reader,
    });
  }

  if (req.method === 'GET' && p === '/api/logs') {
    const n = Math.max(1, Math.min(400, Number(url.searchParams.get('lines') || 60)));
    return send(res, 200, { lines: ring.slice(-n) });
  }

  if (req.method === 'POST' && p === '/api/control') {
    const body = await readBody(req);
    const action = String(body.action || '');
    if (action === 'stop') { state.running = false; save(); log('control', { action }); }
    else if (action === 'start') { state.running = true; save(); log('control', { action }); }
    else if (action === 'restart') { log('control', { action }); for (const d of state.destinations) stopDest(d, 'manual_restart'); }
    else return send(res, 400, { error: 'bad_action' });
    reconcile();
    return send(res, 200, { ok: true, running: state.running });
  }

  if (req.method === 'POST' && p === '/api/destinations') {
    const body = await readBody(req);
    const name = String(body.name || '').trim();
    const destUrlIn = String(body.url || '').trim();
    const key = String(body.key || '').trim();
    if (!name || !/^r?tmps?:\/\//.test(destUrlIn)) return send(res, 400, { error: 'bad_destination' });
    const existing = state.destinations.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      existing.url = destUrlIn;
      if (key) existing.key = key;
      existing.enabled = true;
      save();
      log('dest_updated', { dest: existing.name, via: 'add' });
      stopDest(existing, 'config_changed');
      setTimeout(() => { if (state.running && existing.enabled) startDest(existing); }, 400);
      reconcile();
      return send(res, 200, { ok: true, id: existing.id, updated: true });
    }
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) + '-' + crypto.randomBytes(2).toString('hex');
    state.destinations.push({ id, name, url: destUrlIn, key, enabled: true });
    save();
    log('dest_added', { dest: name });
    reconcile();
    return send(res, 200, { ok: true, id });
  }

  const mDest = p.match(/^\/api\/destinations\/([\w-]+)$/);
  if (mDest && req.method === 'POST') {
    const d = state.destinations.find((x) => x.id === mDest[1]);
    if (!d) return send(res, 404, { error: 'not_found' });
    const body = await readBody(req);
    let changed = false;
    if (typeof body.enabled === 'boolean') d.enabled = body.enabled;
    if (typeof body.name === 'string' && body.name.trim()) d.name = body.name.trim();
    if (typeof body.url === 'string' && /^r?tmps?:\/\//.test(body.url.trim()) && body.url.trim() !== d.url) { d.url = body.url.trim(); changed = true; }
    if (typeof body.key === 'string' && body.key.trim() && body.key.trim() !== d.key) { d.key = body.key.trim(); changed = true; }
    save();
    log('dest_updated', { dest: d.name, enabled: d.enabled, config_changed: changed });
    // a changed url/key applies to this destination only: restart just this one
    if (changed) {
      stopDest(d, 'config_changed');
      setTimeout(() => { if (state.running && d.enabled) startDest(d); }, 400);
    }
    reconcile();
    return send(res, 200, { ok: true });
  }
  if (mDest && req.method === 'DELETE') {
    const i = state.destinations.findIndex((x) => x.id === mDest[1]);
    if (i < 0) return send(res, 404, { error: 'not_found' });
    const [d] = state.destinations.splice(i, 1);
    stopDest(d, 'deleted');
    if (broker) broker.removeDest(d.id);
    save();
    log('dest_deleted', { dest: d.name });
    return send(res, 200, { ok: true });
  }

  send(res, 404, { error: 'not_found' });
});

// ------------------------------------------------------------------- boot --
log('boot', {
  port: cfg.port,
  mediator_api: cfg.api,
  mediator_rtmp: cfg.rtmp,
  source_path_override: Boolean(cfg.sourcePath),
  destinations: state.destinations.length,
  running: state.running,
  state_file: STATE_FILE,
});

setInterval(() => { rotateLog(); }, 60000);

async function tick() {
  await discover();
  reconcile();
}

tick().catch((e) => log('tick_error', { error: sanitize(e.message) }));
setInterval(() => { tick().catch((e) => log('tick_error', { error: sanitize(e.message) })); }, cfg.pollMs);

server.listen(cfg.port, () => log('listening', { port: cfg.port }));

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    log('shutdown', { signal: sig });
    shuttingDown = true;
    stopBroker('shutdown');
    setTimeout(() => process.exit(0), 1200);
  });
}
