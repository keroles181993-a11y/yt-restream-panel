FROM node:22-slim

# ffmpeg هو اللي بينقل الفيديو، مفيش أي مكتبة node خارجية.
# نسخة 8.1.4 ثابتة من بناء BtbN، ومتحقَّق منها بالـsha256 — نفس النسخة بالظبط كل بناء.
# (ffmpeg بتاع Debian هو 5.1 ومش فيه readrate_initial_burst)
ARG FFMPEG_URL=https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-12-17-12-44/ffmpeg-n8.1.4-42-g989534991c-linux64-gpl-8.1.tar.xz
ARG FFMPEG_SHA256=4842a9286275fd94dd60f54283968bbd335fecf2bff7ce2d87dcd5dde4d8ce7d
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl xz-utils tzdata python3 python3-venv \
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

ENV PATH="/opt/yt-dlp/bin:/opt/ffmpeg/bin:${PATH}" \
    FFMPEG_PATH=/opt/ffmpeg/bin/ffmpeg \
    NODE_ENV=production \
    PORT=8080 \
    DATA_DIR=/data \
    TZ=Africa/Cairo

WORKDIR /app
COPY package.json ./
COPY server.js ./
COPY lib ./lib
COPY public ./public

# هوية البناء: أي كوميت اللي في الصورة. Railway بيحط RAILWAY_GIT_COMMIT_SHA
# كمان، وlib/buildinfo.js بيقرا الاتنين.
ARG GIT_SHA=""
ENV BUILD_SHA=${GIT_SHA}
RUN node -e "require('fs').writeFileSync('build.json', JSON.stringify({sha: process.env.BUILD_SHA || '', builtAt: new Date().toISOString()}))"

RUN mkdir -p /data
EXPOSE 8080

# فحص صحة الخدمة: Railway وDocker بيقروا /healthz
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+ (process.env.PORT||8080) +'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
