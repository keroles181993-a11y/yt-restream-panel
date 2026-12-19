'use strict';

// فحص الصور من محتواها الحقيقي مش من نوع الملف اللي المتصفح بيقوله.

const LIMIT_BYTES = 8 * 1024 * 1024;
const MAX_DIMENSION = 8192;

function jpegSize(buffer) {
  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) { offset += 1; continue; }
    const marker = buffer[offset + 1];
    const length = buffer.readUInt16BE(offset + 2);
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
    if (length < 2) break;
    offset += 2 + length;
  }
  return { width: 0, height: 0 };
}

function sniff(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
      buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a) {
    return { type: 'image/png', ext: '.png', width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    const size = jpegSize(buffer);
    return { type: 'image/jpeg', ext: '.jpg', width: size.width, height: size.height };
  }
  const head = buffer.slice(0, 6).toString('latin1');
  if (head === 'GIF87a' || head === 'GIF89a') {
    return { type: 'image/gif', ext: '.gif', width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) };
  }
  if (buffer.slice(0, 4).toString('latin1') === 'RIFF' && buffer.slice(8, 12).toString('latin1') === 'WEBP') {
    return { type: 'image/webp', ext: '.webp', width: 0, height: 0 };
  }
  if (buffer[0] === 0x42 && buffer[1] === 0x4d) {
    return { type: 'image/bmp', ext: '.bmp', width: buffer.readInt32LE(18), height: Math.abs(buffer.readInt32LE(22)) };
  }
  return null;
}

function looksLikeMarkup(buffer) {
  const head = buffer.slice(0, 512).toString('utf8').trimStart().toLowerCase();
  return head.startsWith('<svg') || head.startsWith('<?xml') || head.startsWith('<!doctype') || head.startsWith('<html');
}

function validateImage(buffer, options) {
  const opts = options || {};
  const maxBytes = Number(opts.maxBytes || LIMIT_BYTES);
  const allowed = opts.allowedTypes || ['image/png', 'image/jpeg', 'image/webp'];
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return { ok: false, reason: 'الملف فاضي' };
  if (buffer.length > maxBytes) return { ok: false, reason: 'الصورة أكبر من ' + Math.round(maxBytes / (1024 * 1024)) + ' ميجا' };
  if (looksLikeMarkup(buffer)) return { ok: false, reason: 'ملفات SVG وHTML مش بتتقبل كصورة' };
  const info = sniff(buffer);
  if (!info) return { ok: false, reason: 'محتوى الملف مش صورة معروفة (PNG أو JPG أو WebP)' };
  if (!allowed.includes(info.type)) return { ok: false, reason: 'نوع الصورة ' + info.type + ' مش مقبول هنا' };
  if (info.width > MAX_DIMENSION || info.height > MAX_DIMENSION) return { ok: false, reason: 'أبعاد الصورة أكبر من ' + MAX_DIMENSION + ' بكسل' };
  return { ok: true, type: info.type, ext: info.ext, width: info.width, height: info.height };
}

module.exports = { LIMIT_BYTES, MAX_DIMENSION, sniff, validateImage };
