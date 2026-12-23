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

  global.fetch = realFetch;
  console.log('auth tests ok');
})().catch((e) => {
  global.fetch = realFetch;
  console.error(e);
  process.exit(1);
});
