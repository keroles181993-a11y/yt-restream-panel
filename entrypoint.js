'use strict';

/*
 * entrypoint.js — حاوية واحدة فيها أربع عمليات:
 *
 *   اللوحة القديمة   node server.js      0.0.0.0:PANEL_PORT (8080)  ← الدومين و/healthz
 *   mediamtx        الوسيط              127.0.0.1:1935 · api 127.0.0.1:9997   (داخلي)
 *   ingest          استقبال OBS         0.0.0.0:RTMP_PORT (1936)  ← TCP proxy بيوصله
 *   distribution    لوحة OBS الجديدة    127.0.0.1:OBS_PORT (18080) ← اللوحة القديمة بتعمل لها بروكسي على /obs
 *
 * قواعد ثابتة:
 *  - بورت اللوحة القديمة بيتقرا من PANEL_PORT (افتراضي 8080) ومش من PORT، لأن Railway
 *    بيحط PORT لما يتضاف TCP proxy (حصل فعلًا: PORT=1936 وقع الموقع 21 ساعة).
 *  - بيانات النظام الجديد كلها في <DATA_DIR>/obs، ومفيش أي كتابة في ملفات اللوحة القديمة.
 *  - أي عملية وقعت بتترجع، والحاوية نفسها مبتقفش.
 */

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const APP = __dirname;
const isTTY = process.stdout.isTTY;

function say(prefix, line) {
  if (isTTY) process.stdout.write('[' + prefix + '] ' + line + '\n');
  else process.stdout.write(JSON.stringify({ ts: new Date().toISOString(), svc: prefix, line }) + '\n');
}

function numOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n < 65536 ? n : fallback;
}

const cfg = {
  panelPort: numOr(process.env.PANEL_PORT, 8080),
  obsPort: numOr(process.env.OBS_PORT, 18080),
  rtmpPort: numOr(process.env.RTMP_PORT, 1936),
  upstreamHost: process.env.UPSTREAM_HOST || '127.0.0.1',
  upstreamPort: numOr(process.env.UPSTREAM_PORT, 1935),
  mediamtxApi: process.env.MEDIAMTX_API || 'http://127.0.0.1:9997',
  mediamtxRtmp: process.env.MEDIAMTX_RTMP || 'rtmp://127.0.0.1:1935',
  // بيانات اللوحة القديمة كما هي، وبيانات النظام الجديد في مجلد فرعي لا يتعارض معها
  dataDir: process.env.DATA_DIR || '/data',
  mediamtxBin: process.env.MEDIAMTX_BIN || 'mediamtx',
  mediamtxConf: process.env.MEDIAMTX_CONF || defaultMtxConf(),
};
cfg.obsDataDir = path.join(cfg.dataDir, 'obs');

// الإعداد بيتنسخ لـ/app/mediamtx.yml في الصورة، وفي الريبو مكانه mediamtx/mediamtx.yml
function defaultMtxConf() {
  const candidates = [path.join(APP, 'mediamtx.yml'), path.join(APP, 'mediamtx', 'mediamtx.yml')];
  for (const c of candidates) {
    try { if (fs.existsSync(c)) return c; } catch { /* ignore */ }
  }
  return candidates[0];
}

if (cfg.rtmpPort === cfg.upstreamPort) {
  const moved = cfg.upstreamPort + 1;
  say('entrypoint', 'تحذير: RTMP_PORT نفس UPSTREAM_PORT (' + cfg.rtmpPort + ') — بنقل الاستقبال لـ' + moved);
  cfg.rtmpPort = moved;
}

try {
  fs.mkdirSync(path.join(cfg.obsDataDir, 'shared'), { recursive: true });
} catch (e) {
  say('entrypoint', 'تحذير: مش قادر أعمل مجلد بيانات النظام الجديد ' + cfg.obsDataDir + ' — ' + (e && e.message ? e.message : e));
}

const children = new Map();
const restarts = new Map();
let shuttingDown = false;

function start(name, bin, args, env, opts) {
  const o = opts || {};
  const child = spawn(bin, args, {
    cwd: APP,
    env: Object.assign({}, process.env, env || {}),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const rec = { name, child, bin, args, env, opts: o, startedAt: Date.now() };
  children.set(name, rec);

  const pipe = (stream) => {
    let buf = '';
    stream.setEncoding('utf8');
    stream.on('data', (chunk) => {
      buf += chunk;
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const line of lines) if (line.trim()) say(name, line);
    });
    stream.on('end', () => { if (buf.trim()) say(name, buf); });
  };
  pipe(child.stdout);
  pipe(child.stderr);

  child.on('error', (e) => say(name, 'spawn error: ' + (e && e.message ? e.message : e)));

  child.on('exit', (code, signal) => {
    children.delete(name);
    if (shuttingDown) return;
    say(name, 'exit code=' + code + (signal ? ' signal=' + signal : ''));
    const done = (restarts.get(name) || 0) + 1;
    restarts.set(name, done);
    if (done === 5) say(name, 'وقع ' + done + ' مرات — هفضل أحاول، الحاوية مش هتقف');
    const wait = Math.min(10000, 500 * done);
    say(name, 'هعيد تشغيله بعد ' + wait + 'ms (محاولة ' + done + ')');
    setTimeout(() => { if (!shuttingDown) start(name, bin, args, env, o); }, wait);
  });

  return rec;
}

function shutdown(reason, code) {
  if (shuttingDown) return;
  shuttingDown = true;
  say('entrypoint', 'بوقف: ' + reason);
  for (const rec of Array.from(children.values())) {
    try { rec.child.kill('SIGTERM'); } catch { /* ignore */ }
  }
  const force = setTimeout(() => {
    for (const rec of Array.from(children.values())) {
      try { rec.child.kill('SIGKILL'); } catch { /* ignore */ }
    }
    process.exit(code == null ? 0 : code);
  }, 8000);
  const check = setInterval(() => {
    if (children.size === 0) { clearInterval(check); clearTimeout(force); process.exit(code == null ? 0 : code); }
  }, 200);
}

// ---- ١. اللوحة القديمة: هي اللي على الدومين، ومنها بروكسي /obs -----------
start('panel', process.execPath, [path.join(APP, 'server.js')], {
  PORT: String(cfg.panelPort),
  OBS_PORT: String(cfg.obsPort),
  DATA_DIR: cfg.dataDir,
}, {});

// ---- ٢. mediamtx: الوسيط الداخلي ----------------------------------------
start('mediamtx', cfg.mediamtxBin, [cfg.mediamtxConf], {}, {});

// ---- ٣. ingest: مستقبل OBS ----------------------------------------------
start('ingest', process.execPath, [path.join(APP, 'ingest', 'ingest.js')], {
  RTMP_PORT: String(cfg.rtmpPort),
  PORT: '0',
  UPSTREAM_HOST: cfg.upstreamHost,
  UPSTREAM_PORT: String(cfg.upstreamPort),
  DATA_DIR: cfg.obsDataDir,
}, {});

// ---- ٤. distribution: لوحة OBS الجديدة (loopback، اللوحة القديمة بتعملها بروكسي)
start('dist', process.execPath, [path.join(APP, 'distribution', 'server.js')], {
  PORT: String(cfg.obsPort),
  BIND_HOST: '127.0.0.1',
  BASE_PATH: '/obs',
  DATA_DIR: cfg.obsDataDir,
  MEDIAMTX_API: cfg.mediamtxApi,
  MEDIAMTX_RTMP: cfg.mediamtxRtmp,
}, {});

say('entrypoint', 'بدأ: اللوحة القديمة ' + cfg.panelPort + ' · ingest ' + cfg.rtmpPort
  + ' · لوحة OBS /obs → 127.0.0.1:' + cfg.obsPort
  + ' · mediamtx ' + cfg.upstreamPort + '/9997 داخلي · بيانات النظام الجديد ' + cfg.obsDataDir);
if (process.env.PORT && Number(process.env.PORT) !== cfg.panelPort) {
  say('entrypoint', 'ملاحظة: PORT=' + process.env.PORT + ' متجاهل — اللوحة القديمة بتسمع على PANEL_PORT=' + cfg.panelPort);
}

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => shutdown(sig, 0));
}
process.on('uncaughtException', (e) => {
  say('entrypoint', 'خطأ غير متوقع: ' + (e && e.stack ? e.stack.split('\n')[0] : e));
});
process.on('unhandledRejection', (e) => {
  say('entrypoint', 'رفض غير معالج: ' + (e && e.message ? e.message : e));
});
