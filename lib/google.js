'use strict';

// كل نداءات يوتيوب بـ fetch العادي، من غير أي مكتبة.

const store = require('./store');

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const API = 'https://www.googleapis.com/youtube/v3';
const UPLOAD = 'https://www.googleapis.com/upload/youtube/v3';

const SCOPES = [
  'https://www.googleapis.com/auth/youtube',
  'https://www.googleapis.com/auth/youtube.force-ssl',
  'https://www.googleapis.com/auth/userinfo.email'
];

let cache = { token: null, exp: 0 };

// التوكن المتخزن في الذاكرة بيخص صاحب الربط الحالي — أي ربط جديد لازم يبدأ من نضيف
function forgetToken() {
  cache = { token: null, exp: 0 };
}

// جوجل بيرجّع refresh_token مرة واحدة بس (مع prompt=consent).
// لو رجع من غيره، الربط مش هيعيش بعد أول ساعة — فبنرفضه بدل ما نقول «اتوصل» وهو مش متوصل.
function checkTokens(tokens) {
  if (!tokens || typeof tokens !== 'object') {
    return { ok: false, reason: 'جوجل مارجّعش أي توكن — جرّب الربط تاني' };
  }
  if (!tokens.refresh_token) {
    return {
      ok: false,
      reason: 'جوجل رجّع توكن وصول من غير refresh token، فالربط هيموت بعد ساعة. ' +
        'ادخل myaccount.google.com/permissions واشيل إذن اللوحة، وبعدين اربط تاني من هنا'
    };
  }
  return { ok: true };
}

// invalid_grant = التوكن نفسه انتهى أو اتلغى (مش مشكلة شبكة ولا صلاحيات)
function isAuthDead(e) {
  return !!(e && e.body && e.body.error === 'invalid_grant');
}

function creds() {
  const settings = store.getSettings();
  const id = String(settings.googleClientId || process.env.GOOGLE_CLIENT_ID || '').trim();
  const secret = String(settings.googleClientSecret || process.env.GOOGLE_CLIENT_SECRET || '').trim();
  if (!id || !secret) {
    throw new Error('محتاج تحط Google client id و secret في الإعدادات');
  }
  return { id, secret };
}

function authUrl(redirectUri, state) {
  const { id } = creds();
  const u = new URL(AUTH_URL);
  u.searchParams.set('client_id', id);
  u.searchParams.set('redirect_uri', redirectUri);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', SCOPES.join(' '));
  u.searchParams.set('access_type', 'offline');
  u.searchParams.set('prompt', 'consent');
  u.searchParams.set('include_granted_scopes', 'true');
  u.searchParams.set('state', state);
  return u.toString();
}

async function postForm(url, params) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params)
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  if (!res.ok) {
    const e = new Error(json.error_description || json.error || ('HTTP ' + res.status));
    e.status = res.status;
    e.body = json;
    throw e;
  }
  return json;
}

async function exchangeCode(code, redirectUri) {
  const { id, secret } = creds();
  return postForm(TOKEN_URL, {
    code,
    client_id: id,
    client_secret: secret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code'
  });
}

async function accessToken() {
  if (cache.token && Date.now() < cache.exp - 60000) return cache.token;
  const auth = store.getAuth();
  if (!auth || !auth.refreshToken) {
    throw new Error('محتاج تعمل إذن جوجل الأول من زرار "اربط قناة يوتيوب"');
  }
  const { id, secret } = creds();
  let json;
  try {
    json = await postForm(TOKEN_URL, {
      client_id: id,
      client_secret: secret,
      refresh_token: auth.refreshToken,
      grant_type: 'refresh_token'
    });
  } catch (e) {
    if (isAuthDead(e)) {
      // بنعلّم الحالة إنها منتهية عشان اللوحة تعرضها بدل ما تفشل بصمت عند البدء
      store.markAuthExpired(e.message);
      const err = new Error('ربط يوتيوب انتهى أو اتلغى — اربط القناة تاني من الإعدادات');
      err.code = 'auth_expired';
      err.body = e.body;
      throw err;
    }
    throw e;
  }
  cache = { token: json.access_token, exp: Date.now() + (Number(json.expires_in) || 3600) * 1000 };
  return cache.token;
}

async function api(pathname, { method = 'GET', query, body } = {}) {
  const token = await accessToken();
  const u = new URL(API + pathname);
  for (const [k, v] of Object.entries(query || {})) u.searchParams.set(k, String(v));
  const res = await fetch(u, {
    method,
    headers: Object.assign(
      { authorization: 'Bearer ' + token },
      body ? { 'content-type': 'application/json' } : {}
    ),
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  if (!res.ok) {
    const msg = json && json.error && json.error.message ? json.error.message : ('HTTP ' + res.status);
    const e = new Error(msg);
    e.status = res.status;
    e.body = json;
    throw e;
  }
  return json;
}

async function getChannel() {
  const r = await api('/channels', { query: { part: 'snippet', mine: 'true' } });
  const item = (r.items || [])[0];
  return item && item.snippet ? item.snippet.title : null;
}

// إنشاء liveStream + liveBroadcast وربطهم، وإرجاع عنوان RTMP والمفتاح.
const PRIVACY = new Set(['private', 'unlisted', 'public']);
function privacyOf(v) {
  return PRIVACY.has(String(v || '')) ? String(v) : 'unlisted';
}

async function createLive({ title, description, privacy, startAt }) {
  const t = String(title || 'بث مباشر').slice(0, 100);
  // منفذ اختبار: بيسجل النداء بدل ما يكلم يوتيوب، عشان الاختبارات تتأكد إن الوضع الكامل بينده فعلًا
  if (process.env.GOOGLE_FAKE) {
    const rec = { title: t, description: String(description || ''), privacy: privacyOf(privacy), startAt: String(startAt || '') };
    try { require('node:fs').appendFileSync(process.env.GOOGLE_FAKE, JSON.stringify(rec) + '\n'); } catch { /* ignore */ }
    return {
      broadcastId: 'fake-broadcast', streamId: 'fake-stream',
      rtmpUrl: 'rtmp://fake.invalid/live', streamKey: 'fake-key',
      watchUrl: 'https://www.youtube.com/watch?v=fake-broadcast'
    };
  }

  const live = await api('/liveStreams', {
    method: 'POST',
    query: { part: 'id,snippet,cdn,status' },
    body: {
      snippet: { title: t },
      cdn: { ingestionType: 'rtmp', resolution: 'variable', frameRate: 'variable' }
    }
  });

  const broadcast = await api('/liveBroadcasts', {
    method: 'POST',
    query: { part: 'id,snippet,status,contentDetails' },
    body: {
      snippet: {
        title: t,
        description: String(description || ''),
        scheduledStartTime: (startAt || new Date()).toISOString()
      },
      status: {
        privacyStatus: privacyOf(privacy),
        selfDeclaredMadeForKids: false
      },
      contentDetails: {
        enableAutoStart: true,
        enableAutoStop: false,
        enableDvr: true,
        recordFromStart: true,
        monitorStream: { enableMonitorStream: false }
      }
    }
  });

  await api('/liveBroadcasts/bind', {
    method: 'POST',
    query: { part: 'id,contentDetails', id: broadcast.id, streamId: live.id }
  });

  const ing = (live.cdn && live.cdn.ingestionInfo) || {};
  return {
    broadcastId: broadcast.id,
    streamId: live.id,
    rtmpUrl: ing.ingestionAddress,
    streamKey: ing.streamName,
    watchUrl: 'https://www.youtube.com/watch?v=' + broadcast.id
  };
}

async function setThumbnail(videoId, buffer, mimeType) {
  const token = await accessToken();
  const u = new URL(UPLOAD + '/thumbnails/set');
  u.searchParams.set('videoId', videoId);
  u.searchParams.set('uploadType', 'media');
  const res = await fetch(u, {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + token,
      'content-type': mimeType || 'image/jpeg',
      'content-length': String(buffer.length)
    },
    body: buffer
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  if (!res.ok) {
    const msg = json && json.error && json.error.message ? json.error.message : ('HTTP ' + res.status);
    const e = new Error(msg);
    e.status = res.status;
    e.body = json;
    throw e;
  }
  return json;
}

// حالة القناة: العنوان، وهل مسموح برفع صورة مصغرة (longUploadsStatus بيتفتح بنفس تأكيد التليفون)
async function channelStatus() {
  const r = await api('/channels', { query: { part: 'snippet,status', mine: 'true' } });
  const item = (r.items || [])[0] || {};
  const st = item.status || {};
  return {
    id: item.id || null,
    title: (item.snippet || {}).title || null,
    longUploadsStatus: st.longUploadsStatus || null,
    privacyStatus: st.privacyStatus || null
  };
}

// الصلاحيات الممنوحة فعلاً للحساب المربوط
async function grantedScopes() {
  const token = await accessToken();
  const res = await fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(token));
  const j = await res.json().catch(() => ({}));
  if (!res.ok || typeof j.scope !== 'string' || !j.scope.trim()) throw new Error('مش قادر أتأكد من صلاحيات يوتيوب.');
  return j.scope.split(/\s+/).filter(Boolean);
}

// تعديل عنوان/وصف فيديو موجود من غير ما نلمس باقي البيانات
async function updateVideo(videoId, { title, description, privacy, stillLive } = {}) {
  const cur = await api('/videos', { query: { part: 'snippet,status', id: videoId } });
  const item = (cur.items || [])[0];
  if (!item) throw new Error('الفيديو مش موجود على القناة');
  const sn = item.snippet || {};
  const st = item.status || {};
  const body = {
    id: videoId,
    snippet: {
      title: String(title != null && title !== '' ? title : (sn.title || 'بث مباشر')).slice(0, 100),
      description: String(description != null ? description : (sn.description || '')).slice(0, 5000),
      categoryId: sn.categoryId || '22'
    }
  };
  for (const key of ['tags', 'defaultLanguage', 'defaultAudioLanguage']) {
    if (sn[key] != null) body.snippet[key] = sn[key];
  }
  const parts = ['snippet'];
  const priv = String(privacy || '');
  if (['private', 'unlisted', 'public'].includes(priv) && priv !== st.privacyStatus) {
    body.status = { privacyStatus: priv };
    for (const key of ['embeddable', 'license', 'publicStatsViewable', 'selfDeclaredMadeForKids', 'containsSyntheticMedia']) {
      if (st[key] != null) body.status[key] = st[key];
    }
    parts.push('status');
  }
  if (stillLive && !stillLive()) throw new Error('البث وقف قبل تطبيق البيانات.');
  return api('/videos', { method: 'PUT', query: { part: parts.join(',') }, body });
}

// إحصاءات حقيقية من يوتيوب: مشاهدات فيديو، ومشاهدين متزامنين للبث، وإجمالي مشاهدات القناة
async function videoStats(videoId) {
  if (!videoId) return null;
  if (process.env.GOOGLE_FAKE) return { views: 0, concurrent: 0, likes: 0, title: 'fake' };
  const r = await api('/videos', { query: { part: 'statistics,liveStreamingDetails,snippet', id: videoId } });
  const item = (r.items || [])[0];
  if (!item) return null;
  const st = item.statistics || {};
  const live = item.liveStreamingDetails || {};
  return {
    views: Number(st.viewCount || 0),
    likes: Number(st.likeCount || 0),
    concurrent: Number(live.concurrentViewers || 0),
    title: (item.snippet && item.snippet.title) || null
  };
}

async function channelStats() {
  if (process.env.GOOGLE_FAKE) return { views: 0, subscribers: 0, videos: 0 };
  const r = await api('/channels', { query: { part: 'statistics', mine: 'true' } });
  const item = (r.items || [])[0];
  const st = (item && item.statistics) || {};
  return { views: Number(st.viewCount || 0), subscribers: Number(st.subscriberCount || 0), videos: Number(st.videoCount || 0) };
}

async function recentVideos(limit) {
  if (process.env.GOOGLE_FAKE) return [];
  const ch = await api('/channels', { query: { part: 'contentDetails', mine: 'true' } });
  const uploads = ch.items && ch.items[0] && ch.items[0].contentDetails && ch.items[0].contentDetails.relatedPlaylists
    ? ch.items[0].contentDetails.relatedPlaylists.uploads : null;
  if (!uploads) return [];
  const r = await api('/playlistItems', { query: { part: 'snippet,contentDetails', playlistId: uploads, maxResults: String(limit || 3) } });
  return (r.items || []).map((it) => ({
    id: (it.contentDetails && it.contentDetails.videoId) || null,
    title: (it.snippet && it.snippet.title) || null,
    publishedAt: (it.contentDetails && it.contentDetails.videoPublishedAt) || (it.snippet && it.snippet.publishedAt) || null,
    thumb: (it.snippet && it.snippet.thumbnails && (it.snippet.thumbnails.medium || it.snippet.thumbnails.default) || {}).url || null
  }));
}

async function broadcastState(broadcastId) {
  if (process.env.GOOGLE_FAKE) {
    return { lifeCycleStatus: process.env.GOOGLE_FAKE_STATE || 'ready' };
  }
  const r = await api('/liveBroadcasts', { query: { part: 'status,id', id: broadcastId } });
  const item = (r.items || [])[0] || {};
  return { lifeCycleStatus: (item.status && item.status.lifeCycleStatus) || null };
}

async function transition(broadcastId, broadcastStatus) {
  if (process.env.GOOGLE_FAKE) {
    try { require('node:fs').appendFileSync(process.env.GOOGLE_FAKE, JSON.stringify({ action: 'transition', broadcastId, status: broadcastStatus }) + '\n'); } catch { /* ignore */ }
    return { ok: true };
  }
  return api('/liveBroadcasts/transition', {
    method: 'POST',
    query: { part: 'status', id: broadcastId, broadcastStatus }
  });
}

async function streamStatus(streamId) {
  const r = await api('/liveStreams', { query: { part: 'status', id: streamId } });
  const item = (r.items || [])[0];
  return item && item.status ? item.status.streamStatus : 'unknown';
}

module.exports = {
  authUrl,
  exchangeCode,
  accessToken,
  checkTokens,
  isAuthDead,
  forgetToken,
  api,
  getChannel,
  createLive,
  channelStatus,
  grantedScopes,
  updateVideo,
  setThumbnail,
  transition,
  broadcastState,
  videoStats,
  channelStats,
  recentVideos,
  streamStatus
};
