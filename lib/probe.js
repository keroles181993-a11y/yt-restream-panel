'use strict';

// اختبار المصدر قبل البث: بيشغّل ffmpeg على الرابط شوية ثواني ويقرا
// وجود صورة وصوت، الدقة، ومعدل الإطارات، ومن غير ما يلمس البث الشغال.

const { spawn } = require('node:child_process');
const { resolveFfmpeg } = require('./ffmpeg');
const errors = require('./errors');

// سطور ffmpeg فيها أقواس جواها فاصلة (زي yuv420p(tv, bt709))، فبنقرا كل حاجة لوحدها بدل تعبير واحد صارم
const VIDEO_RE = /Stream #\S+.*?: Video: (\S+)/;
const RES_RE = /(\d{2,5})x(\d{2,5})/;
const FPS_RE = /([0-9.]+) fps/;
const AUDIO_RE = /Stream #\S+.*?: Audio: (\S+)/;
const HZ_RE = /(\d+) Hz/;
const CH_RE = /(mono|stereo|\d+ channels)/;

function parseStreams(text) {
  const out = { video: null, audio: null };
  for (const line of String(text || '').split('\n')) {
    if (!line.includes('Stream #')) continue;
    if (!out.video) {
      const v = VIDEO_RE.exec(line);
      if (v) {
        const res = RES_RE.exec(line);
        const fps = FPS_RE.exec(line);
        out.video = {
          codec: v[1],
          width: res ? Number(res[1]) || null : null,
          height: res ? Number(res[2]) || null : null,
          fps: fps ? Number(fps[1]) : null
        };
        continue;
      }
    }
    if (!out.audio) {
      const a = AUDIO_RE.exec(line);
      if (a) {
        const hz = HZ_RE.exec(line);
        const ch = CH_RE.exec(line);
        out.audio = { codec: a[1], sampleRate: hz ? Number(hz[1]) : null, channels: ch ? ch[1] : null };
      }
    }
  }
  return out;
}

/**
 * بيرجع { ok, reason?, code?, video, audio, frames, seconds }
 * seconds: مدة القراءة الفعلية اللي ffmpeg وصلها
 */
// مدة الفيديو المسجل من سطر Duration اللي ffmpeg بيطبعه
function durationOf(url) {
  return new Promise((resolve) => {
    let err = '';
    let done = false;
    let p = null;
    const finish = () => {
      if (done) return;
      done = true;
      const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(err);
      resolve(m ? (Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])) : null);
    };
    try {
      p = spawn(resolveFfmpeg(), ['-hide_banner', '-nostdin', '-i', String(url)], { stdio: ['ignore', 'ignore', 'pipe'] });
    } catch { resolve(null); return; }
    p.stderr.on('data', (c) => { err += c.toString(); if (err.length > 200000) { try { p.kill('SIGKILL'); } catch {} } });
    p.on('exit', finish);
    p.on('error', () => { finish(); });
    setTimeout(() => { try { if (p) p.kill('SIGKILL'); } catch {} finish(); }, 20000);
  });
}

function testSource(url, options) {
  const opts = options || {};
  const timeoutMs = Number(opts.timeoutMs || 25000);
  const readSeconds = Number(opts.readSeconds || 5);
  return new Promise((resolve) => {
    const args = ['-hide_banner', '-nostdin', '-loglevel', 'info', '-progress', 'pipe:1',
      '-rw_timeout', '15000000',
      // بعض الـCDN بترفض يوزر-اجنت ffmpeg الافتراضي، فبنبعت واحد عادي
      '-user_agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      '-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5',
      '-i', String(url), '-t', String(readSeconds),
      '-map', '0:v:0?', '-map', '0:a:0?', '-f', 'null', '-'];
    let stderr = '';
    let stdout = '';
    let frames = 0;
    let outTime = 0;
    let done = false;
    let proc = null;

    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { if (proc) proc.kill('SIGKILL'); } catch { /* ignore */ }
      const streams = parseStreams(stderr);
      resolve(Object.assign({ video: streams.video, audio: streams.audio, frames, seconds: outTime }, result));
    };

    const timer = setTimeout(() => {
      const streams = parseStreams(stderr);
      const why = errors.explain(stderr);
      finish({
        ok: false,
        code: streams.video ? 'timeout' : why.code,
        reason: streams.video
          ? 'المصدر فتح بس مفيش صورة كفاية خلال ' + Math.round(timeoutMs / 1000) + ' ثانية'
          : why.message
      });
    }, timeoutMs);

    try {
      proc = spawn(resolveFfmpeg(), args, { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      finish({ ok: false, code: 'spawn', reason: 'مش قادر أشغّل ffmpeg: ' + e.message });
      return;
    }

    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
      const lines = stdout.split('\n');
      stdout = lines.pop() || '';
      for (const line of lines) {
        const i = line.indexOf('=');
        if (i < 0) continue;
        const key = line.slice(0, i).trim();
        const value = line.slice(i + 1).trim();
        if (key === 'frame') frames = Math.max(frames, Number(value) || 0);
        if (key === 'out_time_us') outTime = Math.max(outTime, (Number(value) || 0) / 1e6);
        if (key === 'out_time_ms') outTime = Math.max(outTime, (Number(value) || 0) / 1e6);
      }
    });
    proc.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    proc.on('error', (e) => finish({ ok: false, code: 'spawn', reason: 'مش قادر أشغّل ffmpeg: ' + e.message }));
    proc.on('close', (code) => {
      const streams = parseStreams(stderr);
      if (code === 0 && streams.video && (frames > 0 || outTime > 0.5)) {
        finish({ ok: true, frames, seconds: outTime });
        return;
      }
      if ((streams.video || frames > 0) && frames > 0) {
        finish({ ok: true, frames, seconds: outTime });
        return;
      }
      const why = errors.explain(stderr);
      const detail = why.code === 'unknown' ? errors.tail(stderr, 2) : '';
      finish({
        ok: false,
        code: why.code,
        reason: streams.video
          ? 'المصدر فيه صورة بس مفيش فريمات وصلت'
          : (detail ? why.message + ' (' + detail + ')' : why.message)
      });
    });
  });
}

module.exports = {
  durationOf, testSource, parseStreams };
