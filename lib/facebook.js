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

module.exports = { checkToken, pageViews, resolvePage };
