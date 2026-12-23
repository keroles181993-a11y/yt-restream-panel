'use strict';

// اختبار الحالة الحقيقية اللي حصلت ٢٢ ديسمبر: المصدر بيموت والخرج بيسكت خالص.
//
// ليه الاختبار ده موجود: الاختبارات القديمة كانت بتختبر «المصدر بيقول خلص» (ENDLIST
// أو ملف بينتهي). الحالة اللي كسرت اللوحة كانت مختلفة: ffmpeg سكت خالص، فكل المراقبة
// اللي كانت معلّقة على سطور progress سكتت معاه، واللوحة فضلت live ساعة كاملة.
// عشان كده الاختبار هنا ما بيشغّلش ffmpeg حقيقي ولا شبكة: بنحط ffmpeg مزيّف بيبعت
// progress لوقت معيّن وبعدها بيسكت، وحلّال يوتيوب مزيّف بيرد «مش لايف».
//
// التشغيل: node test/silence.test.js

const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'silence-'));
process.env.DATA_DIR = DIR;
// نافذة «الفلاج المعلّق» صغيرة عشان الاختبار ما يستناش دقيقة
process.env.STREAM_RESTART_STALE_MS = '400';

// ffmpeg مزيّف: بيجاوب على أسئلة النسخة، وبيطلع progress لثواني، وبعدها إما بيسكت
// خالص (العملية عايشة، مفيش أي خرج) أو بيخرج بكود ١ لو FAKE_EXIT_AFTER متظبط.
const FAKE_FFMPEG = path.join(DIR, 'ffmpeg-fake.sh');
fs.writeFileSync(FAKE_FFMPEG, [
  '#!/bin/sh',
  'if [ "$1" = "-version" ]; then echo "ffmpeg version 6.1-fake"; exit 0; fi',
  'if [ "$1" = "-hide_banner" ] && [ "$2" = "-h" ]; then printf -- "-readrate\\n-readrate_initial_burst\\n"; exit 0; fi',
  'i=0',
  'n=$(( ${FAKE_PROGRESS_SEC:-6} * 2 ))',
  'while [ "$i" -lt "$n" ]; do',
  '  i=$(( i + 1 ))',
  '  us=$(( i * 500000 ))',
  '  printf "frame=%s\\nfps=30\\nout_time_us=%s\\ntotal_size=N/A\\nspeed=1.00x\\nprogress=continue\\n" "$i" "$us"',
  '  sleep 0.5',
  'done',
  'if [ -n "$FAKE_EXIT_AFTER" ]; then exit 1; fi',
  '# سكوت: مفيش أي سطر من هنا ورايح',
  'sleep 600'
].join('\n') + '\n');
fs.chmodSync(FAKE_FFMPEG, 0o755);

process.env.FFMPEG_PATH = FAKE_FFMPEG;
process.env.FAKE_PROGRESS_SEC = '2';

const store = require('../lib/store');
const ytsource = require('../lib/ytsource');
const stream = require('../lib/stream');

const SOURCE_URL = 'https://www.youtube.com/watch?v=silencetest';
let passed = 0;
const failures = [];
function check(name, fn) {
  return Promise.resolve().then(fn)
    .then(() => { passed += 1; console.log('  ok   ' + name); })
    .catch((e) => { failures.push(name + ': ' + e.message); console.error('  FAIL ' + name + ' — ' + e.message); });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return true;
    await sleep(200);
  }
  return false;
}

// الحالة اللي بنحاكيها: المصدر لسه «لايف» عند الحلّال أو رد «مش لايف»
let sourceAlive = true;
ytsource.checkCookies = async () => ({ ok: true, message: 'اختبار' });
ytsource.resolve = async () => (sourceAlive
  ? { ok: true, url: 'http://127.0.0.1:9/stream.mp4', width: 1280, height: 720, formatId: 'fake' }
  : { ok: false, code: 'not_live', error: 'الفيديو مش مباشر' });

let destination = null;

function prepare(goneSec) {
  store.setSettings({
    videoTitle: 'اختبار السكوت',
    tickerMode: 'off',
    fallbackEnabled: false,
    reconnectMax: 3,
    reconnectIntervalSec: 2,
    sourceGoneSec: goneSec
  });
  if (!destination) {
    const created = store.addDestination({
      name: 'هدف اختبار',
      platform: 'youtube',
      serverUrl: 'rtmp://127.0.0.1:9/live',
      key: 'test-key-1234'
    });
    // addDestination بيرجع مختصر (id/name/platform) — بناخد الوجهة كاملة من المخزن
    destination = store.getDestination(created.id);
  }
  return destination;
}

function logLines() {
  return (stream.snapshot().log || []).map((l) => String(l));
}

function lastLineMatching(re) {
  const lines = logLines().filter((l) => re.test(l));
  return lines.length ? lines[lines.length - 1] : null;
}

async function startBroadcast() {
  await stream.start({
    source: { name: 'مصدر اختبار', url: SOURCE_URL, kind: 'live' },
    destination: destination,
    mode: 'direct'
  });
  return waitFor(() => stream.snapshot().status === 'live', 8000);
}

async function main() {
  console.log('اختبارات السكوت — ffmpeg مزيّف + حلّال مزيّف، مفيش شبكة');

  // ---------------------------------------------------------------- وحدات

  await check('الإعدادات الافتراضية: نبض ١٠ ثانية، سكوت ٣٠ ثانية، سؤال المصدر ٢٠ ثانية', () => {
    const d = stream.silenceDefaults();
    assert.strictEqual(d.heartbeatMs, 10000);
    assert.strictEqual(d.silenceMs, 30000);
    assert.strictEqual(d.askMs, 20000);
  });

  await check('قرار الوقوف بيقيس وقت الميديا مش حجم البايتات', () => {
    // الحجم في RTMP بيبقى N/A؛ التقدم بيتقاس بوقت الميديا
    assert.strictEqual(stream.outputSilenceDecision({ outTimeSec: 10, lastOutTimeSec: 10, lastAdvanceAt: 1000, now: 1000 + 31000, threshold: 20000 }), 'stalled');
    assert.strictEqual(stream.outputSilenceDecision({ outTimeSec: 10.5, lastOutTimeSec: 10, lastAdvanceAt: 1000, now: 2000, threshold: 20000 }), 'progress');
    assert.strictEqual(stream.outputSilenceDecision({ outTimeSec: 10, lastOutTimeSec: 10, lastAdvanceAt: 1000, now: 5000, threshold: 20000 }), 'wait');
    assert.strictEqual(stream.outputSilenceDecision({ outTimeSec: 0, lastOutTimeSec: 0, lastAdvanceAt: 0, now: 99999, threshold: 20000 }), 'ignore');
  });

  await check('باج ٢٢ ديسمبر: فلاج إعادة التشغيل متعرّف، ومايفضلش معلّق للأبد', async () => {
    // قبل الإصلاح: restartingOutput كان متغير غير معرّف، فكل نداء لـrestartRun
    // كان بيرمي ReferenceError (اتبلع في uncaughtException) من غير أي أثر في اللوج:
    // «البث سبق الساعة — بعيد التشغيل» اتكتبت مرتين ومحصلش أي restart.
    stream.beginRestart();
    assert.strictEqual(stream.restartInFlight(), true, 'الفلاج المفروض يبقى شغال بعد بدء إعادة تشغيل');
    await sleep(600);
    assert.strictEqual(stream.restartInFlight(), false, 'الفلاج المعلّق لازم يتفكّ لوحده');
    assert.ok(lastLineMatching(/إعادة التشغيل كانت معلّقة من غير تايمر/), 'لازم سطر إن الفلاج اتفكّ');
  });

  // ---------------------------------------------------------------- الحالة الحقيقية

  await check('مصدر يوتيوب بيموت والخرج بيسكت → اللوحة تقفل لوحدها في ~٣٠–٥٠ ثانية', async () => {
    prepare(180);
    sourceAlive = true;
    const t0 = Date.now();
    assert.ok(await startBroadcast(), 'البث المفروض يبقى live بعد ما الخرج يتقدم، الحالة: ' + stream.snapshot().status);

    // المصدر بيموت: الحلّال بقى يقول «مش لايف». الخرج نفسه سكت خلاص (ffmpeg المزيّف).
    sourceAlive = false;

    const closed = await waitFor(() => stream.snapshot().status === 'idle', 60000);
    const tookSec = Math.round((Date.now() - t0) / 1000);
    assert.ok(closed, 'اللوحة ما قفلتش خلال ٦٠ ثانية — الحالة: ' + stream.snapshot().status);

    const askLine = lastLineMatching(/الخرج وقف يتقدم \d+ ثانية — بسأل المصدر/);
    assert.ok(askLine, 'لازم يكون فيه سطر «بسأل المصدر»، آخر اللوج: ' + logLines().slice(-5).join(' | '));
    const silentSec = Number((/الخرج وقف يتقدم (\d+) ثانية/.exec(askLine) || [])[1]);
    assert.ok(silentSec >= 30 && silentSec <= 45, 'السؤال لازم يكون بعد ٣٠–٤٥ ثانية سكوت، طلع ' + silentSec);

    assert.ok(lastLineMatching(/المصدر خلص → بقفل البث والوجهات/), 'لازم سطر «المصدر خلص → بقفل»');
    assert.ok(tookSec <= 55, 'القفل المفروض يحصل خلال ~٥٠ ثانية، حصل بعد ' + tookSec + ' ثانية');
    const snap = stream.snapshot();
    assert.strictEqual(snap.status, 'idle');
    assert.ok((snap.legs || []).every((l) => l.status === 'stopped'), 'الوجهات لازم تبقى متوقفة');
  });

  await check('خروج ffmpeg المفاجئ → اللوحة تعيد المحاولة (باج suppressExit)', async () => {
    // قبل الإصلاح: suppressExit كان غير معرّف، فـonExit كان بيرمي ReferenceError
    // أول سطر، يعني مفيش إعادة محاولة ولا لوج ولا قفل — اللوحة تفضل live للأبد.
    process.env.FAKE_PROGRESS_SEC = '1';
    process.env.FAKE_EXIT_AFTER = '1';
    prepare(180);
    sourceAlive = true;
    await stream.start({
      source: { name: 'مصدر اختبار', url: SOURCE_URL, kind: 'live' },
      destination: destination,
      mode: 'direct'
    });
    const retried = await waitFor(() => !!lastLineMatching(/محاولة 1 من/), 20000);
    assert.ok(retried, 'المفروض يسجل انقطاع ويعيد التشغيل، آخر اللوج: ' + logLines().slice(-6).join(' | '));
    delete process.env.FAKE_EXIT_AFTER;
    process.env.FAKE_PROGRESS_SEC = '2';
    try { await stream.stop('نهاية الحالة'); } catch { /* ignore */ }
    assert.strictEqual(stream.snapshot().status, 'idle', 'بعد الوقف اللوحة لازم تبقى idle');
  });

  console.log('');
  if (failures.length) {
    console.error(failures.length + ' فشل، ' + passed + ' نجح');
    failures.forEach((f) => console.error(' - ' + f));
    process.exit(1);
  }
  console.log('كل الاختبارات نجحت: ' + passed);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
