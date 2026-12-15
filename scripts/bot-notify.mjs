// Отправляет ответы бота после того, как сайт опубликован.
const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const SITE = (process.env.SITE_URL || '').replace(/\/?$/, '/');
const raw = process.env.OUTBOX || '';
if (!TOKEN || !raw) process.exit(0);

const outbox = JSON.parse(Buffer.from(raw, 'base64').toString('utf8'));
for (const m of outbox) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      chat_id: m.chat_id,
      text: m.text.replaceAll('{SITE}', SITE),
      reply_parameters: m.reply_to ? { message_id: m.reply_to, allow_sending_without_reply: true } : undefined,
      link_preview_options: { is_disabled: true },
    }),
  });
  if (!res.ok) console.error('sendMessage failed', res.status, await res.text());
}
console.log(`sent ${outbox.length} message(s)`);
