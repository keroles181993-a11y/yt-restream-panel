'use strict';

// صورة واحدة من شاشة البث: بترسم اللوجو والشريط بنفس خطة الترميز (lib/overlay)،
// فالصورة اللي بتشوفها في اللوحة هي نفس اللي هتطلع على يوتيوب.
// صورة مش فيديو: كل طلب بيرسم فريم واحد بس، عشان ما ناكلش من قدرة الترميز.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const overlay = require('./overlay');
const { resolveFfmpeg } = require('./ffmpeg');

const W = 854;
const H = 480;
const SAMPLE = path.join(__dirname, '..', 'public', 'preview-sample.jpg');
const KEEP = 12; // عدد الصور اللي بنحتفظ بيها في الكاش

function dataDir() {
  return process.env.DATA_DIR || path.join(__dirname, '..', 'data');
}

function liveFramePath() {
  return path.join(dataDir(), 'preview-source.jpg');
}

// فيه فريم متسجّل من بث حقيقي؟
function hasLiveFrame() {
  try {
    return fs.statSync(liveFramePath()).size > 2000;
  } catch {
    return false;
  }
}

// الصورة اللي هنرسم عليها: فريم من بثه لو موجود، وإلا صورة تجريبية
function sourceFrame() {
  if (hasLiveFrame()) return { path: liveFramePath(), live: true };
  return { path: SAMPLE, live: false };
}

function stampOf(plan, src) {
  const parts = [src.path];
  try {
    parts.push(String(fs.statSync(src.path).mtimeMs));
  } catch { /* مش قادر أقرأ وقت الملف */ }
  if (!plan) {
    parts.push('plain');
  } else {
    parts.push(plan.describe);
    for (const input of plan.inputs) parts.push(input.path);
  }
  return crypto.createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 12);
}

function prune(dir, keep) {
  try {
    const files = fs.readdirSync(dir)
      .filter((f) => f.endsWith('.png'))
      .map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t);
    for (const old of files.slice(keep)) {
      try { fs.unlinkSync(path.join(dir, old.f)); } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
}

// بيرجع { path, live, describe }: صورة PNG جاهزة على الديسك
// opts.sourcePath: صورة معيّنة نرسم عليها (المعاينة بتستخدم الصورة التجريبية بدل فريم بث حقيقي)
function get(settings, items, opts) {
  const src = opts && opts.sourcePath ? { path: opts.sourcePath, live: false } : sourceFrame();
  let plan = null;
  let planError = null;
  try {
    plan = overlay.prepare(settings, items);
  } catch (e) {
    planError = e.message;
  }
  const key = stampOf(plan, src);
  const dir = path.join(dataDir(), 'preview');
  const out = path.join(dir, key + '.png');
  const info = { path: out, live: src.live, describe: plan ? plan.describe : 'مفيش لوجو ولا شريط', error: planError };
  if (fs.existsSync(out)) return info;

  fs.mkdirSync(dir, { recursive: true });
  const args = ['-y', '-hide_banner', '-nostdin', '-loglevel', 'error', '-i', src.path];
  if (plan) {
    for (const input of plan.inputs) {
      if (input.kind === 'video') {
        // فريم واحد من نص الثانية الأولى: أول إطار في اللوجو المتحرك أسود (فيد إنج)
        if (/\.webm$/i.test(String(input.path))) args.push('-c:v', 'libvpx-vp9');
        args.push('-ss', '1', '-stream_loop', '-1', '-i', input.path);
      } else {
        args.push('-loop', '1', '-framerate', '30', '-i', input.path);
      }
    }
    args.push('-filter_complex', plan.filter, '-map', '[vout]');
  } else {
    args.push('-vf', `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p`);
  }
  args.push('-frames:v', '1', '-update', '1', out);

  const r = spawnSync(resolveFfmpeg(), args, { encoding: 'utf8', timeout: 30000 });
  if (r.status !== 0 || !fs.existsSync(out)) {
    const tail = String(r.stderr || '').split('\n').filter(Boolean).slice(-3).join(' | ');
    throw new Error('مش قادر أرسم صورة الشاشة: ' + (tail || 'ffmpeg وقف'));
  }
  prune(dir, KEEP);
  return info;
}

// بنسحب فريم واحد من مصدر البث بعد ما يبدأ، عشان المعاينة تبقى من صورته الحقيقية.
// لو فشل، المعاينة تكمل بالصورة التجريبية، والبث ما يتأثرش.
let capturing = false;
function captureSource(url) {
  if (!url || capturing) return;
  capturing = true;
  const out = liveFramePath();
  const tmp = out + '.part.jpg';
  const args = ['-y', '-hide_banner', '-nostdin', '-loglevel', 'error',
    '-ss', '3', '-i', String(url), '-frames:v', '1',
    '-vf', `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1`,
    '-q:v', '4', tmp];
  let done = false;
  let proc = null;
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    capturing = false;
  };
  const timer = setTimeout(() => {
    try { if (proc) proc.kill('SIGKILL'); } catch { /* ignore */ }
    finish();
  }, 45000);
  try {
    fs.mkdirSync(dataDir(), { recursive: true });
    proc = spawn(resolveFfmpeg(), args, { stdio: 'ignore' });
  } catch {
    finish();
    return;
  }
  proc.on('error', finish);
  proc.on('exit', (code) => {
    finish();
    if (code === 0) {
      try {
        if (fs.statSync(tmp).size > 2000) fs.renameSync(tmp, out);
      } catch { /* ignore */ }
    }
    try { fs.unlinkSync(tmp); } catch { /* ignore */ }
  });
}

module.exports = { get, captureSource, hasLiveFrame, sourceFrame, SAMPLE };
