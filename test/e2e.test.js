'use strict';

// إثبات إن اللوحة الجديدة بتقرا حالة حقيقية: صاحب اللوحة بكلمة السر بس،
// الأعضاء بالاسم وكلمة السر، وكل تاب بيطلع بياناته هو، وملف الحالة ما اتغيّرش.
// التشغيل: node test/e2e.test.js

const assert = require('node:assert');
const { spawn, spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const PORT = 8500 + Math.floor(Math.random() * 300);
const BASE = 'http://127.0.0.1:' + PORT;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-e2e-'));
const shots = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-shots-'));
const OWNER = 'owner-test-pass-123';

// 1) حالة واقعية بنفس مخطط lib/store.js
const fx = spawnSync(process.execPath, [path.join(__dirname, 'fixture.js')], {
  env: Object.assign({}, process.env, { DATA_DIR: dataDir }),
  encoding: 'utf8'
});
if (fx.status !== 0) {
  console.error('fixture failed:\n' + fx.stdout + fx.stderr);
  process.exit(1);
}
console.log(fx.stdout.trim());

const statePath = path.join(dataDir, 'state.json');
const before = crypto.createHash('sha256').update(fs.readFileSync(statePath)).digest('hex');

// 2) تشغيل اللوحة على الحالة دي
const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
  env: Object.assign({}, process.env, {
    DATA_DIR: dataDir,
    PORT: String(PORT),
    SESSION_SECRET: 'e2e-secret',
    PANEL_PASSWORD: OWNER,
    YT_DLP_BIN: '/bin/false'
  }),
  stdio: ['ignore', 'pipe', 'pipe']
});
let out = '';
child.stdout.on('data', (d) => { out += d.toString(); });
child.stderr.on('data', (d) => { out += d.toString(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let cookie = '';
let results = 0;
let failed = 0;

function check(name, cond, extra) {
  results += 1;
  if (!cond) { failed += 1; console.error('FAIL ' + name + (extra ? ' — ' + extra : '')); }
}

async function req(p, options) {
  const opts = Object.assign({ redirect: 'manual' }, options || {});
  opts.headers = Object.assign({}, opts.headers || {});
  if (cookie) opts.headers.cookie = cookie;
  const r = await fetch(BASE + p, opts);
  const set = r.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  return { status: r.status, text: await r.text(), headers: r.headers, location: r.headers.get('location') };
}

function form(obj) {
  const b = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) b.set(k, String(v));
  return { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: b.toString() };
}

function shot(name, html) {
  const file = path.join(shots, name + '.html');
  // الأصول بتتحول لمسارات محلية عشان سكرين شوت من غير سيرفر
  const local = html
    .replace(/href="\/assets\//g, 'href="file://' + path.join(ROOT, 'public') + '/')
    .replace(/src="\/assets\//g, 'src="file://' + path.join(ROOT, 'public') + '/');
  fs.writeFileSync(file, local);
  const png = '/downloads/rebuild-' + name + '.png';
  const r = spawnSync('google-chrome', [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    '--virtual-time-budget=2500', '--window-size=1440,1400',
    '--screenshot=' + png, 'file://' + file
  ], { encoding: 'utf8', timeout: 60000 });
  const okPng = fs.existsSync(png) && fs.statSync(png).size > 5000;
  console.log('  screenshot ' + (okPng ? 'ok ' : 'FAILED ') + png + (okPng ? '' : ' ' + (r.stderr || '').slice(-200)));
  return okPng;
}

(async () => {
  try {
    for (let i = 0; i < 80; i += 1) {
      try { const r = await fetch(BASE + '/healthz'); if (r.ok) break; } catch { /* not yet */ }
      await sleep(100);
    }

    // 3) الدخول: صاحب اللوحة بكلمة السر بس
    const loginPage = await req('/login');
    check('login page has no first-run wording', !/أول مستخدم/.test(loginPage.text));
    check('login page offers owner password login', /صاحب اللوحة بيدخل بكلمة السر/.test(loginPage.text));

    const wrong = await req('/login', form({ name: '', password: 'nope' }));
    check('wrong owner password rejected', wrong.status === 401, String(wrong.status));

    const owner = await req('/login', form({ name: '', password: OWNER }));
    check('owner logs in with password only', owner.status === 303 && !!cookie, owner.status + ' ' + cookie);

    // 4) كل تاب ببياناته الحقيقية
    const tabs = [
      ['/', ['التسبحة'], 'status'],
      ['/source', ['التسبحة', 'gfNiK7D0TM8', 'كوكيز يوتيوب'], 'source'],
      ['/channels', ['الدير', 'فيسبوك'], 'destinations'],
      ['/overlay', ['اللوجو', 'الشريط'], 'overlay'],
      ['/standby', ['شاشة الانتظار'], 'standby'],
      ['/schedule', ['جدول', 'موعد البداية'], 'schedule'],
      ['/settings', ['الإعدادات'], 'settings'],
      ['/log', ['الحالة', 'السجل'], 'log']
    ];
    for (const [p, needles, name] of tabs) {
      const r = await req(p);
      check('tab ' + p + ' 200', r.status === 200, String(r.status));
      for (const n of needles) check('tab ' + p + ' shows «' + n + '»', r.text.includes(n));
      check('tab ' + p + ' has the build line', /بناء /.test(r.text));
      shot(name, r.text);
    }

    // 5) عضو بالاسم وكلمة السر
    cookie = '';
    const member = await req('/login', form({ name: 'مساعد', password: 'member123' }));
    check('member logs in with name + password', member.status === 303, String(member.status));

    // 6) ملف الحالة ما اتغيّرش
    const after = crypto.createHash('sha256').update(fs.readFileSync(statePath)).digest('hex');
    check('state.json unchanged by booting and browsing', before === after, before + ' vs ' + after);

    console.log('\n' + (results - failed) + '/' + results + ' checks passed');
    console.log('state sha256 ' + before);
    console.log('screenshots in /downloads/rebuild-*.png');
    if (failed) { console.error('server output:\n' + out.split('\n').slice(-20).join('\n')); process.exitCode = 1; }
  } catch (e) {
    console.error('ERROR ' + e.message);
    console.error(out.split('\n').slice(-25).join('\n'));
    process.exitCode = 1;
  } finally {
    try { child.kill('SIGKILL'); } catch { /* ignore */ }
  }
})();
