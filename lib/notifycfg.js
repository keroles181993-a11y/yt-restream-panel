'use strict';

// إعدادات تيليجرام: تتخزن في ملف على الفوليوم (DATA_DIR/telegram.json) وتاخد الأولوية
// على المتغيرات TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID. الملف بيتقرا مع كل إرسال،
// فأي تغيير من اللوحة بيسري من غير إعادة تشغيل.
// معرّف الشات بيتجاب لوحده من getUpdates، فمش مطلوب من المستخدم يكتبه.

const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DATA_DIR, 'telegram.json');

const TOKEN_RE = /^\d{5,}:[A-Za-z0-9_-]{20,}$/;
const API_BASE = () => String(process.env.TELEGRAM_API_BASE || 'https://api.telegram.org').replace(/\/+$/, '');

function rawFile() {
  try {
    const parsed = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      botToken: typeof parsed.botToken === 'string' ? parsed.botToken.trim() : '',
      chatId: typeof parsed.chatId === 'string' ? parsed.chatId.trim() : ''
    };
  } catch {
    return null;
  }
}

function fromEnv() {
  const botToken = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!botToken) return null;
  return { botToken, chatId };
}

// التوكن: الملف الأول وبعده المتغيرات
function tokenOnly() {
  const file = rawFile();
  if (file && file.botToken) return file.botToken;
  const env = fromEnv();
  return env ? env.botToken : '';
}

function chatOnly() {
  const file = rawFile();
  if (file && file.chatId) return file.chatId;
  const env = fromEnv();
  return env ? env.chatId : '';
}

// الاتنين لازم يكونوا موجودين عشان الإشعارات تشتغل
function current() {
  const botToken = tokenOnly();
  const chatId = chatOnly();
  if (!botToken || !chatId) return null;
  const file = rawFile();
  return { botToken, chatId, source: file && file.botToken ? 'file' : 'env' };
}

function status() {
  const cfg = current();
  const file = rawFile();
  return {
    configured: !!cfg,
    source: cfg ? cfg.source : 'none',
    chatId: chatOnly(),
    hasToken: !!tokenOnly(),
    fromFile: !!(file && file.botToken)
  };
}

// أخطاء تيليجرام بالإنجليزي — بنترجمها لعربي مفهوم
function arError(desc) {
  const d = String(desc || '');
  const low = d.toLowerCase();
  if (!d) return 'تيليجرام مردش، جرّب تاني.';
  if (low.indexOf('unauthorized') >= 0 || low.indexOf('not found') >= 0) {
    return 'التوكن غلط أو البوت اتمسح. هاته من @BotFather تاني.';
  }
  if (low.indexOf('chat not found') >= 0 || low.indexOf('chat_id is empty') >= 0) {
    return 'البوت لسه محدش بعتله رسالة. افتح البوت في تيليجرام وابعت /start وبعدين جرّب تاني.';
  }
  if (low.indexOf('bot was blocked') >= 0) return 'البوت محظور عندك في تيليجرام. شيل الحظر الأول.';
  if (low.indexOf('bot is not a member') >= 0) return 'البوت مش عضو في الشات ده. ضيفه الأول.';
  if (low.indexOf('too many requests') >= 0) return 'تيليجرام رافض مؤقتًا (محاولات كتير). استنى شوية وجرّب.';
  return 'تيليجرام رفض: ' + d;
}

async function apiCall(token, method, params) {
  const url = API_BASE() + '/bot' + token + '/' + method;
  const init = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params || {}) };
  if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) init.signal = AbortSignal.timeout(10000);
  try {
    const res = await fetch(url, init);
    let data = null;
    try { data = await res.json(); } catch {}
    if (data && data.ok) return { ok: true, result: data.result };
    const desc = data && data.description ? String(data.description) : 'HTTP ' + (res ? res.status : '?');
    return { ok: false, desc, error: arError(desc) };
  } catch (err) {
    return { ok: false, desc: String(err && err.message ? err.message : err), error: 'مش قادر أوصل لتيليجرام: ' + String(err && err.message ? err.message : err) };
  }
}

// بيدوّر على شات بعت للبوت رسالة، وبيرجّع آخره
async function detectChat(token) {
  const t = String(token || tokenOnly() || '').trim();
  if (!t) return { ok: false, error: 'احفظ توكن البوت الأول.' };
  const out = await apiCall(t, 'getUpdates', { limit: 30, timeout: 0, allowed_updates: ['message', 'edited_message', 'channel_post', 'my_chat_member'] });
  if (!out.ok) return { ok: false, error: out.error, desc: out.desc };
  const list = Array.isArray(out.result) ? out.result : [];
  for (let i = list.length - 1; i >= 0; i--) {
    const u = list[i] || {};
    const chat = (u.message && u.message.chat) || (u.edited_message && u.edited_message.chat)
      || (u.channel_post && u.channel_post.chat) || (u.my_chat_member && u.my_chat_member.chat);
    if (chat && chat.id != null) {
      return { ok: true, chatId: String(chat.id), title: chat.title || chat.username || chat.first_name || '' };
    }
  }
  return { ok: false, error: 'البوت لسه محدش بعتله رسالة. افتح البوت في تيليجرام وابعت /start وبعدين جرّب تاني.' };
}

function writeFile(botToken, chatId) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ botToken, chatId: chatId || '' }, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, FILE);
    try { fs.chmodSync(FILE, 0o600); } catch {}
    return { ok: true };
  } catch (err) {
    return { ok: false, error: 'مش قادر أحفظ الملف: ' + (err && err.message ? err.message : String(err)) };
  }
}

function save(botToken, chatId) {
  const token = String(botToken || '').trim();
  const chat = String(chatId || '').trim();
  if (token && !TOKEN_RE.test(token)) {
    return { ok: false, error: 'التوكن مش شكله صح. لازم يبقى زي 123456789:AAxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx.' };
  }
  const finalToken = token || tokenOnly();
  if (!finalToken) return { ok: false, error: 'اكتب توكن البوت الأول.' };
  const w = writeFile(finalToken, chat);
  if (!w.ok) return w;
  return { ok: true, status: status() };
}

// حفظ التوكن + محاولة اكتشاف الشات فورًا
async function saveAndDetect(botToken) {
  const token = String(botToken || '').trim();
  if (token && !TOKEN_RE.test(token)) {
    return { ok: false, error: 'التوكن مش شكله صح. لازم يبقى زي 123456789:AAxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx.' };
  }
  const finalToken = token || tokenOnly();
  if (!finalToken) return { ok: false, error: 'اكتب توكن البوت الأول.' };
  const found = await detectChat(finalToken);
  const w = writeFile(finalToken, found.ok ? found.chatId : chatOnly());
  if (!w.ok) return w;
  return {
    ok: true,
    detected: !!found.ok,
    chatId: found.ok ? found.chatId : '',
    hint: found.ok ? '' : (found.error || ''),
    status: status()
  };
}

function clear() {
  try { fs.unlinkSync(FILE); } catch {}
  return { ok: true, status: status() };
}

module.exports = { current, status, tokenOnly, chatOnly, save, saveAndDetect, detectChat, clear, arError, FILE };
