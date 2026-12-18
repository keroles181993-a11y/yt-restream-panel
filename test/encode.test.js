'use strict';

// تشغيل حقيقي لـffmpeg بالأوامر اللي بيبنيها lib/pipeline.js.
// بيتأكد إن كل شكل من الأشكال الأربعة بيطلع صورة 854×480 + صوت aac ستيريو.
// التشغيل: node test/encode.test.js
//
// ملاحظة: في الاختبار بس بنشيل -re (عشان يخلص بسرعة) وبنسمح بـfile في
// protocol_whitelist (عشان المدخلات ملفات محلية). الاتنين مش بيغيّروا شكل الأمر
// اللي بيروح للسيرفر.

const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const pipeline = require('../lib/pipeline');
const overlay = require('../lib/overlay');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pipeline-test-'));
const video = path.join(tmp, 'square-720.mp4');      // مدمج: صورة + صوت
const videoOnly = path.join(tmp, 'video-only.mp4');  // صورة بس (للمسار المنفصل)
const audio = path.join(tmp, 'audio.m4a');

function ff(args, label) {
  const r = spawnSync('ffmpeg', args, { encoding: 'utf8', maxBuffer: 1e8 });
  if (r.status !== 0) {
    throw new Error(label + ' failed (' + r.status + '): ' + (r.stderr || '').split('\n').slice(-6).join(' | '));
  }
  return r;
}

function probe(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,channels,sample_rate', '-show_entries', 'format=duration', '-of', 'json', file], { encoding: 'utf8' });
  const j = JSON.parse(r.stdout || '{}');
  const streams = j.streams || [];
  const v = streams.find((s) => s.codec_type === 'video');
  const a = streams.find((s) => s.codec_type === 'audio');
  return {
    width: v && v.width,
    height: v && v.height,
    hasVideo: !!v,
    hasAudio: !!a,
    channels: a && a.channels,
    sampleRate: a && Number(a.sample_rate),
    duration: j.format ? Number(j.format.duration) : null
  };
}

// مصدر مربع 720×720 فيه صورة 16:9 وسط إطار أسود — نفس شكل مصدر الكنيسة.
console.log('building fixtures in ' + tmp);
ff(['-v', 'error', '-y',
  '-f', 'lavfi', '-i', 'color=c=black:s=720x720:r=30:d=6',
  '-f', 'lavfi', '-i', 'testsrc2=s=720x405:r=30:d=6',
  '-filter_complex', '[0:v][1:v]overlay=0:157:format=auto[v]',
  '-map', '[v]', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-an', videoOnly], 'fixture video');
ff(['-v', 'error', '-y', '-i', videoOnly, '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100:duration=6',
  '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-shortest', video], 'fixture muxed');
ff(['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100:duration=6',
  '-c:a', 'aac', '-b:a', '128k', audio], 'fixture audio');

const plan = overlay.prepare({ logoPosition: 'left', logoSize: 'medium', tickerMode: 'off' }, []);
assert.ok(plan && plan.filter, 'overlay plan should build');
assert.ok(/force_original_aspect_ratio=increase/.test(plan.filter), 'plan must fill the frame, not pad');
assert.ok(!/pad=/.test(plan.filter.split(';')[0]), 'plan base must not pad');

const one = [{ id: 'a', target: 'rtmp://127.0.0.1:1/live/key-1', key: 'key-1' }];
const two = one.concat([{ id: 'b', target: 'rtmp://127.0.0.1:1/live/key-2', key: 'key-2' }]);

const cases = [
  ['muxed, no plan', { source: { kind: 'muxed', url: video, audioUrl: null }, plan: null, targets: one }],
  ['muxed, with plan', { source: { kind: 'muxed', url: video, audioUrl: null }, plan, targets: one }],
  ['separate, no plan', { source: { kind: 'separate', url: videoOnly, audioUrl: audio }, plan: null, targets: one }],
  ['separate, with plan', { source: { kind: 'separate', url: videoOnly, audioUrl: audio }, plan, targets: one }]
];

let n = 0;
for (const [name, spec] of cases) {
  n += 1;
  const out = path.join(tmp, 'out-' + n + '.flv');
  let args = pipeline.buildArgs(spec);
  args = args.filter((a) => a !== '-re');
  args = args.map((a) => (a === 'http,https,tcp,tls,rtmp,rtmps,rtsp,srt,udp,rtp' ? 'file' : a));
  // في الاختبار بس: حد زمني للخرج، لأن مدخل اللوجو بيلف للأبد ومفيش -shortest.
  args.splice(args.lastIndexOf('-f'), 0, '-t', '6');
  const last = args.length - 1;
  // وجهة واحدة = flv لملف محلي
  args[last] = out;
  console.log('\n=== ' + name);
  console.log('    ' + pipeline.describeArgs(args, spec.targets).slice(0, 240) + ' …');
  ff(args, name);
  const p = probe(out);
  console.log('    out: ' + p.width + 'x' + p.height + ' video=' + p.hasVideo + ' audio=' + p.hasAudio +
    ' ' + p.channels + 'ch/' + p.sampleRate + 'Hz dur=' + (p.duration || 0).toFixed(2) + 's');
  assert.ok(p.hasVideo, name + ': no video');
  assert.strictEqual(p.width, 854, name + ': width');
  assert.strictEqual(p.height, 480, name + ': height');
  assert.ok(p.hasAudio, name + ': no audio');
  assert.strictEqual(p.channels, 2, name + ': stereo');
  assert.strictEqual(p.sampleRate, 44100, name + ': 44.1k');
  assert.ok(p.duration > 5 && p.duration < 8, name + ': duration ' + p.duration);
}

// الوجهة المتعددة: tee بيفشل على rtmp مش موجود، بس المهم إن الأمر نفسه يتبني
// صح وإن أول وجهة ماتتأثرش. بنجرّب tee على ملفين محليين.
const teeArgs = pipeline.buildArgs({ source: { kind: 'muxed', url: video, audioUrl: null }, plan: null, targets: two });
const teeSpec = teeArgs[teeArgs.length - 1];
assert.ok(teeSpec.includes('|') && teeSpec.split('|').length === 2, 'two slaves');
const localTee = teeSpec.split('|').map((s, i) => s.replace(/rtmp:\/\/[^|]*$/, path.join(tmp, 'tee-' + i + '.flv'))).join('|');
const args2 = teeArgs.slice(0, -1).filter((a) => a !== '-re').map((a) => (a === 'http,https,tcp,tls,rtmp,rtmps,rtsp,srt,udp,rtp' ? 'file' : a));
args2.splice(args2.lastIndexOf('-f'), 0, '-t', '6');
args2.push(localTee);
console.log('\n=== tee to two destinations');
ff(args2, 'tee two destinations');
for (let i = 0; i < 2; i += 1) {
  const p = probe(path.join(tmp, 'tee-' + i + '.flv'));
  console.log('    slave ' + i + ': ' + p.width + 'x' + p.height + ' audio=' + p.hasAudio);
  assert.ok(p.hasVideo && p.hasAudio && p.width === 854, 'slave ' + i + ' incomplete');
}

console.log('\nOK all encode cases produced 854x480 video + stereo aac');
console.log('artifacts left in ' + tmp);
