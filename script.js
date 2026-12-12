// Nav: fondo al hacer scroll
const nav = document.getElementById('nav');
const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 20);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

// Menú móvil
const toggle = document.getElementById('navToggle');
const links = document.getElementById('navLinks');
toggle.addEventListener('click', () => {
  const open = links.classList.toggle('open');
  nav.classList.toggle('menu-open', open);
  toggle.setAttribute('aria-expanded', open);
});
links.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
  links.classList.remove('open');
  nav.classList.remove('menu-open');
  toggle.setAttribute('aria-expanded', 'false');
}));

// Animación al aparecer
const io = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); }
  });
}, { threshold: 0.15 });
document.querySelectorAll('.reveal').forEach(el => io.observe(el));

// Lightbox (imágenes, videos y YouTube)
const lb = document.getElementById('lightbox');
const lbBody = lb.querySelector('.lightbox__body');
function openLightbox(tipo, src, alt) {
  let el;
  if (tipo === 'video') {
    el = Object.assign(document.createElement('video'), { src, controls: true, autoplay: true, playsInline: true });
  } else if (tipo === 'youtube') {
    el = Object.assign(document.createElement('iframe'), {
      src: `https://www.youtube-nocookie.com/embed/${src}?autoplay=1`,
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
      allowFullscreen: true, className: 'lightbox__yt', title: alt || 'Video',
    });
  } else {
    el = Object.assign(document.createElement('img'), { src, alt: alt || '' });
  }
  lbBody.replaceChildren(el);
  lb.hidden = false;
}
const closeLb = () => { lb.hidden = true; lbBody.replaceChildren(); };
lb.addEventListener('click', e => { if (e.target === lb || e.target === lbBody || e.target.closest('.lightbox__close')) closeLb(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeLb(); });
document.addEventListener('click', e => {
  const t = e.target.closest('[data-lightbox]');
  if (t) openLightbox(t.dataset.tipo || 'imagen', t.dataset.lightbox, t.dataset.alt || t.querySelector('img')?.alt);
});

// Contenido editable (data/contenido.json, se modifica desde admin.html)
const INSTAGRAM = 'https://instagram.com/afterschoolsietecolores';
function renderGaleria(items) {
  const g = document.getElementById('gallery');
  g.replaceChildren();
  items.forEach((it, i) => {
    const b = document.createElement('button');
    b.className = 'gallery__item reveal' + (i === 0 ? ' gallery__item--big' : '');
    b.dataset.tipo = it.tipo;
    b.dataset.lightbox = it.tipo === 'youtube' ? it.id : it.src;
    b.dataset.alt = it.titulo || '';
    b.setAttribute('aria-label', it.titulo || (it.tipo === 'imagen' ? 'Ver imagen' : 'Ver video'));
    if (it.tipo === 'video') {
      b.append(Object.assign(document.createElement('video'), { src: it.src + '#t=0.1', muted: true, playsInline: true, preload: 'metadata' }));
    } else {
      const src = it.tipo === 'youtube' ? `https://i.ytimg.com/vi/${it.id}/hqdefault.jpg` : it.src;
      b.append(Object.assign(document.createElement('img'), { src, alt: it.titulo || '', loading: 'lazy' }));
    }
    if (it.tipo !== 'imagen') b.append(Object.assign(document.createElement('span'), { className: 'gallery__play', textContent: '▶' }));
    if (it.titulo) b.append(Object.assign(document.createElement('span'), { className: 'gallery__cap', textContent: it.titulo }));
    g.append(b);
  });
  const ig = Object.assign(document.createElement('a'), {
    className: 'gallery__item gallery__item--color reveal', href: INSTAGRAM, target: '_blank', rel: 'noopener',
  });
  ig.style.setProperty('--c', 'var(--amber)');
  ig.append(Object.assign(document.createElement('span'), { textContent: '📸' }), '@afterschoolsietecolores');
  g.append(ig);
  g.querySelectorAll('.reveal').forEach(el => io.observe(el));
}

(async () => {
  try {
    const r = await fetch('data/contenido.json?v=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const c = await r.json();
    if (c.logo) {
      document.querySelectorAll('[data-logo]').forEach(img => { img.src = c.logo; });
      document.getElementById('favicon').href = c.logo;
    }
    if (c.afiche) {
      document.getElementById('promoImg').src = c.afiche;
      document.getElementById('promoBtn').dataset.lightbox = c.afiche;
    }
    if (Array.isArray(c.galeria)) renderGaleria(c.galeria);
  } catch { /* si falla, queda el contenido por defecto del HTML */ }
})();

// Formulario -> WhatsApp
document.getElementById('contactForm').addEventListener('submit', e => {
  e.preventDefault();
  const d = new FormData(e.target);
  const msg =
    `Hola Siete Colores! Soy ${d.get('nombre')}.` +
    (d.get('telefono') ? `\nTeléfono: ${d.get('telefono')}` : '') +
    (d.get('edad') ? `\nEdad del niño/a: ${d.get('edad')}` : '') +
    `\nJornada de interés: ${d.get('jornada')}` +
    `\n\n${d.get('mensaje')}`;
  window.open(`https://api.whatsapp.com/send?phone=56947908009&text=${encodeURIComponent(msg)}`, '_blank');
});

document.getElementById('year').textContent = new Date().getFullYear();
