'use strict';

// إعدادات تيليجرام: تتخزن في ملف على الفوليوم (DATA_DIR/telegram.json) وتاخد الأولوية
// على المتغيرات TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID. الملف بيتقرا مع كل إرسال،
// فأي تغيير من اللوحة بيسري من غير إعادة تشغيل.

const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DATA_DIR, 'telegram.json');

const TOKEN_RE = /^\d{5,}:[A-Za-z0-9_-]{20,}$/;
const CHAT_RE = /^-?\d{3,}$|^@[A-Za-z0-9_]{3,}$/;

function fromFile() {
  try {
    const parsed = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (!parsed || typeof parsed !== 'object') return null;
    const botToken = typeof parsed.botToken === 'string' ? parsed.botToken.trim() : '';
    const chatId = typeof parsed.chatId === 'string' ? parsed.chatId.trim() : '';
    if (!botToken || !chatId) return null;
    return { botToken, chatId };
  } catch {
    return null;
  }
}

function fromEnv() {
  const botToken = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!botToken || !chatId) return null;
  return { botToken, chatId };
}

// الملف الأول، وبعده المتغيرات
function current() {
  const file = fromFile();
  if (file) return { botToken: file.botToken, chatId: file.chatId, source: 'file' };
  const env = fromEnv();
  if (env) return { botToken: env.botToken, chatId: env.chatId, source: 'env' };
  return null;
}

// التوكن مبيترجعش للصفحة أبدًا — بنقول بس إنه محفوظ
function status() {
  const cfg = current();
  if (!cfg) return { configured: false, source: 'none', chatId: '', hasToken: false };
  return { configured: true, source: cfg.source, chatId: cfg.chatId, hasToken: true };
}

function save(botToken, chatId) {
  const token = String(botToken || '').trim();
  const chat = String(chatId || '').trim();
  if (token && !TOKEN_RE.test(token)) {
    return { ok: false, error: 'التوكن مش شكله صح. لازم يبقى زي 123456789:AAxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx.' };
  }
  if (!chat) {
    return { ok: false, error: 'معرّف الشات مطلوب (مثال: 123456789 أو -1001234567890).' };
  }
  if (!CHAT_RE.test(chat)) {
    return { ok: false, error: 'معرّف الشات لازم يبقى أرقام، أو @اسم قناة.' };
  }
  const prev = fromFile();
  const finalToken = token || (prev ? prev.botToken : '');
  if (!finalToken) {
    return { ok: false, error: 'اكتب توكن البوت الأول.' };
  }
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ botToken: finalToken, chatId: chat }, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, FILE);
    try { fs.chmodSync(FILE, 0o600); } catch {}
    return { ok: true, status: status() };
  } catch (err) {
    return { ok: false, error: 'مش قادر أحفظ الملف: ' + (err && err.message ? err.message : String(err)) };
  }
}

function clear() {
  try { fs.unlinkSync(FILE); } catch {}
  return { ok: true, status: status() };
}

module.exports = { current, status, save, clear, FILE };
