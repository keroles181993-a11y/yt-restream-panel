'use strict';

// اختبار شاشة العرض الأول: الخلفية = الصورة المصغرة، وفوقها اللوجو المتحرك والنص،
// والخروج على نفس وجهات البث. التشغيل: node test/preshow.test.js

const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'preshow-'));
process.env.DATA_DIR = dataDir;

const store = require('../lib/store');
const stream = require('../lib/stream');
const overlay = require('../lib/overlay');

const targets = [{ id: 'a', name: 'الدير', platform: 'youtube', target: 'rtmps://a.rtmp.youtube.com:443/live2/key-1', key: 'key-1', serverUrl: 'rtmps://a.rtmp.youtube.com:443/live2', key2: null }];

let passed = 0;
const failures = [];
function check(name, fn) {
  try { fn(); passed += 1; } catch (e) { failures.push(name + ': ' + e.message); }
}

const textPng = path.join(__dirname, '..', 'public', 'preshow-text.png');

check('صورة النص موجودة في المستودع', () => {
  assert.ok(fs.existsSync(textPng), 'public/preshow-text.png مش موجود');
});

check('بالنص واللوجو المتحرك على الوجهة', () => {
  const args = stream.preshowArgs([{ target: 'rtmps://x/y', key: 'y' }]);
  assert.ok(args.includes(textPng), 'نص «البث هيبدأ بعد قليل» مش في الأمر');
  assert.ok(args.includes('-stream_loop'), 'اللوجو المتحرك لازم يتكرر');
  assert.ok(args.join(' ').includes('rtmps://x/y'), 'الخرج مش على وجهة البث');
  assert.ok(args.join(' ').includes('drawbox'), 'شريط النص مش موجود');
});

check('الخلفية هي الصورة المصغرة لما تكون محفوظة', () => {
  const thumb = path.join(dataDir, 'thumbs');
  fs.mkdirSync(thumb, { recursive: true });
  const file = path.join(thumb, 'thumb.jpg');
  fs.copyFileSync(path.join(__dirname, '..', 'public', 'emblem.webp'), file);
  store.setSettings({ videoThumb: 'thumb.jpg', videoThumbType: 'image/jpeg' });
  const args = stream.preshowArgs([{ target: 'rtmps://x/y', key: 'y' }]);
  assert.ok(args.includes(file), 'الصورة المصغرة مش خلفية العرض الأول');
});

check('من غير صورة مصغرة: بترجع للخلفية الافتراضية من غير ما تقع', () => {
  store.setSettings({ videoThumb: '', videoThumbType: '' });
  const args = stream.preshowArgs([{ target: 'rtmps://x/y', key: 'y' }]);
  assert.ok(args.includes(overlay.DEFAULT_LOGO), 'لازم خلفية بديلة');
});

if (failures.length) {
  console.error('فشل ' + failures.length + ' اختبار:\n' + failures.join('\n'));
  process.exit(1);
}
console.log('preshow: ' + passed + ' اختبار نجح');
