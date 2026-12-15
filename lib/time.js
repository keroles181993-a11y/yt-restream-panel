'use strict';

// كل الحسابات بتوقيت القاهرة، مهما كان توقيت السيرفر نفسه.

const TZ = 'Africa/Cairo';
const DTF = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ,
  hour12: false,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit'
});

function parts(ts) {
  const out = {};
  for (const p of DTF.formatToParts(new Date(ts))) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return out;
}

function offsetMs(ts) {
  const p = parts(ts);
  const asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
  return asUTC - ts;
}

// وقت حيطة القاهرة -> لحظة حقيقية
function wallToDate(y, mo, d, h, mi) {
  const guess = Date.UTC(y, mo - 1, d, h, mi, 0);
  let ts = guess - offsetMs(guess);
  ts = guess - offsetMs(ts);
  return new Date(ts);
}

function normalizeDigits(s) {
  return String(s)
    .replace(/[٠-٩]/g, (ch) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(ch)))
    .replace(/[۰-۹]/g, (ch) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(ch)));
}

// بيقرا "2026-12-15 21:30" (وكمان 15/12/2026 أو بالأرقام العربي) ويرجّع Date
function parseCairoDateTime(raw) {
  const text = normalizeDigits(String(raw || '').trim());
  if (!text) return { value: null, error: null };

  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})[ T](\d{1,2}):(\d{2})$/.exec(text);
  if (!m) {
    m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})[ T](\d{1,2}):(\d{2})$/.exec(text);
    if (m) m = [m[0], m[3], m[2], m[1], m[4], m[5]];
  }
  if (!m) {
    return { value: null, error: 'وقت النهاية مش مفهوم. اكتبه كده: 2026-12-15 21:30' };
  }

  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const h = Number(m[4]);
  const mi = Number(m[5]);

  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) {
    return { value: null, error: 'وقت النهاية فيه رقم غلط. اكتبه كده: 2026-12-15 21:30' };
  }

  const date = wallToDate(y, mo, d, h, mi);
  const back = parts(date.getTime());
  if (back.year !== y || back.month !== mo || back.day !== d || (back.hour % 24) !== h || back.minute !== mi) {
    return { value: null, error: 'التاريخ ده مش موجود في التقويم. راجع اليوم والشهر.' };
  }
  return { value: date, error: null };
}

function fmtHHMM(date) {
  const p = parts(date instanceof Date ? date.getTime() : Number(date));
  return String(p.hour % 24).padStart(2, '0') + ':' + String(p.minute).padStart(2, '0');
}

function nowHHMM() {
  return fmtHHMM(Date.now());
}

module.exports = { parseCairoDateTime, fmtHHMM, nowHHMM, TZ };
