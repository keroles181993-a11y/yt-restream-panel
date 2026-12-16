'use strict';

// إشعارات تيليجرام: سطر واحد عند بدء البث، وسطر عند نهايته، وسطر عند فشله.
// لو TELEGRAM_BOT_TOKEN أو TELEGRAM_CHAT_ID مش متظبطين، مفيش أي حاجة بتحصل ومفيش أي لوج.

const cfgStore = require('./notifycfg');

const API_BASE = () => String(process.env.TELEGRAM_API_BASE || 'https://api.telegram.org').replace(/\/+$/, '');

// الملف على الفوليوم الأول، وبعده المتغيرات — بيتقرا مع كل إرسال
function creds() {
  const c = cfgStore.current();
  return c ? { token: c.botToken, chat: c.chatId } : null;
}

function configured() {
  return !!creds();
}

function oneLine(text) {
  return String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 400);
}

function sourceName(state) {
  const name = state && (state.sourceName || state.destinationName);
  const text = name ? String(name).trim() : '';
  return text ? text.slice(0, 80) : 'من غير اسم';
}

// محاولة واحدة بس، ومن غير أي إعادة محاولة
async function post(text, cred) {
  const c = cred || creds();
  if (!c) return { ok: false, error: 'مفيش توكن أو شات متظبط' };
  const body = oneLine(text);
  if (!body) return { ok: false, error: 'الرسالة فاضية' };
  try {
    const res = await fetch(API_BASE() + '/bot' + c.token + '/sendMessage', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: c.chat, text: body, disable_web_page_preview: true }),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined
    });
    let data = null;
    try { data = await res.json(); } catch {}
    if (res.ok && data && data.ok) return { ok: true };
    const desc = data && data.description ? String(data.description) : 'HTTP ' + (res ? res.status : '?');
    return { ok: false, error: cfgStore.arError(desc) };
  } catch (err) {
    return { ok: false, error: err && err.message ? String(err.message) : 'مش قادر أوصل لتيليجرام' };
  }
}

// محاولة واحدة بس، ومن غير أي إعادة محاولة
async function send(text) {
  if (!configured()) return false;
  const out = await post(text);
  return !!out.ok;
}

// رسالة تجربة من صفحة الإعدادات:
// بيقرا الشات لوحده لو لسه مش متعرّف، ويرجّع الخطأ الحقيقي من تيليجرام بالعربي
async function sendTest() {
  const st = cfgStore.status();
  if (!st.hasToken) return { ok: false, error: 'احفظ توكن البوت الأول.' };
  let chatId = st.chatId;
  let detected = false;
  if (!chatId) {
    const found = await cfgStore.detectChat(st.botToken || cfgStore.tokenOnly());
    if (!found.ok) return { ok: false, error: found.error, chatId: '' };
    chatId = found.chatId;
    detected = true;
    cfgStore.save('', chatId);
  }
  const out = await post('✅ رسالة تجربة من لوحة البث — الإشعارات شغالة.', { token: cfgStore.tokenOnly(), chat: chatId });
  return out.ok ? { ok: true, chatId, detected, status: cfgStore.status() } : { ok: false, error: out.error, chatId, detected };
}

function streamStarted(state) {
  if (!configured()) return;
  send('▶️ بدأ البث — ' + sourceName(state));
}

function streamEnded(state, kind, reason) {
  if (!configured()) return;
  if (kind === 'error') {
    const why = reason ? ': ' + oneLine(reason) : '';
    send('⚠️ البث وقف — ' + sourceName(state) + why);
    return;
  }
  const why = reason ? ' (' + oneLine(reason) + ')' : '';
  send('⏹ خلص البث — ' + sourceName(state) + why);
}

module.exports = {
  configured,
  send,
  sendTest,
  streamStarted,
  streamEnded
};
