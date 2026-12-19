'use strict';

// أرقام لوحة التحكم: كلها من الـAPIs الحقيقية، وبتتخزن ساعة كاملة عشان السيرفر مايدفعش تمنها.
// مفيش أي رقم مخترع: اللي مش متاح بيرجع null والباكدج مابيعرضهوش.

const google = require('./google');
const facebook = require('./facebook');
const store = require('./store');

const TTL_MS = 60 * 60 * 1000;
let cache = { at: 0, data: null };
let inflight = null;

async function collect() {
  const out = { at: Date.now(), yt: null, channel: null, fb: null, videos: [], errors: [] };
  const s = store.getSettings();
  const snap = { watchUrl: null };
  try {
    const st = store.getActiveBroadcast && store.getActiveBroadcast();
    if (st && st.watchUrl) snap.watchUrl = st.watchUrl;
  } catch { /* ignore */ }
  const videoId = snap.watchUrl ? (/([A-Za-z0-9_-]{11})/.exec(snap.watchUrl) || [])[1] : null;

  try {
    if (videoId) out.yt = await google.videoStats(videoId);
  } catch (e) { out.errors.push('yt:' + (e.message || '?')); }
  try {
    out.channel = await google.channelStats();
  } catch (e) { out.errors.push('channel:' + (e.message || '?')); }
  try {
    out.videos = await google.recentVideos(3);
  } catch (e) { out.errors.push('videos:' + (e.message || '?')); }
  if (s.facebookToken) {
    try {
      const r = await facebook.pageViews(s.facebookToken);
      out.fb = { views: r.views, source: r.source, page: r.page ? r.page.name : null };
    } catch (e) { out.errors.push('fb:' + (e.message || '?')); }
  }
  return out;
}

async function get(force) {
  if (!force && cache.data && Date.now() - cache.at < TTL_MS) return cache.data;
  if (inflight) return inflight;
  inflight = collect().then((d) => { cache = { at: Date.now(), data: d }; inflight = null; return d; })
    .catch((e) => { inflight = null; return { at: Date.now(), yt: null, channel: null, fb: null, videos: [], errors: [String(e.message || e)] }; });
  return inflight;
}

module.exports = { get, TTL_MS };
