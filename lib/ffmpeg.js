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

module.exports = { resolveFfmpeg };
