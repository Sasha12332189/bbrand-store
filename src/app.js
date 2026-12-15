// Поиск по каталогу
const input = document.querySelector('[data-search-input]');
if (input) {
  const cards = [...document.querySelectorAll('[data-grid] .card')];
  const empty = document.querySelector('[data-empty]');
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

// Галерея товара
const track = document.querySelector('[data-track]');
const thumbs = document.querySelector('[data-thumbs]');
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

// Поделиться
document.querySelectorAll('[data-share]').forEach((btn) => btn.addEventListener('click', async () => {
  const data = { title: btn.dataset.title, url: location.href };
  try {
    if (navigator.share) await navigator.share(data);
    else { await navigator.clipboard.writeText(location.href); btn.lastChild.textContent = ' Посилання скопійовано'; }
  } catch {}
}));
