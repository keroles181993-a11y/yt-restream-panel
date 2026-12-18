'use strict';

// اختبار تشغيل اللوحة: بيقوم السيرفر على منفذ فاضي، بيدخل، وبيلف على التبويبات.
// التشغيل: node test/server.test.js

const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PORT = 8100 + Math.floor(Math.random() * 400);
const BASE = 'http://127.0.0.1:' + PORT;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-data-'));

const env = Object.assign({}, process.env, {
  DATA_DIR: dataDir,
  PORT: String(PORT),
  SESSION_SECRET: 'test-secret',
  RAILWAY_GIT_COMMIT_SHA: 'deadbeefcafe1234567890',
  PANEL_PASSWORD: 'panel-test-pass',
  YT_DLP_BIN: '/bin/false'
});

const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
  env, stdio: ['ignore', 'pipe', 'pipe']
});
let out = '';
child.stdout.on('data', (d) => { out += d.toString(); });
child.stderr.on('data', (d) => { out += d.toString(); });

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function waitUp() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const r = await fetch(BASE + '/healthz');
      if (r.ok) return;
    } catch { /* not yet */ }
    await sleep(100);
  }
  throw new Error('server did not come up:\n' + out);
}

let cookie = '';

async function req(pathname, options) {
  const opts = Object.assign({ redirect: 'manual' }, options || {});
  opts.headers = Object.assign({}, opts.headers || {});
  if (cookie) opts.headers.cookie = cookie;
  const r = await fetch(BASE + pathname, opts);
  const set = r.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  const text = await r.text();
  return { status: r.status, text, headers: r.headers, location: r.headers.get('location') };
}

function form(obj) {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) body.set(k, String(v));
  return {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  };
}

const results = [];
// منفذ الاختبار بتاع جوجل: التحويل لـ live بيتسجل، وحالة البث بتتقرا
{
  const g = require('../lib/google');
  const fsx = require('node:fs');
  const f = path.join(os.tmpdir(), 'yt-fake-' + Date.now() + '.jsonl');
  process.env.GOOGLE_FAKE = f;
  process.env.GOOGLE_FAKE_STATE = 'ready';
  (async () => {
    const live = await g.createLive({ title: 'ت', privacy: 'unlisted' });
    await g.transition(live.broadcastId, 'live');
    const st = await g.broadcastState(live.broadcastId);
    const rec = fsx.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    console.log('  ok check: fake calls ->', rec.map((r) => r.action || ('create:' + r.privacy)).join(', '), '| state', st.lifeCycleStatus);
    if (rec[0].privacy !== 'unlisted') { console.error('FAIL createLive fake privacy'); process.exitCode = 1; }
    if (rec[1].action !== 'transition' || rec[1].status !== 'live') { console.error('FAIL transition fake'); process.exitCode = 1; }
    if (st.lifeCycleStatus !== 'ready') { console.error('FAIL broadcastState fake'); process.exitCode = 1; }
    delete process.env.GOOGLE_FAKE;
    delete process.env.GOOGLE_FAKE_STATE;
    fsx.rmSync(f, { force: true });
  })();
}

// كارت «البث الحالي»: صورة البث الحقيقية وهو شغال، ومفيش مستطيل فاضي
{
  const html = require('../lib/html');
  const live = html.liveThumb({ busy: true, thumb: '', stamp: 'abc' });
  const idleNoThumb = html.liveThumb({ busy: false, thumb: '', stamp: 'abc' });
  const idleThumb = html.liveThumb({ busy: false, thumb: 'x.png', stamp: 'abc' });
  console.log('  ok check: live card ->', /lc-shot/.test(live) ? 'preview image' : 'MISSING', '| idle ->', /مفيش صورة/.test(idleNoThumb) ? 'text' : 'MISSING');
  if (!/id="lc-shot"/.test(live) || !/\/overlay\/preview\.png\?v=abc/.test(live)) { console.error('FAIL live card does not show the preview'); process.exitCode = 1; }
  if (!/lc-shot-note/.test(live)) { console.error('FAIL live card has no honest fallback'); process.exitCode = 1; }
  if (!/مفيش صورة للبث/.test(idleNoThumb)) { console.error('FAIL idle card lost its placeholder'); process.exitCode = 1; }
  if (/<img/.test(idleNoThumb)) { console.error('FAIL idle card renders an img with no picture to show'); process.exitCode = 1; }
  if (!/video\/thumb\.png/.test(idleThumb)) { console.error('FAIL idle card lost the thumbnail'); process.exitCode = 1; }
  if (!/onerror=/.test(idleThumb) || !/this\.remove\(\)/.test(idleThumb)) { console.error('FAIL a broken thumbnail would leave a broken icon'); process.exitCode = 1; }
  if (!/this\.remove\(\)/.test(live)) { console.error('FAIL a failed preview is hidden instead of removed'); process.exitCode = 1; }
}

// الخيارات اللي بتتبعت لـ ffmpeg لازم تكون من اللي النسخة بتدعمه
{
  const f = require('../lib/ffmpeg');
  const caps = f.capabilities();
  const pacing = f.pacingArgsFor(caps).join(' ');
  console.log('  ok check: ffmpeg', caps.version, '| readrate', caps.readrate, '| burst', caps.initialBurst, '| pacing:', pacing);
  if (caps.readrate && !pacing.includes('-readrate')) { console.error('FAIL pacing ignores readrate'); process.exitCode = 1; }
  if (!caps.readrate && pacing !== '-re') { console.error('FAIL pacing should fall back to -re'); process.exitCode = 1; }
  if (!caps.initialBurst && pacing.includes('initial_burst')) { console.error('FAIL pacing asks for a missing option'); process.exitCode = 1; }
}

// مفيش تعريفين لنفس الدالة في القوالب — التعريف التاني بيغطي الأول بصمت
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'html.js'), 'utf8');
  const names = (src.match(/^function ([A-Za-z_$][\w$]*)\(/gm) || []).map((l) => l.replace(/^function /, '').replace(/\($/, ''));
  const dup = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
  console.log('  ok check: duplicate template functions ->', dup.length ? dup.join(', ') : 'none');
  if (dup.length) { console.error('FAIL duplicate function definitions: ' + dup.join(', ')); process.exitCode = 1; }
}

// يوتيوب قفل البث: البانل لازم يعرف ويوقف، ومش يعيد من نفسه
{
  const st = require('../lib/stream');
  const cases = { live: 'live', liveStarting: 'live', testing: 'live', ready: 'waiting', created: 'waiting', complete: 'ended', revoked: 'ended' };
  const bad = Object.keys(cases).filter((k) => st.ytLifeDecision(k) !== cases[k]);
  console.log('  ok check: youtube lifecycle ->', bad.length ? 'wrong for ' + bad.join(',') : 'all seven correct');
  if (bad.length) { console.error('FAIL youtube lifecycle mapping'); process.exitCode = 1; }
  const stepLive = st.ytWatchStep('live', 3);
  const stepWait = st.ytWatchStep('ready', 0);
  const stepStop = st.ytWatchStep('ready', 1);
  const stepEnded = st.ytWatchStep('complete', 0);
  console.log('  ok check: watch step ->', [stepLive.action, stepWait.action, stepStop.action, stepEnded.action].join(', '));
  if (stepLive.action !== 'continue') { console.error('FAIL a live broadcast should continue'); process.exitCode = 1; }
  if (stepWait.action !== 'wait' || stepStop.action !== 'stop-waiting') { console.error('FAIL waiting should stop after two checks'); process.exitCode = 1; }
  if (stepEnded.action !== 'stop-ended') { console.error('FAIL a finished broadcast should stop the run'); process.exitCode = 1; }
  const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'stream.js'), 'utf8');
  const stops = src.includes("fail('yt_ended'") && src.includes('يوتيوب أنهى البث');
  const defs = (src.match(/^function startYtWatch\(\) \{/gm) || []).length;
  const polls = src.includes('setTimeout(tick, POLL_MS)') && defs === 1;
  console.log('  ok check: one watcher definition ->', defs);
  if (defs !== 1) { console.error('FAIL there is more than one startYtWatch — the later one silently wins'); process.exitCode = 1; }
  console.log('  ok check: ended path ->', stops ? 'stops with a message' : 'MISSING', '| poll cadence ->', polls ? '60s' : 'MISSING');
  if (!stops) { console.error('FAIL a finished broadcast does not stop the run'); process.exitCode = 1; }
  if (!polls) { console.error('FAIL the broadcast is not polled on a cadence'); process.exitCode = 1; }
}

// فيسبوك لوحده: بنفصل عنوان البث، وبنعمل ونقفل البث بالتوكن
{
  const fb = require('../lib/facebook');
  const parts = fb.splitStreamUrl('rtmps://live-api-s.facebook.com:443/rtmp/FB-123-abc');
  console.log('  ok check: fb stream split ->', JSON.stringify(parts));
  if (!parts || parts.serverUrl !== 'rtmps://live-api-s.facebook.com:443/rtmp' || parts.key !== 'FB-123-abc') {
    console.error('FAIL facebook stream url split'); process.exitCode = 1;
  }
  process.env.FB_FAKE = '1';
  (async () => {
    const live = await fb.createLiveVideo('token', { title: 'ت' });
    const ended = await fb.endLiveVideo('token', live.id);
    console.log('  ok check: fb fake live ->', live.id, '| end ok ->', ended.ok);
    if (!live.id || !live.secureStreamUrl) { console.error('FAIL facebook fake live video'); process.exitCode = 1; }
    if (!ended.ok) { console.error('FAIL facebook fake end'); process.exitCode = 1; }
    delete process.env.FB_FAKE;
  })();
}

// فحص الكوكيز: بيصنّف رد يوتيوب نفسه، مش تاريخ الملف
{
  const y = require('../lib/ytsource');
  const good = y.classifyCookieCheck({ ok: true });
  const bot = y.classifyCookieCheck({ ok: false, stderr: 'ERROR: Sign in to confirm you are not a bot' });
  const dead = y.classifyCookieCheck({ ok: false, stderr: 'ERROR: cookies expired' });
  const odd = y.classifyCookieCheck({ ok: false, stderr: 'ERROR: something else entirely' });
  console.log('  ok check: cookie verdicts ->', [good.code, bot.code, dead.code, odd.code].join(', '));
  if (!good.ok || good.code !== 'ok') { console.error('FAIL a good cookie should read as ok'); process.exitCode = 1; }
  if (bot.ok || bot.code !== 'expired' || !bot.message.includes('جدد')) { console.error('FAIL the bot gate should read as expired with what to do'); process.exitCode = 1; }
  if (dead.ok || dead.code !== 'expired') { console.error('FAIL expired cookies should read as expired'); process.exitCode = 1; }
  if (odd.ok || odd.code !== 'unknown') { console.error('FAIL an unknown answer should not claim the cookies are fine'); process.exitCode = 1; }
}

// الخرج اللي بيقف يكتب: القرار والاستعادة
{
  const st = require('../lib/stream');
  const a = st.outputStallDecision({ bytes: 100, lastBytes: 100, lastBytesAt: 1000, now: 30000, threshold: 20000 });
  const b = st.outputStallDecision({ bytes: 200, lastBytes: 100, lastBytesAt: 1000, now: 30000, threshold: 20000 });
  const c = st.outputStallDecision({ bytes: 100, lastBytes: 100, lastBytesAt: 29000, now: 30000, threshold: 20000 });
  const d = st.outputStallDecision({ bytes: 0, lastBytes: 0, lastBytesAt: 0, now: 99999, threshold: 20000 });
  console.log('  ok check: output stall ->', a, b, c, d);
  if (a !== 'stalled') { console.error('FAIL frozen bytes are not detected'); process.exitCode = 1; }
  if (b !== 'progress') { console.error('FAIL growing bytes are not progress'); process.exitCode = 1; }
  if (c !== 'wait') { console.error('FAIL a recent write is not stalled'); process.exitCode = 1; }
  if (d !== 'ignore') { console.error('FAIL zero bytes should be ignored'); process.exitCode = 1; }
  const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'stream.js'), 'utf8');
  const wired = src.includes('function onOutputStall()') && src.includes('suppressExit') && src.includes('MAX_OUTPUT_RESTARTS');
  console.log('  ok check: restart wiring ->', wired);
  if (!wired) { console.error('FAIL the output stall does not restart or is unbounded'); process.exitCode = 1; }
}

// إعادة التشغيل: مفيش بث تلقائي، والمراقب بيوقف بدل ما يجري في الفراغ
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'stream.js'), 'utf8');
  const noAuto = src.includes("String(process.env.RESUME_ON_BOOT || '') !== '1'");
  const hardStop = src.includes('fail(\'yt_not_receiving\'');
  const realTarget = src.includes("const yt = targets.find((t) => t.platform === 'youtube');") && src.includes('throw new Error') && !src.includes("targets.find((t) => t.platform === 'youtube') || targets[0]");
  console.log('  ok check: resume off by default ->', noAuto, '| watchdog stops ->', hardStop, '| no silent target fallback ->', realTarget);
  if (!noAuto) { console.error('FAIL resume still starts a broadcast on boot'); process.exitCode = 1; }
  if (!hardStop) { console.error('FAIL the youtube watchdog does not stop the run'); process.exitCode = 1; }
  if (!realTarget) { console.error('FAIL full mode can still fall back to another target'); process.exitCode = 1; }
}

// نسخة ffmpeg واحدة: لازم launch تقتل اللي قبلها قبل ما تشغّل
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'stream.js'), 'utf8');
  const launchStart = src.indexOf('function launch(');
  const launch = src.slice(launchStart, src.indexOf('\nfunction ', launchStart + 10));
  console.log('  ok check: launch guard ->', launch.includes('proc.kill') ? 'kills the old one' : 'MISSING');
  if (!launch.includes('proc.kill')) { console.error('FAIL launch does not kill the previous ffmpeg'); process.exitCode = 1; }
}

// سطور يوتيوب في اللوج: لازم تفضل موجودة
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'stream.js'), 'utf8');
  const want = ['يوتيوب: البث اتعمل، حالته دلوقتي', 'يوتيوب: حوّلت البث لـ live', 'يوتيوب لسه مستني'];
  const missing = want.filter((w) => src.indexOf(w) === -1);
  console.log('  ok check: youtube log lines ->', missing.length ? 'missing ' + missing.join(' | ') : 'all present');
  if (missing.length) { console.error('FAIL youtube log lines'); process.exitCode = 1; }
}

// نتيجة الفحص زي ما الشاشة بتقراها — من غير سيرفر
{
  const yt = require('../lib/ytsource');
  const withAudio = yt.resultForUi({ ok: true, playback: { video: { codec: 'h264', height: 480 }, audio: { codec: 'aac', channels: 'stereo' }, seconds: 3.2 } });
  const silent = yt.resultForUi({ ok: true, playback: { video: { codec: 'h264', height: 480 }, audio: null, seconds: 3 } });
  const noPlayback = yt.resultForUi({ ok: true, format: { audio: true } });
  const failed = yt.resultForUi({ ok: false, code: 'no_audio_stream', error: 'x' });
  console.log('  ok check: with audio ->', withAudio.hasAudio, withAudio.hasVideo, withAudio.seconds);
  console.log('  ok check: silent     ->', silent.hasAudio, silent.hasVideo, !!silent.note);
  console.log('  ok check: no playback->', noPlayback.hasAudio, noPlayback.seconds);
  console.log('  ok check: failure    ->', failed.ok, failed.code);
  if (withAudio.hasAudio !== true || Math.round(withAudio.seconds) !== 3) { console.error('FAIL check reports sound'); process.exitCode = 1; }
  if (silent.hasAudio !== false || !silent.note) { console.error('FAIL check reports silence'); process.exitCode = 1; }
  if (noPlayback.hasAudio !== true || noPlayback.seconds !== null) { console.error('FAIL check fallback'); process.exitCode = 1; }
  if (failed.ok !== false || failed.code !== 'no_audio_stream') { console.error('FAIL check failure passthrough'); process.exitCode = 1; }
}

function ok(name, cond, extra) {
  results.push({ name, ok: !!cond, extra });
  if (!cond) console.error('FAIL ' + name + (extra ? ' — ' + extra : ''));
}

(async () => {
  try {
    await waitUp();

    const health = await req('/healthz');
    ok('healthz 200', health.status === 200);
    const healthJson = JSON.parse(health.text);
    ok('healthz carries the build sha', healthJson.commit === 'deadbee', JSON.stringify(healthJson));

    const version = await req('/version');
    const vj = JSON.parse(version.text);
    ok('version reports railway sha', vj.source === 'railway' && vj.short === 'deadbee', version.text);

    const login = await req('/login');
    ok('login page renders', login.status === 200 && login.text.includes('دخول'), String(login.status));

    const badLogin = await req('/login', form({ name: '', password: 'wrong' }));
    ok('wrong owner password is refused', badLogin.status === 401, String(badLogin.status));
    const setup = await req('/login', form({ name: '', password: 'panel-test-pass' }));
    ok('owner logs in with the panel password only', setup.status === 303 && !!cookie, setup.status + ' cookie=' + cookie);

    const home = await req('/');
    ok('home renders', home.status === 200, String(home.status));
    ok('home shows the build line', home.text.includes('deadbee'));
    ok('home shows a start button', /start|ابدأ|بدء/.test(home.text));

    for (const p of ['/overlay', '/settings', '/channels', '/stats', '/source', '/standby', '/schedule', '/log']) {
      const r = await req(p);
      ok('tab ' + p + ' renders', r.status === 200, String(r.status) + ' ' + (r.text || '').slice(0, 120));
    }

    const status = await req('/api/status');
    ok('api status 200', status.status === 200);
    const sj = JSON.parse(status.text);
    ok('api status has build + watchUrl keys', 'watchUrl' in sj && sj.build && sj.build.short === 'deadbee');

    const addSource = await req('/sources/add', form({ name: 'كنيسة', url: 'https://example.com/live.m3u8' }));
    ok('add source redirects', addSource.status === 303, String(addSource.status));
    // المصادر بقت في تابها؛ الرئيسية بقت لوحة تحكم
    const srcPage2 = await req('/source');
    ok('the added source appears on the source tab', srcPage2.text.includes('كنيسة'));

    const addDest = await req('/destinations/add', form({
      name: 'يوتيوب', platform: 'youtube', server_url: 'rtmps://a.rtmp.youtube.com:443/live2', key: 'abcd-1234-efgh-5678'
    }));
    ok('add destination redirects', addDest.status === 303, String(addDest.status));

    const backup = await req('/settings/backup.json');
    const bj = JSON.parse(backup.text);
    const dump = JSON.stringify(bj);
    ok('backup excludes stream keys', !dump.includes('abcd-1234-efgh-5678'), dump.slice(0, 200));
    ok('backup marks keys masked', bj.destinations && bj.destinations[0] && /••••/.test(bj.destinations[0].key || ''));
    ok('backup excludes google secret', !('googleClientSecret' in (bj.settings || {})));

    const startNoSource = await req('/start', form({ source_id: '', destination_id: '' }));
    ok('start without a source redirects with an error notice', startNoSource.status === 303 && /notice=/.test(startNoSource.location || ''), startNoSource.location);

    const bad = await req('/nope');
    ok('unknown route 404', bad.status === 404);

    const failed = results.filter((r) => !r.ok);
    console.log('\n' + (results.length - failed.length) + '/' + results.length + ' checks passed');
    if (failed.length) {
      console.error('server output:\n' + out.split('\n').slice(-25).join('\n'));
      process.exitCode = 1;
    }
  } catch (e) {
    console.error('ERROR ' + e.message);
    console.error(out.split('\n').slice(-30).join('\n'));
    process.exitCode = 1;
  } finally {
    try { child.kill('SIGKILL'); } catch { /* ignore */ }
  }
})();
