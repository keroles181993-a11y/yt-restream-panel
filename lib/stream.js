'use strict';

// إدارة البث: حالة واحدة، وعملية ffmpeg واحدة، ومحاولات إعادة اتصال بتراجع.
//
// القواعد:
// - مفيش «مباشر» غير لما ffmpeg يكتب بيانات فعلية (تقدم الخروج بيتحرك).
// - خروج بكود 0 = المصدر خلص طبيعي، مش خطأ.
// - أي خروج غير كده = محاولة تانية: بنجيب روابط جديدة من صفحة المصدر الأول،
//   وبعدها بنستنى بتراجع (1، 2، 5، 10، 20، 30 ثانية)، وشاشة الانتظار شغالة
//   عشان الوجهات ماتقطعش. بعد آخر محاولة بنقف بخطأ واحد مفهوم.
// - أمر ffmpeg كله بييجي من lib/pipeline.js؛ الملف ده مبيعرفش حاجة عن الفلاتر.

const { spawn } = require('node:child_process');
const path = require('node:path');

const store = require('./store');
const sourceend = require('./sourceend');
const google = require('./google');
const overlay = require('./overlay');
const pipeline = require('./pipeline');
const errors = require('./errors');
const logsafe = require('./logsafe');
const notify = require('./notify');
const ytsource = require('./ytsource');
const { resolveFfmpeg } = require('./ffmpeg');

const LOG_MAX = 400;
const CONNECT_MS = Number(process.env.STREAM_CONNECT_MS || 30000);
// نبض مستقل لسكوت الخرج. اتضاف بعد حادثة ٢٢ ديسمبر: المصدر خلص والخرج سكت خالص،
// وكل المراقبة القديمة كانت معلّقة على سطور progress بتاعة ffmpeg، فسكتت معاه،
// واللوحة فضلت «live» ساعة كاملة والوجهات شغالة على آخر فريم.
// النبض بيقيس بالساعة الحقيقية، مش بمخرجات ffmpeg.
const HEARTBEAT_MS = Number(process.env.STREAM_HEARTBEAT_MS || 10000);
const SILENCE_MS = Number(process.env.STREAM_SILENCE_MS || 30000);
const SOURCE_ASK_MS = Number(process.env.STREAM_SOURCE_ASK_MS || 20000);
// لو إعادة تشغيل اتجدولت واتلغى تايمرها، الفلاج ما يفضلش معلّق للأبد
const RESTART_STALE_MS = Number(process.env.STREAM_RESTART_STALE_MS || 60000);
// الخرج اللي بيقف يكتب: ffmpeg بيكمل يقرا المصدر بأقصى سرعة لو مفيش حد بياخد الخرج،
// فبنقيس البايتات المكتوبة نفسها مش التقدم الزمني. (ملاحظة: RTMP بيكتب size=N/A،
// فالرقم ده مش بيتحرك في البث المباشر — عشان كده القرار بقى على وقت الميديا.)
const OUTPUT_STALL_MS = Number(process.env.STREAM_OUTPUT_STALL_MS || 20000);
// فحص حالة البث على يوتيوب: أول مرة بعد ٤٥ ثانية، وبعدها كل دقيقة
const FIRST_POLL_MS = Number(process.env.STREAM_YT_FIRST_POLL_MS || 45000);
const POLL_MS = Number(process.env.STREAM_YT_POLL_MS || 60000);
const MAX_OUTPUT_RESTARTS = Number(process.env.STREAM_OUTPUT_RESTARTS || 4);

// إعدادات إعادة الاتصال من صفحة الإعدادات (عدد المحاولات والفاصل بينها).
// لو مش محفوظة، بنرجع للسلوك القديم بالظبط.
function maxRestarts() {
  const st = store.getSettings();
  const n = st.reconnectMax;
  if (n === undefined || n === null || n === '') return MAX_OUTPUT_RESTARTS;
  return Math.max(0, Math.min(20, Number(n) || 0));
}

function reconnectDelayMs() {
  const st = store.getSettings();
  const sec = Number(st.reconnectIntervalSec);
  if (!sec || !isFinite(sec)) return 1500;
  return Math.max(2000, Math.min(300000, Math.round(sec * 1000)));
}
const BACKOFF_MS = [1000, 2000, 5000, 10000, 20000, 30000];
const MAX_ATTEMPTS = Number(process.env.STREAM_MAX_ATTEMPTS || BACKOFF_MS.length);
// لو المصدر مالوش علامة نهاية (مش يوتيوب ومش HLS فيه ENDLIST)، بنستنى قد إيه قبل ما نعتبره خلص
const DEFAULT_GONE_SEC = Number(process.env.STREAM_GONE_SEC || 180);
const DIRECT_BASE = process.env.YT_RTMP_BASE || 'rtmps://a.rtmp.youtube.com:443/live2';

const state = {
  status: 'idle', // idle | starting | connecting | live | reconnecting | standby | stopping | error
  title: null,
  mode: null,
  sourceName: null,
  sourceUrl: null,
  pageUrl: null,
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
  stats: { disconnects: 0, attempts: 0, connectMs: null, bytesOut: 0, standbys: 0 },
  attempt: 0,
  nextRetryInSec: null,
  log: []
};

let proc = null;
let pullerRef = null;
let standbyProc = null;
let run = null;          // { pageUrl, source, plan, targets, mode, ... }
let timers = { connect: null, retry: null, standby: null };
let intentional = false;
let starting = false;
let progressBuf = '';
let lastAdvanceOut = -1;   // آخر قيمة «وقت ميديا» شفناها من ffmpeg
let lastAdvanceAt = 0;     // آخر لحظة الخرج اتقدم فيها — بالساعة الحقيقية
// الاتنين دول كانوا متغيرات غير معرّفة (باج ٢٢ ديسمبر): كل مسار إعادة تشغيل وكل
// خروج ffmpeg كان بيرمي ReferenceError، وserver.js بيبلعه في uncaughtException،
// فاللوحة كانت بتفضل «live» من غير لوج ولا إعادة محاولة ولا قفل.
let suppressExit = 0;         // خروج ffmpeg اللي إحنا اللي قتلناه مش انقطاع
let restartingOutput = false; // فيه إعادة تشغيل مجدولة دلوقتي
let restartingSince = 0;   // إمتى بدأت إعادة التشغيل المعلّقة
let heartbeat = null;      // setInterval النبض — بره timers عن قصد: restartRun ما يمسحهوش
let asking = false;        // فيه سؤال للمصدر شغال دلوقتي
let lastAskAt = 0;         // آخر مرة سألنا المصدر (عشان ما نسألش كل نبضة)
let secrets = [];

// ---------------------------------------------------------------- سجل

function scrub(line) {
  let out = String(line == null ? '' : line);
  for (const s of secrets) if (s) out = out.split(s).join('********');
  return logsafe.line(out, 400);
}

function addLog(line) {
  const clean = scrub(line);
  if (!clean) return;
  state.log.push(new Date().toISOString() + ' ' + clean);
  if (state.log.length > LOG_MAX) state.log.splice(0, state.log.length - LOG_MAX);
  try { console.log(clean); } catch { /* ignore */ }
}

// سطر واحد مفهوم للإنسان + كود. التفاصيل التقنية بتتحفظ في detail.
function fail(code, message, detail) {
  state.errorCode = code || 'failed';
  state.error = message;
  state.reason = detail ? logsafe.line(detail, 300) : null;
  addLog(message + (detail ? ' — ' + logsafe.line(detail, 200) : ''));
}

// ---------------------------------------------------------------- الحالة

function busy() {
  return ['starting', 'connecting', 'live', 'reconnecting', 'standby', 'stopping'].includes(state.status);
}

function snapshot() {
  return {
    status: state.status,
    title: state.title,
    mode: state.mode,
    sourceName: state.sourceName,
    sourceUrl: state.sourceUrl,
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
    attempt: state.attempt,
    kind: state.kind || 'live',
    ytLife: state.ytLife || null,
    samples: Array.isArray(state.samples) ? state.samples.slice(-60) : [],
    durationSec: state.durationSec || null,
    nextRetryInSec: state.nextRetryInSec,
    legs: state.legs.map((l) => ({
      id: l.id, name: l.name, platform: l.platform, status: l.status,
      error: l.error, since: l.since || null
    })),
    progress: state.progress ? Object.assign({}, state.progress) : null,
    stats: Object.assign({}, state.stats, {
      uptimeSec: state.startedAt && busy() ? Math.round((Date.now() - state.startedAt.getTime()) / 1000) : 0
    }),
    log: state.log.slice(-80)
  };
}

// ---------------------------------------------------------------- التحقق

function keyProblem(key) {
  const k = String(key || '').trim();
  if (!k) return 'مفتاح البث فاضي';
  if (/\s/.test(k)) return 'مفتاح البث فيه مسافة';
  if (k.length < 8) return 'مفتاح البث قصير أوي';
  return null;
}

function destinationProblem(d) {
  if (!d) return 'الوجهة مش موجودة';
  const url = String(d.serverUrl || '').trim();
  if (!/^rtmps?:\/\//i.test(url)) return 'عنوان الوجهة لازم يبدأ بـrtmp:// أو rtmps://';
  return keyProblem(d.key);
}

function targetOf(d) {
  const base = String(d.serverUrl || '').replace(/\/+$/, '');
  const key = String(d.key || '').replace(/^\/+/, '');
  return {
    id: d.id,
    name: d.name,
    platform: d.platform,
    key: d.key,
    target: base + '/' + key
  };
}

// ---------------------------------------------------------------- المصدر

// بيرجع { kind, url, audioUrl, pageUrl, width, height, label }
async function resolveSource(pageUrl) {
  // ملاحظة: لو الصيغة اللي رجعت من غير صوت، بنعلّم عليها عشان نخرج بصوت صامت
  const url = String(pageUrl || '').trim();
  if (!url) throw new Error('مفيش رابط مصدر');
  if (!ytsource.isSupportedSourceUrl(url)) {
    return { kind: 'muxed', url, audioUrl: null, pageUrl: url, width: null, height: null, label: 'رابط مباشر' };
  }
  const r = await ytsource.resolve(url);
  if (!r.ok) {
    const e = new Error(r.error || 'المصدر مش راضي يرد');
    e.code = r.code || 'source_failed';
    throw e;
  }
  const kind = r.audioUrl ? 'separate' : 'muxed';
  addLog('المصدر اتقرا: ' + (kind === 'separate' ? 'صورة وصوت منفصلين' : 'صورة وصوت مدمجين') +
    (r.formatId ? ' (' + r.formatId + ')' : '') + (r.width && r.height ? ' ' + r.width + 'x' + r.height : ''));
  return {
    kind,
    url: r.url,
    audioUrl: r.audioUrl || null,
    pageUrl: url,
    width: r.width || null,
    height: r.height || null,
    label: kind === 'separate' ? 'صورة + صوت' : 'مدمج'
  };
}

// هل المصدر نفسه خلص خلاص (نهاية حقيقية) ولا ده مجرد انقطاع بيتصلح؟
// بنسأل نفس الحلّال اللي بيجيب رابط التشغيل: لو رد «الفيديو مش مباشر» يبقى البث اللي
// كنا بنسحب منه قفل — مفيش فايدة من إعادة المحاولة، والمفروض نقفل البث والوجهات.
// أي مشكلة تانية (شبكة، كوكيز، مهلة) بتتعتبر انقطاع مؤقت زي الأول.
// نفس السؤال، بس بإجابة من تلات أنواع عشان اللوج يقول الحقيقة:
// gone = المصدر خلص خلاص | live = لسه بيبعت | unknown = مش قادرين نعرف (شبكة/كوكيز/مهلة)
async function sourceGoneVerdict(pageUrl) {
  const url = String(pageUrl || '').trim();
  if (!url) return 'unknown';
  if (ytsource.isSupportedSourceUrl(url)) {
    try {
      const r = await ytsource.resolve(url);
      if (r && r.ok) return 'live';
      if (r && r.code === 'not_live') return 'gone';
      return 'unknown';
    } catch (e) {
      return 'unknown';
    }
  }
  // HLS: البلايليست بتقول ENDLIST، أو اللينك رجّع 404/410
  if (pipeline.isHlsUrl(url)) {
    try {
      const r = await sourceend.checkHls(url);
      return r && r.ended ? 'gone' : 'live';
    } catch (e) {
      return 'unknown';
    }
  }
  return 'unknown';
}

// الواجهة القديمة: نهاية حقيقية مؤكدة (مش «مش عارف»)
async function sourceGone(pageUrl) {
  return (await sourceGoneVerdict(pageUrl)) === 'gone';
}

// مهلة الغياب: لو المصدر مالوش علامة نهاية، وبقاله كتير مش بيبعت حاجة، بنقفل البث.
// القيمة من الإعدادات (sourceGoneSec) والافتراضي ٣ دقايق.
function goneTimeoutSec(settings) {
  const v = Number(settings && settings.sourceGoneSec);
  if (!Number.isFinite(v) || v <= 0) return DEFAULT_GONE_SEC;
  return Math.max(30, Math.min(1800, Math.round(v)));
}

function goneTooLong(goneSince, now, limitSec) {
  if (!goneSince) return false;
  return Number(now) - Number(goneSince) >= Number(limitSec) * 1000;
}

// ---------------------------------------------------------------- نبض الخرج

function silenceDefaults() {
  return { heartbeatMs: HEARTBEAT_MS, silenceMs: SILENCE_MS, askMs: SOURCE_ASK_MS };
}

// مهلة قصوى لأي سؤال للمصدر: السؤال نفسه ما يعلّقش النبض
function withTimeout(promise, ms, fallback) {
  let t = null;
  const guard = new Promise((resolve) => {
    t = setTimeout(() => resolve(fallback), Math.max(1000, Number(ms) || 1000));
  });
  return Promise.race([Promise.resolve(promise).catch(() => fallback), guard])
    .finally(() => { if (t) clearTimeout(t); });
}

function startHeartbeat() {
  if (heartbeat) return;
  heartbeat = setInterval(heartbeatTick, Math.max(250, HEARTBEAT_MS));
  if (heartbeat.unref) heartbeat.unref();
}

function stopHeartbeat() {
  if (heartbeat) { clearInterval(heartbeat); heartbeat = null; }
  asking = false;
  lastAskAt = 0;
  lastAdvanceOut = -1;
  lastAdvanceAt = 0;
}

// القرار: وقت الميديا وقف يتقدم؟ (مش حجم البايتات — RTMP بيكتب size=N/A)
function outputSilenceDecision({ outTimeSec, lastOutTimeSec, lastAdvanceAt, now, threshold }) {
  const out = Number(outTimeSec) || 0;
  if (!(out > 0)) return 'ignore';
  if (out > (Number(lastOutTimeSec) || 0) + 0.05) return 'progress';
  if (lastAdvanceAt && Number(now) - Number(lastAdvanceAt) >= Number(threshold)) return 'stalled';
  return 'wait';
}

// النبض: بيشتغل كل HEARTBEAT_MS وما بيعتمدش على أي سطر من ffmpeg.
function heartbeatTick() {
  if (intentional || !run || state.status !== 'live') return;
  const now = Date.now();
  const out = state.progress ? Number(state.progress.outTimeSec) || 0 : 0;
  if (out > lastAdvanceOut + 0.05) {
    lastAdvanceOut = out;
    lastAdvanceAt = now;
    if (state.goneSince) { state.goneSince = 0; addLog('الخرج رجع يتقدم — المصدر رجع يبعت'); }
    return;
  }
  if (!lastAdvanceAt) { lastAdvanceAt = now; return; }
  const silent = now - lastAdvanceAt;
  // سؤال واحد كل SILENCE_MS على الأكثر: النبض بيشتغل كل ١٠ ثواني، والسؤال نفسه
  // ممكن ياخد ٢٠ ثانية — مش عايزين سطر في اللوج كل نبضة.
  if (silent >= SILENCE_MS && now - lastAskAt >= SILENCE_MS) askSource(silent).catch(() => { /* النبض اللي بعده بيحاول تاني */ });
}

// الخرج سكت: بنسأل المصدر بنفسه. «خلص» = نقفل، «لسه لايف» = نستنى لحد sourceGoneSec،
// «مش عارف» = نستنى برضه نفس المهلة بدل ما نقفل على شك.
async function askSource(silentMs) {
  if (asking || intentional || !run || state.status !== 'live') return;
  asking = true;
  lastAskAt = Date.now();
  addLog('الخرج وقف يتقدم ' + Math.round(Number(silentMs) / 1000) + ' ثانية — بسأل المصدر');
  let verdict = 'unknown';
  try { verdict = await withTimeout(sourceGoneVerdict(run.pageUrl), SOURCE_ASK_MS, 'unknown'); }
  catch { verdict = 'unknown'; }
  finally { asking = false; }
  if (intentional || !run || state.status !== 'live') return;
  if (verdict === 'gone') {
    addLog('المصدر خلص → بقفل البث والوجهات');
    finish('ended', 'المصدر خلص');
    return;
  }
  const limit = goneTimeoutSec(store.getSettings());
  if (!state.goneSince) state.goneSince = lastAdvanceAt || Date.now();
  const waited = Math.round((Date.now() - state.goneSince) / 1000);
  if (goneTooLong(state.goneSince, Date.now(), limit)) {
    addLog('المصدر بقاله ' + waited + ' ثانية مش بيبعت حاجة — بقفل البث');
    finish('ended', 'المصدر وقف ومش راجع');
    return;
  }
  addLog((verdict === 'live' ? 'المصدر لسه لايف → استمرار' : 'مش قادر أتأكد من المصدر → استمرار') +
    ' — ساكت بقاله ' + waited + ' ثانية، وهقفل لو كمل ' + limit + ' ثانية');
}

// ---------------------------------------------------------------- شاشة الانتظار

function standbyArgs(targets) {
  const img = overlay.dataDir ? path.join(overlay.dataDir(), 'fallback.jpg') : null;
  const settings = store.getSettings();
  const file = settings && settings.fallbackImage ? path.join(overlay.dataDir(), settings.fallbackImage) : img;
  const image = file && require('node:fs').existsSync(file) ? file : overlay.DEFAULT_LOGO;
  return [
    '-hide_banner', '-nostdin', '-loglevel', 'error',
    '-loop', '1', '-framerate', '30', '-i', image,
    '-f', 'lavfi', '-re', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-filter_complex',
    '[0:v]scale=854:480:force_original_aspect_ratio=decrease,pad=854:480:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=30,format=yuv420p[vout]',
    '-map', '[vout]', '-map', '1:a',
    '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', '1000k', '-maxrate', '1200k', '-bufsize', '2000k',
    '-g', '60', '-keyint_min', '60', '-sc_threshold', '0', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '96k', '-ar', '44100', '-ac', '2',
    ...pipeline.outputSpec(targets)
  ];
}

function stopStandby() {
  if (timers.standby) { clearTimeout(timers.standby); timers.standby = null; }
  if (standbyProc) {
    try { standbyProc.kill('SIGKILL'); } catch { /* ignore */ }
    standbyProc = null;
  }
}

function startStandby() {
  if (standbyProc || !run) return;
  const settings = store.getSettings();
  if (settings && settings.fallbackEnabled === false) return;
  const bin = resolveFfmpeg();
  try {
    const args = standbyArgs(run.targets);
    const p = spawn(bin, args, { stdio: ['ignore', 'ignore', 'ignore'] });
    standbyProc = p;
    p.on('error', () => { standbyProc = null; });
    p.on('exit', () => { standbyProc = null; });
    state.stats.standbys += 1;
    addLog('شاشة الانتظار شغالة على الوجهات لحد ما المصدر يرجع');
  } catch (e) {
    addLog('شاشة الانتظار مش اشتغلت: ' + logsafe.line(e.message, 160));
  }
}

// ---------------------------------------------------------------- التشغيل

function clearTimers() {
  // احتياط: لو كان فيه إعادة تشغيل مجدولة واتلغت هنا، الفلاج ما يفضلش true.
  if (timers.reconnect) { restartingOutput = false; restartingSince = 0; }
  for (const k of Object.keys(timers)) {
    if (timers[k]) { clearTimeout(timers[k]); timers[k] = null; }
  }
}

// قرار الخرج: بياخد بايتات اللحظة واللي قبلها ووقتهم وبيرجع الحالة
// النسبة بين وقت الميديا والوقت الحقيقي: فوق 1.05 يعني البث سبق الساعة
function ratioDecision({ outTimeSec, elapsedSec, over, limit }) {
  const elapsed = Number(elapsedSec) || 0;
  const out = Number(outTimeSec) || 0;
  if (elapsed < 30 || out <= 0) return { ratio: null, racing: false, over: Number(over) || 0 };
  const ratio = out / elapsed;
  const next = ratio > Number(limit || 1.05) ? (Number(over) || 0) + 1 : 0;
  return { ratio: Math.round(ratio * 100) / 100, racing: next >= 2, over: next };
}

function outputStallDecision({ bytes, lastBytes, lastBytesAt, now, threshold }) {
  if (!(Number(bytes) > 0)) return 'ignore';
  if (Number(bytes) !== Number(lastBytes)) return 'progress';
  if (lastBytesAt && Number(now) - Number(lastBytesAt) >= Number(threshold)) return 'stalled';
  return 'wait';
}

function setLegs(targets) {
  state.legs = targets.map((t) => ({
    id: t.id, name: t.name, platform: t.platform, status: 'connecting', error: null, since: null
  }));
}

function markAllLive() {
  const now = new Date().toISOString();
  for (const leg of state.legs) {
    if (leg.status === 'connecting' || leg.status === 'reconnecting') {
      leg.status = 'live';
      leg.since = now;
    }
  }
}

// سطور tee: "Slave muxer #0 failed: ..." — بنعلّم الوجهة بس، والباقي بيكمل.
function watchSlaves(text) {
  const re = /Slave muxer #(\d+) failed: ([^,]+), continuing with (\d+)\/(\d+)/g;
  let m;
  while ((m = re.exec(String(text))) !== null) {
    const idx = Number(m[1]);
    const leg = state.legs[idx];
    if (!leg || leg.status === 'error') continue;
    leg.status = 'error';
    leg.error = logsafe.line(String(m[2] || '').trim(), 160);
    leg.since = new Date().toISOString();
    addLog('الوجهة «' + leg.name + '» وقعت: ' + leg.error + ' — الباقي مكمل');
    if (!state.legs.some((l) => l.status !== 'error')) {
      addLog('كل الوجهات وقعت');
      fail('all_legs_failed', 'كل وجهات البث وقعت');
    }
  }
}

// الصورة المصغرة: يوتيوب بيرفضها أحيانًا قبل ما البث يفتح، فبنحاول تاني لحظة ما يبقى live
async function ensureThumb(force) {
  if (state.mode !== 'full' || !state.broadcastId) return false;
  if (state.thumbUploaded && !force) return true;
  const thumb = state.thumb || store.getVideoThumb();
  if (!thumb || !thumb.data) return false;
  try {
    await google.setThumbnail(state.broadcastId, thumb.data, thumb.type);
    state.thumbUploaded = true;
    addLog('يوتيوب: الصورة المصغرة اترفعت على البث');
    return true;
  } catch (e) {
    addLog('يوتيوب رفض الصورة المصغرة: ' + logsafe.line(e.message, 160) + ' — البث مكمل عادي');
    return false;
  }
}

// يوتيوب: بنحوّل البث لـ live أول ما البيانات تمشي، وبنقول بصراحة لو يوتيوب فضل مستني
async function ensureYtLive() {
  if (state.mode !== 'full' || !state.broadcastId || state.ytLive) return;
  state.ytLive = 'trying';
  try {
    const st = await google.broadcastState(state.broadcastId);
    if (st.lifeCycleStatus === 'live' || st.lifeCycleStatus === 'testing') {
      state.ytLive = 'live';
      addLog('يوتيوب: البث مفتوح');
      await ensureThumb();
      return;
    }
    await google.transition(state.broadcastId, 'live');
    state.ytLive = 'live';
    addLog('يوتيوب: حوّلت البث لـ live');
    await ensureThumb();
  } catch (e) {
    state.ytLive = 'failed';
    addLog('تحويل البث لـ live مرجّعش نجاح: ' + logsafe.line(e.message, 160));
  }
}

// معاينة من صورة المصدر الحقيقي طول البث — لو فشلت، المعاينة تفضل بالصورة التجريبية
function grabPreview() {
  if (!run || !run.pageUrl) return;
  try {
    const preview = require('./preview');
    preview.captureSource(run.pageUrl);
  } catch (e) { /* المعاينة مش بتوقف البث */ }
  timers.preview = setTimeout(() => { timers.preview = null; if (busy()) grabPreview(); }, 45000);
}

// حالة البث على يوتيوب: live/liveStarting/testing = شغال، ready = لسه مستني،
// complete/revoked/أي حاجة تانية = خلص على يوتيوب ومفيش رجوع.
function ytLifeDecision(life) {
  const v = String(life || '').toLowerCase();
  if (v === 'live' || v === 'livestarting' || v === 'testing') return 'live';
  if (v === 'ready' || v === 'created') return 'waiting';
  if (!v) return 'unknown';
  return 'ended';
}

// قرار المراقب في خطوة واحدة: نكمل، نستنى، ولا نوقف
function ytWatchStep(life, waiting) {
  const verdict = ytLifeDecision(life);
  if (verdict === 'live') return { action: 'continue', waiting: 0 };
  if (verdict === 'waiting') {
    const n = (Number(waiting) || 0) + 1;
    return { action: n >= 2 ? 'stop-waiting' : 'wait', waiting: n };
  }
  return { action: 'stop-ended', waiting: Number(waiting) || 0 };
}

function startYtWatch() {
  if (state.mode !== 'full' || !state.broadcastId) return;
  if (timers.ytWatch) { clearTimeout(timers.ytWatch); timers.ytWatch = null; }
  const tick = async () => {
    timers.ytWatch = null;
    if (!busy()) return;
    let life = null;
    try {
      const st = await google.broadcastState(state.broadcastId);
      life = st.lifeCycleStatus || null;
    } catch (e) {
      addLog('مش قادر أسأل يوتيوب عن حالة البث: ' + logsafe.line(e.message, 140));
      if (busy()) timers.ytWatch = setTimeout(tick, 60000);
      return;
    }
    state.ytLife = life;
    const step = ytWatchStep(life, state.ytWaiting);
    if (step.action === 'continue') {
      state.ytWaiting = 0;
      if (busy()) timers.ytWatch = setTimeout(tick, POLL_MS);
      return;
    }
    if (step.action === 'wait' || step.action === 'stop-waiting') {
      state.ytWaiting = step.waiting;
      const ytLeg = state.legs.find((l) => l.platform === 'youtube') || state.legs[0];
      if (ytLeg) {
        ytLeg.status = 'error';
        ytLeg.error = 'يوتيوب لسه مستني البيانات على البث اللي اتعمل (' + life + ')';
        ytLeg.since = ytLeg.since || new Date().toISOString();
      }
      addLog('يوتيوب لسه مستني — البث اللي اتعمل حالته ' + life + '، ومفيش بيانات واصلة له. ' +
        'غالبًا المفتاح اللي ffmpeg بيبث بيه مش مفتاح البث اللي اتعمل.');
      if (step.action === 'stop-waiting') {
        addLog('بوقفت البث: يوتيوب مش بيستقبل على البث اللي اتعمل');
        fail('yt_not_receiving', 'يوتيوب مش بيستقبل البيانات على البث اللي اتعمل (' + life + ')');
        finish('error', state.error);
        return;
      }
      if (busy()) timers.ytWatch = setTimeout(tick, POLL_MS);
      return;
    }
    // يوتيوب قفل البث: مفيش رجوع، بنوقف ونقول السبب
    addLog('يوتيوب أنهى البث (' + (life || 'حالة مش معروفة') + ') — البث اتوقف');
    fail('yt_ended', 'يوتيوب أنهى البث (' + (life || 'حالة مش معروفة') + ') — البث اتوقف من ناحية يوتيوب');
    finish('error', state.error);
  };
  timers.ytWatch = setTimeout(tick, FIRST_POLL_MS);
}

// الفلاج ده بيقفل كل مسارات إعادة التشغيل. لو فضل معلّق من غير تايمر (اتلغى)،
// بنفكّه بعد RESTART_STALE_MS بدل ما البث يفضل من غير أي إعادة تشغيل لآخر اليوم.
function restartInFlight() {
  if (!restartingOutput) return false;
  if (!restartingSince || Date.now() - restartingSince > RESTART_STALE_MS) {
    addLog('إعادة التشغيل كانت معلّقة من غير تايمر — بفكّها وأكمل');
    restartingOutput = false;
    restartingSince = 0;
    return false;
  }
  return true;
}

// بداية إعادة تشغيل: الفلاج + وقت البداية (عشان لو اتلغت مايفضلش معلّق للأبد)
function beginRestart() {
  restartingOutput = true;
  restartingSince = Date.now();
}

function restartRun(why) {
  if (restartInFlight()) return;
  state.outputRestarts = (state.outputRestarts || 0) + 1;
  if (state.outputRestarts > maxRestarts()) {
    addLog('أعدت التشغيل ' + state.outputRestarts + ' مرات — بوقف البث بدل ما يفضل يعيد');
    fail('restart_loop', 'البث بيعيد التشغيل كتير من غير ما يثبت');
    finish('error', state.error);
    return;
  }
  const old = proc;
  proc = null;
  suppressExit += 1;
  if (old) { try { old.kill('SIGKILL'); } catch { /* ignore */ } }
  // النبض (heartbeat) بره clearTimers عن قصد: إعادة التشغيل ما تسكّتش المراقبة.
  clearTimers();
  beginRestart();
  state.status = 'reconnecting';
  state.lastBytes = 0;
  state.lastBytesAt = Date.now();
  state.ratioCheckedAt = 0;
  state.startedAt = new Date();
  timers.reconnect = setTimeout(() => {
    timers.reconnect = null;
    restartingOutput = false;
    restartingSince = 0;
    if (intentional || state.status === 'stopping') return;
    launch(why);
  }, reconnectDelayMs());
}

function onOutputStall() {
  if (restartInFlight()) return;
  state.outputRestarts = (state.outputRestarts || 0) + 1;
  if (state.outputRestarts > maxRestarts()) {
    addLog('الخرج وقف ' + state.outputRestarts + ' مرات — بوقف البث بدل ما يفضل يجري في الفراغ');
    fail('output_dead', 'الخرج مش بيقبل بيانات من ' + Math.round(OUTPUT_STALL_MS / 1000) + ' ثانية');
    finish('error', state.error);
    return;
  }
  beginRestart();
  addLog('الخرج وقف يقبل بيانات ' + Math.round(OUTPUT_STALL_MS / 1000) + ' ثانية — بعيد تشغيل البث على نفس البث اللي اتعمل (محاولة ' +
    state.outputRestarts + '/' + maxRestarts() + ')');
  const old = proc;
  proc = null;
  suppressExit += 1;
  if (old) { try { old.kill('SIGKILL'); } catch { /* ignore */ } }
  clearTimers();
  state.status = 'reconnecting';
  state.lastBytes = 0;
  state.lastBytesAt = Date.now();
  timers.reconnect = setTimeout(() => {
    timers.reconnect = null;
    restartingOutput = false;
    restartingSince = 0;
    if (intentional || state.status === 'stopping') return;
    launch();
  }, reconnectDelayMs());
}

function onProgressBlock(block) {
  const outTime = Number(block.out_time_us || 0) / 1e6;
  const bytes = Number(block.total_size || 0);
  if (!outTime && !bytes) return;
  state.progress = {
    outTimeSec: Math.round(outTime * 10) / 10,
    fps: Number(block.fps || 0),
    speed: String(block.speed || '').trim(),
    sizeBytes: bytes,
    dropFrames: Number(block.drop_frames || 0),
    updatedAt: new Date().toISOString()
  };
  if (bytes > 0) state.stats.bytesOut = bytes;
  // عينات للرسم البياني: آخر ٦٠ نقطة (نحو ساعتين على فترة دقيقتين)
  const spd = parseFloat(String(block.speed || '').replace('x', ''));
  if (Number.isFinite(spd) && outTime > 0) {
    if (!Array.isArray(state.samples)) state.samples = [];
    state.samples.push({ t: Date.now(), speed: Math.round(spd * 100) / 100, fps: Math.round(Number(block.fps || 0) * 10) / 10 });
    if (state.samples.length > 60) state.samples.shift();
  }
  const nowMs = Date.now();
  if (bytes > 0) { state.lastBytes = bytes; state.lastBytesAt = nowMs; }
  // القرار على وقت الميديا مش على الحجم: RTMP بيكتب size=N/A فالحجم عمره ما بيتحرك
  const verdict = outputSilenceDecision({
    outTimeSec: outTime, lastOutTimeSec: lastAdvanceOut, lastAdvanceAt: lastAdvanceAt, now: nowMs, threshold: OUTPUT_STALL_MS
  });
  if (verdict === 'progress') {
    lastAdvanceOut = outTime;
    lastAdvanceAt = nowMs;
    if (state.goneSince) { state.goneSince = 0; addLog('الخرج رجع يتقدم — المصدر رجع يبعت'); }
  }
  // سبق الساعة: نتحقق كل ٣٠ ثانية، والقرار لازم يتكرر مرتين قبل ما نتحرك
  if (state.status === 'live' && state.startedAt && (!state.ratioCheckedAt || nowMs - state.ratioCheckedAt > 30000)) {
    state.ratioCheckedAt = nowMs;
    const d = ratioDecision({
      outTimeSec: outTime,
      elapsedSec: (nowMs - new Date(state.startedAt).getTime()) / 1000,
      over: state.ratioOver,
      limit: 1.05
    });
    state.ratio = d.ratio;
    state.ratioOver = d.over;
    if (d.racing) {
      state.ratioOver = 0;
      addLog('البث سبق الساعة (النسبة ' + d.ratio + ') — بعيد التشغيل من آخر نقطة على نفس البث');
      restartRun('سبق الساعة بنسبة ' + d.ratio);
      return;
    }
  }
  // لو الخرج سبق الساعة، بنقولها في اللوج بدل ما البث يبان طبيعي
  const sp = parseFloat(String(block.speed || '').replace('x', ''));
  if (Number.isFinite(sp) && sp > 1.25) {
    state.fastSamples = (state.fastSamples || 0) + 1;
    if (state.fastSamples === 3) {
      addLog('تحذير: الخرج بيتحرك أسرع من الوقت الحقيقي (' + sp.toFixed(2) + '×) — ده بيقصّر البث على يوتيوب');
    }
  } else {
    state.fastSamples = 0;
  }
  if (outTime > 0.2) {
    markAllLive();
    ensureYtLive();
    if (state.status === 'connecting' || state.status === 'reconnecting' || state.status === 'standby') {
      state.status = 'live';
      state.attempt = 0;
      state.error = null;
      state.errorCode = null;
      state.nextRetryInSec = null;
      if (state.stats.connectMs == null && run && run.startedAt) {
        state.stats.connectMs = Date.now() - run.startedAt;
      }
      addLog('البث مباشر — الوجهات بتستقبل بيانات');
      try { notify.streamStarted(snapshot()); } catch { /* ignore */ }
    }
  }
}

function onProgressData(chunk) {
  progressBuf += chunk.toString();
  const lines = progressBuf.split('\n');
  progressBuf = lines.pop() || '';
  let block = {};
  for (const line of lines) {
    const i = line.indexOf('=');
    if (i < 0) continue;
    const k = line.slice(0, i).trim();
    const v = line.slice(i + 1).trim();
    if (k === 'progress') {
      onProgressBlock(block);
      block = {};
    } else {
      block[k] = v;
    }
  }
}

function launch(reason) {
  state.spawns = (state.spawns || 0) + 1;
  addLog('تشغيل ffmpeg رقم ' + state.spawns + (reason ? ' — السبب: ' + reason : ''));
  // نسخة ffmpeg واحدة بس: لو فيه نسخة شغالة من محاولة سابقة، تتقتل قبل ما نبدأ غيرها،
  // وإلا بيبقى فيه اتنين بيبثوا لنفس الوجهة والتقدم بيتلخبط.
  if (proc) {
    try { proc.kill('SIGKILL'); } catch { /* ignore */ }
    proc = null;
    addLog('قفلت نسخة ffmpeg القديمة قبل ما أبدأ غيرها');
  }
  if (pullerRef) {
    try { pullerRef.kill('SIGKILL'); } catch { /* ignore */ }
    pullerRef = null;
  }
  const bin = resolveFfmpeg();
  const args = pipeline.buildArgs({ source: run.source, plan: run.plan, targets: run.targets });
  const line = pipeline.describeArgs(args, run.targets);
  addLog('ffmpeg ' + line);
  startHeartbeat();
  lastAdvanceOut = -1;
  lastAdvanceAt = Date.now();
  state.goneSince = 0;
  state.lastBytes = 0;
  state.lastBytesAt = Date.now();
  progressBuf = '';
  setLegs(run.targets);
  startYtWatch();
  grabPreview();
  state.status = 'connecting';

  // مصدر مباشر من الشبكة: نسحب بأقصى سرعة في أنبوب، والترميز بيقرا منه بمعدل 1.0
  let puller = null;
  if (pipeline.bufferedPull(run.source)) {
    puller = require('./bufferpull').start({
      url: run.source.url,
      bin,
      protocols: pipeline.sourceProtocols(),
      onLog: addLog,
      onError: (msg) => addLog('سحب المصدر اتقطع: ' + String(msg).slice(0, 160))
    });
    pullerRef = puller;
  }
  const p = spawn(bin, args, { stdio: [puller ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
  if (puller && puller.stdout && p.stdin) {
    puller.stdout.pipe(p.stdin);
    puller.stdout.on('error', () => { /* الأنبوب اتقفل مع نهاية البث */ });
    p.stdin.on('error', () => { /* نفس الحكاية */ });
  }
  proc = p;
  p.stdout.on('data', onProgressData);
  p.stderr.on('data', (chunk) => {
    const text = chunk.toString();
    for (const l of text.split('\n')) {
      const t = l.trim();
      if (t) addLog(t);
    }
    watchSlaves(text);
  });
  p.on('error', (e) => {
    addLog('مش قادر أشغّل ffmpeg: ' + logsafe.line(e.message, 160));
    if (proc === p) proc = null;
    onExit(-1, null, 'spawn');
  });
  p.on('exit', (code, signal) => {
    if (proc === p) proc = null;
    onExit(code, signal, 'exit');
  });

  if (timers.connect) clearTimeout(timers.connect);
  timers.connect = setTimeout(() => {
    timers.connect = null;
    if (proc === p && (state.status === 'connecting' || state.status === 'reconnecting')) {
      addLog('ffmpeg شغال بس مفيش بيانات وصلت الوجهات خلال ' + Math.round(CONNECT_MS / 1000) + ' ثانية');
      state.stats.disconnects += 1;
      try { p.kill('SIGKILL'); } catch { /* ignore */ }
    }
  }, CONNECT_MS);
}

function onExit(code, signal, how) {
  if (suppressExit > 0) { suppressExit -= 1; return; }
  if (!busy()) return;   // مفيش بث شغال أصلًا: مفيش حاجة نعملها
  clearTimers();
  if (intentional || state.status === 'stopping') {
    finish('stopped', 'البث اتوقف');
    return;
  }
  const tail = state.log.slice(-12).join('\n');
  const explained = errors.explain(tail);

  if (code === 0) {
    addLog('ffmpeg أنهى البث بشكل طبيعي (كود 0)');
    finish('ended', 'المصدر خلص');
    return;
  }

  state.stats.disconnects += 1;
  if (!scheduleSourceRetry('انقطاع (' + (explained.message || ('كود ' + code)) + ')')) {
    fail(explained.code || 'failed', explained.message || 'البث وقف', tail);
    finish('error', state.error);
  }
}

function scheduleSourceRetry(reason) {
  const settings = store.getSettings();
  const configured = settings.reconnectMax;
  const limit = configured == null || configured === '' ? MAX_ATTEMPTS : maxRestarts();
  if (state.attempt >= limit) return false;
  state.attempt += 1;
  const seconds = Number(settings.reconnectIntervalSec);
  const wait = seconds > 0 && Number.isFinite(seconds) ? reconnectDelayMs() : BACKOFF_MS[Math.min(state.attempt - 1, BACKOFF_MS.length - 1)];
  state.status = 'standby';
  state.nextRetryInSec = Math.round(wait / 1000);
  addLog(reason + ' — محاولة ' + state.attempt + ' من ' + limit + ' بعد ' + state.nextRetryInSec + ' ثانية');
  startStandby();
  timers.retry = setTimeout(() => {
    timers.retry = null;
    if (!intentional && state.status !== 'stopping') retry();
  }, wait);
  return true;
}

async function retry() {
  if (!run) { finish('error', 'مفيش مصدر أرجع له'); return; }
  state.status = 'reconnecting';
  state.nextRetryInSec = null;
  try {
    // روابط المصدر الموقعة بتنتهي: بنجيب غيرها من صفحة المصدر قبل أي محاولة.
    run.source = await resolveSource(run.pageUrl);
  } catch (e) {
    if (e && e.code === 'not_live') {
      addLog('المصدر خلص — بقفل البث والوجهات');
      finish('ended', 'المصدر خلص');
      return;
    }
    if (!scheduleSourceRetry('المصدر مش راضي يرد: ' + logsafe.line(e.message, 160))) {
      fail(e.code || 'source_failed', e.message || 'المصدر مش راضي يرد');
      finish('error', state.error);
    }
    return;
  }
  stopStandby();
  launch();
}

// ---------------------------------------------------------------- البداية

async function start(opts) {
  const o = opts || {};
  if (busy() || starting) throw new Error('في بث شغال بالفعل');
  starting = true;
  intentional = false;
  state.error = null;
  state.errorCode = null;
  state.reason = null;
  state.attempt = 0;
  state.nextRetryInSec = null;
  state.progress = null;
  state.log = [];
  state.stats = { disconnects: 0, attempts: 0, connectMs: null, bytesOut: 0, standbys: 0 };
  state.status = 'starting';
  state.kind = (o.source && o.source.kind) || null;
  state.ytLive = null;
  state.fastSamples = 0;
  state.durationSec = null;
  state.samples = [];
  state.fbVideoId = null;
  state.fbWatchUrl = null;
  state.outputRestarts = 0;
  state.goneSince = 0;
  state.lastBytes = 0;
  state.lastBytesAt = Date.now();

  try {
    const source = o.source || store.getSource(o.sourceId);
    if (source && !source.kind) { try { source.kind = require('./sourceurl').kindOfUrl(source.url); } catch { source.kind = 'live'; } }
    if (!source) throw new Error('اختار مصدر الأول');
    const destination = o.destination || store.getDestination(o.destinationId);
    if (!destination) throw new Error('اختار وجهة الأول');
    const problem = destinationProblem(destination);
    if (problem) throw new Error(problem);

    const targets = store.streamTargets(destination.id).map(targetOf);
    if (!targets.length) throw new Error('مفيش وجهة مفعّلة بمفتاح');
    secrets = targets.map((t) => t.key);

    const settings = store.getSettings();
    const plan = overlay.prepare(settings, store.listTickerItems(), { endWithSource: source.kind === 'file' });

    state.title = o.title || settings.videoTitle || source.name || 'بث';
    state.mode = o.mode || 'direct';
    state.sourceName = source.name || null;
    state.pageUrl = source.url;
    state.destinationName = targets.map((t) => t.name).join(' + ');
    state.startedAt = new Date();
    state.endAt = o.endAt ? new Date(o.endAt) : null;
    state.endedAt = null;
    state.overlay = plan ? plan.describe : null;
    state.broadcastId = null;
    state.streamId = null;
    state.watchUrl = null;

    addLog('بدء البث: مصدر «' + (source.name || '?') + '» على ' + targets.length + ' وجهة' +
      (plan ? ' · ' + plan.describe : ' · من غير لوجو'));

    // فحص واحد للكوكيز قبل البث — من غير ما يعطّل البث لو الفحص نفسه فشل
    try {
      const ck = await require('./ytsource').checkCookies({});
      addLog(ck.ok ? 'الكوكيز: ' + ck.message : 'تحذير: ' + ck.message);
    } catch (e) { /* الفحص مش شرط للبث */ }

    // فيسبوك: لو فيه توكن صفحة، بنعمل live_video وبناخد عنوان البث منه — مفيش مفتاح يدوي
    const fbTarget = targets.find((t) => t.platform === 'facebook');
    const fbToken = String(store.getSettings().facebookToken || '').trim();
    if (fbTarget && fbToken) {
      try {
        const fb = await require('./facebook').createLiveVideo(fbToken, { title: state.title, description: o.description });
        const parts = require('./facebook').splitStreamUrl(fb.secureStreamUrl || fb.streamUrl);
        if (!parts) throw new Error('فيسبوك مارجّعش عنوان بث مفهوم');
        fbTarget.serverUrl = parts.serverUrl;
        fbTarget.key = parts.key;
        state.fbVideoId = fb.id;
        state.fbWatchUrl = fb.watchUrl;
        addLog('فيسبوك: البث اتعمل لوحده على الصفحة' + (fb.id ? ' — رقم البث ' + fb.id : '') + ' (اللينك بيتكتب بعد القفل)');
      } catch (e) {
        addLog('فيسبوك رفض يعمل البث لوحده: ' + logsafe.line(e.message, 200) + ' — هبث بالمفتاح المحفوظ');
      }
    }

    // يوتيوب: في الوضع الكامل اللوحة بتنشئ البث بنفسها وتاخد watchUrl.
    if (state.mode === 'full') {
      const live = await google.createLive({ title: state.title, description: o.description || '', privacy: o.privacy || 'public', startAt: new Date() });
      state.broadcastId = live.broadcastId;
      state.streamId = live.streamId;
      state.watchUrl = live.watchUrl;
      // لازم وجهة يوتيوب حقيقية: مفيش رجوع صامت لوجهة تانية بمفتاح قديم
      const yt = targets.find((t) => t.platform === 'youtube');
      if (!yt) throw new Error('مفيش وجهة يوتيوب مفتوحة — مش هعرف أبث على البث اللي اتعمل');
      if (!live.rtmpUrl || !live.streamKey) throw new Error('يوتيوب مارجّعش عنوان ولا مفتاح للبث اللي اتعمل');
      yt.serverUrl = String(live.rtmpUrl);
      yt.key = String(live.streamKey);
      addLog('بث يوتيوب اتكوّن: ' + state.watchUrl);
      try {
        const st0 = await google.broadcastState(state.broadcastId);
        addLog('يوتيوب: البث اتعمل، حالته دلوقتي ' + (st0.lifeCycleStatus || 'مش معروفة') +
          ' — هيفتح أول ما البيانات توصل.');
      } catch (e) {
        addLog('يوتيوب: مش قادر أقرا حالة البث: ' + logsafe.line(e.message, 140));
      }
      // الصورة المصغرة: لو فيه صورة محفوظة بنرفعها على البث اللي اتعمل.
      // رفض يوتيوب للصورة بيتسجل وبيتخطى — الصورة عمرها ما توقف بث.
      if (o.thumbnail && o.thumbnail.data) {
        state.thumb = o.thumbnail;
        await ensureThumb();
      }
    } else if (o.watchUrl) {
      state.watchUrl = o.watchUrl;
    }

    run = {
      pageUrl: source.url,
      kind: source.kind || 'live',
      durationSec: null,
      source: source.kind === 'file'
        ? { kind: 'muxed', url: source.url, audioUrl: null, pageUrl: source.url, width: null, height: null, label: 'مسجل', silentAudio: source.silentAudio === true }
        : await resolveSource(source.url),
      plan,
      targets,
      mode: state.mode,
      startedAt: Date.now()
    };
    state.sourceUrl = run.source.url;
    if (run.kind === 'file') {
      try {
        const d = await require('./probe').durationOf(source.url);
        if (d && d > 0) { state.durationSec = Math.round(d); run.durationSec = state.durationSec; }
      } catch { /* المدة مش حرجة */ }
    }

    try {
      store.setActiveBroadcast({
        title: state.title,
        mode: state.mode,
        startedAt: state.startedAt.toISOString(),
        endAt: state.endAt ? state.endAt.toISOString() : null,
        sourceUrl: source.url,
        sourceName: state.sourceName,
        sourceId: source.id || null,
        destinationId: destination.id || null,
        destinationName: state.destinationName,
        targets: targets.map((t) => ({ id: t.id, name: t.name, platform: t.platform, serverUrl: t.serverUrl, key: t.key })),
        broadcastId: state.broadcastId,
        streamId: state.streamId,
        watchUrl: state.watchUrl
      });
    } catch (e) {
      addLog('مش قادر أحفظ حالة البث: ' + logsafe.line(e.message, 160));
    }

    launch();
    return snapshot();
  } catch (e) {
    fail(e.code || 'start_failed', e.message || 'البث مش قادر يبدأ');
    state.status = 'error';
    state.endedAt = new Date();
    run = null;
    throw e;
  } finally {
    starting = false;
  }
}

// ---------------------------------------------------------------- النهاية

async function completeFacebook() {
  if (!state.fbVideoId) return;
  const token = String(store.getSettings().facebookToken || '').trim();
  if (!token) return;
  try {
    await require('./facebook').endLiveVideo(token, state.fbVideoId);
    addLog('فيسبوك: البث اتقفل على الصفحة');
    // اللينك الحقيقي بيتجاب بعد القفل — معرّف البث نفسه مش لينك صالح
    const link = await require('./facebook').permalinkOf(token, state.fbVideoId);
    if (link) {
      state.fbWatchUrl = link;
      addLog('فيسبوك: لينك الفيديو — ' + link);
    } else {
      addLog('فيسبوك: مش قادر أجيب لينك الفيديو دلوقتي');
    }
  } catch (e) {
    addLog('مش قادر أقفل بث فيسبوك: ' + logsafe.line(e.message, 160));
  }
}

async function completeBroadcast() {
  await completeFacebook();
  if (state.mode !== 'full' || !state.broadcastId) return;
  try { await google.transition(state.broadcastId, 'complete'); } catch (e) { addLog('مش قادر أقفل بث يوتيوب: ' + logsafe.line(e.message, 160)); }
}

// أي وجهة كانت شغالة أو بتتصل، خلاص قفلت. الوجهة اللي وقعت بخطأ بتفضل بخطأها.
function markLegsStopped(legs) {
  for (const leg of (legs || state.legs)) {
    if (leg.status !== 'error') leg.status = 'stopped';
  }
}

function finish(result, reason) {
  stopHeartbeat();
  clearTimers();
  stopStandby();
  if (proc) {
    // القتل ده إحنا اللي عملناه: خروجه مش انقطاع، مايصحّش يفتح محاولة إعادة تشغيل
    suppressExit += 1;
    try { proc.kill('SIGKILL'); } catch { /* ignore */ }
    proc = null;
  }
  const wasBusy = state.status !== 'idle';
  state.endedAt = new Date();
  state.status = result === 'error' ? 'error' : 'idle';
  if (result === 'error') {
    state.error = state.error || reason || 'البث وقف بخطأ';
  } else {
    state.error = null;
    state.errorCode = null;
  }
  state.nextRetryInSec = null;
  state.progress = null;
  // الوجهات بتقفل مع البث: الشارة ترجع «متوقف» بدل ما تفضل «متصل» على لوحة واقفة
  markLegsStopped();
  if (result !== 'error') addLog(result === 'ended' ? 'البث خلص: ' + (reason || '') : 'البث اتوقف: ' + (reason || ''));

  try {
    store.addBroadcastRecord({
      at: new Date().toISOString(),
      title: state.title,
      result: result === 'error' ? 'error' : 'ok',
      reason: reason || null,
      sourceName: state.sourceName,
      destinationName: state.destinationName,
      startedAt: state.startedAt ? state.startedAt.toISOString() : null,
      watchUrl: state.watchUrl,
      durationSec: state.startedAt ? Math.round((Date.now() - state.startedAt.getTime()) / 1000) : null
    });
  } catch { /* ignore */ }

  try { store.clearActiveBroadcast(); } catch { /* ignore */ }

  if (wasBusy) {
    completeBroadcast();
    try { notify.streamEnded(snapshot(), result, reason); } catch { /* ignore */ }
  }
  run = null;
  state.startedAt = null;
  state.endAt = null;
}

async function stop(reason) {
  if (!busy() && state.status !== 'error') return snapshot();
  intentional = true;
  state.status = 'stopping';
  clearTimers();
  stopStandby();
  if (proc) {
    const p = proc;
    try { p.kill('SIGKILL'); } catch { /* ignore */ }
    await new Promise((r) => { p.once('exit', r); setTimeout(r, 3000); });
  }
  finish('stopped', reason || 'البث اتوقف من اللوحة');
  intentional = false;
  return snapshot();
}

// بعد إعادة تشغيل الحاوية: لو فيه بث مسجّل، بنكمّل عليه.
// إعادة التشغيل مش بتبدأ بث لوحدها. السبب: البث اللي بيتعمل بعد الريستارت بياخد
// هوية جديدة على يوتيوب، ومفيش ضمان إنه يستقبل، فبنوقف ونقول للناس بصراحة.
// لو حبيت ترجّع السلوك القديم يوم من الأيام: RESUME_ON_BOOT=1.
async function resumeOnBoot() {
  let rec = null;
  try { rec = store.getActiveBroadcast(); } catch { rec = null; }
  if (!rec || !rec.sourceUrl) return null;
  if (String(process.env.RESUME_ON_BOOT || '') !== '1') {
    addLog('كان فيه بث شغال قبل إعادة التشغيل — ماببدأتوش لوحدي. اضغط «ابدأ البث» لما تكون جاهز.');
    state.status = 'error';
    state.error = 'البث اتقطع بسبب إعادة تشغيل السيرفر — اضغط ابدأ البث من جديد';
    state.errorCode = 'interrupted';
    state.endedAt = new Date();
    try { store.clearActiveBroadcast(); } catch { /* ignore */ }
    return null;
  }
  addLog('لقيت بث مسجّل من قبل إعادة التشغيل — بكمّل عليه');
  const saved = rec.destinationId ? store.getDestination(rec.destinationId) : null;
  const destination = saved
    || (rec.targets && rec.targets.length
      ? { id: 'resume', name: rec.destinationName || 'الوجهات المحفوظة', platform: rec.targets[0].platform, serverUrl: rec.targets[0].serverUrl, key: rec.targets[0].key }
      : store.getDestination(null));
  if (!destination) { try { store.clearActiveBroadcast(); } catch { /* ignore */ } return null; }
  try {
    return await start({
      source: { id: rec.sourceId || null, name: rec.sourceName || 'المصدر', url: rec.sourceUrl },
      destination,
      mode: rec.mode || 'direct',
      title: rec.title || undefined,
      endAt: rec.endAt || undefined
    });
  } catch (e) {
    addLog('مش قادر أكمّل البث المحفوظ: ' + logsafe.line(e.message, 200));
    return null;
  }
}

function pauseForRestart() {
  if (proc) { try { proc.kill('SIGKILL'); } catch { /* ignore */ } }
  stopHeartbeat();
  stopStandby();
  clearTimers();
}

module.exports = {
  ratioDecision,
  ytWatchStep,
  ytLifeDecision,
  outputStallDecision,
  outputSilenceDecision,
  silenceDefaults,
  restartInFlight,
  beginRestart,
  clearTimers,
  sourceGoneVerdict,
  start,
  stop,
  snapshot,
  busy,
  resumeOnBoot,
  pauseForRestart,
  keyProblem,
  destinationProblem,
  targetOf,
  sourceGone,
  goneTimeoutSec,
  goneTooLong,
  markLegsStopped,
  ensureThumb
};
