'use strict';

// شريط الأخبار: بيتبني كصور مرة واحدة عند بداية البث، وبعدين ffmpeg بيلزقها
// على الصورة. المقاسات كلها على مخرج ٤٨٠، وماخوذة من بث ctv (720) × 0.667.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { resolveFfmpeg } = require('./ffmpeg');

const BAR_H = 31; // ٤٦ × 0.667 (المرجع ٤٦ بين الخطين على 720)
const BAR_MARGIN = 60; // ٩٠ × 0.667
const RULE = 3; // ٣ بكسل على 720 = ٢، بس بنسمّكها ٣ عشان ما تضعفش في ترميز yuv420
const CAP_W = 18; // الزخرفة لوحدها بعد ما شيلنا خلفيتها: ٢٦×٤٦، يعني ١٨ على ارتفاع ٣١
const BAND_H = BAR_H - RULE * 2; // ٢٨: المساحة بين الخطين
const FONT_SIZE = 16; // ارتفاع الحبر ١٤ بكسل في شريط ٣٢، زي ٢٢ على ٧٢٠
const SEP_W = 38; // اللوجو الكامل ٣:٢ على ارتفاع المساحة بين الخطين (٢٥)
const SEP_GAP = 26; // مسافة متساوية على جنبي الفاصل
const SEP_SLOT = SEP_W + SEP_GAP * 2; // ٩٠
const SPEED = 45; // ٦٧ × 0.667 بكسل في الثانية
const FIXED_SECONDS = 10;
const STYLE = 11; // يتزوّد مع أي تغيير في شكل الشريط عشان الكاش القديم ما يتستخدمش // كل خبر يقف كام ثانية في وضع «ثابت»
const FILL = '0xCBCCCB';
const RULE_COLOR = '0x81713F';
const CAP_COLOR = '0xB08D3A';
const FONT_NAME = 'DejaVu Sans';
const FONT_DIR = path.join(__dirname, '..', 'public', 'fonts');
const CAP_PATH = path.join(__dirname, '..', 'public', 'ticker-cap.png'); // مقصوصة من الفريم المرجعي نفسه
const CAP_R_PATH = path.join(__dirname, '..', 'public', 'ticker-cap-right.png'); // نفسها معكوسة
const CANVAS_W = 3000; // عرض كافي لأطول خبر
const CANVAS_H = 120; // أطول من الشريط عشان الحبر ما يتقصّش وقت القياس
const PIX = 'rgb24'; // كل صور الشريط بنفس الصيغة، عشان ffmpeg ما يقرّبش مقاسات فردية

function dataDir() {
  return process.env.DATA_DIR || path.join(__dirname, '..', 'data');
}

function ff(args) {
  const r = spawnSync(resolveFfmpeg(), args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (r.status !== 0) {
    const tail = String(r.stderr || '').split('\n').slice(-6).join(' | ');
    throw new Error('ffmpeg فشل: ' + tail);
  }
  return r;
}

// نقيس حبر النص: بنرسمه أسود على أبيض ونقيس حدود الحبر
// قياس الحبر بـ bbox: دقيق على كل المقاسات، وcropdetect كان بيرجع قياس غلط على الكلمات القصيرة
function measureInk(png) {
  const r = spawnSync(resolveFfmpeg(), ['-hide_banner', '-nostdin', '-i', png, '-vf', 'negate,bbox=min_val=16', '-frames:v', '1', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = String(r.stderr || '').match(/x1:(\d+)\s+x2:(\d+)\s+y1:(\d+)\s+y2:(\d+)/);
  if (!m) return null;
  const x1 = Number(m[1]);
  const x2 = Number(m[2]);
  const y1 = Number(m[3]);
  const y2 = Number(m[4]);
  if (!(x2 >= x1) || !(y2 >= y1)) return null;
  return { w: x2 - x1 + 1, h: y2 - y1 + 1, x: x1, y: y1 };
}

function assFor(text, canvasH, canvasW) {
  const safe = String(text).replace(/\\/g, '\\\\').replace(/\{/g, '(').replace(/\}/g, ')').replace(/\r?\n/g, ' ');
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${canvasW}
PlayResY: ${canvasH}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: T,${FONT_NAME},${FONT_SIZE},&H00000000,&H00000000,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.00,0:00:10.00,T,,0,0,0,,{\\an7\\pos(0,0)}${safe}
`;
}

// خبر واحد: نص أسود على لون الشريط، بارتفاع المساحة بين الخطين
function buildItem(text, dir, index) {
  const assPath = path.join(dir, `item-${index}.ass`);
  const rawPath = path.join(dir, `item-${index}-raw.png`);
  const outPath = path.join(dir, `item-${index}.png`);
  fs.writeFileSync(assPath, assFor(text, CANVAS_H, CANVAS_W));
  ff(['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=white:s=${CANVAS_W}x${CANVAS_H}:d=1`,
    '-vf', `ass=${assPath}:fontsdir=${FONT_DIR}`, '-frames:v', '1', rawPath]);
  const ink = measureInk(rawPath);
  if (!ink || ink.w < 4 || ink.h < 4) throw new Error('النص «' + String(text).slice(0, 20) + '» مطلعش صورة');
  // نقص الحبر، نحوّل الأبيض للون الشريط، ونحطه في نص المساحة بين الخطين
  const lut = "lutrgb=r='val*203/255':g='val*204/255':b='val*203/255'";
  ff(['-y', '-hide_banner', '-loglevel', 'error', '-i', rawPath, '-vf',
    `crop=${ink.w}:${ink.h}:${ink.x}:${ink.y},${lut},pad=iw:${BAND_H}:0:((${BAND_H}-ih)/2):color=${FILL},format=${PIX},scale=iw:${BAND_H}:flags=neighbor`,
    '-frames:v', '1', outPath]);
  return { path: outPath, w: ink.w };
}

// الفاصل: علامة سوتيريا في مساحة ٧٤ بكسل، ٢٥ فاضي على كل جنب
// الفاصل بين الأخبار: اللوجو الكامل، على أعلى ارتفاع تسمح بيه المساحة بين الخطين
function buildSeparator(logoPath, dir) {
  const out = path.join(dir, 'sep.png');
  // نفس الحكاية: كان بيطلع ٢٤ بدل ٢٥ على نسخ ffmpeg القديمة، وده اللي كان بيكسر hstack
  ff(['-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', `color=c=${FILL}:s=${SEP_SLOT}x${BAND_H}:d=1`,
    '-i', logoPath,
    '-filter_complex', `[0:v]format=rgba[cv];[1:v]format=rgba,scale=${SEP_W}:${BAND_H}:force_original_aspect_ratio=decrease,pad=${SEP_W}:${BAND_H}:(ow-iw)/2:(oh-ih)/2:color=black@0[lg];[cv][lg]overlay=${SEP_GAP}:0:format=auto,format=rgba,scale=${SEP_SLOT}:${BAND_H}:flags=neighbor[out]`,
    '-map', '[out]', '-frames:v', '1', out]);
  return out;
}

// الشريط نفسه: لون + خطين ذهبيين + كاب نحاسي على الشمال
function buildBar(barW, dir) {
  const out = path.join(dir, 'bar.png');
  const boxes = [
    `drawbox=x=0:y=0:w=${barW}:h=${BAR_H}:color=${FILL}:t=fill`,
    `drawbox=x=0:y=0:w=${barW}:h=${RULE}:color=${RULE_COLOR}:t=fill`,
    `drawbox=x=0:y=${BAR_H - RULE}:w=${barW}:h=${RULE}:color=${RULE_COLOR}:t=fill`
  ];
  // rgb24 من الأول: لو سبنا ffmpeg يختار yuv420p بيقصّ الارتفاع الفردي (٣١ بقى ٣٠ على نسخ قديمة)
  ff(['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=black:s=${barW}x${BAR_H}:d=1,format=${PIX}`,
    '-vf', boxes.join(',') + `,format=${PIX},scale=${barW}:${BAR_H}:flags=neighbor`, '-frames:v', '1', out]);
  return out;
}

function hstack(inputs, out) {
  const args = ['-y', '-hide_banner', '-loglevel', 'error'];
  for (const p of inputs) args.push('-loop', '1', '-i', p);
  // كل مدخل بيتظبط على نفس الارتفاع ونفس الصيغة قبل الدمج: hstack بيرفض أي اختلاف
  // ونسخ ffmpeg القديمة بتقرّب الارتفاع الفردي لتحت لو سبناها تختار الصيغة
  const prep = inputs.map((_, i) => `[${i}:v]scale=iw:${BAND_H}:flags=neighbor,format=${PIX},setsar=1[v${i}]`).join(';');
  const chain = prep + ';' + inputs.map((_, i) => `[v${i}]`).join('') + `hstack=inputs=${inputs.length},format=${PIX}[out]`;
  args.push('-filter_complex', chain, '-map', '[out]', '-frames:v', '1', out);
  ff(args);
}

function hashOf(parts) {
  return crypto.createHash('sha1').update(parts.join('\u0001')).digest('hex').slice(0, 12);
}

// بيبني صور الشريط مرة واحدة ويحفظها في الكاش. mode: scroll | fixed
function build({ items, mode, direction, logoPath, barW }) {
  const texts = (items || []).map((t) => String(t || '').trim()).filter(Boolean);
  if (!texts.length) return null;
  let logoStamp = 'none';
  try {
    const st = fs.statSync(logoPath);
    logoStamp = `${st.size}-${st.mtimeMs}`;
  } catch { /* الشعار الافتراضي دايمًا موجود */ }
  // بصمة الخط داخلة في المفتاح: لو الخط اتغير، الصور القديمة في الكاش ما تتستخدمش
  let fontStamp = `${FONT_NAME}-${FONT_SIZE}`;
  try {
    const st = fs.statSync(path.join(FONT_DIR, 'DejaVuSans-Bold.ttf'));
    fontStamp += `-${st.size}`;
  } catch { /* الخط جوّه الصورة، مفيش ملف */ }
  const key = hashOf([String(STYLE), mode, direction || 'ltr', String(barW), logoStamp, fontStamp, ...texts]);
  const dir = path.join(dataDir(), 'ticker', key);
  const metaPath = path.join(dir, 'meta.json');
  if (fs.existsSync(metaPath)) {
    try {
      const cached = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      try {
        require('./store').setTickerSkipped(cached.skipped || []);
      } catch { /* التسجيل مش أساسي للرسم */ }
      return cached;
    } catch { /* بنعيد البناء */ }
  }
  fs.mkdirSync(dir, { recursive: true });

  const barPath = buildBar(barW, dir);
  const sepPath = buildSeparator(logoPath, dir);
  // خبر بايظ ما يوقّعش الشريط كله: بنتخطاه ونكمل بالباقي، ونسجّل اللي اتخطى
  const built = [];
  const skipped = [];
  texts.forEach((t, i) => {
    try {
      const b = buildItem(t, dir, i);
      built.push({ text: t, path: b.path, w: b.w });
    } catch (e) {
      skipped.push({ text: t, reason: String(e && e.message ? e.message : e) });
    }
  });
  try {
    require('./store').setTickerSkipped(skipped);
  } catch { /* التسجيل مش أساسي للرسم */ }
  if (!built.length) return null;

  const meta = {
    key,
    mode,
    barW,
    barH: BAR_H,
    bandH: BAND_H,
    rule: RULE,
    speed: SPEED,
    fixedSeconds: FIXED_SECONDS,
    barPath,
    sepPath,
    capPath: CAP_PATH,
    capRPath: CAP_R_PATH,
    capW: CAP_W,
    capH: BAR_H,
    items: built,
    skipped,
    pitch: 0,
    loop: 0,
    stripPath: null,
    stripW: 0
  };

  if (mode === 'scroll') {
    // الشريط بيمشي لليمين في وضع ctv، فالشاشة بتقرا الخبر اللي على شماله بعده،
    // يعني الترتيب بيتعكس عشان الأخبار تطلع بالترتيب اللي اتكتبت بيه.
    const ordered = direction === 'rtl' ? built : built.slice().reverse();
    const cycle = built.reduce((sum, b) => sum + b.w + SEP_SLOT, 0);
    const repeats = Math.max(1, Math.ceil(barW / cycle));
    const loop = cycle * repeats;
    const copies = repeats * 2; // نسختين عشان الحركة تلف من غير قطع
    const seq = [];
    for (let c = 0; c < copies; c++) {
      for (const b of ordered) {
        seq.push(b.path);
        seq.push(sepPath);
      }
    }
    const stripPath = path.join(dir, 'strip.png');
    hstack(seq, stripPath);
    meta.pitch = cycle;
    meta.loop = loop;
    meta.stripPath = stripPath;
    meta.stripW = loop * 2;
  }

  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));
  return meta;
}

// فحص خبر واحد من غير ما نبني الشريط كله: بيرجّع {ok} أو {ok:false, error}
function validateItem(text) {
  const t = String(text || '').trim();
  if (!t) return { ok: false, error: 'الخبر فاضي' };
  const dir = path.join(dataDir(), 'ticker', 'check-' + crypto.randomBytes(4).toString('hex'));
  try {
    fs.mkdirSync(dir, { recursive: true });
    buildItem(t, dir, 0);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* مش مشكلة */ }
  }
}

module.exports = {
  validateItem, build, BAR_H, BAR_MARGIN, BAND_H, RULE, SEP_W, SEP_GAP, SEP_SLOT, SPEED, FIXED_SECONDS, FONT_NAME, FONT_DIR };
