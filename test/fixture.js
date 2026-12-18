'use strict';

// بيبني ملف حالة واقعي بنفس شكل ملفه الحقيقي، عن طريق lib/store.js نفسه
// (يعني نفس المخطط بالظبط). المستخدم في: DATA_DIR.
// التشغيل: DATA_DIR=/tmp/x node test/fixture.js

const fs = require('node:fs');
const path = require('node:path');

if (!process.env.DATA_DIR) {
  console.error('DATA_DIR مطلوب');
  process.exit(1);
}
fs.mkdirSync(process.env.DATA_DIR, { recursive: true });

const store = require('../lib/store');

store.setSettings({
  channelName: 'كنيسة سوتيريا',
  videoTitle: 'التسبحة',
  videoDescription: 'بث التسبحة',
  logoPosition: 'left',
  logoSize: 'medium',
  tickerMode: 'off',
  tickerDirection: 'ltr',
  fallbackEnabled: true,
  reconnectMax: 3,
  reconnectIntervalSec: 10
});

store.addSource('التسبحة', 'https://www.youtube.com/watch?v=gfNiK7D0TM8');

const yt = store.addDestination({
  name: 'الدير',
  platform: 'youtube',
  serverUrl: 'rtmps://a.rtmp.youtube.com:443/live2',
  key: 'test-yt-key-1234'
});
const fb = store.addDestination({
  name: 'فيسبوك',
  platform: 'facebook',
  serverUrl: 'rtmps://live-api-s.facebook.com:443/rtmp',
  key: 'test-fb-key-5678'
});
store.setDestinationEnabled(fb.id, false);

store.setSettings({
  googleClientId: '1234567890-example.apps.googleusercontent.com',
  googleClientSecret: 'test-client-secret'
});
store.setAuth({ refreshToken: 'test-refresh-token', channelTitle: 'قناة الدير' });

store.addSchedule({
  startAt: '2026-12-20T17:00:00.000Z',
  endAt: '2026-12-20T19:00:00.000Z',
  sourceId: store.listSources()[0].id,
  destinationId: store.listDestinations()[0].id,
  title: 'قداس الأحد'
});

store.addUser('مساعد', 'member123', 'member');

const logo = path.join(__dirname, '..', 'public', 'logo-mark.png');
if (fs.existsSync(logo)) store.saveLogo(fs.readFileSync(logo), 'image/png');

console.log('fixture ready: ' + path.join(process.env.DATA_DIR, 'state.json'));
console.log('sources=' + store.listSources().length +
  ' destinations=' + store.listDestinations().length +
  ' users=' + store.listUsers().length +
  ' logo=' + (store.getSettings().logoFile || 'none') +
  ' yt=' + (yt && yt.id ? 'ok' : 'missing') +
  ' fb=' + (fb && fb.id ? 'ok' : 'missing'));
