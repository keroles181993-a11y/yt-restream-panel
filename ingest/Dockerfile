FROM node:22-alpine

WORKDIR /app
COPY ingest.js .

ENV NODE_ENV=production \
    RTMP_PORT=1935 \
    PORT=8080

EXPOSE 1935 8080
CMD ["node", "ingest.js"]
