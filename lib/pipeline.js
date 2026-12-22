'use strict';

// كل أمر ffmpeg في اللوحة بيتبني هنا وبس.
// الدالة buildArgs() pure: بتاخد وصف البث وبترجع مصفوفة args، مفيش spawn ولا حالة.
//
// قواعد ثابتة في التصميم ده:
// - البث بيترمّز دايمًا. مفيش -c copy، لأن النسخ المباشر مبيضمنش شكل الصورة
//   ولا إعدادات الصوت، و«أنا على أنهي مسار» كان أكبر مصدر لبس في اللوحة القديمة.
// - المخرج دايمًا 16:9 بمقاس 854×480، والصورة بتتملي الكادر (increase + crop)
//   مهما كان شكل المصدر.
// - المصدر اللي جاي صورة وصوت منفصلين بيتعامل كمدخلين، والصوت بيتظبط على
//   تايملاين الفيديو بـ aresample عشان مايحصلش drift يخلي الـmuxer يستنى.
// - -max_interleave_delta 0 عشان الـmuxer مايحبسش باكيتات مستني المسار التاني.
// - مفيش -shortest: نهاية المصدر بتتقرا من تقدم الخروج في lib/stream.js،
//   لأن -shortest مع مدخل صورة بيلف للأبد بيسيب العملية معلقة.

const OUT_W = 854;
const OUT_H = 480;

const RW_TIMEOUT_MS = Number(process.env.STREAM_RW_TIMEOUT_MS || 15000000);
const SOURCE_PROTOCOLS = 'http,https,tcp,tls,rtmp,rtmps,rtsp,srt,udp,rtp';
const IMAGE_PROTOCOLS = 'file';

// حجم طابور كل وجهة في الـfifo، بالباكيت. 300 ≈ ١٠ ثواني على ٣٠ فريم.
const FIFO_QUEUE = Number(process.env.STREAM_FIFO_QUEUE || 300);

// إعدادات الترميز: 480p، فـveryfast بيعدي بسهولة، والقياس في README.
const VIDEO_ARGS = [
  '-c:v', 'libx264',
  '-preset', process.env.STREAM_X264_PRESET || 'veryfast',
  '-profile:v', 'main',
  '-b:v', '1500k', '-maxrate', '1800k', '-bufsize', '3000k',
  '-g', '60', '-keyint_min', '60', '-sc_threshold', '0',
  '-pix_fmt', 'yuv420p'
];

const AUDIO_ARGS = [
  '-c:a', 'aac',
  '-b:a', '96k',
  '-ar', '44100',
  '-ac', '2'
];

// فلتر الصورة لما مفيش لوجو ولا شريط: نملأ الكادر ونقص الزيادة.
function fillFilter() {
  return 'scale=' + OUT_W + ':' + OUT_H + ':force_original_aspect_ratio=increase' +
    ',crop=' + OUT_W + ':' + OUT_H + ',setsar=1,fps=30';
}

// HLS مباشر: بنبدأ من آخر جزء في القائمة مش من أول الـDVR، عشان مفيش مخزون قديم
// يتسحب بسرعة، وبنمشي بمعدل 1.0 من أول باكيت (من غير burst) فالخرج يفضل realtime.
function isHlsUrl(url) {
  const u = String(url || '');
  if (!/^https?:/i.test(u)) return false;
  return /\.m3u8(\?|$)/i.test(u) || /manifest\.googlevideo\.com/i.test(u) || /\/hls_playlist\//i.test(u);
}

// المصدر المباشر من الشبكة بييجي من أنبوب مخزّن (bufferpull) بدل الشبكة مباشرة
function inputArgs(url, kind, fromPipe) {
  if (fromPipe) {
    return ['-re', '-f', 'mpegts', '-i', 'pipe:0'];
  }
  const args = ['-rw_timeout', String(RW_TIMEOUT_MS), '-protocol_whitelist', SOURCE_PROTOCOLS];
  // مسجل: -re بيمشي على طول الفيديو بالسرعة الطبيعية بالظبط، ومن غير أي خيار مباشر.
  // لازم نسمح ببروتوكول file كمان، وإلا ffmpeg بيرفض يقرا الملف المحلي.
  if (kind === 'file') {
    const i = args.indexOf(SOURCE_PROTOCOLS);
    if (i >= 0) args[i] = 'file,' + SOURCE_PROTOCOLS;
    args.push('-re', '-i', url);
    return args;
  }
  if (isHlsUrl(url)) args.push('-live_start_index', '-1');
  // خيارات المعدل بتتختار من إمكانيات النسخة اللي شغالة فعلاً (5 على السيرفر، 8 عندنا)
  let pacing = ['-re'];
  try { pacing = require('./ffmpeg').pacingArgsFor(require('./ffmpeg').capabilities()); } catch { /* -re دايماً موجود */ }
  args.push(...pacing, '-i', url);
  return args;
}


// هل المصدر ده محتاج السحب المخزّن؟ المصادر المسجلة وRTMP زي ما هي.
function bufferedPull(source) {
  if (!source || !source.url) return false;
  if (source.kind === 'file') return false;
  return require('./bufferpull').isLiveNetwork(source.url);
}

function sourceProtocols() {
  return SOURCE_PROTOCOLS;
}

function imageArgs(file) {
  return ['-protocol_whitelist', IMAGE_PROTOCOLS, '-loop', '1', '-framerate', '30', '-i', file];
}

// لوجو متحرك: بنكرر الفيديو بلا نهاية، وبنقول لمفكك الضغط إنه VP9 بقناة ألفا
// (المفكك الافتراضي بيرمي قناة الألفا وبيطلع اللوجو بخلفيته).
function videoArgs(file) {
  const args = [];
  if (/\.webm$/i.test(String(file))) args.push('-c:v', 'libvpx-vp9');
  args.push('-stream_loop', '-1', '-i', file);
  return args;
}

// وجهة واحدة: flv مباشر. أكتر من واحدة: tee، وكل وجهة ليها fifo لوحدها
// عشان وجهة بطيئة أو واقفة ماتحبسش الباقي (الـfifo بيسقط باكيتات بدل ما يعطّل).
// عنوان الوجهة بيتكوّن لحظة البناء من serverUrl + key، مش من قيمة محسوبة قبل كده،
// عشان البث اللي بيتعمل من الـAPI بمفتاحه الجديد ياخد عنوانه الصح.
function targetUrl(t) {
  if (!t) return '';
  const server = String(t.serverUrl || '').trim();
  if (server) return server.replace(/\/+$/, '') + '/' + String(t.key || '').replace(/^\/+/, '');
  return String(t.target || '');
}

function outputSpec(targets) {
  const list = (targets || []).filter((t) => targetUrl(t));
  if (!list.length) throw new Error('مفيش وجهة واحدة مفتوحة للبث');
  if (list.length === 1) return ['-f', 'flv', targetUrl(list[0])];
  const slaves = list.map((t) =>
    '[f=fifo:fifo_format=flv:onfail=ignore:attempt_recovery=1:recover_any_error=1' +
    ':drop_pkts_on_overflow=1:queue_size=' + FIFO_QUEUE + ']' + targetUrl(t)
  );
  return ['-f', 'tee', slaves.join('|')];
}

// source: { kind: 'muxed'|'separate', url, audioUrl }
// plan:   ناتج overlay.prepare() أو null
// targets: [{ target }]
function buildArgs({ source, plan, targets, progress, fromPipe }) {
  if (!source || !source.url) throw new Error('مفيش رابط مصدر');
  const separate = source.kind === 'separate' && !!source.audioUrl;
  // مصدر من غير صوت: لازم نخرج بمسار صوت صامت، لأن يوتيوب/فيسبوك بيقفلوا بث من غير صوت
  const silent = !separate && source.silentAudio === true;
  const overlays = plan && Array.isArray(plan.inputs) ? plan.inputs : [];

  const args = ['-hide_banner', '-nostdin', '-loglevel', 'info'];
  if (progress !== false) args.push('-progress', 'pipe:1', '-stats_period', '2');

  // المدخلات: الفيديو الأول، وبعده صور اللوجو/الشريط، والصوت آخر حاجة
  // عشان أرقام الـoverlay تفضل زي ما هي في فلتر الخطة.
  args.push(...inputArgs(source.url, source.kind, fromPipe));
  for (const img of overlays) args.push(...(img.kind === 'video' ? videoArgs(img.path) : imageArgs(img.path)));
  if (separate) args.push(...inputArgs(source.audioUrl, source.kind, fromPipe));
  if (silent) args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');

  const audioIndex = overlays.length ? 1 + overlays.length : 1;
  const silentIndex = 1 + overlays.length;

  // الخرج
  args.push('-max_interleave_delta', '0');
  if (plan) {
    args.push('-filter_complex', plan.filter, '-map', '[vout]');
  } else {
    args.push('-map', '0:v:0?', '-vf', fillFilter());
  }
  if (silent) {
    args.push('-map', silentIndex + ':a:0');
  } else {
    args.push('-map', (separate ? audioIndex : 0) + ':a:0?');
  }
  if (separate) args.push('-af', 'aresample=async=1:first_pts=0');

  // ملف مسجل من غير صوت: الصوت الصامت مالوش نهاية، فبنقفل مع أقصر مدخل (الفيديو نفسه)
  if (silent && source.kind === 'file') args.push('-shortest');
  args.push(...VIDEO_ARGS, ...AUDIO_ARGS, ...outputSpec(targets));
  return args;
}

// نسخة آمنة للتسجيل: مفاتيح البث بتتشال قبل ما السطر يتكتب.
function describeArgs(args, targets) {
  let line = (args || []).join(' ');
  for (const t of targets || []) {
    const key = t && t.key ? String(t.key) : '';
    if (key) line = line.split(key).join('********');
  }
  return line;
}

module.exports = {
  bufferedPull,
  sourceProtocols,
  targetUrl,
  isHlsUrl,
  inputArgs,
  buildArgs,
  outputSpec,
  fillFilter,
  describeArgs,
  OUT_W,
  OUT_H,
  FIFO_QUEUE,
  VIDEO_ARGS,
  AUDIO_ARGS
};
