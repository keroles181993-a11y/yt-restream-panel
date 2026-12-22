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

  // ---- HLS: نهاية حقيقية مقابل انقطاع مؤقت (سيرفر محلي على 127.0.0.1)
  const http = require('node:http');
  const sourceend = require('../lib/sourceend');
  const server = http.createServer((req, res) => {
    const url = String(req.url || '');
    if (url.startsWith('/live.m3u8')) {
      res.writeHead(200, { 'content-type': 'application/vnd.apple.mpegurl' });
      return res.end('#EXTM3U\n#EXT-X-TARGETDURATION:4\n#EXTINF:4,\nseg1.ts\n');
    }
    if (url.startsWith('/end.m3u8')) {
      res.writeHead(200, { 'content-type': 'application/vnd.apple.mpegurl' });
      return res.end('#EXTM3U\n#EXTINF:4,\nseg1.ts\n#EXT-X-ENDLIST\n');
    }
    if (url.startsWith('/404.m3u8')) { res.writeHead(404); return res.end('gone'); }
    if (url.startsWith('/410.m3u8')) { res.writeHead(410); return res.end('gone'); }
    if (url.startsWith('/500.m3u8')) { res.writeHead(500); return res.end('boom'); }
    if (url.startsWith('/403.m3u8')) { res.writeHead(403); return res.end('no'); }
    if (url.startsWith('/slow.m3u8')) { return; } // مفيش رد خالص
    res.writeHead(404); return res.end('');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;

  await check('HLS شغال (مفيش ENDLIST) = مش نهاية', async () => {
    const r = await sourceend.checkHls(base + '/live.m3u8');
    assert.strictEqual(r.ended, false);
  });

  await check('HLS فيه ENDLIST = المصدر خلص', async () => {
    const r = await sourceend.checkHls(base + '/end.m3u8');
    assert.deepStrictEqual([r.ended, r.reason], [true, 'endlist']);
  });

  await check('HLS رجّع 404 = خلص', async () => {
    const r = await sourceend.checkHls(base + '/404.m3u8');
    assert.strictEqual(r.ended, true);
  });

  await check('HLS رجّع 410 = خلص', async () => {
    const r = await sourceend.checkHls(base + '/410.m3u8');
    assert.strictEqual(r.ended, true);
  });

  await check('HLS رجّع 500 = انقطاع مؤقت', async () => {
    const r = await sourceend.checkHls(base + '/500.m3u8');
    assert.strictEqual(r.ended, false);
  });

  await check('HLS رجّع 403 = انقطاع مؤقت', async () => {
    const r = await sourceend.checkHls(base + '/403.m3u8');
    assert.strictEqual(r.ended, false);
  });

  await check('HLS مش بيرد (مهلة) = انقطاع مؤقت', async () => {
    const r = await sourceend.checkHls(base + '/slow.m3u8', { timeoutMs: 300 });
    assert.strictEqual(r.ended, false);
  });

  await check('sourceGone بيستخدم فحص HLS لروابط m3u8', async () => {
    stubResolve(async () => { throw new Error('مش المفروض يتنادى ليوتيوب'); });
    assert.strictEqual(await stream.sourceGone(base + '/end.m3u8'), true);
    assert.strictEqual(await stream.sourceGone(base + '/live.m3u8'), false);
  });

  await new Promise((r) => server.close(r));

  await check('ملف مسجل: الخطة بتقفل مع آخر إطار في الفيديو', () => {
    const overlay = require('../lib/overlay');
    const settings = { logoPosition: 'left', logoSize: 'large', tickerMode: 'off', bannerMode: 'off' };
    const filePlan = overlay.prepare(settings, [], { endWithSource: true });
    assert.ok(filePlan.filter.includes('shortest=1'), 'الملف المسجل لازم يقفل مع آخر إطار');
    const livePlan = overlay.prepare(settings, []);
    assert.ok(!livePlan.filter.includes('shortest=1'), 'البث المباشر ما يتقفلش لوحده');
    const banner = overlay.prepare(Object.assign({}, settings, { logoPosition: 'off', bannerMode: 'on' }), [], { endWithSource: true });
    assert.ok(banner.filter.includes('shortest=1'), 'البانر كمان لازم يقفل مع المصدر');
  });

  await check('مهلة غياب المصدر: الافتراضي ٣ دقايق وبتتقري من الإعدادات', () => {
    assert.strictEqual(stream.goneTimeoutSec({}), 180);
    assert.strictEqual(stream.goneTimeoutSec({ sourceGoneSec: 90 }), 90);
    assert.strictEqual(stream.goneTimeoutSec({ sourceGoneSec: 5 }), 30);      // أقل حد
    assert.strictEqual(stream.goneTimeoutSec({ sourceGoneSec: 99999 }), 1800); // أعلى حد
  });

  await check('مهلة الغياب بتقرر بعد كام', () => {
    const t0 = 1_000_000;
    assert.strictEqual(stream.goneTooLong(0, t0, 180), false);
    assert.strictEqual(stream.goneTooLong(t0, t0 + 179_000, 180), false);
    assert.strictEqual(stream.goneTooLong(t0, t0 + 180_000, 180), true);
  });

  ytsource.resolve = realResolve;

  if (failures.length) {
    console.error('فشل ' + failures.length + ' اختبار:\n' + failures.join('\n'));
    process.exit(1);
  }
  console.log('source-end: ' + passed + ' اختبار نجح');
}

main();
