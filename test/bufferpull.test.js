'use strict';

// المصدر المباشر لما بيوصل على دفعات (مقطع كل ٣ ثواني) الخرج بيتقدم في نبضات.
// الاختبار ده بيعمل مصدر صناعي بيبعت مقطع كل ثانية، ويقيس التذبذب في الحالتين:
// قراءة مباشرة من الشبكة، وقراءة من الأنبوب المخزّن. المفروض التاني أهدى بكتير.

const { spawn, spawnSync } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const FF = process.env.FFMPEG_PATH || 'ffmpeg';
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'lumpy-'));
let fails = 0;
function ok(name, cond, detail) {
  if (cond) console.log('  ok ' + name);
  else { console.error('  FAIL ' + name + (detail ? ' — ' + detail : '')); fails += 1; }
}

function sh(cmd, args) { return spawnSync(cmd, args, { encoding: 'utf8' }); }

// ١) مقاطع جاهزة
const gen = sh(FF, ['-y', '-hide_banner', '-loglevel', 'error',
  '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25',
  '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000',
  '-t', '40', '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '25', '-b:v', '400k',
  '-c:a', 'aac', '-b:a', '48k', '-f', 'hls', '-hls_time', '1', '-hls_list_size', '0',
  '-hls_segment_filename', path.join(DIR, 'seg%03d.ts'), path.join(DIR, 'index.m3u8')]);
ok('segments generated', gen.status === 0, String(gen.stderr || '').slice(0, 120));
const segs = fs.readdirSync(DIR).filter((f) => /^seg\d+\.ts$/.test(f)).sort();
ok('there are segments to serve', segs.length > 5, String(segs.length));

// ٢) سيرفر بيبعت مقطع كل ثانية، زي بث مباشر حقيقي
const started = Date.now();
const server = http.createServer((req, res) => {
  const p = req.url.split('?')[0];
  if (p.endsWith('.m3u8')) {
    const published = Math.max(1, Math.floor((Date.now() - started) / 1000) + 1);
    const list = segs.slice(0, Math.min(published, segs.length));
    const body = ['#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-TARGETDURATION:1', '#EXT-X-MEDIA-SEQUENCE:0']
      .concat(list.flatMap((s) => ['#EXTINF:1.0,', s])).join('\n') + '\n';
    res.writeHead(200, { 'content-type': 'application/vnd.apple.mpegurl' });
    res.end(body);
    return;
  }
  const f = path.join(DIR, path.basename(p));
  if (fs.existsSync(f)) {
    res.writeHead(200, { 'content-type': 'video/mp2t' });
    res.end(fs.readFileSync(f));
  } else { res.writeHead(404); res.end(); }
});

function deltas(progressText) {
  const vals = [];
  for (const line of progressText.split('\n')) {
    const m = /^out_time_us=(\d+)/.exec(line.trim());
    if (m) vals.push(Number(m[1]) / 1e6);
  }
  const d = [];
  for (let i = 1; i < vals.length; i += 1) d.push(+(vals[i] - vals[i - 1]).toFixed(2));
  return d;
}
function spread(d) {
  if (!d.length) return 999;
  const mean = d.reduce((a, b) => a + b, 0) / d.length;
  return Math.sqrt(d.reduce((a, b) => a + (b - mean) ** 2, 0) / d.length);
}

function run(mode, seconds) {
  return new Promise((resolve) => {
    const out = [];
    let cmd; let args;
    if (mode === 'direct') {
      cmd = FF;
      args = ['-hide_banner', '-nostdin', '-loglevel', 'warning', '-progress', 'pipe:1', '-stats_period', '1',
        '-live_start_index', '-1', '-re', '-readrate', '1', '-readrate_initial_burst', '0',
        '-i', 'http://127.0.0.1:' + port + '/index.m3u8', '-t', String(seconds), '-c', 'copy', '-f', 'null', '-'];
    } else {
      cmd = 'bash';
      const pull = FF + ' -hide_banner -nostdin -loglevel warning -live_start_index -1 -i http://127.0.0.1:' + port + '/index.m3u8 -c copy -f mpegts -';
      const push = FF + ' -hide_banner -nostdin -loglevel warning -progress pipe:1 -stats_period 1 -re -f mpegts -i pipe:0 -t ' + seconds + ' -c copy -f null -';
      args = ['-c', pull + ' 2>/dev/null | ' + push + ' 2>/dev/null'];
    }
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'ignore'] });
    p.stdout.on('data', (c) => out.push(c.toString()));
    const killer = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* خلاص */ } }, (seconds + 12) * 1000);
    p.on('close', () => { clearTimeout(killer); resolve(out.join('')); });
  });
}

let port = 0;
server.listen(0, '127.0.0.1', async () => {
  port = server.address().port;
  const direct = deltas(await run('direct', 12));
  const buffered = deltas(await run('buffered', 12));
  const sd = spread(direct); const sb = spread(buffered);
  console.log('  direct deltas  :', direct.slice(0, 10).join(', '), '| spread', sd.toFixed(3));
  console.log('  buffered deltas:', buffered.slice(0, 10).join(', '), '| spread', sb.toFixed(3));
  ok('both runs produced progress', direct.length > 3 && buffered.length > 3, direct.length + '/' + buffered.length);
  ok('the buffered pull is steadier than reading at the live edge', sb < sd, sd.toFixed(3) + ' vs ' + sb.toFixed(3));
  server.close();
  try { fs.rmSync(DIR, { recursive: true, force: true }); } catch { /* ignore */ }
  console.log(fails ? 'FAILED ' + fails : 'OK bufferpull');
  process.exit(fails ? 1 : 0);
});
