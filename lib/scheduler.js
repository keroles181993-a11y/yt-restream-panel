'use strict';

// جدولة البث: بيتحقق كل شوية من المواعيد المحفوظة ويبدأ/يوقف لوحده.
// مفيش cron ومفيش اعتماد على أي حاجة برة: المؤقت جوه العملية والمواعيد في state.json.

const store = require('./store');
const stream = require('./stream');

const CHECK_MS = Number(process.env.SCHEDULE_CHECK_MS || 20000);
const MISS_WINDOW_MS = 10 * 60 * 1000;

let timer = null;
let running = false;

function modeFor(settings, auth, destinations) {
  const hasGoogleCreds = !!(settings.googleClientId && settings.googleClientSecret);
  const hasDests = Array.isArray(destinations) ? destinations.length > 0 : false;
  if (hasGoogleCreds && auth && !auth.expiredAt && hasDests) return 'full';
  if (hasDests) return 'direct';
  if (hasGoogleCreds) return 'oauth-needed';
  return 'none';
}

async function tick() {
  if (running) return;
  running = true;
  try {
    const now = Date.now();
    for (const s of store.listSchedules()) {
      if (s.status !== 'pending') continue;
      const startMs = new Date(s.startAt).getTime();
      if (!startMs || startMs > now) continue;
      if (now - startMs > MISS_WINDOW_MS) {
        store.updateSchedule(s.id, { status: 'missed', note: 'فات موعده والسيرفر كان مشغول' });
        continue;
      }
      if (stream.busy()) {
        store.updateSchedule(s.id, { status: 'skipped', note: 'كان فيه بث شغال في نفس الوقت' });
        continue;
      }
      const source = store.getSource(s.sourceId);
      const destination = store.getDestination(s.destinationId);
      if (!source || !destination) {
        store.updateSchedule(s.id, { status: 'skipped', note: 'المصدر أو الوجهة اتمسحوا' });
        continue;
      }
      const settings = store.getSettings();
      const mode = modeFor(settings, store.getAuth(), store.listDestinations());
      const useApi = destination.platform === 'youtube' && mode === 'full';
      try {
        await stream.start({
          mode: useApi ? 'full' : 'direct',
          destination,
          source,
          title: s.title || settings.videoTitle || 'بث مباشر',
          description: settings.videoDescription || '',
          privacy: s.privacy === 'unlisted' ? 'unlisted' : 'public',
          endAt: s.endAt ? new Date(s.endAt) : null,
          thumbnail: store.getVideoThumb()
        });
        store.updateSchedule(s.id, { status: 'started', firedAt: new Date().toISOString() });
      } catch (e) {
        store.updateSchedule(s.id, { status: 'failed', note: String(e && e.message ? e.message : e).slice(0, 200) });
      }
    }
  } finally {
    running = false;
  }
}

function start() {
  if (timer) return;
  timer = setInterval(() => { tick().catch(() => {}); }, CHECK_MS);
  timer.unref();
  setTimeout(() => { tick().catch(() => {}); }, 5000).unref();
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

module.exports = { start, stop, tick, modeFor };
