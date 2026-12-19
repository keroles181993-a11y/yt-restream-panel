'use strict';

// أساسيات التأمين: تحديد محاولات الدخول، توكن CSRF، فحص الأصل، خصائص الكوكي،
// وصلاحية الجلسة. مفيش أي مكتبة خارجية.

const crypto = require('crypto');

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/* ---------------------------- تحديد المحاولات ---------------------------- */

function createRateLimiter(options) {
  const opts = options || {};
  const max = Number(opts.max || 5);
  const windowMs = Number(opts.windowMs || 10 * MINUTE);
  const blockMs = Number(opts.blockMs || 15 * MINUTE);
  const maxKeys = Number(opts.maxKeys || 20000);
  const entries = new Map();

  function sweep(now) {
    if (entries.size < maxKeys) return;
    for (const [key, rec] of entries) {
      const until = rec.blockedUntil > 0 ? rec.blockedUntil : rec.first + windowMs;
      if (until <= now) entries.delete(key);
    }
    while (entries.size >= maxKeys) {
      const oldest = entries.keys().next();
      if (oldest.done) break;
      entries.delete(oldest.value);
    }
  }

  return {
    attempt(key, at) {
      const now = typeof at === 'number' ? at : Date.now();
      let rec = entries.get(key);
      if (rec && rec.blockedUntil > 0) {
        if (now < rec.blockedUntil) return { allowed: false, remaining: 0, retryAfterMs: rec.blockedUntil - now };
        entries.delete(key);
        rec = undefined;
      }
      if (rec && now - rec.first >= windowMs) {
        entries.delete(key);
        rec = undefined;
      }
      if (!rec) {
        sweep(now);
        rec = { first: now, count: 0, blockedUntil: 0 };
        entries.set(key, rec);
      }
      rec.count += 1;
      if (rec.count > max) {
        rec.blockedUntil = now + blockMs;
        return { allowed: false, remaining: 0, retryAfterMs: blockMs };
      }
      return { allowed: true, remaining: max - rec.count, retryAfterMs: 0 };
    },
    peek(key, at) {
      const now = typeof at === 'number' ? at : Date.now();
      const rec = entries.get(key);
      if (!rec) return { blocked: false, remaining: max, retryAfterMs: 0 };
      if (rec.blockedUntil > 0) {
        if (now < rec.blockedUntil) return { blocked: true, remaining: 0, retryAfterMs: rec.blockedUntil - now };
        return { blocked: false, remaining: max, retryAfterMs: 0 };
      }
      if (now - rec.first >= windowMs) return { blocked: false, remaining: max, retryAfterMs: 0 };
      return { blocked: false, remaining: Math.max(0, max - rec.count), retryAfterMs: 0 };
    },
    reset(key) { entries.delete(key); },
    resetAll() { entries.clear(); },
    size() { return entries.size; }
  };
}

/* -------------------------------- CSRF -------------------------------- */

function csrfToken(secret, binding) {
  if (!secret || !binding) return '';
  return crypto.createHmac('sha256', String(secret)).update('csrf:' + String(binding)).digest('base64url');
}

function timingSafeEqualStrings(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyCsrf(secret, binding, token) {
  const expected = csrfToken(secret, binding);
  if (!expected) return false;
  return timingSafeEqualStrings(expected, token);
}

/* --------------------------- الأصل (Origin) --------------------------- */

function checkRequestOrigin(req, options) {
  const opts = options || {};
  const allowed = Array.isArray(opts.allowedOrigins) ? opts.allowedOrigins : [];
  const headers = (req && req.headers) || {};
  const host = String(headers.host || '').toLowerCase();
  const fetchSite = String(headers['sec-fetch-site'] || '').toLowerCase();

  if (fetchSite === 'cross-site') return { ok: false, missing: false, reason: 'cross-site request' };

  function matches(value) {
    let url;
    try { url = new URL(value); } catch { return { ok: false, missing: false, reason: 'malformed origin' }; }
    const origin = url.origin.toLowerCase();
    for (const entry of allowed) {
      if (String(entry).toLowerCase().replace(/\/$/, '') === origin) return { ok: true, missing: false };
    }
    if (host && url.host.toLowerCase() === host) return { ok: true, missing: false };
    return { ok: false, missing: false, reason: 'origin ' + origin + ' does not match host ' + host };
  }

  const origin = headers.origin;
  if (origin) {
    if (String(origin) === 'null') return { ok: false, missing: false, reason: 'opaque origin' };
    return matches(String(origin));
  }
  if (headers.referer) return matches(String(headers.referer));
  return { ok: false, missing: true, reason: 'no Origin or Referer' };
}

/* -------------------------------- الكوكي -------------------------------- */

function serializeCookie(name, value, options) {
  const opts = options || {};
  const parts = [String(name) + '=' + String(value)];
  parts.push('Path=' + (opts.path || '/'));
  if (opts.domain) parts.push('Domain=' + opts.domain);
  if (typeof opts.maxAgeSeconds === 'number') parts.push('Max-Age=' + Math.max(0, Math.floor(opts.maxAgeSeconds)));
  if (opts.expires) parts.push('Expires=' + new Date(opts.expires).toUTCString());
  if (opts.httpOnly !== false) parts.push('HttpOnly');
  if (opts.secure) parts.push('Secure');
  parts.push('SameSite=' + (opts.sameSite || 'Lax'));
  return parts.join('; ');
}

function clearCookie(name, options) {
  return serializeCookie(name, '', Object.assign({}, options || {}, { maxAgeSeconds: 0 }));
}

function requestIsSecure(req, env) {
  const config = String((env && env.COOKIE_SECURE) || '').trim().toLowerCase();
  if (['1', 'true', 'on', 'yes'].includes(config)) return true;
  if (['0', 'false', 'off', 'no'].includes(config)) return false;
  const headers = (req && req.headers) || {};
  const proto = String(headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (proto === 'https') return true;
  if (proto === 'http') return false;
  return Boolean(req && req.socket && req.socket.encrypted);
}

/* ------------------------------- الجلسة ------------------------------- */

function sessionPolicy(options) {
  const opts = options || {};
  const absoluteTtlMs = Number(opts.absoluteTtlMs || 7 * DAY);
  const idleTtlMs = Number(opts.idleTtlMs || 24 * HOUR);
  return { absoluteTtlMs, idleTtlMs };
}

function sessionExpiresAt(session, policy) {
  if (!session) return 0;
  const created = Number(session.iat || 0);
  const seen = Number(session.seen || created);
  const abs = created ? created + policy.absoluteTtlMs : 0;
  const idle = seen ? seen + policy.idleTtlMs : 0;
  if (!abs) return idle;
  if (!idle) return abs;
  return Math.min(abs, idle);
}

function sessionIsValid(session, policy, now) {
  if (!session || !(session.sid || session.id)) return false;
  const at = typeof now === 'number' ? now : Date.now();
  const expires = sessionExpiresAt(session, policy);
  if (!expires || at >= expires) return false;
  return true;
}

function newSessionId() {
  return crypto.randomBytes(32).toString('base64url');
}

module.exports = {
  DAY,
  HOUR,
  MINUTE,
  checkRequestOrigin,
  clearCookie,
  createRateLimiter,
  csrfToken,
  newSessionId,
  requestIsSecure,
  serializeCookie,
  sessionExpiresAt,
  sessionIsValid,
  sessionPolicy,
  timingSafeEqualStrings,
  verifyCsrf
};
