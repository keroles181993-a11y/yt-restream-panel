'use strict';

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

const LABELS = { idle: 'متوقف', starting: 'بيتحضّر', live: 'مباشر', stopping: 'بيوقف', error: 'خطأ' };
const PILL = { idle: 'grey', starting: 'amber', live: 'green', stopping: 'amber', error: 'red' };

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
  settings: '<path d="M4 7h9M17.6 7H20M4 17h2.4M11 17h9"/><circle cx="15" cy="7" r="2.3"/><circle cx="7" cy="17" r="2.3"/>'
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
  --bg:#f5f7fa;--panel:#fff;--side:#f8fafc;--line:#e4e7ec;
  --ink:#101828;--muted:#667085;--blue:#1668e3;--blue-dark:#0b4fc0;
  --green:#0f7b3f;--green-bg:#e9f8ef;--green-line:#b9e6c9;
  --red:#d92d20;--red-bg:#fdecea;--red-line:#f6c9c4;
  --amber:#8a5b00;--amber-bg:#fff6e0;
  --shadow:0 1px 2px rgba(16,24,40,.06),0 1px 3px rgba(16,24,40,.04);
}
body{font-family:'Cairo','Noto Kufi Arabic','Segoe UI',Tahoma,Arial,sans-serif;background:var(--bg);color:var(--ink);line-height:1.6;-webkit-text-size-adjust:100%}
a{color:var(--blue)}
.ico{width:18px;height:18px;flex:0 0 18px}
.topbar{position:sticky;top:0;z-index:20;background:#fff;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 16px}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.emblem{height:46px;width:auto;display:block}
.brand-name{font-weight:700;font-size:16px;display:block;line-height:1.25}
.brand-sub{font-size:12px;color:var(--muted);display:block;line-height:1.2}
.chan{display:flex;align-items:center;gap:8px;font-size:12.5px;color:#344054;background:#f5f7fa;border:1px solid var(--line);border-radius:999px;padding:7px 12px;max-width:56vw;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.chan .ico{width:15px;height:15px;flex:0 0 15px;color:#475467}
.chan.off{color:#8a5b00;background:var(--amber-bg);border-color:#ffe1ad}
.shell{display:flex;align-items:flex-start}
.side{width:238px;flex:0 0 238px;background:#f2f4f7;border-left:1px solid var(--line);padding:14px 10px;min-height:calc(100vh - 65px);position:sticky;top:65px}
.nav-item{display:flex;align-items:center;gap:10px;padding:11px 12px;border-radius:10px;color:#344054;text-decoration:none;font-size:14px;font-weight:600;margin-bottom:6px}
.nav-item:hover{background:#eef2f7}
.nav-item.active{background:var(--blue);color:#fff;box-shadow:0 1px 2px rgba(22,104,227,.35)}
.nav-item.active:hover{background:var(--blue)}
.main{flex:1;min-width:0;padding:18px;max-width:1060px;margin:0 auto}
.section{scroll-margin-top:78px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow);padding:16px;margin-bottom:14px}
.card h2{font-size:15px;margin:0 0 12px;display:flex;align-items:center;gap:8px;color:#101828}
.card h2 .ico{color:var(--blue)}
.banner{display:flex;gap:10px;align-items:flex-start;border-radius:12px;padding:12px 14px;font-size:14px;font-weight:600;margin-bottom:14px;border:1px solid}
.banner .ico{width:20px;height:20px;flex:0 0 20px;margin-top:1px}
.banner b{display:block;font-weight:700}
.banner span{display:block;font-weight:400;font-size:13px;opacity:.9}
.banner.ok{background:var(--green-bg);border-color:var(--green-line);color:#0b5c31}
.banner.err{background:var(--red-bg);border-color:var(--red-line);color:#8f2318}
.banner.info{background:#eef4ff;border-color:#cddcff;color:#0b3f9e}
.cards3{display:grid;grid-template-columns:1fr 1fr 2fr;gap:12px;margin-bottom:14px}
.stat{background:#fff;border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow);padding:14px;min-width:0}
.stat-head{font-size:12.5px;color:var(--muted);display:flex;align-items:center;gap:6px;margin-bottom:8px}
.stat-head .ico{width:15px;height:15px;flex:0 0 15px}
.stat-value{font-size:26px;font-weight:700;font-variant-numeric:tabular-nums;direction:ltr;text-align:right;letter-spacing:.5px}
.pill{display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:700;padding:6px 12px;border-radius:999px;background:#eef0f3;color:#475467}
.pill.green{background:var(--green-bg);color:var(--green)}
.pill.amber{background:var(--amber-bg);color:var(--amber)}
.pill.red{background:var(--red-bg);color:#a72a1e}
.dot{width:8px;height:8px;border-radius:50%;background:currentColor;display:inline-block;flex:0 0 8px}
.dot.red{background:#e5484d}
.dot.grey{background:#98a2b3}
.urlrow{display:flex;align-items:center;gap:8px;min-width:0;justify-content:flex-start}
.url{color:var(--blue);text-decoration:none;font-size:13px;direction:ltr;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:0 1 auto;min-width:0}
.url.none{color:var(--muted);direction:rtl;text-align:right}
.iconbtn{background:#f2f5f9;border:1px solid var(--line);border-radius:9px;width:34px;height:34px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:0 0 34px;color:#475467;padding:0}
.iconbtn:hover{background:#e8eef7}
.iconbtn.ok{color:var(--green);border-color:var(--green-line);background:var(--green-bg)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:11px;padding:12px 18px;font-weight:700;font-size:15px;cursor:pointer;font-family:inherit;text-decoration:none;line-height:1.3}
.btn-primary{background:var(--blue);color:#fff;box-shadow:0 1px 2px rgba(22,104,227,.3)}
.btn-primary:hover{background:var(--blue-dark)}
.btn-danger{background:var(--red);color:#fff}
.btn-ghost{background:#f2f5f9;color:#344054;border:1px solid var(--line)}
.btn-ghost:hover{background:#e9eef5}
.btn-block{width:100%}
.btn-sm{padding:8px 12px;font-size:13px;border-radius:9px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.field{min-width:0}
.field>label{display:block;font-size:13px;font-weight:600;color:#344054;margin-bottom:6px}
.field input[type=text],.field input[type=password],.field select,.field textarea{width:100%;padding:11px 12px;border:1px solid #d0d5dd;border-radius:10px;font:inherit;font-size:15px;background:#fff;color:var(--ink)}
.field input:focus,.field select:focus,.field textarea:focus{outline:2px solid rgba(22,104,227,.22);border-color:var(--blue)}
.field textarea{min-height:76px;resize:vertical}
.hint{font-size:12px;color:var(--muted);margin:6px 0 0}
.hint b{font-weight:600;color:#475467}
.pickrow{display:flex;align-items:center;gap:8px;margin-top:8px}
.pickrow input[type=datetime-local]{flex:0 0 auto;width:172px;min-width:0;padding:9px 10px;border:1px solid #d0d5dd;border-radius:10px;font:inherit;font-size:13px;background:#fff;color:inherit}
input[type=file].file-hidden{position:absolute;width:1px;height:1px;padding:0;margin:0;opacity:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.file-label{display:flex;align-items:center;justify-content:center;gap:8px;background:#f2f5f9;border:1px dashed #c3cbd8;color:#344054;border-radius:10px;padding:12px;font-weight:600;font-size:14px;cursor:pointer}
.file-label:hover{background:#e9eef5}
.file-name{font-size:12px;color:var(--muted);margin:6px 0 0}
.src{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #f0f2f5}
.src:last-of-type{border-bottom:0}
.src-ico{width:38px;height:38px;border-radius:11px;background:#eef4ff;color:var(--blue);display:flex;align-items:center;justify-content:center;flex:0 0 38px}
.src-body{min-width:0;flex:1}
.src-name{font-weight:600;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.src-url{font-size:12px;color:var(--muted);direction:ltr;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.src-actions{display:flex;gap:6px;flex:0 0 auto}
details.edit{margin-top:8px}
details.edit summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--blue);font-weight:600}
details.edit summary::-webkit-details-marker{display:none}
details.edit .editbox{margin-top:10px;background:#f8fafc;border:1px solid var(--line);border-radius:12px;padding:12px}
.danger{color:#a72a1e!important}
pre.log{background:#0f172a;color:#cbd5e1;border-radius:12px;padding:12px;font-size:11.5px;line-height:1.55;max-height:260px;overflow:auto;direction:ltr;text-align:left;white-space:pre-wrap;word-break:break-all;margin:0}
.log-empty{color:var(--muted);font-size:13px;margin:0}
.chip{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:#475467;background:#f5f7fa;border:1px solid var(--line);border-radius:999px;padding:5px 10px}
.chanline{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:13px;color:#475467}
.tokline{margin-top:8px}
.tokline summary{list-style:none;cursor:pointer;font-size:12.5px;color:var(--blue);font-weight:600;display:inline-flex;align-items:center;gap:6px}
.tokline summary::-webkit-details-marker{display:none}
.tokline input{width:100%;margin-top:8px;padding:10px;border:1px solid #d0d5dd;border-radius:9px;font-size:12px;direction:ltr;background:#fff;color:var(--ink)}
#stopbox{display:flex;justify-content:flex-start}
#stopbox form{width:auto!important}
.moderow{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.pill.blue{background:#e8f0fe;color:#0b4fc0}
.clearrow{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.clearrow form,.src form{width:auto;flex:0 0 auto}
.authbox{display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:space-between}
.login-wrap{min-height:calc(100vh - 65px);display:flex;align-items:center;justify-content:center;padding:24px 16px}
.login-card{width:100%;max-width:420px}
@media (max-width:860px){
  .shell{display:block}
  .side{position:fixed;bottom:0;right:0;left:0;top:auto;width:auto;flex:none;min-height:0;border-left:0;border-top:1px solid var(--line);display:flex;gap:8px;padding:8px 10px calc(8px + env(safe-area-inset-bottom));background:#fff;z-index:30;box-shadow:0 -2px 8px rgba(16,24,40,.07)}
  .nav-item{flex:1;justify-content:center;margin:0;padding:10px 6px;font-size:13px}
  .nav-item .ico{width:17px;height:17px;flex:0 0 17px}
  .main{padding:14px 12px 88px}
  .emblem{height:40px}
  .cards3{grid-template-columns:1fr 1fr}
  .cards3 .wide{grid-column:1 / -1}
  .grid2{grid-template-columns:1fr}
  .stat-value{font-size:23px}
  .topbar{padding:8px 12px}
  .chan{max-width:46vw;font-size:12px}
  #stopbox form{width:100%!important}
}
`;

function layout({ title, body, script, active, chan, isFull, mode }) {
  const nav = active === null ? '' : `<nav class="side" aria-label="أقسام اللوحة">
  <a class="nav-item ${active === 'live' ? 'active' : ''}" href="#live" data-nav="live">${icon('live')}إعادة البث المباشر</a>
  <a class="nav-item ${active === 'sources' ? 'active' : ''}" href="#sources" data-nav="sources">${icon('sources')}المصادر</a>
  ${isFull === false ? '' : `<a class="nav-item ${active === 'settings' ? 'active' : ''}" href="#settings" data-nav="settings">${icon('settings')}الإعدادات</a>`}
</nav>`;

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#1668e3">
<title>${esc(title)}</title>
<link rel="icon" href="/assets/favicon.png" type="image/png">
<link rel="apple-touch-icon" href="/assets/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&display=swap" rel="stylesheet">
<style>${CSS}</style>
</head>
<body data-mode="${esc(mode || 'none')}">
<header class="topbar">
  <div class="brand">
    <img class="emblem" src="/assets/emblem.webp" alt="شعار سوتيريا" width="138" height="92">
    <div class="brand-text">
      <span class="brand-name">سوتيريا</span>
      <span class="brand-sub">لوحة إعادة البث</span>
    </div>
  </div>
  ${active === null ? '' : `<div class="chan${chan && chan.off ? ' off' : ''}" id="chan">${icon('church')}<span id="chan-text">${esc(chan ? chan.text : 'قناة يوتيوب')}</span></div>`}
</header>
<div class="shell">
${nav}
<main class="main">
${body}
</main>
</div>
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
  var watch = el('watch'), copyBtn = el('copy');
  var banner = el('banner'), bannerText = el('banner-text');
  var stopBox = el('stopbox'), startCard = el('start-card');
  var logBox = el('log'), logEmpty = el('log-empty');
  var chan = el('chan'), chanText = el('chan-text');
  var last = null, startedAt = null;

  function two(n) { return (n < 10 ? '0' : '') + n; }
  function dur(iso) {
    var d = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (d < 0) d = 0;
    return two(Math.floor(d / 3600)) + ':' + two(Math.floor((d % 3600) / 60)) + ':' + two(d % 60);
  }
  function tickDur() { if (startedAt && elapsed) elapsed.textContent = dur(startedAt); }
  setInterval(tickDur, 1000);

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var url = watch && watch.getAttribute('href');
      if (!url || url === '#') return;
      var done = function () {
        copyBtn.classList.add('ok');
        setTimeout(function () { copyBtn.classList.remove('ok'); }, 1400);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, function () {});
      } else {
        var t = document.createElement('textarea');
        t.value = url; document.body.appendChild(t); t.select();
        try { document.execCommand('copy'); done(); } catch (e) {}
        document.body.removeChild(t);
      }
    });
  }

  function render(s) {
    var busy = s.status === 'starting' || s.status === 'live' || s.status === 'stopping';
    if (pill) pill.className = 'pill ' + (PILL[s.status] || 'grey');
    if (pillText) pillText.textContent = LABELS[s.status] || s.status;
    startedAt = busy && s.startedAt ? s.startedAt : null;
    if (elapsed) elapsed.textContent = startedAt ? dur(startedAt) : '00:00:00';

    if (watch) {
      if (s.watchUrl) {
        watch.href = s.watchUrl;
        watch.textContent = s.watchUrl.replace(/^https?:\\/\\//, '');
        watch.className = 'url';
      } else {
        watch.href = '#';
        watch.textContent = 'مفيش بث شغال دلوقتي';
        watch.className = 'url none';
      }
    }
    if (copyBtn) copyBtn.style.display = s.watchUrl ? 'inline-flex' : 'none';

    if (banner) {
      if (s.status === 'live') {
        banner.className = 'banner ok';
        bannerText.innerHTML = '<b>تم بدء إعادة البث بنجاح!</b><span>' + (s.title ? 'البث شغال دلوقتي: ' + s.title : 'البث شغال على قناتك') + '</span>';
      } else if (s.status === 'error') {
        banner.className = 'banner err';
        bannerText.innerHTML = '<b>حصلت مشكلة في البث</b><span>' + (s.error || 'شوف السجل تحت.') + '</span>';
      } else if (s.status === 'starting' || s.status === 'stopping') {
        banner.className = 'banner info';
        bannerText.innerHTML = '<b>' + (s.status === 'starting' ? 'بنجهّز البث…' : 'بنقفل البث…') + '</b><span>ثواني وهتلاقي الحالة اتحدثت.</span>';
      } else {
        banner.className = 'banner info';
        bannerText.innerHTML = '<b>اللوحة جاهزة للبث</b><span>اختار مصدر، حدد وقت النهاية، ودوس ابدأ البث.</span>';
      }
    }

    if (stopBox) stopBox.style.display = busy ? 'flex' : 'none';
    if (startCard) startCard.style.display = busy ? 'none' : 'block';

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
      if (s.auth.connected) {
        chan.className = 'chan';
        if (chanText) chanText.textContent = s.auth.channelTitle || 'قناة مربوطة';
      } else {
        chan.className = 'chan off';
        if (chanText) chanText.textContent = 'قناة غير مربوطة';
      }
    }

    if (last && last !== s.status && (s.status === 'idle' || s.status === 'error') && (last === 'stopping' || last === 'live')) {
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
  poll();
  setInterval(poll, 3000);

  var items = document.querySelectorAll('[data-nav]');
  function setActive(name) {
    for (var i = 0; i < items.length; i++) {
      items[i].classList.toggle('active', items[i].getAttribute('data-nav') === name);
    }
  }
  for (var i = 0; i < items.length; i++) {
    items[i].addEventListener('click', function () { setActive(this.getAttribute('data-nav')); });
  }
  window.addEventListener('scroll', function () {
    var st = document.getElementById('settings');
    var sr = document.getElementById('sources');
    var lim = window.innerHeight * 0.45;
    if (st && st.getBoundingClientRect().top < lim) setActive('settings');
    else if (sr && sr.getBoundingClientRect().top < lim) setActive('sources');
    else setActive('live');
  }, { passive: true });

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
      var yt = plat === 'youtube' && document.body.getAttribute('data-mode') === 'full';
      var block = el('yt-fields'), note = el('dest-note');
      if (block) block.style.display = yt ? '' : 'none';
      if (note) {
        note.style.display = yt ? 'none' : '';
        var t = el('dest-note-title'), b = el('dest-note-body');
        if (t) t.textContent = plat === 'facebook' ? 'العنوان والصورة بيتظبطوا من فيسبوك' : 'الوضع: دفع مباشر';
        if (b) b.textContent = plat === 'facebook'
          ? 'فيسبوك مش بيدعم رفع العنوان والصورة من برة، فظبطهم في صفحة البث على فيسبوك قبل ما تبدأ.'
          : 'اللوحة هتبث على الوجهة دي على طول. العنوان والصورة بتتظبطوا من المنصة نفسها.';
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

function bannerFor(status) {
  if (status.status === 'live') {
    return `<div class="banner ok" id="banner">${icon('check')}<div id="banner-text"><b>تم بدء إعادة البث بنجاح!</b><span>${status.title ? 'البث شغال دلوقتي: ' + esc(status.title) : 'البث شغال على قناتك'}</span></div></div>`;
  }
  if (status.status === 'error') {
    return `<div class="banner err" id="banner">${icon('alert')}<div id="banner-text"><b>حصلت مشكلة في البث</b><span>${esc(status.error || 'شوف السجل تحت.')}</span></div></div>`;
  }
  if (status.status === 'starting' || status.status === 'stopping') {
    return `<div class="banner info" id="banner">${icon('info')}<div id="banner-text"><b>${status.status === 'starting' ? 'بنجهّز البث…' : 'بنقفل البث…'}</b><span>ثواني وهتلاقي الحالة اتحدثت.</span></div></div>`;
  }
  return `<div class="banner info" id="banner">${icon('info')}<div id="banner-text"><b>اللوحة جاهزة للبث</b><span>اختار مصدر، حدد وقت النهاية، ودوس ابدأ البث.</span></div></div>`;
}

const MODE_INFO = {
  full: { label: 'المسار الكامل', pill: 'green', hint: 'اللوحة بتعمل حدث البث على يوتيوب وترفع العنوان والصورة تلقائي.' },
  direct: { label: 'دفع مباشر بمفتاح البث', pill: 'blue', hint: 'بيبث على طول بمفتاح البث من غير YouTube API. العنوان والوصف والصورة بتتظبط من YouTube Studio.' },
  'oauth-needed': { label: 'ناقص إذن جوجل', pill: 'amber', hint: 'بيانات جوجل محفوظة، بس محتاج تربط القناة مرة واحدة.' },
  none: { label: 'مش متظبط', pill: 'red', hint: 'حط مفتاح بث أو بيانات جوجل عشان تقدر تبث.' }
};

function endTimeField(now) {
  return `<div class="field">
        <label for="end_at_text">وقت النهاية (بتوقيت القاهرة)</label>
        <input type="text" name="end_at" id="end_at_text" inputmode="numeric" autocomplete="off" dir="ltr" placeholder="2026-12-15 21:30">
        <div class="pickrow">
          <input type="datetime-local" id="end_at_pick" aria-label="اختيار وقت النهاية من التقويم">
          <span class="hint" style="margin:0">أو من التقويم</span>
        </div>
        <p class="hint">السنة-الشهر-اليوم ثم الساعة:الدقيقة. سيبها فاضية لو عايز توقفه بإيدك. الساعة دلوقتي: <b>${esc(now)}</b></p>
      </div>`;
}

function broadcastCard({ sources, destinations, mode, auth, now, busy, isFull }) {
  const hidden = busy ? ' style="display:none"' : '';
  const settingsBtn = isFull
    ? `<a class="btn btn-primary btn-block" href="#settings" style="margin-top:12px">${icon('settings')}افتح الإعدادات</a>`
    : '';

  if (!destinations || !destinations.length) {
    return `<div class="card" id="start-card"${hidden}>
  <h2>${icon('live')}بث جديد</h2>
  <div class="banner err" style="margin:0">${icon('alert')}<div><b>مفيش وجهات بث</b><span>ضيف وجهة (يوتيوب أو فيسبوك) من الإعدادات الأول.</span></div></div>
  ${settingsBtn}
</div>`;
  }

  const sourceOptions = sources.length
    ? sources.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')
    : '<option value="">مفيش مصادر — ضيف مصدر من قسم المصادر</option>';

  const destOptions = destinations.map((d) => `<option value="${esc(d.id)}" data-platform="${esc(d.platform)}">${esc(d.name)} — ${d.platform === 'facebook' ? 'فيسبوك' : 'يوتيوب'}</option>`).join('');

  const fullMode = mode === 'full';
  const first = destinations[0];
  const ytShown = fullMode && first.platform === 'youtube';

  const ytFields = `<div id="yt-fields" style="${ytShown ? '' : 'display:none'}">
    <div class="grid2" style="margin-top:12px">
      <div class="field">
        <label for="title">العنوان</label>
        <input type="text" name="title" id="title" value="بث مباشر" maxlength="100">
      </div>
      <div class="field">
        <label for="description">الوصف</label>
        <textarea name="description" id="description" placeholder="اختياري" style="min-height:48px"></textarea>
      </div>
    </div>
    <div class="grid2" style="margin-top:12px">
      <div class="field">
        <label>الخصوصية</label>
        <select name="privacy">
          <option value="public">عام</option>
          <option value="unlisted">غير مدرج</option>
        </select>
      </div>
      <div class="field">
        <label for="thumb-input">الصورة المصغرة</label>
        <input type="file" name="thumbnail" id="thumb-input" accept="image/png,image/jpeg,image/webp" class="file-hidden">
        <label class="file-label" for="thumb-input">${icon('plus')}اختار صورة من الموبايل</label>
        <p class="file-name" id="file-name">مفيش صورة مختارة</p>
      </div>
    </div>
  </div>`;

  const destNote = `<div class="banner info" id="dest-note" style="margin:12px 0 0;${ytShown ? 'display:none' : ''}">${icon('info')}<div><b id="dest-note-title">${first.platform === 'facebook' ? 'العنوان والصورة بيتظبطوا من فيسبوك' : 'الوضع: دفع مباشر'}</b><span id="dest-note-body">${first.platform === 'facebook' ? 'فيسبوك مش بيدعم رفع العنوان والصورة من برة، فظبطهم في صفحة البث على فيسبوك قبل ما تبدأ.' : 'اللوحة هتبث على الوجهة دي على طول. العنوان والصورة بتتظبطوا من المنصة نفسها.'}</span></div></div>`;

  return `<div class="card" id="start-card"${hidden}>
  <h2>${icon('live')}بث جديد</h2>
  <form method="post" action="/start" enctype="multipart/form-data">
    <div class="grid2">
      <div class="field">
        <label for="destination_id">وجهة البث</label>
        <select name="destination_id" id="destination_id" required>${destOptions}</select>
      </div>
      <div class="field">
        <label for="source_id">المصدر</label>
        <select name="source_id" id="source_id" required>${sourceOptions}</select>
      </div>
    </div>
    <div class="grid2" style="margin-top:12px">
      ${endTimeField(now)}
      <div class="field" style="align-self:end">
        <p class="hint" style="margin:0">البث هيقف لوحده في الوقت ده، أو لما تدوس وقف البث.</p>
      </div>
    </div>
    ${ytFields}
    ${destNote}
    <button class="btn btn-primary btn-block" type="submit" style="margin-top:16px">${icon('play')}ابدأ البث</button>
  </form>
</div>`;
}

function destinationsCard(destinations) {
  const rows = destinations && destinations.length
    ? destinations.map((d) => `<div class="src">
    <div class="src-ico">${icon('live')}</div>
    <div class="src-body">
      <div class="src-name">${esc(d.name)} <span class="chip" style="margin-inline-start:6px">${d.platform === 'facebook' ? 'فيسبوك' : 'يوتيوب'}</span></div>
      <div class="src-url">${esc(d.serverUrl)}${esc(d.keyMasked)}</div>
    </div>
    <form method="post" action="/destinations/delete" onsubmit="return confirm('تشيل الوجهة دي؟')">
      <input type="hidden" name="id" value="${esc(d.id)}">
      <button class="btn btn-ghost btn-sm danger" type="submit">${icon('trash')}شيل</button>
    </form>
  </div>`).join('')
    : '<p class="log-empty">مفيش وجهات لسه. ضيف واحدة من تحت.</p>';

  return `<div class="card">
  <h2>${icon('live')}وجهات البث</h2>
  <p class="hint" style="margin:0 0 10px">كل وجهة ليها سيرفر ومفتاح بث. لو اخترت يوتيوب العنوان والصورة بيتظبطوا تلقائي (لما بيانات جوجل محفوظة)، وفيسبوك بتظبطهم من عندها.</p>
  ${rows}
  <form method="post" action="/destinations/add" style="margin-top:12px">
    <div class="grid2">
      <div class="field">
        <label for="d-name">اسم الوجهة</label>
        <input type="text" name="name" id="d-name" placeholder="مثال: قناة الكنيسة" required>
      </div>
      <div class="field">
        <label for="d-platform">المنصة</label>
        <select name="platform" id="d-platform">
          <option value="youtube">يوتيوب</option>
          <option value="facebook">فيسبوك</option>
        </select>
      </div>
    </div>
    <div class="field" style="margin-top:10px">
      <label for="d-server">عنوان السيرفر (RTMP)</label>
      <input type="text" name="server_url" id="d-server" dir="ltr" value="rtmps://a.rtmp.youtube.com:443/live2/" placeholder="rtmps://...">
      <p class="hint">بيتغير لوحده حسب المنصة، وتقدر تلصق العنوان الكامل من المنصة. لو السيرفر بيحجب البورتات استخدم rtmps على 443 مش rtmp على 1935.</p>
    </div>
    <div class="field" style="margin-top:10px">
      <label for="d-key">مفتاح البث (stream key)</label>
      <input type="password" name="key" id="d-key" autocomplete="off" placeholder="الصقه من المنصة" required>
      <p class="hint">مش هيظهر تاني بعد الحفظ.</p>
    </div>
    <button class="btn btn-ghost" type="submit" style="margin-top:12px">${icon('plus')}ضيف وجهة</button>
  </form>
</div>`;
}

function settingsSection({ settings, mode, auth, tokenBlock, users, destinations }) {
  const info = MODE_INFO[mode] || MODE_INFO.none;
  return `<div class="section" id="settings">
<div class="card">
  <h2>${icon('settings')}الإعدادات</h2>
  <div class="moderow">
    <span class="pill ${info.pill}">${icon('settings')}الوضع الحالي: ${info.label}</span>
    <span class="hint" style="margin:0">${info.hint}</span>
  </div>
  <form method="post" action="/settings" style="margin-top:14px">
    <div class="grid2">
      <div class="field">
        <label for="channel_name">اسم القناة</label>
        <input type="text" id="channel_name" name="channel_name" value="${esc(settings.channelName)}" placeholder="مثال: كنيسة سوتيريا">
        <p class="hint">بيظهر في الشريط فوق.</p>
      </div>
      <div class="field">
        <label for="channel_name_2">اسم القناة في الشريط</label>
        <input type="text" id="channel_name_2" value="${esc(settings.channelName)}" disabled>
        <p class="hint">بيتغير من الخانة اللي فوق.</p>
      </div>
    </div>
    <div class="grid2" style="margin-top:12px">
      <div class="field">
        <label for="google_client_id">Google client id (اختياري)</label>
        <input type="text" id="google_client_id" name="google_client_id" value="${esc(settings.googleClientId)}" dir="ltr" placeholder="xxxx.apps.googleusercontent.com">
        <p class="hint">لو حطيته مع السر، اللوحة تعمل حدث البث وترفع الصورة تلقائي.</p>
      </div>
      <div class="field">
        <label for="google_client_secret">Google client secret (اختياري)</label>
        <input type="password" id="google_client_secret" name="google_client_secret" autocomplete="off" placeholder="${settings.hasClientSecret ? 'محفوظ — اكتب سر جديد لتغييره' : 'لسه مش محفوظ'}">
        <p class="hint">${settings.hasClientSecret ? 'محفوظ حاليًا: <b dir="ltr">' + esc(settings.clientSecretMasked) + '</b>' : 'من Google Cloud Console ← Credentials.'}</p>
      </div>
    </div>
    <button class="btn btn-primary" type="submit" style="margin-top:14px">${icon('check')}حفظ الإعدادات</button>
  </form>
  <div class="clearrow">
    ${settings.hasStreamKey ? `<form method="post" action="/settings" onsubmit="return confirm('تمسح مفتاح البث؟')"><input type="hidden" name="clear_stream_key" value="1"><button class="btn btn-ghost btn-sm danger" type="submit">${icon('trash')}امسح مفتاح البث</button></form>` : ''}
    ${settings.hasClientSecret ? `<form method="post" action="/settings" onsubmit="return confirm('تمسح سر جوجل؟')"><input type="hidden" name="clear_client_secret" value="1"><button class="btn btn-ghost btn-sm danger" type="submit">${icon('trash')}امسح سر جوجل</button></form>` : ''}
  </div>
  ${mode === 'full' ? `<div class="chanline" style="margin-top:12px">${icon('check')}<span>قناة يوتيوب مربوطة${auth && auth.channelTitle ? ': <b>' + esc(auth.channelTitle) + '</b>' : ''}</span><a class="btn btn-ghost btn-sm" href="/auth/google">إعادة الربط</a></div>${tokenBlock}` : ''}
  ${mode === 'oauth-needed' ? `<div class="authbox" style="margin-top:12px"><div class="chanline">${icon('alert')}<span>بيانات جوجل محفوظة. اربط القناة مرة واحدة عشان المسار الكامل يشتغل.</span></div><a class="btn btn-primary btn-sm" href="/auth/google">اربط قناة يوتيوب</a></div>` : ''}
</div>

${destinationsCard(destinations)}
<div class="card">
  <h2>${icon('key')}المستخدمون</h2>
  <p class="hint" style="margin:0 0 10px">أي حد تضيفه هنا يدخل اللوحة باسمه وكلمة السر بتاعته. «بث فقط» يشوف المصادر ويبدأ ويوقف بث، ومش يقدر يعدل حاجة ولا يفتح الإعدادات ولا يشوف مفتاح البث.</p>
  ${users && users.length
    ? users.map((u) => `<div class="src">
    <div class="src-ico">${icon('key')}</div>
    <div class="src-body">
      <div class="src-name">${esc(u.name)}</div>
      <div class="src-url" style="text-align:right">${u.role === 'broadcast' ? 'بث فقط' : 'كامل'}</div>
    </div>
    <form method="post" action="/users/delete" onsubmit="return confirm('تشيل المستخدم ده؟')">
      <input type="hidden" name="id" value="${esc(u.id)}">
      <button class="btn btn-ghost btn-sm danger" type="submit">${icon('trash')}شيل</button>
    </form>
  </div>`).join('')
    : '<p class="log-empty">مفيش مستخدمين تانيين. انت داخل بكلمة سر اللوحة الأساسية.</p>'}
  <form method="post" action="/users/add" style="margin-top:12px">
    <div class="grid2">
      <div class="field">
        <label for="u-name">الاسم</label>
        <input type="text" name="name" id="u-name" placeholder="مثال: مينا" required>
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
        <option value="broadcast">بث فقط</option>
        <option value="full">كامل</option>
      </select>
    </div>
    <button class="btn btn-ghost" type="submit" style="margin-top:12px">${icon('plus')}ضيف مستخدم</button>
  </form>
</div>
</div>`;
}

function panelPage({ sources, status, auth, lastBroadcast, mode, settings, destinations, notice, noticeKind, now, role, userName, users }) {
  const isFull = role === 'full';
  const busy = ['starting', 'live', 'stopping'].includes(status.status);
  const watchUrl = status.watchUrl || (lastBroadcast && lastBroadcast.watchUrl) || null;

  const noticeHtml = notice
    ? `<div class="banner ${noticeKind === 'bad' ? 'err' : noticeKind === 'ok' ? 'ok' : 'info'}">${icon(noticeKind === 'bad' ? 'alert' : noticeKind === 'ok' ? 'check' : 'info')}<div>${esc(notice)}</div></div>`
    : '';

  const sourcesRows = sources.length
    ? sources.map((s) => (isFull ? `<div class="src">
  <div class="src-ico">${icon('live')}</div>
  <div class="src-body">
    <div class="src-name">${esc(s.name)}</div>
    <div class="src-url">${esc(s.url)}</div>
    <details class="edit">
      <summary>${icon('edit')}تعديل</summary>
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
  <div class="src-ico">${icon('live')}</div>
  <div class="src-body">
    <div class="src-name">${esc(s.name)}</div>
    <div class="src-url">${esc(s.url)}</div>
  </div>
</div>`)).join('')
    : `<p class="log-empty">مفيش مصادر لسه.${isFull ? ' ضيف أول مصدر من الفورم تحت.' : ' اطلب من المسؤول يضيف مصدر.'}</p>`;

  const tokenBlock = auth && auth.refreshToken && !auth.fromEnv
    ? `<details class="tokline">
        <summary>${icon('key')}نسخ التوكن (عشان الإذن يفضل بعد أي نشر)</summary>
        <p class="hint">الصقه في متغير <b>GOOGLE_REFRESH_TOKEN</b> على السيرفر. متشاركوش مع حد.</p>
        <input type="text" readonly value="${esc(auth.refreshToken)}" onclick="this.select()" dir="ltr">
      </details>`
    : '';

  const body = `<div class="section" id="live">
${noticeHtml}
${bannerFor(status)}
<div class="cards3">
  <div class="stat">
    <div class="stat-head">${icon('clock')}المدة</div>
    <div class="stat-value" id="elapsed">${status.startedAt && busy ? fmtDur(status.startedAt) : '00:00:00'}</div>
  </div>
  <div class="stat">
    <div class="stat-head">${icon('info')}الحالة</div>
    <div><span class="pill ${PILL[status.status] || 'grey'}" id="pill"><i class="dot"></i><span id="pill-text">${esc(LABELS[status.status] || status.status)}</span></span></div>
    ${status.endAt && busy ? `<div class="hint">هيوقف ${esc(fmtTime(status.endAt))}</div>` : ''}
  </div>
  <div class="stat wide">
    <div class="stat-head"><i class="dot ${busy ? 'red' : 'grey'}"></i>${busy ? 'البث الآن مباشر على YouTube' : 'البث على YouTube'}</div>
    <div class="urlrow">
      <a class="url${watchUrl ? '' : ' none'}" id="watch" href="${esc(watchUrl || '#')}" target="_blank" rel="noopener">${watchUrl ? esc(watchUrl.replace(/^https?:\/\//, '')) : 'مفيش بث شغال دلوقتي'}</a>
      <button class="iconbtn" id="copy" type="button" title="نسخ الرابط" style="${watchUrl ? '' : 'display:none'}">${icon('copy')}</button>
    </div>
  </div>
</div>

<div id="stopbox" style="display:${busy ? 'flex' : 'none'};margin-bottom:14px">
  <form method="post" action="/stop" onsubmit="return confirm('تقفل البث؟')" style="width:100%">
    <button class="btn btn-danger btn-block" type="submit">${icon('stop')}وقف البث</button>
  </form>
</div>

${broadcastCard({ sources, destinations, mode, auth, now, busy, isFull })}

<div class="card">
  <h2>${icon('sources')}سجل ffmpeg</h2>
  <p class="log-empty" id="log-empty" style="display:${(status.log || []).length ? 'none' : 'block'}">مفيش لوج لسه. أول ما يبدأ بث هتلاقي آخر السطور هنا.</p>
  <pre class="log" id="log" style="display:${(status.log || []).length ? 'block' : 'none'}">${esc((status.log || []).join('\n'))}</pre>
</div>
</div>

<div class="section" id="sources">
<div class="card">
  <h2>${icon('sources')}المصادر</h2>
  ${sourcesRows}
</div>
${isFull ? `<div class="card">
  <h2>${icon('plus')}مصدر جديد</h2>
  <form method="post" action="/sources/add">
    <div class="grid2">
      <div class="field">
        <label for="s-name">اسم المصدر</label>
        <input type="text" name="name" id="s-name" placeholder="مثال: بث الكنيسة" required>
      </div>
      <div class="field">
        <label for="s-url">الرابط</label>
        <input type="text" name="url" id="s-url" placeholder="https://example.com/live/index.m3u8" dir="ltr" required>
      </div>
    </div>
    <button class="btn btn-ghost" type="submit" style="margin-top:12px">${icon('plus')}أضف مصدر</button>
  </form>
</div>` : ''}
</div>

${isFull ? settingsSection({ settings, mode, auth, tokenBlock, users, destinations }) : ''}`;

  const chanName = settings.channelName || (auth && auth.channelTitle) || '';
  const chan = chanName
    ? { text: chanName, off: false }
    : { text: 'قناة غير مربوطة', off: true };

  return layout({ title: 'لوحة البث · سوتيريا', body, script: SCRIPT, active: 'live', chan, isFull, mode });
}


function loginPage(error) {
  const body = `<div class="login-wrap">
  <div class="login-card">
    ${error ? `<div class="banner err">${icon('alert')}<div>${esc(error)}</div></div>` : ''}
    <div class="card">
      <h2>${icon('key')}دخول اللوحة</h2>
      <form method="post" action="/login">
        <div class="field">
          <label for="name">الاسم</label>
          <input type="text" name="name" id="name" autocomplete="username" placeholder="سيبه فاضي لو بتدخل بكلمة سر اللوحة">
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

module.exports = { panelPage, loginPage, messagePage, esc };
