FROM node:22-slim

# ffmpeg هو اللي بينقل الفيديو، مفيش أي مكتبة node خارجية
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg ca-certificates tzdata \
 && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    PORT=8080 \
    DATA_DIR=/data \
    TZ=Africa/Cairo

WORKDIR /app
COPY package.json ./
COPY server.js ./
COPY lib ./lib
COPY public ./public

RUN mkdir -p /data
EXPOSE 8080
CMD ["node", "server.js"]
