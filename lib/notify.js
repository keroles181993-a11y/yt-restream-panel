'use strict';

// إشعارات تيليجرام: سطر واحد عند بدء البث، وسطر عند نهايته، وسطر عند فشله.
// لو TELEGRAM_BOT_TOKEN أو TELEGRAM_CHAT_ID مش متظبطين، مفيش أي حاجة بتحصل ومفيش أي لوج.

const API_BASE = () => String(process.env.TELEGRAM_API_BASE || 'https://api.telegram.org').replace(/\/+$/, '');
const TOKEN = () => String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
const CHAT = () => String(process.env.TELEGRAM_CHAT_ID || '').trim();

function configured() {
  return !!(TOKEN() && CHAT());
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
async function send(text) {
  if (!configured()) return false;
  const body = oneLine(text);
  if (!body) return false;
  try {
    const res = await fetch(API_BASE() + '/bot' + TOKEN() + '/sendMessage', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: CHAT(), text: body, disable_web_page_preview: true }),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined
    });
    return !!res && res.ok;
  } catch {
    return false;
  }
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
  streamStarted,
  streamEnded
};
