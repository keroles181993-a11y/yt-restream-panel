'use strict';

// إدارة عملية ffmpeg وحالة البث.

const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const google = require('./google');
const store = require('./store');
const { fmtHHMM } = require('./time');

const LOG_MAX = 300;

const { resolveFfmpeg } = require('./ffmpeg');
const overlay = require('./overlay');
const preview = require('./preview');

function ffmpegVersion(bin) {
  try {
    const out = execFileSync(bin, ['-version'], { encoding: 'utf8', timeout: 5000 });
    return String(out).split('\n')[0].trim();
  } catch (e) {
    return 'مش قادر أشغّله: ' + e.message;
  }
}
// عنوان إدخال يوتيوب للدفع المباشر بمفتاح البث. قابل للتغيير للتجربة المحلية بس.
// rtmps على 443 مش rtmp على 1935: السيرفرات اللي بتحجب البورتات بتمرر 443 بس
const DIRECT_BASE = process.env.YT_RTMP_BASE || 'rtmps://a.rtmp.youtube.com:443/live2'; // YT_RTMP_BASE للتجربة المحلية بس

const state = {
  status: 'idle', // idle | starting | live | stopping | error
  title: null,
  mode: null,
  sourceName: null,
  destinationName: null,
  broadcastId: null,
  watchUrl: null,
  startedAt: null,
  endAt: null,
  error: null,
  overlay: null,
  legs: [], // الوجهات اللي البث رايحلها دلوقتي وحالة كل واحدة
  log: []
};

let proc = null;
let endTimer = null;
let intentionalStop = false;
let lastLaunch = null;
let copyFallbackDone = false;

// مفتاح البث النشط: بنشوّه في أي سطر لوج، لأن ffmpeg نفسه بيطبع العنوان الكامل
let logSecrets = [];

function scrub(line) {
  let t = String(line);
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
    watchUrl: state.watchUrl,
    startedAt: state.startedAt ? state.startedAt.toISOString() : null,
    endAt: state.endAt ? state.endAt.toISOString() : null,
    error: state.error,
    overlay: state.overlay,
    legs: state.legs.map((l) => ({ id: l.id, name: l.name, platform: l.platform, status: l.status, error: l.error })),
    log: state.log.slice(-60)
  };
}

function busy() {
  return state.status === 'starting' || state.status === 'live' || state.status === 'stopping';
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function completeBroadcast() {
  if (!state.broadcastId) return;
  try {
    await google.transition(state.broadcastId, 'complete');
    addLog('اتقفل البث على يوتيوب');
  } catch (e) {
    addLog('قفل البث على يوتيوب مرجّعش نجاح: ' + e.message);
  }
}

function fail(e) {
  state.status = 'error';
  state.error = e && e.message ? e.message : String(e);
  addLog('خطأ: ' + state.error);
  if (e && e.body) {
    try { addLog('رد يوتيوب: ' + JSON.stringify(e.body).slice(0, 600)); } catch { /* ignore */ }
  }
  intentionalStop = true;
  if (endTimer) { clearTimeout(endTimer); endTimer = null; }
  if (proc) { try { proc.kill('SIGTERM'); } catch { /* ignore */ } }
  try { store.clearActiveBroadcast(); } catch { /* ignore */ }
  completeBroadcast();
}

// مخرج واحد أو أكتر: مخرج واحد = flv عادي، وأكتر من واحد = tee
// onfail=ignore معناه: لو وجهة وقعت، الباقي يكمل والبث ما يقفش
function outputSpec(targets) {
  if (targets.length === 1) return ['-f', 'flv', targets[0].target];
  return ['-f', 'tee', targets.map((t) => '[f=flv:onfail=ignore]' + t.target).join('|')];
}

function copyArgs(sourceUrl, targets) {
  // نقل من غير إعادة ترميز: -c copy. -re بيقرا المصدر بسرعة البث الحقيقية.
  // -map مطلوب مع tee: من غيره مفيش ستريم بيتحط في المخارج
  return ['-hide_banner', '-nostdin', '-loglevel', 'info', '-re', '-i', sourceUrl, '-c', 'copy',
    '-map', '0:v:0?', '-map', '0:a:0?'].concat(outputSpec(targets));
}

// مسار الترميز على ٤٨٠: الصورة بتتصغّر، واللوجو بيتحرق فوقها قبل ما تروح ليوتيوب
function encodeArgs(sourceUrl, targets, plan) {
  const args = ['-hide_banner', '-nostdin', '-loglevel', 'info', '-re', '-i', sourceUrl];
  for (const input of plan.inputs) {
    args.push('-loop', '1', '-framerate', '30', '-i', input.path);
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

// وجهة واحدة بشكل جاهز لـ ffmpeg: العنوان + المفتاح في آخر اللينك
function targetOf(d) {
  return {
    id: d.id,
    name: d.name,
    platform: d.platform,
    key: d.key,
    target: String(d.serverUrl || '').replace(/\/+$/, '') + '/' + d.key
  };
}

// سطر ffmpeg اللي بيقول إن وجهة من الوجهات وقعت والباقي مكمل
function watchSlaves(text, targets) {
  const re = /Slave muxer #(\d+) failed: ([^,]+), continuing with (\d+)\/(\d+) slaves/g;
  let m;
  while ((m = re.exec(String(text))) !== null) {
    const i = Number(m[1]);
    const reason = String(m[2] || '').trim();
    const leg = state.legs[i];
    if (!leg) continue;
    leg.status = 'error';
    leg.error = reason;
    addLog('الوجهة «' + leg.name + '» وقعت: ' + reason + ' — الباقي مكمل');
  }
}

function launchFfmpeg(sourceUrl, targets, plan) {
  lastLaunch = { sourceUrl, targets: targets.map((t) => Object.assign({}, t)), plan: plan || null };
  const args = plan ? encodeArgs(sourceUrl, targets, plan) : copyArgs(sourceUrl, targets);
  const keys = targets.map((t) => t.key).filter(Boolean);

  let shown = args.join(' ');
  for (const k of keys) shown = shown.split(k).join('********');
  addLog('ffmpeg ' + shown);

  logSecrets = keys;
  state.legs = targets.map((t) => ({ id: t.id, name: t.name, platform: t.platform, status: 'starting', error: null }));
  addLog('البث رايح على: ' + targets.map((t) => t.name).join(' + '));
  const bin = resolveFfmpeg();
  addLog('ffmpeg: ' + bin + ' (' + ffmpegVersion(bin) + ')');
  proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  // نسحب فريم واحد من المصدر عشان معاينة اللوحة تبقى من صورته الحقيقية
  try { preview.captureSource(sourceUrl); } catch { /* المعاينة تكمل بالصورة التجريبية */ }
  proc.stdout.on('data', (d) => addLog(d.toString()));
  proc.stderr.on('data', (d) => {
    const text = d.toString();
    addLog(text);
    watchSlaves(text, targets);
  });
  // الوجهات اللي فتحت خدت البث؛ أي واحدة تفشل بعد كده بتتحول لخطأ في watchSlaves
  for (const leg of state.legs) if (leg.status === 'starting') leg.status = 'live';
  proc.on('error', (e) => {
    addLog('مش قادر أشغل ffmpeg: ' + e.message);
    proc = null;
    fail(e);
  });
  proc.on('exit', (code, signal) => {
    proc = null;
    addLog('ffmpeg وقف (code=' + code + ', signal=' + signal + ')');
    if (!intentionalStop && (state.status === 'live' || state.status === 'starting')) {
      // الترميز نفسه هو اللي وقع؟ جرّب تنقل الصورة زي ما هي، أحسن من إن البث يقف
      if (lastLaunch && lastLaunch.plan && !copyFallbackDone && code !== 0) {
        copyFallbackDone = true;
        addLog('الترميز وقف. هجرب أنقل الصورة زي ما هي من غير لوجو.');
        state.overlay = null;
        launchFfmpeg(lastLaunch.sourceUrl, lastLaunch.targets, null);
        return;
      }
      state.status = 'error';
      state.error = 'ffmpeg وقف لوحده. شوف آخر سطور اللوج تحت.';
      completeBroadcast();
    }
  });
}

// بنسأل يوتيوب لحد ما يقول إنه بيستقبل الصورة، وبعدها بنحوّل البث لـ live.
async function pollActive(streamId) {
  for (let i = 0; i < 12; i++) {
    await sleep(5000);
    if (state.status !== 'live') return;
    try {
      const s = await google.streamStatus(streamId);
      if (s === 'active') {
        addLog('يوتيوب بيستقبل الصورة');
        try {
          await google.transition(state.broadcastId, 'live');
          addLog('البث اتفتح على يوتيوب');
        } catch (e) {
          addLog('تحويل البث لـ live مرجّعش نجاح (بيبدأ لوحده عادة): ' + e.message);
        }
        return;
      }
      addLog('حالة الاستقبال عند يوتيوب: ' + s);
    } catch (e) {
      addLog('مش قادر أسأل يوتيوب عن حالة البث: ' + e.message);
    }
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
    addLog('مش قادر أحفظ حالة البث على الديسك: ' + e.message);
  }
}

// استكمال بث كان شغال قبل إعادة تشغيل الحاوية
async function resumeOnBoot() {
  let rec = null;
  try { rec = store.getActiveBroadcast(); } catch { rec = null; }
  if (!rec || !rec.rtmpUrl || !rec.streamKey || !rec.sourceUrl) return;

  const endMs = rec.endAt ? new Date(rec.endAt).getTime() : 0;
  if (rec.endAt && endMs <= Date.now()) {
    store.clearActiveBroadcast();
    return;
  }

  let plan = null;
  try { plan = overlay.prepare(store.getSettings(), store.listTickerItems()); } catch (e) { addLog('اللوجو مش جاهز: ' + e.message); }

  const delay = Number(process.env.RESUME_DELAY_MS || 10000);
  addLog('لقيت بث كان شغال قبل إعادة التشغيل. هستكمله بعد ' + Math.round(delay / 1000) + ' ثانية...');
  state.status = 'starting';
  state.mode = rec.mode || 'direct';
  state.title = rec.title || null;
  state.sourceName = rec.sourceName || null;
  state.destinationName = rec.destinationName || null;
  state.broadcastId = rec.broadcastId || null;
  state.watchUrl = rec.watchUrl || null;
  state.startedAt = rec.startedAt ? new Date(rec.startedAt) : new Date();
  state.endAt = rec.endAt ? new Date(rec.endAt) : null;
  state.error = null;

  await sleep(delay);

  try {
    addLog('بستكمل البث على «' + (rec.destinationName || 'الوجهة') + '»');
    intentionalStop = false;
    copyFallbackDone = false;
    state.overlay = plan ? plan.describe : null;
    launchFfmpeg(rec.sourceUrl, [targetOf({
      id: 'resume',
      name: rec.destinationName || 'الوجهة',
      platform: rec.platform,
      serverUrl: rec.rtmpUrl,
      key: rec.streamKey
    })], plan);
    state.status = 'live';
    addLog('البث رجع شغال لوحده');
    if (rec.streamId && rec.mode === 'full') pollActive(rec.streamId);
    scheduleEnd();
  } catch (e) {
    fail(e);
  }
}

// إيقاف مؤقت وقت إعادة تشغيل السيرفر: بنقتل ffmpeg بس ونسيب الحالة على الديسك
function pauseForRestart() {
  intentionalStop = true;
  if (endTimer) { clearTimeout(endTimer); endTimer = null; }
  if (proc) {
    try { proc.kill('SIGTERM'); } catch { /* ignore */ }
    setTimeout(() => { try { proc.kill('SIGKILL'); } catch { /* ignore */ } }, 1500);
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

async function start({ mode, destination, source, title, description, privacy, endAt, thumbnail }) {
  if (busy()) throw new Error('في بث شغال بالفعل، اقفله الأول');

  intentionalStop = false;
  copyFallbackDone = false;
  state.status = 'starting';
  state.error = null;
  state.log = [];

  let plan = null;
  try {
    plan = overlay.prepare(store.getSettings(), store.listTickerItems());
  } catch (e) {
    addLog('اللوجو مش جاهز، هنقل الصورة زي ما هي: ' + e.message);
  }
  state.overlay = plan ? plan.describe : null;
  addLog(plan ? 'على البث: ' + plan.describe : 'مفيش لوجو على البث، الصورة هتتنقل زي ما هي من غير ترميز');
  // الوجهات: المختارة + أي وجهة تانية مفتوحة وليها مفتاح. البث بيروح لهم مع بعض.
  const targets = store.streamTargets(destination && destination.id ? destination.id : null);
  const others = targets.filter((t) => !t.primary);
  if (!targets.length) {
    state.status = 'idle';
    throw new Error('مفيش وجهة ليها مفتاح بث. حط مفتاح البث للوجهة الأول من صفحة القنوات.');
  }
  state.mode = mode || 'full';
  state.title = title;
  state.sourceName = source.name;
  state.destinationName = targets.map((t) => t.name).join(' + ');
  state.broadcastId = null;
  state.watchUrl = null;
  state.startedAt = new Date();
  state.endAt = endAt || null;

  try {
    if (mode === 'direct') {
      // دفع مباشر للوجهة المختارة، من غير أي نداء ليوتيوب
      addLog('الوضع: دفع مباشر لوجهة «' + destination.name + '» (من غير YouTube API)');
      addLog('العنوان والصورة المصغرة بيتظبطوا من المنصة نفسها في الوضع ده.');
      launchFfmpeg(source.url, targets.map(targetOf), plan);
      state.status = 'live';
      addLog('بدأ البث');
      saveRecord({
        mode: 'direct',
        destinationName: state.destinationName,
        platform: destination.platform,
        rtmpUrl: destination.serverUrl,
        streamKey: destination.key,
        sourceUrl: source.url,
        sourceName: source.name,
        broadcastId: null,
        streamId: null,
        watchUrl: null
      });
    } else {
      addLog('بجهز البث على يوتيوب...');
      const live = await google.createLive({ title, description, privacy, startAt: new Date() });
      state.broadcastId = live.broadcastId;
      state.watchUrl = live.watchUrl;
      store.setLastBroadcast({ broadcastId: live.broadcastId, watchUrl: live.watchUrl, title, at: new Date().toISOString() });
      addLog('البث اتعمل: ' + live.watchUrl);

      if (thumbnail && thumbnail.data && thumbnail.data.length) {
        try {
          await google.setThumbnail(live.broadcastId, thumbnail.data, thumbnail.type);
          addLog('الصورة المصغرة اترفعت');
        } catch (e) {
          addLog('الصورة المصغرة فشلت: ' + e.message);
          if (e.body) addLog('رد يوتيوب: ' + JSON.stringify(e.body).slice(0, 400));
        }
      }

      const ytTarget = targetOf({
        id: destination.id,
        name: destination.name || 'يوتيوب',
        platform: 'youtube',
        serverUrl: live.rtmpUrl,
        key: live.streamKey
      });
      launchFfmpeg(source.url, [ytTarget].concat(others.map(targetOf)), plan);
      state.status = 'live';
      addLog('بدأ البث');
      saveRecord({
        mode: 'full',
        destinationName: state.destinationName,
        platform: 'youtube',
        rtmpUrl: live.rtmpUrl,
        streamKey: live.streamKey,
        sourceUrl: source.url,
        sourceName: source.name,
        broadcastId: live.broadcastId,
        streamId: live.streamId,
        watchUrl: live.watchUrl
      });

      pollActive(live.streamId);
    }

    scheduleEnd();
  } catch (e) {
    fail(e);
  }
}

async function stop(reason) {
  if (state.status !== 'live' && state.status !== 'starting') return;
  state.status = 'stopping';
  addLog('بوقف: ' + reason);
  if (endTimer) { clearTimeout(endTimer); endTimer = null; }
  intentionalStop = true;

  const p = proc;
  if (p) {
    try { p.kill('SIGTERM'); } catch { /* ignore */ }
    setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* ignore */ } }, 5000);
  }

  await completeBroadcast();
  store.clearActiveBroadcast();
  logSecrets = [];
  state.status = 'idle';
  state.startedAt = null;
  state.endAt = null;
  state.broadcastId = null;
  addLog('البث وقف');
}

module.exports = { start, stop, snapshot, busy, resumeOnBoot, pauseForRestart, encodeArgs, copyArgs };
