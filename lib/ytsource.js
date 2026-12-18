'use strict';

// حل روابط يوتيوب لرابط تشغيل يفتحه ffmpeg، عن طريق yt-dlp.
// الكوكيز بتتقرا من متغير البيئة YT_COOKIES، وممكن تبقى محتوى cookies.txt زي ما هو
// أو نسخته base64، والاتنين مقبولين.
// بتتكتب في ملف مؤقت لكل نداء وبيتمسح بعده.

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// مسار yt-dlp: بنفضل مسار مطلق لنسخة الـvenv عشان مفيش نسخة تانية تسبقها على PATH
function resolveYtDlp() {
  const explicit = String(process.env.YT_DLP_BIN || '').trim();
  if (explicit) return explicit;
  const venv = '/opt/yt-dlp/bin/yt-dlp';
  try { if (fs.existsSync(venv)) return venv; } catch { /* ignore */ }
  return 'yt-dlp';
}

const YT_DLP = resolveYtDlp();
const DEFAULT_TIMEOUT_MS = 40000;
const SOCKET_TIMEOUT_SEC = 15;
// ملف الكوكيز الدائم على الفوليوم، عشان الجلسة تعيش أطول من متغير البيئة
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const COOKIE_PATH = path.join(DATA_DIR, 'yt_cookies.txt');
const MAX_STDOUT = 8 * 1024 * 1024;

const YT_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com'
]);

// الرسايل اللي بتوصل للوحة، كل كود ليه جملة واحدة واضحة
const MESSAGES = {
  not_youtube: 'الرابط ده مش رابط يوتيوب.',
  not_supported: 'الرابط ده مش رابط يوتيوب ولا فيسبوك.',
  fb_login: 'فيديو فيسبوك محتاج تسجيل دخول: الكوكيز المحفوظة مش داخلة حساب فيسبوك. حط كوكيز حساب فيسبوك في صندوق الكوكيز.',
  fb_private: 'فيديو فيسبوك خاص أو مش متاح للحساب اللي في الكوكيز.',
  fb_geo: 'فيديو فيسبوك محجوب في البلد اللي السيرفر شغال منه.',
  fb_failed: 'فيسبوك رفض سحب الفيديو.',
  cookies_missing: 'مفيش كوكيز يوتيوب على السيرفر: متغير YT_COOKIES فاضي. من غير كوكيز يوتيوب بيرفض السحب.',
  cookies_invalid: 'متغير YT_COOKIES مش شكله ملف كوكيز. حط محتوى cookies.txt زي ما هو، أو نسخته base64.',
  yt_dlp_missing: 'أداة yt-dlp مش متسطبة على السيرفر، فمش قادرين نسحب من يوتيوب.',
  timeout: 'يوتيوب ماردش في الوقت المسموح. جرب تاني.',
  bot_check: 'يوتيوب طلب تأكيد إنك مش روبوت. الكوكيز محتاجة تتجدد من متصفح متسجل عليه.',
  cookies_expired: 'كوكيز يوتيوب انتهت أو مش صالحة. جدد YT_COOKIES.',
  login_required: 'يوتيوب محتاج تسجيل دخول للفيديو ده: خاص أو للأعضاء بس.',
  unavailable: 'الفيديو مش متاح: اتحذف، أو محجوب في بلد السيرفر، أو اللينك غلط.',
  not_live: 'الفيديو ده مش بث مباشر شغال دلوقتي.',
  no_formats: 'يوتيوب رجع الفيديو من غير أي صيغة نشغلها.',
  no_hls: 'مفيش صيغة HLS للبث ده، فمش هنقدر نمرره لـ ffmpeg.',
  no_audio: 'الصيغة اللي اتلاقت صورة من غير صوت، فالبث هيمشي ساكت.',
  separate_streams: 'يوتيوب مش بيوفر للرابط ده غير صورة وصوت منفصلين، ومفيش صيغة واحدة مدمجة نمررها لـ ffmpeg كرابط واحد.',
  no_video_stream: 'الرابط ده بيرجع صوت بس من غير صورة، فمفيش بث يتعرض.',
  no_audio_stream: 'الرابط ده بيرجع صورة بس من غير صوت، والبانل مش لاقي مسار صوت منفصل.',
  failed: 'yt-dlp فشل من غير سبب واضح.'
};

const ERROR_RULES = [
  { code: 'bot_check', re: /sign in to confirm (you.{0,2}re not a bot|your age)|confirm you.{0,2}re not a bot/i },
  { code: 'cookies_expired', re: /cookies?.*(expired|invalid)|failed to decrypt|does not look like a netscape/i },
  { code: 'login_required', re: /members-only|private video|login required|sign in to view|this video is private/i },
  { code: 'not_live', re: /not currently live|this live event will begin|premieres in|is_upcoming|live stream recording is not available/i },
  { code: 'unavailable', re: /video unavailable|has been removed|not available in your country|http error 404|this video is unavailable/i },
  { code: 'no_formats', re: /requested format is not available|no video formats found|no formats found/i }
];

function message(code) {
  return MESSAGES[code] || MESSAGES.failed;
}

function fail(code, extra) {
  const base = message(code);
  return { ok: false, code: code, error: extra ? base + ' (' + extra + ')' : base };
}

// بيدور على سطر الخطأ الحقيقي، ويتجاهل تحذيرات بايثون والبلجنز
function firstLine(text) {
  const lines = String(text || '').split('\n').map((x) => x.trim()).filter(Boolean);
  const err = lines.filter((l) => /^ERROR:/i.test(l)).pop()
    || lines.filter((l) => !/^WARNING:|^Deprecated Feature:|Permission error while accessing modules|^\[.*\] Extracting URL/i.test(l)).pop()
    || '';
  const clean = err.replace(/^ERROR:\s*/i, '');
  return clean.length > 120 ? clean.slice(0, 120) + '…' : clean;
}

function isYouTubeUrl(raw) {
  const value = String(raw == null ? '' : raw).trim();
  if (!value) return false;
  let u;
  try { u = new URL(value); } catch { return false; }
  const proto = u.protocol.toLowerCase();
  if (proto !== 'http:' && proto !== 'https:') return false;
  return YT_HOSTS.has(u.hostname.toLowerCase());
}

// فيسبوك كمان: yt-dlp بيعرف يسحب الفيديوهات والبث المباشر من هنا
const FB_HOSTS = new Set([
  'facebook.com',
  'www.facebook.com',
  'web.facebook.com',
  'm.facebook.com',
  'fb.watch',
  'www.fb.watch',
  'fb.me',
  'www.fb.me'
]);

function hostOf(raw) {
  const value = String(raw == null ? '' : raw).trim();
  if (!value) return null;
  let u;
  try { u = new URL(value); } catch { return null; }
  const proto = u.protocol.toLowerCase();
  if (proto !== 'http:' && proto !== 'https:') return null;
  return u.hostname.toLowerCase();
}

function isFacebookUrl(raw) {
  const host = hostOf(raw);
  if (!host) return false;
  if (FB_HOSTS.has(host)) return true;
  return host.endsWith('.facebook.com') || host.endsWith('.fb.watch');
}

// الروابط اللي بنمررها لـ yt-dlp. أي حاجة تانية بتروح لـ ffmpeg زي ما هي.
function isSupportedSourceUrl(raw) {
  return isYouTubeUrl(raw) || isFacebookUrl(raw);
}

// بتعرف شكل ملف الكوكيز: سطر Netscape، أو سطر HttpOnly، أو سطر مفصول بـ tab
function looksLikeCookies(text) {
  const value = String(text || '').trim();
  if (!value) return false;
  if (/^#\s*Netscape HTTP Cookie File/i.test(value)) return true;
  const first = value.split('\n')[0].trim();
  if (first.indexOf('#HttpOnly_') === 0) return true;
  return first.indexOf('\t') !== -1;
}

function readCookieFile() {
  try {
    const text = fs.readFileSync(COOKIE_PATH, 'utf8');
    if (!looksLikeCookies(text)) return { ok: false, code: 'corrupt' };
    return { ok: true, text: text };
  } catch (e) {
    return { ok: false, code: e && e.code === 'ENOENT' ? 'missing' : 'unreadable' };
  }
}

// كتابة ذرية: ملف مؤقت وبعده rename، والصلاحية 0600
function writeCookieFile(text) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = COOKIE_PATH + '.tmp-' + process.pid;
    fs.writeFileSync(tmp, text, { mode: 0o600 });
    fs.renameSync(tmp, COOKIE_PATH);
    try { fs.chmodSync(COOKIE_PATH, 0o600); } catch { /* ignore */ }
    return true;
  } catch {
    return false;
  }
}

// YT_COOKIES ممكن يكون محتوى cookies.txt زي ما هو، أو نسخته base64
function cookiesFromEnv() {
  const raw = String(process.env.YT_COOKIES || '').trim();
  if (!raw) return { ok: false, code: 'cookies_missing' };
  if (looksLikeCookies(raw)) return { ok: true, text: raw };
  const compact = raw.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/=_-]+$/.test(compact)) return { ok: false, code: 'cookies_invalid' };
  let text;
  try { text = Buffer.from(compact, 'base64').toString('utf8'); } catch { return { ok: false, code: 'cookies_invalid' }; }
  if (!looksLikeCookies(text)) return { ok: false, code: 'cookies_invalid' };
  return { ok: true, text: text };
}

// حالة ملف الكوكيز، للعرض في اللوحة

// فحص الكوكيز: نداء واحد صغير على يوتيوب بنفس الكوكيز، وبنشوف رد يوتيوب نفسه.
// مش بنقرا تاريخ الملف — الملف ممكن يكون جديد ومش شغال.
const COOKIE_CHECK_URL = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ';
const COOKIE_CHECK_TTL_MS = 10 * 60 * 1000;
let lastCookieCheck = null;

function classifyCookieCheck(r) {
  if (r.ok) return { ok: true, code: 'ok', message: 'الكوكيز شغالة — يوتيوب قاريها.' };
  const raw = String((r.stderr || '') + ' ' + (r.stdout || ''));
  const rule = ERROR_RULES.find((x) => x.re.test(raw));
  const code = rule ? rule.code : 'failed';
  if (code === 'bot_check' || code === 'cookies_expired' || code === 'login_required') {
    return {
      ok: false,
      code: 'expired',
      message: 'الكوكيز انتهت — يوتيوب رفضها. جدد ملف الكوكيز من متصفح متسجل عليه وحطه في الصندوق تحت.',
      detail: message(code)
    };
  }
  return {
    ok: false,
    code: 'unknown',
    message: 'مش عارف أتأكد من الكوكيز دلوقتي — يوتيوب مردش زي المتوقع.',
    detail: firstLine(raw) || message(code)
  };
}

async function checkCookies(opts) {
  const o = opts || {};
  if (!o.force && lastCookieCheck && Date.now() - lastCookieCheck.at < COOKIE_CHECK_TTL_MS) {
    return Object.assign({ cached: true }, lastCookieCheck);
  }
  const cookies = openCookies();
  if (!cookies.ok) {
    const out = { ok: false, code: 'missing', message: 'مفيش كوكيز على السيرفر — حط ملف الكوكيز الأول.', at: Date.now() };
    lastCookieCheck = out;
    return out;
  }
  let r;
  try {
    r = await exec(['--ignore-config', '--no-warnings', '--no-progress', '--simulate', '--skip-download',
      '--socket-timeout', String(SOCKET_TIMEOUT_SEC), '--cookies', cookies.file, '--print', '%(id)s', COOKIE_CHECK_URL], 25000);
  } catch (e) {
    r = { ok: false, stderr: String(e && e.message || e) };
  } finally {
    closeCookies(cookies);
  }
  const verdict = classifyCookieCheck(r);
  const out = Object.assign({ at: Date.now(), checkedUrl: COOKIE_CHECK_URL }, verdict);
  lastCookieCheck = out;
  return out;
}

function cookieStatus() {
  const stored = readCookieFile();
  const env = cookiesFromEnv();
  let updatedAt = null;
  let updatedLabel = null;
  if (stored.ok) {
    try {
      const stat = fs.statSync(COOKIE_PATH);
      updatedAt = stat.mtime.toISOString();
      try { updatedLabel = stat.mtime.toLocaleString('en-GB', { timeZone: 'Africa/Cairo' }); } catch { updatedLabel = updatedAt; }
    } catch { /* ignore */ }
  }
  return {
    present: stored.ok,
    chars: stored.ok ? stored.text.length : 0,
    updatedAt: updatedAt,
    updatedLabel: updatedLabel,
    fileState: stored.ok ? 'present' : stored.code,
    envFallback: !stored.ok && env.ok,
    path: COOKIE_PATH
  };
}

// حفظ كوكيز ملصوقة من اللوحة
function saveCookies(text) {
  const value = String(text == null ? '' : text);
  if (!value.trim()) return { ok: false, error: 'الصندوق فاضي. الصق محتوى cookies.txt الأول.' };
  if (value.length > 400000) return { ok: false, error: 'النص كبير أوي، ده مش ملف كوكيز عادي.' };
  if (!looksLikeCookies(value)) {
    return { ok: false, error: 'النص ده مش شكله ملف كوكيز. لازم يبقى فيه سطر "# Netscape HTTP Cookie File" أو سطر فيه الدومين وبعده tab، زي اللي يطلع من إضافة تصدير الكوكيز.' };
  }
  if (!writeCookieFile(value)) return { ok: false, error: 'مش قادر أكتب ملف الكوكيز على السيرفر.' };
  return { ok: true };
}

function clearCookies() {
  try {
    fs.unlinkSync(COOKIE_PATH);
    return true;
  } catch (e) {
    return !e || e.code === 'ENOENT';
  }
}

// بتكتب الكوكيز في ملف مؤقت خاص لكل نداء، وبترجع مقبض لازم يتنضف
function openCookies() {
  const stored = readCookieFile();
  let text = '';
  let cookieSource = '';
  let note = '';
  if (stored.ok) {
    text = stored.text;
    cookieSource = 'file';
  } else {
    note = stored.code;
    const fromEnv = cookiesFromEnv();
    if (!fromEnv.ok) return { ok: false, code: fromEnv.code, note: note, cookieSource: 'env' };
    text = fromEnv.text;
    cookieSource = 'env';
    if (stored.code === 'missing') writeCookieFile(text);
  }
  let dir;
  try {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytc-'));
    const file = path.join(dir, 'cookies.txt');
    fs.writeFileSync(file, text, { mode: 0o600 });
    return { ok: true, dir: dir, file: file, cookieSource: cookieSource, note: note };
  } catch {
    if (dir) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ } }
    return { ok: false, code: 'cookies_invalid' };
  }
}

// بعد أي نداء ناجح، بنرجع نكتب ملف الكوكيز اللي yt-dlp حدّثه في الملف الدائم
function persistFromHandle(handle) {
  if (!handle || !handle.ok || !handle.file) return false;
  try {
    const text = fs.readFileSync(handle.file, 'utf8');
    if (!looksLikeCookies(text)) return false;
    return writeCookieFile(text);
  } catch {
    return false;
  }
}

function closeCookies(handle) {
  if (!handle || !handle.dir) return;
  try { fs.rmSync(handle.dir, { recursive: true, force: true }); } catch { /* ignore */ }
}

function spawnCapture(bin, args, timeoutMs) {
  return new Promise((resolve) => {
    let proc = null;
    let done = false;
    let stdout = '';
    let stderr = '';
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { if (proc) proc.kill('SIGKILL'); } catch { /* ignore */ }
      resolve(result);
    };
    const timer = setTimeout(() => {
      finish({ code: null, stdout: stdout, stderr: stderr, timedOut: true, spawnError: null });
    }, Math.max(1000, Number(timeoutMs) || DEFAULT_TIMEOUT_MS));
    try {
      proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      finish({ code: null, stdout: '', stderr: '', timedOut: false, spawnError: e });
      return;
    }
    proc.stdout.on('data', (d) => {
      stdout += d.toString();
      if (stdout.length > MAX_STDOUT) stdout = stdout.slice(-MAX_STDOUT);
    });
    proc.stderr.on('data', (d) => {
      stderr += d.toString();
      if (stderr.length > 64000) stderr = stderr.slice(-64000);
    });
    proc.on('error', (e) => finish({ code: null, stdout: stdout, stderr: stderr, timedOut: false, spawnError: e }));
    proc.on('close', (code) => finish({ code: code, stdout: stdout, stderr: stderr, timedOut: false, spawnError: null }));
  });
}

function run(args, timeoutMs) {
  return spawnCapture(YT_DLP, args, timeoutMs);
}

// نسأل yt-dlp مرة واحدة: نسخته، وهل بيعرف --js-runtimes
let capsCache = null;
async function capabilities() {
  if (capsCache) return capsCache;
  const help = await run(['--help'], 15000);
  const version = await run(['--version'], 15000);
  capsCache = {
    bin: YT_DLP,
    version: firstLine(version.stdout) || null,
    versionError: version.spawnError ? String(version.spawnError.message) : (version.code === 0 ? null : firstLine(version.stderr) || 'exit ' + version.code),
    jsSupported: /--js-runtimes/.test(String(help.stdout || '')),
    helpError: help.spawnError ? String(help.spawnError.message) : null
  };
  return capsCache;
}

// بيشغّل yt-dlp وبيرجع نتيجة مفهومة بدل ما يرمي استثناء
async function exec(args, timeoutMs) {
  const caps = await capabilities();
  const jsFlag = caps.jsSupported ? ['--js-runtimes', 'node'] : [];
  let r = await run(jsFlag.concat(args), timeoutMs);
  if (r.spawnError) {
    return { ok: false, result: fail(r.spawnError.code === 'ENOENT' ? 'yt_dlp_missing' : 'failed', firstLine(r.spawnError.message)) };
  }
  // نسخة قديمة من yt-dlp مش بتعرف --js-runtimes: نعيد من غيرها
  if (!r.timedOut && r.code !== 0 && /no such option|unrecognized arguments/i.test(r.stderr)) {
    r = await run(args.filter((a) => a !== '--ignore-no-formats-error'), timeoutMs);
    if (r.spawnError) {
      return { ok: false, result: fail(r.spawnError.code === 'ENOENT' ? 'yt_dlp_missing' : 'failed', firstLine(r.spawnError.message)) };
    }
  }
  if (r.timedOut) return { ok: false, result: fail('timeout') };
  if (r.code !== 0) {
    const rule = ERROR_RULES.find((x) => x.re.test(r.stderr));
    const reason = firstLine(r.stderr);
    const result = fail(rule ? rule.code : 'failed', reason);
    result.raw = reason;
    return { ok: false, result: result };
  }
  return { ok: true, stdout: r.stdout, stderr: r.stderr };
}

// مزوّد PO token: بيتنادى وقت الحاجة بس (وضع السكربت)، ومش شرط إنه يكون متسطّب
const POT_HOME = process.env.BGUTIL_POT_HOME || '/opt/bgutil-pot/server';
function potArgs() {
  try {
    if (require('node:fs').existsSync(POT_HOME)) {
      return ['--extractor-args', 'youtubepot-bgutilscript:server_home=' + POT_HOME];
    }
  } catch { /* مش مشكلة */ }
  return [];
}

function baseArgs(cookies, url, client) {
  return [
    '--ignore-config',
    '--no-playlist',
    '--no-warnings',
    '--no-progress',
    '--socket-timeout', String(SOCKET_TIMEOUT_SEC),
    '--cookies', cookies.file
  ].concat(potArgs()).concat(clientArgs(client)).concat([url]);
}

// عملاء يوتيوب اللي بنجربهم بالترتيب، أول واحد بيرجع صيغ شغالة بنكمل بيه
const PLAYER_CLIENTS = ['default', 'tv', 'web_safari', 'mweb', 'tv_embedded', 'android_vr', 'ios', 'android', 'web_creator'];

// صيغة HLS؟ (بروتوكول m3u8 أو رابط m3u8)
function isM3u8Format(f) {
  return String(f.protocol || '').toLowerCase().indexOf('m3u8') !== -1
    || /\.m3u8(\?|$)/i.test(String(f.url || ''));
}

function hasVideo(f) { return String(f.vcodec || 'none') !== 'none'; }
function hasAudio(f) { return String(f.acodec || 'none') !== 'none'; }
function isPlayable(f) {
  if (!f) return false;
  if (f.has_drm === true) return false;
  return typeof f.url === 'string' && f.url.length > 0 && String(f.ext || '') !== 'mhtml';
}

function formatScore(f) {
  return (Number(f.height) || 0) * 1e6 + (Number(f.tbr) || 0) * 1e3 + (Number(f.fps) || 0);
}

// بنفضّل الصيغة اللي شكلها 16:9، لأن اللي بيتعرض في المشغل بيبقى 16:9
// حتى لو يوتيوب بيقدم نسخة مربعة أو طولية أعلى دقة أو أعلى bitrate.
const TARGET_ASPECT = 16 / 9;
const ASPECT_TOLERANCE = 0.08; // حوالي 8% بعيد عن 16:9 لسه بنعتبره عريض
const MAX_PREFERRED_HEIGHT = 1080;

function aspectOf(f) {
  const w = Number(f && f.width) || 0;
  const h = Number(f && f.height) || 0;
  if (!w || !h) return null;
  return w / h;
}

// 0 يعني 16:9 بالظبط، والرقم بيكبر كل ما الشكل بعد عن كده
function aspectDistance(f) {
  const ar = aspectOf(f);
  if (!ar) return null;
  return Math.abs(Math.log(ar / TARGET_ASPECT));
}

function isWidescreen(f) {
  const d = aspectDistance(f);
  return d !== null && d <= ASPECT_TOLERANCE;
}

function aspectLabel(f) {
  const ar = aspectOf(f);
  return ar === null ? '?' : ar.toFixed(3);
}

function sizeLabel(f) {
  const w = Number(f && f.width) || 0;
  const h = Number(f && f.height) || 0;
  return (w || '?') + 'x' + (h || '?');
}

// الترتيب داخل نفس النوع: 16:9 الأول، وبعدين أعلى دقة في حدود معقولة، وبعدين أعلى bitrate
function byWidescreenThenSize(a, b) {
  const da = aspectDistance(a);
  const db = aspectDistance(b);
  if (da !== db) return da - db;
  return (Number(b.height) || 0) - (Number(a.height) || 0) || formatScore(b) - formatScore(a);
}

// بنختار من الصيغ العريضة اللي في حدود الدقة، ولو كلها فوق الحد بناخد أقلها
function pickWidescreen(wide) {
  const within = wide.filter((f) => (Number(f.height) || 0) <= MAX_PREFERRED_HEIGHT);
  const pool = within.length ? within : wide;
  return pool.slice().sort(byWidescreenThenSize)[0];
}

function logChoice(tier, matches, chosen, widescreen) {
  try {
    const table = matches
      .map((f) => (f.format_id || '?') + ' ' + sizeLabel(f) + ' ar=' + aspectLabel(f) + ' tbr=' + (Number(f.tbr) || 0))
      .join(' | ');
    console.log(
      '[yt] ' + tier + ' candidates: ' + table +
      ' -> chosen ' + (chosen.format_id || '?') + ' ' + sizeLabel(chosen) + ' ar=' + aspectLabel(chosen) +
      (widescreen ? ' (16:9 preferred)' : ' (fallback: no 16:9 rendition)')
    );
  } catch (e) { /* اللوج مش مهم */ }
}

// ترتيب الاختيار: HLS مدمج، أي صيغة مدمجة، HLS صورة بس
function chooseFormat(formats) {
  const list = (formats || []).filter(isPlayable);
  const tiers = [
    { tier: 'muxed_hls', test: (f) => isM3u8Format(f) && hasVideo(f) && hasAudio(f) },
    { tier: 'muxed_any', test: (f) => hasVideo(f) && hasAudio(f) },
    { tier: 'hls_video', test: (f) => isM3u8Format(f) && hasVideo(f) }
  ];
  for (const t of tiers) {
    const matches = list.filter(t.test);
    if (!matches.length) continue;
    const wide = matches.filter(isWidescreen);
    // مفيش أي صيغة قريبة من 16:9: نرجع للسلوك القديم بالظبط
    const chosen = wide.length
      ? pickWidescreen(wide)
      : matches.slice().sort((a, b) => formatScore(b) - formatScore(a))[0];
    logChoice(t.tier, matches, chosen, wide.length > 0);
    return { tier: t.tier, format: chosen, widescreen: wide.length > 0 };
  }
  return null;
}

function describeFormat(chosen) {
  const f = chosen.format;
  return {
    formatId: f.format_id || null,
    tier: chosen.tier,
    width: f.width || null,
    height: f.height || null,
    aspect: aspectOf(f) === null ? null : Math.round(aspectOf(f) * 1000) / 1000,
    widescreen: isWidescreen(f),
    fps: f.fps || null,
    vcodec: f.vcodec || null,
    acodec: f.acodec || null,
    audio: hasAudio(f),
    protocol: isM3u8Format(f) ? 'hls' : 'direct'
  };
}

// لو مفيش صيغة مدمجة خالص، بنقول ده صريح بدل no_formats
// بنجيب رابط مباشر لصيغة واحدة بـ -g
async function urlForFormat(url, cookies, opts, f, client) {
  const direct = String((f && f.url) || '');
  const args = ['-f', String(f && f.format_id), '-g'].concat(baseArgs(cookies, url, client));
  const r = await exec(args, opts.timeoutMs);
  if (r.ok) {
    const urls = String(r.stdout || '').split('\n').map((x) => x.trim()).filter(Boolean);
    if (urls.length === 1 && /^https?:\/\//i.test(urls[0])) return urls[0];
  }
  if (/^https?:\/\//i.test(direct)) return direct;
  return null;
}

// بنفضّل AAC-LC (mp4a.40.2) على HE-AAC: الـSBR في HE-AAC بيرجع أخطاء فك في بعض الحزم
function pickAudio(audios) {
  const score = (f) => (Number(f.abr) || Number(f.tbr) || 0) * 1e3 + (Number(f.asr) || 0);
  const lc = audios.filter((f) => /^mp4a\.40\.2/i.test(String(f.acodec || '')));
  const pool = lc.length ? lc : audios;
  return pool.slice().sort((a, b) => score(b) - score(a))[0];
}

// مفيش صيغة مدمجة: بناخد أعلى صورة 16:9 + مسار الصوت، والاتنين بيروحوا لـ ffmpeg كمدخلين
async function resolveSeparate(url, cookies, opts, formats, client) {
  const list = (formats || []).filter(isPlayable);
  const videos = list.filter((f) => hasVideo(f) && !hasAudio(f));
  const audios = list.filter((f) => hasAudio(f) && !hasVideo(f));
  if (!videos.length && !audios.length) return fail('no_formats', '');
  if (!videos.length) return fail('no_video_stream', '');
  if (!audios.length) return fail('no_audio_stream', '');
  const wide = videos.filter(isWidescreen);
  const video = wide.length ? pickWidescreen(wide) : videos.slice().sort((a, b) => formatScore(b) - formatScore(a))[0];
  const audio = pickAudio(audios);
  const videoUrl = await urlForFormat(url, cookies, opts, video, client);
  if (!videoUrl) return fail('no_video_stream', '');
  const audioUrl = await urlForFormat(url, cookies, opts, audio, client);
  if (!audioUrl) return fail('no_audio_stream', '');
  try {
    console.log('[yt] separate streams: video ' + (video.format_id || '?') + ' ' + sizeLabel(video) + ' ar=' + aspectLabel(video) +
      ' + audio ' + (audio.format_id || '?') + ' ' + (audio.acodec || '?') + ' ' + (Number(audio.abr) || Number(audio.tbr) || 0) + 'k');
  } catch (e) { /* ignore */ }
  return {
    ok: true,
    code: 'ok',
    url: videoUrl,
    audioUrl: audioUrl,
    formatId: String(video.format_id || '?') + '+' + String(audio.format_id || '?'),
    tier: 'separate',
    height: video.height || null,
    width: video.width || null,
    fps: video.fps || null,
    vcodec: video.vcodec || null,
    acodec: audio.acodec || null,
    audio: true,
    protocol: isM3u8Format(video) ? 'hls' : 'direct',
    client: client || 'default'
  };
}

// نداء سرد الصيغ: من غير أي اختيار صيغة، ومن غير ما يوقف لو الاختيار الافتراضي فشل
function listingArgs(cookies, url, client) {
  return ['-J', '--ignore-no-formats-error'].concat(baseArgs(cookies, url, client));
}

// نفس السرد من غير --ignore-no-formats-error، عشان نشوف خطأ yt-dlp الحقيقي
function rawListingArgs(cookies, url, client) {
  return ['-J', '--ignore-config', '--no-playlist', '--no-warnings', '--no-progress', '--socket-timeout', String(SOCKET_TIMEOUT_SEC), '--cookies', cookies.file]
    .concat(clientArgs(client)).concat([url]);
}

// نفس السرد بس من غير كوكيز، للمقارنة
function listingArgsNoCookies(url, client) {
  return ['-J', '--ignore-no-formats-error', '--ignore-config', '--no-playlist', '--no-warnings', '--no-progress', '--socket-timeout', String(SOCKET_TIMEOUT_SEC)]
    .concat(clientArgs(client)).concat([url]);
}

function clientArgs(client) {
  if (!client || client === 'default') return [];
  return ['--extractor-args', 'youtube:player_client=' + client];
}

// كل العملاء فشلوا: بنقول مين اتجرب ونتيجة كل واحد
function allClientsFailed(tried, last) {
  const rows = tried || [];
  const detail = rows.map((r) => r.client + ': ' + (r.code || 'failed') + (r.note ? ' (' + r.note + ')' : '')).join(' | ');
  const codes = Array.from(new Set(rows.map((r) => r.code).filter(Boolean)));
  // لو كلهم وقعوا على نفس السبب (مثلاً bot_check) نعرض السبب ده بدل no_formats
  const code = codes.length === 1 && codes[0] !== 'no_formats' ? codes[0] : 'no_formats';
  const extra = last && last.code && last.code !== code ? ' [' + last.code + ']' : '';
  return {
    ok: false,
    code: code,
    error: message(code) + ' (العملاء اللي اتجربوا: ' + PLAYER_CLIENTS.join(', ') + (detail ? ' — ' + detail : '') + ')' + extra,
    clientsTried: PLAYER_CLIENTS.slice(),
    clientResults: rows
  };
}

// بيدور على أول عميل بيرجع قايمة صيغ فيها حاجة نشتغل عليها
async function loadWithClients(url, cookies, opts) {
  const tried = [];
  const budget = Number(opts.totalTimeoutMs || 90000);
  const started = Date.now();
  let last = null;
  // عملاء يوتيوب ملهمش معنى على فيسبوك، فبنحاول مرة واحدة بس بدل تسع محاولات متطابقة
  const clients = isFacebookUrl(url) ? ['default'] : PLAYER_CLIENTS;
  for (const client of clients) {
    if (Date.now() - started > budget) { tried.push({ client: client, code: 'skipped_no_time' }); break; }
    const args = listingArgs(cookies, url, client);
    const r = await exec(args, opts.timeoutMs);
    if (!r.ok) {
      tried.push({ client: client, code: r.result.code });
      last = r.result;
      if (r.result.code === 'timeout') break;
      continue;
    }
    let info;
    try { info = JSON.parse(r.stdout); } catch { tried.push({ client: client, code: 'bad_json' }); last = fail('failed', 'رد yt-dlp مش JSON'); continue; }
    const all = Array.isArray(info.formats) ? info.formats : [];
    const usable = all.filter(isPlayable);
    if (!usable.length) {
      const drm = all.filter((f) => f && f.has_drm === true).length;
      const noUrl = all.filter((f) => f && !f.url).length;
      const note = all.length ? all.length + ' \u0635\u064a\u063a\u0629\u060c \u0645\u0646\u0647\u0627 ' + drm + ' \u0645\u062d\u0645\u064a\u0629 DRM \u0648' + noUrl + ' \u0645\u0646 \u063a\u064a\u0631 \u0631\u0627\u0628\u0637' : '';
      tried.push({ client: client, code: all.length ? 'no_usable_formats' : 'no_formats', note: note });
      last = fail('no_formats', firstLine(r.stderr));
      last.raw = firstLine(r.stderr);
      continue;
    }
    return { ok: true, info: info, client: client, tried: tried };
  }
  return { ok: false, tried: tried, result: allClientsFailed(tried, last), last: last };
}

// آخر محاولة: مقبول من yt-dlp نفسه اسمه best
async function tryBest(url, cookies, opts, client) {
  const args = ['-f', 'best', '-g'].concat(baseArgs(cookies, url, client));
  const r = await exec(args, opts.timeoutMs);
  if (!r.ok) return null;
  const urls = String(r.stdout || '').split('\n').map((x) => x.trim()).filter(Boolean);
  if (urls.length !== 1 || !/^https?:\/\//i.test(urls[0])) return null;
  return {
    ok: true,
    code: 'ok',
    url: urls[0],
    formatId: 'best',
    tier: 'best',
    height: null,
    fps: null,
    vcodec: null,
    acodec: null,
    audio: true,
    protocol: /\.m3u8(\?|$)/i.test(urls[0]) ? 'hls' : 'direct',
    client: client || 'default'
  };
}

// بيختار صيغة من القايمة اللي عميل معيّن رجعها، ويجيب رابطها
async function resolveWithInfo(url, cookies, opts, info, client) {
  const formats = Array.isArray(info.formats) ? info.formats : [];
  const chosen = chooseFormat(formats);
  if (!chosen) {
    // مفيش صيغة مدمجة خالص: صورة + صوت منفصلين الأول، وبعدها best كآخر حل
    const separate = await resolveSeparate(url, cookies, opts, formats, client);
    if (separate && separate.ok) return separate;
    const best = await tryBest(url, cookies, opts, client);
    if (best) return best;
    return separate;
  }
  // صيغة HLS صورة من غير صوت: لو فيه مسار صوت منفصل ناخده بدل بث ساكت
  if (chosen.tier === 'hls_video' && !hasAudio(chosen.format)) {
    const separate = await resolveSeparate(url, cookies, opts, formats, client);
    if (separate && separate.ok) return separate;
  }
  const described = Object.assign(describeFormat(chosen), { client: client || 'default' });
  const args = ['-f', String(chosen.format.format_id), '-g'].concat(baseArgs(cookies, url, client));
  const r = await exec(args, opts.timeoutMs);
  if (!r.ok) {
    const direct = String(chosen.format.url || '');
    if (/^https?:\/\//i.test(direct)) return Object.assign({ ok: true, code: 'ok', url: direct }, described);
    return r.result;
  }
  const urls = String(r.stdout || '').split('\n').map((x) => x.trim()).filter(Boolean);
  if (urls.length === 1 && /^https?:\/\//i.test(urls[0])) {
    return Object.assign({ ok: true, code: 'ok', url: urls[0] }, described);
  }
  const direct = String(chosen.format.url || '');
  if (/^https?:\/\//i.test(direct)) return Object.assign({ ok: true, code: 'ok', url: direct }, described);
  if (!urls.length) return fail('no_formats', firstLine(r.stderr || ''));
  return fail('no_formats', 'yt-dlp رجع ' + urls.length + ' روابط بدل رابط واحد');
}

// بيرجع رابط واحد يفتحه ffmpeg، وبيجرب أكتر من عميل يوتيوب
// أخطاء فيسبوك بلغة واضحة بدل نص yt-dlp الإنجليزي
const FB_ERROR_RULES = [
  { code: 'fb_login', re: /only available for registered users|log ?in|login|sign in|logged.?in|not available for you|requires? (you )?to (be )?log/i },
  { code: 'fb_geo', re: /not available in your country|geo.?block|blocked in your (country|region)|region/i },
  { code: 'fb_private', re: /private|permission|removed|deleted|unavailable|not available/i }
];

function fbFailure(reasonText) {
  const raw = String(reasonText || '').replace(/\s+/g, ' ').trim();
  const rule = FB_ERROR_RULES.find((x) => x.re.test(raw));
  const base = rule ? message(rule.code) : message('fb_failed');
  if (!raw) return base;
  const short = raw.length > 120 ? raw.slice(0, 120) + '…' : raw;
  return base + ' — ' + short;
}

async function resolve(url, options) {
  const opts = options || {};
  if (!isSupportedSourceUrl(url)) return fail('not_supported');
  const onFacebook = isFacebookUrl(url);
  const cookies = openCookies();
  if (!cookies.ok) return fail(cookies.code);
  try {
    const loaded = await loadWithClients(url, cookies, opts);
    if (!loaded.ok) {
      if (onFacebook) {
        const reason = (loaded.last && (loaded.last.raw || loaded.last.error)) || loaded.result.error;
        return { ok: false, code: loaded.result.code || 'failed', error: fbFailure(reason) };
      }
      return loaded.result;
    }
    const result = await resolveWithInfo(url, cookies, opts, loaded.info, loaded.client);
    if (result && result.ok) persistFromHandle(cookies);
    if (onFacebook && result && !result.ok) {
      return Object.assign({}, result, { error: fbFailure(result.error) });
    }
    return result;
  } finally {
    closeCookies(cookies);
  }
}

// فحص كامل: هل الرابط بث شغال، وإيه الصيغة والعميل اللي هنمررها، وكمان ffmpeg يقدر يقراها لو طلبنا
async function probe(url, options) {
  const opts = options || {};
  if (!isSupportedSourceUrl(url)) return fail('not_supported');
  const onFacebook = isFacebookUrl(url);
  const cookies = openCookies();
  if (!cookies.ok) return fail(cookies.code);
  try {
    const loaded = await loadWithClients(url, cookies, opts);
    if (!loaded.ok) {
      if (onFacebook) {
        const reason = (loaded.last && (loaded.last.raw || loaded.last.error)) || loaded.result.error;
        return Object.assign({}, loaded.result, { error: fbFailure(reason) });
      }
      return loaded.result;
    }
    const info = loaded.info;
    const formats = Array.isArray(info.formats) ? info.formats : [];
    const isLive = info.is_live === true || info.live_status === 'is_live';
    const upcoming = info.live_status === 'is_upcoming';
    const title = info.title || null;

    if (!isLive && !upcoming && opts.requireLive !== false) {
      persistFromHandle(cookies);
      return { ok: false, code: 'not_live', error: message('not_live'), title: title, isLive: false, upcoming: false, client: loaded.client, clientsTried: loaded.tried };
    }

    const resolved = await resolveWithInfo(url, cookies, opts, info, loaded.client);
    if (!resolved.ok) {
      const out = Object.assign({}, resolved, { title: title, client: loaded.client, clientsTried: loaded.tried });
      if (onFacebook) out.error = fbFailure(resolved.error);
      return out;
    }
    persistFromHandle(cookies);

    const base = {
      ok: true,
      code: 'ok',
      title: title,
      isLive: isLive,
      upcoming: upcoming,
      formats: formats.length,
      client: loaded.client,
      clientsTried: loaded.tried,
      format: {
        formatId: resolved.formatId || null,
        tier: resolved.tier || null,
        height: resolved.height || null,
        audio: resolved.audio !== false,
        protocol: resolved.protocol || null
      },
      url: resolved.url,
      playback: null
    };
    if (!base.format.audio) base.warning = message('no_audio');
    if (!opts.ffmpegCheck) return base;

    const tester = require('./probe');
    const test = await tester.testSource(resolved.url, {
      timeoutMs: Number(opts.ffmpegTimeoutMs || 25000),
      readSeconds: Number(opts.readSeconds || 3)
    });
    base.playback = {
      ok: !!test.ok,
      code: test.code || null,
      reason: test.reason || null,
      video: test.video || null,
      audio: test.audio || null
    };
    // لو ffmpeg وصله فريمات يبقى الرابط شغال، حتى لو تصنيف الأخطاء قال غير كده
    if (!test.ok && Number(test.frames || 0) > 0) {
      base.playback.ok = true;
      base.playback.frames = Number(test.frames || 0);
      return base;
    }
    if (!test.ok) {
      return {
        ok: false,
        code: test.code || 'playback_failed',
        error: 'الرابط اتفك بس ffmpeg مش قادر يقراه: ' + (test.reason || 'سبب غير معروف'),
        title: title,
        client: loaded.client,
        url: resolved.url,
        playback: base.playback
      };
    }
    return base;
  } finally {
    closeCookies(cookies);
  }
}

function countFormats(stdout) {
  try {
    const info = JSON.parse(stdout);
    const all = Array.isArray(info.formats) ? info.formats : [];
    return {
      total: all.length,
      usable: all.filter(isPlayable).length,
      drm: all.filter((f) => f && f.has_drm === true).length,
      noUrl: all.filter((f) => f && !f.url).length
    };
  } catch {
    return null;
  }
}

// سطر واحد يلخص نداء سرد واحد
function summarizeListing(r) {
  if (r.spawnError) return 'spawn failed: ' + String(r.spawnError.message).slice(0, 120);
  if (r.timedOut) return 'timeout';
  let counts = '';
  try {
    const info = JSON.parse(r.stdout);
    const all = Array.isArray(info.formats) ? info.formats : [];
    const usable = all.filter(isPlayable);
    const drm = all.filter((f) => f && f.has_drm === true).length;
    const noUrl = all.filter((f) => f && !f.url).length;
    counts = 'formats ' + all.length + ' total, ' + usable.length + ' usable, ' + drm + ' drm, ' + noUrl + ' without url';
  } catch {
    counts = 'no JSON (' + String(r.stdout || '').length + ' chars)';
  }
  const err = String(r.stderr || '').split('\n').map((x) => x.trim()).filter((l) => /^ERROR:/i.test(l))[0];
  return 'exit ' + r.code + ' | ' + counts + (err ? ' | ' + err.slice(0, 160) : '');
}

// تشخيص للسيرفر: إيه اللي بيتنفذ فعلاً، وإيه اللي yt-dlp شايفه
async function diagnose(url, options) {
  const opts = options || {};
  const caps = await capabilities();
  const lines = [];
  lines.push('yt-dlp executed: ' + caps.bin);
  lines.push('yt-dlp --version: ' + (caps.version || 'failed') + (caps.versionError ? ' (' + caps.versionError + ')' : ''));
  lines.push('--js-runtimes supported: ' + (caps.jsSupported ? 'yes' : 'no (older yt-dlp; node will not be passed)'));

  const onPath = await spawnCapture('/bin/sh', ['-c', 'command -v yt-dlp || true'], 8000);
  const pathBin = firstLine(onPath.stdout) || '(none)';
  const binIsPath = caps.bin.indexOf('/') !== -1;
  const shadow = binIsPath && pathBin !== '(none)' && pathBin !== caps.bin;
  lines.push('yt-dlp on PATH: ' + pathBin + (shadow ? '  <-- shadowing candidate' : ''));
  lines.push('PATH: ' + String(process.env.PATH || ''));

  const nodeV = await spawnCapture('node', ['--version'], 8000);
  const pyV = await spawnCapture('python3', ['--version'], 8000);
  lines.push('node --version: ' + (firstLine(nodeV.stdout) || firstLine(nodeV.stderr) || 'failed'));
  lines.push('python3 --version: ' + (firstLine(pyV.stdout) || firstLine(pyV.stderr) || 'failed'));

  const raw = String(process.env.YT_COOKIES || '').trim();
  lines.push('YT_COOKIES: ' + (raw ? 'set (' + raw.length + ' chars)' : 'missing'));
  const storedCookies = readCookieFile();
  let storedNote = storedCookies.ok ? 'present (' + storedCookies.text.length + ' chars)' : storedCookies.code;
  if (storedCookies.ok) { try { storedNote += ', updated ' + fs.statSync(COOKIE_PATH).mtime.toISOString(); } catch { /* ignore */ } }
  lines.push('cookie file: ' + COOKIE_PATH + ' — ' + storedNote);
  if (!storedCookies.ok && storedCookies.code !== 'missing') lines.push('  (falling back to YT_COOKIES because the file is ' + storedCookies.code + ')');

  const configs = ['/etc/yt-dlp.conf', path.join(os.homedir(), '.config', 'yt-dlp', 'config'), path.join(process.cwd(), 'yt-dlp.conf'), path.join(path.dirname(caps.bin), 'yt-dlp.conf')];
  const found = configs.filter((c) => { try { return fs.existsSync(c); } catch { return false; } });
  lines.push('yt-dlp config files: ' + (found.length ? found.join(', ') : 'none found (and --ignore-config is passed anyway)'));

  const target = String(url || '').trim();
  if (!target) return lines.join('\n') + '\n';
  lines.push('URL: ' + target);
  if (!isSupportedSourceUrl(target)) return lines.join('\n') + '\n(not a YouTube or Facebook URL)\n';

  const cookies = openCookies();
  if (!cookies.ok) return lines.join('\n') + '\ncookies: ' + cookies.code + '\n';
  try {
    const perClient = Number(opts.timeoutMs || 20000);
    const budget = Number(opts.totalTimeoutMs || 75000);
    const started = Date.now();
    let rawRuns = 0;

    lines.push('--- with cookies, every client ---');
    for (const client of PLAYER_CLIENTS) {
      if (Date.now() - started > budget) { lines.push(client + ': skipped (time budget)'); continue; }
      const full = (caps.jsSupported ? ['--js-runtimes', 'node'] : []).concat(listingArgs(cookies, target, client));
      const r = await spawnCapture(YT_DLP, full, perClient);
      let line = client + ': ' + summarizeListing(r);
      const counts = countFormats(r.stdout);
      // صفر صيغ معناها إن --ignore-no-formats-error خبّى سبب حقيقي: بنعيد النداء من غيره
      if ((!counts || counts.total === 0) && rawRuns < 4 && Date.now() - started < budget) {
        rawRuns += 1;
        const rawArgs = (caps.jsSupported ? ['--js-runtimes', 'node'] : []).concat(rawListingArgs(cookies, target, client));
        const raw = await spawnCapture(YT_DLP, rawArgs, perClient);
        const why = firstLine(raw.stderr);
        if (why) line += ' | raw: exit ' + raw.code + ' ' + why.slice(0, 160);
      }
      lines.push(line);
    }

    lines.push('--- without cookies, default client ---');
    const noCookies = (caps.jsSupported ? ['--js-runtimes', 'node'] : []).concat(listingArgsNoCookies(target, 'default'));
    const r2 = await spawnCapture(YT_DLP, noCookies, perClient);
    let line2 = 'default (no cookies): ' + summarizeListing(r2);
    const c2 = countFormats(r2.stdout);
    if (!c2 || c2.total === 0) {
      const rawNoCookies = (caps.jsSupported ? ['--js-runtimes', 'node'] : []).concat(
        ['-J', '--ignore-config', '--no-playlist', '--no-warnings', '--no-progress', '--socket-timeout', String(SOCKET_TIMEOUT_SEC), target]);
      const raw2 = await spawnCapture(YT_DLP, rawNoCookies, perClient);
      const why2 = firstLine(raw2.stderr);
      if (why2) line2 += ' | raw: exit ' + raw2.code + ' ' + why2.slice(0, 160);
    }
    lines.push(line2);
  } finally {
    closeCookies(cookies);
  }
  return lines.join('\n') + '\n';
}

// بتحوّل نتيجة probe لشكل الشاشة: صوت اتسمع فعلًا ولا لأ، وثواني، ودقة الصورة
function resultForUi(r) {
  if (!r || !r.ok) return r;
  const pb = r.playback || null;
  if (pb) {
    r.hasAudio = !!(pb.audio && (pb.audio.codec || pb.audio.channels));
    r.hasVideo = !!(pb.video && (pb.video.codec || pb.video.width));
    r.seconds = Number(pb.seconds || 0) || null;
    if (r.hasVideo && !r.hasAudio) r.note = 'الصورة وصلت ومفيش مسار صوت في البث ده.';
  } else {
    r.hasAudio = !!(r.format && r.format.audio);
    r.hasVideo = true;
    r.seconds = null;
  }
  return r;
}

module.exports = {
  diagnose,
  resultForUi,
  cookieStatus,
  checkCookies,
  classifyCookieCheck,
  saveCookies,
  clearCookies,
  capabilities,
  MESSAGES,
  isYouTubeUrl,
  isFacebookUrl,
  isSupportedSourceUrl,
  message,
  resolve,
  probe,
  chooseFormat,
  PLAYER_CLIENTS,
  // للاختبار
  openCookies,
  closeCookies
};
