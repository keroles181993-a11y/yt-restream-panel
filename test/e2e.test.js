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
    YT_DLP_BIN: '/bin/false',
    GOOGLE_FAKE: path.join(dataDir, 'google-calls.jsonl')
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

async function req(p, options, retried) {
  const opts = Object.assign({ redirect: 'manual' }, options || {});
  opts.headers = Object.assign({}, opts.headers || {});
  if (cookie) opts.headers.cookie = cookie;
  let r;
  try {
    r = await fetch(BASE + p, opts);
  } catch (e) {
    if (!retried) { await sleep(300); return req(p, options, true); }
    throw e;
  }
  const set = r.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  return { status: r.status, text: await r.text(), headers: r.headers, location: r.headers.get('location') };
}

function form(obj) {
  const b = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) b.set(k, String(v));
  return { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: b.toString() };
}

let previewData = '';
async function loadPreview() {
  try {
    const r = await fetch(BASE + '/overlay/preview.png', { headers: cookie ? { cookie } : {} });
    if (!r.ok) return;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 1000) previewData = 'data:image/png;base64,' + buf.toString('base64');
  } catch { /* ignore */ }
}

function shot(name, html) {
  const file = path.join(shots, name + '.html');
  // الأصول بتتحول لمسارات محلية عشان سكرين شوت من غير سيرفر
  const local = html
    .replace(/href="\/assets\//g, 'href="file://' + path.join(ROOT, 'public') + '/')
    .replace(/src="\/assets\//g, 'src="file://' + path.join(ROOT, 'public') + '/')
    .replace(/src="\/overlay\/preview\.png[^"]*"/g, previewData ? 'src="' + previewData + '"' : 'src=""');
  fs.writeFileSync(file, local);
  let allOk = true;
  for (const [suffix, size] of [['', '1440,1400'], ['-phone', '390,1200']]) {
    const png = '/downloads/rebuild-' + name + suffix + '.png';
    const r = spawnSync('google-chrome', [
      '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
      '--virtual-time-budget=2500', '--window-size=' + size,
      '--screenshot=' + png, 'file://' + file
    ], { encoding: 'utf8', timeout: 60000 });
    const okPng = fs.existsSync(png) && fs.statSync(png).size > 5000;
    if (!okPng) allOk = false;
    console.log('  screenshot ' + (okPng ? 'ok ' : 'FAILED ') + png + (okPng ? '' : ' ' + (r.stderr || '').slice(-200)));
  }
  return allOk;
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

    await loadPreview();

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

    // 4b) الستة عيوب اللي اتلقطت بعد أول نشر
    const settingsPage = await req('/settings');
    check('settings: youtube shows as linked', /مربوط/.test(settingsPage.text) && /محفوظ حاليًا:/.test(settingsPage.text),
      (settingsPage.text.match(/مش مربوط|محفوظ حاليًا:/g) || []).join(','));
    check('settings: no Invalid Date', !/Invalid Date/.test(settingsPage.text));
    check('settings: no undefined in the session line', !/undefined ساعة/.test(settingsPage.text));
    const livePage = await req('/');
    check('status: full mode is detected, not key-only', /المسار الكامل|الوضع الحالي[^<]*كامل/.test(livePage.text) || !/دفع مباشر بمفتاح البث/.test(livePage.text));
    const prev = await req('/overlay/preview.png');
    check('overlay preview returns a png', prev.status === 200 && prev.text.length > 1000, String(prev.status) + ' ' + prev.text.length);
    for (const p of ['/', '/source', '/channels', '/overlay', '/standby', '/schedule', '/settings', '/log']) {
      const r = await req(p);
      const navCount = (r.text.match(/class="nav-item/g) || []).length;
      // سبع أقسام + عنصر الدعم في آخر القائمة
      check('nav has all 8 items on ' + p, navCount === 8, String(navCount));
      check('no raw JS date on ' + p, !/GMT\+\d|Invalid Date/.test(r.text));
      check('no english placeholder words on ' + p, !/unknown|undefined|NaN|Choose File|No file chosen/.test(r.text));
      check('clock line is formatted on ' + p, !/الساعة دلوقتي: <b>[^<]*\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/.test(r.text));
    }
    const strip = await req('/');
    check('tab strip scrolls the active tab into view', /scrollIntoView/.test(strip.text));
    check('tab strip has snap alignment', /scroll-snap-align/.test(strip.text));

    // 5) عضو بالاسم وكلمة السر
    cookie = '';
    const member = await req('/login', form({ name: 'مساعد', password: 'member123' }));
    check('member logs in with name + password', member.status === 303, String(member.status));

    // 6) ملف الحالة ما اتغيّرش
    const after = crypto.createHash('sha256').update(fs.readFileSync(statePath)).digest('hex');
    check('state.json unchanged by booting and browsing', before === after, before + ' vs ' + after);

    // 4c) وضع البث: الزر بيحمل الوضع، والخصوصية بتوصل لجوجل صح
    const startHtml = (await req('/')).text;
    check('start button carries full mode', /name="action" value="full"/.test(startHtml));
    check('privacy select has private, unlisted and public',
      /value="private"/.test(startHtml) && /value="unlisted"/.test(startHtml) && /value="public"/.test(startHtml));
    check('unlisted is the default privacy',
      /<option value="unlisted" selected/.test(startHtml) && !/<option value="public" selected/.test(startHtml));
    check('save button posts to the video route, not to start',
      /formaction="\/video\/apply"/.test(startHtml));

    const st = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    const SRC_ID = st.sources[0].id;
    const YT_ID = (st.destinations.find((d) => d.platform === 'youtube') || st.destinations[0]).id;
    const gfile = path.join(dataDir, 'google-calls.jsonl');
    const calls = () => fs.existsSync(gfile) ? fs.readFileSync(gfile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];

    await req('/start', form({ source_id: SRC_ID, destination_id: YT_ID, title: 'تجربة', privacy: 'unlisted', action: 'full' }));
    let c = calls();
    check('full mode calls the google path', c.length === 1, String(c.length));
    const api = await req('/api/status');
    const apiJson = JSON.parse(api.text);
    check('status api carries the log lines', Array.isArray(apiJson.log), typeof apiJson.log);
    check('status api carries the uptime', typeof apiJson.uptimeSec === 'number', typeof apiJson.uptimeSec);
    check('the duration line and the stat line share one source', /'مدة البث ' \+ dur\(s\.startedAt\)/.test(startHtml) && !/stt\.uptimeSec/.test(startHtml));
    const overlayHtml = (await req('/overlay')).text;
    check('the preview has an honest placeholder', /id="shot-note"/.test(overlayHtml) && /onerror=/.test(overlayHtml));
    check('unlisted reaches google as unlisted', c[0] && c[0].privacy === 'unlisted', c[0] && c[0].privacy);

    await req('/start', form({ source_id: SRC_ID, destination_id: YT_ID, title: 'تجربة', privacy: 'private', action: 'full' }));
    c = calls();
    check('private reaches google as private', c.length === 2 && c[1].privacy === 'private', JSON.stringify(c[1] || null));

    await req('/start', form({ source_id: SRC_ID, destination_id: YT_ID, title: 'محفوظ', description: 'وصف', privacy: 'public', action: 'save' }));
    c = calls();
    check('save does not start a broadcast', c.length === 2, String(c.length));

    // 4c-1) شاشة الانتظار: المفتاح بيتحفظ وهو مقفول كمان
    await req('/settings/fallback', form({}));
    let sb = (await req('/standby')).text;
    check('the standby switch saves when it is turned off', !/name="fallback_enabled"[^>]*checked/.test(sb));
    await req('/settings/fallback', form({ fallback_enabled: '1' }));
    sb = (await req('/standby')).text;
    check('the standby switch saves when it is turned back on', /name="fallback_enabled"[^>]*checked/.test(sb));

    // 4c-1b) خانة سر جوجل فاضية مايمسحش السر المحفوظ
    const settingsBefore = (await req('/settings')).text;
    check('the google secret reads as saved before the empty submit', /محفوظ حاليًا:/.test(settingsBefore));
    await req('/settings', form({ channel_name: 'كنيسة سوتيريا', google_client_id: '1234567890-example.apps.googleusercontent.com', google_client_secret: '' }));
    const settingsAfter = (await req('/settings')).text;
    check('an empty secret field does not clear the stored secret', /محفوظ حاليًا:/.test(settingsAfter));

    // 4c-2) اختيارات اللوجو والشريط بتتحفظ فعلًا وبتبقى بعد إعادة التحميل
    const setLeft = await req('/overlay/set', form({ field: 'logo_position', value: 'left' }));
    let sj2 = null;
    try { sj2 = JSON.parse(setLeft.text); } catch { sj2 = null; }
    check('changing the logo position is accepted', sj2 && sj2.ok === true && sj2.value === 'left', setLeft.text.slice(0, 80));
    await req('/overlay/set', form({ field: 'ticker_mode', value: 'fixed' }));
    const ov = (await req('/overlay')).text;
    check('the new logo position survives a reload', /name="logo_position"[^>]*value="left"[^>]*checked/.test(ov));
    check('the new ticker mode survives a reload', /name="ticker_mode"[^>]*value="fixed"[^>]*checked/.test(ov));
    const badSet = await req('/overlay/set', form({ field: 'nonsense', value: 'x' }));
    let bj = null;
    try { bj = JSON.parse(badSet.text); } catch { bj = null; }
    check('an unknown overlay field is refused', bj && bj.ok === false, badSet.text.slice(0, 60));

    // 4d) كل حفظ بيرجع لنفس التاب برسالة واضحة
    const addSrc = await req('/sources/add', form({ name: 'مصدر تاني', url: 'https://www.youtube.com/live/S7tvBkQx2H8' }));
    check('adding a source returns to the source tab', addSrc.status === 303 && /^\/source/.test(String(addSrc.location || '')), String(addSrc.location));
    const srcPage = await req('/source' + String(addSrc.location || '').replace('/source', ''));
    check('the source tab shows what was saved', /المصدر «مصدر تاني» اتحفظ/.test(srcPage.text));

    const ck = await req('/source/ytcookies/save', form({ cookies: '# Netscape HTTP Cookie File\n.youtube.com\tTRUE\t/\tTRUE\t0\tX\t1\n' }));
    check('saving cookies returns to the source tab', ck.status === 303 && /^\/source/.test(String(ck.location || '')), String(ck.location));

    const sch = await req('/schedules/add', form({ start_at: '2026-12-20 19:00', end_at: '2026-12-20 20:00', source_id: SRC_ID, destination_id: YT_ID, title: 'موعد' }));
    check('adding a schedule returns to the schedule tab', sch.status === 303 && /^\/schedule/.test(String(sch.location || '')), String(sch.location));

    // 4e) تلميع: مفيش إنجليزي ولا زر بيعمل حاجة وهو مش شغال
    const standbyHtml = (await req('/standby')).text;
    check('standby uses the arabic file picker', /id="fb-input"/.test(standbyHtml) && /class="file-hidden"/.test(standbyHtml) && !/type="file"[^>]*name="fallback"(?![^>]*file-hidden)/.test(standbyHtml));
    check('standby shows the slate area', /الشكل اللي الناس شايفاه/.test(standbyHtml));
    const standbyImg = await req('/standby/image');
    check('standby image route answers cleanly when empty', standbyImg.status === 404, String(standbyImg.status));
    const liveHtml = (await req('/')).text;
    check('apply-to-current is disabled while idle', /id="vapply" disabled/.test(liveHtml));
    const setHtml = (await req('/settings')).text;
    check('saved secret reads as saved', /محفوظ ✓/.test(setHtml) && /••••••••/.test(setHtml));
    const badSch = await req('/schedules/add', form({ start_at: '2026-12-20 21:00', end_at: '2026-12-20 20:00', source_id: SRC_ID, destination_id: YT_ID, title: 'غلط' }));
    check('a schedule that ends before it starts is refused', /%D9%88%D9%82%D8%AA|وقت النهاية/.test(decodeURIComponent(String(badSch.location || ''))), decodeURIComponent(String(badSch.location || '')).slice(0, 80));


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
