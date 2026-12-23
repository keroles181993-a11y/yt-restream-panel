'use strict';

// فيسبوك: توكن صفحة واحد، بيتحفظ زي أي سر تاني وبيتبعت للـGraph API بس.
// كل نداء هنا بيتنادى بطلب صريح من المستخدم أو من الكاش، ومفيش أي polling.

const V = process.env.FB_API_VERSION || 'v21.0';
const BASE = 'https://graph.facebook.com/' + V;

async function get(pathname, params, token) {
  const u = new URL(BASE + pathname);
  for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, String(v));
  u.searchParams.set('access_token', token);
  const r = await fetch(u, { headers: { accept: 'application/json' } });
  let j = null;
  try { j = await r.json(); } catch { j = null; }
  if (!r.ok || (j && j.error)) {
    const msg = (j && j.error && (j.error.message || j.error.type)) || ('HTTP ' + r.status);
    const e = new Error(msg);
    e.status = r.status;
    e.body = j;
    throw e;
  }
  return j;
}

// أول صفحة على التوكن — غالبًا الصفحة نفسها لو التوكن توكن صفحة
async function resolvePage(token) {
  try {
    const me = await get('/me', { fields: 'id,name' }, token);
    if (me && me.id) return { id: me.id, name: me.name || null };
  } catch { /* جرّب الحساب */ }
  const acc = await get('/me/accounts', { fields: 'id,name,access_token', limit: 1 }, token);
  const p = (acc.data || [])[0];
  if (!p) throw new Error('التوكن مش شايف أي صفحة');
  return { id: p.id, name: p.name || null, pageToken: p.access_token || null };
}

// المشاهدات: بنجرب insights الأول، ولو مش متاحة بنجمع مشاهدات فيديوهات الصفحة
async function pageViews(token) {
  const page = await resolvePage(token);
  const t = page.pageToken || token;
  try {
    const ins = await get('/' + page.id + '/insights', {
      metric: 'page_video_views', period: 'day', date_preset: 'yesterday'
    }, t);
    const d = (ins.data || [])[0];
    const v = d && d.values && d.values[0] ? Number(d.values[0].value || 0) : null;
    if (v !== null) return { ok: true, source: 'insights', views: v, page };
  } catch { /* جرّب الفيديوهات */ }
  const vids = await get('/' + page.id + '/videos', { fields: 'id,views', limit: 50 }, t);
  const rows = vids.data || [];
  const total = rows.reduce((n, x) => n + (Number(x.views) || 0), 0);
  return { ok: true, source: 'videos', views: total, videos: rows.length, page };
}

// فحص صريح: بيقول شغال ولا لأ، وبيقروش إيه
async function checkToken(token) {
  const t = String(token || '').trim();
  if (!t) return { ok: false, code: 'missing', message: 'مفيش توكن فيسبوك محفوظ.' };
  try {
    const page = await resolvePage(t);
    let views = null;
    let source = null;
    try {
      const v = await pageViews(t);
      views = v.views;
      source = v.source;
    } catch (e) {
      return {
        ok: false, code: 'no_insights',
        message: 'التوكن شغال وبيشوف صفحة «' + (page.name || page.id) + '»، بس مش قادر يقرا المشاهدات — ناقصه صلاحية read_insights.',
        page
      };
    }
    return {
      ok: true, code: 'ok',
      message: 'التوكن شغال — بيقرا صفحة «' + (page.name || page.id) + '» والمشاهدات (' + views + ' من ' + source + ').',
      page, views, source
    };
  } catch (e) {
    return { ok: false, code: 'bad', message: 'التوكن مش شغال: ' + (e.message || 'رفضه فيسبوك') };
  }
}


// بث مباشر من غير أي خطوة يدوية: بنعمل live_video على الصفحة وناخد عنوان البث بتاعه
async function createLiveVideo(token, opts) {
  const o = opts || {};
  if (process.env.FB_FAKE) {
    return {
      id: 'fake-fb-video',
      streamUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/FAKE-KEY',
      secureStreamUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/FAKE-KEY',
      watchUrl: 'https://www.facebook.com/fake-fb-video'
    };
  }
  const page = await resolvePage(token);
  const t = page.pageToken || token;
  const body = new URLSearchParams();
  body.set('title', String(o.title || 'بث مباشر').slice(0, 200));
  if (o.description) body.set('description', String(o.description).slice(0, 5000));
  // فيسبوك مستني نص LIVE_NOW، مش JSON — الصيغة القديمة كانت بترجع (#100)
  body.set('status', 'LIVE_NOW');
  body.set('access_token', t);
  const r = await fetch(BASE + '/' + page.id + '/live_videos', { method: 'POST', body });
  const j = await r.json().catch(() => null);
  if (!r.ok || (j && j.error)) {
    const e = new Error((j && j.error && (j.error.message || j.error.type)) || ('HTTP ' + r.status));
    e.status = r.status;
    e.body = j;
    throw e;
  }
  const url = j.secure_stream_url || j.stream_url || null;
  return {
    id: j.id || null,
    streamUrl: j.stream_url || null,
    secureStreamUrl: j.secure_stream_url || url,
    watchUrl: j.id ? 'https://www.facebook.com/' + j.id : null,
    page
  };
}

async function endLiveVideo(token, videoId) {
  if (!videoId) return { ok: true };
  if (process.env.FB_FAKE) return { ok: true };
  const page = await resolvePage(token);
  const t = page.pageToken || token;
  const body = new URLSearchParams();
  body.set('end_live_video', 'true');
  body.set('access_token', t);
  const r = await fetch(BASE + '/' + videoId, { method: 'POST', body });
  const j = await r.json().catch(() => null);
  if (!r.ok || (j && j.error)) throw new Error((j && j.error && j.error.message) || ('HTTP ' + r.status));
  return { ok: true };
}

// لينك الفيديو الحقيقي بعد ما البث يقفل: فيسبوك بيرجّع permalink_url نسبي
// (/<page-scoped>/videos/<id>) وبيتحول لرابط كامل. معرّف البث المباشر نفسه مش لينك صالح،
// وده اللي كان بيتكتب في السجل قبل كده.
async function permalinkOf(token, videoId) {
  if (!videoId) return null;
  if (process.env.FB_FAKE) return 'https://www.facebook.com/fake-fb-video';
  let t = token;
  try {
    const page = await resolvePage(token);
    if (page && page.pageToken) t = page.pageToken;
  } catch { /* بنجرب بالتوكن الأصلي */ }
  for (let i = 0; i < 3; i += 1) {
    try {
      const r = await fetch(BASE + '/' + encodeURIComponent(videoId) + '?fields=permalink_url&access_token=' + encodeURIComponent(t));
      const j = await r.json().catch(() => null);
      const p = j && j.permalink_url;
      if (p) return /^https?:/i.test(p) ? p : 'https://www.facebook.com' + p;
    } catch { /* محاولة تانية */ }
    await new Promise((res) => setTimeout(res, 2000));
  }
  return null;
}

// عنوان البث بيرجع كامل بالمفتاح في آخره؛ البانل بيفصله لعنوان ومفتاح
function splitStreamUrl(url) {
  const u = String(url || '').trim();
  const m = /^(rtmps?:\/\/[^/]+\/[^/]+)\/(.+)$/i.exec(u);
  if (m) return { serverUrl: m[1], key: m[2] };
  const i = u.lastIndexOf('/');
  if (i > 0) return { serverUrl: u.slice(0, i), key: u.slice(i + 1) };
  return null;
}

module.exports = { checkToken, pageViews, resolvePage, createLiveVideo, endLiveVideo, permalinkOf, splitStreamUrl };
