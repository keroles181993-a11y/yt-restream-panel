'use strict';

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

const LABELS = { idle: 'متوقف', starting: 'بيتحضّر', connecting: 'بيوصل للوجهات', live: 'مباشر', reconnecting: 'بيعيد الاتصال', stopping: 'بيوقف', error: 'خطأ' };
const PILL = { idle: 'grey', starting: 'amber', connecting: 'amber', live: 'green', reconnecting: 'amber', stopping: 'amber', error: 'red' };
// حالة كل وجهة لوحدها
const LEG_LABELS = { connecting: 'جاري الاتصال', live: 'متصل', reconnecting: 'بيعيد المحاولة', error: 'خطأ', stopped: 'متوقف' };
function legClass(s) { return s === 'error' ? 'bad' : s === 'stopped' ? 'idle' : s === 'reconnecting' ? 'warn' : 'good'; }

const ICONS = {
  live: '<circle cx="12" cy="12" r="2.4"/><path d="M7.6 7.6a6.2 6.2 0 0 0 0 8.8M16.4 7.6a6.2 6.2 0 0 1 0 8.8M4.7 4.7a10.3 10.3 0 0 0 0 14.6M19.3 4.7a10.3 10.3 0 0 1 0 14.6"/>',
  sources: '<path d="M8.5 6.5h11M8.5 12h11M8.5 17.5h11"/><circle cx="4.2" cy="6.5" r="1.1"/><circle cx="4.2" cy="12" r="1.1"/><circle cx="4.2" cy="17.5" r="1.1"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.1 2"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2.6"/><path d="M6.6 15H5.4A1.4 1.4 0 0 1 4 13.6V5.4A1.4 1.4 0 0 1 5.4 4h8.2A1.4 1.4 0 0 1 15 5.4v1.2"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8.2 12.4l2.6 2.6 5-5.4"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.6v5.6M12 16.4v.1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11.2v5M12 8v.1"/>',
  church: '<path d="M12 3.2v4M10 5.2h4M4.8 20.8v-6.6L12 9.6l7.2 4.6v6.6z"/><path d="M9.8 20.8v-3.6h4.4v3.6"/>',
  plus: '<path d="M12 5.5v13M5.5 12h13"/>',
  edit: '<path d="M15.6 4.6l3.8 3.8L9.2 18.6l-4.4.6.6-4.4z"/>',
  trash: '<path d="M4.8 7h14.4M9.4 7V4.8h5.2V7M6.6 7l.9 12.2h9l.9-12.2"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',
  play: '<rect x="3" y="5.5" width="18" height="13" rx="4"/><path d="M10.2 9.4l5 2.6-5 2.6z"/>',
  calendar: '<rect x="4" y="5.6" width="16" height="14.4" rx="2.4"/><path d="M4 10h16M8.4 3.6v4M15.6 3.6v4"/>',
  key: '<circle cx="8.6" cy="12" r="3.6"/><path d="M12.2 12h8M17.6 12v3M20 12v2.4"/>',
  settings: '<path d="M4 7h9M17.6 7H20M4 17h2.4M11 17h9"/><circle cx="15" cy="7" r="2.3"/><circle cx="7" cy="17" r="2.3"/>',
  users: '<circle cx="9" cy="8.4" r="3.4"/><path d="M3.4 19.2c0-3.1 2.5-5.2 5.6-5.2s5.6 2.1 5.6 5.2"/><path d="M16.2 5.6a3 3 0 0 1 0 5.8M17.6 19.2c0-2.4-.8-4-2.2-5"/>',
  link: '<path d="M10.4 13.6a3.6 3.6 0 0 0 5.1 0l2.6-2.6a3.6 3.6 0 0 0-5.1-5.1l-1.2 1.2"/><path d="M13.6 10.4a3.6 3.6 0 0 0-5.1 0l-2.6 2.6a3.6 3.6 0 0 0 5.1 5.1l1.2-1.2"/>',
  shield: '<path d="M12 3.4l7.2 2.8v5.3c0 4.2-2.9 7.4-7.2 9.1-4.3-1.7-7.2-4.9-7.2-9.1V6.2z"/><path d="M9.2 12.2l2 2 3.6-4"/>',
  external: '<path d="M14.2 4.8h5v5M19.2 4.8l-7.4 7.4"/><path d="M18.4 14v4.2a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 18.2V7.4a1.8 1.8 0 0 1 1.8-1.8H10"/>',
  warn: '<path d="M12 4.2l8.4 15H3.6z"/><path d="M12 10v4.2M12 17v.1"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.8.5-1.2 1-1.2 2M12 17v.1"/>',
  download: '<path d="M12 4.6v10.2M8.2 11l3.8 3.8L15.8 11"/><path d="M4.6 18.4h14.8"/>',
  chart: '<path d="M4.5 19.5h15"/><rect x="6" y="11" width="3.2" height="6" rx="1"/><rect x="11" y="7" width="3.2" height="10" rx="1"/><rect x="16" y="13.5" width="3.2" height="3.5" rx="1"/>',
  youtube: '<rect x="2.6" y="5.6" width="18.8" height="12.8" rx="4"/><path d="M10.4 9.4l5 2.6-5 2.6z"/>',
  chevron: '<path d="M8.6 10.2l3.4 3.4 3.4-3.4"/>',
  home: '<path d="M4.4 11.2L12 4.6l7.6 6.6"/><path d="M6.4 10.4V19a1 1 0 0 0 1 1h3.4v-4.6h2.4V20h3.4a1 1 0 0 0 1-1v-8.6"/>',
  bell: '<path d="M12 4.2a5.4 5.4 0 0 1 5.4 5.4c0 4.2 1.6 5.6 1.6 5.6H5s1.6-1.4 1.6-5.6A5.4 5.4 0 0 1 12 4.2z"/><path d="M10.1 18.3a2 2 0 0 0 3.8 0"/>',
  menu: '<path d="M4.5 7.5h15M4.5 12h15M4.5 16.5h15"/>',
  pause: '<rect x="7" y="5.5" width="3.6" height="13" rx="1.3"/><rect x="13.4" y="5.5" width="3.6" height="13" rx="1.3"/>',
  facebook: '<path d="M15.2 8.6h2.1V5.6h-2.3c-2.2 0-3.6 1.4-3.6 3.7v1.9H9v3h2.4v6.2h3v-6.2h2.2l.4-3h-2.6V9.7c0-.8.3-1.1.8-1.1z"/>'
};

function icon(name, cls) {
  const body = ICONS[name] || ICONS.info;
  return `<svg class="${cls || 'ico'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

function pad2(n) { return String(n).padStart(2, '0'); }

function fmtDur(iso) {
  let d = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (d < 0) d = 0;
  return pad2(Math.floor(d / 3600)) + ':' + pad2(Math.floor((d % 3600) / 60)) + ':' + pad2(d % 60);
}

function fmtTime(iso) {
  const d = new Date(iso);
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

const CSS = `
*{box-sizing:border-box}
html,body{margin:0;padding:0}
:root{
  --navy:#0d2b4e;--navy-2:#12395f;--navy-3:#0a2340;
  --blue:#1f6fe0;--blue-dark:#1554b3;--blue-bg:#e7f1ff;
  --bg:#eef2f9;--panel:#fff;--line:#e3e8f2;--line-2:#eef1f7;
  --ink:#12233a;--ink-2:#3d5170;--muted:#7386a3;
  --green:#12874a;--green-bg:#e8f8ee;--green-line:#bfe9cf;
  --red:#d92d20;--red-bg:#fdecea;--red-line:#f6c9c4;
  --amber:#a15c00;--amber-bg:#fff3e2;--amber-line:#ffe0b2;
  --lav-bg:#efeaff;--lav:#7c5cff;
  --shadow:0 2px 10px rgba(16,40,80,.07),0 1px 3px rgba(16,40,80,.05);
  --radius:16px;
}
body{font-family:'Cairo','Noto Kufi Arabic','Segoe UI',Tahoma,Arial,sans-serif;background:var(--bg);color:var(--ink);line-height:1.6;-webkit-text-size-adjust:100%}
a{color:var(--blue)}
.ico{width:18px;height:18px;flex:0 0 18px}

/* ===== الهيكل: سايدبار يمين + مساحة المحتوى ===== */
.shell{display:flex;align-items:flex-start;min-height:100vh}
.side{width:252px;flex:0 0 252px;background:linear-gradient(180deg,var(--navy-2) 0%,var(--navy) 45%,var(--navy-3) 100%);color:#fff;position:sticky;top:0;height:100vh;display:flex;flex-direction:column;padding:16px 12px 12px;z-index:60;overflow-y:auto}
.brand{display:flex;flex-direction:column;align-items:center;gap:2px;padding:2px 6px 12px;text-decoration:none;color:inherit}
.brand img{height:56px;width:auto;display:block;filter:drop-shadow(0 3px 8px rgba(0,0,0,.25))}
.brand-name{font-weight:800;font-size:19px;line-height:1.2;letter-spacing:.2px}
.brand-tag{font-size:10.5px;opacity:.72;text-align:center;line-height:1.35}
.side-nav{display:flex;flex-direction:column;gap:4px;margin-top:6px}
.nav-item{display:flex;align-items:center;gap:10px;padding:11px 13px;border-radius:11px;color:#dbe6f5;text-decoration:none;font-size:14px;font-weight:600;white-space:nowrap;transition:background .15s ease}
.nav-item .ico{width:19px;height:19px;flex:0 0 19px;opacity:.92}
.nav-item:hover{background:rgba(255,255,255,.09);color:#fff}
.nav-item.active{background:var(--blue);color:#fff;box-shadow:0 6px 16px rgba(31,111,224,.45)}
.nav-sep{height:1px;background:rgba(255,255,255,.13);margin:10px 6px}
.side-foot{margin-top:auto;padding-top:14px}
.side-card{background:linear-gradient(180deg,rgba(255,255,255,.10),rgba(255,255,255,.03));border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:12px 10px;text-align:center}
.side-card img{max-height:66px;width:auto;max-width:100%;object-fit:contain;display:block;margin:0 auto 6px;opacity:.95}
.side-card b{display:block;font-size:12.5px;font-weight:700}
.side-card span{display:block;font-size:10.5px;opacity:.7;margin-top:2px;line-height:1.35}

.workspace{flex:1;min-width:0;display:flex;flex-direction:column}
.topbar{position:sticky;top:0;z-index:40;background:#fff;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 18px;height:64px}
.topbar-side{display:flex;align-items:center;gap:10px;min-width:0}
.acct{display:flex;align-items:center;gap:9px;background:#f4f7fc;border:1px solid var(--line);border-radius:999px;padding:6px 12px 6px 8px;min-width:0;max-width:46vw}
.acct-av{width:30px;height:30px;border-radius:50%;background:var(--navy);display:flex;align-items:center;justify-content:center;flex:0 0 30px;overflow:hidden}
.acct-av img{width:100%;height:100%;object-fit:cover}
.acct-name{font-size:13px;font-weight:700;color:var(--ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.acct .ico{width:15px;height:15px;flex:0 0 15px;color:var(--muted)}
.bell{position:relative}
.bell summary{list-style:none;cursor:pointer;width:38px;height:38px;border-radius:50%;background:#f4f7fc;border:1px solid var(--line);display:flex;align-items:center;justify-content:center;color:var(--ink-2);position:relative}
.bell summary::-webkit-details-marker{display:none}
.bell-badge{position:absolute;top:-4px;right:-2px;min-width:18px;height:18px;border-radius:999px;background:var(--red);color:#fff;font-size:10.5px;font-weight:700;display:flex;align-items:center;justify-content:center;padding:0 4px}
.bell-panel{position:absolute;top:calc(100% + 8px);right:0;left:auto;width:min(320px,86vw);max-height:min(70vh,420px);overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;background:#fff;border:1px solid var(--line);border-radius:14px;box-shadow:0 14px 34px rgba(16,40,80,.18);padding:10px;z-index:70}
.bell-panel h4{margin:2px 4px 8px;font-size:12.5px;color:var(--muted);font-weight:700}
.bell-row{display:flex;gap:8px;align-items:flex-start;padding:8px;border-radius:10px;font-size:12.5px;line-height:1.5;color:var(--ink-2)}
.bell-row+.bell-row{border-top:1px solid var(--line-2)}
.bell-row .ico{width:15px;height:15px;flex:0 0 15px;margin-top:2px}
.bell-row.bad .ico{color:var(--red)}
.bell-row.warn .ico{color:#c47f00}
.bell-row.ok .ico{color:var(--green)}
.bell-empty{font-size:12.5px;color:var(--muted);padding:8px 6px}
.hamburger{display:none;width:38px;height:38px;border-radius:11px;background:#f4f7fc;border:1px solid var(--line);align-items:center;justify-content:center;color:var(--ink-2);cursor:pointer;padding:0}
.scrim{display:none;position:fixed;inset:0;background:rgba(9,22,40,.45);z-index:55}

.tabbar{display:flex;flex-wrap:wrap;gap:8px;padding:12px 18px 0}
.tabbar::-webkit-scrollbar{display:none}
.tabbar .tab{scroll-snap-align:center}
/* على الشاشات المتوسطة والكبيرة التابات بتلف بدل ما تتقص من الطرف */
@media (min-width:700px){.tabbar{flex-wrap:wrap;overflow-x:visible}}
.tab{display:inline-flex;align-items:center;gap:7px;white-space:nowrap;text-decoration:none;font-size:13px;font-weight:700;color:var(--ink-2);background:#fff;border:1px solid var(--line);border-radius:999px;padding:9px 15px;box-shadow:0 1px 2px rgba(16,40,80,.04)}
.tab .ico{width:16px;height:16px;flex:0 0 16px}
.tab:hover{border-color:#c9d6ea}
.tab.active{background:var(--blue);border-color:var(--blue);color:#fff;box-shadow:0 6px 14px rgba(31,111,224,.35)}
.main{flex:1;min-width:0;padding:16px 18px 26px;max-width:1360px;width:100%}
.section{scroll-margin-top:120px}

/* ===== كروت ===== */
.card{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow);padding:14px 16px;margin-bottom:14px;overflow:hidden}
.card-head{display:flex;align-items:center;gap:10px;margin:-14px -16px 14px;padding:11px 16px;background:linear-gradient(180deg,var(--navy-2),var(--navy));color:#fff;border-radius:var(--radius) var(--radius) 0 0}
.card-head .head-ico{width:28px;height:28px;flex:0 0 28px;border-radius:9px;background:rgba(255,255,255,.16);color:#fff;display:flex;align-items:center;justify-content:center}
.card-head .head-ico .ico{width:16px;height:16px;flex:0 0 16px}
.card-head h2{font-size:14.5px;margin:0;color:#fff;line-height:1.35;font-weight:700}
.card-sub{font-size:12px;color:rgba(255,255,255,.75);margin:1px 0 0;line-height:1.45}
.card>h2{font-size:15px;margin:0 0 12px;display:flex;align-items:center;gap:8px;color:var(--ink)}
.card>h2 .ico{color:var(--blue)}
.card-head h2 .ico{color:#fff}

/* ===== كروت الأرقام ===== */
.statrow{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:14px}
.statcard{border-radius:var(--radius);padding:15px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:98px;border:1px solid rgba(16,40,80,.05);box-shadow:var(--shadow)}
.statcard .sc-num{font-size:30px;font-weight:800;line-height:1.1;letter-spacing:.3px;font-variant-numeric:tabular-nums}
.statcard .sc-lbl{font-size:12.5px;font-weight:600;color:var(--ink-2);opacity:.85;margin-top:2px}
.statcard .sc-ico{width:48px;height:48px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;flex:0 0 48px;box-shadow:0 6px 14px rgba(16,40,80,.16)}
.statcard .sc-ico .ico{width:24px;height:24px;flex:0 0 24px}
.statcard.lav{background:linear-gradient(135deg,#f2edff,#e8e0ff)}
.statcard.lav .sc-ico{background:var(--lav)}
.statcard.blu{background:linear-gradient(135deg,#eaf3ff,#dbeaff)}
.statcard.blu .sc-ico{background:#1877f2}
.statcard.grn{background:linear-gradient(135deg,#e9f9ef,#dcf5e6)}
.statcard.grn .sc-ico{background:#16a34a}
.statcard.amb{background:linear-gradient(135deg,#fff4e5,#ffe9cc)}
.statcard.amb .sc-ico{background:#f59e0b}
.statcard.red{background:linear-gradient(135deg,#fdecea,#fbdcd8)}
.statcard.red .sc-ico{background:var(--red)}

/* ===== صفوف الصفحة الرئيسية ===== */
.homerow{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px;margin-bottom:14px}
.homerow.two{grid-template-columns:340px 1fr}
.homerow>*{min-width:0}
.hero{position:relative;border-radius:var(--radius);overflow:hidden;background:radial-gradient(120% 120% at 85% 10%,#1c4f8f 0%,#0d2b4e 55%,#081c33 100%);color:#fff;padding:26px 24px;min-height:212px;display:flex;flex-direction:column;justify-content:center;gap:8px;box-shadow:var(--shadow)}
.hero:after{content:'';position:absolute;inset:0;background:radial-gradient(60% 80% at 15% 90%,rgba(31,111,224,.5),transparent 70%);pointer-events:none}
.hero img.hero-mark{position:absolute;left:18px;bottom:6px;height:170px;width:auto;opacity:.16;pointer-events:none}
.hero-t{font-size:26px;font-weight:800;line-height:1.35;position:relative;z-index:1}
.hero-d{font-size:14px;opacity:.86;position:relative;z-index:1;margin:0}
.hero .btn{margin-top:12px;align-self:flex-start;position:relative;z-index:1;background:#fff;color:var(--navy);box-shadow:0 8px 20px rgba(0,0,0,.25)}
.hero .btn:hover{background:#eef4ff}

.activity{display:flex;flex-direction:column;gap:2px}
.act-row{display:flex;align-items:center;gap:9px;padding:9px 2px;border-bottom:1px solid var(--line-2);font-size:13px}
.act-row:last-child{border-bottom:0}
.act-dot{width:9px;height:9px;border-radius:50%;flex:0 0 9px;background:#98a2b3}
.act-dot.green{background:#16a34a}.act-dot.blue{background:#1877f2}.act-dot.amber{background:#f59e0b}.act-dot.red{background:var(--red)}.act-dot.lav{background:var(--lav)}
.act-txt{flex:1 1 auto;min-width:0;color:var(--ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.act-time{font-size:11.5px;color:var(--muted);white-space:nowrap}
.morelink{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;font-weight:700;color:var(--blue);text-decoration:none;margin-top:10px}

.chrow{display:flex;align-items:center;gap:10px;padding:10px 2px;border-bottom:1px solid var(--line-2)}
.chrow:last-child{border-bottom:0}
.chrow .ci{width:38px;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center;flex:0 0 38px;background:#f4f7fc;color:var(--ink-2)}
.chrow .ci.yt{color:#ff0000}.chrow .ci.fb{color:#1877f2}
.chrow .cb{flex:1 1 auto;min-width:0}
.chrow .cn{font-size:13.5px;font-weight:700;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.chrow .cs{font-size:11.5px;color:var(--muted)}
.urow{display:flex;align-items:center;gap:10px;padding:10px 2px;border-bottom:1px solid var(--line-2)}
.urow:last-of-type{border-bottom:0}
.uav{width:38px;height:38px;border-radius:50%;flex:0 0 38px;background:var(--navy);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px}
.uinfo{flex:1 1 auto;min-width:0}
.uname{font-size:13.5px;font-weight:700;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.usub{font-size:11.5px;color:var(--muted)}
#home-users{align-self:start}
.badge{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:700;border-radius:999px;padding:4px 10px;white-space:nowrap}
.badge.ok{background:var(--green-bg);color:var(--green)}
.badge.off{background:#f2f4f7;color:#667085}
.badge.warn{background:var(--amber-bg);color:var(--amber)}
.badge.live{background:var(--red);color:#fff}

.livecard{display:flex;flex-direction:column;gap:0}

/* ---------- لوحة التحكم ---------- */
.dash{display:flex;flex-direction:column;gap:14px}
.dash-cards{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.stat-card{display:flex;gap:12px;align-items:center;background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px 16px;position:relative}
.stat-card .sc-ico{width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:0 0 46px}
.stat-card.fb .sc-ico{background:#e8f0ff;color:#1877f2}
.stat-card.yt .sc-ico{background:#ffe8ea;color:#e2262f}
.stat-card.grn .sc-ico{background:#e6f7ee;color:#12805c}
.stat-card.pur .sc-ico{background:#efe9ff;color:#5b3fd6}
.sc-value{font-size:24px;font-weight:800;color:#102a43;line-height:1.1}
.sc-label{font-size:12.5px;color:#7386a3;margin-top:2px}
.sc-sub{font-size:11.5px;margin-top:4px}
.sc-sub .up{color:#12805c}
.sc-sub .down{color:#b42318}
.sc-note{position:absolute;top:8px;left:10px;color:#93a4b8;display:flex;gap:4px;font-size:10px}
.dash-main{display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:stretch}
.dash-main>.card{height:100%;display:flex;flex-direction:column}
.live-hero{padding:0;overflow:hidden}
.live-hero .card-head{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line-2)}
.live-hero .card-head h2{margin:0;font-size:15px}
.live-hero .card-head .pill{margin-inline-start:auto}
.hero-body{display:grid;grid-template-columns:0.8fr 1.45fr;gap:0;flex:1}
.hero-shot{position:relative;background:#0d1b2a;aspect-ratio:16/9;min-height:280px;display:flex;align-items:center;justify-content:center;overflow:hidden}
.hero-shot img{width:100%;height:100%;object-fit:cover;display:block}
.live-badge{position:absolute;top:10px;right:10px;background:#e2262f;color:#fff;border-radius:999px;padding:4px 10px;font-size:11.5px;font-weight:700;display:inline-flex;align-items:center;gap:5px}
.live-badge .dot{background:#fff}
.watch-btn{position:absolute;bottom:10px;left:10px;background:rgba(9,20,34,.78);color:#fff;border-radius:10px;padding:8px 12px;font-size:12.5px;display:inline-flex;align-items:center;gap:6px;min-height:40px}
.hero-stats{display:flex;flex-direction:column;justify-content:center;gap:2px;padding:8px 14px}
.hs{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px dashed var(--line-2)}
.hs:last-child{border-bottom:0}
.hs-k{display:inline-flex;align-items:center;gap:6px;color:#7386a3;font-size:12.5px}
.hs-v{font-weight:800;color:#102a43;font-size:15px}
.hs-v.ok{color:#12805c}
.hero-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 16px;border-top:1px solid var(--line-2);flex-wrap:wrap}
.chart-card .legend{display:flex;gap:14px;margin:6px 0 4px;font-size:12px;color:#4a5b73}
.chart-card .chart{margin-top:auto}
.lg{display:inline-flex;align-items:center;gap:6px}
.lg::before{content:'';width:9px;height:9px;border-radius:50%;display:inline-block}
.lg.speed::before{background:#1877f2}
.lg.fps::before{background:#f59e0b}
.chart{width:100%;height:auto;display:block}
.chart .grid{stroke:#e8eef6;stroke-width:1}
.chart .axis{fill:#93a4b8;font-size:9px}
.chart .ln{fill:none;stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round}
.chart .ln.speed{stroke:#1877f2}
.chart .ln.fps{stroke:#f59e0b}
.chart-now{display:flex;gap:8px;justify-content:flex-end;margin-top:6px}
.badge-speed{background:#1877f2;color:#fff;border-radius:8px;padding:3px 8px;font-size:11.5px;font-weight:700}
.badge-fps{background:#f59e0b;color:#fff;border-radius:8px;padding:3px 8px;font-size:11.5px;font-weight:700}
.dash-lists{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;align-items:stretch}
.src-row{display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--line-2)}
.src-row:last-child{border-bottom:0}
.src-ico{width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:0 0 30px}
.src-ico.fb{background:#1877f2;color:#fff}
.src-ico.yt{background:#e2262f;color:#fff}
.src-name{flex:1;font-size:13px}
.src-state{font-size:12px;font-weight:700}
.src-state.on{color:#12805c}
.src-state.off{color:#b42318}
.vid-row{display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line-2)}
.vid-row:last-child{border-bottom:0}
.vid-row img,.vid-noimg{width:86px;height:48px;border-radius:8px;object-fit:cover;background:#e8eef6;flex:0 0 86px}
.vid-t{font-size:12.5px;color:#243b53;line-height:1.5}
.note-row{display:flex;align-items:center;gap:8px;padding:9px 0;border-bottom:1px solid var(--line-2);font-size:12.5px;color:#243b53}
.note-row:last-child{border-bottom:0}
.note-row .note-t{margin-inline-start:auto;color:#93a4b8;font-size:11px}
@media (max-width:1100px){.dash-cards{grid-template-columns:repeat(2,1fr)}.dash-main{grid-template-columns:1fr}.dash-lists{grid-template-columns:1fr}}
@media (max-width:699px){
  .dash-cards{grid-template-columns:repeat(2,1fr);gap:10px}
  .stat-card{padding:12px}
  .sc-value{font-size:20px}
  .hero-body{grid-template-columns:1fr}
  .hero-stats{padding:6px 12px}
  .dash-lists{grid-template-columns:1fr}
}

.lc-thumb{position:relative;border-radius:12px;overflow:hidden;background:linear-gradient(135deg,#16324f,#0b1f36);aspect-ratio:16/9;display:flex;align-items:center;justify-content:center}
.lc-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.lc-thumb .lc-ph{color:#fff;opacity:.55;font-size:12.5px;font-weight:600;text-align:center;padding:0 12px;line-height:1.7;align-items:center;justify-content:center;width:100%;height:100%}
.lc-thumb .lc-shot{width:100%;height:100%;object-fit:cover;display:block}
.lc-badge{position:absolute;top:8px;right:8px;background:var(--red);color:#fff;font-size:11px;font-weight:700;border-radius:999px;padding:3px 10px;display:inline-flex;align-items:center;gap:5px}
.lc-title{font-size:15px;font-weight:800;margin:10px 0 2px;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lc-meta{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--muted)}
.lc-actions{display:flex;gap:8px;margin-top:12px}
.lc-actions .btn{flex:1 1 0}

.readiness{display:flex;flex-direction:column;gap:8px}
.rd-row{display:flex;align-items:center;gap:9px;font-size:13px;color:var(--ink-2);padding:7px 0;border-bottom:1px solid var(--line-2)}
.rd-row:last-child{border-bottom:0}
.rd-row .ico{width:17px;height:17px;flex:0 0 17px}
.rd-row.good .ico{color:var(--green)}
.rd-row.warn .ico{color:#c47f00}
.rd-row.bad .ico{color:var(--red)}
.rd-row span{flex:1 1 auto;min-width:0}

/* ===== عناصر مشتركة ===== */
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:12px}
.stat{background:#fff;border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow);padding:13px 14px;min-width:0;display:flex;flex-direction:column;gap:8px;justify-content:space-between}
.stat-head{font-size:12.5px;color:var(--muted);display:flex;align-items:center;gap:6px;margin:0;white-space:nowrap}
.stat-head .ico{width:15px;height:15px;flex:0 0 15px}
.stat-value{font-size:26px;font-weight:800;font-variant-numeric:tabular-nums;direction:ltr;text-align:right;letter-spacing:.5px;line-height:1.1}
.stat-mid{display:flex;align-items:center;gap:8px;min-width:0}
.stat-note{font-size:11.5px;color:var(--muted);margin:0;line-height:1.4}
.statrow .stat{min-height:108px}
.pill{display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:700;padding:6px 12px;border-radius:999px;background:#eef0f3;color:#475467}
.pill.green{background:var(--green-bg);color:var(--green)}
.pill.amber{background:var(--amber-bg);color:var(--amber)}
.pill.red{background:var(--red-bg);color:#a72a1e}
.pill.blue{background:var(--blue-bg);color:#0b4fc0}
.dot{width:8px;height:8px;border-radius:50%;background:currentColor;display:inline-block;flex:0 0 8px}
.dot.red{background:#e5484d}
.dot.grey{background:#98a2b3}
.banner{display:flex;gap:10px;align-items:flex-start;border-radius:14px;padding:12px 14px;font-size:14px;font-weight:600;margin-bottom:14px;border:1px solid}
.banner .ico{width:20px;height:20px;flex:0 0 20px;margin-top:1px}
.banner b{display:block;font-weight:700}
.banner span{display:block;font-weight:400;font-size:13px;opacity:.9}
.banner.ok{background:var(--green-bg);border-color:var(--green-line);color:#0b5c31}
.banner.err{background:var(--red-bg);border-color:var(--red-line);color:#8f2318}
.banner.info{background:var(--blue-bg);border-color:#cddcff;color:#0b3f9e}
.banner.warn{background:var(--amber-bg);border-color:var(--amber-line);color:#7a5000}
.urlrow{display:flex;align-items:center;gap:8px;min-width:0;justify-content:flex-start}
.url{color:var(--blue);text-decoration:none;font-size:13px;direction:ltr;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:0 1 auto;min-width:0}
.url.none{color:var(--muted);direction:rtl;text-align:right}
.iconbtn{background:#f4f7fc;border:1px solid var(--line);border-radius:10px;width:34px;height:34px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:0 0 34px;color:#475467;padding:0}
.iconbtn:hover{background:#e8eef7}
.iconbtn.ok{color:var(--green);border-color:var(--green-line);background:var(--green-bg)}
.iconbtn-sm{width:28px;height:28px;flex:0 0 28px;border-radius:8px}
.iconbtn-sm .ico{width:15px;height:15px;flex:0 0 15px}
.src-line{display:flex;align-items:center;gap:6px;min-width:0;justify-content:flex-start}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:12px;padding:12px 18px;font-weight:700;font-size:15px;cursor:pointer;font-family:inherit;text-decoration:none;line-height:1.3}
.btn-primary{background:var(--blue);color:#fff;box-shadow:0 6px 16px rgba(31,111,224,.3)}
.btn-primary:hover{background:var(--blue-dark)}
.btn-primary:disabled{background:#b6c6e6;box-shadow:none;cursor:not-allowed}
.btn-danger{background:var(--red);color:#fff}
.btn-ghost{background:#f4f7fc;color:#344054;border:1px solid var(--line)}
.btn-ghost:hover{background:#e9eef5}
.btn-soft{background:var(--blue-bg);color:#0b4fc0;border:1px solid #cddcff}
.btn-block{width:100%}
.btn-sm{padding:8px 13px;font-size:13px;border-radius:10px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.field{min-width:0}
.field>label{display:block;font-size:13px;font-weight:600;color:#344054;margin-bottom:5px}
.field>label .opt{font-weight:400;color:var(--muted);font-size:12px}
.field input[type=text],.field input[type=password],.field select,.field textarea{width:100%;padding:11px 12px;border:1px solid #d3dbe8;border-radius:11px;font:inherit;font-size:15px;background:#fff;color:var(--ink)}
.field input:focus,.field select:focus,.field textarea:focus{outline:2px solid rgba(31,111,224,.22);border-color:var(--blue)}
.field textarea{min-height:76px;resize:vertical}
.hint{font-size:12px;color:var(--muted);margin:5px 0 0;line-height:1.5}
.hint b{font-weight:600;color:#475467}
.hint code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;background:#f2f4f7;border:1px solid var(--line);border-radius:6px;padding:1px 5px;direction:ltr;display:inline-block}
.pickrow{display:flex;align-items:center;gap:8px;margin-top:8px}
.pickrow input[type=datetime-local]{flex:0 0 auto;width:172px;min-width:0;padding:9px 10px;border:1px solid #d3dbe8;border-radius:11px;font:inherit;font-size:13px;background:#fff;color:inherit}
.saved-thumb{display:flex;gap:10px;align-items:center;margin-bottom:10px;padding:8px;border:1px solid #e3e8f2;border-radius:12px;background:#fafbfe}
.saved-thumb img{width:110px;height:62px;object-fit:cover;border-radius:8px;border:1px solid #dde5f1}
.saved-thumb b{font-size:13px}
.vrow{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.file-hidden{position:absolute;width:1px;height:1px;padding:0;margin:0;opacity:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.file-label{display:flex;align-items:center;justify-content:center;gap:8px;background:#f4f7fc;border:1px dashed #c3cbd8;color:#344054;border-radius:11px;padding:12px;font-weight:600;font-size:14px;cursor:pointer}
.file-label:hover{background:#e9eef5}
.file-name{font-size:12px;color:var(--muted);margin:6px 0 0}
.src{display:flex;align-items:flex-start;gap:10px;padding:11px 0;border-bottom:1px solid var(--line-2)}
.src:last-of-type{border-bottom:0}
.src-ico{width:40px;height:40px;border-radius:12px;background:var(--blue-bg);color:var(--blue);display:flex;align-items:center;justify-content:center;flex:0 0 40px}
.src-body{min-width:0;flex:1 1 auto}
.dest-actions{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;flex-wrap:wrap}
.switchline{display:flex;align-items:center;gap:7px;font-size:13px;font-weight:600;color:var(--ink-2);cursor:pointer;user-select:none;white-space:nowrap}
.switchline input{width:18px;height:18px;accent-color:var(--blue);margin:0}
.switchline.off{color:#98a2b3}
.legs{display:flex;flex-direction:column;gap:6px;margin:10px 0 0}
.leg{display:flex;align-items:center;gap:8px;font-size:13.5px;border:1px solid var(--line);border-radius:11px;padding:9px 12px;background:#fff}
.leg b{font-weight:700}
.leg span{color:#475467}
.leg.good{border-color:#b7e4c7;background:#f2fbf5}
.leg.bad{border-color:#f3b4b4;background:#fdf2f2}
.leg.bad span{color:#b42318;font-weight:600}
.leg.idle{background:#f7f8fa}
.leg.warn{border-color:var(--amber-line);background:#fffaf0}
.leg.warn span{color:#7a5000;font-weight:600}
.progbar{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11.5px;color:#475467}
.progbar b{color:var(--ink-2)}
.hist{width:100%;border-collapse:collapse;font-size:12.5px}
.hist th,.hist td{text-align:right;padding:7px 8px;border-bottom:1px solid var(--line);white-space:nowrap}
.hist th{color:#667085;font-weight:700;font-size:11.5px}
.hist td.wrap{white-space:normal}
.scrollx{overflow-x:auto}
.src-name{font-weight:700;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.src-url{font-size:12px;color:var(--muted);direction:ltr;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:52ch}
.src-actions{display:flex;gap:6px;flex:0 0 auto;margin-inline-start:6px}
.src>form{flex:0 0 auto}
.kv{margin-top:4px;font-size:12px;color:var(--muted);display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center}
.kv b{font-weight:600;color:var(--ink-2)}
.kv .mono{direction:ltr;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
details.edit{margin-top:8px}
details.edit summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--blue);font-weight:700}
details.edit summary::-webkit-details-marker{display:none}
details.edit .editbox{margin-top:10px;background:#f8fafc;border:1px solid var(--line);border-radius:12px;padding:12px}
.danger{color:#a72a1e!important}
.empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;padding:22px 14px;border:1px dashed #d3dae5;border-radius:14px;background:#fbfcfe}
.empty .empty-ico{width:44px;height:44px;border-radius:13px;background:#eef4ff;color:var(--blue);display:flex;align-items:center;justify-content:center;margin-bottom:2px}
.empty .empty-t{font-size:14px;font-weight:700;color:var(--ink-2)}
.empty .empty-d{font-size:12.5px;color:var(--muted);max-width:44ch;line-height:1.6}
.empty .btn{margin-top:8px}
pre.log{background:#0b1f36;color:#cbd5e1;border-radius:12px;padding:12px;font-size:11.5px;line-height:1.55;max-height:260px;overflow:auto;direction:ltr;text-align:left;white-space:pre-wrap;word-break:break-all;margin:0}
.log-empty{color:var(--muted);font-size:13px;margin:0}
.chip{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:#475467;background:#f5f7fa;border:1px solid var(--line);border-radius:999px;padding:5px 10px}
.chip .ico{width:14px;height:14px;flex:0 0 14px}
.chip.warn{background:var(--amber-bg);border-color:var(--amber-line);color:#7a5000}
.chip.ok{background:var(--green-bg);border-color:var(--green-line);color:#0b5c31}
.chip.blue{background:var(--blue-bg);border-color:#cddcff;color:#0b4fc0}
.chanline{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:13px;color:#475467}
.tokline{margin-top:8px}
.tokline summary{list-style:none;cursor:pointer;font-size:12.5px;color:var(--blue);font-weight:700;display:inline-flex;align-items:center;gap:6px}
.tokline summary::-webkit-details-marker{display:none}
.tokline input{width:100%;margin-top:8px;padding:10px;border:1px solid #d3dbe8;border-radius:10px;font-size:12px;direction:ltr;background:#fff;color:var(--ink)}
#stopbox{display:flex;justify-content:flex-start}
#stopbox form{width:auto!important}
.moderow{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.radios{display:flex;gap:8px;flex-wrap:wrap;margin-top:4px}
.radio{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:12px;padding:10px 13px;font-size:14px;font-weight:600;background:#fff;cursor:pointer;flex:1 1 108px;min-width:0;color:var(--ink-2)}
.radio input{accent-color:var(--blue);width:17px;height:17px;margin:0;flex:0 0 17px}
.radio:has(input:checked){border-color:var(--blue);background:var(--blue-bg);color:var(--blue-dark)}
.shotwrap{margin:12px 0 2px}
.shotbox{position:relative;max-width:460px}
.shot{width:100%;max-width:460px;height:auto;display:block;border-radius:12px;border:1px solid var(--line);background:#0b0f14;transition:opacity .15s ease}
.shotwrap .hint{margin-top:8px;max-width:460px}
.shotbusy{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:none;align-items:center;gap:7px;padding:7px 14px;border-radius:999px;background:rgba(11,15,20,.84);color:#fff;font-size:13px;font-weight:600;white-space:nowrap;pointer-events:none}
.shotbox.is-busy .shot{opacity:.5}
.shotbox.is-busy .shotbusy{display:flex}
.shotbusy i{width:7px;height:7px;border-radius:50%;background:#fff;opacity:.85;animation:shotpulse 1s ease-in-out infinite}
@keyframes shotpulse{0%,100%{opacity:.25}50%{opacity:.95}}
[hidden]{display:none!important}
.src.just{background:var(--blue-bg);transition:background .2s}
.okline{color:#067647;font-weight:600}
.errline{color:#b42318;font-weight:600}
.ovtoast{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:80;max-width:calc(100% - 24px);padding:11px 16px;border-radius:12px;background:#7a1d1d;color:#fff;font-size:14px;font-weight:600;box-shadow:0 10px 26px rgba(0,0,0,.28);display:none}
.ovtoast.show{display:block}
.tick-edit{display:flex;align-items:center;gap:6px;flex:1 1 auto;min-width:0}
.tick-edit input[type=text]{width:100%;padding:9px 11px;border:1px solid #d3dbe8;border-radius:10px;font:inherit;font-size:14px;background:#fff;color:var(--ink);min-width:0}
.tick-edit input[type=text]:focus{outline:2px solid rgba(31,111,224,.22);border-color:var(--blue)}
.clearrow{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.clearrow form,.src form{width:auto;flex:0 0 auto}
.authbox{display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:space-between}
.subcard{margin-top:12px;border:1px solid var(--line);border-radius:14px;padding:13px;background:#f8fafd}
.subcard h3{font-size:13.5px;margin:0 0 4px;display:flex;align-items:center;gap:8px;color:var(--ink-2)}
.subcard h3 .ico{width:16px;height:16px;flex:0 0 16px;color:var(--blue)}
.copybox{display:flex;gap:8px;align-items:center;margin-top:8px}
.copybox input{flex:1;min-width:0;padding:10px;border:1px solid #d3dbe8;border-radius:10px;font-size:12px;direction:ltr;background:#fff;color:var(--ink)}
.foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:11.5px;color:var(--muted);padding:10px 4px 18px;border-top:1px solid var(--line);margin-top:6px}
.foot .foot-tag{color:var(--blue);font-weight:700}
.login-wrap{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px 16px;background:radial-gradient(120% 100% at 80% 0%,#dbe7fb 0%,var(--bg) 60%)}
.login-card{width:100%;max-width:420px}
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}
.cards3{display:grid;grid-template-columns:1fr 1fr 2fr;gap:12px;margin-bottom:14px}

@media (max-width:1100px){
  .statrow{grid-template-columns:1fr 1fr}
  .homerow,.homerow.two{grid-template-columns:1fr 1fr}
  .homerow.two .hero{grid-column:1 / -1;order:-1}
}
@media (max-width:900px){
  .side{position:fixed;top:0;bottom:0;right:0;width:272px;height:100vh;transform:translateX(100%);transition:transform .22s ease;box-shadow:-8px 0 30px rgba(9,22,40,.28)}
  body.side-open .side{transform:none}
  body.side-open .scrim{display:block}
  .hamburger{display:inline-flex}
  .main{padding:12px 12px 24px}
  .topbar{height:58px;padding:0 12px}
  .tabbar{padding:10px 12px 0;gap:6px}
  .statrow,.homerow,.homerow.two,.tiles{grid-template-columns:1fr 1fr}
  .homerow.two .hero{grid-column:1 / -1;order:-1}
  .grid2{grid-template-columns:1fr}
  .steps{grid-template-columns:1fr}
  .cards3{grid-template-columns:1fr}
  .acct-name{max-width:30vw}
  .hero-t{font-size:21px}
  .statcard{min-height:88px;padding:12px}
  .statcard .sc-num{font-size:24px}
  .statcard .sc-ico{width:40px;height:40px;flex:0 0 40px}
  .statcard .sc-ico .ico{width:20px;height:20px;flex:0 0 20px}
  #stopbox form{width:100%!important}
  /* لوحة التنبيهات على الموبايل: بتفتح جوه الشاشة تحت الجرس، مش بتتقطع ولا بتخرج بره */
  .bell-panel{position:fixed;top:64px;right:10px;left:10px;width:auto;max-width:none;max-height:calc(100vh - 84px);overflow-y:auto;overscroll-behavior:contain;z-index:120}
  .bb{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:10.5px;color:#7386a3;min-height:48px;justify-content:center}
  .bb.on{color:#1c4f9c;font-weight:700}
  .main{padding-bottom:72px}
  /* أهداف اللمس: ٤٤ بكسل على الأقل من غير ما الشكل يكبر */
  .btn-sm,.btn.btn-sm{min-height:44px;padding-top:10px;padding-bottom:10px}
  .iconbtn{position:relative}
  .iconbtn::after{content:'';position:absolute;inset:-11px;min-width:44px;min-height:44px}
  .vrow a,.clearrow a,.src-line a,.lc-meta a{display:inline-flex;align-items:center;min-height:44px}
  input[type=checkbox],input[type=radio]{width:22px;height:22px;flex:0 0 22px}
  /* القيم الطويلة: بتتقري كاملة بدل ما تتقص في نص الكلمة */
  .src-url,.url,.lc-meta .url,.kv .mono{display:block;max-width:100%;overflow-x:auto;overflow-y:hidden;white-space:nowrap;text-overflow:clip;-webkit-overflow-scrolling:touch}
  input[type=text],input[type=password],input[type=url]{text-overflow:ellipsis}
  /* الزر الأساسي في الجدولة يبقى أول حاجة في الفورم على الموبايل، فوق الطية */
  #schedule-card form{display:flex;flex-direction:column}
  #schedule-card form .btn-primary{order:-1;width:100%;margin:0 0 12px}
  .bell-panel h4{position:sticky;top:0;background:#fff;padding:4px 4px 8px;margin:0 0 6px;z-index:1}
}
@media (max-width:520px){
  .homerow,.homerow.two,.tiles{grid-template-columns:1fr}
  .statrow{grid-template-columns:1fr 1fr;gap:10px}
  .statcard{padding:11px 12px;min-height:80px}
  .statcard .sc-num{font-size:21px}
  .statcard .sc-lbl{font-size:11px}
  .statcard .sc-ico{width:34px;height:34px;flex:0 0 34px}
  .statcard .sc-ico .ico{width:17px;height:17px;flex:0 0 17px}
  .statrow .stat{min-height:0}
}
`;

// تاب واحد لكل شغلة. الحالة وزرار البدء في الشريط فوق، مش جوه تاب.
const NAV = [
  { key: 'live', href: '/', icon: 'home', label: 'الحالة والسجل' },
  { key: 'sources', href: '/source', icon: 'sources', label: 'المصدر' },
  { key: 'channels', href: '/channels', icon: 'youtube', label: 'الوجهات' },
  { key: 'overlay', href: '/overlay', icon: 'church', label: 'اللوجو والشريط' },
  { key: 'standby', href: '/standby', icon: 'pause', label: 'شاشة الانتظار' },
  { key: 'schedule', href: '/schedule', icon: 'clock', label: 'الجدولة' },
  { key: 'settings', href: '/settings', icon: 'settings', label: 'الإعدادات' }
];

// التابات اللي في الشريط الأفقي فوق المحتوى
const TABS = ['live', 'sources', 'channels', 'overlay', 'standby', 'schedule', 'settings'];

function relTime(iso) {
  const t = new Date(iso).getTime();
  if (!t || Number.isNaN(t)) return '';
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return 'الآن';
  if (m < 60) return m === 1 ? 'قبل دقيقة' : m === 2 ? 'قبل دقيقتين' : m < 11 ? 'قبل ' + m + ' دقائق' : 'قبل ' + m + ' دقيقة';
  const h = Math.floor(m / 60);
  if (h < 24) return h === 1 ? 'قبل ساعة' : h === 2 ? 'قبل ساعتين' : h < 11 ? 'قبل ' + h + ' ساعات' : 'قبل ' + h + ' ساعة';
  const d = Math.floor(h / 24);
  return d === 1 ? 'قبل يوم' : d === 2 ? 'قبل يومين' : d < 11 ? 'قبل ' + d + ' أيام' : 'قبل ' + d + ' يوم';
}

// التنبيهات اللي بتظهر في الجرس: كلها من حالة اللوحة الحقيقية
function alertsFor({ settings, auth, destinations, status, skipped, tickerError, tickerItems, mode }) {
  const out = [];
  if (status && status.status === 'error') out.push({ kind: 'bad', text: 'آخر بث وقع: ' + (status.error || 'شوف السجل') });
  for (const l of ((status && status.legs) || [])) {
    if (l.status === 'error') out.push({ kind: 'bad', text: 'الوجهة «' + l.name + '» مش راضية تستقبل' });
  }
  const noKey = (destinations || []).filter((d) => !d.hasKey).length;
  if (noKey) out.push({ kind: 'warn', text: noKey === 1 ? 'فيه وجهة من غير مفتاح بث' : 'فيه ' + noKey + ' وجهات من غير مفتاح بث' });
  if (tickerError && tickerError.text) out.push({ kind: 'warn', text: 'الشريط مش بيرسم في وضع «ماشي»، شغال «ثابت»' });
  const skippedN = (skipped || []).length;
  if (skippedN) out.push({ kind: 'warn', text: skippedN === 1 ? 'فيه خبر مش بيترسم على الشريط' : 'فيه ' + skippedN + ' أخبار مش بتترسم' });
  if (mode === 'oauth-needed') out.push({ kind: 'warn', text: 'بيانات جوجل محفوظة والقناة مش مربوطة' });
  if (auth && auth.expiredAt) out.push({ kind: 'bad', text: 'ربط يوتيوب انتهى — اربط القناة تاني من الإعدادات' });
  if (mode === 'none') out.push({ kind: 'warn', text: 'مفيش وجهة ولا مفتاح بث متظبط' });
  if ((tickerItems || []).length && settings && settings.tickerMode !== 'scroll' && settings.tickerMode !== 'fixed') {
    out.push({ kind: 'warn', text: 'الشريط مقفول وفيه أخبار مش هتظهر' });
  }
  if (!out.length) out.push({ kind: 'ok', text: 'كل حاجة تمام' });
  return out;
}

// آخر النشاطات من بيانات اللوحة نفسها (مصادر، وجهات، مستخدمين، بث)
function activityFor({ status, lastBroadcast, sources, destinations, users }) {
  const rows = [];
  const push = (at, text, tone) => { if (at && !Number.isNaN(new Date(at).getTime())) rows.push({ at, text, tone }); };
  if (status && status.startedAt) push(status.startedAt, 'بدأ بث: ' + (status.title || 'بث جديد'), 'green');
  if (lastBroadcast && lastBroadcast.at) push(lastBroadcast.at, 'بث على يوتيوب: ' + (lastBroadcast.title || 'بث'), 'blue');
  for (const s of (sources || [])) push(s.createdAt, 'اتضاف مصدر: ' + s.name, 'lav');
  for (const x of (destinations || [])) push(x.createdAt, 'اتضافت وجهة: ' + x.name, 'blue');
  for (const u of (users || [])) push(u.createdAt, 'اتضاف مستخدم: ' + u.name, 'amber');
  rows.sort((a, b) => new Date(b.at) - new Date(a.at));
  return rows.slice(0, 5);
}

function layout({ title, body, script, active, chan, isFull, mode, userName, role, alerts }) {
  const bare = active === null;
  const list = Array.isArray(alerts) && alerts.length ? alerts : [{ kind: 'ok', text: 'كل حاجة تمام' }];
  const badge = list.filter((a) => a.kind !== 'ok').length;
  const tab = (key) => {
    const n = NAV.find((x) => x.key === key);
    if (!n) return '';
    return `<a class="tab ${active === key ? 'active' : ''}" href="${n.href}"${active === key ? ' aria-current="page"' : ''}>${icon(n.icon)}${esc(n.label)}</a>`;
  };
  const navItem = (n) => `<a class="nav-item ${active === n.key ? 'active' : ''}" href="${n.href}"${active === n.key ? ' aria-current="page"' : ''}>${icon(n.icon)}<span class="nl">${esc(n.label)}</span></a>`;
  const navMain = NAV.slice(0, 5).map(navItem).join('');
  const navRest = NAV.slice(5).map(navItem).join('');

  const side = `<aside class="side" id="side">
  <a class="brand" href="/">
    <img src="/assets/emblem.webp" alt="سوتيريا" width="138" height="92">
    <span class="brand-tag">شاهدون للحق وعاملون للملكوت</span>
  </a>
  <nav class="side-nav" aria-label="أقسام اللوحة">${navMain}<div class="nav-sep"></div>${navRest}
    <a class="nav-item support" href="/log">${icon('bell')}<span class="nl">المساعدة والدعم</span></a>
  </nav>
  <div class="side-foot"><div class="side-card"><img src="/assets/logo-mark.png" alt=""><b>سوتيريا</b><span>خدمة ميديا للكنائس</span></div></div>
</aside>`;

  const top = `<header class="topbar">
  <div class="topbar-side">
    <a class="acct" href="/settings" title="${esc(userName || '')}">
      <span class="acct-av"><img src="/assets/logo-mark.png" alt=""></span>
      <span class="acct-name">${esc(chan && chan.text ? chan.text : 'لوحة البث')}</span>
      ${icon('chevron')}
    </a>
    <details class="bell">
      <summary aria-label="التنبيهات">${icon('bell')}${badge ? `<span class="bell-badge">${badge}</span>` : ''}</summary>
      <div class="bell-panel"><h4>التنبيهات</h4>${list.map((a) => `<div class="bell-row ${a.kind === 'ok' ? 'ok' : a.kind === 'bad' ? 'bad' : 'warn'}">${icon(a.kind === 'ok' ? 'check' : a.kind === 'bad' ? 'alert' : 'warn')}<span>${esc(a.text)}</span></div>`).join('')}</div>
    </details>
  </div>
  <div class="topbar-side">
    ${userName ? `<span class="acct-name" style="font-size:12px;color:#7386a3">${esc(userName)}${role === 'broadcast' ? ' · بث فقط' : ''}</span>` : ''}
    <button class="hamburger" id="burger" type="button" aria-label="القائمة">${icon('menu')}</button>
  </div>
</header>
<div class="tabbar">${TABS.map(tab).join('')}</div>
<nav class="bottombar" aria-label="تنقل سريع">
  <a class="bb ${active === 'live' ? 'on' : ''}" href="/">${icon('home')}<span>الرئيسية</span></a>
  <a class="bb ${active === 'sources' ? 'on' : ''}" href="/source">${icon('sources')}<span>المصادر</span></a>
  <a class="bb ${active === 'overlay' ? 'on' : ''}" href="/overlay">${icon('church')}<span>الشريط واللوجو</span></a>
  <a class="bb ${active === 'channels' ? 'on' : ''}" href="/channels">${icon('youtube')}<span>الوجهات</span></a>
  <a class="bb ${active === 'settings' ? 'on' : ''}" href="/settings">${icon('settings')}<span>الإعدادات</span></a>
</nav>`;

  const shell = `${side}<div class="scrim" id="scrim"></div>
<div class="workspace">
${top}
<main class="main">
${body}
<div class="foot"><span>© 2026 سوتيريا — جميع الحقوق محفوظة</span><span class="foot-tag" id="build-line">بناء ${esc(require('./buildinfo').line())}</span><span class="foot-tag">شاهدون للحق وعاملون للملكوت</span></div>
</main>
</div>`;

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0d2b4e">
<title>${esc(title)}</title>
<link rel="icon" href="/assets/favicon.png" type="image/png">
<link rel="apple-touch-icon" href="/assets/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap" rel="stylesheet">
<style>${CSS}.bottombar{display:none}
@media (max-width:699px){
  .bottombar{display:flex;position:fixed;bottom:0;left:0;right:0;background:#fff;border-top:1px solid var(--line);z-index:90;padding:4px 2px 6px}
  .bb{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:10.5px;color:#7386a3;min-height:48px;justify-content:center}
  .bb.on{color:#1c4f9c;font-weight:700}
}
</style>
</head>
<body data-mode="${esc(mode || 'none')}">
${bare ? `<div class="login-wrap">${body}</div>` : `<div class="shell">${shell}</div>`}
<script>(function(){try{var u=new URL(location.href);if(u.searchParams.has('notice')){u.searchParams.delete('notice');u.searchParams.delete('kind');history.replaceState({},'',u.toString());}}catch(_){}})();</script>
<script>(function(){var b=document.getElementById('burger'),s=document.getElementById('scrim');function close(){document.body.classList.remove('side-open');}if(b){b.addEventListener('click',function(){document.body.classList.toggle('side-open');});}if(s){s.addEventListener('click',close);}document.addEventListener('keydown',function(e){if(e.key==='Escape')close();});var at=document.querySelector('.tabbar .tab.active');if(at&&at.scrollIntoView){try{at.scrollIntoView({inline:'center',block:'nearest'});}catch(_){at.scrollIntoView(false);}}})();</script>
${script ? `<script>${script}</script>` : ''}
</body>
</html>`;
}

const SCRIPT = `
(function () {
  var LABELS = { idle: 'متوقف', starting: 'بيتحضّر', live: 'مباشر', stopping: 'بيوقف', error: 'خطأ' };
  var PILL = { idle: 'grey', starting: 'amber', live: 'green', stopping: 'amber', error: 'red' };
  var el = function (id) { return document.getElementById(id); };
  var pill = el('pill'), pillText = el('pill-text'), elapsed = el('elapsed');
  var logBox = el('log'), logEmpty = el('log-empty');
  var watch = el('watch'), copyBtn = el('copy'), watchNote = el('watch-note');
  var banner = el('banner'), bannerText = el('banner-text');
  var stopBox = el('stopbox'), startCard = el('start-card');
  var legsBox = el('legs');
  var progBox = el('progress');
  var chan = el('chan'), chanText = el('chan-text');
  var bellBadge = document.querySelector('.bell-badge'), bellPanel = document.querySelector('.bell-panel');
  var lcShot = el('lc-shot');
  function escHtml(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var last = null, startedAt = null, lastBusy = null;

  function two(n) { return (n < 10 ? '0' : '') + n; }
  function clockOf(sec) {
    var t = Math.max(0, Math.round(Number(sec) || 0));
    var h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), ss = t % 60;
    return (h ? h + ':' + two(m) : m) + ':' + two(ss);
  }
  function dur(iso) {
    var d = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (d < 0) d = 0;
    return two(Math.floor(d / 3600)) + ':' + two(Math.floor((d % 3600) / 60)) + ':' + two(d % 60);
  }
  function tickDur() { if (startedAt && elapsed) elapsed.textContent = dur(startedAt); }
  setInterval(tickDur, 1000);

  function copyText(text, btn) {
    var done = function () {
      if (!btn) return;
      btn.classList.add('ok');
      setTimeout(function () { btn.classList.remove('ok'); }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () {});
    } else {
      var t = document.createElement('textarea');
      t.value = text; document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); done(); } catch (e) {}
      document.body.removeChild(t);
    }
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var url = watch && watch.getAttribute('href');
      if (!url || url === '#') return;
      copyText(url, copyBtn);
    });
  }

  var copyables = document.querySelectorAll('[data-copy], [data-copy-target]');
  for (var c = 0; c < copyables.length; c++) {
    copyables[c].addEventListener('click', function () {
      var v = this.getAttribute('data-copy');
      var target = this.getAttribute('data-copy-target');
      if (target) { var inp = el(target); if (inp) v = inp.value; }
      if (v) copyText(v, this);
    });
  }

  function render(s) {
    var busy = ['starting', 'connecting', 'live', 'reconnecting', 'stopping'].indexOf(s.status) >= 0;
    if (pill) pill.className = 'pill ' + (PILL[s.status] || 'grey');
    if (pillText) pillText.textContent = LABELS[s.status] || s.status;
    startedAt = busy && s.startedAt ? s.startedAt : null;
    if (elapsed) elapsed.textContent = startedAt ? dur(startedAt) : '00:00:00';
    if (progBox) {
      var pr = s.progress || null;
      var stt = s.stats || {};
      if (!pr) {
        progBox.textContent = busy ? 'بنستنى أول بيانات من الوجهات…' : (s.reason ? s.reason : 'مفيش بث شغال دلوقتي');
      } else {
        var bits = [s.durationSec ? ('اتعرض ' + dur(s.startedAt) + ' من ' + clockOf(s.durationSec)) : ('مدة البث ' + dur(s.startedAt))];
        if (pr.fps) bits.push('إطارات ' + Math.round(pr.fps) + '/ث');
        if (pr.bitrateKbps) bits.push('معدل ' + pr.bitrateKbps + ' ك.ب/ث');
        if (pr.sizeBytes) bits.push('مرسل ' + (Math.round(pr.sizeBytes / 1024 / 1024 * 10) / 10) + ' ميجا');
        if (s.ytLife) bits.push('يوتيوب: ' + s.ytLife);
        if (pr.dropFrames) bits.push('إطارات مفقودة ' + pr.dropFrames);
        bits.push('انقطاعات ' + (stt.disconnects || 0));
        if (stt.attempts) bits.push('محاولات إعادة ' + stt.attempts);
        progBox.textContent = bits.join(' · ');
      }
    }

    if (watch) {
      if (s.watchUrl) {
        watch.href = s.watchUrl;
        watch.textContent = s.watchUrl.replace(/^https?:\\/\\//, '');
        watch.className = 'url';
      } else {
        watch.href = '#';
        watch.className = 'url none';
        watch.textContent = busy
          ? ('شغال على: ' + (s.destinationName || 'القناة'))
          : 'مفيش بث شغال دلوقتي';
      }
    }
    if (copyBtn) copyBtn.style.display = s.watchUrl ? 'inline-flex' : 'none';
    if (watchNote) {
      watchNote.textContent = s.watchUrl
        ? 'ده اللينك اللي تبعته للناس.'
        : (busy ? 'اللينك بيظهر هنا في المسار الكامل، أو من صفحة البث على المنصة.' : 'هيظهر هنا أول ما يبدأ البث.');
    }

    if (banner) {
      if (s.status === 'live') {
        var degraded = (s.legs || []).some(function (x) { return x.status === 'error'; });
        banner.className = degraded ? 'banner warn' : 'banner ok';
        bannerText.innerHTML = '<b></b><span></span>';
        bannerText.firstElementChild.textContent = degraded ? 'البث شغال على بعض الوجهات' : 'تم بدء إعادة البث بنجاح!';
        bannerText.lastElementChild.textContent = s.title ? 'البث شغال دلوقتي: ' + s.title : 'البث شغال على قناتك';
      } else if (s.status === 'error') {
        banner.className = 'banner err';
        bannerText.innerHTML = '<b>حصلت مشكلة في البث</b><span></span>';
        bannerText.lastElementChild.textContent = s.error || 'شوف السجل تحت.';
      } else if (s.status === 'reconnecting') {
        banner.className = 'banner warn';
        bannerText.innerHTML = '<b>بنحاول نرجّع البث</b><span></span>';
        bannerText.lastElementChild.textContent = s.reason || 'انقطع الاتصال، بنعيد المحاولة.';
      } else if (s.status === 'connecting') {
        banner.className = 'banner info';
        bannerText.innerHTML = '<b>بنستنى الوجهات تستقبل البث…</b><span>الحالة هتبقى «مباشر» أول ما البيانات توصل فعلًا.</span>';
      } else if (s.status === 'starting' || s.status === 'stopping') {
        banner.className = 'banner info';
        bannerText.innerHTML = '<b>' + (s.status === 'starting' ? 'بنجهّز البث…' : 'بنقفل البث…') + '</b><span>ثواني وهتلاقي الحالة اتحدثت.</span>';
      } else if (s.status === 'idle' && s.reason && s.endedAt) {
        banner.className = 'banner info';
        bannerText.innerHTML = '<b>آخر بث خلص</b><span></span>';
        bannerText.lastElementChild.textContent = s.reason;
      } else {
        banner.className = 'banner info';
        bannerText.innerHTML = '<b>اللوحة جاهزة للبث</b><span>اختار الوجهة والمصدر، وحدد وقت النهاية لو عايز، ودوس ابدأ البث.</span>';
      }
    }

    if (legsBox) {
      var legs = s.legs || [];
      legsBox.innerHTML = '';
      for (var li = 0; li < legs.length; li++) {
        var l = legs[li];
        var row = document.createElement('div');
        row.className = 'leg ' + (l.status === 'error' ? 'bad' : l.status === 'stopped' ? 'idle' : l.status === 'reconnecting' ? 'warn' : 'good');
        var b = document.createElement('b');
        b.textContent = l.name;
        var sp = document.createElement('span');
        var legLabels = { connecting: 'جاري الاتصال', live: 'متصل', reconnecting: 'بيعيد المحاولة', error: 'خطأ', stopped: 'متوقف' };
        if (l.status === 'error') {
          sp.textContent = 'مش راضي يستقبل: ';
          var code = document.createElement('span');
          code.setAttribute('dir', 'ltr');
          code.textContent = l.error || 'خطأ';
          sp.appendChild(code);
        } else {
          sp.textContent = legLabels[l.status] || l.status;
        }
        row.appendChild(b);
        row.appendChild(sp);
        legsBox.appendChild(row);
      }
    }

    if (stopBox) stopBox.style.display = busy ? 'flex' : 'none';
    if (startCard) {
      // الكارت بيفضل ظاهر أثناء البث (بيانات الفيديو و«طبّق» لازم يكونوا متاحين)، واللي بيتشفي هو بدء بث جديد
      startCard.style.display = '';
      startCard.setAttribute('data-busy', busy ? '1' : '0');
      var startOnly = el('start-only'), startActions = el('start-actions'), ytFields = el('yt-fields');
      if (startOnly) startOnly.style.display = busy ? 'none' : '';
      if (startActions) startActions.style.display = busy ? 'none' : '';
      if (ytFields && busy) ytFields.style.display = '';
      if (busy !== lastBusy) {
        var applyBtn = el('vapply');
        if (applyBtn) {
          applyBtn.disabled = !busy;
          applyBtn.title = busy ? '' : 'مفيش بث شغال دلوقتي — البيانات بتتحفظ وتتطبق على البث الجاي';
        }
        lastBusy = busy;
      }
    }

    // الجرس بيتحدّث مع الحالة، وإلا بيفضل «كل حاجة تمام» والبث واقع
    if (bellPanel && Array.isArray(s.alerts)) {
      var bad = s.alerts.filter(function (a) { return a.kind !== 'ok'; });
      if (bellBadge) {
        bellBadge.textContent = String(bad.length);
        bellBadge.style.display = bad.length ? 'flex' : 'none';
      }
      bellPanel.innerHTML = '<h4>التنبيهات</h4>' + s.alerts.map(function (a) {
        var cls = a.kind === 'ok' ? 'ok' : (a.kind === 'bad' ? 'bad' : 'warn');
        return '<div class="bell-row ' + cls + '"><span>' + escHtml(a.text) + '</span></div>';
      }).join('');
    }

    // صورة البث في الكارت بتتحدث لوحدها، وإلا بتفضل صورة اللحظة اللي اتفتحت فيها الصفحة
    if (lcShot) {
      var nowMs = Date.now();
      var lastAt = Number(lcShot.getAttribute('data-at') || 0);
      if (!lastAt || nowMs - lastAt > 12000) {
        lcShot.setAttribute('data-at', String(nowMs));
        lcShot.src = '/overlay/preview.png?v=' + nowMs.toString(36);
      }
    }

    if (logBox) {
      if (s.log && s.log.length) {
        logBox.textContent = s.log.join('\\n');
        logBox.style.display = 'block';
        if (logEmpty) logEmpty.style.display = 'none';
        logBox.scrollTop = logBox.scrollHeight;
      } else {
        logBox.style.display = 'none';
        if (logEmpty) logEmpty.style.display = 'block';
      }
    }

    if (chan && s.auth) {
      var nm = chan.getAttribute('data-name') || '';
      if (s.auth.expiredAt) {
        chan.className = 'chan off';
        if (chanText) chanText.textContent = 'ربط يوتيوب انتهى — اربط تاني';
      } else if (s.auth.connected) {
        chan.className = 'chan';
        if (chanText) chanText.textContent = s.auth.channelTitle || nm || 'قناة مربوطة';
      } else if (nm) {
        chan.className = 'chan';
        if (chanText) chanText.textContent = nm;
      } else {
        chan.className = 'chan off';
        if (chanText) chanText.textContent = 'قناة غير مربوطة';
      }
    }

    if (last && last !== s.status && (s.status === 'idle' || s.status === 'error') && (last === 'stopping' || last === 'live' || last === 'reconnecting')) {
      setTimeout(function () { location.reload(); }, 800);
    }
    last = s.status;
  }

  function poll() {
    fetch('/api/status', { headers: { accept: 'application/json' }, cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(render)
      .catch(function () {});
  }
  if (pill) { poll(); setInterval(poll, 3000); }

  var srcTest = el('src-test'), srcTestOut = el('src-test-out'), srcSel = el('source_id');
  if (srcTest && srcSel) {
    srcTest.addEventListener('click', function () {
      srcTestOut.className = 'hint';
      srcTestOut.textContent = 'بفحص المصدر… (ممكن ياخد ٢٠ ثانية)';
      srcTest.disabled = true;
      var body = new URLSearchParams();
      body.set('source_id', srcSel.value);
      fetch('/source/test', { method: 'POST', body: body, credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          srcTest.disabled = false;
          if (!j.ok) { srcTestOut.className = 'hint res-bad'; srcTestOut.textContent = 'المصدر مش جاهز: ' + (j.reason || 'سبب غير معروف'); return; }
          var t = ['المصدر شغال'];
          if (j.video) t.push('صورة ' + (j.video.codec || '') + (j.video.width ? ' ' + j.video.width + '×' + j.video.height : '') + (j.video.fps ? ' · ' + Math.round(j.video.fps) + ' إطار/ث' : ''));
          if (j.audio) t.push('صوت ' + (j.audio.codec || '') + (j.audio.sampleRate ? ' ' + j.audio.sampleRate + ' هرتز' : ''));
          if (!j.audio) t.push('مفيش صوت في المصدر');
          if (j.frames) t.push('وصل ' + j.frames + ' إطار في ' + Math.round(j.seconds || 0) + ' ث');
          srcTestOut.className = 'hint res-ok';
          srcTestOut.textContent = t.join(' · ');
        })
        .catch(function () { srcTest.disabled = false; srcTestOut.className = 'hint res-bad'; srcTestOut.textContent = 'الفحص فشل، جرّب تاني'; });
    });
  }

  var thumb = el('thumb-input'), thumbName = el('file-name');
  if (thumb && thumbName) {
    thumb.addEventListener('change', function () {
      if (thumb.files && thumb.files.length) {
        var f = thumb.files[0];
        thumbName.textContent = 'الصورة المختارة: ' + f.name + ' (' + Math.round(f.size / 1024) + ' كيلوبايت)';
      } else {
        thumbName.textContent = 'مفيش صورة مختارة';
      }
    });
  }
  var destSel = el('destination_id');
  if (destSel) {
    var syncDest = function () {
      var opt = destSel.options[destSel.selectedIndex];
      var plat = opt ? opt.getAttribute('data-platform') : '';
      var card = el('start-card');
      var live = !!(card && card.getAttribute('data-busy') === '1');
      var yt = live || (plat === 'youtube' && document.body.getAttribute('data-mode') === 'full');
      var block = el('yt-fields'), note = el('dest-note');
      if (block) block.style.display = yt ? '' : 'none';
      if (note) {
        note.style.display = yt ? 'none' : '';
        var t = el('dest-note-title'), b = el('dest-note-body');
        if (t) t.textContent = plat === 'facebook' ? 'العنوان والصورة بيتظبطوا من فيسبوك' : 'الوضع: دفع مباشر';
        if (b) b.textContent = plat === 'facebook'
          ? 'فيسبوك مش بيدعم رفع العنوان والصورة من برة، فظبطهم في صفحة البث على فيسبوك قبل ما تبدأ.'
          : 'اللوحة هتبث على الوجهة دي على طول. العنوان والوصف والخصوصية والصورة بتتظبطوا من المنصة نفسها.';
      }
    };
    destSel.addEventListener('change', syncDest);
  }
  var platSel = el('d-platform'), serverInput = el('d-server');
  if (platSel && serverInput) {
    var servers = { youtube: 'rtmps://a.rtmp.youtube.com:443/live2/', facebook: 'rtmps://live-api-s.facebook.com:443/rtmp/' };
    platSel.addEventListener('change', function () {
      var v = serverInput.value.trim();
      if (!v || v === servers.youtube || v === servers.facebook) serverInput.value = servers[platSel.value] || '';
    });
  }
  var pick = el('end_at_pick'), endText = el('end_at_text');
  if (pick && endText) {
    pick.addEventListener('change', function () {
      if (pick.value) endText.value = pick.value.replace('T', ' ').slice(0, 16);
    });
  }
})();
`;

// صفحة القنوات: تشغيل/إيقاف وجهة، وحفظ المفتاح، من غير ما الصفحة تترجع تتعبأ
const CHANNELS_SCRIPT = `
(function () {
  function post(url, data, cb) {
    var body = new URLSearchParams();
    Object.keys(data).forEach(function (k) { body.append(k, data[k]); });
    fetch(url, { method: 'POST', body: body, credentials: 'same-origin', headers: { accept: 'application/json' } })
      .then(function (r) {
        if (r.redirected) { window.location.href = r.url; return null; }
        return r.json().catch(function () { return { ok: false, error: 'مش قادر أحفظ دلوقتي، جرب تاني' }; });
      })
      .then(function (r) { if (r) cb(r); }, function () { cb({ ok: false, error: 'مفيش اتصال، جرب تاني' }); });
  }

  function say(msg, bad) {
    var box = document.getElementById('chan-msg');
    if (!box) return;
    box.textContent = msg;
    box.className = 'hint ' + (bad ? 'errline' : 'okline');
    box.style.display = 'block';
    clearTimeout(say.t);
    say.t = setTimeout(function () { box.style.display = 'none'; }, 4000);
  }

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || t.type !== 'checkbox' || !t.getAttribute('data-dest-toggle')) return;
    var id = t.getAttribute('data-dest-toggle');
    var on = t.checked;
    var label = t.parentNode ? t.parentNode.querySelector('span') : null;
    if (label) label.textContent = on ? 'هياخد البث' : 'مقفول';
    post('/destinations/toggle', { id: id, enabled: on ? '1' : '0' }, function (r) {
      if (!r.ok) {
        t.checked = !on;
        if (label) label.textContent = !on ? 'هياخد البث' : 'مقفول';
        say(r.error, true);
        return;
      }
      say(on ? 'الوجهة دي هتاخد البث مع الباقي' : 'الوجهة دي مقفولة، مش هتاخد البث', false);
    });
  });

  function saveKey(input) {
    if (!input || !input.getAttribute) return;
    var id = input.getAttribute('data-dest-key');
    var val = (input.value || '').trim();
    if (!id || !val) return;
    input.disabled = true;
    post('/destinations/key', { id: id, key: val }, function (r) {
      input.disabled = false;
      if (!r.ok) { say(r.error, true); input.focus(); return; }
      input.value = '';
      say('مفتاح البث اتحفظ', false);
    });
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    var btn = t && t.closest ? t.closest('[data-dest-key-save]') : null;
    if (!btn) return;
    var id = btn.getAttribute('data-dest-key-save');
    saveKey(document.querySelector('[data-dest-key="' + id + '"]'));
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t && t.getAttribute && t.getAttribute('data-dest-key')) saveKey(t);
  });

  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if (e.key !== 'Enter') return;
    if (t && t.getAttribute && t.getAttribute('data-dest-key')) { e.preventDefault(); saveKey(t); }
  });
})();
`;

// صفحة الشريط: كل حاجة بتتطبق في مكانها من غير ما الصفحة تترجع تتعبأ
const OVERLAY_SCRIPT = `
(function () {
  var shot = document.getElementById('shot');
  var box = document.getElementById('shotbox');
  var tickList = document.getElementById('tickList');
  var tickEmpty = document.getElementById('tickEmpty');
  var rowTpl = document.getElementById('rowTpl');
  var warn = document.getElementById('tickerWarn');
  var warnT = document.getElementById('tickerWarnT');
  var skipWarn = document.getElementById('skipWarn');
  var skipT = document.getElementById('skipWarnT');
  var skipD = document.getElementById('skipWarnD');
  var toastEl = null, toastTimer = null, shotTimer = null, busyTimer = null, shotSeq = 0;
  var saved = {};

  ['logo_position', 'logo_size', 'ticker_mode', 'ticker_direction', 'banner_mode', 'banner_seconds'].forEach(function (f) {
    var r = document.querySelector('input[name="' + f + '"]:checked');
    if (r) saved[f] = r.value;
  });

  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'ovtoast';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg || 'حصلت مشكلة، جرب تاني';
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 3200);
  }

  function busy(on) {
    if (!box) return;
    box.classList.toggle('is-busy', !!on);
    clearTimeout(busyTimer);
    if (on) busyTimer = setTimeout(function () { busy(false); }, 10000);
  }

  function refresh(delay) {
    if (!shot) return;
    clearTimeout(shotTimer);
    shotTimer = setTimeout(function () {
      var my = ++shotSeq;
      shot.setAttribute('data-seq', my);
      busy(true);
      shot.src = '/overlay/preview.png?v=' + Date.now().toString(36);
    }, delay == null ? 140 : delay);
  }
  if (shot) {
    shot.addEventListener('load', function () {
      if (Number(shot.getAttribute('data-seq')) === shotSeq) busy(false);
    });
    shot.addEventListener('error', function () {
      if (Number(shot.getAttribute('data-seq')) !== shotSeq) return;
      busy(false);
      toast('مش قادر أرسم المعاينة، جرب تاني');
    });
  }

  function post(url, data, cb) {
    var body = new URLSearchParams();
    Object.keys(data).forEach(function (k) { body.append(k, data[k]); });
    body.append('_json', '1');
    fetch(url, { method: 'POST', body: body, credentials: 'same-origin', headers: { accept: 'application/json' } })
      .then(function (r) {
        if (r.redirected) { window.location.href = r.url; return null; }
        return r.json().catch(function () { return { ok: false, error: 'مش قادر أحفظ دلوقتي، جرب تاني' }; });
      })
      .then(function (r) { if (r) cb(r); }, function () { cb({ ok: false, error: 'مفيش اتصال، جرب تاني' }); });
  }

  function countItems() { return tickList ? tickList.querySelectorAll('.src').length : 0; }

  function countWord(n) { return n === 1 ? 'خبر واحد' : n === 2 ? 'خبرين' : n + ' أخبار'; }

  function modeNow() {
    var r = document.querySelector('input[name=ticker_mode]:checked');
    return r ? r.value : '';
  }

  function checkMode(mode) {
    var r = document.querySelector('input[name=ticker_mode][value="' + mode + '"]');
    if (r && !r.checked) { r.checked = true; saved.ticker_mode = mode; }
  }

  function syncTickerWarn(mode) {
    if (!warn) return;
    var n = countItems();
    var off = mode !== 'scroll' && mode !== 'fixed';
    warn.hidden = !(n > 0 && off);
    if (warnT) warnT.textContent = 'الشريط مقفول وفيه ' + countWord(n);
  }

  function syncSkipped(list) {
    if (!skipWarn) return;
    list = list || [];
    if (!list.length) { skipWarn.hidden = true; return; }
    skipWarn.hidden = false;
    if (skipT) skipT.textContent = list.length === 1 ? 'فيه خبر مش بيترسم' : 'فيه ' + list.length + ' أخبار مش بتترسم';
    if (skipD) {
      skipD.textContent = 'الشريط شغال بباقي الأخبار، والخبر ده مش ظاهر عليه: '
        + list.map(function (x) { return '«' + x.text + '»'; }).join('، ')
        + '. عدّله أو امسحه وأضيفه تاني.';
    }
  }

  function addRow(item) {
    if (!rowTpl || !tickList || !item) return null;
    var row = rowTpl.firstElementChild.cloneNode(true);
    var ids = row.querySelectorAll('input[name=id]');
    for (var i = 0; i < ids.length; i++) ids[i].value = item.id;
    var tx = row.querySelector('input[name=text]');
    if (tx) tx.value = item.text;
    tickList.appendChild(row);
    if (tickEmpty) tickEmpty.hidden = true;
    return row;
  }

  function flash(row) {
    if (!row || !row.classList) return;
    row.classList.add('just');
    setTimeout(function () { row.classList.remove('just'); }, 800);
  }

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || t.type !== 'radio' || !t.getAttribute('data-set')) return;
    var field = t.getAttribute('data-set');
    var value = t.value;
    if (field === 'ticker_mode') syncTickerWarn(value);
    busy(true);
    post('/overlay/set', { field: field, value: value }, function (r) {
      if (!r.ok) {
        toast(r.error);
        var back = document.querySelector('input[name="' + field + '"][value="' + saved[field] + '"]');
        if (back) back.checked = true;
        if (field === 'ticker_mode') syncTickerWarn(saved[field]);
        busy(false);
        return;
      }
      saved[field] = value;
      refresh(120);
    });
  });

  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || !f.getAttribute) return;
    var action = f.getAttribute('action') || '';
    if (action === '/overlay/items/add') {
      e.preventDefault();
      if (f.dataset.busy === '1') return;
      var input = f.querySelector('input[name=text]');
      var text = input ? input.value.trim() : '';
      if (!text) { toast('اكتب الخبر الأول'); if (input) input.focus(); return; }
      f.dataset.busy = '1';
      post(action, { text: text }, function (r) {
        f.dataset.busy = '';
        if (!r.ok) { toast(r.error); if (input) input.focus(); return; }
        addRow(r.item);
        if (input) { input.value = ''; input.focus(); }
        if (r.tickerMode) checkMode(r.tickerMode);
        syncTickerWarn(r.tickerMode || modeNow());
        syncSkipped(r.skipped);
        refresh(150);
      });
      return;
    }
    if (action === '/overlay/items/save') {
      e.preventDefault();
      if (f.dataset.busy === '1') return;
      var idIn = f.querySelector('input[name=id]');
      var tx = f.querySelector('input[name=text]');
      var body = tx ? tx.value.trim() : '';
      if (!body) { toast('اكتب الخبر الأول'); if (tx) tx.focus(); return; }
      f.dataset.busy = '1';
      post(action, { id: idIn ? idIn.value : '', text: body }, function (r) {
        f.dataset.busy = '';
        if (!r.ok) { toast(r.error); return; }
        flash(f.closest ? f.closest('.src') : null);
        syncSkipped(r.skipped);
        refresh(150);
      });
      return;
    }
    if (action === '/overlay/items/delete') {
      e.preventDefault();
      if (f.dataset.busy === '1') return;
      var idIn2 = f.querySelector('input[name=id]');
      var row = f.closest ? f.closest('.src') : null;
      f.dataset.busy = '1';
      post(action, { id: idIn2 ? idIn2.value : '' }, function (r) {
        f.dataset.busy = '';
        if (!r.ok) { toast(r.error); return; }
        if (row && row.parentNode) row.parentNode.removeChild(row);
        if (tickEmpty) tickEmpty.hidden = countItems() > 0;
        syncTickerWarn(modeNow());
        syncSkipped(r.skipped);
        refresh(150);
      });
      return;
    }
  });
})();
`;

// حالة كل وجهة على حدة: يوتيوب وفيسبوك
function legsBlock(status) {
  const legs = (status && status.legs) || [];
  if (!legs.length) return '<div class="legs" id="legs"></div>';
  return '<div class="legs" id="legs">' + legs.map((l) => `<div class="leg ${legClass(l.status)}">
    <b>${esc(l.name)}</b><span>${l.status === 'error' ? 'مش راضي يستقبل: <span dir="ltr">' + esc(l.error || 'خطأ') + '</span>' : esc(LEG_LABELS[l.status] || l.status)}</span>
  </div>`).join('') + '</div>';
}

function bannerFor(status) {
  if (status.status === 'live') {
    const degraded = ((status.legs || []).some((l) => l.status === 'error'));
    if (degraded) {
      return `<div class="banner warn" id="banner">${icon('warn')}<div id="banner-text"><b>البث شغال على بعض الوجهات</b><span>${esc(status.title ? 'البث شغال دلوقتي: ' + status.title : 'فيه وجهة واقعة، والباقي شغال.')} شوف حالة كل وجهة تحت.</span></div></div>`;
    }
    return `<div class="banner ok" id="banner">${icon('check')}<div id="banner-text"><b>تم بدء إعادة البث بنجاح!</b><span>${status.title ? 'البث شغال دلوقتي: ' + esc(status.title) : 'البث شغال على قناتك'}</span></div></div>`;
  }
  if (status.status === 'error') {
    return `<div class="banner err" id="banner">${icon('alert')}<div id="banner-text"><b>حصلت مشكلة في البث</b><span>${esc(status.error || 'شوف السجل تحت.')}</span></div></div>`;
  }
  if (status.status === 'reconnecting') {
    return `<div class="banner warn" id="banner">${icon('warn')}<div id="banner-text"><b>بنحاول نرجّع البث</b><span>${esc(status.reason || 'انقطع الاتصال، بنعيد المحاولة.')}</span></div></div>`;
  }
  if (status.status === 'connecting') {
    return `<div class="banner info" id="banner">${icon('info')}<div id="banner-text"><b>بنستنى الوجهات تستقبل البث…</b><span>الحالة هتبقى «مباشر» أول ما البيانات توصل فعلًا.</span></div></div>`;
  }
  if (status.status === 'starting' || status.status === 'stopping') {
    return `<div class="banner info" id="banner">${icon('info')}<div id="banner-text"><b>${status.status === 'starting' ? 'بنجهّز البث…' : 'بنقفل البث…'}</b><span>ثواني وهتلاقي الحالة اتحدثت.</span></div></div>`;
  }
  if (status.status === 'idle' && status.reason && status.endedAt) {
    return `<div class="banner info" id="banner">${icon('info')}<div id="banner-text"><b>آخر بث خلص</b><span>${esc(status.reason)}</span></div></div>`;
  }
  return `<div class="banner info" id="banner">${icon('info')}<div id="banner-text"><b>اللوحة جاهزة للبث</b><span>اختار الوجهة والمصدر، وحدد وقت النهاية لو عايز، ودوس ابدأ البث.</span></div></div>`;
}

const MODE_INFO = {
  full: { label: 'المسار الكامل', pill: 'green', hint: 'اللوحة بتعمل حدث البث على يوتيوب وترفع العنوان والصورة تلقائي.' },
  direct: { label: 'دفع مباشر بمفتاح البث', pill: 'blue', hint: 'بيبث على طول بمفتاح البث من غير YouTube API. العنوان والوصف والصورة بتتظبط من YouTube Studio.' },
  'oauth-needed': { label: 'ناقص إذن جوجل', pill: 'amber', hint: 'بيانات جوجل محفوظة، بس محتاج تربط القناة مرة واحدة.' },
  none: { label: 'مش متظبط', pill: 'red', hint: 'حط مفتاح بث أو بيانات جوجل عشان تقدر تبث.' }
};

function endTimeField(now) {
  return `<div class="field">
        <label for="end_at_text">٣. وقت النهاية <span class="opt">(اختياري — بتوقيت القاهرة)</span></label>
        <input type="text" name="end_at" id="end_at_text" inputmode="numeric" autocomplete="off" dir="ltr" placeholder="2026-12-15 21:30">
        <div class="pickrow">
          <input type="datetime-local" id="end_at_pick" aria-label="اختيار وقت النهاية من التقويم">
          <span class="hint" style="margin:0">أو اختار من التقويم</span>
        </div>
        <p class="hint">السنة-الشهر-اليوم ثم الساعة:الدقيقة. سيبها فاضية لو عايز توقفه بإيدك. الساعة دلوقتي: <b>${esc(now)}</b></p>
      </div>`;
}

function emptyState({ iconName, title, text, cta }) {
  return `<div class="empty">
    <div class="empty-ico">${icon(iconName || 'info')}</div>
    <div class="empty-t">${esc(title)}</div>
    <div class="empty-d">${esc(text)}</div>
    ${cta ? `<a class="btn btn-ghost btn-sm" href="${cta.href}">${icon(cta.iconName || 'plus')}${esc(cta.text)}</a>` : ''}
  </div>`;
}

// صورة كارت «البث الحالي»: طول ما فيه بث، بنعرض صورة المصدر نفسها اللي بترسمها
// /overlay/preview.png (نفس اللي صفحة اللوجو بتعرضه)، وإلا الصورة المصغرة أو نص واضح.
// صورة كارت «البث الحالي»: مفيش img بيفضل معلّق لو الصورة مش موجودة.
// لو التحميل فشل، العنصر بيتشال من الصفحة وبينزل مكانه سطر عربي واضح.
function liveThumb({ busy, thumb, stamp }) {
  const fallback = (msg) => `<span class="lc-ph" id="lc-shot-note" style="display:none">${msg}</span>`;
  const killImg = "this.remove();var n=document.getElementById('lc-shot-note');if(n)n.style.display='flex';";
  if (busy) {
    const v = encodeURIComponent(stamp || '1');
    return `<img id="lc-shot" class="lc-shot" src="/overlay/preview.png?v=${v}" alt="" onerror="${killImg}">` +
      fallback('المعاينة مش متاحة دلوقتي<br>البث ماشي عادي');
  }
  if (thumb) {
    return `<img class="lc-shot" src="/video/thumb.png?v=${esc(thumb)}" alt="" onerror="${killImg}">` +
      fallback('مفيش صورة للبث دلوقتي');
  }
  return '<span class="lc-ph" style="display:flex">مفيش صورة للبث دلوقتي</span>';
}

function broadcastCard({ sources, destinations, mode, auth, now, busy, isFull, settings }) {
  settings = settings || {};
  const hidden = busy ? ' style="display:none"' : '';
  // أثناء البث: بدء بث جديد بيتشفي (مش ينفع اتنين)، لكن العنوان والوصف والخصوصية و«طبّق» بيفضلوا متاحين
  const startHidden = busy ? ' style="display:none"' : '';
  const head = `<div class="card-head"><div class="head-ico">${icon('live')}</div><div>
      <h2>${busy ? 'بيانات البث الشغال' : 'بث جديد'}</h2>
      <p class="card-sub">${busy
        ? 'البث شغال دلوقتي. عدّل العنوان أو الوصف أو الخصوصية واضغط «طبّق على البث الحالي» عشان تتغيّر على يوتيوب على طول. بدء بث جديد مقفول لحد ما ده يقف.'
        : 'اختار الوجهة اللي البث هيروحلها والمصدر اللي هتسحب منه، وحدد وقت النهاية لو عايزه يقف لوحده.'}</p>
    </div></div>`;

  if (!destinations || !destinations.length) {
    return `<div class="card" id="start-card"${hidden}>
  ${head}
  ${emptyState({
    iconName: 'church',
    title: 'مفيش وجهة بث لسه',
    text: 'الوجهة هي القناة اللي البث بيروحلها (يوتيوب أو فيسبوك) ومعاها مفتاح البث. ضيف واحدة الأول عشان تقدر تبدأ.',
    cta: isFull ? { href: '/channels', text: 'روح لقنوات YouTube', iconName: 'youtube' } : null
  })}
  ${isFull ? '' : '<p class="hint">محتاج المسؤول يضيف وجهة بث الأول.</p>'}
</div>`;
  }

  if (!sources || !sources.length) {
    return `<div class="card" id="start-card"${hidden}>
  ${head}
  ${emptyState({
    iconName: 'sources',
    title: 'مفيش مصدر لسه',
    text: 'المصدر هو رابط البث اللي اللوحة بتسحب منه (زي لينك بث البابا). ضيف رابط واحد على الأقل عشان تبدأ.',
    cta: isFull ? { href: '#sources', text: 'ضيف مصدر', iconName: 'plus' } : null
  })}
</div>`;
  }

  const sourceOptions = sources.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
  // الوجهات التانية اللي هتاخد البث مع الوجهة المختارة (مفتوحة وليها مفتاح)
  const otherTargets = destinations.filter((d) => d.enabled !== false && d.hasKey);
  const destOptions = destinations.map((d) => `<option value="${esc(d.id)}" data-platform="${esc(d.platform)}">${esc(d.name)} — ${d.platform === 'facebook' ? 'فيسبوك' : 'يوتيوب'}</option>`).join('');

  const fullMode = mode === 'full';
  const first = destinations[0];
  const ytShown = fullMode && first.platform === 'youtube';

  const savedThumb = settings.videoThumb ? `<div class="saved-thumb">
        <img src="/video/thumb.png?v=${esc(settings.videoThumb)}" alt="الصورة المحفوظة">
        <div>
          <b>صورة محفوظة</b>
          <p class="hint" style="margin:2px 0 0">هتترفع مع البث. لو خترت صورة تانية تحت، دي بتتستبدل.</p>
          <label class="radio" style="margin-top:6px"><input type="checkbox" name="clear_thumb" value="1"><span>امسح الصورة المحفوظة</span></label>
        </div>
      </div>` : '';
  const ytFields = `<div id="yt-fields" style="${(ytShown || busy) ? '' : 'display:none'}">
    <p class="hint" style="margin-top:10px">${busy
      ? '«طبّق على البث الحالي» بيغيّر العنوان والوصف والخصوصية على بث يوتيوب الشغال دلوقتي. «احفظ البيانات دي» بيخزّنهم في اللوحة للبث الجاي بس، ومش بيلمس يوتيوب.'
      : 'اضغط «احفظ البيانات» عشان تخزّن العنوان والوصف والخصوصية والصورة للبث الجاي. لو هتستخدم صورة جديدة، احفظها قبل ما تبدأ.'}</p>
    <div class="grid2" style="margin-top:12px">
      <div class="field">
        <label for="title">عنوان البث</label>
        <input type="text" name="title" id="title" value="${esc(settings.videoTitle || 'بث مباشر')}" maxlength="100">
        <p class="hint">ده العنوان اللي هيظهر على يوتيوب.</p>
      </div>
      <div class="field">
        <label for="description">الوصف <span class="opt">(اختياري)</span></label>
        <textarea name="description" id="description" placeholder="مثال: قداس الأحد من كنيسة سوتيريا" style="min-height:48px">${esc(settings.videoDescription || '')}</textarea>
        <p class="hint">سطر أو اتنين بيظهروا تحت الفيديو.</p>
      </div>
    </div>
    <div class="grid2" style="margin-top:12px">
      <div class="field">
        <label for="privacy">الخصوصية</label>
        <select name="privacy" id="privacy">
          <option value="private"${(settings.videoPrivacy || 'unlisted') === 'private' ? ' selected' : ''}>خاص — أنت بس اللي تشوفه</option>
          <option value="unlisted"${(settings.videoPrivacy || 'unlisted') === 'unlisted' ? ' selected' : ''}>غير مدرج — باللينك بس</option>
          <option value="public"${settings.videoPrivacy === 'public' ? ' selected' : ''}>عام — أي حد يقدر يشوفه</option>
        </select>
        <p class="hint">«عام» بيظهر في القناة وفي البحث، «غير مدرج» باللينك بس، و«خاص» ليك لوحدك.</p>
      </div>
      <div class="field">
        <label for="thumb-input">الصورة المصغرة <span class="opt">(اختياري)</span></label>
        ${savedThumb}
        <input type="file" name="thumbnail" id="thumb-input" accept="image/png,image/jpeg,image/webp" class="file-hidden">
        <label class="file-label" for="thumb-input">${icon('plus')}اختار صورة من الموبايل</label>
        <p class="file-name" id="file-name">مفيش صورة مختارة</p>
        <p class="hint">مقاس ١٢٨٠×٧٢٠ وأقل من ٢ ميجا. محتاجة قناة متأكدة برقم تليفون.</p>
      </div>
    </div>
    <div class="vrow">
      <button class="btn btn-ghost btn-sm" type="submit" formaction="/video/save">احفظ البيانات دي</button>
      <button class="btn btn-ghost btn-sm" type="button" id="vcheck">افحص ربط يوتيوب</button>
      <button class="btn btn-ghost btn-sm" type="button" id="vapply"${busy ? '' : ' disabled title="مفيش بث شغال دلوقتي — البيانات بتتحفظ وتتطبق على البث الجاي"'}>طبّق على البث الحالي</button>
    </div>
    <p class="hint" id="vstatus" style="margin-top:6px"></p>
    <script>
    (function(){
      var out=document.getElementById('vstatus');
      var chk=document.getElementById('vcheck');
      var app=document.getElementById('vapply');
      if(chk)chk.addEventListener('click',function(){
        out.textContent='بفحص ربط يوتيوب…';
        fetch('/video/check').then(function(r){return r.json();}).then(function(j){
          if(!j.ok){out.textContent=j.reason||'مش قادر أتأكد من ربط يوتيوب.';return;}
          var t=[];
          t.push(j.canWrite?'الصلاحيات كافية لتعديل الفيديو ورفع الصورة':'الصلاحيات ناقصة، لازم تربط القناة تاني');
          if(j.channel&&j.channel.title)t.push('القناة: '+j.channel.title);
          out.textContent=t.join(' · ');
        }).catch(function(){out.textContent='الفحص فشل، جرب تاني';});
      });
      if(app)app.addEventListener('click',function(){
        var form=app.form||document.querySelector('form[action="/start"]');
        if(!form){out.textContent='بيانات البث مش متاحة.';return;}
        var fd=new URLSearchParams();
        ['title','description','privacy'].forEach(function(n){var f=form.querySelector('[name="'+n+'"]'); if(f) fd.set(n,f.value);});
        out.textContent='بطبّق على البث الحالي…';
        app.disabled=true;
        fetch('/video/apply',{method:'POST',body:fd,credentials:'same-origin'})
          .then(function(r){return r.json();})
          .then(function(j){
            app.disabled=false;
            out.textContent=j&&j.ok?'البيانات اتطبقت على البث الحالي':((j&&j.reason)||'التطبيق فشل');
          })
          .catch(function(){app.disabled=false;out.textContent='التطبيق فشل';});
      });
    })();
    </script>
  </div>`;

  const destNote = `<div class="banner info" id="dest-note" style="margin:12px 0 0;${(ytShown || busy) ? 'display:none' : ''}">${icon('info')}<div><b id="dest-note-title">${first.platform === 'facebook' ? 'العنوان والصورة بيتظبطوا من فيسبوك' : 'الوضع: دفع مباشر'}</b><span id="dest-note-body">${first.platform === 'facebook' ? 'فيسبوك مش بيدعم رفع العنوان والصورة من برة، فظبطهم في صفحة البث على فيسبوك قبل ما تبدأ.' : 'اللوحة هتبث على الوجهة دي على طول. العنوان والوصف والخصوصية والصورة بتتظبطوا من المنصة نفسها.'}</span></div></div>`;

  return `<div class="card" id="start-card" data-busy="${busy ? '1' : '0'}">
  ${head}
  <form method="post" action="/start" enctype="multipart/form-data">
    <div id="start-only"${startHidden}>
    <div class="grid2">
      <div class="field">
        <label for="destination_id">١. وجهة البث</label>
        <select name="destination_id" id="destination_id" required>${destOptions}</select>
        <p class="hint">القناة اللي البث هيروحلها. كل وجهة ليها مفتاح بث لوحدها.</p>
        ${otherTargets.length ? `<p class="hint" style="margin-top:6px"><b>الوجهات اللي هتاخد البث مع بعض: ${otherTargets.map((d) => esc(d.name)).join(' + ')}</b> — كل الوجهات المفتوحة بتاخد نفس البث. تقفل أي واحدة من صفحة القنوات.</p>` : ''}
      </div>
      <div class="field">
        <label for="source_id">٢. المصدر</label>
        <select name="source_id" id="source_id" required>${sourceOptions}</select>
        <div class="vrow" style="margin-top:8px">
          <button class="btn btn-ghost btn-sm" type="button" id="src-test">${icon('play')}افحص المصدر</button>
          <span class="hint" id="src-test-out" style="margin:0">بيفحص الرابط: صورة، صوت، دقة، ومعدل إطارات.</span>
        </div>
        <p class="hint">الرابط اللي اللوحة هتسحب منه. بيتضاف من قسم المصادر.</p>
      </div>
    </div>
    <div class="grid2" style="margin-top:12px">
      ${endTimeField(now)}
      <div class="field" style="align-self:end">
        <div class="subcard" style="margin-top:0">
          <h3>${icon('info')}قبل ما تدوس ابدأ</h3>
          <p class="hint" style="margin:6px 0 0">اتأكد إن المصدر شغال دلوقتي. البث بيبدأ في خلال ثواني، والحالة بتتحدث لوحدها تحت.</p>
        </div>
      </div>
    </div>
    </div>
    ${ytFields}
    ${destNote}
    <div id="start-actions"${startHidden}>
    <button class="btn btn-primary btn-block" type="submit" name="action" value="${fullMode ? 'full' : 'direct'}" style="margin-top:16px">${icon('play')}ابدأ البث</button>
    <p class="hint" style="text-align:center">هيقف لوحده في وقت النهاية، أو لما تدوس وقف البث.</p>
    </div>
  </form>
</div>`;
}

function sourcesCard({ sources, isFull }) {
  const rows = sources && sources.length
    ? sources.map((s) => (isFull ? `<div class="src">
  <div class="src-ico">${icon('link')}</div>
  <div class="src-body">
    <div class="src-name">${esc(s.name)}${s.kind === 'file' ? ' <span class="opt">— مسجل</span>' : ''}</div>
    <div class="src-line">
      <span class="src-url" title="${esc(s.url)}">${esc(s.url)}</span>
      <button class="iconbtn iconbtn-sm" type="button" title="نسخ الرابط" data-copy="${esc(s.url)}">${icon('copy')}</button>
    </div>
    <details class="edit">
      <summary>${icon('edit')}تعديل المصدر</summary>
      <div class="editbox">
        <form method="post" action="/sources/save">
          <input type="hidden" name="id" value="${esc(s.id)}">
          <div class="field" style="margin-bottom:10px">
            <label>الاسم</label>
            <input type="text" name="name" value="${esc(s.name)}">
          </div>
          <div class="field" style="margin-bottom:10px">
            <label>الرابط</label>
            <input type="text" name="url" value="${esc(s.url)}" dir="ltr">
          </div>
          <button class="btn btn-primary btn-sm" type="submit">حفظ التعديل</button>
        </form>
        <form method="post" action="/sources/delete" onsubmit="return confirm('تحذف المصدر ده؟')" style="margin-top:8px">
          <input type="hidden" name="id" value="${esc(s.id)}">
          <button class="btn btn-ghost btn-sm danger" type="submit">${icon('trash')}حذف المصدر</button>
        </form>
      </div>
    </details>
  </div>
</div>` : `<div class="src">
  <div class="src-ico">${icon('link')}</div>
  <div class="src-body">
    <div class="src-name">${esc(s.name)}${s.kind === 'file' ? ' <span class="opt">— مسجل</span>' : ''}</div>
    <div class="src-line">
      <span class="src-url" title="${esc(s.url)}">${esc(s.url)}</span>
      <button class="iconbtn iconbtn-sm" type="button" title="نسخ الرابط" data-copy="${esc(s.url)}">${icon('copy')}</button>
    </div>
  </div>
</div>`)).join('')
    : emptyState({
      iconName: 'sources',
      title: 'مفيش مصادر لسه',
      text: isFull ? 'ضيف رابط البث اللي هتسحب منه من الفورم تحت.' : 'اطلب من المسؤول يضيف مصدر للبث.',
      cta: isFull ? { href: '#s-new', text: 'ضيف مصدر', iconName: 'plus' } : null
    });

  const addForm = isFull ? `<div class="subcard" id="s-new">
      <h3>${icon('plus')}مصدر جديد</h3>
      <p class="hint" style="margin:4px 0 10px">اسم للتمييز + رابط البث نفسه.</p>
      <form method="post" action="/sources/add">
        <div class="grid2">
          <div class="field">
            <label for="s-name">اسم المصدر</label>
            <input type="text" name="name" id="s-name" placeholder="مثال: بث الكنيسة" required>
          </div>
          <div class="field">
            <label for="s-url">الرابط</label>
            <input type="text" name="url" id="s-url" placeholder="https://example.com/live/index.m3u8 أو https://example.com/video.mp4" dir="ltr" required>
          </div>
        </div>
        <div class="field" style="margin-top:12px">
          <label for="s-kind">نوع المصدر</label>
          <select name="kind" id="s-kind">
            <option value="live">مباشر — بث شغال دلوقتي (m3u8 أو rtmp)</option>
            <option value="file">مسجل — فيديو جاهز بيتشغل من أوله لآخره</option>
          </select>
          <p class="hint">المسجل بيتشغل بالسرعة الطبيعية، والبث بيقف لوحده لما الفيديو يخلص.</p>
        </div>
        <button class="btn btn-ghost" type="submit" style="margin-top:12px">${icon('plus')}أضف مصدر</button>
      </form>
    </div>` : '';

  return `<div class="card" id="sources">
  <div class="card-head"><div class="head-ico">${icon('sources')}</div><div>
      <h2>المصادر</h2>
      <p class="card-sub">روابط البث اللي اللوحة بتسحب منها. ضيف الرابط مرة واحدة واستخدمه كل مرة.</p>
    </div></div>
  ${rows}
  ${addForm}
</div>`;
}

function channelStateBlock({ mode, auth, tokenBlock, hasCreds, isFull }) {
  const title = auth && auth.channelTitle ? esc(auth.channelTitle) : '';
  if (auth && auth.expiredAt) {
    return `<div class="subcard">
      <h3>${icon('alert')}ربط يوتيوب انتهى</h3>
      <p class="hint" style="margin:4px 0 0">جوجل رفض التوكن المحفوظ${auth.expiredReason ? ' (' + esc(auth.expiredReason) + ')' : ''}. اللوحة مش هتقدر تعمل حدث بث ولا تظبط العنوان والصورة لحد ما تربط القناة تاني. البث بمفتاح البث (direct) شغال عادي.</p>
      ${isFull ? `<div class="clearrow">
        <a class="btn btn-primary btn-sm" href="/auth/google">${icon('link')}اربط قناة يوتيوب تاني</a>
      </div>` : '<p class="hint">محتاج المسؤول يربط القناة.</p>'}
    </div>`;
  }
  if (mode === 'full') {
    return `<div class="subcard">
      <h3>${icon('check')}قناة يوتيوب مربوطة</h3>
      <p class="hint" style="margin:4px 0 0">${title ? 'مربوطة على: <b>' + title + '</b>. ' : ''}اللوحة بتعمل حدث البث على يوتيوب وترفع العنوان والصورة تلقائي.</p>
      ${isFull ? `<div class="clearrow">
        <a class="btn btn-ghost btn-sm" href="/auth/google">${icon('external')}إعادة الربط</a>
      </div>` : ''}
      ${tokenBlock}
    </div>`;
  }
  if (mode === 'oauth-needed') {
    return `<div class="subcard">
      <h3>${icon('alert')}ناقص خطوة واحدة</h3>
      <p class="hint" style="margin:4px 0 0">بيانات جوجل محفوظة، بس لازم تربط القناة مرة واحدة عشان اللوحة تقدر تعمل حدث البث وتظبط العنوان والصورة.</p>
      ${isFull ? `<div class="clearrow">
        <a class="btn btn-primary btn-sm" href="/auth/google">${icon('link')}اربط قناة يوتيوب</a>
      </div>` : '<p class="hint">محتاج المسؤول يربط القناة.</p>'}
    </div>`;
  }
  return `<div class="subcard">
    <h3>${icon('info')}مش مربوطة بجوجل</h3>
    <p class="hint" style="margin:4px 0 0">${hasCreds
      ? 'مفيش قناة مربوطة. تقدر تربطها، أو تسيبها وتشتغل بمفتاح البث المباشر من غير YouTube API.'
      : 'عشان تربط قناة يوتيوب، حط Google client id و client secret في الإعدادات الأول. من غيرهم البث شغال عادي بمفتاح البث، بس العنوان والصورة بتتظبط من YouTube Studio.'}</p>
    ${isFull ? `<div class="clearrow">
      ${hasCreds ? `<a class="btn btn-primary btn-sm" href="/auth/google">${icon('link')}اربط قناة يوتيوب</a>` : `<a class="btn btn-ghost btn-sm" href="/settings">${icon('settings')}روح للإعدادات</a>`}
    </div>` : ''}
  </div>`;
}

function destinationsBlock({ destinations, isFull }) {
  const list = destinations || [];
  const hasFb = list.some((d) => d.platform === 'facebook');
  const rows = list.length
    ? list.map((d) => {
      const insecure = /^rtmp:\/\//i.test(String(d.serverUrl || ''));
      const on = d.enabled !== false;
      return `<div class="src" data-dest="${esc(d.id)}">
    <div class="src-ico">${icon(d.platform === 'facebook' ? 'link' : 'youtube')}</div>
    <div class="src-body">
      <div class="src-name">${esc(d.name)}
        <span class="chip ${d.platform === 'facebook' ? 'blue' : ''}">${d.platform === 'facebook' ? 'فيسبوك' : 'يوتيوب'}</span>
        ${d.hasKey ? '' : `<span class="chip warn">${icon('warn')}مفتاح البث مش محطوط</span>`}
        ${insecure ? `<span class="chip warn" title="معظم الاستضافات بتحجب البورت 1935">${icon('warn')}rtmp على 80</span>` : ''}
      </div>
      ${isFull ? `<div class="kv"><span>السيرفر:</span><span class="mono url" title="${esc(d.serverUrl)}">${esc(d.serverUrl)}</span></div>` : ''}
      ${isFull ? `<div class="field" style="margin:10px 0 0">
        <label for="key-${esc(d.id)}">مفتاح البث ${d.hasKey ? `<span class="opt">محفوظ: ${esc(d.keyMasked)}</span>` : ''}</label>
        <div class="tick-edit">
          <input type="text" id="key-${esc(d.id)}" data-dest-key="${esc(d.id)}" value="" placeholder="${d.hasKey ? 'سيبها فاضية لو مش عايز تغيّره' : 'الصق مفتاح البث هنا'}" dir="ltr" autocomplete="off">
          <button class="iconbtn iconbtn-sm" type="button" data-dest-key-save="${esc(d.id)}" title="احفظ المفتاح" aria-label="احفظ المفتاح">${icon('check')}</button>
        </div>
        <p class="hint">بيتحفظ أول ما تسيب الخانة، من غير زرار حفظ.</p>
      </div>` : ''}
      ${isFull ? `<div class="dest-actions">
        <label class="switchline" title="الوجهة دي تاخد البث مع الباقي">
          <input type="checkbox" data-dest-toggle="${esc(d.id)}"${on ? ' checked' : ''}>
          <span>${on ? 'هياخد البث' : 'مقفول'}</span>
        </label>
        <form method="post" action="/destinations/delete" onsubmit="return confirm('تشيل الوجهة دي؟')">
          <input type="hidden" name="id" value="${esc(d.id)}">
          <button class="btn btn-ghost btn-sm danger" type="submit">${icon('trash')}شيل</button>
        </form>
      </div>` : ''}
    </div>
  </div>`;
    }).join('')
    : emptyState({
      iconName: 'church',
      title: 'مفيش وجهات لسه',
      text: 'ضيف وجهة واحدة على الأقل: اسمها، والمنصة، ومفتاح البث اللي هتلاقيه في يوتيوب أو فيسبوك.',
      cta: null
    });

  const fbPreset = isFull && !hasFb ? `<form method="post" action="/destinations/facebook" style="margin:10px 0 0">
    <button class="btn btn-ghost btn-sm" type="submit">${icon('plus')}ضيف فيسبوك</button>
    <span class="hint" style="display:inline-block;margin:0 8px 0 0">بيضيف وجهة فيسبوك بعنوانها الجاهز، وتلزق مفتاحها بعدها.</span>
  </form>` : '';

  const addForm = isFull ? `<div class="subcard" id="d-new">
    <h3>${icon('plus')}وجهة جديدة</h3>
    <p class="hint" style="margin:4px 0 10px">ضيف بيانات القناة أو الصفحة اللي هتبعت لها البث. كل الوجهات المفتوحة بتاخد البث في نفس الوقت.</p>
    <form method="post" action="/destinations/add">
      <div class="grid2">
        <div class="field">
          <label for="d-name">اسم الوجهة</label>
          <input type="text" name="name" id="d-name" placeholder="مثال: قناة الكنيسة" required>
          <p class="hint">اختار اسم من عندك يسهّل عليك تعرف الوجهة وانت بتبدأ البث.</p>
        </div>
        <div class="field">
          <label for="d-platform">المنصة</label>
          <select name="platform" id="d-platform">
            <option value="youtube">يوتيوب</option>
            <option value="facebook">فيسبوك</option>
          </select>
          <p class="hint">المنصة بتحدد العنوان الافتراضي بس؛ تقدر تغيّره.</p>
        </div>
      </div>
      <div class="field" style="margin-top:12px">
        <label for="d-server">عنوان السيرفر</label>
        <input type="text" name="server_url" id="d-server" dir="ltr" placeholder="rtmps://a.rtmp.youtube.com:443/live2/">
        <p class="hint">سيبه فاضي وهيتحط العنوان الافتراضي للمنصة. الأفضل rtmps على 443.</p>
      </div>
      <div class="field" style="margin-top:12px">
        <label for="d-key">مفتاح البث</label>
        <input type="text" name="key" id="d-key" dir="ltr" autocomplete="off" placeholder="الصق مفتاح البث">
        <p class="hint">من يوتيوب: YouTube Studio ← بث مباشر ← إعدادات البث ← مفتاح البث. من فيسبوك: Live Producer ← إعدادات البث.</p>
      </div>
      <button class="btn btn-primary btn-sm" type="submit" style="margin-top:12px">${icon('plus')}ضيف الوجهة</button>
    </form>
  </div>` : '';

  return `${rows}
  ${fbPreset}
  ${addForm}`;
}

function channelsSection({ destinations, mode, auth, tokenBlock, hasCreds, isFull }) {
  return `<div class="section" id="channels">
<div class="card">
  <div class="card-head"><div class="head-ico">${icon('youtube')}</div><div>
    <h2>قنوات YouTube</h2>
    <p class="card-sub">القناة المربوطة بحساب جوجل، والوجهات اللي البث بيروحلها. تقدر تضيف أكتر من وجهة وتختار واحدة وقت البث.</p>
  </div></div>
  <div style="margin-top:16px">
    <h3 style="font-size:13.5px;margin:0 0 4px;display:flex;align-items:center;gap:8px;color:#344054">${icon('live')}وجهات البث</h3>
    <p class="hint" id="chan-msg" style="display:none;margin:0 0 6px"></p>
    <p class="hint" style="margin:0 0 6px">كل وجهة ليها عنوان سيرفر ومفتاح خاص بيها. كل الوجهات المفتوحة بتاخد نفس البث في نفس الوقت، وتقدر تقفل أي واحدة لو عايز تبث على التانية لوحدها.</p>
    ${destinationsBlock({ destinations, isFull })}
  </div>
  ${channelStateBlock({ mode, auth, tokenBlock, hasCreds, isFull })}
</div>
</div>`;
}

function settingsSection({ settings, mode, auth, redirectUri, session, backups, telegram }) {
  const info = MODE_INFO[mode] || MODE_INFO.none;
  return `<div class="section" id="settings">
<div class="card">
  <div class="card-head"><div class="head-ico">${icon('settings')}</div><div>
    <h2>الإعدادات</h2>
    <p class="card-sub">اسم القناة اللي بيظهر فوق، وبيانات جوجل اللي بتخلي اللوحة تتحكم في البث على يوتيوب لوحدها.</p>
  </div></div>
  <div class="moderow" style="margin-bottom:6px">
    <span class="pill ${info.pill}">${icon('settings')}الوضع الحالي: ${info.label}</span>
  </div>
  <p class="hint" style="margin:0 0 12px">${info.hint}</p>
  <form method="post" action="/settings">
    <div class="field">
      <label for="channel_name">اسم القناة</label>
      <input type="text" id="channel_name" name="channel_name" value="${esc(settings.channelName)}" placeholder="مثال: كنيسة سوتيريا">
      <p class="hint">اكتب اسم الكنيسة اللي تحب يظهر في الشريط فوق. ده اسم للعرض، مش بيربط القناة بجوجل.</p>
    </div>

    <div class="subcard">
      <h3>${icon('key')}ربط يوتيوب <span class="opt" style="font-weight:400;color:#667085;font-size:12px">(اختياري)</span></h3>
      <p class="hint" style="margin:4px 0 0">من غير البيانات دي اللوحة بتشتغل بالطريقة المباشرة: بتدفع البث على الوجهة بمفتاح البث، والعنوان والصورة بتظبطهم من YouTube Studio. لو حطيتها وربطت القناة، اللوحة بتعمل حدث البث وتظبط العنوان والصورة والخصوصية لوحدها.</p>
      ${redirectUri ? `<div class="field" style="margin-top:10px">
        <label for="redirect_uri">رابط الرجوع (Redirect URI)</label>
        <div class="copybox">
          <input type="text" id="redirect_uri" placeholder="https://example.com/auth/google/callback" value="${esc(redirectUri)}" readonly dir="ltr" onclick="this.select()">
          <button class="iconbtn" type="button" title="نسخ رابط الرجوع" aria-label="نسخ رابط الرجوع" data-copy-target="redirect_uri">${icon('copy')}</button>
        </div>
        <p class="hint">ده الرابط اللي جوجل بيرجعك عليه بعد الربط. انسخ القيمة اللي فوق زي ما هي وحطّها في Google Cloud Console ← Google Auth Platform ← Clients ← عميل الويب ← Authorized redirect URIs.</p>
      </div>` : ''}
      <div class="grid2" style="margin-top:12px">
        <div class="field">
          <label for="google_client_id">معرّف التطبيق (Google Client ID)</label>
          <input type="text" id="google_client_id" name="google_client_id" value="${esc(settings.googleClientId)}" dir="ltr" placeholder="1234567890-example.apps.googleusercontent.com">
          <p class="hint">ده معرّف اللوحة عند جوجل. انسخ Client ID من Google Cloud Console ← Google Auth Platform ← Clients ← عميل الويب.</p>
        </div>
        <div class="field">
          <label for="google_client_secret">سرّ التطبيق (Google Client Secret) ${settings.hasClientSecret ? '<span class="opt" style="color:#0a7d43">— محفوظ ✓</span>' : ''}</label>
          <input type="password" id="google_client_secret" name="google_client_secret" autocomplete="off" dir="ltr" placeholder="••••••••">
          <p class="hint">${settings.hasClientSecret ? 'محفوظ حاليًا: <b dir="ltr">' + esc(settings.clientSecretMasked || '••••••••') + '</b> — الخانة فاضية عن قصد' : 'لسه مش محفوظ.'} ده سرّ تطبيق جوجل، مش مفتاح البث. هاته من Google Cloud Console ← Google Auth Platform ← Clients ← عميل الويب ← Client secrets. لو محفوظ، سيب الخانة فاضية عشان يفضل زي ما هو.</p>
        </div>
      </div>
    </div>

    <div class="subcard">
      <h3>${icon('live')}إعادة الاتصال التلقائية</h3>
      <p class="hint" style="margin:4px 0 0">لو المصدر أو الإنترنت قطع، اللوحة بتحاول ترجع البث لوحدها قبل ما تعلن خطأ، وبتوريك المحاولة اللي هي فيها.</p>
      <div class="grid2" style="margin-top:10px">
        <div class="field">
          <label for="reconnect_max">عدد المحاولات</label>
          <input type="number" id="reconnect_max" name="reconnect_max" min="0" max="10" value="${esc(String(settings.reconnectMax == null ? 3 : settings.reconnectMax))}">
          <p class="hint">صفر معناه: مفيش محاولات، والخطأ بيعلن على طول.</p>
        </div>
        <div class="field">
          <label for="reconnect_interval">الفاصل بين المحاولات (ثانية)</label>
          <input type="number" id="reconnect_interval" name="reconnect_interval" min="3" max="300" value="${esc(String(settings.reconnectIntervalSec == null ? 10 : settings.reconnectIntervalSec))}">
        </div>
        <div class="field">
          <label for="source_gone">مهلة غياب المصدر (ثانية)</label>
          <input type="number" id="source_gone" name="source_gone" min="30" max="1800" value="${esc(String(settings.sourceGoneSec == null ? 180 : settings.sourceGoneSec))}">
          <p class="hint">لو المصدر مالوش علامة نهاية (مش يوتيوب ومش HLS بيقول ENDLIST) وعدّت المهلة دي من غير أي صورة، اللوحة بتقفل البث والوجهات.</p>
        </div>
      </div>
    </div>

    <button class="btn btn-primary" type="submit" style="margin-top:14px">${icon('check')}حفظ الإعدادات</button>
  </form>
  <div class="grid2" style="margin-top:14px">
    <div class="field">
      <label for="fb_token">توكن صفحة فيسبوك ${settings.hasFacebookToken ? '<span class="opt" style="color:#0a7d43">— محفوظ ✓</span>' : ''}</label>
      <form method="post" action="/settings/facebook">
        <input type="password" id="fb_token" name="facebook_token" autocomplete="off" dir="ltr" placeholder="••••••••">
        <p class="hint">${settings.hasFacebookToken ? 'محفوظ — الخانة فاضية عن قصد. لو حطيت توكن جديد بيستبدل القديم.' : 'لسه مش محفوظ. محتاج صلاحيات pages_show_list و pages_read_engagement و read_insights.'}</p>
        <div class="vrow">
          <button class="btn btn-ghost btn-sm" type="submit">احفظ التوكن</button>
          <button class="btn btn-ghost btn-sm" type="button" id="fb-check">افحص التوكن</button>
        </div>
        <p class="hint" id="fb-state" style="margin:6px 0 0"></p>
      </form>
      ${settings.hasFacebookToken ? `<form method="post" action="/settings/facebook/clear" onsubmit="return confirm('تمسح توكن فيسبوك؟')" style="margin-top:8px"><button class="btn btn-ghost btn-sm danger" type="submit">${icon('trash')}امسح توكن فيسبوك</button></form>` : ''}
      <script>
      (function(){
        var b=document.getElementById('fb-check'), out=document.getElementById('fb-state');
        if(!b||!out) return;
        b.addEventListener('click',function(){
          out.textContent='بفحص التوكن…';
          fetch('/settings/facebook/check',{method:'POST'}).then(function(r){return r.json();}).then(function(j){
            out.textContent=(j.ok?'✓ ':'✕ ')+(j.message||'')+(j.atLabel?' · '+j.atLabel:'');
            out.style.color=j.ok?'#0a7d43':'#b42318';
          }).catch(function(){out.textContent='الفحص فشل، جرب تاني';});
        });
      })();
      </script>
    </div>
  </div>
  <div class="clearrow">
    ${settings.hasStreamKey ? `<form method="post" action="/settings" onsubmit="return confirm('تمسح مفتاح البث؟')"><input type="hidden" name="clear_stream_key" value="1"><button class="btn btn-ghost btn-sm danger" type="submit">${icon('trash')}امسح مفتاح البث</button></form>` : ''}
    ${settings.hasClientSecret ? `<form method="post" action="/settings" onsubmit="return confirm('تمسح سر جوجل؟')"><input type="hidden" name="clear_client_secret" value="1"><button class="btn btn-ghost btn-sm danger" type="submit">${icon('trash')}امسح سر جوجل</button></form>` : ''}
  </div>
</div>
<div class="card">
  <div class="card-head"><div class="head-ico">${icon('alert')}</div><div>
    <h2>إشعارات تيليجرام</h2>
    <p class="card-sub">رسالة على تيليجرام لما البث يبدأ أو يقف أو يحصل خطأ. اختياري بالكامل.</p>
  </div></div>
  <form method="post" action="/settings/telegram/save">
    <div class="field">
      <label for="tg-token">توكن البوت ${telegram && telegram.hasToken ? '<span class="opt" style="color:#0a7d43">— محفوظ ✓</span>' : ''}</label>
      <input type="password" id="tg-token" name="token" autocomplete="off" dir="ltr" placeholder="123456789:AA...">
      <p class="hint">هاته من <b>@BotFather</b> في تيليجرام. لو محفوظ، سيب الخانة فاضية عشان يفضل زي ما هو.</p>
    </div>
    <div class="field" style="margin-top:10px">
      <label for="tg-chat">معرّف المحادثة <span class="opt">(اختياري)</span></label>
      <input type="text" id="tg-chat" name="chat" dir="ltr" value="${esc(telegram && telegram.chatId ? telegram.chatId : '')}" placeholder="سيبه فاضي واللوحة تجيبه لوحدها">
      <p class="hint">لو سيبته فاضي، اللوحة بتجيب المحادثة من آخر رسالة بعتتها للبوت — افتح البوت وابعت /start الأول.</p>
    </div>
    <div class="vrow">
      <button class="btn btn-ghost btn-sm" type="submit">احفظ</button>
      <button class="btn btn-ghost btn-sm" type="submit" formaction="/settings/telegram/test">ابعت رسالة تجربة</button>
    </div>
  </form>
  ${telegram && telegram.hasToken ? `<form method="post" action="/settings/telegram/clear" onsubmit="return confirm('تمسح إعدادات تيليجرام؟')" style="margin-top:8px"><button class="btn btn-ghost btn-sm danger" type="submit">${icon('trash')}امسح تيليجرام</button></form>` : ''}
  <p class="hint" style="margin-top:6px">${telegram && telegram.configured ? 'مظبوط — الإشعارات شغالة.' : 'لسه مش مظبوط.'}</p>
</div>
<div class="card">
  <div class="card-head"><div class="head-ico">${icon('download')}</div><div>
    <h2>النسخ الاحتياطي والاستعادة</h2>
    <p class="card-sub">الملف فيه كل حاجة: المصادر، الوجهات، المستخدمين، والإعدادات. نزّله واحتفظ بيه بره السيرفر.</p>
  </div></div>
  <div class="vrow">
    <a class="btn btn-ghost btn-sm" href="/settings/backup.json">${icon('download')}نزّل نسخة احتياطية</a>
  </div>
  <form method="post" action="/settings/restore" enctype="multipart/form-data" style="margin-top:12px">
    <div class="field">
      <label for="backup-file">استرجاع من ملف</label>
      <input type="file" name="backup" id="backup-file" accept="application/json,.json" class="file-hidden">
      <label class="file-label" for="backup-file">${icon('plus')}اختار ملف النسخة</label>
      <p class="hint">بيتعمل نسخة من الحالة الحالية قبل الاستبدال، وبتتحفظ في مجلد backups.</p>
    </div>
    <button class="btn btn-ghost btn-sm danger" type="submit" onclick="return confirm('تستبدل البيانات الحالية بالنسخة دي؟')">استرجع</button>
  </form>
  ${(backups || []).length ? `<p class="hint" style="margin-top:10px">آخر نسخ تلقائية: ${backups.map((b) => esc(b.name)).join(' · ')}</p>` : ''}
  ${session ? `<p class="hint" style="margin-top:10px">الجلسة دي صالحة لحد ${esc(new Date(session.expiresAt).toLocaleString('ar-EG', { hour12: false }))}، والحد الأقصى ${esc(String(session.ttlHours))} ساعة أو ٢٤ ساعة خمول.</p>` : ''}
  <form method="post" action="/logout" style="margin-top:8px">
    <button class="btn btn-ghost btn-sm" type="submit">خروج من اللوحة</button>
  </form>
</div>
</div>`;
}

function overlaySection({ settings, status, previewV, previewLive, itemCount }) {
  itemCount = itemCount || 0;
  const pos = settings.logoPosition === 'right' ? 'right' : settings.logoPosition === 'left' ? 'left' : 'off';
  const bm = settings.bannerMode === 'on' ? 'on' : 'off';
  const bsecs = String(settings.bannerSeconds || '10');
  const live = status && (status.status === 'live' || status.status === 'starting');
  const itemsWord = itemCount === 1 ? 'خبر واحد' : itemCount === 2 ? 'خبرين' : itemCount + ' أخبار';
  return `<div class="section" id="logo">
<div class="card">
  <div class="card-head"><div class="head-ico">${icon('church')}</div><div>
    <h2>اللوجو على البث</h2>
    <p class="card-sub">اللوجو هو نفسه اللي بيظهر في فيديوهاتك: علامة سوتيريا الذهبية. بيتحرق في الصورة قبل ما تروح ليوتيوب، في الركن اللي تختاره، وثابت طول البث.</p>
  </div></div>
  ${live ? `<div class="banner warn">${icon('warn')}<div>في بث شغال دلوقتي. التغيير هنا بيمشي على البث اللي جاي.</div></div>` : ''}
  <div class="shotwrap">
    <div class="shotbox" id="shotbox">
      <img class="shot" id="shot" src="/overlay/preview.png?v=${encodeURIComponent(previewV || '1')}" alt="شاشة البث زي ما هتطلع" width="854" height="480" onerror="this.style.display='none';var n=document.getElementById('shot-note');if(n)n.style.display='block';">
      <div class="shot" id="shot-note" style="display:none;align-items:center;justify-content:center;text-align:center;color:#93a4b8;font-size:14px;background:#0d1b2a">المعاينة مش متاحة دلوقتي<br>البث نفسه ماشي عادي — جرّب تحديث الصفحة بعد شوية</div>
      <span class="shotbusy" id="shotbusy"><i></i>بيتحدث…</span>
    </div>
    <p class="hint">دي صورة من شاشة البث زي ما هتطلع بالظبط، اللوجو والشريط مرسومين بنفس الكود اللي بيرسمهم على البث. ${previewLive ? 'الصورة دي من بثك اللي شغال دلوقتي.' : 'مفيش بث شغال دلوقتي، فالصورة تجريبية.'} بتتحدث لوحدها كل ما تغير أي حاجة تحت، من غير زرار حفظ.</p>
  </div>
  <form method="post" action="/overlay/save">
    <div class="field">
      <label>مكان اللوجو</label>
      <div class="radios">
        <label class="radio"><input type="radio" name="logo_position" data-set="logo_position" value="right"${pos === 'right' ? ' checked' : ''}><span>يمين</span></label>
        <label class="radio"><input type="radio" name="logo_position" data-set="logo_position" value="left"${pos === 'left' ? ' checked' : ''}><span>شمال</span></label>
        <label class="radio"><input type="radio" name="logo_position" data-set="logo_position" value="off"${pos === 'off' ? ' checked' : ''}><span>مش ظاهر</span></label>
      </div>
      <p class="hint">الركن فوق. «شمال» يعني جنب أول الكلام، و«يمين» يعني الناحية التانية. ولو اخترت «مش ظاهر»، البث بيتنقل زي ما هو من غير ترميز (نفس اللي كان قبل كده).</p>
    </div>

    <div class="field" style="margin-top:14px">
      <label>حجم اللوجو</label>
      <div class="radios">
        <label class="radio"><input type="radio" name="logo_size" data-set="logo_size" value="small"${(settings.logoSize || 'medium') === 'small' ? ' checked' : ''}><span>صغير</span></label>
        <label class="radio"><input type="radio" name="logo_size" data-set="logo_size" value="medium"${(settings.logoSize || 'medium') === 'medium' ? ' checked' : ''}><span>وسط</span></label>
        <label class="radio"><input type="radio" name="logo_size" data-set="logo_size" value="large"${settings.logoSize === 'large' ? ' checked' : ''}><span>كبير</span></label>
      </div>
      <p class="hint">العرض على ٤٨٠: صغير ٧٠، وسط ١١٥، كبير ١٦٠. الطول بييجي من نسبة الصورة نفسها، فاللوجو الكامل ما بيتضغطش. الحجم بيمشي على أي لوجو ترفعه كمان.</p>
    </div>

    <div class="field" style="margin-top:14px">
      <label>بانر المناسبات</label>
      <div class="radios">
        <label class="radio"><input type="radio" name="banner_mode" data-set="banner_mode" value="off"${bm !== 'on' ? ' checked' : ''}><span>مقفول</span></label>
        <label class="radio"><input type="radio" name="banner_mode" data-set="banner_mode" value="on"${bm === 'on' ? ' checked' : ''}><span>شغال</span></label>
      </div>
      <p class="hint">بانر ثابت في الركن فوق الشمال، وجواه صورة من الاتنين بيتبدلوا كل شوية. لما يشتغل بياخد مكان اللوجو العادي، وبيغطي لوجو القناة اللي بناخد منها البث.</p>
      <div class="radios" style="margin-top:8px">
        ${['5', '10', '15', '20', '30'].map((v) => `<label class="radio"><input type="radio" name="banner_seconds" data-set="banner_seconds" value="${v}"${bsecs === v ? ' checked' : ''}><span>${v} ث</span></label>`).join('')}
      </div>

    </div>

    <div class="field" style="margin-top:14px">
      <label>شريط الأخبار</label>
      <div class="radios">
        <label class="radio"><input type="radio" name="ticker_mode" data-set="ticker_mode" value="off"${settings.tickerMode !== 'scroll' && settings.tickerMode !== 'fixed' ? ' checked' : ''}><span>مقفول</span></label>
        <label class="radio"><input type="radio" name="ticker_mode" data-set="ticker_mode" value="scroll"${settings.tickerMode === 'scroll' ? ' checked' : ''}><span>ماشي</span></label>
        <label class="radio"><input type="radio" name="ticker_mode" data-set="ticker_mode" value="fixed"${settings.tickerMode === 'fixed' ? ' checked' : ''}><span>ثابت</span></label>
      </div>
      <p class="hint">شريط رمادي تحت الصورة، بخطين ذهبيين، والأخبار بتعدّي جواه وعلامة سوتيريا بتفصل بين خبر وخبر. «ثابت» يعني الخبر بيقف في النص ويتبدل مكانه كل ١٠ ثواني من غير ما يمشي.</p>
      <div class="banner err" id="tickerWarn" style="margin:10px 0 0"${itemCount > 0 && settings.tickerMode !== 'scroll' && settings.tickerMode !== 'fixed' ? '' : ' hidden'}>${icon('alert')}<div><b id="tickerWarnT">الشريط مقفول وفيه ${itemsWord}</b><span id="tickerWarnD">الأخبار مش هتظهر على البث ولا في المعاينة. اختار «ماشي» أو «ثابت» وهيتحفظ لوحده على طول.</span></div></div>
    </div>

    <div class="field" style="margin-top:14px">
      <label>اتجاه الحركة</label>
      <div class="radios">
        <label class="radio"><input type="radio" name="ticker_direction" data-set="ticker_direction" value="ltr"${settings.tickerDirection !== 'rtl' ? ' checked' : ''}><span>زي ctv: من الشمال لليمين</span></label>
        <label class="radio"><input type="radio" name="ticker_direction" data-set="ticker_direction" value="rtl"${settings.tickerDirection === 'rtl' ? ' checked' : ''}><span>معكوس: من اليمين للشمال</span></label>
      </div>
      <p class="hint">زي ctv هو الافتراضي: النص بيدخل من ناحية الشمال ويطلع عند ناحية اليمين. الاتجاه مالوش لازمة في وضع «ثابت».</p>
    </div>

    <noscript><button class="btn btn-primary btn-sm" type="submit" style="margin-top:12px">${icon('check')}حفظ الاختيارات</button></noscript>
  </form>
      <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:12px">
        <div style="flex:1;min-width:170px">
          <div class="hint" style="margin:0 0 6px">صورة ١${settings.bannerA ? '' : ' (الافتراضية: لوجو سوتيريا)'}</div>
          <form method="post" action="/overlay/banner" enctype="multipart/form-data">
            <input type="hidden" name="slot" value="A">
            <label class="file-label" for="bn_a">${icon('download')}ارفع صورة</label>
            <input class="file-hidden" type="file" id="bn_a" name="banner" accept="image/png,image/jpeg,image/webp" onchange="this.form.submit()">
          </form>
          ${settings.bannerA ? `<form method="post" action="/overlay/banner"><input type="hidden" name="slot" value="A"><input type="hidden" name="clear_banner" value="1"><button class="btn btn-ghost btn-sm" type="submit">${icon('trash')}رجّع الافتراضية</button></form>` : ''}
        </div>
        <div style="flex:1;min-width:170px">
          <div class="hint" style="margin:0 0 6px">صورة ٢${settings.bannerB ? '' : ' (الافتراضية: شهر كيهك)'}</div>
          <form method="post" action="/overlay/banner" enctype="multipart/form-data">
            <input type="hidden" name="slot" value="B">
            <label class="file-label" for="bn_b">${icon('download')}ارفع صورة</label>
            <input class="file-hidden" type="file" id="bn_b" name="banner" accept="image/png,image/jpeg,image/webp" onchange="this.form.submit()">
          </form>
          ${settings.bannerB ? `<form method="post" action="/overlay/banner"><input type="hidden" name="slot" value="B"><input type="hidden" name="clear_banner" value="1"><button class="btn btn-ghost btn-sm" type="submit">${icon('trash')}رجّع الافتراضية</button></form>` : ''}
        </div>
      </div>

  <div class="clearrow">
    <form method="post" action="/overlay/logo" enctype="multipart/form-data">
      <label class="file-label" for="logo_file">${icon('download')}ارفع لوجو تاني</label>
      <input class="file-hidden" type="file" id="logo_file" name="logo" accept="image/png,image/jpeg,image/webp" onchange="this.form.submit()">
    </form>
    ${settings.logoFile ? `<form method="post" action="/overlay/logo"><input type="hidden" name="clear_logo" value="1"><button class="btn btn-ghost btn-sm" type="submit">${icon('trash')}رجّع لوجو سوتيريا</button></form>` : ''}
  </div>
  <p class="hint">${settings.logoFile ? 'بتستخدم لوجو مرفوع.' : 'بتستخدم لوجو سوتيريا المتحرك.'} الصورة أفضل تكون PNG بخلفية شفافة.</p>
</div>
</div>`;
}

function tickerRow({ id, text }) {
  return `<div class="src">
    <div class="src-ico">${icon('sources')}</div>
    <form method="post" action="/overlay/items/save" class="tick-edit">
      <input type="hidden" name="id" value="${esc(id || '')}">
      <input type="text" name="text" value="${esc(text || '')}" maxlength="160" aria-label="نص الخبر" onchange="this.form.submit()" onkeydown="if(event.key==='Enter'){event.preventDefault();this.form.submit();}">
      <button class="iconbtn iconbtn-sm" type="submit" title="حفظ التعديل" aria-label="حفظ التعديل">${icon('check')}</button>
    </form>
    <form method="post" action="/overlay/items/delete">
      <input type="hidden" name="id" value="${esc(id || '')}">
      <button class="iconbtn iconbtn-sm danger" type="submit" title="مسح الخبر" aria-label="مسح الخبر">${icon('trash')}</button>
    </form>
  </div>`;
}

function tickerEmpty() {
  return `<div class="empty"><div class="empty-ico">${icon('sources')}</div><div class="empty-t">مفيش أخبار لسه</div><div class="empty-d">ضيف أول خبر من تحت، وعدّل أي خبر من الخانة بتاعته.</div></div>`;
}

function tickerItemsCard({ items, added }) {
  const rows = items.map((it) => tickerRow(it)).join('');
  return `<div class="section" id="ticker">
<div class="card">
  <div class="card-head"><div class="head-ico">${icon('sources')}</div><div>
    <h2>أخبار الشريط</h2>
    <p class="card-sub">البنود اللي هتمشي في الشريط، بالترتيب. كل بند بيتفصل عن اللي بعده بعلامة سوتيريا.</p>
  </div></div>
  <div id="tickList">${rows}</div>
  <div id="tickEmpty"${items.length ? ' hidden' : ''}>${tickerEmpty()}</div>
  <div id="rowTpl" hidden>${tickerRow({ id: '', text: '' })}</div>
  <form method="post" action="/overlay/items/add" style="margin-top:12px" id="addForm">
    <div class="field">
      <label for="ticker_new">ضيف خبر</label>
      <input type="text" id="ticker_new" name="text" maxlength="160" placeholder="مثال: قداس الأحد الساعة ٧ صباحًا"${added ? ' autofocus' : ''}>
      <p class="hint">خبر قصير في سطر واحد، أقل من ١٦٠ حرف، عشان يتقرأ وهو ماشي.</p>
    </div>
    <button class="btn btn-primary btn-sm" type="submit" style="margin-top:10px">${icon('plus')}ضيف</button>
  </form>
</div>
</div>`;
}

function overlayPage({ settings, tickerItems, skipped, added, status, mode, auth, notice, noticeKind, role, userName, previewV, previewLive, tickerError }) {
  const isFull = role === 'full';
  const errText = tickerError && tickerError.text ? String(tickerError.text) : '';
  const tickerErrorNote = errText
    ? `<div class="banner err" style="margin:0 0 12px">${icon('alert')}<div><b>الشريط مش راضي يترسم في وضع «ماشي»</b><span>الأخبار بتترسم «ثابت» دلوقتي عشان ما تختفيش. لو فضل كده جرّب تختار «ماشي» تاني، ولو رجع نفس الكلام ابعتلي الصورة دي. التفاصيل: ${esc(errText.slice(0, 220))}</span></div></div>`
    : '';
  const skipList = (skipped || []).filter((x) => x && x.text);
  const skippedNote = `<div class="banner err" id="skipWarn" style="margin:0 0 12px"${skipList.length ? '' : ' hidden'}>${icon('alert')}<div><b id="skipWarnT">${skipList.length === 1 ? 'فيه خبر مش بيترسم' : 'فيه ' + skipList.length + ' أخبار مش بتترسم'}</b><span id="skipWarnD">الشريط شغال بباقي الأخبار، والخبر ده مش ظاهر عليه: ${skipList.map((x) => '«' + esc(x.text) + '»').join('، ')}. عدّله أو امسحه وأضيفه تاني.</span></div></div>`;
  const body = `${pageNotice(notice, noticeKind)}
${tickerErrorNote}
${skippedNote}
${overlaySection({ settings, status, previewV, previewLive, itemCount: (tickerItems || []).length })}
${tickerItemsCard({ items: tickerItems || [], added })}`;
  return layout({ title: 'الشريط واللوجو · سوتيريا', body, script: SCRIPT + OVERLAY_SCRIPT, active: 'overlay', chan: chanFor(settings, auth), isFull, mode, userName, role, alerts: alertsFor({ settings, auth, status, skipped, tickerError, tickerItems, mode }) });
}

// كارت المستخدمين اللي بيظهر في الصفحة الرئيسية (بيانات حقيقية من store)
function homeUsersCard({ users, isFull }) {
  const list = users || [];
  const rows = list.length
    ? list.map((u) => `<div class="urow">
    <div class="uav">${esc(String(u.name || '؟').slice(0, 1))}</div>
    <div class="uinfo">
      <div class="uname">${esc(u.name || '')}</div>
      <div class="usub">${u.createdAt ? 'اتضاف ' + esc(relTime(u.createdAt)) : 'عضو في اللوحة'}</div>
    </div>
    <span class="badge ${u.role === 'broadcast' ? 'off' : 'ok'}">${u.role === 'broadcast' ? 'بث فقط' : 'كامل'}</span>
  </div>`).join('')
    : `<div class="empty" style="padding:14px"><div class="empty-t">مفيش مستخدمين تانيين</div><div class="empty-d">انت داخل بكلمة سر اللوحة الأساسية. ضيف مستخدم لو عايز حد يساعدك في البث.</div></div>`;
  return `<div class="card" id="home-users">
  <div class="card-head"><div class="head-ico">${icon('users')}</div><div><h2>المستخدمون</h2></div></div>
  ${rows}
  ${isFull ? `<a class="morelink" href="/settings#users">إدارة المستخدمين ${icon('chevron')}</a>` : ''}
</div>`;
}

function usersCard({ users }) {
  const rows = users && users.length
    ? users.map((u) => `<div class="src">
    <div class="src-ico">${icon('users')}</div>
    <div class="src-body">
      <div class="src-name">${esc(u.name)} <span class="chip">${u.role === 'broadcast' ? 'بث فقط' : 'كامل'}</span></div>
      <div class="kv"><span>${u.role === 'broadcast' ? 'يشوف المصادر ويبدأ ويوقف بث، ومش بيفتح الإعدادات.' : 'كل حاجة: الإعدادات والوجهات والمستخدمين.'}</span></div>
    </div>
    <form method="post" action="/users/delete" onsubmit="return confirm('تشيل المستخدم ده؟')">
      <input type="hidden" name="id" value="${esc(u.id)}">
      <button class="btn btn-ghost btn-sm danger" type="submit">${icon('trash')}شيل</button>
    </form>
  </div>`).join('')
    : emptyState({
      iconName: 'users',
      title: 'مفيش مستخدمين تانيين',
      text: 'انت داخل بكلمة سر اللوحة الأساسية. ضيف مستخدم لو عايز حد تاني يبدأ ويوقف البث من غير ما يشوف الإعدادات.',
      cta: null
    });

  return `<div class="card" id="users">
  <div class="card-head"><div class="head-ico">${icon('users')}</div><div>
    <h2>المستخدمون</h2>
    <p class="card-sub">كل حد تضيفه بيدخل اللوحة باسمه وكلمة السر بتاعته. الصلاحية بتتحدد من هنا وبتتطبق على السيرفر نفسه.</p>
  </div></div>
  ${rows}
  <div class="subcard" id="u-new">
    <h3>${icon('plus')}مستخدم جديد</h3>
    <form method="post" action="/users/add" style="margin-top:6px">
      <div class="grid2">
        <div class="field">
          <label for="u-name">الاسم</label>
          <input type="text" name="name" id="u-name" placeholder="مثال: مينا" required>
          <p class="hint">هو اللي بيدخل بيه في خانة الاسم.</p>
        </div>
        <div class="field">
          <label for="u-pass">كلمة السر</label>
          <input type="password" name="password" id="u-pass" autocomplete="new-password" required>
          <p class="hint">٦ حروف على الأقل. مش هتظهر تاني بعد الحفظ.</p>
        </div>
      </div>
      <div class="field" style="margin-top:10px">
        <label for="u-role">الصلاحية</label>
        <select name="role" id="u-role">
          <option value="broadcast">بث فقط — يبدأ ويوقف البث بس</option>
          <option value="full">كامل — كل حاجة</option>
        </select>
        <p class="hint">«بث فقط» مش بيشوف الإعدادات ولا مفاتيح البث ولا يقدر يعدل مصدر.</p>
      </div>
      <button class="btn btn-ghost" type="submit" style="margin-top:12px">${icon('plus')}ضيف مستخدم</button>
    </form>
  </div>
</div>`;
}

function pageNotice(notice, noticeKind) {
  if (!notice) return '';
  const kind = noticeKind === 'warn' ? 'err' : noticeKind === 'ok' ? 'ok' : 'info';
  const ic = noticeKind === 'warn' ? 'alert' : noticeKind === 'ok' ? 'check' : 'info';
  return `<div class="banner ${kind}">${icon(ic)}<div>${esc(notice)}</div></div>`;
}

function chanFor(settings, auth) {
  if (auth && auth.expiredAt) return { text: 'ربط يوتيوب انتهى — اربط تاني', off: true };
  const name = settings.channelName || (auth && auth.channelTitle) || '';
  return name ? { text: name, off: false } : { text: 'قناة غير مربوطة', off: true };
}

function livePage({ sources, status, auth, lastBroadcast, mode, settings, destinations, users, notice, noticeKind, now, role, userName, skipped, tickerItems, tickerError, schedules }) {
  const isFull = role === 'full';
  const busy = ['starting', 'connecting', 'live', 'reconnecting', 'stopping'].includes(status.status);
  const pr = status.progress || null;
  const statsInfo = status.stats || {};
  const progressLine = pr
    ? [
      'مدة البث ' + Math.round(statsInfo.uptimeSec || 0) + ' ث',
      pr.fps ? 'إطارات ' + Math.round(pr.fps) + '/ث' : '',
      pr.bitrateKbps ? 'معدل ' + pr.bitrateKbps + ' ك.ب/ث' : '',
      pr.sizeBytes ? 'مرسل ' + (Math.round(pr.sizeBytes / 1024 / 1024 * 10) / 10) + ' ميجا' : '',
      pr.dropFrames ? 'إطارات مفقودة ' + pr.dropFrames : '',
      'انقطاعات ' + (statsInfo.disconnects || 0)
    ].filter(Boolean).join(' · ')
    : (busy ? 'بنستنى أول بيانات من الوجهات…' : (status.reason || 'مفيش بث شغال دلوقتي'));
  const watchUrl = status.watchUrl || null;
  const watchText = watchUrl
    ? esc(watchUrl.replace(/^https?:\/\//, ''))
    : (busy ? 'شغال على: ' + esc(status.destinationName || 'القناة') : 'مفيش بث شغال دلوقتي');
  const dests = destinations || [];
  const openDests = dests.filter((d) => d.hasKey && d.enabled !== false);
  const alerts = alertsFor({ settings, auth, destinations: dests, status, skipped, tickerError, tickerItems, mode });
  const acts = activityFor({ status, lastBroadcast, sources, destinations: dests, users: [] });
  const items = tickerItems || [];
  const tickerOn = settings.tickerMode === 'scroll' || settings.tickerMode === 'fixed';

  const stat = (cls, ic, num, lbl) => `<div class="statcard ${cls}">
    <div><div class="sc-num">${esc(num)}</div><div class="sc-lbl">${esc(lbl)}</div></div>
    <div class="sc-ico">${icon(ic)}</div>
  </div>`;

  const statRow = `<div class="statrow">
  ${stat('lav', 'sources', String((sources || []).length), 'مصادر البث')}
  ${stat('blu', 'youtube', String(dests.length), 'قنوات الإرسال')}
  ${stat('grn', 'live', busy ? '1' : '0', 'بثوث تعمل الآن')}
  ${stat('amb', 'pause', busy ? '0' : '1', 'بث متوقف')}
</div>`;

  const activityCard = `<div class="card">
  <div class="card-head"><div class="head-ico">${icon('clock')}</div><div><h2>آخر النشاطات</h2></div></div>
  <div class="activity">
    ${acts.length ? acts.map((a) => `<div class="act-row"><span class="act-dot ${a.tone}"></span><span class="act-txt">${esc(a.text)}</span><span class="act-time">${esc(relTime(a.at))}</span></div>`).join('')
      : '<div class="act-row"><span class="act-dot"></span><span class="act-txt">مفيش نشاط لسه</span></div>'}
  </div>
  <a class="morelink" href="#sources">عرض الكل ${icon('chevron')}</a>
</div>`;

  const heroCard = `<div class="hero">
  <img class="hero-mark" src="/assets/emblem.webp" alt="">
  <div class="hero-t">مرحبًا بك في سوتيريا</div>
  <p class="hero-d">اختار مصدر، وابعت البث على قناتك.</p>
  <a class="btn" href="#start-card">${icon('play')}إنشاء بث جديد</a>
</div>`;

  const chRow = (d) => {
    const ok = d.hasKey && d.enabled !== false;
    const badge = ok ? '<span class="badge ok">متصلة</span>' : !d.hasKey ? '<span class="badge warn">مفتاح ناقص</span>' : '<span class="badge off">مقفولة</span>';
    return `<div class="chrow">
      <div class="ci ${d.platform === 'facebook' ? 'fb' : 'yt'}">${icon(d.platform === 'facebook' ? 'facebook' : 'youtube')}</div>
      <div class="cb"><div class="cn">${esc(d.name)}</div><div class="cs">${d.createdAt ? 'اتضافت ' + esc(relTime(d.createdAt)) : 'جاهزة للبث'}</div></div>
      ${badge}
    </div>`;
  };
  const channelsCard = `<div class="card">
  <div class="card-head"><div class="head-ico">${icon('link')}</div><div><h2>حالة القنوات</h2></div></div>
  ${dests.length ? dests.map(chRow).join('') : emptyState({ iconName: 'youtube', title: 'مفيش قنوات لسه', text: 'ضيف وجهة بث من صفحة قنوات الإرسال.', cta: isFull ? { href: '/channels', text: 'روح للقنوات', iconName: 'plus' } : null })}
  ${dests.length ? `<a class="morelink" href="/channels">إدارة القنوات ${icon('chevron')}</a>` : ''}
</div>`;

  const rd = (ok, text) => `<div class="rd-row ${ok === true ? 'good' : ok === 'warn' ? 'warn' : 'bad'}">${icon(ok === true ? 'check' : ok === 'warn' ? 'warn' : 'alert')}<span>${esc(text)}</span></div>`;
  const readyCard = `<div class="card">
  <div class="card-head"><div class="head-ico">${icon('shield')}</div><div><h2>جاهزية البث</h2></div></div>
  <div class="readiness">
    ${rd((sources || []).length ? true : false, (sources || []).length ? (sources.length === 1 ? 'مصدر واحد جاهز' : sources.length + ' مصادر جاهزة') : 'مفيش مصدر متسجل')}
    ${rd(openDests.length ? true : 'warn', openDests.length ? (openDests.length === 1 ? 'وجهة واحدة هتاخد البث' : openDests.length + ' وجهات هتاخد البث') : 'مفيش وجهة مفتاحة بمفتاح')}
    ${rd(mode === 'full' ? true : 'warn', mode === 'full' ? 'قناة يوتيوب مربوطة' : 'يوتيوب مش مربوط، البث بمفتاح بس')}
    ${rd(tickerOn ? true : 'warn', tickerOn ? 'الشريط شغال و' + (items.length === 1 ? 'فيه خبر واحد' : 'فيه ' + items.length + ' أخبار') : 'الشريط مقفول')}
    ${rd(status.status === 'error' ? false : true, status.status === 'error' ? 'آخر بث وقع' : busy ? 'الترميز شغال دلوقتي' : 'الترميز مستعد')}
  </div>
</div>`;

  const thumb = liveThumb({ busy, thumb: settings.videoThumb, stamp: Date.now().toString(36) });
  const liveCard = `<div class="card livecard">
  <div class="card-head"><div class="head-ico"><i class="dot red"></i></div><div><h2>البث الحالي</h2></div></div>
  <div class="lc-thumb">${thumb}${busy ? '<span class="lc-badge"><i class="dot"></i>مباشر</span>' : ''}</div>
  <div class="lc-title">${esc(status.title || (busy ? 'بث شغال' : 'مفيش بث شغال دلوقتي'))}</div>
  <div class="lc-meta">
    <span class="pill ${PILL[status.status] || 'grey'}" id="pill"><i class="dot"></i><span id="pill-text">${esc(LABELS[status.status] || status.status)}</span></span>
    <span>المدة: <b id="elapsed">${status.startedAt && busy ? fmtDur(status.startedAt) : '00:00:00'}</b></span>
  </div>
  <div class="lc-meta progbar" id="progress" style="margin-top:6px">${esc(progressLine)}</div>
  <div class="lc-meta" style="margin-top:8px">
    <a class="url${watchUrl ? '' : ' none'}" id="watch" href="${esc(watchUrl || '#')}" target="_blank" rel="noopener">${watchText}</a>
    <button class="iconbtn iconbtn-sm" id="copy" type="button" title="نسخ الرابط" style="${watchUrl ? '' : 'display:none'}">${icon('copy')}</button>
  </div>
  <div class="lc-meta" id="watch-note" style="font-size:11.5px">${watchUrl ? 'ده اللينك اللي تبعته للناس.' : (busy ? 'اللينك بيظهر هنا في المسار الكامل، أو من صفحة البث على المنصة.' : 'هيظهر هنا أول ما يبدأ البث.')}${watchUrl ? ' · بناء ' + esc(require('./buildinfo').line()) : ''}</div>
  <div id="stopbox" style="display:${busy ? 'flex' : 'none'};margin-top:12px">
    <form method="post" action="/stop" onsubmit="return confirm('تقفل البث؟')" style="width:100%">
      <button class="btn btn-danger btn-block" type="submit">${icon('stop')}إيقاف</button>
    </form>
  </div>
  <div class="lc-actions">
    <a class="btn btn-soft btn-sm" href="/stats">${icon('info')}تفاصيل</a>
    ${busy ? '' : `<a class="btn btn-primary btn-sm" href="#start-card">${icon('play')}ابدأ البث</a>`}
  </div>
</div>`;

  const body = `${pageNotice(notice, noticeKind)}
${bannerFor(status)}
${legsBlock(status)}
${statRow}
<div class="homerow two">
  ${activityCard}
  ${heroCard}
</div>
<div class="homerow">
  ${channelsCard}
  ${readyCard}
  ${liveCard}
</div>

${broadcastCard({ settings, sources, destinations, mode, auth, now, busy, isFull })}

<div class="card" id="log-card">
  <div class="card-head"><div class="head-ico">${icon('download')}</div><div>
    <h2>سجل ffmpeg</h2>
    <p class="card-sub">آخر سطور ffmpeg. مفيدة لو البث قطع أو مبدأش — آخر سطر بيقول السبب غالبًا.</p>
  </div></div>
  <p class="log-empty" id="log-empty" style="display:${(status.log || []).length ? 'none' : 'block'}">مفيش لوج لسه. أول ما يبدأ بث هتلاقي آخر السطور هنا.</p>
  <pre class="log" id="log" style="display:${(status.log || []).length ? 'block' : 'none'}">${esc((status.log || []).join('\n'))}</pre>
</div>`;

  return layout({ title: 'إعادة البث · سوتيريا', body, script: SCRIPT, active: 'live', chan: chanFor(settings, auth), isFull, mode, userName, role, alerts });
}

function cairoStamp(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return d.toLocaleString('ar-EG', { hour12: false, timeZone: 'Africa/Cairo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch { return d.toISOString().slice(0, 16).replace('T', ' '); }
}

function scheduleCard({ sources, destinations, schedules, isFull, now }) {
  const rows = schedules || [];
  const srcOpts = (sources || []).map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
  const dstOpts = (destinations || []).filter((d) => d.hasKey).map((d) => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('');
  const statusLabel = { pending: 'مستنية', started: 'بدأت', missed: 'فاتت', skipped: 'اتخطت', failed: 'فشلت' };
  const form = isFull && srcOpts && dstOpts ? `<form method="post" action="/schedules/add">
    <div class="grid2">
      <div class="field">
        <label for="sch_start">موعد البداية <span class="opt">(بتوقيت القاهرة)</span></label>
        <input type="text" name="start_at" id="sch_start" dir="ltr" placeholder="2026-12-20 19:00">
      </div>
      <div class="field">
        <label for="sch_end">موعد النهاية <span class="opt">(اختياري)</span></label>
        <input type="text" name="end_at" id="sch_end" dir="ltr" placeholder="2026-12-20 21:00">
      </div>
    </div>
    <div class="grid2" style="margin-top:12px">
      <div class="field">
        <label for="sch_source">المصدر</label>
        <select name="source_id" id="sch_source">${srcOpts}</select>
      </div>
      <div class="field">
        <label for="sch_dest">الوجهة</label>
        <select name="destination_id" id="sch_dest">${dstOpts}</select>
      </div>
    </div>
    <div class="field" style="margin-top:12px">
      <label for="sch_title">عنوان البث <span class="opt">(اختياري)</span></label>
      <input type="text" name="title" id="sch_title" maxlength="100" placeholder="قداس الأحد">
    </div>
    <button class="btn btn-primary" type="submit" style="margin-top:12px">${icon('clock')}أضف جدولة</button>
    <p class="hint">الساعة دلوقتي: <b>${esc(now)}</b>. الجدولة بتشتغل طول ما السيرفر شغال، وبتفضل محفوظة بعد إعادة التشغيل.</p>
  </form>` : '<p class="hint">الجدولة محتاجة مصدر ووجهة بمفتاح بث.</p>';
  const pending = rows
    .filter((x) => x.status !== 'done' && x.startAt && new Date(x.startAt).getTime() > Date.now())
    .sort((a, b) => new Date(a.startAt) - new Date(b.startAt))[0];
  const nextLine = pending
    ? `<p class="hint" style="margin:10px 0 0">الموعد الجاي: <b>${esc(cairoStamp(pending.startAt))}</b>${pending.title ? ' — ' + esc(pending.title) : ''}</p>`
    : '<p class="hint" style="margin:10px 0 0">مفيش موعد جاي محفوظ.</p>';
  const list = rows.length ? `<div class="scrollx" style="margin-top:14px"><table class="hist">
    <tr><th>البداية</th><th>النهاية</th><th>العنوان</th><th>الحالة</th><th></th></tr>
    ${rows.map((s) => `<tr>
      <td>${esc(cairoStamp(s.startAt))}</td>
      <td>${s.endAt ? esc(cairoStamp(s.endAt)) : '—'}</td>
      <td>${esc(s.title || '—')}</td>
      <td>${esc(statusLabel[s.status] || s.status)}${s.note ? ' — ' + esc(s.note) : ''}</td>
      <td>${isFull ? `<form method="post" action="/schedules/delete"><input type="hidden" name="id" value="${esc(s.id)}"><button class="btn btn-ghost btn-sm" type="submit">امسح</button></form>` : ''}</td>
    </tr>`).join('')}
  </table></div>` : '<p class="hint" style="margin-top:10px">مفيش جدولة محفوظة.</p>';
  const nextBlock = rows.length ? nextLine : '';
  return `<div class="card" id="schedule-card">
  <div class="card-head"><div class="head-ico">${icon('clock')}</div><div>
    <h2>جدولة البث</h2>
    <p class="card-sub">حدد موعد بداية ونهاية، واللوحة هتبدأ وتقفل لوحدها في الوقت ده.</p>
  </div></div>
  ${form}
  ${nextBlock}
  ${list}
</div>`;
}


// ---------------------------------------------------------------- لوحة التحكم

function statCard({ icon: ic, tone, value, label, sub, note }) {
  return `<div class="stat-card ${tone || ''}">
  <div class="sc-ico">${icon(ic)}</div>
  <div class="sc-body">
    <div class="sc-value">${esc(value)}</div>
    <div class="sc-label">${esc(label)}</div>
    ${sub ? `<div class="sc-sub">${sub}</div>` : ''}
  </div>
  ${note ? `<div class="sc-note">${icon('info')}<span>${esc(note)}</span></div>` : ''}
</div>`;
}

function fmtK(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  if (v >= 1000000) return (Math.round(v / 100000) / 10) + 'M';
  if (v >= 1000) return (Math.round(v / 100) / 10) + 'K';
  return String(v);
}

function clockAr(d) {
  try { return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Africa/Cairo' }); }
  catch { return '—'; }
}

function chartCard(samples) {
  const list = Array.isArray(samples) && samples.length ? samples : [];
  const W = 620; const H = 190; const PAD = 26;
  const speeds = list.map((x) => Number(x.speed) || 0);
  const fpss = list.map((x) => Number(x.fps) || 0);
  const maxSpeed = 1.5;
  const maxFps = 40;
  const px = (i) => PAD + (list.length <= 1 ? 0 : (i * (W - PAD * 2)) / (list.length - 1));
  const pySpeed = (v) => H - PAD - (Math.min(v, maxSpeed) / maxSpeed) * (H - PAD * 2);
  const pyFps = (v) => H - PAD - (Math.min(v, maxFps) / maxFps) * (H - PAD * 2);
  const line = (arr, py) => arr.map((v, i) => (i ? 'L' : 'M') + px(i).toFixed(1) + ' ' + py(v).toFixed(1)).join(' ');
  const last = list[list.length - 1] || {};
  const grid = [0, 0.5, 1, 1.5].map((v) => `<line x1="${PAD}" y1="${pySpeed(v).toFixed(1)}" x2="${W - PAD}" y2="${pySpeed(v).toFixed(1)}" class="grid"/><text x="${PAD - 6}" y="${(pySpeed(v) + 4).toFixed(1)}" class="axis" text-anchor="end">${v}x</text>`).join('');
  const times = list.length ? [0, Math.floor(list.length / 2), list.length - 1].map((i) => {
    const d = new Date(list[i].t);
    let t = '—';
    try { t = d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Africa/Cairo' }); } catch { /* ignore */ }
    return `<text x="${px(i).toFixed(1)}" y="${H - 6}" class="axis" text-anchor="middle">${t}</text>`;
  }).join('') : '';
  return `<div class="card chart-card">
  <div class="card-head"><div class="head-ico">${icon('stats')}</div><div><h2>أداء البث خلال الساعة الأخيرة</h2><span class="card-sub">سرعة القراءة ومعدل الإطارات من البث الشغال نفسه.</span></div></div>
  <div class="legend"><span class="lg speed">سرعة القراءة</span><span class="lg fps">معدل الإطارات</span></div>
  ${list.length ? `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="سرعة القراءة ومعدل الإطارات">
    ${grid}
    <path d="${line(speeds, pySpeed)}" class="ln speed"/>
    <path d="${line(fpss, pyFps)}" class="ln fps"/>
    ${times}
  </svg>
  <div class="chart-now"><span class="badge-speed">${last.speed ? last.speed.toFixed(2) + 'x' : '—'}</span><span class="badge-fps">${last.fps ? Math.round(last.fps) + ' FPS' : '—'}</span></div>`
    : '<p class="hint" style="margin:12px 0 0">الرسم بيظهر أول ما يبدأ بث — النقط بتيجي من تقدم ffmpeg نفسه.</p>'}
</div>`;
}

function connectedCard({ destinations, mode, auth }) {
  const rows = (destinations || []).map((d) => {
    const ok = d.hasKey || (d.platform === 'youtube' && mode === 'full');
    return `<div class="src-row">
    <span class="src-ico ${d.platform === 'facebook' ? 'fb' : 'yt'}">${icon(d.platform === 'facebook' ? 'facebook' : 'youtube')}</span>
    <span class="src-name">${esc(d.name || d.platform)}</span>
    <span class="src-state ${ok ? 'on' : 'off'}">${ok ? 'متصل' : 'مش متصل'}</span>
  </div>`;
  }).join('');
  return `<div class="card">
  <div class="card-head"><div class="head-ico">${icon('link')}</div><div><h2>المصادر المتصلة</h2></div></div>
  ${rows || '<p class="hint" style="margin:10px 0 0">مفيش وجهات متسجلة.</p>'}
</div>`;
}

function videosCard(videos) {
  const list = (videos || []).slice(0, 3);
  return `<div class="card">
  <div class="card-head"><div class="head-ico">${icon('play')}</div><div><h2>آخر الفيديوهات</h2><span class="card-sub">من قناة يوتيوب المربوطة.</span></div></div>
  ${list.length ? list.map((v) => `<a class="vid-row" href="https://www.youtube.com/watch?v=${esc(v.id || '')}" target="_blank" rel="noopener">
      ${v.thumb ? `<img src="${esc(v.thumb)}" alt="" width="86" height="48">` : '<span class="vid-noimg"></span>'}
      <span class="vid-t">${esc(v.title || 'بدون عنوان')}</span>
    </a>`).join('') : '<p class="hint" style="margin:10px 0 0">مفيش فيديوهات — القناة مش مربوطة أو لسه مفيش رفع.</p>'}
</div>`;
}

function notesCard(alerts) {
  const list = (alerts || []).filter((a) => a.kind !== 'ok').slice(0, 6);
  const rows = (list.length ? list : [{ kind: 'ok', text: 'مفيش إشعارات — كل حاجة تمام' }]).map((a) => `<div class="note-row ${a.kind}">
    <span class="dot ${a.kind === 'bad' ? 'red' : a.kind === 'warn' ? 'amber' : 'green'}"></span>
    <span>${esc(a.text)}</span>
    <span class="note-t">الآن</span>
  </div>`).join('');
  return `<div class="card">
  <div class="card-head"><div class="head-ico">${icon('bell')}</div><div><h2>إشعارات النظام</h2><span class="card-sub">من أحداث اللوحة نفسها.</span></div></div>
  ${rows}
</div>`;
}

function dashboardPage({ sources, destinations, settings, status, auth, users, schedules, mode, isFull, role, userName, now, notice, noticeKind, skipped, tickerItems, tickerError, samples, stats, alerts }) {
  const busy = ['starting', 'connecting', 'live', 'reconnecting'].includes(status.status);
  const watch = status.watchUrl || (stats && stats.yt && stats.yt.id ? 'https://www.youtube.com/watch?v=' + stats.yt.id : null);
  const speed = status.progress && status.progress.speed ? status.progress.speed : null;
  const fps = status.progress && status.progress.fps ? Math.round(status.progress.fps) : null;
  const dur = status.startedAt && busy ? fmtDur(status.startedAt) : '00:00:00';
  const yt = stats && stats.yt;
  const ch = stats && stats.channel;
  const fb = stats && stats.fb;

  const cards = [
    fb
      ? statCard({ icon: 'facebook', tone: 'fb', value: fmtK(fb.views), label: 'مشاهدة على فيسبوك', sub: '<span class="up">' + esc(fb.page || 'الصفحة') + '</span>' })
      : '',
    yt
      ? statCard({ icon: 'youtube', tone: 'yt', value: fmtK(yt.views), label: 'مشاهدة على يوتيوب', sub: yt.concurrent ? '<span class="up">' + yt.concurrent + ' بيتفرجوا دلوقتي</span>' : '' })
      : statCard({ icon: 'youtube', tone: 'yt', value: ch ? fmtK(ch.views) : '—', label: 'مشاهدة على القناة', sub: ch ? '<span class="up">' + ch.videos + ' فيديو</span>' : '' }),
    statCard({ icon: 'church', tone: 'grn', value: ch ? fmtK(ch.subscribers) : '—', label: 'مشترك في القناة', sub: ch ? '<span class="up">من يوتيوب مباشرة</span>' : '' }),
    statCard({ icon: 'clock', tone: 'grn', value: dur, label: 'مدة البث الحالي', sub: busy ? '<span class="up">شغال دلوقتي</span>' : '<span class="down">مفيش بث</span>' }),
    statCard({ icon: 'stats', tone: 'pur', value: speed ? speed : '—', label: 'سرعة القراءة الآن', sub: fps ? '<span class="up">' + fps + ' إطار/ث</span>' : '' })
  ].filter(Boolean).join('');

  const liveCard = `<div class="card live-hero">
  <div class="card-head"><div class="head-ico"><i class="dot red"></i></div><div><h2>البث المباشر الآن</h2></div>
    <span class="pill ${busy ? 'green' : 'grey'}" id="pill"><i class="dot"></i><span id="pill-text">${busy ? 'مباشر' : 'متوقف'}</span></span></div>
  <div class="hero-body">
    <div class="hero-stats">
      <div class="hs"><span class="hs-k">${icon('clock')}الوقت الحالي</span><span class="hs-v">${esc(clockAr(new Date()))}</span></div>
      <div class="hs"><span class="hs-k">${icon('clock')}مدة البث</span><span class="hs-v" id="elapsed">${dur}</span></div>
      <div class="hs"><span class="hs-k">${icon('stats')}سرعة القراءة</span><span class="hs-v ok" id="hero-speed">${speed || '—'}</span></div>
      <div class="hs"><span class="hs-k">${icon('play')}معدل الإطارات</span><span class="hs-v" id="hero-fps">${fps ? fps + ' FPS' : '—'}</span></div>
    </div>
    <div class="hero-shot">
      ${busy
    ? `<img id="lc-shot" class="lc-shot" src="/overlay/preview.png?v=${Date.now().toString(36)}" alt="" onerror="this.remove();var n=document.getElementById('lc-shot-note');if(n)n.style.display='flex';">`
    : '<span class="lc-ph" id="lc-shot-note" style="display:flex">مفيش صورة للبث دلوقتي</span>'}
      ${busy ? '<span class="live-badge"><i class="dot"></i>مباشر</span>' : ''}
      ${watch ? `<a class="watch-btn" href="${esc(watch)}" target="_blank" rel="noopener">${icon('play')}مشاهدة الآن</a>` : ''}
    </div>
  </div>
  <div class="hero-foot">
    <span class="lc-meta" id="progress">${status.progress ? 'مدة البث ' + dur : (busy ? 'بنستنى أول بيانات…' : 'مفيش بث شغال دلوقتي')}</span>
    <div class="vrow">
      ${busy ? `<form method="post" action="/stop" onsubmit="return confirm('توقف البث؟')"><button class="btn btn-primary danger" type="submit">إيقاف البث</button></form>` : '<a class="btn btn-primary" href="#start-card">ابدأ البث</a>'}
      <a class="btn btn-ghost" href="/log">تفاصيل</a>
    </div>
  </div>
</div>`;

  const body = `${pageNotice(notice, noticeKind)}
<div class="dash">
  <div class="dash-cards">${cards}</div>
  <div class="dash-main">
    ${liveCard}
    ${chartCard(samples)}
  </div>
  <div class="dash-lists">
    ${connectedCard({ destinations, mode, auth })}
    ${videosCard(stats && stats.videos)}
    ${notesCard(alerts)}
  </div>
  ${broadcastCard({ settings, sources, destinations, mode, auth, now, busy, isFull })}
</div>`;

  return layout({
    title: 'لوحة التحكم · سوتيريا', body, script: SCRIPT, active: 'live', chan: chanFor(settings, auth),
    isFull, mode, userName, role,
    alerts: alertsFor({ settings, auth, destinations, status, skipped, tickerError, tickerItems, mode })
  });
}

function statsPage({ sources, status, auth, lastBroadcast, mode, settings, destinations, users, notice, noticeKind, role, userName, history, resource }) {
  const isFull = role === 'full';
  const legRows = (status.legs || []).map((l) => `<div class="leg ${legClass(l.status)}"><b>${esc(l.name)}</b><span>${l.status === 'error' ? 'مش راضي يستقبل: <span dir="ltr">' + esc(l.error || 'خطأ') + '</span>' : esc(LEG_LABELS[l.status] || l.status)}</span></div>`).join('');
  const histRows = history || [];
  const resultLabel = { ended: 'خلص طبيعي', stopped: 'اتوقف يدوي', failed: 'فشل', expired: 'وقت النهاية عدى' };
  const pr = status.progress || null;
  const res = resource || {};
  const durText = (sec) => {
    const n = Math.max(0, Number(sec) || 0);
    const h = Math.floor(n / 3600); const m = Math.floor((n % 3600) / 60); const s = n % 60;
    return (h ? h + ' س ' : '') + (m ? m + ' د ' : '') + s + ' ث';
  };
  const body = `${pageNotice(notice, noticeKind)}
<div class="card">
  <div class="card-head"><div class="head-ico">${icon('chart')}</div><div>
    <h2>إحصائيات</h2>
    <p class="card-sub">ملخص المصادر والوجهات وحالة البث من بيانات اللوحة.</p>
  </div></div>
  <div class="tiles">
    <div class="stat"><div class="stat-head">المصادر</div><div class="stat-value" style="font-size:20px;direction:rtl;text-align:right">${sources.length}</div><div class="stat-note">روابط بث محفوظة</div></div>
    <div class="stat"><div class="stat-head">الوجهات</div><div class="stat-value" style="font-size:20px;direction:rtl;text-align:right">${destinations.length}</div><div class="stat-note">وجهات محفوظة</div></div>
    ${isFull ? `<div class="stat"><div class="stat-head">المستخدمون</div><div class="stat-value" style="font-size:20px;direction:rtl;text-align:right">${(users || []).length}</div><div class="stat-note">غير حسابك الأساسي</div></div>` : ''}
    <div class="stat"><div class="stat-head">قناة جوجل</div><div class="stat-value" style="font-size:20px;direction:rtl;text-align:right">${mode === 'full' ? 'متصلة' : 'مش متصلة'}</div><div class="stat-note">${mode === 'full' ? (auth && auth.channelTitle ? esc(auth.channelTitle) : 'جاهزة للبث') : 'البث بمفتاح البث'}</div></div>
  </div>
  <h3 style="font-size:13.5px;margin:16px 0 6px;color:#344054">آخر بث عملته اللوحة على يوتيوب</h3>
  ${lastBroadcast && lastBroadcast.watchUrl
    ? `<div class="src">
        <div class="src-ico">${icon('clock')}</div>
        <div class="src-body">
          <div class="src-name">${esc(lastBroadcast.title || 'بث سابق')}</div>
          <div class="kv"><span>اتعمل:</span><b>${lastBroadcast.at ? esc(new Date(lastBroadcast.at).toLocaleString('ar-EG', { hour12: false })) : '—'}</b></div>
        </div>
        <a class="btn btn-ghost btn-sm" href="${esc(lastBroadcast.watchUrl)}" target="_blank" rel="noopener">${icon('external')}افتح</a>
      </div>`
    : emptyState({ iconName: 'live', title: 'مفيش بث محفوظ هنا', text: 'هنا بيظهر آخر بث عملته اللوحة من خلال ربط يوتيوب. البث بمفتاح بس مش بيظهر هنا.' })}
  <h3 style="font-size:13.5px;margin:16px 0 6px;color:#344054">البث الحالي</h3>
  <div class="kv" style="font-size:13px">
    <span class="pill ${PILL[status.status] || 'grey'}"><i class="dot"></i>${esc(LABELS[status.status] || status.status)}</span>
    ${status.title ? `<span>العنوان: <b>${esc(status.title)}</b></span>` : ''}
    ${status.sourceName ? `<span>المصدر: <b>${esc(status.sourceName)}</b></span>` : ''}
    ${status.startedAt ? `<span>بدأ: <b>${esc(fmtTime(status.startedAt))}</b></span>` : '<span>مفيش بث شغال دلوقتي</span>'}
  </div>
  ${legRows ? `<h3 style="font-size:13.5px;margin:16px 0 6px;color:#344054">حالة كل وجهة</h3><div class="legs">${legRows}</div>` : ''}
  ${pr ? `<h3 style="font-size:13.5px;margin:16px 0 6px;color:#344054">إحصايات البث الحي</h3>
  <div class="kv" style="font-size:13px">
    <span>المدة: <b>${durText(status.stats && status.stats.uptimeSec)}</b></span>
    <span>معدل الإرسال: <b>${pr.bitrateKbps || 0} ك.ب/ث</b></span>
    <span>الإطارات: <b>${Math.round(pr.fps || 0)}/ث</b></span>
    <span>المرسل: <b>${Math.round((pr.sizeBytes || 0) / 1024 / 1024 * 10) / 10} ميجا</b></span>
    <span>إطارات مفقودة: <b>${pr.dropFrames || 0}</b></span>
    <span>انقطاعات: <b>${(status.stats && status.stats.disconnects) || 0}</b></span>
    <span>محاولات إعادة: <b>${(status.stats && status.stats.attempts) || 0}</b></span>
  </div>` : ''}
  <h3 style="font-size:13.5px;margin:18px 0 6px;color:#344054">سجل البثوث السابقة</h3>
  ${histRows.length ? `<div class="scrollx"><table class="hist">
    <tr><th>التاريخ</th><th>المدة</th><th>المصدر</th><th>الوجهات</th><th>النتيجة</th><th>السبب</th><th>اللينك</th></tr>
    ${histRows.map((h) => `<tr>
      <td dir="ltr">${esc(h.startedAt ? new Date(h.startedAt).toLocaleString('ar-EG', { hour12: false }) : '—')}</td>
      <td>${esc(durText(h.durationSec))}</td>
      <td>${esc(h.sourceName || '—')}</td>
      <td class="wrap">${esc((h.destinations || []).join(' + ') || '—')}</td>
      <td>${esc(resultLabel[h.result] || h.result || '—')}</td>
      <td class="wrap">${esc(h.reason || '—')}</td>
      <td>${h.watchUrl ? `<a href="${esc(h.watchUrl)}" target="_blank" rel="noopener">افتح</a>` : '—'}</td>
    </tr>`).join('')}
  </table></div>` : '<p class="hint">مفيش بثوث مسجلة لسه.</p>'}
  <h3 style="font-size:13.5px;margin:18px 0 6px;color:#344054">موارد السيرفر</h3>
  <div class="kv" style="font-size:13px">
    <span>ذاكرة العملية: <b>${res.rssMb || 0} ميجا</b></span>
    <span>مدة تشغيل السيرفر: <b>${durText(res.uptimeSec)}</b></span>
    <span>الحمل: <b>${res.load1 == null ? '—' : res.load1}</b></span>
    <span>أنوية المعالج: <b>${res.cpus || '—'}</b></span>
    <span>ذاكرة حرة: <b>${res.freeMemMb || 0} ميجا</b></span>
  </div>
</div>`;

  return layout({ title: 'إحصائيات · سوتيريا', body, script: SCRIPT, active: 'stats', chan: chanFor(settings, auth), isFull, mode, userName, role, alerts: alertsFor({ settings, auth, destinations, status, mode }) });
}

function channelsPage({ destinations, mode, auth, settings, notice, noticeKind, role, userName, redirectUri }) {
  // صاحب اللوحة بيشوف كل حاجة في الوجهات: إضافة، مفتاح، تشغيل/إيقاف، مسح.
  const isFull = role === 'owner' || role === 'full';
  const hasCreds = !!(settings.googleClientId && settings.hasClientSecret);
  // التوكن مش بيتكتب في الصفحة خلاص: بيتجاب من السيرفر لحظة ما تدوس، ويتنسخ
  const tokenBlock = isFull && auth && auth.refreshToken && !auth.fromEnv
    ? `<details class="tokline">
        <summary>${icon('key')}نسخ التوكن (عشان الإذن يفضل بعد أي نشر)</summary>
        <p class="hint">الصقه في متغير <b>GOOGLE_REFRESH_TOKEN</b> على السيرفر. متشاركوش مع حد.</p>
        <div class="vrow"><button class="btn btn-ghost btn-sm" type="button" id="yt-token">اظهر التوكن وأنسخه</button></div>
        <p class="hint" id="yt-token-state" style="margin:6px 0 0"></p>
        <script>
        (function(){
          var b=document.getElementById('yt-token'), s=document.getElementById('yt-token-state');
          if(!b||!s) return;
          b.addEventListener('click',function(){
            s.textContent='بجيب التوكن…';
            fetch('/auth/google/token',{method:'POST'}).then(function(r){return r.json();}).then(function(j){
              if(!j||!j.ok){s.textContent=(j&&j.reason)||'مش قادر أجيب التوكن';return;}
              var box=document.createElement('input');
              box.type='text'; box.readOnly=true; box.dir='ltr'; box.value=j.token;
              box.style.width='100%'; box.style.marginTop='6px'; box.onclick=function(){this.select();};
              s.parentNode.insertBefore(box,s.nextSibling);
              if(navigator.clipboard&&navigator.clipboard.writeText){
                navigator.clipboard.writeText(j.token).then(function(){s.textContent='✓ التوكن اتنسخ — الصقه في GOOGLE_REFRESH_TOKEN';})
                  .catch(function(){s.textContent='التوكن ظاهر تحت — اختاره وانسخه بنفسك';});
              } else { s.textContent='التوكن ظاهر تحت — اختاره وانسخه بنفسك'; }
            }).catch(function(){s.textContent='مش قادر أجيب التوكن';});
          });
        })();
        </script>
      </details>`
    : '';
  const body = `${pageNotice(notice, noticeKind)}
${channelsSection({ destinations, mode, auth, tokenBlock, hasCreds, isFull })}`;
  return layout({ title: 'قنوات YouTube · سوتيريا', body, script: SCRIPT + CHANNELS_SCRIPT, active: 'channels', chan: chanFor(settings, auth), isFull, mode, userName, role, alerts: alertsFor({ settings, auth, destinations, mode }) });
}

function ownerModelNote() {
  return `<div class="banner ok" style="margin:0 0 12px">${icon('key')}<div><b>صاحب اللوحة بكلمة سر واحدة</b><span>كلمة سر صاحب اللوحة متظبطة على السيرفر في متغير PANEL_PASSWORD، وبتتكتب لوحدها من غير اسم. الأعضاء تحت بيدخلوا بالاسم وكلمة السر بتاعتهم. مفيش شاشة هنا بتعمل صاحب لوحة جديد.</span></div></div>`;
}

function settingsPage({ settings, mode, auth, users, notice, noticeKind, role, userName, redirectUri, session, backups, telegram }) {
  const isFull = role === 'full';
  const body = `${ownerModelNote()}
${pageNotice(notice, noticeKind)}
${settingsSection({ settings, mode, auth, redirectUri, session, backups, telegram })}
${usersCard({ users })}`;
  return layout({ title: 'الإعدادات · سوتيريا', body, script: SCRIPT, active: 'settings', chan: chanFor(settings, auth), isFull, mode, userName, role, alerts: alertsFor({ settings, auth, mode }) });
}

function loginPage(error) {
  const body = `<div class="login-wrap">
  <div class="login-card">
    ${error ? `<div class="banner err">${icon('alert')}<div>${esc(error)}</div></div>` : ''}
    <div class="card">
      <div class="card-head"><div class="head-ico">${icon('key')}</div><div>
        <h2>دخول اللوحة</h2>
        <p class="card-sub">لوحة إعادة بث الكنيسة. اختار مصدر، وابعت البث على قناتك.</p>
      </div></div>
      <form method="post" action="/login">
        <div class="field">
          <label for="name">الاسم <span class="opt">(لو انت عضو في اللوحة)</span></label>
          <input type="text" name="name" id="name" autocomplete="username" placeholder="سيبه فاضي لو بتدخل بكلمة سر اللوحة">
          <p class="hint">صاحب اللوحة بيدخل بكلمة السر بس من غير اسم. الأعضاء بيدخلوا بالاسم وكلمة السر.</p>
        </div>
        <div class="field" style="margin-top:12px">
          <label for="password">كلمة السر</label>
          <input type="password" name="password" id="password" autocomplete="current-password" required autofocus>
        </div>
        <button class="btn btn-primary btn-block" type="submit" style="margin-top:14px">دخول</button>
      </form>
    </div>
  </div>
</div>`;
  return layout({ title: 'دخول · سوتيريا', body, script: '', active: null });
}

function messagePage(title, text) {
  const body = `<div class="login-wrap">
  <div class="login-card">
    <div class="card">
      <h2>${icon('info')}${esc(title)}</h2>
      <p style="margin:0 0 14px">${esc(text)}</p>
      <a class="btn btn-primary btn-block" href="/">رجوع للوحة</a>
    </div>
  </div>
</div>`;
  return layout({ title: esc(title), body, script: '', active: null });
}


/* ------------------- تابات منفصلة: المصدر، الانتظار، الجدولة، السجل ------------------- */

function cookiesCard() {
  return `<div class="card">
  <div class="card-head"><div class="head-ico">${icon('link')}</div><div><h2>كوكيز يوتيوب</h2><span class="card-sub">المحتوى ده بيستبدل الملف كله على السيرفر. لو الكوكيز بقت مش صالحة، المصدر هيرجع «محتاج تسجيل دخول».</span></div></div>
  <div class="vrow" style="margin:0 0 8px">
    <button class="btn btn-ghost btn-sm" type="button" id="ck-check">${icon('check')}افحص الكوكيز</button>
    <span class="hint" id="ck-state" style="margin:0">بشوف حالة الكوكيز…</span>
  </div>
  <form method="post" action="/source/ytcookies/save">
    <div class="field">
      <label>محتوى cookies.txt</label>
      <textarea name="cookies" rows="6" dir="ltr" placeholder="# Netscape HTTP Cookie File"></textarea>
    </div>
    <script>
    (function(){
      var el=document.getElementById('ck-state'); if(!el) return;
      var btn=document.getElementById('ck-check');
      function check(force){
        if(!el) return;
        el.textContent='بفحص الكوكيز على يوتيوب…';
        fetch('/source/ytcookies/check',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body: force?'force=1':''})
          .then(function(r){return r.json();}).then(function(j){
            el.textContent=(j.ok?'✓ ':'✕ ')+(j.message||'')+(j.detail?' — '+j.detail:'')+(j.atLabel?' · آخر فحص '+j.atLabel:'');
            el.style.color=j.ok?'#0a7d43':'#b42318';
          }).catch(function(){el.textContent='الفحص فشل، جرب تاني';});
      }
      if(btn)btn.addEventListener('click',function(){check(true);});
      check(false);
      fetch('/source/ytcookies').then(function(r){return r.json();}).then(function(j){
        if(j&&j.present){el.textContent='فيه كوكيز محفوظة على السيرفر'+(j.updatedLabel?' · آخر تحديث '+j.updatedLabel:'')+' — الصندوق فاضي عن قصد، الكتابة فوقه بتستبدل الملف كله.';}
        else if(j&&j.envFallback){el.textContent='مفيش ملف كوكيز، بس فيه كوكيز في إعدادات السيرفر وهي اللي شغالة دلوقتي.';}
        else {el.textContent='مفيش كوكيز محفوظة على السيرفر — يوتيوب هيرفض السحب.';}
      }).catch(function(){el.textContent='مش قادر أقرا حالة الكوكيز.';});
    })();
    </script>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn btn-primary btn-sm" type="submit">احفظ الكوكيز</button>
      <button class="btn btn-ghost btn-sm" type="submit" formaction="/source/ytcookies/clear">امسح الكوكيز</button>
    </div>
  </form>
</div>`;
}

function sourceCheckCard({ sources }) {
  const opts = (sources || []).map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
  return `<div class="card">
  <div class="card-head"><div class="head-ico">${icon('check')}</div><div><h2>افحص المصدر</h2><span class="card-sub">بيشغّل ffmpeg على الرابط شوية صغيرة ويقول لك الصورة والصوت وصلوا ولا لأ.</span></div></div>
  ${opts ? `<div class="field"><label>المصدر</label><select id="ytest-src">${opts}</select></div>` : '<div class="lc-meta">مفيش مصادر لسه.</div>'}
  <button class="btn btn-soft btn-sm" type="button" id="ytest-btn"${opts ? '' : ' disabled'}>افحص دلوقتي</button>
  <div class="lc-meta" id="ytest-out" style="margin-top:10px"></div>
  <script>
  (function(){
    var b=document.getElementById('ytest-btn'); if(!b) return;
    b.addEventListener('click',function(){
      var sel=document.getElementById('ytest-src'); var out=document.getElementById('ytest-out');
      if(!sel||!out) return;
      out.textContent='بيفحص…'; b.disabled=true;
      fetch('/source/ytest',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:'source_id='+encodeURIComponent(sel.value)})
        .then(function(r){return r.json();})
        .then(function(j){
          if(!j){out.textContent='الفحص رجع فاضي';return;}
          if(!j.ok){out.textContent='مش راضي: '+((j.reason||j.error)||'سبب غير معروف');return;}
          // يوتيوب بيرجّع hasVideo/hasAudio صريحة، وفحص المصادر التانية بيرجّع video/audio نفسهم
          var hasV=(j.hasVideo===undefined)?!!j.video:(j.hasVideo!==false);
          var hasA=(j.hasAudio===undefined)?!!j.audio:!!j.hasAudio;
          var t='تمام: '+(hasV?'صورة':'مفيش صورة')+(hasA?' + صوت':' من غير صوت');
          if(j.seconds)t+=' · '+Math.round(j.seconds)+' ثانية';
          if(j.playback&&j.playback.video&&j.playback.video.height)t+=' · '+j.playback.video.height+'p';
          out.textContent=t;
        })
        .catch(function(e){ out.textContent='الفحص فشل: '+e.message; })
        .then(function(){ b.disabled=false; });
    });
  })();
  </script>
</div>`;
}

function sourcePage({ sources, isFull, mode, auth, settings, status, notice, noticeKind, role, userName, skipped, tickerItems, tickerError }) {
  const body = `${pageNotice(notice, noticeKind)}
${sourcesCard({ sources: sources || [], isFull: true })}
${sourceCheckCard({ sources: sources || [] })}
${cookiesCard()}`;
  return layout({ title: 'المصدر · سوتيريا', body, script: SCRIPT, active: 'sources', chan: chanFor(settings, auth), isFull, mode, userName, role, alerts: alertsFor({ settings, auth, status, skipped, tickerError, tickerItems, mode }) });
}

function standbyPage({ settings, status, mode, auth, notice, noticeKind, role, userName, skipped, tickerItems, tickerError }) {
  const on = settings.fallbackEnabled !== false;
  const hasImg = !!settings.fallbackImage;
  const body = `${pageNotice(notice, noticeKind)}
<div class="card">
  <div class="card-head"><div class="head-ico">${icon('pause')}</div><div><h2>شاشة الانتظار</h2><span class="card-sub">الصورة اللي بتتعرض على الوجهات لما المصدر يقطع، لحد ما يرجع. من غيرها الوجهات بتفضل فاضية.</span></div></div>
  <form method="post" action="/settings/fallback" enctype="multipart/form-data">
    <div class="field">
      <label for="fb-input">الصورة (PNG أو JPG)</label>
      <input type="file" name="fallback" id="fb-input" accept="image/png,image/jpeg,image/webp" class="file-hidden">
      <label class="file-label" for="fb-input">${icon('plus')}اختار صورة من الموبايل</label>
      <p class="file-name" id="fb-name">${hasImg ? 'صورة محفوظة' : 'مفيش صورة مختارة'}</p>
      <p class="hint">مقاس ١٢٨٠×٧٢٠، وأقل من ٤ ميجا.</p>
    </div>
    <div class="field">
      <label><input type="checkbox" name="fallback_enabled" value="1"${on ? ' checked' : ''}> شغّل شاشة الانتظار</label>
    </div>
    <button class="btn btn-primary btn-sm" type="submit">احفظ</button>
  </form>
  ${hasImg ? `<form method="post" action="/settings/fallback-clear" style="margin-top:8px"><button class="btn btn-ghost btn-sm" type="submit">امسح الصورة</button></form>` : ''}
  <div class="grid2" style="margin-top:14px;align-items:start">
    <div>
      <h3 style="margin:0 0 6px;font-size:15px">الشكل اللي الناس شايفاه</h3>
      ${hasImg
    ? `<img class="shot" src="/standby/image?v=${encodeURIComponent(settings.fallbackImage)}" alt="شاشة الانتظار زي ما هتطلع" width="854" height="480">`
    : `<div class="shot" style="display:flex;align-items:center;justify-content:center;text-align:center;color:#93a4b8;font-size:14px;background:#0d1b2a">مفيش صورة مرفوعة بعد<br>هنستخدم صورة اللوحة الافتراضية</div>`}
    </div>
    <div class="subcard" style="margin-top:0">
      <h3>${icon('info')}إمتى بتظهر</h3>
      <p class="hint" style="margin:6px 0 0">لو المصدر قطع والوجهات لسه مفتوحة، الشاشة دي بتتعرض مكان الصورة المقطوعة لحد ما المصدر يرجع. لو قفلتها، الوجهة بتفضل سودة في الوقت ده.</p>
      <p class="hint" style="margin:8px 0 0">«شكل شاشة الانتظار» معناه: تحط الصورة على قد الشاشة بالظبط، أو تسيب الصورة زي ما هي في النص.</p>
    </div>
  </div>
</div>`;
  return layout({ title: 'شاشة الانتظار · سوتيريا', body, script: SCRIPT, active: 'standby', chan: chanFor(settings, auth), isFull: false, mode, userName, role, alerts: alertsFor({ settings, auth, status, skipped, tickerError, tickerItems, mode }) });
}

function schedulePage({ schedules, sources, destinations, mode, auth, settings, status, notice, noticeKind, role, userName, now, skipped, tickerItems, tickerError }) {
  // صاحب اللوحة بيجدول دايمًا؛ isFull هنا معناه «الشاشة الكاملة للجدولة» مش وضع يوتيوب.
  const isFull = true;
  const body = `${pageNotice(notice, noticeKind)}
${scheduleCard({ sources: sources || [], destinations: destinations || [], schedules: schedules || [], isFull, now })}`;
  return layout({ title: 'الجدولة · سوتيريا', body, script: SCRIPT, active: 'schedule', chan: chanFor(settings, auth), isFull, mode, userName, role, alerts: alertsFor({ settings, auth, status, skipped, tickerError, tickerItems, mode }) });
}

function logPage({ status, mode, auth, settings, notice, noticeKind, role, userName, skipped, tickerItems, tickerError }) {
  const lines = (status.log || []).map((l) => `<div class="logline" dir="auto">${esc(l)}</div>`).join('');
  const body = `${pageNotice(notice, noticeKind)}
${bannerFor(status)}
<div class="card">
  <div class="card-head"><div class="head-ico">${icon('clock')}</div><div><h2>الحالة</h2><span class="card-sub">كل وجهة لوحدها، وآخر تقدم من ffmpeg.</span></div></div>
  ${legsBlock(status)}
  <div class="lc-meta" style="margin-top:10px">${status.progress ? ('خرج ' + esc(String(Math.round(Number(status.progress.outTimeSec) || 0))) + ' ث · سرعة ' + esc(status.progress.speed ? String(status.progress.speed) + '×' : '—') + ' · ' + esc(String(Math.round(Number(status.progress.fps) || 0))) + ' إطار/ث') : 'مفيش تقدم دلوقتي'}</div>
</div>
<div class="card">
  <div class="card-head"><div class="head-ico">${icon('list')}</div><div><h2>السجل</h2><span class="card-sub">سطر لكل حدث. التفاصيل التقنية موجودة في نفس السطر.</span></div></div>
  <div class="logbox">${lines || '<div class="lc-meta">مفيش سجل بعد.</div>'}</div>
</div>`;
  return layout({ title: 'الحالة والسجل · سوتيريا', body, script: SCRIPT, active: 'live', chan: chanFor(settings, auth), isFull: role === 'full', mode, userName, role, alerts: alertsFor({ settings, auth, status, skipped, tickerError, tickerItems, mode }) });
}

module.exports = { dashboardPage, panelPage: livePage, statsPage, channelsPage, settingsPage, overlayPage, loginPage, messagePage, sourcePage, standbyPage, schedulePage, logPage, esc, alertsFor, liveThumb };
