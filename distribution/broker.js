'use strict';
/*
 * broker.js - single-pull fan-out for the distribution service.
 *
 * ONE ffmpeg process pulls the source from the MediaMTX mediator and writes FLV
 * to stdout. This module reads that pipe once, keeps a shared buffer (FLV header
 * + metadata + codec sequence headers + a ring of recent tags starting at the
 * last keyframe) and feeds every destination's own ffmpeg on stdin (pipe:0).
 *
 * Each destination is its own process, so it can fail, restart and reconnect on
 * its own without touching the others or the pull.
 *
 * When the source disappears the destination keeps its RTMP session alive by
 * switching to a generated standby screen (this is the one place that encodes:
 * a still frame + silent audio). When the source comes back the destination
 * switches back to stream copy.
 */

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const FLV_TAG_AUDIO = 8;
const FLV_TAG_VIDEO = 9;
const FLV_TAG_SCRIPT = 18;

function tsOf(tag) {
  return tag.readUIntBE(4, 3) | (tag[7] << 24);
}
function rewriteTs(tag, ts) {
  const out = Buffer.from(tag);
  out.writeUIntBE(ts & 0xffffff, 4, 3);
  out[7] = (ts >>> 24) & 0xff;
  return out;
}

class FlvTap {
  constructor(ringBytes) {
    this.buf = Buffer.alloc(0);
    this.header = null;
    this.metadata = null;
    this.videoSeq = null;
    this.audioSeq = null;
    this.ring = [];
    this.ringBytes = 0;
    this.ringCap = ringBytes || 1536 * 1024;
    this.lastKeyIndex = 0;
  }

  // returns array of complete tags (Buffer) found in the new data
  push(chunk) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    const tags = [];
    for (;;) {
      if (!this.header) {
        if (this.buf.length < 13) break;
        const headerSize = this.buf.readUInt32BE(5);
        const total = headerSize + 4;
        if (this.buf.length < total) break;
        this.header = Buffer.from(this.buf.slice(0, total));
        this.buf = this.buf.slice(total);
        continue;
      }
      if (this.buf.length < 11) break;
      const dataSize = this.buf.readUIntBE(1, 3);
      const total = 11 + dataSize + 4;
      if (this.buf.length < total) break;
      const tag = Buffer.from(this.buf.slice(0, total));
      this.buf = this.buf.slice(total);
      const type = tag[0];
      const data = tag.slice(11, 11 + dataSize);
      if (type === FLV_TAG_SCRIPT) this.metadata = tag;
      else if (type === FLV_TAG_VIDEO && data.length > 1 && data[1] === 0) this.videoSeq = tag;
      else if (type === FLV_TAG_AUDIO && data.length > 1 && data[1] === 0) this.audioSeq = tag;
      tags.push(tag);
      this._ring(tag, type, data);
    }
    return tags;
  }

  _ring(tag, type, data) {
    this.ring.push(tag);
    this.ringBytes += tag.length;
    const isKey = type === FLV_TAG_VIDEO && data.length > 1 && data[0] === 0x17 && data[1] === 0x01;
    if (isKey) this.lastKeyIndex = this.ring.length - 1;
    while (this.ringBytes > this.ringCap && this.ring.length > 1) {
      this.ringBytes -= this.ring.shift().length;
      this.lastKeyIndex = Math.max(0, this.lastKeyIndex - 1);
    }
  }

  // what a joining destination needs: header + metadata + sequence headers, then
  // the ring from the last keyframe so ffmpeg can start immediately.
  joinBytes() {
    if (!this.header) return Buffer.alloc(0);
    const parts = [this.header];
    if (this.metadata) parts.push(this.metadata);
    if (this.videoSeq) parts.push(this.videoSeq);
    if (this.audioSeq) parts.push(this.audioSeq);
    for (let i = this.lastKeyIndex; i < this.ring.length; i++) parts.push(this.ring[i]);
    return Buffer.concat(parts);
  }
}

class Broker {
  constructor(opts) {
    this.ffmpeg = opts.ffmpeg;
    this.sourceUrl = opts.sourceUrl;
    this.log = opts.log;
    this.standby = opts.standby || {};
    this.tap = new FlvTap(opts.ringBytes);
    this.reader = null;
    this.readerStartedAt = 0;
    this.readerRestarts = 0;
    this.dests = new Map(); // id -> { child, url, mode: 'copy'|'standby', bytes, restarts, restartTimer, gen }
    this.stopping = false;
    this.readerTimer = null;
    this.lastTs = 0;          // last timestamp handed to the destinations
    this.liveOffset = null;   // offset applied to live tags
    this.standbyTags = null;  // pre-encoded standby screen, parsed once
    this.standbyHead = null;
    this.standbyTimer = null;
    this.standbyIndex = 0;
    this.standbyBase = 0;
    this.standbyStartedAt = 0;
    this.feeding = 'none';
    this.watchdog = setInterval(() => this._watchdog(), 5000);
    this.standbyDir = opts.standby.dir || '/data';
    this.prepareStandby();
  }

  // ---- standby screen: encoded ONCE, then only replayed -------------------
  setLiveParams(p) {
    if (!p || !p.width || !p.height) return;
    const size = `${p.width}x${p.height}`;
    const fps = p.fps || this.standby.fps || 25;
    if (this.liveParams && this.liveParams.size === size && this.liveParams.fps === fps) return;
    this.liveParams = { size, fps };
    if (this.standbyParams && this.standbyParams.size === size && this.standbyParams.fps === fps) return;
    this.log('standby_params', { size, fps, previous: this.standbyParams || null });
    this.standbyParams = { size, fps };
    this.standby = Object.assign({}, this.standby, { size, fps });
    this.standbyTags = null; this.standbyHead = null; this.standbyHeader = null;
    this.prepareStandby();
  }

  prepareStandby() {
    const dir = this.standbyDir;
    const file = path.join(dir, 'standby.flv');
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
    const parse = () => {
      try {
        const buf = fs.readFileSync(file);
        const tap = new FlvTap(64 * 1024 * 1024);
        tap.push(buf);
        if (!tap.ring.length) return false;
        this.standbyTags = tap.ring.slice();
        this.standbyHeader = tap.header;
        this.standbyHead = [tap.metadata, tap.videoSeq, tap.audioSeq].filter(Boolean);
        this.standbyDuration = tap.ring.reduce((m, t) => Math.max(m, tsOf(t)), 0);
        this.log('standby_ready', { tags: this.standbyTags.length, duration_ms: this.standbyDuration, text: Boolean(this.standby.text) });
        return true;
      } catch (e) { return false; }
    };
    if (parse()) return;
    const s = this.standby;
    this.standbyParams = this.standbyParams || { size: s.size || '1280x720', fps: s.fps || 25 };
    s.size = this.standbyParams.size;
    s.fps = this.standbyParams.fps;
    const args = ['-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', `color=c=${s.color || '0x0b1f3a'}:s=${this.standbyParams.size}:r=${this.standbyParams.fps}`,
      '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo',
      '-t', String(s.seconds || 6),
      '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', s.bitrate || '600k', '-pix_fmt', 'yuv420p',
      '-g', String(s.gop || 50), '-c:a', 'aac', '-b:a', '96k', '-shortest'];
    if (s.text) args.push('-vf', `drawtext=fontfile=${s.font}:text='${s.text}':fontcolor=white:fontsize=${s.fontsize || 56}:x=(w-text_w)/2:y=(h-text_h)/2`);
    args.push('-f', 'flv', file);
    const child = spawn(this.ffmpeg, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', (c) => { err += c.toString(); });
    child.on('exit', (code) => {
      if (!parse()) { this.log('standby_failed', { code, error: err.slice(0, 200) }); return; }
      // destinations that were waiting for headers can start now
      for (const [id, d] of this.dests) if (!d.child) this._spawnDest(id);
    });
  }

  startReader() {
    if (this.stopping) return;
    if (this.reader && this.reader.exitCode === null) return;
    if (this.readerTimer) { clearTimeout(this.readerTimer); this.readerTimer = null; }
    const args = ['-hide_banner', '-loglevel', 'warning', '-nostdin', '-rtmp_live', 'live',
      '-i', this.sourceUrl, '-c', 'copy', '-f', 'flv', 'pipe:1'];
    const child = spawn(this.ffmpeg, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    this.reader = child;
    this.readerStartedAt = Date.now();
    this.tap = new FlvTap(this.tap.ringCap);
    // a fresh pull restarts timestamps from zero: the first data must re-sync
    this.feeding = 'none';
    this.log('reader_start', { pid: child.pid, source: this.sourceUrl, restarts: this.readerRestarts });
    let err = '';
    child.stderr.on('data', (c) => {
      err += c.toString();
      const lines = err.split('\n');
      err = lines.pop();
      for (const line of lines) if (line.trim()) this.log('reader_ffmpeg', { line: line.slice(0, 200) });
    });
    child.stdout.on('data', (chunk) => this._onSourceData(chunk));
    child.on('exit', (code, sig) => {
      if (this.reader !== child) return;
      this.reader = null;
      this.log('reader_exit', { code, signal: sig, restarts: this.readerRestarts });
      if (this.stopping) return;
      // no source: keep every destination process and session alive on standby
      this._startStandby();
      this.readerRestarts += 1;
      const delay = Math.min(10000, 1000 * Math.pow(2, Math.min(3, this.readerRestarts - 1)));
      this.readerTimer = setTimeout(() => this.startReader(), delay);
    });
  }

  setSource(url) {
    const changed = url !== this.sourceUrl;
    this.sourceUrl = url;
    if (changed) {
      this.readerRestarts = 0;
      this.stopReader('source_changed');
      this.startReader();
    } else if (!this.reader) {
      this.startReader();
    }
  }

  sourceLost() {
    this.stopReader('source_lost');
    this._startStandby();
  }

  stopReader(reason) {
    if (this.readerTimer) { clearTimeout(this.readerTimer); this.readerTimer = null; }
    if (!this.reader) return;
    const child = this.reader;
    this.reader = null;
    this.log('reader_stop', { reason });
    try { child.kill('SIGTERM'); } catch (e) {}
    setTimeout(() => { try { if (child.exitCode === null) child.kill('SIGKILL'); } catch (e) {} }, 2000);
  }

  _onSourceData(chunk) {
    const tags = this.tap.push(chunk);
    if (!tags.length) return;
    if (this.feeding !== 'live') {
      // source (re)appeared: announce its codec headers, then continue the
      // same destination sessions from where the standby left off
      this._switchToLive(tags);
      return;
    }
    for (const tag of tags) {
      const ts = tsOf(tag) + this.liveOffset;
      if (ts <= this.lastTs) continue;
      this.lastTs = ts;
      this._writeAll(rewriteTs(tag, ts));
    }
  }

  _switchToLive(tags) {
    this._stopStandby();
    const head = [this.tap.metadata, this.tap.videoSeq, this.tap.audioSeq].filter(Boolean);
    this.feeding = 'live';
    this.liveOffset = (this.lastTs + 40) - tsOf(tags[0]);
    this.log('feed_switch', { to: 'live', path: this.sourceUrl, dests: this.dests.size });
    for (const t of head) this._writeAll(rewriteTs(t, Math.max(0, this.lastTs + 1)));
    for (const tag of tags) {
      const ts = tsOf(tag) + this.liveOffset;
      if (ts <= this.lastTs) continue; // never go backwards on the same session
      this.lastTs = ts;
      this._writeAll(rewriteTs(tag, ts));
    }
  }

  _writeAll(buf) {
    for (const [id, d] of this.dests) {
      if (!d.child || !d.child.stdin || d.child.stdin.destroyed) continue;
      // never skip tags (a copy stream cannot have holes): if this destination's
      // pipe is backing up past 8 MB, restart that destination only. It rejoins
      // from the last keyframe; the pull and the other destinations are untouched.
      if (d.child.stdin.writableLength > 8 * 1024 * 1024) {
        this.log('dest_slow', { id, buffered: d.child.stdin.writableLength });
        this._killChild(id, 'slow');
        setTimeout(() => this._spawnDest(id), 500);
        continue;
      }
      try { d.child.stdin.write(buf); d.bytes += buf.length; } catch (e) { this.log('dest_write_error', { id, code: e.code }); }
    }
  }

  // ---- standby replay (same destination processes, no restart) ------------
  _startStandby() {
    if (this.feeding === 'standby') return;
    this._stopStandby();
    if (!this.standbyTags || !this.standbyTags.length || !this.standbyHeader) { this.feeding = 'none'; return; }
    this.feeding = 'standby';
    this.standbyIndex = 0;
    this.standbyBase = this.lastTs + 40;
    this.standbyStartedAt = Date.now();
    this.log('feed_switch', { to: 'standby', dests: this.dests.size, text: Boolean(this.standby.text) });
    for (const t of this.standbyHead) this._writeAll(rewriteTs(t, Math.max(0, this.lastTs + 1)));
    this.standbyTimer = setInterval(() => this._standbyTick(), 20);
    this._standbyTick();
  }

  _standbyTick() {
    if (this.feeding !== 'standby' || !this.standbyTags) return;
    const elapsed = Date.now() - this.standbyStartedAt + 100;
    const dur = Math.max(1000, this.standbyDuration);
    let guard = 0;
    while (guard < 400) {
      const tag = this.standbyTags[this.standbyIndex % this.standbyTags.length];
      const loop = Math.floor(this.standbyIndex / this.standbyTags.length);
      if (tsOf(tag) + loop * dur > elapsed) break;
      const ts = this.standbyBase + loop * dur + tsOf(tag);
      if (ts > this.lastTs) { this.lastTs = ts; this._writeAll(rewriteTs(tag, ts)); }
      this.standbyIndex += 1;
      guard += 1;
    }
  }

  _stopStandby() {
    if (this.standbyTimer) { clearInterval(this.standbyTimer); this.standbyTimer = null; }
    if (this.feeding === 'standby') this.feeding = 'none';
  }

  addDest(id, url) {
    this.dests.set(id, { child: null, url, bytes: 0, restarts: 0, gen: 0, pendingBytes: 0, paused: false });
    this._spawnDest(id);
  }

  removeDest(id) {
    const d = this.dests.get(id);
    this.log('dest_remove', { id, found: Boolean(d) });
    if (!d) return;
    this.dests.delete(id);
    this._killChild(id, 'removed');
  }

  setUrl(id, url) {
    const d = this.dests.get(id);
    if (!d || d.url === url) return;
    d.url = url;
    this._killChild(id, 'url_changed');
    this._spawnDest(id); // only this destination reconnects
  }

  _killChild(id, reason) {
    const d = this.dests.get(id);
    if (!d) return;
    d.gen += 1;
    if (d.restartTimer) { clearTimeout(d.restartTimer); d.restartTimer = null; }
    const child = d.child;
    d.child = null;
    if (!child) return;
    this.log('dest_kill', { id, reason, mode: d.mode });
    try { if (child.stdin) child.stdin.end(); } catch (e) {}
    try { child.kill('SIGTERM'); } catch (e) {}
    setTimeout(() => { try { if (child.exitCode === null) child.kill('SIGKILL'); } catch (e) {} }, 2000);
  }

  _spawnDest(id) {
    const d = this.dests.get(id);
    if (!d || this.stopping) return;
    // no FLV header yet (standby still encoding, source not up): do not start a
    // destination that would sit on an empty pipe. It starts when feed is ready.
    if (!this.standbyHeader && this.feeding !== 'live') {
      this.log('dest_wait_headers', { id });
      return;
    }
    const gen = d.gen;
    const args = ['-hide_banner', '-loglevel', 'warning', '-nostdin', '-f', 'flv', '-i', 'pipe:0',
      '-c', 'copy', '-f', 'flv', d.url];
    const child = spawn(this.ffmpeg, args, { stdio: ['pipe', 'ignore', 'pipe'] });
    // a destination that dies must never crash the service: EPIPE on its stdin
    if (child.stdin) child.stdin.on('error', (e) => this.log('dest_stdin_error', { id, code: e.code || 'error' }));
    d.child = child;
    d.bytes = 0;
    this.log('dest_start', { id, pid: child.pid, url_host: hostOf(d.url), feed: this.feeding });
    // give the joining destination the current codec headers so it can start
    // exactly one prime: live uses the tap's header+metadata+sequence headers+ring,
    // standby uses the generated screen's header+headers. Never both.
    if (this.feeding === 'live') {
      const join = this.tap.joinBytes();
      if (join.length) this._writeOne(d, join);
    } else {
      if (this.standbyHeader) this._writeOne(d, this.standbyHeader);
      for (const t of (this.standbyHead || [])) this._writeOne(d, rewriteTs(t, Math.max(0, this.lastTs + 1)));
    }
    this._attach(id, d, child, gen);
  }

  _writeOne(d, buf) {
    if (!d.child || !d.child.stdin || d.child.stdin.destroyed) return;
    try { d.child.stdin.write(buf); d.bytes += buf.length; } catch (e) { this.log('dest_write_error', { code: e.code }); }
  }

  _attach(id, d, child, gen) {
    let err = '';
    if (child.stderr) {
      child.stderr.on('data', (c) => {
        err += c.toString();
        const lines = err.split('\n');
        err = lines.pop();
        for (const line of lines) {
          if (!line.trim()) continue;
          d.lastError = line.slice(0, 200);
          this.log('dest_ffmpeg', { id, line: d.lastError });
        }
      });
    }
    child.on('error', (e) => { d.lastError = e.message; this.log('dest_error', { id, error: e.message }); });
    child.on('exit', (code, sig) => {
      if (d.gen !== gen) return; // superseded
      d.child = null;
      this.log('dest_exit', { id, code, signal: sig, feed: this.feeding, restarts: d.restarts });
      if (this.stopping) return;
      d.restarts += 1;
      const delay = Math.min(15000, 1000 * Math.pow(2, Math.min(4, d.restarts - 1)));
      d.restartTimer = setTimeout(() => {
        d.restartTimer = null;
        if (!this.stopping) this._spawnDest(id);
      }, delay);
    });
  }

  status() {
    const out = {};
    for (const [id, d] of this.dests) {
      out[id] = {
        feed: this.feeding,
        process: d.child && d.child.exitCode === null ? 'running' : 'stopped',
        pid: d.child ? d.child.pid : null,
        bytes: d.bytes,
        restarts: d.restarts,
        last_error: d.lastError || '',
      };
    }
    return {
      reader: {
        process: this.reader && this.reader.exitCode === null ? 'running' : 'stopped',
        pid: this.reader ? this.reader.pid : null,
        uptime_s: this.reader ? Math.round((Date.now() - this.readerStartedAt) / 1000) : 0,
        restarts: this.readerRestarts,
        buffered_bytes: this.tap.ringBytes,
        has_headers: Boolean(this.tap.videoSeq && this.tap.audioSeq),
      },
      destinations: out,
    };
  }

  _watchdog() {
    // safety net: if the source is gone and the standby feed never started
    // (e.g. the standby file was being regenerated at that moment), start it now
    if (!this.reader && this.feeding === 'none' && this.standbyTags && this.standbyHeader) {
      this._startStandby();
    }
  }

  stop() {
    this.stopping = true;
    if (this.watchdog) { clearInterval(this.watchdog); this.watchdog = null; }
    this.stopReader('shutdown');
    for (const id of Array.from(this.dests.keys())) this._killChild(id, 'shutdown');
  }
}

function hostOf(url) {
  const m = String(url).match(/^r?tmps?:\/\/([^/]+)/);
  return m ? m[1] : '?';
}

module.exports = { Broker, FlvTap };
