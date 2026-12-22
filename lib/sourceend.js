'use strict';

// كشف نهاية المصدر لروابط HLS: بنقرا البلايليست نفسها قبل ما نقرر.
// ENDLIST = المذيع قفل البث فعلًا. 404/410 = اللينك نفسه اتشال، يعني خلص.
// أي حاجة تانية (مهلة، 5xx، 403) = مشكلة مؤقتة، ومالهاش علاقة بنهاية البث.

const http = require('node:http');
const https = require('node:https');

const ENDED_STATUS = new Set([404, 410]);
const MAX_BYTES = 512 * 1024;

function fetchPlaylist(url, opts) {
  const o = opts || {};
  const timeoutMs = Number(o.timeoutMs) > 0 ? Number(o.timeoutMs) : 8000;
  return new Promise((resolve) => {
    let parsed;
    try { parsed = new URL(String(url)); } catch { return resolve({ error: 'bad_url' }); }
    const mod = parsed.protocol === 'https:' ? https : http;
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };
    let req;
    try {
      req = mod.get(parsed, { headers: { 'user-agent': 'soteria-panel/1' } }, (res) => {
        const status = Number(res.statusCode) || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          // تحويلة واحدة بس: مفيش لازمة نلف في حلقة
          res.resume();
          return done({ redirect: res.headers.location, status });
        }
        let size = 0;
        const chunks = [];
        res.on('data', (c) => {
          size += c.length;
          if (size <= MAX_BYTES) chunks.push(c);
          if (size > MAX_BYTES) { try { req.destroy(); } catch { /* ignore */ } }
        });
        res.on('end', () => done({ status, body: Buffer.concat(chunks).toString('utf8') }));
        res.on('error', () => done({ error: 'stream' }));
      });
      req.setTimeout(timeoutMs, () => { try { req.destroy(); } catch { /* ignore */ } done({ error: 'timeout' }); });
      req.on('error', () => done({ error: 'network' }));
    } catch (e) {
      done({ error: 'request' });
    }
  });
}

async function checkHls(url, opts) {
  const first = await fetchPlaylist(url, opts);
  let r = first;
  if (r && r.redirect) r = await fetchPlaylist(r.redirect, opts);
  if (!r || r.error) return { ended: false, reason: r && r.error ? r.error : 'network' };
  if (ENDED_STATUS.has(Number(r.status))) return { ended: true, reason: 'gone_' + r.status };
  if (Number(r.status) >= 400) return { ended: false, reason: 'status_' + r.status };
  if (/#EXT-X-ENDLIST/i.test(String(r.body || ''))) return { ended: true, reason: 'endlist' };
  return { ended: false, reason: 'live' };
}

module.exports = { checkHls, fetchPlaylist, ENDED_STATUS };
