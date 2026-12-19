'use strict';

// فحص رابط المصدر قبل ما يوصل لـ ffmpeg.
// ffmpeg بيقبل أكتر من رابط بعيد: مسارات ملفات، concat، pipe:، وبروتوكولات تانية.
// من غير الفحص ده، خانة المصدر بتبقى قراءة ملفات محلية وطلبات داخلية.

const dns = require('dns');
const net = require('net');

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'rtmp:', 'rtmps:', 'rtsp:', 'rtsps:', 'srt:', 'udp:']);
const BLOCKED_PROTOCOLS = new Set([
  'file:', 'concat:', 'pipe:', 'data:', 'crypto:', 'subfile:', 'cache:', 'async:', 'fd:',
  'gopher:', 'tcp:', 'unix:', 'sftp:', 'smb:', 'ftp:', 'ftps:', 'bluray:', 'dvd:', 'lavfi:', 'movie:'
]);

function ipv4ToInt(ip) {
  const parts = ip.split('.').map(Number);
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

function inCidr4(ip, base, bits) {
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

const V4_BLOCKED = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]
];

function isPrivateIPv4(ip) {
  for (const [base, bits] of V4_BLOCKED) if (inCidr4(ip, base, bits)) return true;
  return false;
}

function isPrivateIPv6(ip) {
  const addr = String(ip).toLowerCase().split('%')[0];
  if (addr === '::1' || addr === '::') return true;
  if (addr.startsWith('fe80') || addr.startsWith('fc') || addr.startsWith('fd')) return true;
  if (addr.startsWith('ff')) return true;
  const mapped = addr.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIPv4(mapped[1]);
  return false;
}

function isPrivateAddress(ip) {
  if (net.isIPv4(ip)) return isPrivateIPv4(ip);
  if (net.isIPv6(ip)) return isPrivateIPv6(ip);
  return false;
}

function stripBrackets(hostname) {
  return String(hostname || '').replace(/^\[/, '').replace(/\]$/, '');
}

function isLocalName(host) {
  const name = String(host || '').toLowerCase().replace(/\.$/, '');
  if (name === 'localhost' || name.endsWith('.localhost')) return true;
  if (name === 'metadata' || name === 'metadata.google.internal') return true;
  if (name.endsWith('.internal') || name.endsWith('.local')) return true;
  return false;
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
  'youtu.be', 'www.youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com'
]);

// روابط يوتيوب بتتقبل كمصدر، بس بتتحل لرابط تشغيل وقت البدء (lib/ytsource.js)
function isYouTubeUrl(raw) {
  let u;
  try { u = new URL(String(raw == null ? '' : raw).trim()); } catch { return false; }
  const proto = u.protocol.toLowerCase();
  if (proto !== 'http:' && proto !== 'https:') return false;
  return YOUTUBE_HOSTS.has(u.hostname.toLowerCase());
}

// امتدادات الفيديو المسجل: بندخلها كمصدر «مسجل» بيتشغل بالسرعة الطبيعية
const RECORDED_RE = /\.(mp4|m4v|mov|webm|mkv|avi|ts|flv)(\?|#|$)/i;

function kindOfUrl(url) {
  return RECORDED_RE.test(String(url || '')) ? 'file' : 'live';
}

async function validateSourceUrl(raw, options) {
  const opts = options || {};
  const value = String(raw == null ? '' : raw).trim();

  if (!value) return { ok: false, code: 'empty', reason: 'رابط المصدر فاضي' };
  if (value.length > 4096) return { ok: false, code: 'too_long', reason: 'الرابط طويل جدًا' };
  if (/[\u0000-\u001f\u007f]/.test(value)) return { ok: false, code: 'control_chars', reason: 'الرابط فيه حروف تحكم' };
  if (value.startsWith('-')) return { ok: false, code: 'option_injection', reason: 'الرابط مينفعش يبدأ بشرطة' };
  if (!/^[a-zA-Z][a-zA-Z0-9+.\-]*:/.test(value)) {
    return { ok: false, code: 'no_scheme', reason: 'المصدر لازم يبقى رابط كامل بيبدأ بـ https:// أو rtmp://' };
  }

  let url;
  try { url = new URL(value); } catch { return { ok: false, code: 'malformed', reason: 'الرابط مش صحيح' }; }

  const protocol = url.protocol.toLowerCase();
  if (BLOCKED_PROTOCOLS.has(protocol)) {
    return { ok: false, code: 'blocked_protocol', reason: 'البروتوكول ' + protocol + ' ممنوع كمصدر بث' };
  }
  if (!ALLOWED_PROTOCOLS.has(protocol)) {
    return { ok: false, code: 'unsupported_protocol', reason: 'البروتوكول ' + protocol + ' مش مدعوم كمصدر بث' };
  }

  const host = stripBrackets(url.hostname);
  if (!host) return { ok: false, code: 'no_host', reason: 'الرابط مفيهوش اسم سيرفر' };

  const extra = opts.allowedHosts
    ? (Array.isArray(opts.allowedHosts) ? opts.allowedHosts : String(opts.allowedHosts).split(','))
        .map((h) => String(h).trim().toLowerCase()).filter(Boolean)
    : [];
  if (extra.includes(host.toLowerCase())) return { ok: true, url: url.toString(), host };

  if (!opts.allowPrivate) {
    if (isLocalName(host)) {
      return { ok: false, code: 'local_host', reason: 'أسماء السيرفرات المحلية والداخلية ممنوعة كمصدر' };
    }
    if (net.isIP(host)) {
      if (isPrivateAddress(host)) return { ok: false, code: 'private_ip', reason: 'عناوين الشبكة الداخلية ممنوعة كمصدر' };
    } else {
      let addresses = [];
      try {
        addresses = await dns.promises.lookup(host, { all: true, verbatim: true });
      } catch {
        return { ok: false, code: 'dns_failed', reason: 'مش قادر ألاقي السيرفر ' + host };
      }
      if (!addresses.length) return { ok: false, code: 'dns_failed', reason: 'السيرفر ' + host + ' مش بيرجع أي عنوان' };
      for (const entry of addresses) {
        if (isPrivateAddress(entry.address)) {
          return { ok: false, code: 'private_ip', reason: 'السيرفر ' + host + ' بيشاور على عنوان داخلي' };
        }
      }
    }
  }

  if (isYouTubeUrl(url.toString())) return { ok: true, url: url.toString(), host, youtube: true };

  return { ok: true, url: url.toString(), host };
}

module.exports = {
  kindOfUrl,
  ALLOWED_PROTOCOLS,
  BLOCKED_PROTOCOLS,
  isPrivateAddress,
  isPrivateIPv4,
  isPrivateIPv6,
  isYouTubeUrl,
  validateSourceUrl
};
