'use strict';

/*
 * entrypoint.js — يشغّل الأجزاء التلاتة جوه حاوية واحدة على خدمة Railway واحدة:
 *
 *   mediamtx      (داخلي)   rtmp 127.0.0.1:1935 · api 127.0.0.1:9997
 *   ingest        (داخلي)   rtmp 0.0.0.0:1936  ← ده اللي TCP proxy بيوصله
 *   distribution  (عام)     0.0.0.0:8080       ← الدومين والـ/healthz
 *
 * كل عملية ليها اسم، وخرجها بيتطبع بسطر مبدوء باسمها، ولو وقعت بتترجع تلقائيًا
 * بتراجع بسيط. لو distribution وقع أكتر من الحد، الحاوية بتخرج بكود خطأ عشان
 * Railway يعيد تشغيلها. SIGTERM بيقفل التلاتة بالترتيب.
 */

const { spawn } = require('node:child_process');
const path = require('node:path');

const APP = __dirname;
const isTTY = process.stdout.isTTY;

function say(prefix, line) {
  if (isTTY) process.stdout.write('[' + prefix + '] ' + line + '\n');
  else process.stdout.write(JSON.stringify({ ts: new Date().toISOString(), svc: prefix, line }) + '\n');
}

// ---- الإعدادات: كل حاجة من متغيرات Railway، ومفيش أسرار افتراضية -------------
// كل الأرقام بتتقرأ بأمان: أي قيمة غلط بترجع للافتراضي بدل ما توقّع الحاوية.
function numOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n < 65536 ? n : fallback;
}

const cfg = {
  obsPassword: String(process.env.OBS_PASSWORD || ''),
  distPassword: String(process.env.DIST_PASSWORD || ''),
  rtmpPort: numOr(process.env.RTMP_PORT, 1936),
  upstreamHost: process.env.UPSTREAM_HOST || '127.0.0.1',
  upstreamPort: numOr(process.env.UPSTREAM_PORT, 1935),
  mediamtxApi: process.env.MEDIAMTX_API || 'http://127.0.0.1:9997',
  mediamtxRtmp: process.env.MEDIAMTX_RTMP || 'rtmp://127.0.0.1:1935',
  port: numOr(process.env.PORT, 8080),
  dataDir: process.env.DATA_DIR || '/data',
  mediamtxBin: process.env.MEDIAMTX_BIN || 'mediamtx',
  mediamtxConf: process.env.MEDIAMTX_CONF || defaultMtxConf()
};

// مفيش خروج بسبب أي إعداد: الحاوية بتقوم على أي حال، وأي مشكلة بتتكتب في اللوج
// وبتظهر في اللوحة. الحاوية اللي بتقف بتخلي الموقع كله واقع.
if (cfg.rtmpPort === cfg.upstreamPort) {
  const moved = cfg.upstreamPort + 1;
  say('entrypoint', 'تحذير: RTMP_PORT نفس UPSTREAM_PORT (' + cfg.rtmpPort + ') — بنقل الاستقبال لـ' + moved);
  cfg.rtmpPort = moved;
}

// /data لازم يكون موجود: عليه الإعدادات المشتركة وحالة اللوحة
try {
  require('node:fs').mkdirSync(require('node:path').join(cfg.dataDir, 'shared'), { recursive: true });
} catch (e) {
  say('entrypoint', 'تحذير: مش قادر أعمل مجلد البيانات ' + cfg.dataDir + ' — ' + (e && e.message ? e.message : e));
}

// الإعداد بيتنسخ لـ/app/mediamtx.yml في الصورة، وفي الريبو مكانه mediamtx/mediamtx.yml
function defaultMtxConf() {
  const candidates = [path.join(APP, 'mediamtx.yml'), path.join(APP, 'mediamtx', 'mediamtx.yml')];
  for (const c of candidates) {
    try { if (require('node:fs').existsSync(c)) return c; } catch { /* ignore */ }
  }
  return candidates[0];
}

const children = new Map();
const restarts = new Map(); // اسم الخدمة -> عدد مرات إعادة التشغيل
let shuttingDown = false;
let distCrashes = 0;

function start(name, bin, args, env, opts) {
  const o = opts || {};
  const child = spawn(bin, args, {
    env: Object.assign({}, process.env, env || {}),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const rec = { name, child, bin, args, env, startedAt: Date.now(), critical: !!o.critical, maxRestarts: o.maxRestarts == null ? 5 : o.maxRestarts };
  children.set(name, rec);

  const pipe = (stream, kind) => {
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

  child.on('error', (e) => {
    say(name, 'spawn error: ' + (e && e.message ? e.message : e));
  });

  child.on('exit', (code, signal) => {
    children.delete(name);
    if (shuttingDown) return;
    const why = 'exit code=' + code + (signal ? ' signal=' + signal : '');
    say(name, why);
    if (rec.critical && o.onCrash) {
      o.onCrash(rec, code, signal);
      return;
    }
    const done = (restarts.get(name) || 0) + 1;
    restarts.set(name, done);
    if (done === rec.maxRestarts + 1) {
      // بنقولها مرة واحدة، وبنسيب الحاوية شغالة: إيقاف الحاوية بيوقّع الموقع كله
      say(name, 'توقف ' + done + ' مرات — هفضل أحاول أعيد تشغيله');
    }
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
  const kids = Array.from(children.values());
  for (const rec of kids) {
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

// ---- ١. mediamtx: الوسيط الداخلي ------------------------------------------
start('mediamtx', cfg.mediamtxBin, [cfg.mediamtxConf], {}, { critical: true, maxRestarts: 10 });

// ---- ٢. ingest: مستقبل OBS (على بورت مختلف عن mediamtx) -------------------
start('ingest', process.execPath, [path.join(APP, 'ingest', 'ingest.js')], {
  RTMP_PORT: String(cfg.rtmpPort),
  PORT: '0',
  UPSTREAM_HOST: cfg.upstreamHost,
  UPSTREAM_PORT: String(cfg.upstreamPort),
  DATA_DIR: cfg.dataDir,
  OBS_PASSWORD: cfg.obsPassword
}, { critical: true, maxRestarts: 10 });

// ---- ٣. distribution: اللوحة العامة --------------------------------------
function startDist() {
  start('dist', process.execPath, [path.join(APP, 'distribution', 'server.js')], {
    PORT: String(cfg.port),
    DATA_DIR: cfg.dataDir,
    DIST_PASSWORD: cfg.distPassword,
    MEDIAMTX_API: cfg.mediamtxApi,
    MEDIAMTX_RTMP: cfg.mediamtxRtmp
  }, {
    critical: true,
    maxRestarts: 0,
    onCrash: () => {
      distCrashes += 1;
      if (distCrashes === 3) say('dist', 'وقع ' + distCrashes + ' مرات — هفضل أحاول، الحاوية مش هتقف');
      const wait = Math.min(10000, 1000 * distCrashes);
      say('dist', 'هعيد تشغيله بعد ' + wait + 'ms (محاولة ' + distCrashes + ')');
      setTimeout(() => { if (!shuttingDown) startDist(); }, wait);
    }
  });
}
startDist();

say('entrypoint', 'بدأ: mediamtx 1935/9997 داخلي · ingest ' + cfg.rtmpPort + ' · distribution ' + cfg.port);
say('entrypoint', 'مصدر كلمة السر: ' + (cfg.distPassword ? 'متغير DIST_PASSWORD (بيغلب اللوحة)' : 'اللوحة (أول دخول بيطلب تحديدها)')
  + ' · مصدر مفتاح البث: ' + (cfg.obsPassword ? 'متغير OBS_PASSWORD (بيغلب اللوحة)' : 'اللوحة')
  + ' · بيانات: ' + cfg.dataDir);

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => shutdown(sig, 0));
}
// خطأ غير متوقع في الحاوية نفسها: بنسجله وبنسيب الحاوية شغالة. إيقافها بيوقّع الموقع.
process.on('uncaughtException', (e) => {
  say('entrypoint', 'خطأ غير متوقع: ' + (e && e.stack ? e.stack.split('\n')[0] : e));
});
process.on('unhandledRejection', (e) => {
  say('entrypoint', 'رفض غير معالج: ' + (e && e.message ? e.message : e));
});
