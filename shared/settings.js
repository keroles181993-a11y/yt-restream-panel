'use strict';
/*
 * settings.js - the one settings file the three processes share.
 *
 * File: ${DATA_DIR}/shared/config.json, mode 600.
 * The panel writes it (panel password hash, the OBS stream key); ingest reads it
 * on every publish attempt, so a key changed in the panel applies without a
 * restart. Nothing here ever logs a secret.
 *
 * Shape:
 *   { version: 1,
 *     panel: { hash: 'scrypt$<salt>$<key>', updated_at: ISO | null },
 *     obs:   { key: '<stream key>', updated_at: ISO | null,
 *              server: 'rtmp://host:port/live', server_updated_at: ISO | null } }
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// scrypt cost: 16384*8*1 needs 16 MB, under node's default maxmem.
const SCRYPT = { N: 16384, r: 8, p: 1, len: 64 };

function dirOf(dataDir) {
  return path.join(dataDir || '/data', 'shared');
}
function fileOf(dataDir) {
  return path.join(dirOf(dataDir), 'config.json');
}

function empty() {
  return {
    version: 1,
    panel: { hash: '', updated_at: null },
    obs: { key: '', server: '', updated_at: null, server_updated_at: null },
  };
}

function read(dataDir) {
  const out = empty();
  try {
    const parsed = JSON.parse(fs.readFileSync(fileOf(dataDir), 'utf8'));
    if (parsed && typeof parsed === 'object') {
      if (parsed.panel && typeof parsed.panel.hash === 'string') out.panel.hash = parsed.panel.hash;
      if (parsed.panel && typeof parsed.panel.updated_at === 'string') out.panel.updated_at = parsed.panel.updated_at;
      if (parsed.obs && typeof parsed.obs.key === 'string') out.obs.key = parsed.obs.key;
      if (parsed.obs && typeof parsed.obs.updated_at === 'string') out.obs.updated_at = parsed.obs.updated_at;
      if (parsed.obs && typeof parsed.obs.server === 'string') out.obs.server = parsed.obs.server;
      if (parsed.obs && typeof parsed.obs.server_updated_at === 'string') out.obs.server_updated_at = parsed.obs.server_updated_at;
    }
  } catch (e) {
    // missing or unreadable: the caller decides what "no settings" means
  }
  return out;
}

function write(dataDir, settings) {
  const dir = dirOf(dataDir);
  fs.mkdirSync(dir, { recursive: true });
  const file = fileOf(dataDir);
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(settings, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, file);
  try { fs.chmodSync(file, 0o600); } catch (e) { /* best effort */ }
  return settings;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(String(password), salt, SCRYPT.len, SCRYPT);
  return 'scrypt$' + salt.toString('hex') + '$' + key.toString('hex');
}

function verifyPassword(password, stored) {
  try {
    const parts = String(stored || '').split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
    const salt = Buffer.from(parts[1], 'hex');
    const want = Buffer.from(parts[2], 'hex');
    if (!salt.length || !want.length) return false;
    const got = crypto.scryptSync(String(password || ''), salt, want.length, SCRYPT);
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  } catch (e) {
    return false;
  }
}

module.exports = { dirOf, fileOf, read, write, hashPassword, verifyPassword };
