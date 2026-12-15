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

const all = loadProducts();
const real = all.filter((p) => !p.demo);
// Демо-товары видны только пока нет ни одного настоящего
const products = (real.length ? real : all).sort((a, b) => Number(!!a.sold) - Number(!!b.sold));
const catById = Object.fromEntries(config.categories.map((c) => [c.id, c]));

// ---------- helpers ----------
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `${new Intl.NumberFormat('uk-UA').format(n)} ${config.currencySymbol}`;
const short = (s, n = 155) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; };
const paragraphs = (s) => String(s || '').split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
const imgRel = (p, f) => rel(`img/${p.slug}/${f}`);
const imgAbs = (p, f) => abs(`img/${p.slug}/${f}`);
const productPath = (p) => `p/${p.slug}/`;
const discount = (p) => (p.oldPrice && p.price && p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0);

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

const ICON = {
  tg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21.9 4.3 18.7 19.4c-.2 1-.9 1.3-1.7.8l-4.8-3.5-2.3 2.2c-.3.3-.5.5-1 .5l.3-4.9 8.9-8c.4-.3-.1-.5-.6-.2L6.4 13.2 1.7 11.7c-1-.3-1-1 .2-1.5l18.6-7.2c.9-.3 1.6.2 1.4 1.3Z"/></svg>',
  ig: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 7.2A4.8 4.8 0 1 0 12 16.8 4.8 4.8 0 0 0 12 7.2Zm0 7.9a3.1 3.1 0 1 1 0-6.2 3.1 3.1 0 0 1 0 6.2Zm6.1-8.1a1.1 1.1 0 1 1-2.2 0 1.1 1.1 0 0 1 2.2 0ZM21.3 8c-.1-1.6-.4-3-1.6-4.2C18.6 2.7 17.2 2.3 15.6 2.2 13.9 2.1 10.1 2.1 8.4 2.2 6.8 2.3 5.4 2.6 4.3 3.8 3.1 4.9 2.7 6.3 2.7 7.9c-.1 1.7-.1 5.5 0 7.2.1 1.6.4 3 1.6 4.2 1.2 1.2 2.5 1.5 4.1 1.6 1.7.1 5.5.1 7.2 0 1.6-.1 3-.4 4.2-1.6 1.2-1.2 1.5-2.6 1.6-4.2.1-1.7.1-5.5 0-7.1Zm-2.2 9a2.9 2.9 0 0 1-1.6 1.6c-1.1.4-3.8.3-5.1.3s-4 .1-5.1-.3A2.9 2.9 0 0 1 5.7 17c-.4-1.1-.3-3.8-.3-5s-.1-4 .3-5.1A2.9 2.9 0 0 1 7.3 5.3c1.1-.4 3.8-.3 5.1-.3s4-.1 5.1.3a2.9 2.9 0 0 1 1.6 1.6c.4 1.1.3 3.8.3 5.1s.1 4-.3 5Z"/></svg>',
  olx: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M5 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0 6a2 2 0 1 1 0-4 2 2 0 0 1 0 4Zm5-7h2v10h-2zm4.2 1.6 1.4-1.4L18 8.6l2.4-2.4 1.4 1.4-2.4 2.4 2.4 2.4-1.4 1.4-2.4-2.4-2.4 2.4-1.4-1.4 2.4-2.4z"/></svg>',
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1l-2.3 2.2Z"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="m20 20-4.2-4.2M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
};

// ---------- layout ----------
function layout({ title, description, pathName, image, jsonLd = [], body, noindex = false }) {
  const url = abs(pathName);
  const nav = config.categories
    .filter((c) => products.some((p) => p.category === c.id))
    .map((c) => `<a href="${rel(`c/${c.id}/`)}">${esc(c.name)}</a>`).join('');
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
<meta name="theme-color" content="#0f0f0f">
<link rel="icon" href="${rel('assets/favicon.svg')}" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Unbounded:wght@600;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${rel('assets/styles.css')}?v=${Date.now().toString(36)}">
${jsonLd.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body>
<header class="header">
  <div class="wrap header-in">
    <a class="logo" href="${rel()}" aria-label="${esc(config.name)} — головна">${esc(config.name)}<i></i></a>
    <nav class="nav">${nav}</nav>
    <div class="header-cta">
      ${igLink ? `<a class="icon-btn" href="${igLink}" target="_blank" rel="noopener" aria-label="Instagram">${ICON.ig}</a>` : ''}
      ${tgLink ? `<a class="icon-btn" href="${tgLink}" target="_blank" rel="noopener" aria-label="Telegram">${ICON.tg}</a>` : ''}
    </div>
  </div>
</header>
<main>
${body}
</main>
<footer class="footer">
  <div class="wrap footer-in">
    <div>
      <div class="logo logo-lg">${esc(config.name)}<i></i></div>
      <p class="muted">${esc(config.description)}</p>
    </div>
    <div>
      <h4>Каталог</h4>
      ${config.categories.filter((c) => products.some((p) => p.category === c.id)).map((c) => `<a href="${rel(`c/${c.id}/`)}">${esc(c.title)}</a>`).join('')}
    </div>
    <div>
      <h4>Контакти</h4>
      ${igLink ? `<a href="${igLink}" target="_blank" rel="noopener">Instagram @${esc(contacts.instagram)}</a>` : ''}
      ${tgLink ? `<a href="${tgLink}" target="_blank" rel="noopener">Telegram @${esc(contacts.telegram.replace(/^@/, ''))}</a>` : ''}
      ${phoneLink ? `<a href="${phoneLink}">${esc(contacts.phone)}</a>` : ''}
      ${contacts.olxProfile ? `<a href="${esc(contacts.olxProfile)}" target="_blank" rel="noopener">Ми на OLX</a>` : ''}
    </div>
  </div>
  <div class="wrap copy muted">© ${YEAR} ${esc(config.name)}. ${esc(config.tagline)}.</div>
</footer>
<script src="${rel('assets/app.js')}" defer></script>
</body>
</html>`;
}

// ---------- components ----------
function card(p) {
  const cat = catById[p.category];
  const d = discount(p);
  const img = p.images?.[0];
  return `<a class="card${p.sold ? ' is-sold' : ''}" href="${rel(productPath(p))}" data-search="${esc(`${p.title} ${cat?.name || ''} ${p.sizes || ''} ${p.description || ''}`.toLowerCase())}">
  <div class="card-img">
    ${img ? `<img src="${imgRel(p, img)}" alt="${esc(p.title)}" loading="lazy" decoding="async">` : ''}
    ${p.sold ? '<span class="badge badge-dark">Продано</span>' : d ? `<span class="badge badge-sale">−${d}%</span>` : ''}
  </div>
  <div class="card-body">
    <div class="card-cat">${esc(cat?.name || '')}${p.sizes ? ` · ${esc(p.sizes)}` : ''}</div>
    <h3 class="card-title">${esc(p.title)}</h3>
    <div class="price">${p.price ? money(p.price) : 'Ціна за запитом'}${d ? ` <s>${money(p.oldPrice)}</s>` : ''}</div>
  </div>
</a>`;
}

function catalog(list, activeId) {
  const chips = [
    `<a class="chip${!activeId ? ' is-active' : ''}" href="${rel()}#catalog">Усі <span>${products.length}</span></a>`,
    ...config.categories.map((c) => {
      const n = products.filter((p) => p.category === c.id).length;
      return n ? `<a class="chip${activeId === c.id ? ' is-active' : ''}" href="${rel(`c/${c.id}/`)}">${esc(c.name)} <span>${n}</span></a>` : '';
    }),
  ].join('');
  return `<div class="toolbar">
    <div class="chips">${chips}</div>
    <label class="search">${ICON.search}<input type="search" placeholder="Пошук: Nike, худі, 42…" data-search-input aria-label="Пошук товарів"></label>
  </div>
  ${list.length ? `<div class="grid" data-grid>${list.map(card).join('')}</div>
  <p class="empty" data-empty hidden>Нічого не знайдено. Напишіть нам — підберемо під ваш запит.</p>`
    : `<div class="empty-state"><h3>Скоро тут з'являться товари</h3><p class="muted">Слідкуйте за новинками в Instagram${igLink ? ` <a href="${igLink}">@${esc(contacts.instagram)}</a>` : ''}.</p></div>`}`;
}

const marquee = () => {
  const items = ['Реальні фото', 'Відправка Новою Поштою', 'Оплата при отриманні', 'Примірка на відділенні', 'Новинки щотижня'];
  const row = items.map((t) => `<span>${esc(t)}</span><b>✦</b>`).join('');
  return `<div class="marquee" aria-hidden="true"><div class="marquee-track">${row}${row}${row}${row}</div></div>`;
};

const orgLd = () => ({
  '@context': 'https://schema.org', '@type': 'Organization', name: config.name, url: abs(),
  logo: abs('assets/favicon.svg'),
  sameAs: [igLink, tgLink, contacts.olxProfile].filter(Boolean),
});

// ---------- pages ----------
function homePage() {
  const collage = products.filter((p) => p.images?.length && !p.sold).slice(0, 3);
  const body = `
<section class="hero wrap">
  <div class="hero-text">
    <p class="eyebrow"><i></i> Новинки щотижня · ${esc(config.city)}</p>
    <h1><span class="hero-name">${esc(config.name)}</span><span class="hero-tag">${esc(config.tagline)}</span></h1>
    <p class="lead">${esc(config.description)}</p>
    <div class="actions">
      <a class="btn btn-dark" href="#catalog">Дивитись каталог</a>
      ${igDirect ? `<a class="btn btn-ghost" href="${igDirect}" target="_blank" rel="noopener">${ICON.ig} Написати в Instagram</a>` : ''}
    </div>
  </div>
  <div class="hero-art">
    ${collage.map((p, i) => `<a class="hero-card hc-${i}" href="${rel(productPath(p))}"><img src="${imgRel(p, p.images[0])}" alt="${esc(p.title)}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}><span>${p.price ? money(p.price) : ''}</span></a>`).join('')}
    ${collage.length ? '' : '<div class="hero-blob"></div>'}
  </div>
</section>
${marquee()}
<section class="wrap section" id="catalog">
  <div class="section-head"><h2>Каталог</h2><p class="muted">${products.length} ${plural(products.length, 'товар', 'товари', 'товарів')} в наявності та під замовлення</p></div>
  ${catalog(products)}
</section>
${howTo()}`;
  return layout({
    title: `${config.name} — ${config.tagline} | купити в Україні`,
    description: config.description,
    pathName: '',
    image: collage[0] ? imgAbs(collage[0], collage[0].images[0]) : '',
    jsonLd: [orgLd(), { '@context': 'https://schema.org', '@type': 'WebSite', name: config.name, url: abs() }],
    body,
  });
}

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

function howTo() {
  return `<section class="wrap section how">
  <div class="section-head"><h2>Як замовити</h2></div>
  <ol class="steps">
    <li><b>01</b><h3>Оберіть товар</h3><p>Знайдіть модель у каталозі та запам'ятайте розмір.</p></li>
    <li><b>02</b><h3>Напишіть нам</h3><p>${igDirect ? `В <a href="${igDirect}" target="_blank" rel="noopener">Instagram</a>` : ''}${igDirect && tgLink ? ' або ' : ''}${tgLink ? `<a href="${tgLink}" target="_blank" rel="noopener">Telegram</a>` : ''} — підтвердимо наявність і оформимо.</p></li>
    <li><b>03</b><h3>Отримайте</h3><p>${esc(config.delivery?.[0] || 'Швидка відправка по Україні')}.</p></li>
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
  const description = short(p.description || `${p.title}${p.price ? ` за ${money(p.price)}` : ''}. ${config.delivery?.join('. ')}`);
  const metaDescription = short(`${p.title}${p.price ? ` — ${money(p.price)}` : ''}. ${p.description || ''} ${config.delivery?.[0] || ''}`);
  const orderText = encodeURIComponent(`Вітаю! Цікавить ${p.title}${p.price ? ` за ${money(p.price)}` : ''}: ${abs(productPath(p))}`);
  const body = `
<section class="wrap pdp">
  <div class="gallery">
    <div class="gallery-track" data-track>
      ${imgs.map((f, i) => `<figure><img src="${imgRel(p, f)}" alt="${esc(p.title)}${imgs.length > 1 ? ` — фото ${i + 1}` : ''}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async"></figure>`).join('')}
    </div>
    ${imgs.length > 1 ? `<div class="thumbs" data-thumbs>${imgs.map((f, i) => `<button type="button" class="${i ? '' : 'is-active'}" aria-label="Фото ${i + 1}"><img src="${imgRel(p, f)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
    ${p.sold ? '<span class="badge badge-dark badge-lg">Продано</span>' : d ? `<span class="badge badge-sale badge-lg">−${d}%</span>` : ''}
  </div>
  <div class="info">
    <nav class="crumbs"><a href="${rel()}">Головна</a><span>/</span><a href="${rel(`c/${c.id}/`)}">${esc(c.name)}</a></nav>
    <h1>${esc(p.title)}</h1>
    <div class="pdp-price">${p.price ? money(p.price) : 'Ціна за запитом'}${d ? ` <s>${money(p.oldPrice)}</s>` : ''}</div>
    <p class="stock ${p.sold ? 'out' : 'in'}"><i></i>${p.sold ? 'Немає в наявності — напишіть, підберемо схожу модель' : 'В наявності · відправка 1–3 дні'}</p>
    ${sizes.length ? `<div class="sizes"><h4>Розміри</h4><div>${sizes.map((s) => `<span>${esc(s)}</span>`).join('')}</div></div>` : ''}
    <div class="buy">
      ${tgLink ? `<a class="btn btn-dark btn-block" href="${tgLink}?text=${orderText}" target="_blank" rel="noopener">${ICON.tg} Замовити в Telegram</a>` : ''}
      ${igDirect ? `<a class="btn ${tgLink ? 'btn-ghost' : 'btn-dark'} btn-block" href="${igDirect}" target="_blank" rel="noopener">${ICON.ig} Написати в Instagram</a>` : ''}
      ${p.olx ? `<a class="btn btn-accent btn-block" href="${esc(p.olx)}" target="_blank" rel="noopener nofollow">${ICON.olx} Купити на OLX з доставкою</a>` : ''}
      ${phoneLink ? `<a class="btn btn-ghost btn-block" href="${phoneLink}">${ICON.phone} ${esc(contacts.phone)}</a>` : ''}
      <button type="button" class="btn btn-link" data-share data-title="${esc(p.title)}">${ICON.share} Поділитися</button>
    </div>
    <ul class="perks">${(config.delivery || []).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    ${p.description ? `<div class="desc"><h2>Опис</h2>${paragraphs(p.description)}</div>` : ''}
  </div>
</section>
${related.length ? `<section class="wrap section"><div class="section-head"><h2>Схожі товари</h2><a class="more" href="${rel(`c/${c.id}/`)}">Усі ${esc(c.name.toLowerCase())} →</a></div><div class="grid">${related.map(card).join('')}</div></section>` : ''}`;

  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.title, sku: p.slug,
    image: imgs.map((f) => imgAbs(p, f)), description: p.description || description, category: c.title,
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
  const cats = config.categories.filter((c) => products.some((p) => p.category === c.id));
  const urls = [
    `<url><loc>${abs()}</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`,
    ...cats.map((c) => `<url><loc>${abs(`c/${c.id}/`)}</loc><changefreq>daily</changefreq><priority>0.8</priority></url>`),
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
for (const c of config.categories) if (products.some((p) => p.category === c.id)) write(`c/${c.id}/index.html`, categoryPage(c));
for (const p of products) write(`${productPath(p)}index.html`, productPage(p));
write('404.html', notFoundPage());
write('sitemap.xml', sitemap());
write('feed.xml', merchantFeed());
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${abs('sitemap.xml')}\n`);
write('.nojekyll', '');
if (config.domain) write('CNAME', config.domain + '\n');
// public/ копируется в корень сайта как есть (например, файл подтверждения Google Search Console)
if (fs.existsSync(path.join(ROOT, 'public'))) copyDir(path.join(ROOT, 'public'), DIST);

console.log(`Built ${products.length} products → dist/ (${SITE_URL})`);
