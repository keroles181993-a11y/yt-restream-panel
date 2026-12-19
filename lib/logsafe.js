'use strict';

// تنقية أي حاجة بتتكتب في اللوج: مفاتيح بث، كلمات سر، توكنات.

const MASK = '********';

const PATTERNS = [
  [/(\b(?:password|passcode|passwd|pwd|secret|client_secret|token|access_token|refresh_token|api_?key|stream_?key|streamkey|session|authorization|cookie)\b["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;&}]+)/gi, '$1' + MASK],
  [/(\b(?:bearer|basic)\s+)[A-Za-z0-9._\-+/=]{6,}/gi, '$1' + MASK],
  [/(\b(?:rtmp|rtmps|rtsp|srt|http|https):\/\/[^\s:/@]+):([^\s@/]+)@/gi, '$1:' + MASK + '@'],
  [/(\b(?:rtmp|rtmps):\/\/[^\s/]+\/[^\s/]+\/)([A-Za-z0-9._\-]{6,})(?=[\s"'&]|$)/gi, '$1' + MASK],
  [/(\bsignature=)[^&\s]+/gi, '$1' + MASK],
  [/\bAIza[0-9A-Za-z_\-]{35}\b/g, MASK],
  [/\bya29\.[0-9A-Za-z_\-]{20,}\b/g, MASK]
];

function redact(value) {
  if (typeof value !== 'string' || !value) return value;
  let out = value;
  for (const [pattern, replacement] of PATTERNS) out = out.replace(pattern, replacement);
  return out;
}

function redactDeep(value, depth) {
  const level = typeof depth === 'number' ? depth : 0;
  if (level > 6) return MASK;
  if (typeof value === 'string') return redact(value);
  if (Array.isArray(value)) return value.map((item) => redactDeep(item, level + 1));
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value)) {
      if (/password|passcode|secret|token|streamkey|stream_key|apikey|api_key/i.test(key)) out[key] = MASK;
      else out[key] = redactDeep(value[key], level + 1);
    }
    return out;
  }
  return value;
}

function line(value, maxLength) {
  const cap = Number(maxLength || 400);
  let text = typeof value === 'string' ? value : String(value == null ? '' : value);
  text = redact(text).replace(/[\r\n]+/g, ' ').trim();
  if (text.length > cap) text = text.slice(0, cap) + '…';
  return text;
}

module.exports = { MASK, line, redact, redactDeep };
