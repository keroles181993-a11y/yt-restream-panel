'use strict';

// اختبارات نهاية المصدر وشارات الوجهات. مفيش شبكة ولا ffmpeg هنا:
// بنستبدل حلّال يوتيوب بدالة مزيفة، وبنشوف القرار بس.
// التشغيل: node test/source-end.test.js

const assert = require('node:assert');
const stream = require('../lib/stream');
const ytsource = require('../lib/ytsource');

let passed = 0;
const failures = [];
function check(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => { passed += 1; })
    .catch((e) => { failures.push(name + ': ' + e.message); });
}

const realResolve = ytsource.resolve;
function stubResolve(fn) { ytsource.resolve = fn; }

const YT = 'https://www.youtube.com/watch?v=au8t81S0tag';

async function main() {
  await check('حلّال بيرد إن البث لسه شغال = انقطاع مؤقت مش نهاية', async () => {
    stubResolve(async () => ({ ok: true, url: 'https://x/y.m3u8' }));
    assert.strictEqual(await stream.sourceGone(YT), false);
  });

  await check('حلّال بيرد «مش لايف» = المصدر خلص', async () => {
    stubResolve(async () => ({ ok: false, code: 'not_live', error: 'الفيديو مش مباشر' }));
    assert.strictEqual(await stream.sourceGone(YT), true);
  });

  await check('فشل شبكة أو كوكيز = انقطاع مؤقت', async () => {
    stubResolve(async () => ({ ok: false, code: 'cookies', error: 'محتاج تسجيل دخول' }));
    assert.strictEqual(await stream.sourceGone(YT), false);
  });

  await check('الحلّال نفسه بيرمي = انقطاع مؤقت', async () => {
    stubResolve(async () => { throw new Error('timeout'); });
    assert.strictEqual(await stream.sourceGone(YT), false);
  });

  await check('رابط مش يوتيوب/فيسبوك = منسألش أصلًا', async () => {
    let called = false;
    stubResolve(async () => { called = true; return { ok: false, code: 'not_live' }; });
    assert.strictEqual(await stream.sourceGone('https://cdn.example/live.m3u8'), false);
    assert.strictEqual(called, false);
  });

  await check('رابط فاضي = مش نهاية', async () => {
    assert.strictEqual(await stream.sourceGone(''), false);
  });

  await check('شارات الوجهات بترجع «متوقف» بعد الوقوف', () => {
    // بنبني الشارات من snapshot: مفيش بث شغال، فبنختبر الدالة مباشرة على نفس الشكل
    const legs = [
      { id: 'a', name: 'الدير', platform: 'youtube', status: 'live', error: null, since: null },
      { id: 'b', name: 'فيسبوك', platform: 'facebook', status: 'connecting', error: null, since: null },
      { id: 'c', name: 'احتياطي', platform: 'facebook', status: 'error', error: 'مرفوض', since: null }
    ];
    stream.markLegsStopped(legs);
    assert.deepStrictEqual(legs.map((l) => l.status), ['stopped', 'stopped', 'error']);
  });

  ytsource.resolve = realResolve;

  if (failures.length) {
    console.error('فشل ' + failures.length + ' اختبار:\n' + failures.join('\n'));
    process.exit(1);
  }
  console.log('source-end: ' + passed + ' اختبار نجح');
}

main();
