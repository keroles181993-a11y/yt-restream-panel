'use strict';

// فين ffmpeg؟ بنجرّب بالترتيب: FFMPEG_PATH، ملف جنب المشروع، حزمة ffmpeg-static، وبعدين PATH

const fs = require('node:fs');
const path = require('node:path');

let cached = null;

function resolveFfmpeg() {
  if (cached) return cached;
  const candidates = [];
  if (process.env.FFMPEG_PATH) candidates.push(process.env.FFMPEG_PATH);
  candidates.push(path.join(__dirname, '..', 'ffmpeg'));
  try {
    const p = require('ffmpeg-static');
    if (typeof p === 'string' && p) candidates.push(p);
  } catch { /* الحزمة مش مثبتة */ }
  for (const c of candidates) {
    try {
      if (c && fs.existsSync(c)) {
        fs.accessSync(c, fs.constants.X_OK);
        cached = c;
        return cached;
      }
    } catch { /* جرّب اللي بعده */ }
  }
  cached = 'ffmpeg';
  return cached;
}



// إمكانيات النسخة اللي في الصورة: بعض الخيارات مش موجودة في ffmpeg 5 (نسخة Debian)،
// فبنسأل النسخة نفسها مرة واحدة وبنختار من اللي بتدعمه بس.
const { spawnSync } = require('node:child_process');

let caps = null;

// منطق الاختيار لوحده عشان يتختبر من غير ما نشغّل ffmpeg
function pacingArgsFor(c) {
  const has = (k) => !!(c && c[k]);
  if (has('readrate') && has('initialBurst')) return ['-readrate', '1', '-readrate_initial_burst', '0'];
  if (has('readrate')) return ['-readrate', '1'];
  return ['-re'];
}

function capabilities() {
  if (caps) return caps;
  const bin = resolveFfmpeg();
  const out = { bin: bin, version: null, readrate: false, initialBurst: false, liveStartIndex: true };
  try {
    const v = spawnSync(bin, ['-version'], { encoding: 'utf8', timeout: 8000 });
    const first = String(v.stdout || '').split('\n')[0] || '';
    const m = /ffmpeg version (\S+)/.exec(first);
    out.version = m ? m[1] : null;
  } catch { /* ignore */ }
  try {
    const h = spawnSync(bin, ['-hide_banner', '-h', 'full'], { encoding: 'utf8', timeout: 15000 });
    const text = String(h.stdout || '') + String(h.stderr || '');
    out.readrate = /(^|\s)-readrate\b/.test(text);
    out.initialBurst = /readrate_initial_burst/.test(text);
  } catch { /* ignore */ }
  caps = out;
  return caps;
}

module.exports = { resolveFfmpeg, capabilities, pacingArgsFor };
