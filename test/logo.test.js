'use strict';

// اختبارات اللوجو المتحرك: الخطة (فلتر + مدخلات) وأمر ffmpeg نفسه.
// التشغيل: node test/logo.test.js

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const overlay = require('../lib/overlay');
const pipeline = require('../lib/pipeline');

let passed = 0;
const failures = [];
function check(name, fn) {
  try { fn(); passed += 1; } catch (e) { failures.push(name + ': ' + e.message); }
}

const ANIM = path.join(__dirname, '..', 'public', 'logo-anim.webm');
const base = { logoPosition: 'left', logoSize: 'large', tickerMode: 'off', bannerMode: 'off' };
const targets = [{ id: 'a', target: 'rtmps://a.rtmp.youtube.com:443/live2/key-1', key: 'key-1' }];
const source = { kind: 'muxed', url: 'https://cdn.example/live.m3u8', audioUrl: null };

check('النسخة المتحركة موجودة في المستودع', () => {
  assert.ok(fs.existsSync(ANIM), 'public/logo-anim.webm مش موجود');
  assert.ok(fs.statSync(ANIM).size > 1000, 'الملف فاضي');
});

check('ffmpeg بيقرا النسخة المتحركة بقناة الألفا', () => {
  assert.strictEqual(overlay.videoLogoOk(ANIM), true);
});

check('من غير لوجو مرفوع: بستخدم المتحرك', () => {
  assert.strictEqual(overlay.logoPathFor(base), ANIM);
  assert.strictEqual(overlay.isVideoLogo(ANIM), true);
});

check('لوجو مرفوع (صورة) بيكسب على المتحرك', () => {
  const dir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  const prev = process.env.DATA_DIR;
  process.env.DATA_DIR = fs.mkdtempSync('/tmp/logo-test-');
  try {
    fs.copyFileSync(path.join(__dirname, '..', 'public', 'logo-mark.png'), path.join(process.env.DATA_DIR, 'my.png'));
    const p = overlay.logoPathFor({ logoFile: 'my.png' });
    assert.strictEqual(p, path.join(process.env.DATA_DIR, 'my.png'));
    assert.strictEqual(overlay.isVideoLogo(p), false);
  } finally {
    if (prev === undefined) delete process.env.DATA_DIR; else process.env.DATA_DIR = prev;
    void dir;
  }
});

check('الخطة فيها مدخل فيديو ومعدل إطارات ثابت', () => {
  const plan = overlay.prepare(base, []);
  assert.strictEqual(plan.inputs[0].kind, 'video');
  assert.ok(plan.filter.includes('fps=30,format=rgba,scale=160:-1,setsar=1'), plan.filter);
  assert.ok(plan.describe.includes('متحرك'), plan.describe);
});

check('أمر ffmpeg بيكرر الفيديو ويستخدم مفكك VP9', () => {
  const plan = overlay.prepare(base, []);
  const args = pipeline.buildArgs({ source, plan, targets, progress: false });
  const i = args.indexOf(ANIM);
  assert.ok(i > 0, 'مدخل اللوجو مش في الأمر');
  assert.deepStrictEqual(args.slice(i - 5, i), ['-c:v', 'libvpx-vp9', '-stream_loop', '-1', '-i']);
});

check('الصورة الثابتة لسه بتشتغل بنفس الطريقة القديمة', () => {
  const dir = fs.mkdtempSync('/tmp/logo-test-');
  const prev = process.env.DATA_DIR;
  process.env.DATA_DIR = dir;
  try {
    fs.copyFileSync(path.join(__dirname, '..', 'public', 'logo-mark.png'), path.join(dir, 's.png'));
    const plan = overlay.prepare(Object.assign({}, base, { logoFile: 's.png' }), []);
    assert.strictEqual(plan.inputs[0].kind, 'image');
    assert.ok(plan.filter.includes('[1:v]format=rgba,scale=160:-1,split=2[lg][lgs]'), plan.filter);
    assert.ok(!plan.describe.includes('متحرك'), plan.describe);
    const args = pipeline.buildArgs({ source, plan, targets, progress: false });
    const i = args.indexOf(path.join(dir, 's.png'));
    assert.deepStrictEqual(args.slice(i - 5, i), ['-loop', '1', '-framerate', '30', '-i']);
    assert.ok(!args.includes('-stream_loop'), 'الصورة مش محتاجة -stream_loop');
  } finally {
    if (prev === undefined) delete process.env.DATA_DIR; else process.env.DATA_DIR = prev;
  }
});

if (failures.length) {
  console.error('فشل ' + failures.length + ' اختبار:\n' + failures.join('\n'));
  process.exit(1);
}
console.log('logo: ' + passed + ' اختبار نجح');
