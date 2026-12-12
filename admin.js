// Mantenedor de contenido: guarda los cambios directamente en el repositorio de GitHub.
const OWNER = 'Ito9206';
const REPO = 'siete-colores';
const BRANCH = 'main';
const DATA = 'data/contenido.json';
const API = `https://api.github.com/repos/${OWNER}/${REPO}`;
const MAX_MB = 90;          // límite práctico de GitHub por archivo (máx. 100 MB)
const MAX_PX = 1920;        // las fotos se reducen a este tamaño máximo
const TOKEN_KEY = 'sc_admin_token';

const $ = s => document.querySelector(s);
let token = null;
let contenido = null;            // copia de trabajo
let original = null;             // último estado guardado
const pending = new Map();       // ruta -> archivo por subir
const previews = new Map();      // ruta -> URL local para vista previa
const stamp = Date.now();
const clone = o => JSON.parse(JSON.stringify(o));

/* ---------- GitHub API ---------- */
async function gh(path, opts = {}) {
  const r = await fetch(API + path, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.headers || {}),
    },
  });
  if (!r.ok) {
    let msg = r.statusText;
    try { msg = (await r.json()).message || msg; } catch { /* sin cuerpo */ }
    const err = new Error(msg); err.status = r.status; throw err;
  }
  return r.status === 204 ? null : r.json();
}
const send = (path, body, method = 'POST') => gh(path, { method, body: JSON.stringify(body) });

function errorMsg(e) {
  if (e.status === 401) return 'El token no es válido o venció. Vuelve a entrar con un token nuevo.';
  if (e.status === 403) return 'El token no tiene permiso de escritura. Revisa que tenga "Contents: Read and write".';
  if (e.status === 404) return 'No se encontró el repositorio. Revisa que el token tenga acceso a "siete-colores".';
  if (e.status === 413 || e.status === 422) return 'Un archivo es demasiado grande para GitHub. Prueba con uno más liviano o usa YouTube.';
  if (e instanceof TypeError) return 'Sin conexión a internet o GitHub no responde.';
  return 'Error: ' + e.message;
}

/* ---------- Utilidades ---------- */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el) el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.filter(k => k !== null && k !== undefined && k !== false));
  return el;
}

let toastTimer;
function toast(msg, err = false) {
  const t = $('#toast');
  t.textContent = msg; t.classList.toggle('err', err); t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, err ? 7000 : 4500);
}

const toBase64 = blob => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(',')[1]);
  r.onerror = () => rej(r.error);
  r.readAsDataURL(blob);
});

function extOf(file) {
  const m = file.name.match(/\.([a-z0-9]+)$/i);
  let e = (m ? m[1] : file.type.split('/')[1] || 'bin').toLowerCase();
  if (e === 'jpeg') e = 'jpg';
  return e;
}

// Reduce fotos grandes a JPG de máx. 1920 px para que el sitio cargue rápido.
async function optimizar(file) {
  const ext = extOf(file);
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return { blob: file, ext };
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_PX / Math.max(bmp.width, bmp.height));
  if (scale === 1 && file.size <= 600_000) return { blob: file, ext };
  const c = h('canvas', { width: Math.round(bmp.width * scale), height: Math.round(bmp.height * scale) });
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
  return { blob, ext: 'jpg' };
}

// Deja un archivo listo para subir y devuelve su ruta en el repositorio.
async function preparar(file, { optimizarImagen = true } = {}) {
  let blob = file, ext = extOf(file);
  if (file.type.startsWith('image/') && optimizarImagen) ({ blob, ext } = await optimizar(file));
  if (blob.size > MAX_MB * 1e6) throw new Error(`"${file.name}" pesa más de ${MAX_MB} MB. Súbelo a YouTube y agrega el enlace.`);
  const path = `media/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  pending.set(path, blob);
  previews.set(path, URL.createObjectURL(blob));
  return path;
}

function ytId(url) {
  const m = url.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/);
  return m ? m[1] : null;
}

const srcOf = path => previews.get(path) || `${path}?v=${stamp}`;
function usados(c) {
  const s = new Set([c.logo, c.afiche]);
  c.galeria.forEach(it => { if (it.src) s.add(it.src); });
  return s;
}
const hayCambios = () => JSON.stringify(contenido) !== JSON.stringify(original);

/* ---------- Render ---------- */
function render() {
  document.querySelectorAll('.single').forEach(el => { el.querySelector('img').src = srcOf(contenido[el.dataset.key]); });

  const grid = $('#grid');
  const items = contenido.galeria;
  grid.replaceChildren(...items.map((it, i) => tarjeta(it, i, items.length)));
  if (!items.length) grid.append(h('p', { className: 'empty' }, 'Aún no hay elementos en la galería. ¡Agrega el primero!'));
  $('#count').textContent = `${items.length} elemento${items.length === 1 ? '' : 's'}`;
  actualizarBarra();
}

function tarjeta(it, i, n) {
  let media;
  if (it.tipo === 'video') media = h('video', { muted: true, playsInline: true, preload: 'metadata', src: srcOf(it.src) });
  else if (it.tipo === 'youtube') media = h('img', { src: `https://i.ytimg.com/vi/${it.id}/hqdefault.jpg`, alt: '' });
  else media = h('img', { src: srcOf(it.src), alt: '', loading: 'lazy' });

  return h('div', { className: 'item' },
    h('div', { className: 'item__prev' },
      media,
      it.tipo !== 'imagen' && h('span', { className: 'badge' }, it.tipo === 'video' ? '🎬 Video' : '▶ YouTube'),
      i === 0 && h('span', { className: 'badge badge--first' }, '★ Destacada'),
      it.src && pending.has(it.src) && h('span', { className: 'badge badge--new' }, 'Nuevo'),
    ),
    h('input', {
      className: 'item__title', value: it.titulo || '', placeholder: 'Título (opcional)',
      oninput: e => { it.titulo = e.target.value; actualizarBarra(); },
    }),
    h('div', { className: 'item__actions' },
      h('button', { type: 'button', title: 'Mover antes', disabled: i === 0, onclick: () => mover(i, -1) }, '←'),
      h('button', { type: 'button', title: 'Mover después', disabled: i === n - 1, onclick: () => mover(i, 1) }, '→'),
      h('button', { type: 'button', className: 'danger', onclick: () => eliminar(i) }, '🗑 Eliminar'),
    ),
  );
}

function actualizarBarra() {
  $('#savebar').hidden = !hayCambios();
}

/* ---------- Acciones ---------- */
function mover(i, d) {
  const g = contenido.galeria;
  [g[i], g[i + d]] = [g[i + d], g[i]];
  render();
}

function eliminar(i) {
  if (!confirm('¿Eliminar este elemento de la galería?')) return;
  contenido.galeria.splice(i, 1);
  render();
}

async function agregarArchivos(files) {
  for (const f of files) {
    const tipo = f.type.startsWith('image/') ? 'imagen' : f.type.startsWith('video/') ? 'video' : null;
    if (!tipo) { toast(`"${f.name}" no es una imagen ni un video compatible.`, true); continue; }
    try {
      const src = await preparar(f);
      contenido.galeria.push({ tipo, src, titulo: '' });
    } catch (e) {
      toast(e.message.startsWith('"') ? e.message : `No se pudo leer "${f.name}". Usa JPG, PNG o MP4.`, true);
    }
  }
  render();
}

async function guardar() {
  const btn = $('#save'), msg = $('#saveMsg');
  btn.disabled = true; $('#discard').disabled = true;
  try {
    const enUso = usados(contenido);
    msg.textContent = 'Conectando con GitHub…';
    const ref = await gh(`/git/ref/heads/${BRANCH}`);
    const base = await gh(`/git/commits/${ref.object.sha}`);

    const tree = [];
    const subir = [...pending].filter(([p]) => enUso.has(p));
    let k = 0;
    for (const [path, blob] of subir) {
      msg.textContent = `Subiendo archivo ${++k} de ${subir.length}…`;
      const b = await send('/git/blobs', { content: await toBase64(blob), encoding: 'base64' });
      tree.push({ path, mode: '100644', type: 'blob', sha: b.sha });
    }
    // Borra del repositorio los archivos subidos antes que ya no se usan.
    for (const p of usados(original)) {
      if (p.startsWith('media/') && !enUso.has(p)) tree.push({ path: p, mode: '100644', type: 'blob', sha: null });
    }
    tree.push({ path: DATA, mode: '100644', type: 'blob', content: JSON.stringify(contenido, null, 2) + '\n' });

    msg.textContent = 'Publicando…';
    const t = await send('/git/trees', { base_tree: base.tree.sha, tree });
    const c = await send('/git/commits', { message: 'Actualizar contenido desde el mantenedor', tree: t.sha, parents: [ref.object.sha] });
    await send(`/git/refs/heads/${BRANCH}`, { sha: c.sha }, 'PATCH');

    original = clone(contenido);
    pending.clear();
    render();
    toast('¡Cambios guardados! El sitio se actualizará en 1 o 2 minutos.');
  } catch (e) {
    toast(errorMsg(e), true);
  } finally {
    btn.disabled = false; $('#discard').disabled = false;
    msg.textContent = 'Tienes cambios sin guardar';
  }
}

function descartar() {
  if (!confirm('¿Descartar todos los cambios sin guardar?')) return;
  for (const p of pending.keys()) { URL.revokeObjectURL(previews.get(p)); previews.delete(p); }
  pending.clear();
  contenido = clone(original);
  render();
}

/* ---------- Sesión ---------- */
async function entrar(t) {
  token = t;
  const repo = await gh('');
  if (!repo.permissions?.push) { const e = new Error('sin permiso'); e.status = 403; throw e; }
  const r = await fetch(`${API}/contents/${DATA}?ref=${BRANCH}&t=${Date.now()}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.raw+json' },
  });
  if (r.status === 404) contenido = { logo: 'img/logo.png', afiche: 'img/afiche2.png', galeria: [] };
  else if (!r.ok) { const e = new Error(r.statusText); e.status = r.status; throw e; }
  else contenido = await r.json();
  contenido.galeria = Array.isArray(contenido.galeria) ? contenido.galeria : [];
  original = clone(contenido);
  $('#login').hidden = true;
  $('#app').hidden = false;
  render();
}

$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const t = $('#token').value.trim();
  const btn = $('#loginBtn'), err = $('#loginError');
  btn.disabled = true; err.hidden = true;
  try {
    await entrar(t);
    ($('#remember').checked ? localStorage : sessionStorage).setItem(TOKEN_KEY, t);
  } catch (ex) {
    err.textContent = errorMsg(ex); err.hidden = false; token = null;
  } finally { btn.disabled = false; }
});

$('#logout').addEventListener('click', () => {
  if (hayCambios() && !confirm('Tienes cambios sin guardar. ¿Salir de todos modos?')) return;
  localStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY);
  contenido = original = null; // evita el aviso al recargar
  location.reload();
});

/* ---------- Eventos ---------- */
document.querySelectorAll('.single input[type=file]').forEach(inp => inp.addEventListener('change', async () => {
  const f = inp.files[0]; inp.value = '';
  if (!f) return;
  const key = inp.closest('.single').dataset.key;
  try {
    contenido[key] = await preparar(f, { optimizarImagen: key !== 'logo' });
    render();
  } catch (e) {
    toast(e.message.startsWith('"') ? e.message : 'No se pudo leer la imagen. Usa JPG o PNG.', true);
  }
}));

$('#addFiles').addEventListener('change', e => { agregarArchivos([...e.target.files]); e.target.value = ''; });
const drop = $('#drop');
drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); agregarArchivos([...e.dataTransfer.files]); });

$('#ytForm').addEventListener('submit', e => {
  e.preventDefault();
  const id = ytId($('#ytUrl').value);
  if (!id) { toast('No reconozco ese enlace de YouTube.', true); return; }
  contenido.galeria.push({ tipo: 'youtube', id, titulo: '' });
  $('#ytUrl').value = '';
  render();
});

$('#save').addEventListener('click', guardar);
$('#discard').addEventListener('click', descartar);
window.addEventListener('beforeunload', e => { if (contenido && hayCambios()) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- Inicio ---------- */
(async () => {
  const saved = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
  if (saved) {
    try { await entrar(saved); return; }
    catch { localStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY); token = null; }
  }
  $('#login').hidden = false;
})();
