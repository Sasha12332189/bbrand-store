// Генератор статического сайта: content/products/*.json → dist/
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, IMAGES_DIR, loadConfig, loadProducts } from './lib.mjs';

const DIST = path.join(ROOT, 'dist');
const config = loadConfig();
const SITE_URL = (process.env.SITE_URL || config.siteUrl || 'http://localhost:8080/').replace(/\/?$/, '/');
const BASE = new URL(SITE_URL).pathname; // "/" или "/repo/"
const rel = (p = '') => BASE + p;
const abs = (p = '') => SITE_URL + p;
const YEAR = new Date().getFullYear();
const VERSION = Date.now().toString(36);

// Заказы с сайта: отдельный бот, который только отправляет тебе сообщения
const ORDER_TOKEN = process.env.ORDER_BOT_TOKEN || '';
const ORDER_CHAT = process.env.ORDER_CHAT_ID || (process.env.TELEGRAM_ADMIN_IDS || '').split(/[\s,]+/).filter(Boolean)[0] || '';

const all = loadProducts();
const real = all.filter((p) => !p.demo);
// Демо-товары видны только пока нет ни одного настоящего
const products = (real.length ? real : all).sort((a, b) => Number(!!a.sold) - Number(!!b.sold));
const catById = Object.fromEntries(config.categories.map((c) => [c.id, c]));
const usedCats = config.categories.filter((c) => products.some((p) => p.category === c.id));

// ---------- helpers ----------
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `${new Intl.NumberFormat('uk-UA').format(n)} ${config.currencySymbol}`;
const short = (s, n = 155) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; };
const paragraphs = (s) => String(s || '').split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
const imgRel = (p, f) => rel(`img/${p.slug}/${f}`);
const imgAbs = (p, f) => abs(`img/${p.slug}/${f}`);
const productPath = (p) => `p/${p.slug}/`;
const discount = (p) => (p.oldPrice && p.price && p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0);

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

function parseSizes(s) {
  if (!s) return [];
  const range = s.match(/^(\d{2}(?:[.,]5)?)\s*[-–—]\s*(\d{2}(?:[.,]5)?)$/);
  if (range) {
    const [a, b] = [parseFloat(range[1].replace(',', '.')), parseFloat(range[2].replace(',', '.'))];
    if (b > a && b - a <= 15) return Array.from({ length: Math.floor(b - a) + 1 }, (_, i) => String(a + i));
  }
  return s.split(/[,;/|]+|\s+/).map((x) => x.trim()).filter(Boolean);
}

const contacts = config.contacts || {};
const tgLink = contacts.telegram ? `https://t.me/${contacts.telegram.replace(/^@/, '')}` : '';
const igLink = contacts.instagram ? `https://instagram.com/${contacts.instagram.replace(/^@/, '')}` : '';
const igDirect = contacts.instagram ? `https://ig.me/m/${contacts.instagram.replace(/^@/, '')}` : '';
const phoneLink = contacts.phone ? `tel:${contacts.phone.replace(/[^\d+]/g, '')}` : '';

// ---------- layout ----------
function cartDrawer() {
  return `<div class="drawer" data-drawer hidden>
  <div class="drawer-bg" data-close></div>
  <aside class="drawer-panel" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
    <header class="drawer-head">
      <h2 id="drawer-title" data-drawer-title>Кошик</h2>
      <button type="button" class="x" data-close aria-label="Закрити">✕</button>
    </header>

    <section class="drawer-step" data-step="cart">
      <ul class="cart-items" data-cart-items></ul>
      <div class="cart-empty" data-cart-empty>
        <p>Ваш кошик порожній</p>
        <a class="btn btn-outline" href="${rel()}#catalog" data-close>До каталогу</a>
      </div>
      <footer class="drawer-foot" data-cart-foot>
        <div class="row"><span>Разом</span><b data-cart-total></b></div>
        <p class="note">Доставка — за тарифами Нової Пошти</p>
        <button type="button" class="btn btn-dark btn-block" data-checkout>Оформити замовлення</button>
      </footer>
    </section>

    <form class="drawer-step order-form" data-step="form" hidden novalidate>
      <div class="order-summary" data-order-summary></div>
      <label class="field"><span>Ім'я та прізвище</span><input name="name" autocomplete="name" required></label>
      <label class="field"><span>Телефон</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+380" required></label>
      <label class="field"><span>Місто</span><input name="city" autocomplete="address-level2" required></label>
      <label class="field"><span>Відділення або поштомат Нової Пошти</span><input name="branch" placeholder="№ відділення" required></label>
      <fieldset class="field">
        <span>Оплата</span>
        <label class="radio"><input type="radio" name="payment" value="Накладений платіж" checked> Оплата при отриманні</label>
        <label class="radio"><input type="radio" name="payment" value="Переказ на карту"> Переказ на карту</label>
      </fieldset>
      <fieldset class="field">
        <span>Як з вами зв'язатися</span>
        <div class="seg">
          <label><input type="radio" name="contact" value="Telegram" checked><i>Telegram</i></label>
          <label><input type="radio" name="contact" value="Viber"><i>Viber</i></label>
          <label><input type="radio" name="contact" value="Дзвінок"><i>Дзвінок</i></label>
        </div>
      </fieldset>
      <label class="field"><span>Коментар (необов'язково)</span><textarea name="comment" rows="2"></textarea></label>
      <input name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
      <p class="form-error" data-form-error hidden></p>
      <button type="submit" class="btn btn-dark btn-block" data-submit>Підтвердити замовлення</button>
      <button type="button" class="btn-text" data-back>← Назад до кошика</button>
    </form>

    <section class="drawer-step done" data-step="done" hidden>
      <div class="done-mark">✓</div>
      <h3>Дякуємо за замовлення</h3>
      <p data-done-text>Ми зв'яжемося з вами найближчим часом, щоб підтвердити наявність і деталі доставки.</p>
      <div class="manual" data-manual hidden>
        <p>Надішліть, будь ласка, це замовлення нам — так ми точно його не пропустимо:</p>
        <pre data-manual-text></pre>
        <button type="button" class="btn btn-dark btn-block" data-copy>Скопіювати замовлення</button>
        ${igDirect ? `<a class="btn btn-outline btn-block" href="${igDirect}" target="_blank" rel="noopener">Надіслати в Instagram</a>` : ''}
        ${tgLink ? `<a class="btn btn-outline btn-block" href="${tgLink}" target="_blank" rel="noopener">Надіслати в Telegram</a>` : ''}
      </div>
      <button type="button" class="btn btn-outline btn-block" data-close>Продовжити покупки</button>
    </section>
  </aside>
</div>`;
}

function layout({ title, description, pathName, image, jsonLd = [], body, noindex = false }) {
  const url = abs(pathName);
  const nav = usedCats.map((c) => `<a href="${rel(`c/${c.id}/`)}">${esc(c.name)}</a>`).join('');
  const orderCfg = ORDER_TOKEN && ORDER_CHAT
    ? `<script>window.SHOP_ORDER=${JSON.stringify({ t: Buffer.from(ORDER_TOKEN).toString('base64'), c: ORDER_CHAT })}</script>` : '';
  return `<!doctype html>
<html lang="${config.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
${noindex ? '<meta name="robots" content="noindex">' : ''}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(config.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
${image ? `<meta property="og:image" content="${image}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f6f3ed">
<link rel="icon" href="${rel('assets/favicon.svg')}" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${rel('assets/styles.css')}?v=${VERSION}">
${jsonLd.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body>
<header class="header">
  <div class="wrap header-in">
    <nav class="nav">${nav}</nav>
    <a class="logo" href="${rel()}" aria-label="${esc(config.name)} — головна">${esc(config.name)}</a>
    <div class="header-right">
      ${igLink ? `<a class="hide-sm" href="${igLink}" target="_blank" rel="noopener">Instagram</a>` : ''}
      <button type="button" class="cart-btn" data-cart-open>Кошик <span data-cart-count>0</span></button>
    </div>
  </div>
</header>
<main>
${body}
</main>
<footer class="footer">
  <div class="wrap footer-in">
    <div>
      <div class="logo">${esc(config.name)}</div>
      <p class="muted">${esc(config.description)}</p>
    </div>
    <div>
      <h4>Каталог</h4>
      ${usedCats.map((c) => `<a href="${rel(`c/${c.id}/`)}">${esc(c.title)}</a>`).join('')}
    </div>
    <div>
      <h4>Контакти</h4>
      ${igLink ? `<a href="${igLink}" target="_blank" rel="noopener">Instagram @${esc(contacts.instagram)}</a>` : ''}
      ${tgLink ? `<a href="${tgLink}" target="_blank" rel="noopener">Telegram @${esc(contacts.telegram.replace(/^@/, ''))}</a>` : ''}
      ${phoneLink ? `<a href="${phoneLink}">${esc(contacts.phone)}</a>` : ''}
      ${contacts.olxProfile ? `<a href="${esc(contacts.olxProfile)}" target="_blank" rel="noopener">Ми на OLX</a>` : ''}
    </div>
  </div>
  <div class="wrap copy">© ${YEAR} ${esc(config.name)} · ${esc(config.tagline)}</div>
</footer>
${cartDrawer()}
${orderCfg}
<script>window.SHOP={currency:${JSON.stringify(config.currencySymbol)},site:${JSON.stringify(SITE_URL)}}</script>
<script src="${rel('assets/app.js')}?v=${VERSION}" defer></script>
</body>
</html>`;
}

// ---------- components ----------
function card(p) {
  const cat = catById[p.category];
  const d = discount(p);
  const [img, img2] = p.images || [];
  return `<a class="card${p.sold ? ' is-sold' : ''}" href="${rel(productPath(p))}" data-search="${esc(`${p.title} ${cat?.name || ''} ${p.sizes || ''} ${p.description || ''}`.toLowerCase())}">
  <div class="card-img">
    ${img ? `<img src="${imgRel(p, img)}" alt="${esc(p.title)}" loading="lazy" decoding="async">` : ''}
    ${img2 ? `<img class="alt" src="${imgRel(p, img2)}" alt="" loading="lazy" decoding="async">` : ''}
    ${p.sold ? '<span class="tag">Продано</span>' : d ? `<span class="tag tag-sale">−${d}%</span>` : ''}
  </div>
  <div class="card-body">
    <h3 class="card-title">${esc(p.title)}</h3>
    <div class="price">${p.price ? money(p.price) : 'Ціна за запитом'}${d ? ` <s>${money(p.oldPrice)}</s>` : ''}</div>
  </div>
</a>`;
}

function catalog(list, activeId) {
  const tabs = [
    `<a class="tab${!activeId ? ' is-active' : ''}" href="${rel()}#catalog">Усі</a>`,
    ...usedCats.map((c) => `<a class="tab${activeId === c.id ? ' is-active' : ''}" href="${rel(`c/${c.id}/`)}">${esc(c.name)}</a>`),
  ].join('');
  return `<div class="toolbar">
    <nav class="tabs">${tabs}</nav>
    <label class="search"><input type="search" placeholder="Пошук" data-search-input aria-label="Пошук товарів"></label>
  </div>
  ${list.length ? `<div class="grid" data-grid>${list.map(card).join('')}</div>
  <p class="empty" data-empty hidden>Нічого не знайдено. Напишіть нам — підберемо під ваш запит.</p>`
    : `<div class="empty-state"><h3>Скоро тут з'являться товари</h3><p class="muted">Слідкуйте за новинками${igLink ? ` в <a href="${igLink}">Instagram</a>` : ''}.</p></div>`}`;
}

const features = () => `<section class="features wrap">
  <div><b>Реальні фото</b><span>Кожна річ сфотографована перед відправкою</span></div>
  <div><b>Оплата при отриманні</b><span>Огляд і примірка на відділенні</span></div>
  <div><b>Нова Пошта</b><span>Відправка по Україні за 1–3 дні</span></div>
  <div><b>Обмін 14 днів</b><span>Якщо розмір не підійшов</span></div>
</section>`;

const orgLd = () => ({
  '@context': 'https://schema.org', '@type': 'Organization', name: config.name, url: abs(),
  logo: abs('assets/favicon.svg'),
  sameAs: [igLink, tgLink, contacts.olxProfile].filter(Boolean),
});

// ---------- pages ----------
function homePage() {
  const heroP = products.filter((p) => p.images?.length && !p.sold);
  const [h1p, h2p] = heroP;
  const body = `
<section class="hero wrap">
  <div class="hero-text">
    <p class="label">${esc(config.heroLabel || config.tagline)}</p>
    <h1>${esc(config.heroTitle || config.name)}</h1>
    <p class="lead">${esc(config.heroText || config.description)}</p>
    <a class="btn btn-dark" href="#catalog">Переглянути каталог</a>
  </div>
  <div class="hero-media">
    ${h1p ? `<a class="hero-main" href="${rel(productPath(h1p))}"><img src="${imgRel(h1p, h1p.images[0])}" alt="${esc(h1p.title)}" fetchpriority="high"><span>${esc(h1p.title)}${h1p.price ? ` — ${money(h1p.price)}` : ''}</span></a>` : '<div class="hero-main hero-empty"></div>'}
    ${h2p ? `<a class="hero-side" href="${rel(productPath(h2p))}"><img src="${imgRel(h2p, h2p.images[0])}" alt="${esc(h2p.title)}" loading="lazy"></a>` : ''}
  </div>
</section>
${features()}
<section class="wrap section" id="catalog">
  <div class="section-head"><h2>Каталог</h2><span class="muted">${products.length} ${plural(products.length, 'позиція', 'позиції', 'позицій')}</span></div>
  ${catalog(products)}
</section>
${howTo()}`;
  return layout({
    title: `${config.name} — ${config.tagline} | купити в Україні`,
    description: config.description,
    pathName: '',
    image: h1p ? imgAbs(h1p, h1p.images[0]) : '',
    jsonLd: [orgLd(), { '@context': 'https://schema.org', '@type': 'WebSite', name: config.name, url: abs() }],
    body,
  });
}

function howTo() {
  return `<section class="wrap section how">
  <div class="section-head"><h2>Як замовити</h2></div>
  <ol class="steps">
    <li><span>I</span><h3>Оберіть річ</h3><p>Виберіть розмір і додайте товар у кошик.</p></li>
    <li><span>II</span><h3>Оформіть замовлення</h3><p>Вкажіть місто та відділення Нової Пошти — без реєстрації й передоплати.</p></li>
    <li><span>III</span><h3>Отримайте</h3><p>Ми підтвердимо замовлення й відправимо його протягом 1–3 днів. Оплата — після огляду.</p></li>
  </ol>
</section>`;
}

function categoryPage(c) {
  const list = products.filter((p) => p.category === c.id);
  const min = Math.min(...list.map((p) => p.price).filter(Boolean));
  const description = `${c.title} — купити в інтернет-магазині ${config.name}. ${list.length} ${plural(list.length, 'модель', 'моделі', 'моделей')}${Number.isFinite(min) ? ` від ${money(min)}` : ''}. Реальні фото, доставка Новою Поштою, оплата при отриманні.`;
  const body = `
<section class="wrap page-head">
  <nav class="crumbs"><a href="${rel()}">Головна</a><span>/</span>${esc(c.name)}</nav>
  <h1>${esc(c.title)}</h1>
  <p class="muted">${esc(description)}</p>
</section>
<section class="wrap section section-tight">${catalog(list, c.id)}</section>
${howTo()}`;
  return layout({
    title: `${c.title} — купити в Україні | ${config.name}`,
    description, pathName: `c/${c.id}/`,
    image: list[0]?.images?.[0] ? imgAbs(list[0], list[0].images[0]) : '',
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Головна', item: abs() },
        { '@type': 'ListItem', position: 2, name: c.name, item: abs(`c/${c.id}/`) }] },
      { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: list.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(productPath(p)) })) },
    ],
    body,
  });
}

function productPage(p) {
  const c = catById[p.category] || config.categories.at(-1);
  const d = discount(p);
  const sizes = parseSizes(p.sizes);
  const imgs = p.images || [];
  const related = products.filter((x) => x.slug !== p.slug && x.category === p.category && !x.sold).slice(0, 4);
  const metaDescription = short(`${p.title}${p.price ? ` — ${money(p.price)}` : ''}. ${p.description || ''} ${config.delivery?.[0] || ''}`);
  const cartData = { slug: p.slug, title: p.title, price: p.price || 0, img: imgs[0] ? imgRel(p, imgs[0]) : '', url: abs(productPath(p)) };
  const body = `
<section class="wrap pdp">
  <div class="gallery">
    <div class="gallery-track" data-track>
      ${imgs.map((f, i) => `<figure><img src="${imgRel(p, f)}" alt="${esc(p.title)}${imgs.length > 1 ? ` — фото ${i + 1}` : ''}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async"></figure>`).join('')}
    </div>
    ${imgs.length > 1 ? `<div class="thumbs" data-thumbs>${imgs.map((f, i) => `<button type="button" class="${i ? '' : 'is-active'}" aria-label="Фото ${i + 1}"><img src="${imgRel(p, f)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
  </div>
  <div class="info">
    <nav class="crumbs"><a href="${rel()}">Головна</a><span>/</span><a href="${rel(`c/${c.id}/`)}">${esc(c.name)}</a></nav>
    <h1>${esc(p.title)}</h1>
    <div class="pdp-price">${p.price ? money(p.price) : 'Ціна за запитом'}${d ? ` <s>${money(p.oldPrice)}</s> <em>−${d}%</em>` : ''}</div>
    ${p.sold ? '<p class="stock out">Немає в наявності</p>' : ''}
    ${sizes.length ? `<fieldset class="sizes" data-sizes>
      <legend>Розмір</legend>
      <div>${sizes.map((s) => `<label><input type="radio" name="size" value="${esc(s)}"${sizes.length === 1 ? ' checked' : ''}${p.sold ? ' disabled' : ''}><span>${esc(s)}</span></label>`).join('')}</div>
      <p class="size-error" data-size-error hidden>Оберіть розмір</p>
    </fieldset>` : ''}
    <div class="buy">
      ${p.sold
        ? `${igDirect ? `<a class="btn btn-dark btn-block" href="${igDirect}" target="_blank" rel="noopener">Підібрати схожу модель</a>` : ''}`
        : `<button type="button" class="btn btn-dark btn-block" data-add='${esc(JSON.stringify(cartData))}'>Додати в кошик</button>
      <button type="button" class="btn btn-outline btn-block" data-buy-now>Купити в один клік</button>`}
      <p class="ask">Є питання? ${[igDirect && `<a href="${igDirect}" target="_blank" rel="noopener">Instagram</a>`, tgLink && `<a href="${tgLink}" target="_blank" rel="noopener">Telegram</a>`, phoneLink && `<a href="${phoneLink}">${esc(contacts.phone)}</a>`, p.olx && `<a href="${esc(p.olx)}" target="_blank" rel="noopener nofollow">OLX</a>`].filter(Boolean).join(' · ')}</p>
    </div>
    <div class="details">
      ${p.description ? `<details open><summary>Опис</summary><div>${paragraphs(p.description)}</div></details>` : ''}
      <details><summary>Доставка та оплата</summary><div><ul>${(config.delivery || []).map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div></details>
      ${config.returns ? `<details><summary>Обмін і повернення</summary><div><p>${esc(config.returns)}</p></div></details>` : ''}
    </div>
  </div>
</section>
${related.length ? `<section class="wrap section"><div class="section-head"><h2>Вам може сподобатися</h2><a class="more" href="${rel(`c/${c.id}/`)}">Усі товари →</a></div><div class="grid">${related.map(card).join('')}</div></section>` : ''}`;

  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.title, sku: p.slug,
    image: imgs.map((f) => imgAbs(p, f)), description: p.description || metaDescription, category: c.title,
    url: abs(productPath(p)),
  };
  if (p.price) {
    ld.offers = {
      '@type': 'Offer', url: abs(productPath(p)), priceCurrency: config.currency, price: String(p.price),
      availability: p.sold ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', name: config.name },
    };
  }
  return layout({
    title: `${p.title}${p.price ? ` — ${money(p.price)}` : ''} | купити ${config.name}`,
    description: metaDescription, pathName: productPath(p),
    image: imgs[0] ? imgAbs(p, imgs[0]) : '',
    jsonLd: [ld, { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Головна', item: abs() },
      { '@type': 'ListItem', position: 2, name: c.name, item: abs(`c/${c.id}/`) },
      { '@type': 'ListItem', position: 3, name: p.title, item: abs(productPath(p)) }] }],
    body,
  });
}

function notFoundPage() {
  return layout({
    title: `Сторінку не знайдено | ${config.name}`, description: config.description, pathName: '404.html', noindex: true,
    body: `<section class="wrap page-head notfound"><h1>404</h1><p class="muted">Такої сторінки немає — можливо, товар вже продано.</p><a class="btn btn-dark" href="${rel()}">До каталогу</a></section>`,
  });
}

// ---------- SEO files ----------
const xml = (s = '') => esc(s);
function sitemap() {
  const urls = [
    `<url><loc>${abs()}</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`,
    ...usedCats.map((c) => `<url><loc>${abs(`c/${c.id}/`)}</loc><changefreq>daily</changefreq><priority>0.8</priority></url>`),
    ...products.map((p) => `<url><loc>${abs(productPath(p))}</loc>${p.updatedAt || p.createdAt ? `<lastmod>${(p.updatedAt || p.createdAt).slice(0, 10)}</lastmod>` : ''}<priority>${p.sold ? '0.3' : '0.7'}</priority>${(p.images || []).map((f) => `<image:image><image:loc>${imgAbs(p, f)}</image:loc></image:image>`).join('')}</url>`),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>\n`;
}

// Фид для Google Merchant Center (бесплатные товарные объявления в Google Покупках)
function merchantFeed() {
  const items = products.filter((p) => p.price && p.images?.length).map((p) => `<item>
<g:id>${xml(p.slug)}</g:id>
<g:title>${xml(p.title.slice(0, 150))}</g:title>
<g:description>${xml((p.description || p.title).slice(0, 4900))}</g:description>
<g:link>${abs(productPath(p))}</g:link>
<g:image_link>${imgAbs(p, p.images[0])}</g:image_link>
${p.images.slice(1, 10).map((f) => `<g:additional_image_link>${imgAbs(p, f)}</g:additional_image_link>`).join('\n')}
<g:availability>${p.sold ? 'out_of_stock' : 'in_stock'}</g:availability>
<g:price>${discount(p) ? p.oldPrice : p.price}.00 ${config.currency}</g:price>
${discount(p) ? `<g:sale_price>${p.price}.00 ${config.currency}</g:sale_price>` : ''}
<g:condition>new</g:condition>
<g:identifier_exists>no</g:identifier_exists>
<g:product_type>${xml(catById[p.category]?.title || '')}</g:product_type>
</item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n<channel>\n<title>${xml(config.name)}</title>\n<link>${abs()}</link>\n<description>${xml(config.description)}</description>\n${items}\n</channel>\n</rss>\n`;
}

// ---------- write ----------
function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const a = path.join(src, e.name), b = path.join(dest, e.name);
    if (e.isDirectory()) copyDir(a, b); else fs.copyFileSync(a, b);
  }
}
function write(rp, content) {
  const f = path.join(DIST, rp);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
}

fs.rmSync(DIST, { recursive: true, force: true });
copyDir(path.join(ROOT, 'src'), path.join(DIST, 'assets'));
for (const p of products) {
  const dir = path.join(IMAGES_DIR, p.slug);
  if (fs.existsSync(dir)) copyDir(dir, path.join(DIST, 'img', p.slug));
}
write('index.html', homePage());
for (const c of usedCats) write(`c/${c.id}/index.html`, categoryPage(c));
for (const p of products) write(`${productPath(p)}index.html`, productPage(p));
write('404.html', notFoundPage());
write('sitemap.xml', sitemap());
write('feed.xml', merchantFeed());
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${abs('sitemap.xml')}\n`);
write('.nojekyll', '');
if (config.domain) write('CNAME', config.domain + '\n');
// public/ копируется в корень сайта как есть (например, файл подтверждения Google Search Console)
if (fs.existsSync(path.join(ROOT, 'public'))) copyDir(path.join(ROOT, 'public'), DIST);

console.log(`Built ${products.length} products → dist/ (${SITE_URL})${ORDER_TOKEN && ORDER_CHAT ? ' · заказы в Telegram включены' : ' · заказы: ручной режим'}`);
