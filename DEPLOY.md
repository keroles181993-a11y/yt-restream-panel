# نشر البنية على Railway (خدمة واحدة)

كل حاجة في **خدمة واحدة** من نفس الريبو (`yt-restream-panel`)، بملف `Dockerfile` واحد في جذر الريبو.
جوه الحاوية التلاتة بيقوموا مع بعض عن طريق `entrypoint.js`:

| الجزء | بيسمع على | على الإنترنت؟ | المتغيرات |
|---|---|---|---|
| `mediamtx` (الوسيط) | `127.0.0.1:1935` (RTMP)، `127.0.0.1:9997` (API) | **لأ** — loopback جوه الحاوية بس | مفيش |
| `ingest` (الاستقبال) | `0.0.0.0:1936` (RTMP) | **TCP Proxy** على 1936 | `OBS_PASSWORD` |
| `distribution` (اللوحة) | `0.0.0.0:8080` | **الدومين العام** + `/healthz` | `DIST_PASSWORD` |

الترتيب والمراقبة كلها في `entrypoint.js`: بيشغّل التلاتة، بيسجّل كل سطر باسم الجزء اللي طبعه،
وبيرجّع أي جزء وقع لوحده بتراجع بسيط (mediamtx/ingest: 10 محاولات، distribution: 5).
لو جزء أساسي خلص محاولاته، الحاوية بتقفل بكود خطأ وRailway بيعيد تشغيلها.

---

## 1) إنشاء الخدمة

1. Railway → نفس المشروع → **New → GitHub Repo** → `yt-restream-panel`.
2. **Settings → Build → Dockerfile Path** = `Dockerfile` (الجذر — مفيش مسار تاني).
3. **Settings → Name** = `soteria` (أو أي اسم؛ الدومين العام بتاع الخدمة هو اللي هتفتحه).
4. Deploy.

## 2) المتغيرات (Variables)

الإجبارية بس:

| المتغير | القيمة | ملاحظة |
|---|---|---|
| `OBS_PASSWORD` | مفتاح البث (6 حروف على الأقل) | **إجباري** — لو مش موجود أو أقصر من 6، الحاوية بتخرج بكود 1 قبل ما تشغّل أي حاجة |
| `DIST_PASSWORD` | كلمة سر اللوحة (6 حروف على الأقل) | **إجباري** بنفس الشرط |

الافتراضيات جوه الصورة (مش لازم تكتبها):

```
UPSTREAM_HOST=127.0.0.1
UPSTREAM_PORT=1935
MEDIAMTX_API=http://127.0.0.1:9997
MEDIAMTX_RTMP=rtmp://127.0.0.1:1935
RTMP_PORT=1936
PORT=8080
DATA_DIR=/data
TZ=Africa/Cairo
```

- `RTMP_PORT` لازم يختلف عن `UPSTREAM_PORT`، وإلا الحاوية بتخرج بخطأ واضح في اللوج.
- متغيرات اختيارية بحدود افتراضية: `AUTH_TIMEOUT_MS=10000`، `MAX_PENDING_BYTES=1048576`،
  `MAX_PREAUTH_BYTES=2097152`، `MAX_CONNS=200`، `MAX_CONNS_PER_IP=20`، `MAX_CONN_RATE_PER_MIN=120`،
  `MAX_MESSAGE_BYTES=4194304`، `MAX_CHUNK_SIZE=1048576`، `IDLE_TIMEOUT_MS=90000` (الاستقبال)؛
  `SOURCE_PATH`، `SOURCE_POLL_MS=2000`، `FFMPEG_PATH=ffmpeg`، `BUFFER_BYTES=1572864`،
  `STANDBY_TEXT` («سنعود قريبًا»)، `STANDBY_SIZE=1280x720`، `STANDBY_FPS=25`، `STANDBY_BITRATE=600k`،
  `STANDBY_COLOR=0x0b1f3a`، `STANDBY_FONT` (اللوحة).

## 3) الشبكة

1. **Networking → Generate Domain** → ده عنوان اللوحة (`/`). الـ`/healthz` على نفس البورت.
2. **Networking → TCP Proxy** → Port = `1936` (نفس `RTMP_PORT`). Railway هيديك `host:port` عام.
3. مفيش أي دومين أو proxy على 1935 أو 9997 — دول جوه الحاوية على loopback بس.

## 4) Volume

**Volume → Mount path = `/data`** — حالة اللوحة (`/data/dist/state.json`) وسجلاتها
(`/data/dist/logs/distribution.log`) بتفضل بعد أي إعادة نشر.

---

## إعداد OBS

- **Server:** `rtmp://<tcp-host>:<tcp-port>/live`
- **Stream Key:** نفس `OBS_PASSWORD` بالحرف، لوحده (مش `live/المفتاح`).
- أي مفتاح غلط بيترفض قبل ما يتبعت أي ميديا، والاتصال المرفوض ما بيأثرش على بث شغال.

## إعداد المقاصد في اللوحة

1. افتح دومين الخدمة، ادخل بـ`DIST_PASSWORD`.
2. ضيف يوتيوب: `rtmp://a.rtmp.youtube.com/live2` + الـstream key.
3. ضيف فيسبوك: `rtmps://live-api-s.facebook.com:443/rtmp` + الـstream key.
4. فعّل الاتنين، وابث من OBS. اللوحة هتوريك المصدر متاح + حالة كل مقصد.

## ملاحظات تشغيل

- **إعادة النشر بتقطع البث** — الخدمة واحدة، فكل حاجة بتقوم من الأول مع بعضها.
- **تغيير `OBS_PASSWORD`** = إعادة نشر الخدمة. المفتاح بيتقرأ مرة واحدة عند القيام.
- السجلات: لوج واحد للخدمة، كل سطر مبدوء باسم الجزء (`mediamtx` / `ingest` / `dist`)،
  وبرضه `distribution` بيكتب في `/data/dist/logs/distribution.log` (بيتدور عند 2 ميجا).
- الحالة: `/data/dist/state.json` بصلاحيات 600 — مفيش أي مفتاح في اللوج، وأي مفتاح بيظهر في اللوحة متقنّع.
- التوزيع بيسحب من الوسيط **مرة واحدة** بعملية قارئ واحدة، وكل وجهة عملية ffmpeg مستقلة بتقرا من pipe.
  لو المصدر اتقطع، الوجهتين بيفضلوا على نفس الجلسة بشاشة «سنعود قريبًا»، وأول ما يرجع المصدر بيكمّلوا
  على نفس العملية (مفيش reconnect).
- **مخاطر متبقية (مش مغطاة بالكود):** مفتاح البث بيتبعت لـffmpeg كجزء من عنوان المقصد في سطر الأوامر،
  فبيظهر في `ps` جوه الحاوية. مفيش طريقة نظيفة في ffmpeg تمرر عنوان RTMP من ملف أو من stdin.
  التخفيف: حاوية مخصصة للخدمة، مفيش وصول شل لحد تاني، ومفيش لوج بيكتب العنوان.
  سجل التوزيع بيمسح أي مفتاح مقصد من أي سطر قبل كتابته.

## الرجوع للوحة القديمة

اللوحة القديمة (`server.js`، `lib/`، `public/`، `test/`) اتشالت في كوميت واحد وموجودة كاملة في
`462646d`. الرجوع ليها كوميت واحد:

```bash
git revert --no-edit <commit-اللي شالها>   # أو
git checkout 462646d -- . && git commit -m "restore the old panel"
```

بعد الرجوع لازم ترجّع إعدادات Railway القديمة (تلات خدمات + Dockerfile لكل واحدة) زي ما كانت.

## جدول المتغيرات الكامل

| الجزء | المتغير | إجباري | الافتراضي |
|---|---|---|---|
| — | `OBS_PASSWORD` | ✅ (≥6 حروف) | — |
| — | `DIST_PASSWORD` | ✅ (≥6 حروف) | — |
| entrypoint | `RTMP_PORT` | — | 1936 |
| entrypoint | `UPSTREAM_HOST` / `UPSTREAM_PORT` | — | 127.0.0.1 / 1935 |
| entrypoint | `MEDIAMTX_API` / `MEDIAMTX_RTMP` | — | `http://127.0.0.1:9997` / `rtmp://127.0.0.1:1935` |
| distribution | `PORT` | — | 8080 |
| distribution | `DATA_DIR` | — | /data |
| distribution | `SOURCE_PATH` | — | (اكتشاف تلقائي) |
| distribution | `SOURCE_POLL_MS` | — | 2000 |
| distribution | `FFMPEG_PATH` | — | ffmpeg |
| ingest | `AUTH_TIMEOUT_MS` | — | 10000 |
| ingest | `MAX_PENDING_BYTES` | — | 1048576 |
| ingest | `MAX_PREAUTH_BYTES` | — | 2097152 |
| ingest | `MAX_CONNS` | — | 200 |
| ingest | `MAX_CONNS_PER_IP` | — | 20 |
| ingest | `MAX_CONN_RATE_PER_MIN` | — | 120 |
| ingest | `MAX_MESSAGE_BYTES` | — | 4194304 |
| ingest | `MAX_CHUNK_SIZE` | — | 1048576 |
| ingest | `IDLE_TIMEOUT_MS` | — | 90000 |
