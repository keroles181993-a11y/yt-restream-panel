'use strict';

// إدارة عملية ffmpeg وحالة البث.
//
// قواعد الحالة في V8:
// - مفيش «مباشر» غير لما ffmpeg يكتب بيانات فعلية للوجهات (بيانات التقدم بتثبت ده).
// - لو ffmpeg خرج بكود 0 يبقى البث خلص طبيعي، مش خطأ.
// - الإيقاف بيستنى خروج العملية بالكامل قبل ما الحالة ترجع Idle.
// - كل وجهة ليها حالتها لوحدها، والوجهة اللي مش بتستقبل بتتحسب فاشلة.
// - أي انقطاع بيعدّي على إعادة اتصال محدودة، وبعدها خطأ واضح.

const { spawn, execFileSync } = require('node:child_process');
const path = require('node:path');
const google = require('./google');
const store = require('./store');
const { fmtHHMM } = require('./time');
const { resolveFfmpeg } = require('./ffmpeg');
const overlay = require('./overlay');
const preview = require('./preview');
const errors = require('./errors');
const logsafe = require('./logsafe');

const LOG_MAX = 400;
const CONNECT_TIMEOUT_MS = Number(process.env.STREAM_CONNECT_TIMEOUT_MS || 30000);
const STALL_TIMEOUT_MS = Number(process.env.STREAM_STALL_TIMEOUT_MS || 30000);

function ffmpegVersion(bin) {
  try {
    const out = execFileSync(bin, ['-version'], { encoding: 'utf8', timeout: 5000 });
    return String(out).split('\n')[0].trim();
  } catch (e) {
    return 'مش قادر أشغّله: ' + logsafe.line(e.message, 120);
  }
}

// عنوان إدخال يوتيوب للدفع المباشر بمفتاح البث. قابل للتغيير للتجربة المحلية بس.
const DIRECT_BASE = process.env.YT_RTMP_BASE || 'rtmps://a.rtmp.youtube.com:443/live2'; // YT_RTMP_BASE للتجربة المحلية بس

const state = {
  status: 'idle', // idle | starting | connecting | live | reconnecting | stopping | error
  title: null,
  mode: null,
  sourceName: null,
  destinationName: null,
  broadcastId: null,
  streamId: null,
  watchUrl: null,
  startedAt: null,
  endAt: null,
  endedAt: null,
  error: null,
  errorCode: null,
  reason: null,
  overlay: null,
  legs: [],
  progress: null,
  stats: { disconnects: 0, attempts: 0, connectMs: null, bytesOut: 0 },
  log: []
};

let proc = null;
let endTimer = null;
let connectTimer = null;
let stallTimer = null;
let reconnectTimer = null;
let intentionalStop = false;
let starting = false;
let lastLaunch = null;
let copyFallbackDone = false;
let logSecrets = [];
let progressBuf = '';
let lastProgressAt = 0;
let currentBlock = {};

function scrub(line) {
  let t = logsafe.redact(String(line));
  for (const k of logSecrets) {
    if (k && k.length >= 4) t = t.split(k).join('********');
  }
  return t;
}

function addLog(line) {
  const text = scrub(String(line)).replace(/\s+$/, '');
  if (!text) return;
  const stamp = new Date().toISOString().slice(11, 19);
  for (const part of text.split('\n')) {
    if (!part.trim()) continue;
    state.log.push(stamp + ' ' + part);
  }
  if (state.log.length > LOG_MAX) state.log.splice(0, state.log.length - LOG_MAX);
}

function snapshot() {
  return {
    status: state.status,
    title: state.title,
    mode: state.mode,
    sourceName: state.sourceName,
    destinationName: state.destinationName,
    broadcastId: state.broadcastId,
    streamId: state.streamId,
    watchUrl: state.watchUrl,
    startedAt: state.startedAt ? state.startedAt.toISOString() : null,
    endAt: state.endAt ? state.endAt.toISOString() : null,
    endedAt: state.endedAt ? state.endedAt.toISOString() : null,
    error: state.error,
    errorCode: state.errorCode,
    reason: state.reason,
    overlay: state.overlay,
    legs: state.legs.map((l) => ({
      id: l.id, name: l.name, platform: l.platform, status: l.status, error: l.error,
      since: l.since || null, bytes: l.bytes || 0
    })),
    progress: state.progress ? Object.assign({}, state.progress) : null,
    stats: Object.assign({}, state.stats, {
      uptimeSec: state.startedAt && busy() ? Math.round((Date.now() - state.startedAt.getTime()) / 1000) : 0
    }),
    log: state.log.slice(-80)
  };
}

function busy() {
  return state.status === 'starting' || state.status === 'connecting' || state.status === 'live' ||
    state.status === 'reconnecting' || state.status === 'stopping';
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function clearTimers() {
  for (const t of [endTimer, connectTimer, stallTimer, reconnectTimer]) {
    if (t) clearTimeout(t);
  }
  endTimer = null; connectTimer = null; stallTimer = null; reconnectTimer = null;
}

// ---------- التحقق من مفاتيح الوجهات قبل أي محاولة ----------

// مفتاح البث: مش فاضي، مش فيه مسافات أو سطور، ومش رابط كامل اتحط بالغلط.
function keyProblem(key) {
  const k = String(key || '');
  if (!k.trim()) return 'مفيش مفتاح بث';
  if (/\s/.test(k)) return 'المفتاح فيه مسافات أو سطور — الزق المفتاح لوحده';
  if (k.length > 300) return 'المفتاح طويل جدًا، شكله رابط مش مفتاح';
  if (/^rtmps?:\/\//i.test(k) || /^https?:\/\//i.test(k)) return 'اللي محفوظ رابط سيرفر مش مفتاح بث';
  if (k.length < 8) return 'المفتاح قصير جدًا، شكله ناقص';
  return null;
}

function destinationProblem(d) {
  const keyIssue = keyProblem(d && d.key);
  if (keyIssue) return keyIssue;
  const url = String((d && d.serverUrl) || '').trim();
  if (!url) return 'مفيش عنوان سيرفر';
  if (!/^rtmps?:\/\//i.test(url)) return 'عنوان السيرفر لازم يبدأ بـ rtmp:// أو rtmps://';
  return null;
}

// ---------- أوامر ffmpeg ----------

// مخرج واحد أو أكتر: مخرج واحد = flv عادي، وأكتر من واحد = tee
// onfail=ignore معناه: لو وجهة وقعت، الباقي يكمل والبث ما يقفش
function outputSpec(targets) {
  if (targets.length === 1) return ['-f', 'flv', targets[0].target];
  return ['-f', 'tee', targets.map((t) => '[f=flv:onfail=ignore]' + t.target).join('|')];
}

// نقل من غير إعادة ترميز: -c copy. -re بيقرا المصدر بسرعة البث الحقيقية.
// البروتوكولات المسموحة لكل مدخل: المصدر شبكة بس، والصور ملفات بس
const SOURCE_PROTOCOLS = 'http,https,tcp,tls,rtmp,rtmps,rtsp,srt,udp,rtp';
const FILE_PROTOCOLS = 'file';

function copyArgs(sourceUrl, targets) {
  return ['-hide_banner', '-nostdin', '-loglevel', 'info', '-progress', 'pipe:1', '-stats_period', '2',
    '-rw_timeout', '15000000', '-protocol_whitelist', SOURCE_PROTOCOLS, '-re', '-i', sourceUrl, '-c', 'copy',
    '-map', '0:v:0?', '-map', '0:a:0?'].concat(outputSpec(targets));
}

// لما النقل المباشر مبيشتغلش مع أكتر من وجهة (ffmpeg بيرفض وسم الكوديك في tee)،
// بنعيد الترميز ترميز خفيف بدل ما البث يفشل. مش بنستخدمه غير لما النقل يفشل فعلًا.
function transcodeArgs(sourceUrl, targets) {
  return ['-hide_banner', '-nostdin', '-loglevel', 'info', '-progress', 'pipe:1', '-stats_period', '2',
    '-rw_timeout', '15000000', '-protocol_whitelist', SOURCE_PROTOCOLS, '-re', '-i', sourceUrl,
    '-map', '0:v:0?', '-map', '0:a:0?',
    '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'main',
    '-b:v', '1500k', '-maxrate', '1800k', '-bufsize', '3000k',
    '-g', '60', '-keyint_min', '60', '-sc_threshold', '0', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '96k', '-ar', '44100'].concat(outputSpec(targets));
}

// مسار الترميز على ٤٨٠: الصورة بتتصغّر، واللوجو والشريط بيتحرقوا فوقها
function encodeArgs(sourceUrl, targets, plan) {
  const args = ['-hide_banner', '-nostdin', '-loglevel', 'info', '-progress', 'pipe:1', '-stats_period', '2',
    '-rw_timeout', '15000000', '-re', '-i', sourceUrl];
  for (const input of plan.inputs) {
    args.push('-protocol_whitelist', FILE_PROTOCOLS, '-loop', '1', '-framerate', '30', '-i', input.path);
  }
  args.push(
    '-filter_complex', plan.filter,
    '-map', '[vout]',
    '-map', '0:a:0?',
    '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'main',
    '-b:v', '1000k', '-maxrate', '1200k', '-bufsize', '2000k',
    '-g', '60', '-keyint_min', '60', '-sc_threshold', '0', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '96k', '-ar', '44100',
    '-shortest'
  );
  return args.concat(outputSpec(targets));
}

function targetOf(d) {
  return {
    id: d.id,
    name: d.name,
    platform: d.platform,
    key: d.key,
    serverUrl: d.serverUrl,
    target: String(d.serverUrl || '').replace(/\/+$/, '') + '/' + d.key
  };
}

// ---------- الوجهات ----------

function legIndexFor(name) {
  return state.legs.findIndex((l) => l.name === name);
}

// سطر ffmpeg اللي بيقول إن وجهة من الوجهات وقعت والباقي مكمل
function watchSlaves(text, targets) {
  const re = /Slave muxer #(\d+) failed: ([^,]+), continuing with (\d+)\/(\d+) slaves/g;
  let m;
  while ((m = re.exec(String(text))) !== null) {
    const i = Number(m[1]);
    const leg = state.legs[i];
    if (!leg || leg.status === 'error') continue;
    const reason = String(m[2] || '').trim();
    const why = errors.explain(reason);
    leg.status = 'error';
    leg.error = why.code === 'unknown' ? reason : why.message;
    leg.since = new Date().toISOString();
    addLog('الوجهة «' + leg.name + '» وقعت: ' + leg.error + ' — الباقي مكمل');
    const alive = state.legs.filter((l) => l.status !== 'error');
    if (!alive.length) {
      addLog('كل الوجهات وقعت، هقفل المحاولة دي');
      state.errorCode = 'all_legs_failed';
      state.error = 'كل وجهات البث وقعت: ' + leg.error;
      killProcess('all legs failed');
    }
  }
}

// ---------- التقدم الحقيقي من ffmpeg ----------

function resetProgressWatch() {
  lastProgressAt = Date.now();
  if (stallTimer) clearTimeout(stallTimer);
  stallTimer = setTimeout(() => {
    if (state.status === 'live' || state.status === 'connecting') {
      addLog('مفيش بيانات بتوصل من ' + Math.round(STALL_TIMEOUT_MS / 1000) + ' ثانية — هعتبرها انقطاع');
      state.stats.disconnects += 1;
      handleDrop('stalled');
    }
  }, STALL_TIMEOUT_MS);
}

function onProgressBlock(block) {
  const frames = Number(block.frame || 0);
  const outTime = Number(block.out_time_us || 0) / 1e6;
  const size = Number(block.total_size || 0);
  if (!outTime && !size && !frames) return;

  state.progress = {
    frames,
    fps: Number(block.fps || 0),
    bitrateKbps: Math.round(Number(String(block.bitrate || '0').replace(/[^0-9.]/g, '')) || 0),
    sizeBytes: size,
    outTimeSec: Math.round(outTime * 10) / 10,
    dropFrames: Number(block.drop_frames || 0),
    speed: String(block.speed || '').trim(),
    updatedAt: new Date().toISOString()
  };
  if (size > 0) state.stats.bytesOut = size;

  // tee مبيبلغش عن حجم كلي، فمعيار الوصول الحقيقي هو وقت الإخراج والفريمات، مش الحجم
  const flowing = outTime > 0.2 && frames > 0;
  if (flowing) {
    for (const leg of state.legs) {
      if (leg.status === 'connecting' || leg.status === 'reconnecting') {
        leg.status = 'live';
        leg.since = new Date().toISOString();
      }
    }
    if (state.status === 'connecting' || state.status === 'reconnecting') {
      state.status = 'live';
      state.error = null;
      state.errorCode = null;
      if (state.stats.connectMs == null && lastLaunch && lastLaunch.startedAt) {
        state.stats.connectMs = Date.now() - lastLaunch.startedAt;
      }
      addLog('الوجهات بتستقبل بيانات فعلية (' + Math.round(outTime) + ' ثانية من الصورة' + (size ? '، ' + Math.round(size / 1024) + ' كيلو بايت' : '') + '). البث مباشر دلوقتي.');
    }
    resetProgressWatch();
  }
}

function onProgressData(chunk) {
  progressBuf += chunk.toString();
  const lines = progressBuf.split('\n');
  progressBuf = lines.pop() || '';
  for (const line of lines) {
    const i = line.indexOf('=');
    if (i < 0) continue;
    const key = line.slice(0, i).trim();
    const value = line.slice(i + 1).trim();
    if (key === 'progress') {
      onProgressBlock(currentBlock);
      currentBlock = {};
    } else {
      currentBlock[key] = value;
    }
  }
}

// ---------- تشغيل / إيقاف العملية ----------

function waitForExit(p, ms) {
  if (!p) return Promise.resolve(true);
  return Promise.race([
    new Promise((resolve) => p.once('close', () => resolve(true))),
    new Promise((resolve) => setTimeout(() => resolve(false), ms))
  ]);
}

// إقفال كامل: SIGTERM، وبعدها SIGKILL، وبعدها نتأكد إن العملية خرجت فعلًا
async function killProcess(reason) {
  const p = proc;
  if (!p) return;
  addLog('بقفل ffmpeg (' + (reason || 'إيقاف') + ')');
  try { p.kill('SIGTERM'); } catch { /* ignore */ }
  const done = await waitForExit(p, 6000);
  if (!done) {
    addLog('ffmpeg مردش على الإشارة، بقتله بالقوة');
    try { p.kill('SIGKILL'); } catch { /* ignore */ }
    await waitForExit(p, 3000);
  }
  if (proc === p) proc = null;
}

function spawnFfmpeg(desc) {
  const args = desc.plan
    ? encodeArgs(desc.sourceUrl, desc.targets, desc.plan)
    : (desc.transcode ? transcodeArgs(desc.sourceUrl, desc.targets) : copyArgs(desc.sourceUrl, desc.targets));
  const keys = desc.targets.map((t) => t.key).filter(Boolean);
  logSecrets = keys;

  let shown = args.join(' ');
  for (const k of keys) shown = shown.split(k).join('********');
  addLog('ffmpeg ' + shown);

  const bin = resolveFfmpeg();
  if (!desc.versionLogged) {
    addLog('ffmpeg: ' + bin + ' (' + ffmpegVersion(bin) + ')');
    desc.versionLogged = true;
  }

  state.legs = desc.targets.map((t) => ({
    id: t.id, name: t.name, platform: t.platform, status: 'connecting', error: null, since: null
  }));
  state.status = 'connecting';
  desc.startedAt = Date.now();
  lastProgressAt = Date.now();
  progressBuf = '';
  currentBlock = {};

  proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  const p = proc;

  try { preview.captureSource(desc.sourceUrl); } catch { /* المعاينة تكمل بالصورة التجريبية */ }

  p.stdout.on('data', onProgressData);
  p.stderr.on('data', (d) => {
    const text = d.toString();
    addLog(text);
    watchSlaves(text, desc.targets);
  });

  p.on('error', (e) => {
    addLog('مش قادر أشغل ffmpeg: ' + logsafe.line(e.message, 200));
    if (proc === p) proc = null;
    handleDrop('spawn');
  });

  p.once('close', (code, signal) => {
    if (proc === p) proc = null;
    if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
    addLog('ffmpeg وقف (code=' + code + ', signal=' + signal + ')');
    onProcessExit(code, signal, desc);
  });

  if (connectTimer) clearTimeout(connectTimer);
  connectTimer = setTimeout(() => {
    if (state.status === 'connecting') {
      addLog('ffmpeg شغال بس الوجهات مبعتتش بيانات خلال ' + Math.round(CONNECT_TIMEOUT_MS / 1000) + ' ثانية');
      state.stats.disconnects += 1;
      handleDrop('connect-timeout');
    }
  }, CONNECT_TIMEOUT_MS);

  resetProgressWatch();
}

function onProcessExit(code, signal, desc) {
  if (intentionalStop || state.status === 'stopping') return;

  if (code === 0) {
    // خروج طبيعي: المصدر خلص أو ffmpeg أنهى البث. ده مش خطأ.
    finish('ended', 'خلص المصدر أو ffmpeg أنهى البث بشكل طبيعي');
    return;
  }

  const tailText = state.log.slice(-12).join('\n');
  const why = errors.explain(tailText);
  state.errorCode = why.code;

  // نقل مباشر لأكتر من وجهة فشل بسبب وسم الكوديك: نعيد الترميز بدل ما البث يقف
  if (desc && !desc.plan && !desc.transcode && !copyFallbackDone && desc.targets.length > 1 &&
      (why.code === 'muxer' || /incompatible with output codec|error writing header|Could not write header|All tee outputs failed/i.test(tailText))) {
    copyFallbackDone = true;
    desc.transcode = true;
    addLog('النقل المباشر مش ماشي مع أكتر من وجهة، هعيد الترميز ترميز خفيف مرة واحدة.');
    state.status = 'reconnecting';
    for (const leg of state.legs) leg.status = 'connecting';
    setTimeout(() => {
      if (state.status === 'reconnecting') spawnFfmpeg(desc);
    }, 1200);
    return;
  }

  if (desc && desc.plan && !copyFallbackDone && why.code === 'encoder') {
    copyFallbackDone = true;
    addLog('الترميز وقف. هجرب أنقل الصورة زي ما هي من غير لوجو.');
    state.overlay = null;
    state.status = 'reconnecting';
    setTimeout(() => {
      if (state.status === 'reconnecting') {
        spawnFfmpeg({ sourceUrl: desc.sourceUrl, targets: desc.targets, plan: null, versionLogged: true });
      }
    }, 1500);
    return;
  }

  handleDrop('exit-' + code, why);
}

// انقطاع: نجرب إعادة اتصال محدودة، وبعدها نعلن الخطأ
function handleDrop(kind, why) {
  if (intentionalStop || state.status === 'stopping') return;
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
  if (stallTimer) { clearTimeout(stallTimer); stallTimer = null; }

  const settings = store.getSettings();
  const maxAttempts = Number(settings.reconnectMax == null ? 3 : settings.reconnectMax);
  const intervalSec = Number(settings.reconnectIntervalSec == null ? 10 : settings.reconnectIntervalSec);
  const reason = why && why.message ? why.message : (state.error || 'انقطع الاتصال');

  killProcess('انقطاع').then(() => {
    if (intentionalStop || state.status === 'stopping') return;
    const alive = state.legs.filter((l) => l.status === 'live');
    if (!alive.length) {
      for (const leg of state.legs) if (leg.status !== 'error') { leg.status = 'reconnecting'; }
    }
    if (state.stats.attempts >= maxAttempts || !lastLaunch) {
      state.error = reason;
      finish('error', reason);
      return;
    }
    state.stats.attempts += 1;
    state.status = 'reconnecting';
    state.reason = 'محاولة إعادة اتصال ' + state.stats.attempts + ' من ' + maxAttempts;
    addLog(state.reason + ' بعد ' + intervalSec + ' ثانية — السبب: ' + reason);
    for (const leg of state.legs) if (leg.status !== 'error') leg.status = 'reconnecting';
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (intentionalStop || state.status === 'stopping') return;
      if (!lastLaunch) { finish('error', reason); return; }
      addLog('بعيد المحاولة على: ' + lastLaunch.targets.map((t) => t.name).join(' + '));
      spawnFfmpeg(lastLaunch);
    }, Math.max(2, intervalSec) * 1000);
  });
}

async function completeBroadcast() {
  if (!state.broadcastId) return;
  try {
    await google.transition(state.broadcastId, 'complete');
    addLog('اتقفل البث على يوتيوب');
  } catch (e) {
    addLog('قفل البث على يوتيوب مرجّعش نجاح: ' + logsafe.line(e.message, 200));
  }
}

function saveRecord(extra) {
  try {
    store.setActiveBroadcast(Object.assign({
      title: state.title,
      startedAt: state.startedAt ? state.startedAt.toISOString() : new Date().toISOString(),
      endAt: state.endAt ? state.endAt.toISOString() : null
    }, extra || {}));
  } catch (e) {
    addLog('مش قادر أحفظ حالة البث على الديسك: ' + logsafe.line(e.message, 200));
  }
}

function historyRow(result, reason) {
  const started = state.startedAt ? state.startedAt.getTime() : 0;
  return {
    startedAt: state.startedAt ? state.startedAt.toISOString() : new Date().toISOString(),
    endedAt: new Date().toISOString(),
    durationSec: started ? Math.max(0, Math.round((Date.now() - started) / 1000)) : 0,
    title: state.title || null,
    mode: state.mode || null,
    sourceName: state.sourceName || null,
    destinations: state.legs.map((l) => l.name),
    legs: state.legs.map((l) => ({ name: l.name, status: l.status, error: l.error || null })),
    watchUrl: state.watchUrl || null,
    result,
    reason: reason || null,
    stats: {
      disconnects: state.stats.disconnects,
      attempts: state.stats.attempts,
      connectMs: state.stats.connectMs,
      bytesOut: state.stats.bytesOut
    }
  };
}

// نهاية الجلسة: تنظيف كامل ثم حالة نهائية صادقة
async function finish(result, reason) {
  clearTimers();
  intentionalStop = true;
  await killProcess(result === 'error' ? 'خطأ' : 'نهاية البث');
  if (state.mode === 'full' || state.broadcastId) await completeBroadcast();
  for (const leg of state.legs) {
    if (leg.status === 'live' || leg.status === 'connecting' || leg.status === 'reconnecting') {
      leg.status = result === 'error' ? 'error' : 'stopped';
      if (result === 'error' && !leg.error) leg.error = reason || null;
    }
  }
  try { store.addBroadcastRecord(historyRow(result, reason)); } catch { /* ignore */ }
  try { store.clearActiveBroadcast(); } catch { /* ignore */ }
  logSecrets = [];
  state.endedAt = new Date();
  state.reason = reason || null;
  state.error = result === 'error' ? (reason || 'خطأ غير معروف') : null;
  if (result === 'error') {
    state.status = 'error';
    addLog('البث وقف بخطأ: ' + (reason || ''));
  } else {
    state.status = 'idle';
    state.startedAt = null;
    state.endAt = null;
    state.broadcastId = null;
    state.streamId = null;
    addLog(result === 'ended' ? 'البث خلص: ' + (reason || '') : 'البث وقف: ' + (reason || ''));
  }
  state.progress = null;
  intentionalStop = false;
  starting = false;
}

// ---------- الإيقاف اليدوي ----------

async function stop(reason) {
  if (!busy()) return;
  state.status = 'stopping';
  intentionalStop = true;
  addLog('بوقف: ' + (reason || 'طلب الإيقاف'));
  clearTimers();
  // بنستنى ffmpeg يخرج بالكامل قبل ما الحالة ترجع Idle
  await killProcess('إيقاف يدوي');
  if (state.mode === 'full' || state.broadcastId) await completeBroadcast();
  for (const leg of state.legs) {
    if (leg.status !== 'error') leg.status = 'stopped';
  }
  try { store.addBroadcastRecord(historyRow('stopped', reason || 'إيقاف يدوي')); } catch { /* ignore */ }
  try { store.clearActiveBroadcast(); } catch { /* ignore */ }
  logSecrets = [];
  state.status = 'idle';
  state.startedAt = null;
  state.endAt = null;
  state.broadcastId = null;
  state.streamId = null;
  state.progress = null;
  state.error = null;
  state.errorCode = null;
  state.reason = reason || null;
  state.stats = { disconnects: 0, attempts: 0, connectMs: null, bytesOut: 0 };
  starting = false;
  intentionalStop = false;
  addLog('البث وقف');
}

// ---------- البدء ----------

async function start({ mode, destination, source, title, description, privacy, endAt, thumbnail }) {
  if (starting || busy()) throw new Error('في بث شغال بالفعل، اقفله الأول');
  // سجل بث قديم على الديسك من غير عملية شغالة: بنقفله رسميًا قبل أي بث جديد
  const stale = store.getActiveBroadcast();
  if (stale && stale.startedAt) {
    addLog('لقيت سجل بث قديم من غير عملية شغالة، هقفله قبل ما أبدأ');
    try { store.clearActiveBroadcast(); } catch { /* ignore */ }
  }

  const targets = store.streamTargets(destination && destination.id ? destination.id : null);
  if (!targets.length) {
    throw new Error('مفيش وجهة ليها مفتاح بث. حط مفتاح البث للوجهة الأول من صفحة القنوات.');
  }
  const broken = targets.filter((t) => destinationProblem(t));
  if (broken.length === targets.length) {
    throw new Error('كل الوجهات فيها مشكلة: ' + broken.map((t) => t.name + ': ' + destinationProblem(t)).join(' — '));
  }

  starting = true;
  intentionalStop = false;
  copyFallbackDone = false;
  state.status = 'starting';
  state.error = null;
  state.errorCode = null;
  state.reason = null;
  state.log = [];
  state.progress = null;
  state.stats = { disconnects: 0, attempts: 0, connectMs: null, bytesOut: 0 };
  state.endedAt = null;

  let plan = null;
  try {
    plan = overlay.prepare(store.getSettings(), store.listTickerItems());
  } catch (e) {
    addLog('اللوجو مش جاهز، هنقل الصورة زي ما هي: ' + logsafe.line(e.message, 200));
  }
  state.overlay = plan ? plan.describe : null;
  addLog(plan ? 'على البث: ' + plan.describe : 'مفيش لوجو على البث، الصورة هتتنقل زي ما هي من غير ترميز');

  const usable = targets.filter((t) => !destinationProblem(t));
  for (const t of targets) {
    const problem = destinationProblem(t);
    if (problem) addLog('الوجهة «' + t.name + '» مش هتاخد البث: ' + problem);
  }
  const others = usable.filter((t) => !t.primary);

  state.mode = mode || 'full';
  state.title = title;
  state.sourceName = source.name;
  state.destinationName = usable.map((t) => t.name).join(' + ');
  state.broadcastId = null;
  state.streamId = null;
  state.watchUrl = null;
  state.startedAt = new Date();
  state.endAt = endAt || null;

  try {
    if (mode === 'direct') {
      addLog('الوضع: دفع مباشر لوجهة «' + destination.name + '» (من غير YouTube API)');
      addLog('العنوان والصورة المصغرة بيتظبطوا من المنصة نفسها في الوضع ده.');
      const desc = { sourceUrl: source.url, targets: usable.map(targetOf), plan };
      lastLaunch = desc;
      spawnFfmpeg(desc);
      saveRecord({
        mode: 'direct',
        destinationName: state.destinationName,
        platform: destination.platform,
        rtmpUrl: destination.serverUrl,
        streamKey: destination.key,
        sourceUrl: source.url,
        sourceName: source.name,
        sourceId: source.id || null,
        title: state.title,
        targets: usable.map(targetOf).map((t) => ({ id: t.id, name: t.name, platform: t.platform, serverUrl: t.serverUrl, key: t.key })),
        broadcastId: null,
        streamId: null,
        watchUrl: null
      });
    } else {
      addLog('بجهز البث على يوتيوب...');
      const live = await google.createLive({ title, description, privacy, startAt: new Date() });
      state.broadcastId = live.broadcastId;
      state.streamId = live.streamId;
      state.watchUrl = live.watchUrl;
      store.setLastBroadcast({ broadcastId: live.broadcastId, watchUrl: live.watchUrl, title, at: new Date().toISOString() });
      addLog('البث اتعمل: ' + live.watchUrl);

      if (thumbnail && thumbnail.data && thumbnail.data.length) {
        try {
          await google.setThumbnail(live.broadcastId, thumbnail.data, thumbnail.type);
          addLog('الصورة المصغرة اترفعت');
        } catch (e) {
          addLog('الصورة المصغرة فشلت: ' + logsafe.line(e.message, 200));
          if (e.body) addLog('رد يوتيوب: ' + logsafe.line(JSON.stringify(e.body), 400));
        }
      }

      const ytTarget = targetOf({
        id: destination.id,
        name: destination.name || 'يوتيوب',
        platform: 'youtube',
        serverUrl: live.rtmpUrl,
        key: live.streamKey
      });
      const desc = { sourceUrl: source.url, targets: [ytTarget].concat(others.map(targetOf)), plan };
      lastLaunch = desc;
      spawnFfmpeg(desc);
      saveRecord({
        mode: 'full',
        destinationName: state.destinationName,
        platform: 'youtube',
        rtmpUrl: live.rtmpUrl,
        streamKey: live.streamKey,
        sourceUrl: source.url,
        sourceName: source.name,
        sourceId: source.id || null,
        title: state.title,
        targets: desc.targets.map((t) => ({ id: t.id, name: t.name, platform: t.platform, serverUrl: t.serverUrl, key: t.key })),
        broadcastId: live.broadcastId,
        streamId: live.streamId,
        watchUrl: live.watchUrl
      });

      pollActive(live.streamId, live.broadcastId);
    }

    starting = false;
    scheduleEnd();
  } catch (e) {
    starting = false;
    state.errorCode = 'start_failed';
    state.error = logsafe.line(e.message, 300);
    addLog('خطأ في البدء: ' + state.error);
    await finish('error', state.error);
  }
}

// بنسأل يوتيوب لحد ما يقول إنه بيستقبل الصورة، وبعدها بنحوّل البث لـ live
async function pollActive(streamId, broadcastId) {
  let active = false;
  for (let i = 0; i < 12; i++) {
    await sleep(5000);
    if (state.status === 'idle' || state.status === 'error' || state.status === 'stopping') return;
    try {
      const s = await google.streamStatus(streamId);
      if (s === 'active') {
        active = true;
        addLog('يوتيوب بيستقبل الصورة');
        try {
          await google.transition(broadcastId, 'live');
          addLog('البث اتفتح على يوتيوب');
        } catch (e) {
          addLog('تحويل البث لـ live مرجّعش نجاح (بيبدأ لوحده عادة): ' + logsafe.line(e.message, 200));
        }
        return;
      }
      if (s === 'inactive' || s === 'error') {
        addLog('حالة الاستقبال عند يوتيوب: ' + s);
      }
    } catch (e) {
      addLog('مش قادر أسأل يوتيوب عن حالة البث: ' + logsafe.line(e.message, 200));
    }
  }
  if (!active) {
    const ytLeg = state.legs.find((l) => l.platform === 'youtube');
    if (ytLeg && ytLeg.status !== 'error') {
      ytLeg.status = 'error';
      ytLeg.error = 'يوتيوب مش مستلم البث (المفتاح أو البث نفسه مش مفتوح)';
      ytLeg.since = new Date().toISOString();
    }
    addLog('يوتيوب ما أكّدش استقبال البث. راجع مفتاح البث وحالة البث على يوتيوب.');
    const alive = state.legs.filter((l) => l.status !== 'error');
    if (!alive.length) {
      state.errorCode = 'youtube_not_receiving';
      state.error = 'يوتيوب مش بيستقبل البث. راجع مفتاح البث وافتح البث من يوتيوب استوديو.';
      handleDrop('youtube', { code: 'youtube_not_receiving', message: state.error });
    }
  }
}

// ---------- استكمال بث بعد إعادة التشغيل ----------

async function resumeOnBoot() {
  let rec = null;
  try { rec = store.getActiveBroadcast(); } catch { rec = null; }
  if (!rec || !rec.sourceUrl) return;

  // الوجهات: النسخة الجديدة بتحفظ كل الوجهات، والقديمة كان فيها واحدة بس
  let targets = Array.isArray(rec.targets) && rec.targets.length
    ? rec.targets.map((t) => targetOf(t))
    : (rec.rtmpUrl && rec.streamKey
      ? [targetOf({ id: rec.destinationId || 'legacy', name: rec.destinationName || 'الوجهة', platform: rec.platform, serverUrl: rec.rtmpUrl, key: rec.streamKey })]
      : []);
  targets = targets.filter((t) => !destinationProblem(t));
  if (!targets.length) {
    addLog('سجل البث القديم مفيهوش وجهة صالحة، مش هستكمله');
    try { store.clearActiveBroadcast(); } catch { /* ignore */ }
    return;
  }

  const endMs = rec.endAt ? new Date(rec.endAt).getTime() : 0;
  if (rec.endAt && endMs <= Date.now()) {
    addLog('وقت نهاية البث اللي كان شغال عدّى، مش هستكمله');
    try { store.clearActiveBroadcast(); } catch { /* ignore */ }
    try {
      store.addBroadcastRecord({
        startedAt: rec.startedAt || new Date().toISOString(),
        endedAt: new Date().toISOString(),
        durationSec: 0,
        title: rec.title || null,
        mode: rec.mode || null,
        sourceName: rec.sourceName || null,
        destinations: targets.map((t) => t.name),
        result: 'expired',
        reason: 'وقت النهاية عدّى والسيرفر كان مقفول'
      });
    } catch { /* ignore */ }
    return;
  }

  let plan = null;
  try { plan = overlay.prepare(store.getSettings(), store.listTickerItems()); } catch (e) { addLog('اللوجو مش جاهز: ' + logsafe.line(e.message, 200)); }

  const delay = Number(process.env.RESUME_DELAY_MS || 8000);
  addLog('لقيت بث كان شغال قبل إعادة التشغيل. هستكمله على ' + targets.length + ' وجهة بعد ' + Math.round(delay / 1000) + ' ثانية...');
  state.status = 'starting';
  state.mode = rec.mode || 'direct';
  state.title = rec.title || null;
  state.sourceName = rec.sourceName || null;
  state.destinationName = targets.map((t) => t.name).join(' + ');
  state.broadcastId = rec.broadcastId || null;
  state.streamId = rec.streamId || null;
  state.watchUrl = rec.watchUrl || null;
  state.startedAt = rec.startedAt ? new Date(rec.startedAt) : new Date();
  state.endAt = rec.endAt ? new Date(rec.endAt) : null;
  state.error = null;
  state.errorCode = null;
  state.stats = { disconnects: 0, attempts: 0, connectMs: null, bytesOut: 0 };
  intentionalStop = false;
  copyFallbackDone = false;
  state.overlay = plan ? plan.describe : null;

  await sleep(delay);

  try {
    const desc = { sourceUrl: rec.sourceUrl, targets, plan };
    lastLaunch = desc;
    spawnFfmpeg(desc);
    addLog('بستكمل البث على: ' + targets.map((t) => t.name).join(' + '));
    if (rec.streamId && rec.mode === 'full') pollActive(rec.streamId, rec.broadcastId);
    scheduleEnd();
  } catch (e) {
    state.errorCode = 'resume_failed';
    state.error = logsafe.line(e.message, 300);
    await finish('error', state.error);
  }
}

// إيقاف مؤقت وقت إعادة تشغيل السيرفر: بنقتل ffmpeg بس ونسيب الحالة على الديسك
function pauseForRestart() {
  intentionalStop = true;
  clearTimers();
  if (proc) {
    try { proc.kill('SIGTERM'); } catch { /* ignore */ }
    setTimeout(() => { try { if (proc) proc.kill('SIGKILL'); } catch { /* ignore */ } }, 1500);
  }
}

function scheduleEnd() {
  if (!state.endAt) return;
  const ms = state.endAt.getTime() - Date.now();
  if (ms > 0) {
    endTimer = setTimeout(() => { stop('وصل وقت النهاية'); }, ms);
    addLog('هيوقف لوحده الساعة ' + fmtHHMM(state.endAt) + ' بتوقيت القاهرة');
  } else {
    addLog('وقت النهاية عدّى، هوقف حالًا');
    stop('وقت النهاية عدّى');
  }
}

module.exports = {
  start,
  stop,
  snapshot,
  busy,
  resumeOnBoot,
  pauseForRestart,
  encodeArgs,
  copyArgs,
  keyProblem,
  destinationProblem
};
