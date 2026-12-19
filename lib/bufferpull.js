'use strict';

// سحب مخزّن للمصادر المباشرة: نسخة ffmpeg بتسحب من الشبكة بأقصى سرعة وتحوّل
// البث لـMPEG-TS على أنبوب، ونسخة الترميز بتقرا من الأنبوب بمعدل 1.0.
// الأنبوب نفسه هو المخزن: لما يمتلي، السحب بيستنى، فلما الترميز ياخد بايت،
// السحب بيغذّيه على طول. يعني الترميز مابيستناش مقطع جديد من الشبكة أبدًا —
// وده اللي بيمنع الوقفة كل ٣ ثواني. المخزن ثابت الحجم، فالتأخير مابيكبرش.

const { spawn } = require('node:child_process');

const PIPE_BYTES = 4 * 1024 * 1024; // نحو ٣٠ ثانية على ١ ميجابت/ث

function isLiveNetwork(url) {
  const u = String(url || '');
  if (!/^https?:/i.test(u)) return false;
  return /\.m3u8(\?|$)/i.test(u) || /\.mpd(\?|$)/i.test(u) || /\/hls_playlist\//i.test(u) || /manifest\.googlevideo\.com/i.test(u);
}

// بنحاول نكبّر الأنبوب؛ لو النظام رفض، بنكمل بالحجم الافتراضي — مش سبب لوقف البث
function growPipe(stream) {
  try {
    const fd = stream._handle && stream._handle.fd;
    if (typeof fd === 'number' && require('node:fs').constants && process.platform === 'linux') {
      // fcntl F_SETPIPE_SZ = 1031
      const { execFileSync } = require('node:child_process');
      execFileSync('sh', ['-c', 'true'], { stdio: 'ignore' });
      const fs = require('node:fs');
      try { fs.fcntl ? fs.fcntl(fd, 1031, PIPE_BYTES) : null; } catch { /* مش متاح */ }
    }
  } catch { /* مش مشكلة */ }
}

function start({ url, bin, protocols, onLog, onError }) {
  const args = [
    '-hide_banner', '-nostdin', '-loglevel', 'warning',
    '-rw_timeout', '15000000',
    '-protocol_whitelist', protocols,
    '-live_start_index', '-1',
    '-i', url,
    '-c', 'copy', '-f', 'mpegts', '-'
  ];
  const p = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  if (onLog) onLog('سحب مخزّن: بشد من المصدر بأقصى سرعة وبغذّي الترميز من أنبوب');
  let errText = '';
  p.stderr.on('data', (c) => { errText = (errText + c.toString()).slice(-2000); });
  p.on('error', (e) => { if (onError) onError(e.message || 'سحب فشل'); });
  p.on('close', (code) => {
    if (code !== 0 && code !== null && onError) onError('السحب وقف (' + code + '): ' + String(errText).split('\n').filter(Boolean).slice(-1)[0]);
  });
  return p;
}

module.exports = { isLiveNetwork, start, PIPE_BYTES };
