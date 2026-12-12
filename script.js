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

// Lightbox
const lb = document.getElementById('lightbox');
const lbImg = lb.querySelector('img');
document.querySelectorAll('[data-lightbox]').forEach(btn => btn.addEventListener('click', () => {
  lbImg.src = btn.dataset.lightbox;
  lbImg.alt = btn.querySelector('img')?.alt || '';
  lb.hidden = false;
}));
const closeLb = () => { lb.hidden = true; };
lb.addEventListener('click', e => { if (e.target !== lbImg) closeLb(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeLb(); });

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
