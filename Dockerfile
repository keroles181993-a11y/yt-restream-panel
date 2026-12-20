FROM node:22-slim

# ffmpeg هو اللي بينقل الفيديو، مفيش أي مكتبة node خارجية.
# نسخة 8.1.4 ثابتة من بناء BtbN، ومتحقَّق منها بالـsha256 — نفس النسخة بالظبط كل بناء.
# (ffmpeg بتاع Debian هو 5.1 ومش فيه readrate_initial_burst)
ARG FFMPEG_URL=https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-12-17-12-44/ffmpeg-n8.1.4-42-g989534991c-linux64-gpl-8.1.tar.xz
ARG FFMPEG_SHA256=4842a9286275fd94dd60f54283968bbd335fecf2bff7ce2d87dcd5dde4d8ce7d
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl xz-utils tzdata python3 python3-venv fonts-dejavu-core \
 && curl -fsSL -o /tmp/ffmpeg.tar.xz "${FFMPEG_URL}" \
 && echo "${FFMPEG_SHA256}  /tmp/ffmpeg.tar.xz" | sha256sum -c - \
 && mkdir -p /opt/ffmpeg \
 && tar -xJf /tmp/ffmpeg.tar.xz -C /opt/ffmpeg --strip-components=1 \
 && rm -f /tmp/ffmpeg.tar.xz \
 && rm -rf /var/lib/apt/lists/*

# yt-dlp لحل روابط يوتيوب لرابط تشغيل، في venv لوحده وبيستخدم node اللي في الصورة
RUN python3 -m venv /opt/yt-dlp \
 && /opt/yt-dlp/bin/pip install --no-cache-dir --disable-pip-version-check yt-dlp==2026.12.12 \
 && /opt/yt-dlp/bin/yt-dlp --version

# الوسيط mediamtx: نسخة مثبّتة ومتحقَّق منها بالـsha256
ARG MTX_VERSION=v1.22.1
ARG MTX_SHA256=654fefeaefacec7af6b439ab918cddef24189111a50a6df23ee29aa0c0c31d13
RUN curl -fsSL -o /tmp/mediamtx.tgz \
      "https://github.com/bluenviron/mediamtx/releases/download/${MTX_VERSION}/mediamtx_${MTX_VERSION}_linux_amd64.tar.gz" \
 && echo "${MTX_SHA256}  /tmp/mediamtx.tgz" | sha256sum -c - \
 && tar -xzf /tmp/mediamtx.tgz -C /usr/local/bin mediamtx \
 && chmod +x /usr/local/bin/mediamtx \
 && rm -f /tmp/mediamtx.tgz \
 && mediamtx --version

ENV PATH="/opt/yt-dlp/bin:/opt/ffmpeg/bin:${PATH}" \
    FFMPEG_PATH=/opt/ffmpeg/bin/ffmpeg \
    NODE_ENV=production \
    PORT=8080 \
    PANEL_PORT=8080 \
    OBS_PORT=18080 \
    RTMP_PORT=1936 \
    UPSTREAM_HOST=127.0.0.1 \
    UPSTREAM_PORT=1935 \
    MEDIAMTX_API=http://127.0.0.1:9997 \
    MEDIAMTX_RTMP=rtmp://127.0.0.1:1935 \
    DATA_DIR=/data \
    TZ=Africa/Cairo

WORKDIR /app
COPY package.json ./
COPY server.js ./
COPY lib ./lib
COPY public ./public

# نظام OBS الجديد: بيشتغل جوه نفس الحاوية تحت /obs
COPY entrypoint.js ./
COPY shared ./shared
COPY ingest ./ingest
COPY distribution ./distribution
COPY mediamtx/mediamtx.yml ./mediamtx.yml

# هوية البناء: أي كوميت اللي في الصورة. Railway بيحط RAILWAY_GIT_COMMIT_SHA
# كمان، وlib/buildinfo.js بيقرا الاتنين.
ARG GIT_SHA=""
ENV BUILD_SHA=${GIT_SHA}
RUN node -e "require('fs').writeFileSync('build.json', JSON.stringify({sha: process.env.BUILD_SHA || '', builtAt: new Date().toISOString()}))"

# /data عليه Volume في Railway: اللوحة القديمة بتكتب فيه، والنظام الجديد في /data/obs
RUN mkdir -p /data/obs
EXPOSE 8080 1936

# فحص صحة الخدمة على بورت اللوحة القديمة تحديدًا (مش PORT، لأن Railway بيحطّه مع TCP proxy)
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+ (process.env.PANEL_PORT||8080) +'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "/app/entrypoint.js"]
