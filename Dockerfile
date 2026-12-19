FROM node:22-slim

# نظام واحد في حاوية واحدة: mediamtx (داخلي) + ingest (استقبال OBS) + distribution (اللوحة).
# ffmpeg من Debian 12 (5.1.9) — التوزيع بيعمل -c copy، فمفيش ترميز على السيرفر.

ARG MTX_VERSION=v1.22.1
ARG MTX_SHA256=654fefeaefacec7af6b439ab918cddef24189111a50a6df23ee29aa0c0c31d13

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      ffmpeg ca-certificates curl tzdata fonts-dejavu-core \
 && curl -fsSL -o /tmp/mediamtx.tgz \
      "https://github.com/bluenviron/mediamtx/releases/download/${MTX_VERSION}/mediamtx_${MTX_VERSION}_linux_amd64.tar.gz" \
 && echo "${MTX_SHA256}  /tmp/mediamtx.tgz" | sha256sum -c - \
 && tar -xzf /tmp/mediamtx.tgz -C /usr/local/bin mediamtx \
 && chmod +x /usr/local/bin/mediamtx \
 && rm -f /tmp/mediamtx.tgz \
 && rm -rf /var/lib/apt/lists/* \
 && mediamtx --version \
 && ffmpeg -version | head -1

WORKDIR /app

COPY entrypoint.js ./
COPY shared/ ./shared/
COPY ingest/ ./ingest/
COPY distribution/ ./distribution/
COPY mediamtx/mediamtx.yml ./mediamtx.yml

# كل حاجة من متغيرات Railway. القيم دي هي الافتراضيات الصالحة داخل الحاوية:
# mediamtx 1935 داخلي، ingest 1936 (ده اللي TCP proxy بيوصله)، distribution 8080 (الدومين).
ENV NODE_ENV=production \
    PORT=8080 \
    DATA_DIR=/data \
    RTMP_PORT=1936 \
    UPSTREAM_HOST=127.0.0.1 \
    UPSTREAM_PORT=1935 \
    MEDIAMTX_API=http://127.0.0.1:9997 \
    MEDIAMTX_RTMP=rtmp://127.0.0.1:1935 \
    TZ=Africa/Cairo

# Railway rejects the Dockerfile VOLUME instruction outright, so /data is only a
# directory here: mount a Railway Volume at /data for the settings to survive a
# redeploy. Without one they live on the container disk and are lost on deploy.
RUN mkdir -p /data/shared

EXPOSE 8080 1936

# نفس فحص الصحة اللي Railway بيقراه: /healthz من distribution
HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "/app/entrypoint.js"]
