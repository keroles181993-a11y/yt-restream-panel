# MediaMTX pinned + checksum-verified at build time.
# If the release asset changes or the download breaks, the build fails loudly.
FROM debian:12-slim

ARG MTX_VERSION=v1.22.1
ARG MTX_SHA256=654fefeaefacec7af6b439ab918cddef24189111a50a6df23ee29aa0c0c31d13

RUN apt-get update \
 && apt-get install -y --no-install-recommends curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

RUN curl -fsSL -o /tmp/mediamtx.tgz \
      "https://github.com/bluenviron/mediamtx/releases/download/${MTX_VERSION}/mediamtx_${MTX_VERSION}_linux_amd64.tar.gz" \
 && echo "${MTX_SHA256}  /tmp/mediamtx.tgz" | sha256sum -c - \
 && tar -xzf /tmp/mediamtx.tgz -C /usr/local/bin mediamtx \
 && chmod +x /usr/local/bin/mediamtx \
 && rm -f /tmp/mediamtx.tgz \
 && /usr/local/bin/mediamtx --version

COPY mediamtx.yml /mediamtx.yml

EXPOSE 1935 9997
CMD ["/usr/local/bin/mediamtx", "/mediamtx.yml"]
