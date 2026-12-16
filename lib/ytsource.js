'use strict';

// حل روابط يوتيوب لرابط تشغيل يفتحه ffmpeg، عن طريق yt-dlp.
// الكوكيز بتتقرا من متغير البيئة YT_COOKIES، وممكن تبقى محتوى cookies.txt زي ما هو
// أو نسخته base64، والاتنين مقبولين.
// بتتكتب في ملف مؤقت لكل نداء وبيتمسح بعده.

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const YT_DLP = process.env.YT_DLP_BIN || 'yt-dlp';
const DEFAULT_TIMEOUT_MS = 40000;
const SOCKET_TIMEOUT_SEC = 15;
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

// بتعرف شكل ملف الكوكيز: سطر Netscape، أو سطر HttpOnly، أو سطر مفصول بـ tab
function looksLikeCookies(text) {
  const value = String(text || '').trim();
  if (!value) return false;
  if (/^#\s*Netscape HTTP Cookie File/i.test(value)) return true;
  const first = value.split('\n')[0].trim();
  if (first.indexOf('#HttpOnly_') === 0) return true;
  return first.indexOf('\t') !== -1;
}

// بتكتب الكوكيز في ملف مؤقت خاص، وبترجع مقبض لازم يتنضف
// YT_COOKIES ممكن يكون محتوى cookies.txt زي ما هو، أو نسخته base64
function openCookies() {
  const raw = String(process.env.YT_COOKIES || '').trim();
  if (!raw) return { ok: false, code: 'cookies_missing' };
  let text = '';
  if (looksLikeCookies(raw)) {
    text = raw;
  } else {
    const compact = raw.replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/=_-]+$/.test(compact)) return { ok: false, code: 'cookies_invalid' };
    try { text = Buffer.from(compact, 'base64').toString('utf8'); } catch { return { ok: false, code: 'cookies_invalid' }; }
    if (!looksLikeCookies(text)) return { ok: false, code: 'cookies_invalid' };
  }
  let dir;
  try {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytc-'));
    const file = path.join(dir, 'cookies.txt');
    fs.writeFileSync(file, text, { mode: 0o600 });
    return { ok: true, dir: dir, file: file };
  } catch {
    if (dir) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ } }
    return { ok: false, code: 'cookies_invalid' };
  }
}

function closeCookies(handle) {
  if (!handle || !handle.dir) return;
  try { fs.rmSync(handle.dir, { recursive: true, force: true }); } catch { /* ignore */ }
}

function run(args, timeoutMs) {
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
      proc = spawn(YT_DLP, args, { stdio: ['ignore', 'pipe', 'pipe'] });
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

// بيشغّل yt-dlp وبيرجع نتيجة مفهومة بدل ما يرمي استثناء
async function exec(args, timeoutMs) {
  const jsFlag = ['--js-runtimes', 'node'];
  let r = await run(jsFlag.concat(args), timeoutMs);
  if (r.spawnError) {
    return { ok: false, result: fail(r.spawnError.code === 'ENOENT' ? 'yt_dlp_missing' : 'failed', firstLine(r.spawnError.message)) };
  }
  // نسخة قديمة من yt-dlp مش بتعرف --js-runtimes: نعيد من غيرها
  if (!r.timedOut && r.code !== 0 && /no such option|unrecognized arguments/i.test(r.stderr)) {
    r = await run(args, timeoutMs);
    if (r.spawnError) {
      return { ok: false, result: fail(r.spawnError.code === 'ENOENT' ? 'yt_dlp_missing' : 'failed', firstLine(r.spawnError.message)) };
    }
  }
  if (r.timedOut) return { ok: false, result: fail('timeout') };
  if (r.code !== 0) {
    const rule = ERROR_RULES.find((x) => x.re.test(r.stderr));
    return { ok: false, result: fail(rule ? rule.code : 'failed', firstLine(r.stderr)) };
  }
  return { ok: true, stdout: r.stdout, stderr: r.stderr };
}

function baseArgs(cookies, url) {
  return [
    '--no-playlist',
    '--no-warnings',
    '--no-progress',
    '--socket-timeout', String(SOCKET_TIMEOUT_SEC),
    '--cookies', cookies.file,
    url
  ];
}

// بيرجع رابط واحد يفتحه ffmpeg، وبيفضّل HLS للبث المباشر
async function resolve(url, options) {
  const opts = options || {};
  if (!isYouTubeUrl(url)) return fail('not_youtube');
  const cookies = openCookies();
  if (!cookies.ok) return fail(cookies.code);
  try {
    // بنفضل صيغة واحدة فيها صورة وصوت (HLS المدمج) لأن ffmpeg بيفتح رابط واحد بس
    const preferred = String(opts.format || 'b[protocol^=m3u8][vcodec!=none][acodec!=none]/b[protocol^=m3u8]/b[vcodec!=none][acodec!=none]/b');
    const attempts = [preferred, 'b[protocol^=m3u8]'];
    let last = null;
    for (const format of attempts) {
      const args = ['-f', format, '-g'].concat(baseArgs(cookies, url));
      const r = await exec(args, opts.timeoutMs);
      if (!r.ok) { last = r.result; continue; }
      const urls = String(r.stdout || '').split('\n').map((x) => x.trim()).filter(Boolean);
      if (!urls.length) { last = fail('no_formats'); continue; }
      if (urls.length > 1) { last = fail('no_formats', 'مفيش صيغة واحدة مدمجة، يوتيوب رجع صورة وصوت منفصلين'); continue; }
      const picked = urls[0];
      if (!/^https?:\/\//i.test(picked)) { last = fail('no_formats', 'yt-dlp رجع مسار مش رابط'); continue; }
      return {
        ok: true,
        code: 'ok',
        url: picked,
        protocol: /\.m3u8(\?|$)/i.test(picked) ? 'hls' : 'direct'
      };
    }
    return last || fail('no_formats');
    return {
      ok: true,
      code: 'ok',
      url: picked,
      protocol: /\.m3u8(\?|$)/i.test(picked) ? 'hls' : 'direct'
    };
  } finally {
    closeCookies(cookies);
  }
}

function pickFormat(hls) {
  const sorted = hls.slice().sort((a, b) => (Number(b.height) || 0) - (Number(a.height) || 0));
  const best = sorted[0] || {};
  return {
    formatId: best.format_id || null,
    height: best.height || null,
    fps: best.fps || null,
    vcodec: best.vcodec || null,
    acodec: best.acodec || null
  };
}

// فحص كامل: هل الرابط بث شغال، وفيه HLS، وكمان ffmpeg يقدر يقراه لو طلبنا
async function probe(url, options) {
  const opts = options || {};
  if (!isYouTubeUrl(url)) return fail('not_youtube');
  const cookies = openCookies();
  if (!cookies.ok) return fail(cookies.code);
  try {
    const args = ['-J'].concat(baseArgs(cookies, url));
    const r = await exec(args, opts.timeoutMs);
    if (!r.ok) return r.result;
    let info;
    try { info = JSON.parse(r.stdout); } catch { return fail('failed', 'رد yt-dlp مش JSON'); }
    const formats = Array.isArray(info.formats) ? info.formats : [];
    const hls = formats.filter((f) => String(f.protocol || '').indexOf('m3u8') !== -1);
    const isLive = info.is_live === true || info.live_status === 'is_live';
    const upcoming = info.live_status === 'is_upcoming';
    const base = {
      ok: true,
      code: 'ok',
      title: info.title || null,
      isLive: isLive,
      upcoming: upcoming,
      formats: formats.length,
      hlsFormats: hls.length,
      format: pickFormat(hls),
      url: null,
      playback: null
    };
    if (!isLive && !upcoming && opts.requireLive !== false) {
      return { ok: false, code: 'not_live', error: message('not_live'), title: base.title, isLive: false, upcoming: false };
    }
    if (!formats.length) return fail('no_formats', base.title || '');
    if (!hls.length) return fail('no_hls', base.title || '');
    if (!opts.ffmpegCheck) return base;

    const resolved = await resolve(url, { timeoutMs: opts.timeoutMs, format: opts.format });
    if (!resolved.ok) return Object.assign({}, resolved, { title: base.title });
    base.url = resolved.url;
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
    if (!test.ok) {
      return {
        ok: false,
        code: test.code || 'playback_failed',
        error: 'الرابط اتفك بس ffmpeg مش قادر يقراه: ' + (test.reason || 'سبب غير معروف'),
        title: base.title,
        url: resolved.url,
        playback: base.playback
      };
    }
    return base;
  } finally {
    closeCookies(cookies);
  }
}

module.exports = {
  MESSAGES,
  isYouTubeUrl,
  message,
  resolve,
  probe,
  // للاختبار
  openCookies,
  closeCookies
};
