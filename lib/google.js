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
  const json = await postForm(TOKEN_URL, {
    client_id: id,
    client_secret: secret,
    refresh_token: auth.refreshToken,
    grant_type: 'refresh_token'
  });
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
async function createLive({ title, description, privacy, startAt }) {
  const t = String(title || 'بث مباشر').slice(0, 100);

  const live = await api('/liveStreams', {
    method: 'POST',
    query: { part: 'id,snippet,cdn,status' },
    body: {
      snippet: { title: t },
      cdn: { ingestionType: 'rtmp', resolution: 'variable', frameRate: 'variable' },
      contentDetails: { isReusable: false }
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
        privacyStatus: privacy === 'unlisted' ? 'unlisted' : 'public',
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

async function transition(broadcastId, broadcastStatus) {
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
  api,
  getChannel,
  createLive,
  setThumbnail,
  transition,
  streamStatus
};
