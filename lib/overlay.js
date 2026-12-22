'use strict';

// اللي بيتحط فوق صورة البث قبل ما تروح ليوتيوب: اللوجو في الركن، وشريط الأخبار تحت.
// الشريط بيتبني صور مرة واحدة (lib/ticker.js) وهنا بيتلزق على الصورة بحركة.

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const ticker = require('./ticker');

const W = 854; // ٤٨٠ بكسل ارتفاع
const H = 480;
const BAR_BOTTOM_GAP = 9; // شعرة صورة تحت الشريط زي المرجع
// اللوجو الكامل (صليب وحمامة وقبة و«سوتيريا») هو الافتراضي على البث
const DEFAULT_LOGO = path.join(__dirname, '..', 'public', 'emblem.webp');
// نسخة متحركة منه (VP9 بقناة ألفا) — بتشتغل بدل الصورة لو ffmpeg عرف يقراها
const DEFAULT_LOGO_ANIM = path.join(__dirname, '..', 'public', 'logo-anim.webm');
const VIDEO_LOGO_RE = /\.(webm|mp4|mov|mkv)$/i;
// علامة القبة لوحدها بتفضل فاصل الأخبار جوه الشريط
const SEP_LOGO = path.join(__dirname, '..', 'public', 'logo-mark.png');
// عرض اللوجو على ٤٨٠، والطول بييجي من نسبة الصورة نفسها
const LOGO_WIDTHS = { small: 70, medium: 115, large: 160 };
// بانر المناسبات: صورة ثابتة في الركن، وفيها صورتين بيتبدلوا
const BANNER_X = 8;
const BANNER_Y = 4;
const BANNER_H = 186; // الارتفاع على ٤٨٠
const DEFAULT_BANNER_A = path.join(__dirname, '..', 'public', 'banner-logo.png');
const DEFAULT_BANNER_B = path.join(__dirname, '..', 'public', 'banner-kiahk.png');

function dataDir() {
  return process.env.DATA_DIR || path.join(__dirname, '..', 'data');
}

// هل الملف ده فيديو (مش صورة ثابتة)؟
function isVideoLogo(p) {
  return VIDEO_LOGO_RE.test(String(p || ''));
}

// فحص مرة واحدة لكل عملية: هل ffmpeg يقدر يفك ضغط الفيديو ده (VP9 بقناة ألفا)؟
// لو لأ، بنرجع للصورة الثابتة بدل ما البث يقع كله عشان اللوجو.
let videoProbe = null;
function videoLogoOk(p) {
  const file = String(p || '');
  if (videoProbe && videoProbe.path === file) return videoProbe.ok;
  let ok = false;
  try {
    const bin = require('./ffmpeg').resolveFfmpeg();
    const args = ['-v', 'error'];
    if (/\.webm$/i.test(file)) args.push('-c:v', 'libvpx-vp9');
    args.push('-i', file, '-frames:v', '1', '-f', 'null', '-');
    const r = spawnSync(bin, args, { timeout: 15000, encoding: 'utf8' });
    ok = r.status === 0;
  } catch { ok = false; }
  videoProbe = { path: file, ok };
  return ok;
}

// اللوجو اللي على البث: اللي رفعه، وإلا علامة سوتيريا الأصلية
function logoPathFor(settings) {
  const name = settings && settings.logoFile ? String(settings.logoFile) : '';
  if (name) {
    const p = path.join(dataDir(), path.basename(name));
    try {
      if (fs.statSync(p).size > 0) return p;
    } catch { /* الملف راح مع نشر جديد، نرجع للأصل */ }
  }
  try {
    if (fs.statSync(DEFAULT_LOGO_ANIM).size > 0 && videoLogoOk(DEFAULT_LOGO_ANIM)) return DEFAULT_LOGO_ANIM;
  } catch { /* مفيش نسخة متحركة أو مش مقروءة */ }
  return DEFAULT_LOGO;
}

// صورة البانر: اللي اترفعت، وإلا الصورة الافتراضية
function bannerPath(settings, slot) {
  const key = slot === 'B' ? 'bannerB' : 'bannerA';
  const name = settings && settings[key] ? String(settings[key]) : '';
  if (name) {
    const p = path.join(dataDir(), path.basename(name));
    try { if (fs.statSync(p).size > 0) return p; } catch { /* راح مع نشر جديد، نرجع للأصلي */ }
  }
  return slot === 'B' ? DEFAULT_BANNER_B : DEFAULT_BANNER_A;
}

// اللوجو بيتحجّم بالعرض (صغير/وسط/كبير)، والطول من نسبة الصورة عشان اللوجو الكامل ما يتضغطش
function geometry(position, size) {
  const w = LOGO_WIDTHS[size] || LOGO_WIDTHS.medium;
  const margin = Math.round(W * 0.022); // ١٩ بكسل
  const right = position === 'right';
  return {
    w,
    h: null, // بيتحدد من الصورة وقت الرسم
    x: right ? W - w - margin : margin,
    y: margin,
    position: right ? 'right' : 'left'
  };
}

// ظل خفيف ورا اللوجو عشان العلامة الذهبية تبان لو الخلفية فاتحة
// الفيديو بييجي بقناة ألفا جاهزة، فمحتاج بس معدل إطارات ثابت قبل التحجيم
function logoChain(geo, idx, video, endWithSource) {
  const head = video
    ? `[${idx}:v]fps=30,format=rgba,scale=${geo.w}:-1,setsar=1`
    : `[${idx}:v]format=rgba,scale=${geo.w}:-1`;
  // endWithSource: المصدر ملف مسجل — أول طبقة فوق الصورة بتقفل مع آخر إطار فيها،
  // وإلا اللوجو المتحرك (المتكرر بلا نهاية) بيخلي الخرج يشتغل للأبد والبث ما بيخلصش.
  const stop = endWithSource ? ':shortest=1' : '';
  return [
    `${head},split=2[lg][lgs]`,
    `[lgs]colorchannelmixer=rr=0:rg=0:rb=0:gr=0:gg=0:gb=0:br=0:bg=0:bb=0:aa=0.55,gblur=sigma=4:planes=4[shadow]`,
    `[base][shadow]overlay=x=${geo.x + 2}:y=${geo.y + 3}:format=auto${stop}[ws]`,
    `[ws][lg]overlay=x=${geo.x}:y=${geo.y}:format=auto${stop}[b1]`
  ];
}

/**
 * بيجهز خطة البث. بيرجع null لو مفيش حاجة تترسم (ساعتها البث بيتنقل زي ما هو).
 */
function prepare(settings, items, opts) {
  const endWithSource = !!(opts && opts.endWithSource);
  const rawPos = settings && settings.logoPosition;
  const position = rawPos === 'left' || rawPos === 'right' ? rawPos : 'off';
  const rawMode = settings && settings.tickerMode;
  const mode = rawMode === 'scroll' || rawMode === 'fixed' ? rawMode : 'off';
  const direction = settings && settings.tickerDirection === 'rtl' ? 'rtl' : 'ltr';
  const texts = (items || []).map((i) => String(i && i.text ? i.text : i || '').trim()).filter(Boolean);

  const size = settings && LOGO_WIDTHS[settings.logoSize] ? settings.logoSize : 'medium';
  const bannerOn = !!(settings && settings.bannerMode === 'on');
  const bA = bannerOn ? bannerPath(settings, 'A') : null;
  const bB = bannerOn ? bannerPath(settings, 'B') : null;
  const useBanner = bannerOn && !!(bA || bB);
  const bSecs = Math.max(3, Math.min(120, Number(settings && settings.bannerSeconds) || 10));
  const geo = position === 'off' || useBanner ? null : geometry(position, size);
  const logo = logoPathFor(settings);
  const barW = W - ticker.BAR_MARGIN * 2;
  let tk = null;
  let tickerError = null;
  let tickerFallback = false;
  if (mode !== 'off' && texts.length) {
    try {
      tk = ticker.build({ items: texts, mode, direction, logoPath: DEFAULT_LOGO, barW });
    } catch (e) {
      // الشريط لو وقع ميمنعش البث: اللوجو بيمشي لوحده
      tickerError = e.message;
      tk = null;
      // «ماشي» لو وقع، بنرسم «ثابت» بدل ما الشريط يختفي خالص، واللوحة بتقول السبب
      if (mode === 'scroll') {
        try {
          tk = ticker.build({ items: texts, mode: 'fixed', direction, logoPath: DEFAULT_LOGO, barW });
          tickerFallback = true;
        } catch (e2) {
          tickerError = tickerError + ' | ' + e2.message;
        }
      }
    }
    try {
      require('./store').setTickerError(tickerFallback || !tk ? tickerError : '');
    } catch { /* تسجيل المشكلة مش أساسي للرسم */ }
  }
  if (!geo && !tk && !useBanner) return null;

  const parts = [
    `[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=30[base]`
  ];
  const inputs = [];
  let next = 1;
  let last = 'base';

  const logoVideo = geo ? isVideoLogo(logo) : false;
  if (geo) {
    parts.push(...logoChain(geo, next, logoVideo, endWithSource));
    inputs.push({ path: logo, kind: logoVideo ? 'video' : 'image' });
    next += 1;
    last = 'b1';
  } else if (useBanner) {
    // البانر بياخد مكان اللوجو، والصورة اللي جواه بتتبدل كل bSecs ثانية
    if (bA && bB) {
      const iA = next++, iB = next++;
      inputs.push({ path: bA });
      inputs.push({ path: bB });
      parts.push(`[${iA}:v]format=rgba,scale=-1:${BANNER_H}[bnA]`);
      parts.push(`[${iB}:v]format=rgba,scale=-1:${BANNER_H}[bnB]`);
      const stopB = endWithSource ? ':shortest=1' : '';
      parts.push(`[${last}][bnA]overlay=x=${BANNER_X}:y=${BANNER_Y}:format=auto${stopB}:enable='lt(mod(t,${bSecs * 2}),${bSecs})'[bn1]`);
      parts.push(`[bn1][bnB]overlay=x=${BANNER_X}:y=${BANNER_Y}:format=auto${stopB}:enable='gte(mod(t,${bSecs * 2}),${bSecs})'[bn2]`);
      last = 'bn2';
    } else {
      const one = bA || bB;
      const i = next++;
      inputs.push({ path: one });
      parts.push(`[${i}:v]format=rgba,scale=-1:${BANNER_H}[bnA]`);
      parts.push(`[${last}][bnA]overlay=x=${BANNER_X}:y=${BANNER_Y}:format=auto${endWithSource ? ':shortest=1' : ''}[bn1]`);
      last = 'bn1';
    }
  }

  let barY = 0;
  if (tk) {
    const barIdx = next++;
    inputs.push({ path: tk.barPath });
    barY = H - tk.barH - BAR_BOTTOM_GAP;
    parts.push(`[${barIdx}:v]format=rgba[bar]`);

    if (tk.mode === 'scroll') {
      const stripIdx = next++;
      inputs.push({ path: tk.stripPath });
      parts.push(`[${stripIdx}:v]format=rgba[strip]`);
      const xExpr = direction === 'rtl'
        ? `${tk.barW}-${tk.loop}-mod(t*${tk.speed},${tk.loop})`
        : `-${tk.loop}+mod(t*${tk.speed},${tk.loop})`;
      parts.push(`[bar][strip]overlay=x='${xExpr}':y=${tk.rule}:format=auto[barTxt]`);
    } else {
      const cycle = tk.items.length * tk.fixedSeconds;
      let cur = 'bar';
      tk.items.forEach((it, i) => {
        const idx = next++;
        inputs.push({ path: it.path });
        const x = Math.max(0, Math.round((tk.barW - it.w) / 2));
        const a = i * tk.fixedSeconds;
        const b = (i + 1) * tk.fixedSeconds;
        parts.push(`[${idx}:v]format=rgba[fi${i}]`);
        parts.push(`[${cur}][fi${i}]overlay=x=${x}:y=${tk.rule}:format=auto:enable='between(mod(t,${cycle}),${a},${b})'[f${i}]`);
        cur = `f${i}`;
      });
      parts.push(`[${cur}]null[barTxt]`);
    }
    // الكاب النحاسي بيتحط آخر حاجة فوق الشريط والنص، زي المرجع
    // كابين: واحد على أول الشريط وواحد معكوس على آخره، زي قفل الشريط من الناحيتين
    const capIdx = next++;
    const capRIdx = next++;
    inputs.push({ path: tk.capPath });
    inputs.push({ path: tk.capRPath });
    const capRightX = ticker.BAR_MARGIN + barW - tk.capW;
    parts.push(`[${last}][barTxt]overlay=x=${ticker.BAR_MARGIN}:y=${barY}:format=auto${endWithSource ? ':shortest=1' : ''}[vbar]`);
    parts.push(`[${capIdx}:v]format=rgba,scale=${tk.capW}:${tk.capH}:flags=lanczos[capL]`);
    parts.push(`[${capRIdx}:v]format=rgba,scale=${tk.capW}:${tk.capH}:flags=lanczos[capR]`);
    parts.push(`[vbar][capL]overlay=x=${ticker.BAR_MARGIN}:y=${barY}:format=auto[vcap1]`);
    parts.push(`[vcap1][capR]overlay=x=${capRightX}:y=${barY}:format=auto,format=yuv420p[vout]`);
    last = 'vout';
  } else {
    parts.push(`[${last}]format=yuv420p[vout]`);
  }

  const bits = [];
  if (tickerError && tickerFallback) bits.push('الشريط اترسم ثابت مؤقتًا (' + tickerError + ')');
  else if (tickerError) bits.push('الشريط مش جاهز (' + tickerError + ')');
  if (useBanner) bits.push('بانر المناسبات كل ' + bSecs + 'ث');
  if (geo) bits.push('لوجو' + (logoVideo ? ' متحرك' : '') + ' ' + (geo.position === 'right' ? 'يمين' : 'شمال') + ' ' + ({ small: 'صغير', medium: 'وسط', large: 'كبير' }[size] || 'وسط') + ' ' + geo.w + 'px');
  if (tk) {
    const dirText = direction === 'rtl' ? 'من اليمين للشمال' : 'من الشمال لليمين';
    bits.push('شريط ' + (tk.mode === 'scroll' ? 'ماشي ' + dirText : 'ثابت') + ' · ' + tk.items.length + ' خبر');
  }

  return {
    geo,
    ticker: tk,
    tickerError,
    tickerFallback,
    barY,
    inputs,
    filter: parts.join(';'),
    width: W,
    height: H,
    describe: bits.join(' + ') + ' · ترميز ' + W + '×' + H
  };
}

// شريط الأخبار: الوضع والاتجاه والبنود
function tickerState(settings, items) {
  const rawMode = settings && settings.tickerMode;
  return {
    mode: rawMode === 'scroll' || rawMode === 'fixed' ? rawMode : 'off',
    direction: settings && settings.tickerDirection === 'rtl' ? 'rtl' : 'ltr',
    items: (items || []).length
  };
}

module.exports = {
  prepare, tickerState, geometry, logoPathFor, bannerPath, dataDir,
  isVideoLogo, videoLogoOk, DEFAULT_LOGO, DEFAULT_LOGO_ANIM, SEP_LOGO, LOGO_WIDTHS, W, H
};
