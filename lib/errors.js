'use strict';

// ترجمة أخطاء ffmpeg التقنية لرسالة مفهومة + كود الحالة.

const RULES = [
  { code: 'key_rejected', re: /Server error: (Bad Request|Unauthorized|Forbidden)|Invalid stream key|stream key|Immediate exit requested by the application/i,
    msg: 'السيرفر رفض المفتاح. اتأكد إن مفتاح البث صح وإن البث مفعّل على المنصة.' },
  { code: 'conn_refused', re: /Connection refused|Connection reset by peer|Broken pipe|Connection to .* failed/i,
    msg: 'السيرفر رفض الاتصال أو قطع الاتصال. راجع العنوان والمفتاح والإنترنت.' },
  { code: 'dns', re: /Could not resolve host|Name or service not known|Temporary failure in name resolution|Network is unreachable/i,
    msg: 'مش قادر أوصل للسيرفر: اسم الدومين مش بيتحل أو الإنترنت واقف.' },
  { code: 'timeout', re: /Operation timed out|timed out|Timeout/i,
    msg: 'الاتصال أخد وقت زيادة وقطع. جرّب تاني أو راجع سرعة الإنترنت.' },
  { code: 'source_open', re: /Error opening input|Invalid data found when processing input|Protocol not found|Server returned 4\d\d|HTTP error 4\d\d|404 Not Found|403 Forbidden/i,
    msg: 'المصدر مش راضي يفتح: الرابط غلط، أو مش بث، أو المنصة رافضة الوصول.' },
  { code: 'source_eof', re: /End of file|EOF/i, msg: 'المصدر خلص أو قفل الاتصال.' },
  { code: 'disk', re: /No space left on device/i, msg: 'مساحة التخزين على السيرفر خلصت.' },
  { code: 'permission', re: /Permission denied/i, msg: 'مفيش صلاحية للوصول للملف المطلوب.' },
  { code: 'muxer', re: /incompatible with output codec|error writing header|Could not write header|All tee outputs failed|Could not write header/i,
    msg: 'السيرفر مش قادر يستقبل الصورة بصيغتها الحالية. هنعيد الترميز تلقائيًا.' },
  { code: 'encoder', re: /Error while opening encoder|Cannot load libx264|Unknown encoder/i,
    msg: 'مش قادر أشغّل المشفّر. هجرب أنقل الصورة من غير ترميز.' }
];

function explain(text) {
  const raw = String(text || '');
  for (const rule of RULES) {
    if (rule.re.test(raw)) return { code: rule.code, message: rule.msg };
  }
  return { code: 'unknown', message: 'ffmpeg وقف بسبب خطأ غير معروف. شوف آخر سطور السجل.' };
}

// آخر سطور مفيدة من رسالة ffmpeg، من غير ضوضاء
function tail(text, lines) {
  const n = Number(lines || 3);
  return String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/^\s*(frame=|size=|video:|audio:|Press \[q\])/.test(l))
    .slice(-n)
    .join(' | ');
}

module.exports = { explain, tail };
