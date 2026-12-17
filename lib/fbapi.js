'use strict';

// وجهة فيسبوك عن طريق Graph API: بنعمل فيديو مباشر، بناخد مفتاح البث اللي فيسبوك بيرجعه،
// وبنقفل الفيديو من نفس المكان لما البث يخلص.

const VERSION = String(process.env.FB_GRAPH_VERSION || 'v21.0').replace(/^\/+|\/+$/g, '');
const BASE = 'https://graph.facebook.com/' + VERSION;

function graphError(e) {
  const g = (e && e.graph) || {};
  const msg = String(g.message || (e && e.message) || 'سبب غير معروف');
  const code = g.code != null ? ' [' + g.code + (g.error_subcode != null ? '/' + g.error_subcode : '') + ']' : '';
  if (g.code === 190) {
    return 'توكن فيسبوك مش صالح أو منتهي. جدد توكن الصفحة من تطبيق Meta وحطه تاني.' + code;
  }
  if (g.code === 200 || /permission/i.test(msg)) {
    return 'التوكن مش معاه صلاحية النشر على الصفحة (محتاج pages_manage_posts و publish_video).' + ' — ' + msg + code;
  }
  if (g.code === 100 && /nonexisting|does not exist|unknown path/i.test(msg)) {
    return 'الصفحة أو التوكن مش متطابقين. اتأكد من رقم الصفحة.' + ' — ' + msg + code;
  }
  return 'فيسبوك رفض الطلب: ' + msg + code;
}

async function call(path, options) {
  const opts = options || {};
  const url = new URL(BASE + path);
  if (opts.token) url.searchParams.set('access_token', String(opts.token));
  for (const [k, v] of Object.entries(opts.params || {})) {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  }
  let res;
  try {
    res = await fetch(url, { method: opts.method || 'GET', signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(Number(opts.timeoutMs || 20000)) : undefined });
  } catch (e) {
    const err = new Error('مش قادر أوصل لفيسبوك');
    err.network = true;
    throw err;
  }
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  if (!res.ok || (json && json.error)) {
    const err = new Error((json && json.error && json.error.message) || ('HTTP ' + res.status));
    err.graph = json && json.error ? json.error : { message: 'HTTP ' + res.status };
    err.status = res.status;
    throw err;
  }
  return json;
}

// بيفحص التوكن والصفحة من غير ما يعمل أي فيديو
async function verify(pageId, token) {
  const id = String(pageId || '').trim();
  if (!id) return { ok: false, code: 'no_page', error: 'رقم الصفحة مطلوب.' };
  if (!String(token || '').trim()) return { ok: false, code: 'no_token', error: 'توكن الصفحة مطلوب.' };
  try {
    const j = await call('/' + encodeURIComponent(id), { token: token, params: { fields: 'name,followers_count' } });
    return { ok: true, id: j.id || id, name: j.name || null, followers: j.followers_count == null ? null : j.followers_count };
  } catch (e) {
    if (e && e.network) return { ok: false, code: 'network', error: 'مش قادر أوصل لفيسبوك. جرب تاني.' };
    return { ok: false, code: 'graph', error: graphError(e) };
  }
}

// بيعمل فيديو مباشر فورًا وبيرجع عنوان البث والمفتاح
async function createLive(pageId, token, info) {
  const id = String(pageId || '').trim();
  const data = info || {};
  if (!id) return { ok: false, code: 'no_page', error: 'رقم الصفحة مطلوب.' };
  if (!String(token || '').trim()) return { ok: false, code: 'no_token', error: 'توكن الصفحة مطلوب.' };
  try {
    const j = await call('/' + encodeURIComponent(id) + '/live_videos', {
      method: 'POST',
      token: token,
      params: {
        status: 'LIVE_NOW',
        title: String(data.title || 'بث مباشر').slice(0, 120),
        description: String(data.description || '')
      }
    });
    const secure = String(j.secure_stream_url || '');
    const plain = String(j.stream_url || '');
    const chosen = /^rtmps:\/\//i.test(secure) ? secure : (plain || secure);
    const m = /^(.*\/rtmp\/)(.+)$/.exec(chosen);
    if (!m) return { ok: false, code: 'no_stream_url', error: 'فيسبوك رجع فيديو من غير عنوان بث صالح.' };
    return {
      ok: true,
      videoId: j.id || null,
      serverUrl: m[1],
      key: m[2],
      watchUrl: j.id ? 'https://www.facebook.com/' + j.id : null,
      permalink: j.permalink_url || null
    };
  } catch (e) {
    if (e && e.network) return { ok: false, code: 'network', error: 'مش قادر أوصل لفيسبوك. جرب تاني.' };
    return { ok: false, code: 'graph', error: graphError(e) };
  }
}

// بيقفل الفيديو المباشر على فيسبوك
async function endLive(videoId, token) {
  const id = String(videoId || '').trim();
  if (!id) return { ok: false, code: 'no_id', error: 'مفيش رقم فيديو.' };
  if (!String(token || '').trim()) return { ok: false, code: 'no_token', error: 'توكن الصفحة مطلوب.' };
  try {
    await call('/' + encodeURIComponent(id), { method: 'POST', token: token, params: { end_live_video: 'true' } });
    return { ok: true };
  } catch (e) {
    if (e && e.network) return { ok: false, code: 'network', error: 'مش قادر أوصل لفيسبوك. جرب تاني.' };
    return { ok: false, code: 'graph', error: graphError(e) };
  }
}

module.exports = { verify, createLive, endLive, graphError };
