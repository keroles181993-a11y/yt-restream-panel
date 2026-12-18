'use strict';

// اختبارات باني أوامر ffmpeg. مفيش ffmpeg هنا: بنتأكد من شكل الأمر نفسه.
// التشغيل: node test/pipeline.test.js

const assert = require('node:assert');
const pipeline = require('../lib/pipeline');

let passed = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    passed += 1;
  } catch (e) {
    failures.push(name + ': ' + e.message);
  }
}

const one = [{ id: 'a', target: 'rtmps://a.rtmp.youtube.com:443/live2/key-1', key: 'key-1' }];
const two = one.concat([{ id: 'b', target: 'rtmps://live-api-s.facebook.com:443/rtmp/key-2', key: 'key-2' }]);

const muxed = { kind: 'muxed', url: 'https://cdn.example/live.m3u8', audioUrl: null };
const separate = { kind: 'separate', url: 'https://cdn.example/video.m4s', audioUrl: 'https://cdn.example/audio.m4s' };

const plan = {
  filter: '[0:v]scale=854:480:force_original_aspect_ratio=increase,crop=854:480,setsar=1,fps=30[base];[1:v]format=rgba[lg];[base][lg]overlay=x=19:y=19[b1];[b1]format=yuv420p[vout]',
  inputs: [{ path: '/data/logo.png' }]
};

const cases = [
  ['muxed, no plan, one destination', { source: muxed, plan: null, targets: one }],
  ['muxed, no plan, two destinations', { source: muxed, plan: null, targets: two }],
  ['muxed, with plan, one destination', { source: muxed, plan, targets: one }],
  ['muxed, with plan, two destinations', { source: muxed, plan, targets: two }],
  ['separate, no plan, one destination', { source: separate, plan: null, targets: one }],
  ['separate, no plan, two destinations', { source: separate, plan: null, targets: two }],
  ['separate, with plan, one destination', { source: separate, plan, targets: one }],
  ['separate, with plan, two destinations', { source: separate, plan, targets: two }]
];

function count(args, token) {
  return args.filter((a) => a === token).length;
}
function valueAfter(args, token) {
  const i = args.indexOf(token);
  return i < 0 ? null : args[i + 1];
}
function inputUrls(args) {
  const urls = [];
  args.forEach((a, i) => { if (a === '-i') urls.push(args[i + 1]); });
  return urls;
}

for (const [name, spec] of cases) {
  check(name + ' — builds without throwing', () => {
    assert.ok(pipeline.buildArgs(spec).length > 10);
  });

  check(name + ' — never copies', () => {
    const args = pipeline.buildArgs(spec);
    assert.strictEqual(valueAfter(args, '-c'), null, 'no bare -c');
    assert.ok(!args.includes('copy'), 'no copy');
  });

  check(name + ' — no -shortest', () => {
    assert.ok(!pipeline.buildArgs(spec).includes('-shortest'));
  });

  check(name + ' — always encodes h264 + aac stereo 44.1', () => {
    const args = pipeline.buildArgs(spec);
    assert.strictEqual(valueAfter(args, '-c:v'), 'libx264');
    assert.strictEqual(valueAfter(args, '-c:a'), 'aac');
    assert.strictEqual(valueAfter(args, '-ac'), '2');
    assert.strictEqual(valueAfter(args, '-ar'), '44100');
    assert.strictEqual(valueAfter(args, '-max_interleave_delta'), '0');
  });

  check(name + ' — inputs in the documented order', () => {
    const args = pipeline.buildArgs(spec);
    const urls = inputUrls(args);
    assert.strictEqual(urls[0], spec.source.url, 'video first');
    if (spec.plan) assert.strictEqual(urls[1], plan.inputs[0].path, 'overlay second');
    if (spec.source.kind === 'separate') {
      assert.strictEqual(urls[urls.length - 1], spec.source.audioUrl, 'audio last');
    }
    const expected = 1 + (spec.plan ? plan.inputs.length : 0) + (spec.source.kind === 'separate' ? 1 : 0);
    assert.strictEqual(urls.length, expected);
  });

  check(name + ' — audio mapped from the right input', () => {
    const args = pipeline.buildArgs(spec);
    const want = spec.source.kind === 'separate'
      ? (spec.plan ? '2:a:0?' : '1:a:0?')
      : '0:a:0?';
    assert.ok(args.includes(want), 'expected map ' + want + ' in ' + args.join(' '));
  });

  check(name + ' — aresample only for separate sources', () => {
    const args = pipeline.buildArgs(spec);
    const has = valueAfter(args, '-af');
    if (spec.source.kind === 'separate') assert.strictEqual(has, 'aresample=async=1:first_pts=0');
    else assert.strictEqual(has, null);
  });

  check(name + ' — 16:9 fill only when there is no plan', () => {
    const args = pipeline.buildArgs(spec);
    const vf = valueAfter(args, '-vf');
    if (spec.plan) {
      assert.strictEqual(vf, null, 'plan path uses filter_complex');
      assert.strictEqual(valueAfter(args, '-filter_complex'), plan.filter);
      assert.ok(args.includes('[vout]'));
    } else {
      assert.ok(/force_original_aspect_ratio=increase/.test(vf), 'fill filter');
      assert.ok(/crop=854:480/.test(vf), 'crop to 16:9');
      assert.ok(!/pad=/.test(vf), 'no padding');
    }
  });

  check(name + ' — destination fan-out', () => {
    const args = pipeline.buildArgs(spec);
    const f = valueAfter(args, '-f');
    if (spec.targets.length === 1) {
      assert.strictEqual(f, 'flv');
      assert.strictEqual(args[args.length - 1], spec.targets[0].target);
    } else {
      assert.strictEqual(f, 'tee');
      const spec2 = args[args.length - 1];
      const slaves = spec2.split('|');
      assert.strictEqual(slaves.length, spec.targets.length);
      for (const s of slaves) {
        assert.ok(s.startsWith('[f=fifo:fifo_format=flv:'), 'fifo per slave: ' + s);
        assert.ok(s.includes('drop_pkts_on_overflow=1'), 'never blocks on a slow leg');
        assert.ok(s.includes('onfail=ignore'));
      }
      assert.ok(slaves[0].endsWith(spec.targets[0].target));
      assert.ok(slaves[1].endsWith(spec.targets[1].target));
    }
  });

  check(name + ' — describeArgs hides stream keys', () => {
    const args = pipeline.buildArgs(spec);
    const line = pipeline.describeArgs(args, spec.targets);
    for (const t of spec.targets) assert.ok(!line.includes(t.key), 'key leaked');
    assert.ok(line.includes('********'));
  });
}

check('rejects an empty destination list', () => {
  assert.throws(() => pipeline.buildArgs({ source: muxed, plan: null, targets: [] }));
});

check('rejects a missing source', () => {
  assert.throws(() => pipeline.buildArgs({ source: null, plan: null, targets: one }));
});

check('separate without audioUrl is treated as muxed', () => {
  const args = pipeline.buildArgs({ source: { kind: 'separate', url: 'u', audioUrl: null }, plan: null, targets: one });
  assert.strictEqual(inputUrls(args).length, 1);
  assert.strictEqual(valueAfter(args, '-af'), null);
});

if (failures.length) {
  console.error('FAILED ' + failures.length + ' of ' + (passed + failures.length));
  for (const f of failures) console.error(' - ' + f);
  process.exit(1);
}

// الوجهة في الوضع الكامل: العنوان بيتكوّن من serverUrl + key لحظة البناء
{
  const stale = { id: 'd1', name: 'يوتيوب', platform: 'youtube', serverUrl: 'rtmp://new.example/live2', key: 'NEW-KEY', target: 'rtmp://old.example/live2/OLD-KEY' };
  const joined = pipeline.buildArgs({ source: { kind: 'url', url: 'https://example/x.m3u8' }, plan: null, targets: [stale] }).join(' ');
  check('the output uses serverUrl + key, not the stale target', () => {
    assert.ok(joined.includes('rtmp://new.example/live2/NEW-KEY'), joined.slice(-140));
  });
  check('the stale target never reaches ffmpeg', () => {
    assert.ok(!joined.includes('OLD-KEY'), joined.slice(-140));
  });
  const teeArgs = pipeline.buildArgs({ source: { kind: 'url', url: 'https://example/x.m3u8' }, plan: null, targets: [stale, { id: 'd2', name: 'فيسبوك', platform: 'facebook', serverUrl: 'rtmps://fb.example/live', key: 'FB-KEY', target: 'rtmps://fb.example/live/STALE' }] }).join(' ');
  check('the tee path composes both urls the same way', () => {
    assert.ok(teeArgs.includes('rtmp://new.example/live2/NEW-KEY'), teeArgs.slice(-200));
    assert.ok(teeArgs.includes('rtmps://fb.example/live/FB-KEY'), teeArgs.slice(-200));
    assert.ok(!teeArgs.includes('STALE'), teeArgs.slice(-200));
  });
}


// HLS مباشر: بداية من آخر القائمة ومعدل 1.0 من أول باكيت
{
  const hls = pipeline.inputArgs('https://manifest.googlevideo.com/api/manifest/hls_playlist/expire/1/a.m3u8?x=1').join(' ');
  check('hls input starts at the live edge', () => { assert.ok(hls.includes('-live_start_index -1'), hls); });
  check('hls input never asks for an option the binary lacks', () => {
    const f = require('../lib/ffmpeg');
    const caps = f.capabilities();
    if (caps.initialBurst) assert.ok(hls.includes('-readrate_initial_burst 0'), hls);
    else assert.ok(!hls.includes('readrate_initial_burst'), hls);
  });
  check('pacing is chosen from the binary itself', () => {
    const f = require('../lib/ffmpeg');
    assert.deepStrictEqual(f.pacingArgsFor({ readrate: true, initialBurst: true }), ['-readrate', '1', '-readrate_initial_burst', '0']);
    assert.deepStrictEqual(f.pacingArgsFor({ readrate: true, initialBurst: false }), ['-readrate', '1']);
    assert.deepStrictEqual(f.pacingArgsFor({ readrate: false }), ['-re']);
  });
  check('ffmpeg 5 style (no readrate) falls back to -re only', () => {
    const f = require('../lib/ffmpeg');
    const args = f.pacingArgsFor({ readrate: false, initialBurst: false });
    assert.ok(args.length === 1 && args[0] === '-re', args.join(' '));
  });
  const rtmp = pipeline.inputArgs('rtmp://a.example/live/key').join(' ');
  check('a non-hls input does not get hls options', () => { assert.ok(!rtmp.includes('live_start_index'), rtmp); });
  // مصدر شبكة بيوصل على دفعات: لازم طابور قراءة أكبر وفحص أطول، عشان مفيش وقفة كل شوية
  check('a live network source buffers its input', () => {
    for (const flag of ['-thread_queue_size 8192', '-probesize 10M', '-analyzeduration 10M', '-max_delay 2000000']) {
      assert.ok(hls.includes(flag), flag + ' missing from: ' + hls);
    }
  });
  check('the buffering caps added latency at two seconds', () => { assert.ok(hls.includes('-max_delay 2000000'), hls); });
  check('a recorded file gets no live buffering', () => { assert.ok(!file.includes('probesize') && !file.includes('max_delay'), file); });
  check('isHlsUrl knows a manifest when it sees one', () => {
    assert.ok(pipeline.isHlsUrl('https://x/y.m3u8?a=1'));
    assert.ok(pipeline.isHlsUrl('https://manifest.googlevideo.com/api/manifest/hls_playlist/x'));
    assert.ok(!pipeline.isHlsUrl('rtmp://a/b'));
    assert.ok(!pipeline.isHlsUrl('https://cdn/x.mp4'));
  });
}


// مصدر من غير صوت: لازم نخرج بمسار صوت صامت، وإلا يوتيوب/فيسبوك بيقفلوا البث
{
  const silent = pipeline.buildArgs({ source: { kind: 'file', url: '/tmp/x.mp4', silentAudio: true }, plan: null, targets: [{ id: 't', serverUrl: 'rtmp://h/live', key: 'k' }] }).join(' ');
  const normal = pipeline.buildArgs({ source: { kind: 'file', url: '/tmp/x.mp4' }, plan: null, targets: [{ id: 't', serverUrl: 'rtmp://h/live', key: 'k' }] }).join(' ');
  check('a source with no audio gets a silent track', () => {
    assert.ok(silent.includes('anullsrc'), silent.slice(0, 260));
    assert.ok(/-map \d+:a:0( |$)/.test(silent), silent.slice(-260));
  });
  check('a silent recorded source still ends with the file', () => {
    assert.ok(silent.includes('-shortest'), silent.slice(-200));
  });
  check('a normal source is untouched', () => {
    assert.ok(!normal.includes('anullsrc'), normal.slice(0, 200));
    assert.ok(!normal.includes('-shortest'), normal.slice(-200));
  });
}

console.log('OK ' + passed + ' checks passed');
