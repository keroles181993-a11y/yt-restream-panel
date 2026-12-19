# نشر البنية المفصولة على Railway

تلات خدمات في نفس المشروع، من نفس الريبو (`yt-restream-panel`)، كل خدمة بملف Dockerfile مختلف.
الترتيب مهم: **mediamtx → ingest → distribution**.

| الخدمة | فولدر / Dockerfile | المنافذ | على الإنترنت؟ | متغيرات إجبارية |
|---|---|---|---|---|
| `mediamtx` | `mediamtx/Dockerfile` | 1935 (RTMP)، 9997 (API) | **لأ** | مفيش |
| `ingest` | `ingest/Dockerfile` | 1935 (RTMP)، 8080 (صحي) | TCP Proxy على 1935 بس | `OBS_PASSWORD` |
| `distribution` | `distribution/Dockerfile` | 8080 | دومين عام (اللوحة) | `DIST_PASSWORD` |

---

## 1) خدمة الوسيط `mediamtx`

1. Railway → نفس المشروع → **New → GitHub Repo** → `yt-restream-panel`.
2. الخدمة الجديدة: **Settings → Build → Dockerfile Path** = `mediamtx/Dockerfile`.
3. **Settings → Name** = `mediamtx` (بالظبط). الاسم ده هو الدومين الداخلي اللي الخدمتين التانيين بيستخدموه.
4. متغيرات: مفيش. (اختياري: `MTX_LOGLEVEL=info`.)
5. **Networking:** ممنوع تعمل Generate Domain، وممنوع TCP Proxy. الخدمة داخلية بس.
6. Deploy. أول ما تقلع هتلاقي في اللوج:
   `[RTMP] started with listener on :1935 (TCP/RTMP)` و `[API] started with listener on :9997`.

العنوان الداخلي اللي هتستخدمه الخدمتين: `mediamtx.railway.internal:1935` (RTMP) و`mediamtx.railway.internal:9997` (API).

## 2) خدمة الاستقبال `ingest`

1. **New → GitHub Repo** → نفس الريبو.
2. **Dockerfile Path** = `ingest/Dockerfile`.
3. **Variables:**
   - `OBS_PASSWORD` = المفتاح اللي هتحطه في OBS (6 حروف على الأقل). **إجباري** — لو مش موجود الخدمة بتخرج بكود 1 ومبتفتحش بورت.
   - `UPSTREAM_HOST` = `mediamtx.railway.internal`
   - `UPSTREAM_PORT` = `1935`
   - `PORT` = `8080` (بورت `/healthz` بس — مفيش واجهة ولا تحكم)
   - اختيارية بحدود افتراضية: `AUTH_TIMEOUT_MS=10000`، `MAX_PENDING_BYTES=1048576`، `MAX_PREAUTH_BYTES=2097152`، `MAX_CONNS=200`، `MAX_CONNS_PER_IP=20`، `MAX_CONN_RATE_PER_MIN=120`، `MAX_MESSAGE_BYTES=4194304`، `MAX_CHUNK_SIZE=1048576`، `IDLE_TIMEOUT_MS=90000`
4. **Networking → TCP Proxy** → Port = `1935`. Railway هيديك `host:port` عام.
5. Deploy. اللوج بيقول `rtmp_listening` ومعاه `password_set:true` (من غير ما يطبع المفتاح).

عنوان OBS هيكون: `rtmp://<tcp-host>:<tcp-port>/live` والمفتاح لوحده في خانة Stream Key.

## 3) خدمة التوزيع `distribution`

1. **New → GitHub Repo** → نفس الريبو.
2. **Dockerfile Path** = `distribution/Dockerfile`.
3. **Variables:**
   - `DIST_PASSWORD` = كلمة سر لوحة التوزيع (6 حروف على الأقل، إجبارية).
   - `MEDIAMTX_API` = `http://mediamtx.railway.internal:9997`
   - `MEDIAMTX_RTMP` = `rtmp://mediamtx.railway.internal:1935`
   - `DATA_DIR` = `/data`
   - `PORT` = `8080`
   - اختيارية: `SOURCE_PATH` (تثبيت مسار المصدر بدل الاكتشاف التلقائي)، `SOURCE_POLL_MS=2000`، `FFMPEG_PATH=ffmpeg`، `BUFFER_BYTES=1572864` (حجم البافر المشترك)، `STANDBY_TEXT` (نص الشاشة، افتراضي «سنعود قريبًا»)، `STANDBY_SIZE=1280x720`، `STANDBY_FPS=25`، `STANDBY_BITRATE=600k`، `STANDBY_COLOR=0x0b1f3a`، `STANDBY_FONT` (مسار خط للـdrawtext)
4. **Volume** → Mount path = `/data` (الحالة والسجلات بتفضل بعد أي إعادة نشر).
5. **Networking → Generate Domain** (دي اللوحة اللي هتفتحها).
6. Deploy.

اللوحة مش محتاجة مفتاح OBS خالص: بتسأل الوسيط عن المسار الشغال وتسحب منه.

---

## إعداد OBS

- **Server:** `rtmp://<tcp-host>:<tcp-port>/live`
- **Stream Key:** نفس `OBS_PASSWORD` بالحرف، لوحده (مش `live/المفتاح`).
- أي مفتاح غلط بيترفض قبل ما يتبعت أي ميديا، والاتصال المرفوض ما بيأثرش على بث شغال.

## إعداد المقاصد في اللوحة

1. افتح دومين خدمة التوزيع، ادخل بـ`DIST_PASSWORD`.
2. ضيف يوتيوب: `rtmp://a.rtmp.youtube.com/live2` + الـstream key.
3. ضيف فيسبوك: `rtmps://live-api-s.facebook.com:443/rtmp` + الـstream key.
4. فعّل الاتنين، وابث من OBS. اللوحة هتوريك المصدر متاح + حالة كل مقصد.

## ملاحظات تشغيل

- **تغيير `OBS_PASSWORD`** = إعادة نشر خدمة `ingest` بس. خدمة التوزيع مش متأثرة لأنها بتلقط المسار من الوسيط.
- **إعادة نشر أو إيقاف `distribution`** ما بيأثرش على الاستقبال ولا على الوسيط. لما ترجع بتسحب تاني من نفس البث خلال أقل من ثانية من الـboot.
- **إعادة نشر `mediamtx`** بتقطع البث (كل حاجة بتعدي منه) — متعملهاش أثناء بث شغال.
- التوزيع بيسحب من الوسيط **مرة واحدة** بعملية قارئ واحدة، وكل وجهة عملية ffmpeg مستقلة بتقرا من pipe. لو المصدر اتقطع، الوجهتين بيفضلوا على نفس الجلسة بشاشة «سنعود قريبًا»، وأول ما يرجع المصدر بيكمّلوا على نفس العملية (مفيش reconnect).
- السجلات منفصلة: كل خدمة ليها لوج Railway بتاعها، والتوزيع بيكتب كمان في `/data/dist/logs/distribution.log` (بيتدور عند 2 ميجا).
- الحالة منفصلة: `/data/dist/state.json` بصلاحيات 600 — مفيش أي مفتاح في اللوج، وأي مفتاح بيظهر في اللوحة متقنّع.
- مفيش أي كلمة سر أو مفتاح بيتطبع في لوج أي خدمة.
- **مخاطر متبقية (مش مغطاة بالكود):** مفتاح البث بيتبعت لـffmpeg كجزء من عنوان المقصد في سطر الأوامر، فبيظهر في `ps` جوه الحاوية. مفيش طريقة نظيفة في ffmpeg تمرر عنوان RTMP من ملف أو من stdin. التخفيف: حاوية مخصصة للخدمة، مفيش وصول شل لحد تاني، ومفيش لوج بيكتب العنوان. لو ده مش كفاية، الحل الجذري إن ffmpeg يتشغل كـwrapper بيقرا الـURL من متغير بيئة — وده كود زيادة مش مطلوب دلوقتي. سجل التوزيع بيمسح أي مفتاح مقصد من أي سطر قبل كتابته.

## جدول المتغيرات الكامل

| الخدمة | المتغير | إجباري | الافتراضي |
|---|---|---|---|
| ingest | `OBS_PASSWORD` | ✅ (≥6 حروف) | — |
| ingest | `UPSTREAM_HOST` / `UPSTREAM_PORT` | ✅ | — / 1935 |
| ingest | `RTMP_PORT` | — | 1935 |
| ingest | `PORT` (healthz) | — | 8080 |
| ingest | `AUTH_TIMEOUT_MS` | — | 10000 |
| ingest | `MAX_PENDING_BYTES` | — | 1048576 |
| ingest | `MAX_PREAUTH_BYTES` | — | 2097152 |
| ingest | `MAX_CONNS` | — | 200 |
| ingest | `MAX_CONNS_PER_IP` | — | 20 |
| ingest | `MAX_CONN_RATE_PER_MIN` | — | 120 |
| ingest | `MAX_MESSAGE_BYTES` | — | 4194304 |
| ingest | `MAX_CHUNK_SIZE` | — | 1048576 |
| ingest | `IDLE_TIMEOUT_MS` | — | 90000 |
| mediamtx | (مفيش) | — | — |
| distribution | `DIST_PASSWORD` | ✅ (≥6 حروف) | — |
| distribution | `MEDIAMTX_API` | ✅ | — |
| distribution | `MEDIAMTX_RTMP` | ✅ | — |
| distribution | `DATA_DIR` | — | /data |
| distribution | `PORT` | — | 8080 |
| distribution | `SOURCE_PATH` | — | (اكتشاف تلقائي) |
| distribution | `SOURCE_POLL_MS` | — | 2000 |
| distribution | `FFMPEG_PATH` | — | ffmpeg |
