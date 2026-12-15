const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const CUR = window.SHOP?.currency || 'грн';
const money = (n) => `${new Intl.NumberFormat('uk-UA').format(n)} ${CUR}`;
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Поиск по каталогу ----------
const input = $('[data-search-input]');
if (input) {
  const cards = $$('[data-grid] .card');
  const empty = $('[data-empty]');
  input.addEventListener('input', () => {
    const words = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const c of cards) {
      const ok = words.every((w) => c.dataset.search.includes(w));
      c.hidden = !ok;
      if (ok) shown++;
    }
    if (empty) empty.hidden = shown > 0;
  });
}

// ---------- Галерея товара ----------
const track = $('[data-track]');
const thumbs = $('[data-thumbs]');
if (track && thumbs) {
  const buttons = [...thumbs.children];
  buttons.forEach((b, i) => b.addEventListener('click', () => track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' })));
  let t;
  track.addEventListener('scroll', () => {
    clearTimeout(t);
    t = setTimeout(() => {
      const i = Math.round(track.scrollLeft / track.clientWidth);
      buttons.forEach((b, j) => b.classList.toggle('is-active', i === j));
    }, 60);
  });
}

// ---------- Кошик ----------
const KEY = 'shop-cart-v1';
let cart = [];
try { cart = JSON.parse(localStorage.getItem(KEY)) || []; } catch {}
const save = () => { localStorage.setItem(KEY, JSON.stringify(cart)); render(); };
const total = () => cart.reduce((s, i) => s + (i.price || 0) * i.qty, 0);
const count = () => cart.reduce((s, i) => s + i.qty, 0);

const drawer = $('[data-drawer]');
function showStep(name) {
  $$('[data-step]', drawer).forEach((el) => { el.hidden = el.dataset.step !== name; });
  $('[data-drawer-title]').textContent = { cart: 'Кошик', form: 'Оформлення', done: 'Замовлення' }[name];
}
function openDrawer(step = 'cart') {
  showStep(step);
  drawer.hidden = false;
  document.body.classList.add('no-scroll');
  setTimeout(() => (step === 'form' ? $('[name=name]', drawer) : $('.x', drawer)).focus(), 50);
}
function closeDrawer() {
  drawer.hidden = true;
  document.body.classList.remove('no-scroll');
}

function render() {
  $$('[data-cart-count]').forEach((el) => { el.textContent = count(); });
  const list = $('[data-cart-items]');
  list.innerHTML = cart.map((i, idx) => `<li>
    <a href="${escapeHtml(i.url)}">${i.img ? `<img src="${escapeHtml(i.img)}" alt="">` : '<img alt="">'}</a>
    <div>
      <h4>${escapeHtml(i.title)}</h4>
      <div class="meta">${i.size ? `Розмір: ${escapeHtml(i.size)}` : ''}</div>
      <div class="qty"><button type="button" data-dec="${idx}" aria-label="Менше">−</button><span>${i.qty}</span><button type="button" data-inc="${idx}" aria-label="Більше">+</button></div>
    </div>
    <div class="right"><span>${i.price ? money(i.price * i.qty) : '—'}</span><button type="button" class="remove" data-remove="${idx}">Видалити</button></div>
  </li>`).join('');
  const empty = cart.length === 0;
  $('[data-cart-empty]').hidden = !empty;
  $('[data-cart-foot]').hidden = empty;
  list.hidden = empty;
  $('[data-cart-total]').textContent = money(total());
}

function addToCart(data, size) {
  const found = cart.find((i) => i.slug === data.slug && i.size === size);
  if (found) found.qty++;
  else cart.push({ ...data, size, qty: 1 });
  save();
  $$('.cart-btn').forEach((b) => { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); });
}

function selectedSize() {
  const box = $('[data-sizes]');
  if (!box) return { ok: true, size: '' };
  const checked = $('input[name=size]:checked', box);
  if (checked) return { ok: true, size: checked.value };
  $('[data-size-error]').hidden = false;
  box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  return { ok: false };
}
$$('input[name=size]').forEach((r) => r.addEventListener('change', () => { $('[data-size-error]').hidden = true; }));

const addBtn = $('[data-add]');
if (addBtn) {
  const data = JSON.parse(addBtn.dataset.add);
  addBtn.addEventListener('click', () => {
    const s = selectedSize();
    if (!s.ok) return;
    addToCart(data, s.size);
    openDrawer('cart');
  });
  $('[data-buy-now]')?.addEventListener('click', () => {
    const s = selectedSize();
    if (!s.ok) return;
    if (!cart.some((i) => i.slug === data.slug && i.size === s.size)) addToCart(data, s.size);
    openCheckout();
  });
}

drawer.addEventListener('click', (e) => {
  const t = e.target.closest('button, a, [data-close]');
  if (!t) return;
  if (t.matches('[data-close]')) return closeDrawer();
  if (t.dataset.inc) { cart[+t.dataset.inc].qty++; save(); }
  if (t.dataset.dec) { const i = cart[+t.dataset.dec]; if (--i.qty < 1) cart.splice(+t.dataset.dec, 1); save(); }
  if (t.dataset.remove) { cart.splice(+t.dataset.remove, 1); save(); }
});
$$('[data-cart-open]').forEach((b) => b.addEventListener('click', () => openDrawer('cart')));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !drawer.hidden) closeDrawer(); });
$('[data-checkout]').addEventListener('click', openCheckout);
$('[data-back]').addEventListener('click', () => showStep('cart'));

function openCheckout() {
  $('[data-order-summary]').innerHTML = cart.map((i) =>
    `<div class="row"><span>${escapeHtml(i.title)}${i.size ? `, ${escapeHtml(i.size)}` : ''}${i.qty > 1 ? ` × ${i.qty}` : ''}</span><span>${i.price ? money(i.price * i.qty) : '—'}</span></div>`).join('') +
    `<div class="row"><b>Разом</b><b>${money(total())}</b></div>`;
  // подставляем данные с прошлого заказа
  try {
    const prev = JSON.parse(localStorage.getItem('shop-buyer')) || {};
    for (const [k, v] of Object.entries(prev)) { const f = $(`[name=${k}]`, drawer); if (f && !f.value && f.type !== 'radio') f.value = v; }
  } catch {}
  openDrawer('form');
}

// ---------- Отправка заказа ----------
const form = $('[data-step=form]');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = Object.fromEntries(new FormData(form));
  const err = $('[data-form-error]');
  err.hidden = true;
  $$('.invalid', form).forEach((el) => el.classList.remove('invalid'));
  if (fd.website) return; // бот-ловушка
  const bad = ['name', 'phone', 'city', 'branch'].filter((k) => !String(fd[k] || '').trim());
  if (String(fd.phone || '').replace(/\D/g, '').length < 10) bad.push('phone');
  if (bad.length) {
    bad.forEach((k) => $(`[name=${k}]`, form).classList.add('invalid'));
    err.textContent = bad.includes('phone') && fd.phone ? 'Перевірте номер телефону' : 'Заповніть, будь ласка, всі поля';
    err.hidden = false;
    $(`[name=${bad[0]}]`, form).focus();
    return;
  }
  if (!cart.length) return showStep('cart');

  const id = Date.now().toString(36).slice(-5).toUpperCase();
  const lines = cart.map((i) => `• ${i.title}${i.size ? ` — розмір ${i.size}` : ''}${i.qty > 1 ? ` × ${i.qty}` : ''} — ${i.price ? money(i.price * i.qty) : 'ціна?'}\n  ${i.url}`);
  const text = [
    `🛍 Нове замовлення #${id}`, '', ...lines, '', `Разом: ${money(total())}`, '',
    `👤 ${fd.name.trim()}`, `📞 ${fd.phone.trim()} (${fd.contact})`, `📍 ${fd.city.trim()}, НП: ${fd.branch.trim()}`, `💳 ${fd.payment}`,
    fd.comment?.trim() ? `💬 ${fd.comment.trim()}` : '',
  ].filter((l, i, a) => l || a[i - 1]).join('\n').trim();

  const btn = $('[data-submit]');
  btn.disabled = true; btn.textContent = 'Надсилаємо…';
  let sent = false;
  const o = window.SHOP_ORDER;
  if (o) {
    try {
      const r = await fetch(`https://api.telegram.org/bot${atob(o.t)}/sendMessage`, {
        method: 'POST', body: new URLSearchParams({ chat_id: o.c, text }),
      });
      sent = r.ok;
    } catch {}
  }
  btn.disabled = false; btn.textContent = 'Підтвердити замовлення';

  localStorage.setItem('shop-buyer', JSON.stringify({ name: fd.name, phone: fd.phone, city: fd.city, branch: fd.branch }));
  $('[data-done-text]').textContent = sent
    ? `Номер замовлення #${id}. Ми зв'яжемося з вами найближчим часом, щоб підтвердити наявність і доставку.`
    : `Номер замовлення #${id}.`;
  $('[data-manual]').hidden = sent;
  $('[data-manual-text]').textContent = text;
  cart = []; save();
  showStep('done');
});

$('[data-copy]').addEventListener('click', async (e) => {
  try { await navigator.clipboard.writeText($('[data-manual-text]').textContent); e.target.textContent = 'Скопійовано ✓'; } catch {}
});

render();
