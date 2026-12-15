'use strict';

// قراءة جسم الطلب: urlencoded أو multipart/form-data، من غير أي مكتبة خارجية.

const MAX_BODY = 15 * 1024 * 1024; // 15 ميجا، كفاية لصورة مصغرة

function readBody(req, limit = MAX_BODY) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('الملف أكبر من المسموح (15 ميجا)'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseUrlEncoded(buf) {
  const out = {};
  const text = buf.toString('utf8');
  for (const pair of text.split('&')) {
    if (!pair) continue;
    const i = pair.indexOf('=');
    const k = decodeURIComponent((i === -1 ? pair : pair.slice(0, i)).replace(/\+/g, ' '));
    const v = i === -1 ? '' : decodeURIComponent(pair.slice(i + 1).replace(/\+/g, ' '));
    out[k] = v;
  }
  return { fields: out, files: {} };
}

function parseMultipart(buf, contentType) {
  const m = /boundary="?([^";]+)"?/i.exec(contentType || '');
  if (!m) throw new Error('مفيش boundary في الطلب');
  const boundary = Buffer.from('--' + m[1]);
  const fields = {};
  const files = {};

  let pos = buf.indexOf(boundary);
  while (pos !== -1) {
    let start = pos + boundary.length;
    if (buf[start] === 0x2d && buf[start + 1] === 0x2d) break; // -- نهاية
    if (buf[start] === 0x0d && buf[start + 1] === 0x0a) start += 2;

    const next = buf.indexOf(boundary, start);
    if (next === -1) break;
    const part = buf.subarray(start, next - 2); // نشيل CRLF اللي قبل الحدود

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

async function readForm(req) {
  const buf = await readBody(req);
  const ct = String(req.headers['content-type'] || '');
  if (ct.includes('multipart/form-data')) return parseMultipart(buf, ct);
  return parseUrlEncoded(buf);
}

module.exports = { readBody, readForm, parseUrlEncoded, parseMultipart };
