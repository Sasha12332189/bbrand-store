import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PRODUCTS_DIR = path.join(ROOT, 'content', 'products');
export const IMAGES_DIR = path.join(ROOT, 'content', 'images');
export const CONFIG_PATH = path.join(ROOT, 'site.config.json');

export function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

export const loadConfig = () => readJson(CONFIG_PATH, {});

export function loadProducts() {
  if (!fs.existsSync(PRODUCTS_DIR)) return [];
  return fs.readdirSync(PRODUCTS_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => readJson(path.join(PRODUCTS_DIR, f), null))
    .filter(Boolean)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export const saveProduct = (p) => writeJson(path.join(PRODUCTS_DIR, `${p.slug}.json`), p);

export function deleteProduct(slug) {
  fs.rmSync(path.join(PRODUCTS_DIR, `${slug}.json`), { force: true });
  fs.rmSync(path.join(IMAGES_DIR, slug), { recursive: true, force: true });
}

const TR = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ye', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'yi', й: 'i',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch',
  ш: 'sh', щ: 'shch', ь: '', ю: 'yu', я: 'ya', ё: 'yo', ы: 'y', э: 'e', ъ: '',
};

export function slugify(text) {
  const s = String(text).toLowerCase().split('').map((c) => (c in TR ? TR[c] : c)).join('')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
  return s || 'tovar';
}

export function uniqueSlug(base, taken) {
  let slug = base;
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
  return slug;
}

const num = (s) => {
  const n = Number(String(s).replace(/[\s ]/g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

export function detectCategory(text, config) {
  const t = text.toLowerCase();
  for (const c of config.categories) {
    if (c.keywords?.some((k) => t.includes(k))) return c.id;
  }
  return config.categories.at(-1).id;
}

function matchCategoryName(value, config) {
  const v = value.trim().toLowerCase();
  return config.categories.find((c) =>
    c.id === v || c.name.toLowerCase() === v || v.startsWith(c.name.toLowerCase().slice(0, 4)) ||
    c.keywords?.some((k) => v.includes(k)))?.id;
}

/**
 * Разбирает подпись к фото из Telegram.
 * Первая строка — название. Остальное — поля «Ціна:», «Розміри:», «Категорія:», ссылка OLX и описание.
 */
export function parseCaption(caption, config) {
  const lines = String(caption || '').split('\n').map((l) => l.trim());
  const product = { title: '', price: null, oldPrice: null, sizes: '', category: null, olx: '', description: '' };
  const rest = [];
  for (const line of lines) {
    let m;
    if (!line) { rest.push(''); continue; }
    if ((m = line.match(/https?:\/\/(?:www\.|m\.)?olx\.[^\s]+/i))) { product.olx = m[0]; continue; }
    if ((m = line.match(/^(?:стара ціна|старая цена|було|было|без знижки|без скидки)\s*[:\-–]?\s*([\d\s.,]+)/i))) { product.oldPrice = num(m[1]); continue; }
    if ((m = line.match(/^(?:ціна|цiна|цена|price|вартість|стоимость)\s*[:\-–]?\s*([\d\s.,]+)/i))) { product.price = num(m[1]); continue; }
    if ((m = line.match(/^(?:розміри|розмір|размеры|размер|розміра|sizes?)\s*[:\-–]?\s*(.+)$/i))) { product.sizes = m[1].trim(); continue; }
    if ((m = line.match(/^(?:категорія|категория|category)\s*[:\-–]?\s*(.+)$/i))) { product.category = matchCategoryName(m[1], config); continue; }
    if (product.price == null && (m = line.match(/^([\d\s.,]+)\s*(?:грн|₴|uah|гривен|гривень)\.?$/i))) { product.price = num(m[1]); continue; }
    if (!product.title) { product.title = line.replace(/^[#*_]+|[*_]+$/g, '').trim(); continue; }
    rest.push(line);
  }
  if (product.price == null) {
    // «… 2500 грн …» где-то в описании
    const all = rest.join('\n');
    const m = all.match(/([\d][\d\s]{1,8})\s*(?:грн|₴|uah)/i);
    if (m) product.price = num(m[1]);
  }
  product.description = rest.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!product.category) product.category = detectCategory(`${product.title}\n${product.description}`, config);
  return product;
}
