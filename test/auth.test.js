'use strict';

// اختبار ربط يوتيوب: بنتأكد إن اللوحة مبتقولش «اتوصل» غير لما يكون فيه refresh token،
// وإن التوكن المنتهي بيتعلّم على إنه منتهي بدل ما يفشل بصمت.
// التشغيل: node test/auth.test.js

const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'auth-data-'));

const store = require('../lib/store');
const google = require('../lib/google');

store.setSettings({
  googleClientId: '1234567890-example.apps.googleusercontent.com',
  googleClientSecret: 'test-client-secret'
});

// ١) فحص رد جوجل: من غير refresh token يبقى الربط مش صالح
assert.equal(google.checkTokens(null).ok, false, 'رد فاضي لازم يترفض');
assert.equal(google.checkTokens({ access_token: 'a' }).ok, false, 'توكن وصول لوحده لازم يترفض');
assert.equal(google.checkTokens({ access_token: 'a', refresh_token: 'r' }).ok, true, 'توكن مع refresh لازم يعدي');

// ٢) invalid_grant على التجديد: رسالة عربية واضحة + الحالة تتعلّم منتهية
store.setAuth({ refreshToken: 'dead-token', channelTitle: 'قناة الدير' });
assert.equal(store.getAuthState().connected, true);
assert.equal(store.getAuthState().expiredAt, null);

const realFetch = global.fetch;
global.fetch = async () => ({
  ok: false,
  status: 400,
  text: async () => JSON.stringify({
    error: 'invalid_grant',
    error_description: 'Token has been expired or revoked.'
  })
});

(async () => {
  let err = null;
  try {
    await google.accessToken();
  } catch (e) {
    err = e;
  }
  assert.ok(err, 'لازم يرمي خطأ لما جوجل يرفض التوكن');
  assert.equal(err.code, 'auth_expired');
  assert.match(err.message, /اربط/, 'الرسالة لازم تقول للمستخدم يربط تاني');

  const st = store.getAuthState();
  assert.equal(st.connected, true, 'التوكن لسه محفوظ، بس معلّم عليه منتهي');
  assert.ok(st.expiredAt, 'لازم يتسجل وقت الانتهاء');
  assert.match(st.expiredReason || '', /expired or revoked/, 'سبب جوجل لازم يتسجل');

  // ٣) ربط جديد بينضّف أثر الانتهاء
  store.setAuth({ refreshToken: 'fresh-token', channelTitle: 'قناة الدير' });
  const st2 = store.getAuthState();
  assert.equal(st2.expiredAt, null, 'الربط الجديد لازم يمسح الانتهاء القديم');
  assert.equal(st2.connected, true);

  // ٤) أخطاء تانية (مش invalid_grant) مبتعلّمش الحالة منتهية
  global.fetch = async () => ({
    ok: false,
    status: 503,
    text: async () => JSON.stringify({ error: 'backend_error' })
  });
  store.setAuth({ refreshToken: 'still-good', channelTitle: 'قناة الدير' });
  let err2 = null;
  try {
    await google.accessToken();
  } catch (e) {
    err2 = e;
  }
  assert.ok(err2, 'لازم يرمي الخطأ زي ما هو');
  assert.equal(err2.code, undefined);
  assert.equal(store.getAuthState().expiredAt, null, 'عطل شبكة مش معناه إن الربط انتهى');

  // ٥) شكل جوجل الحقيقي (snake_case) لازم يتقرا صح — ده الباج اللي خلّى الربط يتحفظ ويفضل «غير متوصل»
  store.setAuth({ access_token: 'a-token', refresh_token: 'google-shape-token', expires_in: 3599, token_type: 'Bearer' });
  assert.equal(store.getAuth().refreshToken, 'google-shape-token', 'setAuth لازم يحوّل refresh_token لـrefreshToken');
  assert.equal(store.getAuthState().connected, true, 'الحالة لازم تقول متوصل لما الشكل snake_case');
  assert.equal(store.getAuthState().expiredAt, null);

  // ٦) توكن قديم محفوظ بالشكل القديم في الملف (زي اللي اتحفظ ١١:٥٨) لازم يتقرا بعد التحديث
  store.setAuth({ refreshToken: 'old-one', channelTitle: 'قناة الدير' });
  const rawFile = path.join(process.env.DATA_DIR, 'state.json');
  const rawJson = JSON.parse(fs.readFileSync(rawFile, 'utf8'));
  rawJson.auth = { refresh_token: 'legacy-snake-token', connectedAt: '2026-12-24T21:58:00.000Z' };
  fs.writeFileSync(rawFile, JSON.stringify(rawJson, null, 2));
  // نقرا من الديسك من جديد: بنعمل نسخة جديدة من الموديول عشان الكاش يتمسح
  delete require.cache[require.resolve('../lib/store')];
  const store2 = require('../lib/store');
  assert.equal(store2.getAuth().refreshToken, 'legacy-snake-token', 'التوكن القديم بالشكل snake_case لازم يتقرا');
  assert.equal(store2.getAuthState().connected, true, 'الحالة لازم تقول متوصل للتوكن القديم كمان');

  // ٧) اسم القناة بيتحفظ لوحده لما ييجي من يوتيوب
  store2.setAuth({ refresh_token: 'x-token' });
  assert.equal(store2.getAuthState().channelTitle, null);
  store2.setChannelTitle('قناة الدير');
  assert.equal(store2.getAuthState().channelTitle, 'قناة الدير', 'اسم القناة لازم يتخزن ويتعرض');

  global.fetch = realFetch;
  console.log('auth tests ok');
})().catch((e) => {
  global.fetch = realFetch;
  console.error(e);
  process.exit(1);
});
