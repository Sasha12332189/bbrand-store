// Забирает новые сообщения Telegram-бота и превращает их в товары.
// Запускается в GitHub Actions каждые ~5 минут. Ответы бота отправляются после публикации (bot-notify.mjs).
import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT, IMAGES_DIR, CONFIG_PATH, readJson, writeJson, loadConfig, loadProducts, saveProduct, deleteProduct,
  parseCaption, slugify, uniqueSlug,
} from './lib.mjs';

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const ADMINS = (process.env.TELEGRAM_ADMIN_IDS || '').split(/[\s,]+/).filter(Boolean);
const STATE_PATH = path.join(ROOT, 'content', 'bot-state.json');
const API = `https://api.telegram.org/bot${TOKEN}`;
const GROUP_WAIT_SEC = 45; // ждём, пока альбом догрузится целиком

const outbox = [];
let changed = false;

function setOutput(name, value) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}

async function tg(method, params = {}) {
  const res = await fetch(`${API}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`${method}: ${data.description}`);
  return data.result;
}

const reply = (msg, text) => outbox.push({ chat_id: msg.chat.id, reply_to: msg.message_id, text });

async function downloadFile(fileId, destDir, index) {
  const file = await tg('getFile', { file_id: fileId });
  const ext = (path.extname(file.file_path) || '.jpg').toLowerCase();
  const res = await fetch(`https://api.telegram.org/file/bot${TOKEN}/${file.file_path}`);
  if (!res.ok) throw new Error(`download ${res.status}`);
  const name = `${index}${ext}`;
  fs.mkdirSync(destDir, { recursive: true });
  fs.writeFileSync(path.join(destDir, name), Buffer.from(await res.arrayBuffer()));
  return name;
}

const fileIdOf = (m) =>
  m.photo?.at(-1)?.file_id || (m.document?.mime_type?.startsWith('image/') ? m.document.file_id : null);

const HELP = `Як додати товар:
надішли 1–10 фото одним альбомом і підпиши перше фото:

Nike Air Force 1 White
Ціна: 2500
Стара ціна: 3200
Розміри: 40-45
Категорія: Взуття
https://www.olx.ua/... (необов'язково)
Опис товару будь-якого розміру…

Перший рядок — назва. Ціна, розміри й категорія — не обов'язкові (категорію визначу сам). Можна писати й російською.

Команди:
/list — останні товари
/sold slug — позначити «продано» (/unsold slug — повернути)
/price slug 1999 — змінити ціну
/delete slug — видалити товар

Сайт оновлюється приблизно за 5–10 хвилин після повідомлення.`;

function handleCommand(msg, products) {
  const [cmdRaw, ...args] = msg.text.trim().split(/\s+/);
  const cmd = cmdRaw.toLowerCase().replace(/@.*$/, '');
  const find = (s) => products.find((p) => p.slug === s);
  const slug = (args[0] || '').toLowerCase();

  if (cmd === '/start' || cmd === '/help') return reply(msg, HELP);
  if (cmd === '/list') {
    const list = products.filter((p) => !p.demo).slice(0, 40);
    return reply(msg, list.length
      ? list.map((p) => `${p.sold ? '❌' : '✅'} ${p.slug} — ${p.price ?? '?'} грн`).join('\n')
      : 'Товарів ще немає. Надішли фото з описом.');
  }
  const p = find(slug);
  if (['/sold', '/unsold', '/delete', '/price'].includes(cmd) && !p) {
    return reply(msg, `Не знайшов товар «${slug}». Подивись точну назву через /list`);
  }
  const now = new Date().toISOString();
  if (cmd === '/sold' || cmd === '/unsold') {
    p.sold = cmd === '/sold'; p.updatedAt = now; saveProduct(p); changed = true;
    return reply(msg, `${p.sold ? '❌ Позначено як продано' : '✅ Знову в наявності'}: ${p.title}\n{SITE}p/${p.slug}/`);
  }
  if (cmd === '/price') {
    const price = Number(String(args[1] || '').replace(/\D/g, ''));
    if (!price) return reply(msg, 'Формат: /price slug 1999');
    if (p.price && price < p.price && !p.oldPrice) p.oldPrice = p.price;
    if (p.oldPrice && price >= p.oldPrice) p.oldPrice = null;
    p.price = price; p.updatedAt = now; saveProduct(p); changed = true;
    return reply(msg, `💰 Нова ціна ${price} грн: ${p.title}\n{SITE}p/${p.slug}/`);
  }
  if (cmd === '/delete') {
    deleteProduct(p.slug); changed = true;
    return reply(msg, `🗑 Видалено: ${p.title}`);
  }
  return reply(msg, `Невідома команда. ${HELP}`);
}

async function handleProduct(msgs, products, config) {
  const first = msgs[0];
  const caption = msgs.map((m) => m.caption || '').find(Boolean) || '';
  if (!caption.trim()) return reply(first, 'Додай підпис до фото: перший рядок — назва, далі ціна та опис. /help');
  const data = parseCaption(caption, config);
  if (!data.title) return reply(first, 'Не бачу назви товару — напиши її першим рядком. /help');

  const taken = new Set(products.map((p) => p.slug));
  const slug = uniqueSlug(slugify(data.title), taken);
  const dir = path.join(IMAGES_DIR, slug);
  const images = [];
  try {
    for (const m of msgs) {
      const id = fileIdOf(m);
      if (id) images.push(await downloadFile(id, dir, images.length + 1));
    }
  } catch (e) {
    fs.rmSync(dir, { recursive: true, force: true });
    return reply(first, `⚠️ Не вдалося завантажити фото (${e.message}). Спробуй ще раз.`);
  }
  const now = new Date().toISOString();
  const product = { slug, ...data, images, sold: false, createdAt: now, updatedAt: now, source: { chat: first.chat.id, message: first.message_id } };
  saveProduct(product);
  products.unshift(product);
  changed = true;

  // Telegram для кнопки «Замовити», если ещё не указан
  if (!config.contacts.telegram && first.from?.username) {
    config.contacts.telegram = first.from.username;
    writeJson(CONFIG_PATH, config);
  }
  const cat = config.categories.find((c) => c.id === product.category)?.name;
  reply(first, `✅ Додано на сайт: ${product.title}
Ціна: ${product.price ? product.price + ' грн' : 'не вказана'} · ${cat} · фото: ${images.length}
{SITE}p/${slug}/

Керування: /sold ${slug} · /price ${slug} 1999 · /delete ${slug}`);
}

async function main() {
  if (!TOKEN) { console.log('TELEGRAM_BOT_TOKEN не задан — пропускаю бота'); setOutput('changed', 'false'); return; }
  const state = readJson(STATE_PATH, { lastUpdateId: 0 });
  const updates = await tg('getUpdates', { offset: state.lastUpdateId + 1, timeout: 0, allowed_updates: ['message'] });
  const now = Math.floor(Date.now() / 1000);

  // Не трогаем альбомы, которые ещё могут догружаться, и всё что после них
  const fresh = new Set(updates.filter((u) => u.message?.media_group_id && now - u.message.date < GROUP_WAIT_SEC).map((u) => u.message.media_group_id));
  let cut = updates.findIndex((u) => fresh.has(u.message?.media_group_id));
  if (cut === -1) cut = updates.length;
  const ready = updates.slice(0, cut);
  console.log(`updates: ${updates.length}, processing: ${ready.length}`);
  if (!ready.length) { setOutput('changed', 'false'); return; }

  // Склеиваем альбомы в один пост
  const posts = [];
  const groups = new Map();
  for (const u of ready) {
    const m = u.message;
    if (!m) continue;
    if (m.media_group_id) {
      if (!groups.has(m.media_group_id)) { groups.set(m.media_group_id, []); posts.push(groups.get(m.media_group_id)); }
      groups.get(m.media_group_id).push(m);
    } else posts.push([m]);
  }

  const config = loadConfig();
  const products = loadProducts();
  for (const msgs of posts) {
    const m = msgs[0];
    const userId = String(m.from?.id);
    if (!ADMINS.length) {
      reply(m, `👋 Твій Telegram ID: ${userId}\nДодай його в GitHub → Settings → Secrets → Actions як TELEGRAM_ADMIN_IDS, щоб я приймав від тебе товари.`);
      continue;
    }
    if (!ADMINS.includes(userId)) { reply(m, 'Це приватний бот магазину 🙂'); continue; }
    try {
      if (m.text?.startsWith('/')) handleCommand(m, products);
      else if (msgs.some(fileIdOf)) await handleProduct(msgs, products, config);
      else reply(m, HELP);
    } catch (e) {
      console.error(e);
      reply(m, `⚠️ Помилка: ${e.message}`);
    }
  }

  state.lastUpdateId = ready.at(-1).update_id;
  writeJson(STATE_PATH, state);
  setOutput('changed', 'true'); // состояние бота изменилось — нужно закоммитить
  setOutput('products_changed', String(changed));
  setOutput('outbox', Buffer.from(JSON.stringify(outbox)).toString('base64'));
}

main().catch((e) => { console.error(e); process.exit(1); });
