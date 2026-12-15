'use strict';

// وضع المعاينة: بيعرض نفس صفحات اللوحة بالظبط (نفس الكود اللي بيرسمها)، لكن ببيانات تجريبية
// ومن غير تسجيل دخول. مفيش هنا أي قراءة من البيانات الحقيقية ولا أي كتابة عليها،
// وكل الإجراءات الحقيقية (بدء/إيقاف البث، حذف قناة، تعديل إعدادات) مقفولة.
// أي تطوير في اللوحة بيظهر هنا لوحده، لأن الصفحات نفسها هي اللي بتترسم.

const path = require('node:path');

const SAMPLE = path.join(__dirname, '..', 'public', 'preview-sample.jpg');

// الصفحات اللي بتتعرض في المعاينة، زي ما هي في اللوحة
const PAGES = new Set(['/', '/stats', '/channels', '/settings', '/overlay']);

// شكل الصفحة اللي بيتفرج عليه: بث متوقف، بث شغال، بث وقع
const STATE_KINDS = ['idle', 'live', 'error'];
const STATE_LABELS = { idle: 'متوقف', live: 'مباشر', error: 'خطأ' };

function pickState(v) {
  const s = String(v || '').toLowerCase();
  return STATE_KINDS.indexOf(s) >= 0 ? s : 'idle';
}

// مسار الصفحة جوه المعاينة: /preview/stats -> /stats
function pageFor(sub) {
  const p = String(sub || '/');
  const clean = p.length > 1 ? p.replace(/\/+$/, '') : p;
  return PAGES.has(clean) ? clean : null;
}

// إجراء (فورم أو لينك) بيتمسك في المعاينة: بنرجّعه للصفحة اللي فيه
const ACTION_PAGES = [
  [/^\/auth\//, '/channels'],
  [/^\/destinations\//, '/channels'],
  [/^\/settings/, '/settings'],
  [/^\/users\//, '/settings'],
  [/^\/overlay\//, '/overlay'],
  [/^\/sources\//, '/'],
  [/^\/start/, '/'],
  [/^\/stop/, '/'],
  [/^\/video\//, '/'],
  [/^\/api\//, '/']
];

function pageForAction(sub) {
  const p = String(sub || '/');
  for (const pair of ACTION_PAGES) {
    if (pair[0].test(p)) return pair[1];
  }
  return '/';
}

function ago(minutes) {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString();
}

// ---------- بيانات تجريبية واقعية ----------

function demoSources() {
  return [
    { id: 'demo-src-1', name: 'بث الكنيسة الرئيسي', url: 'https://live.example.com/church/index.m3u8', createdAt: ago(60 * 24 * 20) },
    { id: 'demo-src-2', name: 'بث قداس الأحد', url: 'https://live.example.com/sunday/index.m3u8', createdAt: ago(60 * 24 * 12) },
    { id: 'demo-src-3', name: 'قناة سوتيريا', url: 'https://cdn.example.net/soteria/live.m3u8', createdAt: ago(60 * 24 * 3) }
  ];
}

function demoDestinations() {
  return [
    {
      id: 'demo-dest-yt',
      name: 'قناة سوتيريا — يوتيوب',
      platform: 'youtube',
      serverUrl: 'rtmps://a.rtmp.youtube.com:443/live2/',
      keyMasked: '••••7f2a',
      hasKey: true,
      enabled: true,
      createdAt: ago(60 * 24 * 20)
    },
    {
      id: 'demo-dest-fb',
      name: 'صفحة الكنيسة — فيسبوك',
      platform: 'facebook',
      serverUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
      keyMasked: '••••b91c',
      hasKey: true,
      enabled: true,
      createdAt: ago(60 * 24 * 9)
    },
    {
      id: 'demo-dest-yt-2',
      name: 'قناة الشباب — يوتيوب',
      platform: 'youtube',
      serverUrl: 'rtmps://a.rtmp.youtube.com:443/live2/',
      keyMasked: '',
      hasKey: false,
      enabled: false,
      createdAt: ago(60 * 24 * 4)
    }
  ];
}

function demoSettings() {
  return {
    channelName: 'كنيسة سوتيريا',
    googleClientId: '1234567890-demo.apps.googleusercontent.com',
    hasStreamKey: true,
    streamKeyMasked: '••••4f7c',
    hasClientSecret: true,
    clientSecretMasked: '••••9x2k',
    logoPosition: 'right',
    logoSize: 'medium',
    tickerMode: 'scroll',
    tickerDirection: 'ltr',
    logoFile: '',
    videoTitle: 'قداس الأحد — كنيسة سوتيريا',
    videoDescription: 'بث مباشر لقداس الأحد من كنيسة سوتيريا.',
    videoThumb: 'demo'
  };
}

function demoAuth() {
  // مفيش أي توكن حقيقي هنا: المعاينة ما بتقرأش التوكن المحفوظ أصلاً
  return { connected: true, channelTitle: 'قناة سوتيريا' };
}

function demoUsers() {
  return [
    { id: 'demo-user-1', name: 'مينا', role: 'broadcast', createdAt: ago(60 * 24 * 15) },
    { id: 'demo-user-2', name: 'مريم', role: 'full', createdAt: ago(60 * 24 * 6) }
  ];
}

function demoTickerItems() {
  return [
    { id: 'demo-tick-1', text: 'قداس الأحد الساعة ٧ صباحًا — كنيسة سوتيريا' },
    { id: 'demo-tick-2', text: 'اجتماع الشباب كل يوم جمعة الساعة ٦ مساءً' },
    { id: 'demo-tick-3', text: 'للمساهمة في خدمة الكنيسة تواصل معنا' }
  ];
}

function demoLastBroadcast() {
  return {
    title: 'قداس الجمعة',
    at: ago(60 * 24 * 2),
    watchUrl: 'https://www.youtube.com/watch?v=DEMO0000001'
  };
}

const LIVE_LOG = [
  'ffmpeg: ffmpeg version 6.1.1 Copyright (c) 2000-2023 the FFmpeg developers',
  'Input #0, hls, from \'https://live.example.com/church/index.m3u8\': Duration: N/A, bitrate: 2500 kb/s',
  'Stream #0:0: Video: h264, yuv420p, 1280x720, 25 fps',
  'Output #0, flv, to \'rtmps://a.rtmp.youtube.com:443/live2/••••\': 2500 kb/s',
  'Output #1, flv, to \'rtmps://live-api-s.facebook.com:443/rtmp/••••\': 2500 kb/s',
  'frame= 6300 fps= 25 q=-1.0 size= 175000kB time=00:04:12.00 bitrate=5686.6kbits/s speed=1x'
];

const ERROR_LOG = [
  'ffmpeg: ffmpeg version 6.1.1 Copyright (c) 2000-2023 the FFmpeg developers',
  'Input #0, hls, from \'https://live.example.com/church/index.m3u8\': Duration: N/A, bitrate: 2500 kb/s',
  'Output #0, flv, to \'rtmps://a.rtmp.youtube.com:443/live2/••••\': 2500 kb/s',
  '[flv @ 0x55f1] Failed to connect to rtmps://a.rtmp.youtube.com:443/live2/: Server returned 401 Unauthorized',
  'ffmpeg: البث وقف: مفتاح البث مرفوض'
];

function demoStatus(kind) {
  const base = {
    status: 'idle',
    title: '',
    mode: 'full',
    sourceName: '',
    destinationName: '',
    broadcastId: null,
    watchUrl: null,
    startedAt: null,
    endAt: null,
    error: null,
    overlay: null,
    legs: [],
    log: []
  };

  if (kind === 'live') {
    return Object.assign(base, {
      status: 'live',
      title: 'قداس الأحد — كنيسة سوتيريا',
      sourceName: 'بث الكنيسة الرئيسي',
      destinationName: 'قناة سوتيريا — يوتيوب',
      broadcastId: 'demo-broadcast',
      watchUrl: 'https://www.youtube.com/watch?v=DEMO0000000',
      startedAt: ago(42),
      endAt: new Date(Date.now() + 38 * 60 * 1000).toISOString(),
      legs: [
        { id: 'demo-dest-yt', name: 'قناة سوتيريا — يوتيوب', platform: 'youtube', status: 'ok', error: null },
        { id: 'demo-dest-fb', name: 'صفحة الكنيسة — فيسبوك', platform: 'facebook', status: 'ok', error: null }
      ],
      log: LIVE_LOG.slice()
    });
  }

  if (kind === 'error') {
    return Object.assign(base, {
      status: 'error',
      title: 'قداس الأحد — كنيسة سوتيريا',
      sourceName: 'بث الكنيسة الرئيسي',
      destinationName: 'قناة سوتيريا — يوتيوب',
      error: 'يوتيوب رفض مفتاح البث (401). اتأكد إن المفتاح صح وإن البث المتكرر مقفول من YouTube Studio.',
      legs: [
        { id: 'demo-dest-yt', name: 'قناة سوتيريا — يوتيوب', platform: 'youtube', status: 'error', error: 'Server returned 401 Unauthorized' },
        { id: 'demo-dest-fb', name: 'صفحة الكنيسة — فيسبوك', platform: 'facebook', status: 'ok', error: null }
      ],
      log: ERROR_LOG.slice()
    });
  }

  return base;
}

// الإعدادات اللي بتترسم بيها صورة الشريط واللوجو في المعاينة
function demoOverlaySettings() {
  return { logoPosition: 'right', logoSize: 'medium', tickerMode: 'scroll', tickerDirection: 'ltr', logoFile: '' };
}

// كل البيانات اللي الصفحات بتقراها، جاهزة مرة واحدة
function demoData(kind) {
  return {
    sources: demoSources(),
    destinations: demoDestinations(),
    auth: demoAuth(),
    settings: demoSettings(),
    users: demoUsers(),
    tickerItems: demoTickerItems(),
    lastBroadcast: demoLastBroadcast(),
    status: demoStatus(kind),
    mode: 'full'
  };
}

// بيانات صفحة واحدة بالشكل اللي دالة الرسم بتستناه
function pageData(pagePath, kind, extra) {
  const d = demoData(kind);
  const e = extra || {};
  return {
    sources: d.sources,
    status: d.status,
    auth: d.auth,
    lastBroadcast: d.lastBroadcast,
    mode: d.mode,
    destinations: d.destinations,
    settings: d.settings,
    users: d.users,
    tickerItems: d.tickerItems,
    skipped: [],
    tickerError: null,
    added: false,
    previewV: 'demo',
    previewLive: false,
    role: 'full',
    userName: 'مراجعة',
    redirectUri: 'https://panel.example.com/auth/google/callback',
    now: e.now || '',
    notice: e.notice || null,
    noticeKind: e.notice ? 'warn' : null,
    page: pagePath,
    // بيخلّي كارت «البث الحالي» يقول إن الحالة دي تجريبية
    previewState: { label: STATE_LABELS[kind] }
  };
}

// شريط ثابت فوق الصفحة: بيقول إن دي معاينة، وبيخليك تبدل شكل الصفحة (متوقف/مباشر/خطأ)
// ثابت عشان ما يغيبش عن العين لو الصفحة اتزحلقت
function bar(state) {
  const link = (kind) => `<a href="?state=${kind}"${state === kind ? ' class="on"' : ''}>${STATE_LABELS[kind]}</a>`;
  return `<div class="pvbar" dir="rtl">
<style>
.pvbar{position:fixed;top:0;right:0;left:0;height:44px;z-index:200;display:flex;align-items:center;gap:8px;padding:0 12px;background:#101828;color:#fff;font-family:'Cairo','Segoe UI',Tahoma,Arial,sans-serif;font-size:12.5px;line-height:1.4;white-space:nowrap;overflow:hidden}
.pvbar .pvtag{background:#f79009;color:#101828;border-radius:999px;padding:2px 10px;font-weight:700;font-size:12px;flex:0 0 auto}
.pvbar .pvnote{opacity:.85;overflow:hidden;text-overflow:ellipsis;min-width:0}
.pvbar .pvsp{margin-inline-start:auto;opacity:.85;flex:0 0 auto}
.pvbar a{color:#fff;text-decoration:none;border:1px solid rgba(255,255,255,.35);border-radius:999px;padding:2px 10px;font-weight:600;flex:0 0 auto}
.pvbar a.on{background:#fff;color:#101828;border-color:#fff}
body.pv{padding-top:44px}
body.pv .topbar{top:44px}
body.pv .side{top:44px;height:calc(100vh - 44px)}
@media(max-width:620px){.pvbar{padding:0 10px;font-size:11.5px}.pvbar .pvnote{display:none}}
.lc-badge.demo{right:auto;left:8px;background:#f59e0b;color:#12233a}
.lc-demo{display:flex;align-items:flex-start;gap:7px;background:#fff3e2;border:1px solid #ffe0b2;border-radius:11px;padding:8px 10px;font-size:12px;line-height:1.5;color:#7a5000;margin-bottom:10px}
.lc-demo .badge{flex:0 0 auto;background:#fff3e2;border-color:#ffe0b2;color:#7a5000}
</style>
<span class="pvtag">وضع المعاينة</span>
<span class="pvnote">بيانات تجريبية · أي إجراء هنا مش بيتنفذ ومش بيأثر على البث ولا على البيانات</span>
<span class="pvsp">شكل الصفحة:</span>
${link('idle')}${link('live')}${link('error')}
</div>`;
}

// تعديل الصفحة اللي اتولدت من نفس دوال اللوحة: الشريط، وكل اللينكات والفورمات تفضل جوه المعاينة
function decorate(html, opts) {
  const state = pickState(opts && opts.state);
  let out = String(html);

  // العلم اللي بيلغي أي اتصال حقيقي من الجافاسكريبت اللي في الصفحة + الشريط الثابت
  out = out.replace(/(<body[^>]*)(>)/, '$1 class="pv"$2<script>window.__PREVIEW__=true;</script>' + bar(state));

  // أي لينك أو فورم أو صورة جوه اللوحة تفضل في مسار المعاينة
  out = out.replace(/(href|action|src)="\/(?!assets\/)([^"]*)"/g, (m, attr, rest) => attr + '="/preview/' + rest + '"');

  // لينك المعاينة اللي في فوتر اللوحة ملوش لازمة جوه المعاينة نفسها
  out = out.replace(/<!--pvlink-->[\s\S]*?<!--\/pvlink-->/, '');

  return out;
}

module.exports = {
  SAMPLE,
  pickState,
  pageFor,
  pageForAction,
  demoData,
  demoStatus,
  pageData,
  demoOverlaySettings,
  demoTickerItems,
  decorate,
  STATE_LABELS
};
