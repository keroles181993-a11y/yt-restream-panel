'use strict';

// الحالة اللي السكوت فيها مش معناه إن المصدر خلص: الحلّال بيرد «لسه لايف» أو بيفشل
// (403/شبكة/كوكيز). المفروض اللوحة ما تقفلش قبل sourceGoneSec، وبعدها تقفل.
//
// النبض والسكوت هنا مضغوطين (٣ ثواني) عشان الاختبار يخلص بسرعة؛ القيم الحقيقية
// (١٠ ثانية نبض، ٣٠ ثانية سكوت) متأكدين منها في test/silence.test.js.
//
// التشغيل: node test/silence-stilllive.test.js

const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'stilllive-'));
process.env.DATA_DIR = DIR;
process.env.STREAM_SILENCE_MS = '3000';
process.env.STREAM_HEARTBEAT_MS = '500';

const FAKE_FFMPEG = path.join(DIR, 'ffmpeg-fake.sh');
fs.writeFileSync(FAKE_FFMPEG, [
  '#!/bin/sh',
  'if [ "$1" = "-version" ]; then echo "ffmpeg version 6.1-fake"; exit 0; fi',
  'if [ "$1" = "-hide_banner" ] && [ "$2" = "-h" ]; then printf -- "-readrate\\n-readrate_initial_burst\\n"; exit 0; fi',
  'i=0',
  'n=$(( ${FAKE_PROGRESS_SEC:-2} * 2 ))',
  'while [ "$i" -lt "$n" ]; do',
  '  i=$(( i + 1 ))',
  '  us=$(( i * 500000 ))',
  '  printf "frame=%s\\nfps=30\\nout_time_us=%s\\ntotal_size=N/A\\nspeed=1.00x\\nprogress=continue\\n" "$i" "$us"',
  '  sleep 0.5',
  'done',
  'sleep 600'
].join('\n') + '\n');
fs.chmodSync(FAKE_FFMPEG, 0o755);
process.env.FFMPEG_PATH = FAKE_FFMPEG;
process.env.FAKE_PROGRESS_SEC = '2';

const store = require('../lib/store');
const ytsource = require('../lib/ytsource');
const stream = require('../lib/stream');

const SOURCE_URL = 'https://www.youtube.com/watch?v=stilllivetest';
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
  while (Date.now() < end) { if (fn()) return true; await sleep(200); }
  return false;
}

let answer = 'live';   // live | error
ytsource.checkCookies = async () => ({ ok: true, message: 'اختبار' });
ytsource.resolve = async () => {
  if (answer === 'error') throw new Error('403 من يوتيوب');
  return { ok: true, url: 'http://127.0.0.1:9/stream.mp4', width: 1280, height: 720, formatId: 'fake' };
};

let destination = null;
function prepare() {
  store.setSettings({
    videoTitle: 'اختبار لسه لايف',
    tickerMode: 'off',
    fallbackEnabled: false,
    reconnectMax: 3,
    reconnectIntervalSec: 2,
    sourceGoneSec: 30
  });
  if (!destination) {
    const created = store.addDestination({
      name: 'هدف اختبار',
      platform: 'youtube',
      serverUrl: 'rtmp://127.0.0.1:9/live',
      key: 'test-key-1234'
    });
    destination = store.getDestination(created.id);
  }
}

function logLines() { return (stream.snapshot().log || []).map((l) => String(l)); }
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

async function scenario(kind) {
  prepare();
  answer = 'live';           // البداية لازم تنجح: المصدر بيتقرا عادي
  const t0 = Date.now();
  assert.ok(await startBroadcast(), 'البث المفروض يبقى live');
  answer = kind;             // بعد كده: إما «لسه لايف» أو خطأ 403

  // بعد ٢٥ ثانية: السكوت عدّى، اتسأل المصدر، والرد مش «خلص» — المفروض لسه شغال
  await sleep(25000);
  assert.strictEqual(stream.snapshot().status, 'live', 'ماينفعش تقفل قبل sourceGoneSec');
  const expect = kind === 'live'
    ? /المصدر لسه لايف → استمرار/
    : /مش قادر أتأكد من المصدر → استمرار/;
  assert.ok(lastLineMatching(expect), 'لازم سطر الاستمرار المناسب، آخر اللوج: ' + logLines().slice(-5).join(' | '));

  const closed = await waitFor(() => stream.snapshot().status === 'idle', 30000);
  const tookSec = Math.round((Date.now() - t0) / 1000);
  assert.ok(closed, 'المفروض تقفل بعد sourceGoneSec — الحالة: ' + stream.snapshot().status);
  assert.ok(lastLineMatching(/المصدر بقاله \d+ ثانية مش بيبعت حاجة — بقفل البث/), 'لازم سطر القفل بعد المهلة');
  assert.ok(tookSec >= 28 && tookSec <= 50, 'القفل المفروض يكون بعد ~٣٠ ثانية من السكوت، حصل ' + tookSec);
}

async function main() {
  console.log('اختبارات السكوت مع مصدر «لسه لايف» أو بيرد بخطأ');

  await check('الحلّال بيقول «لسه لايف» → ما تقفلش قبل sourceGoneSec، وبعدها تقفل', () => scenario('live'));
  await check('الحلّال بيرد بخطأ (403/شبكة) → نفس السلوك: استمرار وبعدها قفل', () => scenario('error'));

  try { await stream.stop('نهاية الاختبار'); } catch { /* ignore */ }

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
