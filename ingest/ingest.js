'use strict';
/*
 * ingest.js - RTMP ingest gate (service A)
 *
 * Public RTMP endpoint. Completes the RTMP handshake, parses the AMF0 publish
 * command, compares the exact publish stream name with OBS_PASSWORD, and only
 * then forwards media. Every accepted connection is relayed byte-for-byte to
 * the MediaMTX mediator (no transcode, no re-mux).
 *
 * Per-connection isolation: each client gets its own upstream socket. A failed
 * or rejected connection closes only its own resources; it can never touch an
 * already-authenticated publisher.
 *
 * No dependencies. Node >= 18.
 */

const net = require('net');
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const settingsStore = require('../shared/settings');

const cfg = {
  rtmpPort: Number(process.env.RTMP_PORT || 1935),
  httpPort: Number(process.env.PORT || 0),
  upstreamHost: process.env.UPSTREAM_HOST || '127.0.0.1',
  upstreamPort: Number(process.env.UPSTREAM_PORT || 1935),
  dataDir: process.env.DATA_DIR || '/data',
  envPassword: String(process.env.OBS_PASSWORD || ''),
  authTimeoutMs: Number(process.env.AUTH_TIMEOUT_MS || 10000),
  maxPendingBytes: Number(process.env.MAX_PENDING_BYTES || 1048576),
  maxPreAuthBytes: Number(process.env.MAX_PREAUTH_BYTES || 2097152),
  maxConns: Number(process.env.MAX_CONNS || 200),
  maxConnsPerIp: Number(process.env.MAX_CONNS_PER_IP || 20),
  maxConnRatePerMin: Number(process.env.MAX_CONN_RATE_PER_MIN || 120),
  maxMessageBytes: Number(process.env.MAX_MESSAGE_BYTES || 4194304),
  maxChunkSize: Number(process.env.MAX_CHUNK_SIZE || 1048576),
  idleTimeoutMs: Number(process.env.IDLE_TIMEOUT_MS || 90000),
};

function log(event, fields) {
  const line = Object.assign({ ts: new Date().toISOString(), svc: 'ingest', event }, fields || {});
  process.stdout.write(JSON.stringify(line) + '\n');
}

function fatal(msg) {
  process.stderr.write(JSON.stringify({ ts: new Date().toISOString(), svc: 'ingest', event: 'fatal', error: msg }) + '\n');
  process.exit(1);
}

// عنوان الوسيط: قيمة فاضية أو غلط بترجع للافتراضي بدل ما توقّع الاستقبال
if (!cfg.upstreamHost) {
  cfg.upstreamHost = '127.0.0.1';
  log('config_warning', { field: 'UPSTREAM_HOST', used: cfg.upstreamHost });
}

// ---- the stream key: panel-owned file, env as an override ------------------
// No key is not fatal: the process stays up and refuses every publish until a
// key is set in the panel. A Railway variable still wins, so a broken or
// missing settings file can never lock the owner out.
let fileKey = String(settingsStore.read(cfg.dataDir).obs.key || '');

function expectedKey() {
  return cfg.envPassword || fileKey;
}
function keySource() {
  if (cfg.envPassword) return 'env';
  return fileKey ? 'panel' : 'none';
}
function reloadKey() {
  const next = String(settingsStore.read(cfg.dataDir).obs.key || '');
  if (next === fileKey) return;
  fileKey = next;
  log('key_updated', {
    source: keySource(),
    key_set: Boolean(expectedKey()),
    key_len: expectedKey().length,
  });
}

// poll the shared file: fs.watchFile is stat-polling, so it also survives an
// atomic rename by the panel, and a missed event costs one interval
fs.watchFile(settingsStore.fileOf(cfg.dataDir), { interval: 1000, persistent: false }, reloadKey);
setInterval(reloadKey, 5000).unref();

// ---- AMF0 (read only, enough for connect/createStream/publish) -------------
function amf0ReadAll(buf) {
  const out = [];
  let i = 0;
  while (i < buf.length) {
    const marker = buf[i];
    if (marker === 0x00) { if (i + 9 > buf.length) break; out.push({ t: 'num', v: buf.readDoubleBE(i + 1) }); i += 9; }
    else if (marker === 0x01) { out.push({ t: 'bool', v: buf[i + 1] === 1 }); i += 2; }
    else if (marker === 0x02) {
      if (i + 3 > buf.length) break;
      const len = buf.readUInt16BE(i + 1);
      if (i + 3 + len > buf.length) break;
      out.push({ t: 'str', v: buf.toString('utf8', i + 3, i + 3 + len) });
      i += 3 + len;
    } else if (marker === 0x03) { // object: skip key/value pairs until 00 00 09
      let j = i + 1;
      const obj = {};
      while (j + 3 <= buf.length) {
        const klen = buf.readUInt16BE(j);
        if (klen === 0 && buf[j + 2] === 0x09) { j += 3; break; }
        const key = buf.toString('utf8', j + 2, j + 2 + klen);
        const sub = amf0ReadAll(buf.slice(j + 2 + klen, j + 2 + klen + 4096));
        if (!sub.length) { j = buf.length; break; }
        obj[key] = sub[0].v;
        j += 2 + klen + amf0ValueLength(buf, j + 2 + klen);
      }
      out.push({ t: 'obj', v: obj });
      i = j;
    } else if (marker === 0x05) { out.push({ t: 'null' }); i += 1; }
    else if (marker === 0x06) { out.push({ t: 'undef' }); i += 1; }
    else if (marker === 0x08) { out.push({ t: 'ecma' }); i += 1; } // rare, not needed past command name
    else { break; } // unknown marker: stop parsing rather than guess
  }
  return out;
}

function amf0ValueLength(buf, start) {
  const m = buf[start];
  if (m === 0x00) return 9;
  if (m === 0x01) return 2;
  if (m === 0x02) { if (start + 3 > buf.length) return buf.length - start; return 3 + buf.readUInt16BE(start + 1); }
  if (m === 0x05 || m === 0x06) return 1;
  return 1;
}

// ---- rewrite the publish command with the random internal path token -------
// The mediator must never learn the OBS key: each session publishes under a
// fresh random name. Emitted as one fmt0 chunk (payload is far below 128 bytes,
// so it always fits a single chunk whatever chunk size the client announced).
function amfStr(s) {
  const b = Buffer.from(s, 'utf8');
  const out = Buffer.alloc(3 + b.length);
  out[0] = 0x02;
  out.writeUInt16BE(b.length, 1);
  b.copy(out, 3);
  return out;
}

function rewritePublish(csid, streamId, token) {
  const parts = [
    amfStr('publish'),
    Buffer.from([0x00, 0, 0, 0, 0, 0, 0, 0, 0]), // transaction id = 0
    Buffer.from([0x05]),                            // null command object
    amfStr(token),
    amfStr('live'),
  ];
  const payload = Buffer.concat(parts);
  let basic;
  if (csid < 64) basic = Buffer.from([csid]);
  else if (csid < 320) basic = Buffer.from([0x00, csid - 64]);
  else basic = Buffer.from([0x01, (csid - 64) & 0xff, ((csid - 64) >> 8) & 0xff]);
  const mh = Buffer.alloc(11);
  mh.writeUIntBE(0, 0, 3);            // timestamp
  mh.writeUIntBE(payload.length, 3, 3);
  mh[6] = 20;                          // AMF0 command
  mh.writeUInt32LE(streamId || 1, 7);
  return Buffer.concat([basic, mh, payload]);
}

// ---- RTMP chunk parser ----------------------------------------------------
const CHUNK_DEFAULT = 128;

class ChunkReader {
  constructor(maxMessageBytes, maxChunkSize) {
    this.buf = Buffer.alloc(0);
    this.chunkSize = CHUNK_DEFAULT;
    this.maxMessageBytes = maxMessageBytes || 4194304;
    this.maxChunkSize = maxChunkSize || 1048576;
    this.streams = new Map();
  }

  // returns {msgs, error}
  push(chunk) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    const msgs = [];
    for (;;) {
      const m = this._next();
      if (m === null) break;
      if (m === 'partial') continue; // bytes consumed, message still open
      if (m === 'error') return { msgs, error: true };
      msgs.push(m);
    }
    return { msgs, error: false };
  }

  _next() {
    const b = this.buf;
    if (b.length < 1) return null;
    const fmt = b[0] >> 6;
    let csid = b[0] & 0x3f;
    let i = 1;
    if (csid === 0) { if (b.length < 2) return null; csid = 64 + b[1]; i = 2; }
    else if (csid === 1) { if (b.length < 3) return null; csid = 64 + b[1] + b[2] * 256; i = 3; }

    let st = this.streams.get(csid);
    if (!st) {
      if (this.streams.size > 512) return 'error';
      st = { len: 0, type: 0, tsField: 0, streamId: 1, extTs: false, recv: 0, chunkLeft: 0, parts: [], active: false };
      this.streams.set(csid, st);
    }

    if (fmt === 0) {
      if (b.length < i + 11) return null;
      st.tsField = b.readUIntBE(i, 3);
      st.len = b.readUIntBE(i + 3, 3);
      st.type = b[i + 6];
      st.streamId = b.readUInt32LE(i + 7);
      st.extTs = st.tsField === 0xffffff;
      i += 11;
      if (st.extTs) { if (b.length < i + 4) return null; i += 4; }
      if (st.len > this.maxMessageBytes) return 'error';
      st.recv = 0; st.active = true; st.parts = [];
      st.chunkLeft = Math.min(this.chunkSize, st.len);
    } else if (fmt === 1) {
      if (b.length < i + 7) return null;
      st.tsField = b.readUIntBE(i, 3);
      st.len = b.readUIntBE(i + 3, 3);
      st.type = b[i + 6];
      st.extTs = st.tsField === 0xffffff;
      i += 7;
      if (st.extTs) { if (b.length < i + 4) return null; i += 4; }
      if (st.len > this.maxMessageBytes) return 'error';
      st.recv = 0; st.active = true; st.parts = [];
      st.chunkLeft = Math.min(this.chunkSize, st.len);
    } else if (fmt === 2) {
      if (b.length < i + 3) return null;
      st.tsField = b.readUIntBE(i, 3);
      st.extTs = st.tsField === 0xffffff;
      i += 3;
      if (st.extTs) { if (b.length < i + 4) return null; i += 4; }
      st.recv = 0; st.active = true; st.parts = [];
      st.chunkLeft = Math.min(this.chunkSize, st.len);
    } else {
      // fmt 3: continuation of the open message, or a new message reusing the header
      if (!st.active || st.recv >= st.len) {
        st.recv = 0; st.active = true; st.parts = [];
        st.chunkLeft = Math.min(this.chunkSize, st.len);
      } else {
        st.chunkLeft = Math.min(this.chunkSize, st.len - st.recv);
      }
      // the extended timestamp is repeated in every chunk that carries one
      if (st.extTs) { if (b.length < i + 4) return null; i += 4; }
    }

    const avail = b.length - i;
    const take = Math.min(avail, st.chunkLeft);
    if (take <= 0 && st.len - st.recv > 0) return null;

    st.parts.push(b.slice(0, i + take));
    st.recv += take;
    st.chunkLeft -= take;
    i += take;

    const raw = Buffer.concat(st.parts);
    this.buf = b.slice(i);

    if (st.recv >= st.len) {
      const payload = raw.slice(raw.length - st.len);
      const msg = { type: st.type, payload, raw, csid, streamId: st.streamId || 1 };
      st.active = false;
      st.parts = [];
      if (st.type === 1 && payload.length >= 4) {
        const val = payload.readUInt32BE(0) & 0x7fffffff;
        if (val <= 0 || val > this.maxChunkSize) return 'error';
        this.chunkSize = val;
      }
      return msg;
    }
    return 'partial';
  }
}

// ---- connection handling --------------------------------------------------
const stats = { conns: 0, active: 0, publishers: 0, rejects: 0, bytesIn: 0, bytesOut: 0 };
const perIp = new Map();
const connRate = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [ip, arr] of connRate) {
    const keep = arr.filter((t) => now - t < 60000);
    if (keep.length) connRate.set(ip, keep); else connRate.delete(ip);
  }
  for (const [ip, n] of perIp) if (n <= 0) perIp.delete(ip);
}, 60000).unref();

const MEDIA_TYPES = new Set([8, 9, 22]); // audio, video, aggregate

function handleClient(client, id) {
  const remote = client.remoteAddress + ':' + client.remotePort;
  const ip = String(client.remoteAddress || '').replace(/^::ffff:/, '');
  stats.active += 1;
  perIp.set(ip, (perIp.get(ip) || 0) + 1);
  let upstream = null;
  let handshakeIn = 0;
  let closed = false;
  let validated = false;
  let holding = false;
  let pending = Buffer.alloc(0);
  let preAuthBytes = 0;
  const reader = new ChunkReader(cfg.maxMessageBytes, cfg.maxChunkSize);
  stats.conns++;

  const timer = setTimeout(() => {
    if (!validated) reject('auth_timeout');
  }, cfg.authTimeoutMs);

  function reject(reason) {
    if (closed) return;
    stats.rejects++;
    log('reject', { conn: id, remote, reason, key_len: lastKeyLen });
    cleanup();
  }

  let lastKeyLen = 0;
  // random, per-session internal path token: the mediator never sees the OBS key
  const token = crypto.randomBytes(16).toString('hex');

  function cleanup() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    if (validated) stats.publishers--;
    stats.active -= 1;
    perIp.set(ip, Math.max(0, (perIp.get(ip) || 0) - 1));
    pending = Buffer.alloc(0);
    try { client.destroy(); } catch (e) {}
    if (upstream) { try { upstream.destroy(); } catch (e) {} }
    log('conn_close', { conn: id, remote, validated });
  }

  client.on('error', () => cleanup());
  client.on('close', () => cleanup());
  client.on('timeout', () => { if (validated) reject('idle_timeout'); });

  client.on('data', (chunk) => {
    if (closed) return;
    stats.bytesIn += chunk.length;
    if (process.env.INGEST_DEBUG) log('dbg_client_data', { conn: id, len: chunk.length, hs: handshakeIn, validated });

    if (handshakeIn < 1537 + 1536) {
      // opaque RTMP handshake passthrough (C0+C1 then C2)
      if (!upstream) return; // waiting for upstream socket
      handshakeIn += chunk.length;
      if (handshakeIn > 1537 + 1536) {
        const over = handshakeIn - (1537 + 1536);
        const cut = chunk.length - over;
        upstream.write(chunk.slice(0, cut));
        feed(chunk.slice(cut));
        return;
      }
      upstream.write(chunk);
      return;
    }
    feed(chunk);
  });

  function feed(chunk) {
    if (!validated) {
      preAuthBytes += chunk.length;
      if (preAuthBytes > cfg.maxPreAuthBytes) return reject('preauth_bytes_limit');
    }
    let parsed;
    try { parsed = reader.push(chunk); } catch (e) { return reject('parse_error'); }
    if (parsed.error) return reject('protocol_error');
    const msgs = parsed.msgs;
    for (const m of msgs) {
      const isMedia = MEDIA_TYPES.has(m.type);
      if (!validated && isMedia) {
        holding = true;
        if (pending.length + m.raw.length > cfg.maxPendingBytes) return reject('pending_bytes_limit');
        pending = Buffer.concat([pending, m.raw]);
        continue;
      }
      if (!validated && (m.type === 20 || m.type === 17)) {
        const cmd = parseCommand(m);
        if (cmd && cmd.name === 'publish') {
          lastKeyLen = (cmd.stream || '').length;
          const want = expectedKey();
          if (!want) return reject('no_key');
          if (cmd.stream !== want) return reject('bad_key');
          validated = true;
          stats.publishers++;
          clearTimeout(timer);
          client.setTimeout(cfg.idleTimeoutMs);
          log('auth_ok', { conn: id, remote, key_len: lastKeyLen, internal_path_len: token.length });
          upstream.write(rewritePublish(m.csid, m.streamId, token));
          if (pending.length) { upstream.write(pending); stats.bytesOut += pending.length; pending = Buffer.alloc(0); }
          holding = false;
          continue;
        }
        if (cmd && cmd.name === 'play') return reject('play_not_allowed');
        if (cmd && cmd.name === 'publish' && !cmd.stream) return reject('no_stream_name');
      }
      if (holding) { // keep byte order: nothing overtakes held media
        if (pending.length + m.raw.length > cfg.maxPendingBytes) return reject('pending_bytes_limit');
        pending = Buffer.concat([pending, m.raw]);
        continue;
      }
      if (upstream && !upstream.destroyed) { upstream.write(m.raw); stats.bytesOut += m.raw.length; }
    }
  }

  function parseCommand(m) {
    let payload = m.payload;
    if (m.type === 17) {
      if (payload.length && payload[0] === 0x00) payload = payload.slice(1);
    }
    let vals;
    try { vals = amf0ReadAll(payload); } catch (e) { return null; }
    if (!vals.length || vals[0].t !== 'str') return null;
    const name = vals[0].v;
    let stream = null;
    if (name === 'publish') {
      // [name, txn, null, streamName, publishType]
      for (let k = 2; k < vals.length; k++) {
        if (vals[k].t === 'str') { stream = vals[k].v; break; }
      }
    }
    return { name, stream };
  }

  upstream = net.connect({ host: cfg.upstreamHost, port: cfg.upstreamPort }, () => {
    log('upstream_open', { conn: id, remote, target: cfg.upstreamHost + ':' + cfg.upstreamPort });
  });
  upstream.on('error', (e) => {
    log('upstream_error', { conn: id, remote, code: e.code || 'error' });
    reject('upstream_error');
  });
  upstream.on('close', () => { if (!closed) { log('upstream_close', { conn: id, remote, validated }); cleanup(); } });
  upstream.on('data', (d) => {
    if (process.env.INGEST_DEBUG) log('dbg_upstream_data', { conn: id, len: d.length, validated });
    if (!closed) { stats.bytesOut += d.length; client.write(d); }
  });
}

// ---- health endpoint (no control surface, no UI) --------------------------
if (cfg.httpPort) {
  http.createServer((req, res) => {
    if (req.url === '/healthz') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        ok: true,
        publishers: stats.publishers,
        conns: stats.conns,
        active: stats.active,
        rejects: stats.rejects,
        key_set: Boolean(expectedKey()),
        key_source: keySource(),
      }));
      return;
    }
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end('{"ok":false}');
  }).listen(cfg.httpPort, () => log('health_listening', { port: cfg.httpPort }));
}

const server = net.createServer((sock) => {
  const ip = String(sock.remoteAddress || '').replace(/^::ffff:/, '');
  const now = Date.now();
  const rate = (connRate.get(ip) || []).filter((t) => now - t < 60000);
  if (stats.active >= cfg.maxConns) {
    stats.rejects++; log('reject', { conn: '-', remote: ip, reason: 'conn_limit', active: stats.active });
    sock.destroy(); return;
  }
  if ((perIp.get(ip) || 0) >= cfg.maxConnsPerIp) {
    stats.rejects++; log('reject', { conn: '-', remote: ip, reason: 'ip_conn_limit', ip_conns: perIp.get(ip) });
    sock.destroy(); return;
  }
  if (rate.length >= cfg.maxConnRatePerMin) {
    stats.rejects++; log('reject', { conn: '-', remote: ip, reason: 'ip_rate_limit', per_min: rate.length });
    sock.destroy(); return;
  }
  rate.push(now); connRate.set(ip, rate);
  handleClient(sock, crypto.randomBytes(4).toString('hex'));
});
server.on('error', (e) => fatal('rtmp_listen_failed: ' + (e.code || e.message)));
server.listen(cfg.rtmpPort, () => {
  log('rtmp_listening', {
    port: cfg.rtmpPort,
    upstream: cfg.upstreamHost + ':' + cfg.upstreamPort,
    auth_timeout_ms: cfg.authTimeoutMs,
    max_pending_bytes: cfg.maxPendingBytes,
    max_preauth_bytes: cfg.maxPreAuthBytes,
    key_set: Boolean(expectedKey()),
    key_source: keySource(),
    key_len: expectedKey().length,
    max_conns: cfg.maxConns,
    max_conns_per_ip: cfg.maxConnsPerIp,
    max_conn_rate_per_min: cfg.maxConnRatePerMin,
    max_message_bytes: cfg.maxMessageBytes,
    idle_timeout_ms: cfg.idleTimeoutMs,
  });
});

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => { log('shutdown', { signal: sig }); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 1500); });
}
