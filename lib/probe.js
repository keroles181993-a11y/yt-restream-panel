'use strict';

// اختبار المصدر قبل البث: بيشغّل ffmpeg على الرابط شوية ثواني ويقرا
// وجود صورة وصوت، الدقة، ومعدل الإطارات، ومن غير ما يلمس البث الشغال.

const { spawn } = require('node:child_process');
const { resolveFfmpeg } = require('./ffmpeg');
const errors = require('./errors');

const VIDEO_RE = /Stream #\d+:\d+(?:\[[^\]]*\])?(?:\([^)]*\))?: Video: ([^,\s]+)[^,]*(?:, ([^,]*?))?[,\s]+(\d{2,5})x(\d{2,5})[^,]*?(?:, ([0-9.]+) fps)?/;
const AUDIO_RE = /Stream #\d+:\d+(?:\[[^\]]*\])?(?:\([^)]*\))?: Audio: ([^,\s]+)[^,]*(?:, (\d+) Hz)?(?:, (mono|stereo|\d+ channels))?/;

function parseStreams(text) {
  const out = { video: null, audio: null };
  for (const line of String(text || '').split('\n')) {
    if (!line.includes('Stream #')) continue;
    if (!out.video) {
      const v = VIDEO_RE.exec(line);
      if (v) {
        out.video = {
          codec: v[1],
          width: Number(v[3]) || null,
          height: Number(v[4]) || null,
          fps: v[5] ? Number(v[5]) : null
        };
        continue;
      }
    }
    if (!out.audio) {
      const a = AUDIO_RE.exec(line);
      if (a) out.audio = { codec: a[1], sampleRate: a[2] ? Number(a[2]) : null, channels: a[3] || null };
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
      '-rw_timeout', '15000000', '-i', String(url), '-t', String(readSeconds),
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
      if (streams.video && frames > 0) {
        finish({ ok: true, frames, seconds: outTime });
        return;
      }
      const why = errors.explain(stderr);
      finish({ ok: false, code: why.code, reason: streams.video ? 'المصدر فيه صورة بس مفيش فريمات وصلت' : why.message });
    });
  });
}

module.exports = {
  durationOf, testSource, parseStreams };
