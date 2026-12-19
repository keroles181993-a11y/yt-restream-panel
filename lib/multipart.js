'use strict';

// قراءة جسم الطلب: urlencoded أو multipart/form-data، من غير أي مكتبة خارجية.
// الحد الأقصى بيتحدد لكل مسار، والطلب اللي بيعدّي الحد بيترفض برسالة واضحة.

const DEFAULT_LIMIT = 15 * 1024 * 1024;

function tooLarge(limit) {
  const e = new Error('الملف أكبر من المسموح (' + Math.round(limit / (1024 * 1024)) + ' ميجا)');
  e.code = 'too_large';
  return e;
}

function readBody(req, limit) {
  const cap = Number(limit || DEFAULT_LIMIT);
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const done = (fn, value) => {
      if (settled) return;
      settled = true;
      fn(value);
    };
    let overflow = false;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > cap) {
        // بنسيب باقي الجسم يعدي من غير ما نخزنه، عشان نقدر نرد 413 بدل ما نقطع الاتصال
        overflow = true;
        chunks.length = 0;
        if (size > cap * 4) {
          done(reject, tooLarge(cap));
          try { req.destroy(); } catch { /* ignore */ }
        }
        return;
      }
      if (!overflow) chunks.push(chunk);
    });
    req.on('end', () => {
      if (overflow) done(reject, tooLarge(cap));
      else done(resolve, Buffer.concat(chunks));
    });
    req.on('aborted', () => {
      const e = new Error('الطلب اتقطع قبل ما يوصل كامل');
      e.code = 'aborted';
      done(reject, e);
    });
    req.on('error', (e) => done(reject, e));
  });
}

function safeDecode(value) {
  try { return decodeURIComponent(value.replace(/\+/g, ' ')); } catch { return value; }
}

function parseUrlEncoded(buf) {
  const out = {};
  const text = buf.toString('utf8');
  for (const pair of text.split('&')) {
    if (!pair) continue;
    const i = pair.indexOf('=');
    const k = safeDecode(i === -1 ? pair : pair.slice(0, i));
    const v = i === -1 ? '' : safeDecode(pair.slice(i + 1));
    if (k) out[k] = v;
  }
  return { fields: out, files: {} };
}

function parseMultipart(buf, contentType) {
  const m = /boundary="?([^";]+)"?/i.exec(contentType || '');
  if (!m) throw new Error('مفيش boundary في الطلب');
  const boundary = Buffer.from('--' + m[1]);
  const fields = {};
  const files = {};
  let parts = 0;

  let pos = buf.indexOf(boundary);
  while (pos !== -1) {
    parts += 1;
    if (parts > 64) throw new Error('الطلب فيه أجزاء كتير');
    let start = pos + boundary.length;
    if (buf[start] === 0x2d && buf[start + 1] === 0x2d) break; // -- نهاية
    if (buf[start] === 0x0d && buf[start + 1] === 0x0a) start += 2;

    const next = buf.indexOf(boundary, start);
    if (next === -1) break;
    const part = buf.subarray(start, next - 2);

    const sep = part.indexOf('\r\n\r\n');
    if (sep !== -1) {
      const head = part.subarray(0, sep).toString('utf8');
      const body = part.subarray(sep + 4);
      const nameMatch = /name="([^"]*)"/i.exec(head);
      const fileMatch = /filename="([^"]*)"/i.exec(head);
      const typeMatch = /content-type:\s*([^\r\n]+)/i.exec(head);
      const name = nameMatch ? nameMatch[1] : null;
      if (name) {
        if (fileMatch && fileMatch[1]) {
          if (body.length > 0) {
            files[name] = {
              filename: fileMatch[1],
              type: typeMatch ? typeMatch[1].trim() : 'application/octet-stream',
              data: Buffer.from(body)
            };
          }
        } else {
          fields[name] = body.toString('utf8');
        }
      }
    }
    pos = next;
  }
  return { fields, files };
}

async function readForm(req, options) {
  const opts = options || {};
  const buf = await readBody(req, opts.limit);
  const ct = String(req.headers['content-type'] || '');
  if (ct.includes('multipart/form-data')) return parseMultipart(buf, ct);
  if (ct.includes('application/x-www-form-urlencoded') || ct === '') return parseUrlEncoded(buf);
  const e = new Error('نوع الطلب مش مدعوم');
  e.code = 'bad_content_type';
  throw e;
}

module.exports = { DEFAULT_LIMIT, readBody, readForm, parseUrlEncoded, parseMultipart };
