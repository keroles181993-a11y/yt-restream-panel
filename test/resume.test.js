'use strict';

// اختبار: المصدر بيقف وبعدين يرجع — لازم القراءة ترجع بمعدل 1.0 من غير ما تجري
// عشان تلحق الفرق. بنقيس النسبة بين وقت الميديا والوقت الحقيقي بعد الرجوع.
// التشغيل: node test/resume.test.js

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const pipeline = require('../lib/pipeline');

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'resume-'));
const HTTP_PORT = 8300 + Math.floor(Math.random() * 200);
const SINK_PORT = HTTP_PORT + 400;
const PAUSE_AT_MS = 20000;
const PAUSE_FOR_MS = 12000;
const RUN_MS = 42000;

let failures = 0;
function ok(name, cond, extra) {
  if (cond) { console.log('  ok   ' + name + (extra ? ' — ' + extra : '')); return; }
  failures += 1;
  console.error('  FAIL ' + name + (extra ? ' — ' + extra : ''));
}

const origin = spawn('ffmpeg', [
  '-hide_banner', '-loglevel', 'error', '-re',
  '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30',
  '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100',
  '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '60', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-ar', '44100', '-ac', '2',
  '-f', 'hls', '-hls_time', '2', '-hls_list_size', '900',
  '-hls_flags', 'delete_segments+append_list+independent_segments',
  '-hls_segment_filename', path.join(DIR, 'seg%05d.ts'), path.join(DIR, 'live.m3u8')
], { stdio: 'ignore' });

const http = spawn('python3', ['-m', 'http.server', String(HTTP_PORT), '--directory', DIR], { stdio: 'ignore' });

// وجهة TCP بتقرا عادي (بدل يوتيوب)
const sink = net.createServer((s) => { s.on('data', () => {}); s.on('error', () => {}); }).listen(SINK_PORT, '127.0.0.1');

setTimeout(() => {
  const args = pipeline.buildArgs({
    source: { kind: 'muxed', url: 'http://127.0.0.1:' + HTTP_PORT + '/live.m3u8' },
    plan: null,
    targets: [{ id: 't', name: 'هدف', platform: 'youtube', serverUrl: 'tcp://127.0.0.1:' + SINK_PORT, key: '' }]
  });
  const at = args.indexOf('-f');
  const real = args.slice(0, at).concat(['-f', 'flv', 'tcp://127.0.0.1:' + SINK_PORT]);

  const t0 = Date.now();
  const samples = [];
  let paused = false, resumed = false, buf = '', block = {};
  const ff = spawn('ffmpeg', real, { stdio: ['ignore', 'pipe', 'pipe'] });
  ff.stderr.on('data', () => {});

  ff.stdout.on('data', (c) => {
    buf += c.toString();
    const lines = buf.split('\n');
    buf = lines.pop() || '';
    for (const line of lines) {
      const k = line.indexOf('=');
      if (k < 0) continue;
      const key = line.slice(0, k).trim();
      const val = line.slice(k + 1).trim();
      if (key !== 'progress') { block[key] = val; continue; }
      const out = Number(block.out_time_us || 0) / 1e6;
      const wall = (Date.now() - t0) / 1000;
      if (out > 0 && wall > 2) samples.push({ wall: Math.round(wall), out: Math.round(out * 10) / 10, ratio: Math.round((out / wall) * 100) / 100, speed: block.speed });
      block = {};
    }
  });

  setTimeout(() => { try { origin.kill('SIGSTOP'); } catch {} paused = true; console.log('  (source paused at ' + Math.round((Date.now() - t0) / 1000) + 's)'); }, PAUSE_AT_MS);
  setTimeout(() => { try { origin.kill('SIGCONT'); } catch {} resumed = true; console.log('  (source resumed at ' + Math.round((Date.now() - t0) / 1000) + 's)'); }, PAUSE_AT_MS + PAUSE_FOR_MS);

  setTimeout(() => {
    const after = samples.filter((s) => s.wall > (PAUSE_AT_MS + PAUSE_FOR_MS) / 1000 + 2);
    const worst = after.reduce((m, s) => Math.max(m, s.ratio), 0);
    const last = samples[samples.length - 1] || { ratio: 0, out: 0, wall: 0 };
    console.log('  samples: ' + samples.length + ' | after-resume worst ratio ' + worst + ' | final ' + last.ratio + ' (' + last.out + 's media / ' + last.wall + 's wall)');
    ok('the read resumed', after.length >= 3, String(after.length) + ' samples after resume');
    ok('no catch-up burst after the interruption', worst <= 1.05, 'worst ratio ' + worst);
    // بعد انقطاع ١٢ ثانية، الميديا بتفضل ورا الساعة بالفرق ده بالظبط (مش بتلحقه).
    // المقياس الصح هو معدل الزيادة بعد الرجوع: (فرق الميديا)/(فرق الساعة) ≈ 1.0
    let worstSlope = 0;
    for (let i = 1; i < after.length; i += 1) {
      const dw = after[i].wall - after[i - 1].wall;
      const dout = after[i].out - after[i - 1].out;
      if (dw >= 1) worstSlope = Math.max(worstSlope, dout / dw);
    }
    const behind = (1 - last.ratio) * last.wall;
    console.log('  worst post-resume slope ' + (Math.round(worstSlope * 100) / 100) + ' | behind by ' + behind.toFixed(1) + 's');
    ok('the gap stays fixed after resume (no catch-up, no drift)', worstSlope <= 1.10, 'worst slope ' + (Math.round(worstSlope * 100) / 100));
    ok('the pause cost roughly the pause, nothing more', Math.abs(behind - 12) <= 6, 'behind by ' + behind.toFixed(1) + 's for a 12s pause');
    try { ff.kill('SIGKILL'); } catch {}
    try { sink.close(); } catch {}
    try { http.kill('SIGKILL'); } catch {}
    try { origin.kill('SIGKILL'); } catch {}
    try { fs.rmSync(DIR, { recursive: true, force: true }); } catch {}
    console.log(failures ? 'FAILED ' + failures : 'OK resume test passed');
    process.exit(failures ? 1 : 0);
  }, RUN_MS);
}, 6000);
