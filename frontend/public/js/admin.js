// Panel de administración: restaurantes, cartas, categorías, productos y comentarios.
// Solo entra quien tenga rol "admin" (el servidor lo vuelve a comprobar en cada llamada).
import { h } from './dom.js';
import { api } from './api.js';
import { moneda } from './formato.js';
import { iniciarSesionUI, alCambiarSesion, usuarioActual } from './comun.js';

const $ = window.jQuery;
const el = (id) => document.getElementById(id);

// --------------------------------------------------------------- Formularios
// Cada formulario se describe con una lista de campos; la misma función arma el formulario
// de la página y el de las ventanas emergentes.
const TXT = (n, t, extra = {}) => ({ n, t, tipo: 'text', ...extra });
const CAMPOS = {
  restaurante: [
    TXT('nombre', 'Nombre', { req: true, max: 200 }), TXT('rut', 'RUT', { req: true, max: 11 }),
    TXT('fono', 'Teléfono', { req: true, max: 45 }), TXT('email', 'Correo', { max: 100, tipo: 'email' }),
    TXT('calle', 'Calle', { req: true, max: 100 }), TXT('numero', 'Número', { req: true, max: 15 }),
    TXT('comuna', 'Comuna', { req: true, max: 100 }), TXT('region', 'Región', { max: 100 }),
    TXT('foto', 'Foto (nombre de archivo)', { max: 120, ayuda: 'Ejemplo: resto1.jpg. El archivo debe estar en la carpeta imagenes/cod<N>/ del sitio.' }),
  ],
  carta: [
    TXT('nombre', 'Nombre de la carta', { req: true, max: 45 }),
    { n: 'orden', t: 'Orden', tipo: 'number', min: 0, max: 9999 },
    { n: 'visible', t: 'Visible para los clientes', tipo: 'check', defecto: true },
  ],
  categoria: [
    TXT('nombre', 'Nombre de la categoría', { req: true, max: 100 }),
    { n: 'orden', t: 'Orden', tipo: 'number', min: 0, max: 9999 },
    { n: 'visible', t: 'Visible para los clientes', tipo: 'check', defecto: true },
  ],
  item: [
    TXT('nombre', 'Nombre del producto', { req: true, max: 100 }),
    { n: 'descripcion', t: 'Descripción', tipo: 'textarea', max: 300 },
    TXT('observaciones', 'Observaciones', { max: 300 }), TXT('tiempo', 'Tiempo de preparación', { max: 100 }),
    { n: 'precio', t: 'Precio ($)', tipo: 'number', req: true, min: 0, max: 10000000 },
    { n: 'puntuacion', t: 'Puntuación (0 a 5)', tipo: 'number', min: 0, max: 5, defecto: 0 },
    { n: 'orden', t: 'Orden', tipo: 'number', min: 0, max: 9999 },
    TXT('foto', 'Foto (nombre de archivo)', { max: 120 }),
    { n: 'visible', t: 'Visible para los clientes', tipo: 'check', defecto: true },
    { n: 'destacado', t: 'Destacado (aparece en el carrusel)', tipo: 'check', defecto: false },
  ],
};

/** Arma un formulario. Devuelve { form, leer(), errores(detalles) }. */
function formulario(campos, valores = {}, prefijo = 'f') {
  const entradas = {};
  const mensajes = {};
  const grupos = campos.map((c) => {
    const id = `${prefijo}-${c.n}`;
    const valor = valores[c.n] ?? c.defecto ?? '';
    let entrada;
    if (c.tipo === 'check') {
      entrada = h('input', { type: 'checkbox', class: 'form-check-input', id, checked: valor === true });
    } else if (c.tipo === 'textarea') {
      entrada = h('textarea', { class: 'form-control', id, rows: 3, maxlength: c.max }, String(valor));
    } else {
      entrada = h('input', { type: c.tipo, class: 'form-control', id, value: valor, maxlength: c.max, min: c.min, max: c.tipo === 'number' ? c.max : null, required: c.req });
    }
    entradas[c.n] = entrada;
    const msg = h('div', { class: 'invalid-feedback' });
    mensajes[c.n] = msg;
    if (c.tipo === 'check') {
      return h('div', { class: 'form-group form-check' }, entrada, h('label', { class: 'form-check-label', for: id }, c.t), msg);
    }
    return h('div', { class: 'form-group' }, h('label', { for: id, class: 'nombre-campo' }, c.t, c.req ? ' *' : ''), entrada,
      c.ayuda ? h('small', { class: 'form-text text-muted' }, c.ayuda) : null, msg);
  });
  const form = h('form', { novalidate: true }, grupos);

  function leer() {
    const salida = {};
    for (const c of campos) {
      const e = entradas[c.n];
      if (c.tipo === 'check') salida[c.n] = e.checked;
      else if (c.tipo === 'number') salida[c.n] = e.value === '' ? null : Number(e.value);
      else salida[c.n] = e.value;
    }
    return salida;
  }
  function errores(detalles = {}) {
    for (const c of campos) {
      const malo = Boolean(detalles[c.n]);
      entradas[c.n].classList.toggle('is-invalid', malo);
      mensajes[c.n].textContent = detalles[c.n] || '';
    }
    const primero = campos.find((c) => detalles[c.n]);
    if (primero) entradas[primero.n].focus();
  }
  return { form, leer, errores };
}

// ------------------------------------------------------------------ Avisos
function aviso(texto, tipo = 'success') {
  el('aviso').replaceChildren(...(texto ? [h('div', { class: `alert alert-${tipo} alert-dismissible`, role: tipo === 'danger' ? 'alert' : 'status' },
    texto, h('button', { type: 'button', class: 'close', 'data-dismiss': 'alert', 'aria-label': 'Cerrar' }, h('span', { 'aria-hidden': 'true' }, '×')))] : []));
  if (texto) window.scrollTo({ top: 0, behavior: 'smooth' });
}

/** Ejecuta una acción y muestra el error de la API si falla. Devuelve true si salió bien. */
async function intentar(fn) {
  try {
    await fn();
    return true;
  } catch (e) {
    aviso(e.message, 'danger');
    return false;
  }
}

// ------------------------------------------------------------------- Ventanas
function ventanaFormulario({ titulo, campos, valores, textoGuardar = 'Guardar', guardar }) {
  const f = formulario(campos, valores, 'm');
  const error = h('div', { class: 'text-danger mb-2', role: 'alert' });
  const boton = h('button', { type: 'submit', class: 'btn btn-success' }, textoGuardar);
  const cancelar = h('button', { type: 'button', class: 'btn btn-secondary', 'data-dismiss': 'modal' }, 'Cancelar');
  f.form.append(error, h('div', { class: 'text-right' }, cancelar, ' ', boton));
  f.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.textContent = '';
    f.errores({});
    boton.disabled = true;
    try {
      await guardar(f.leer());
      $('#modal-form').modal('hide');
    } catch (err) {
      f.errores(err.detalles);
      error.textContent = Object.keys(err.detalles || {}).length ? '' : err.message;
    } finally {
      boton.disabled = false;
    }
  });
  el('modal-titulo').textContent = titulo;
  el('modal-cuerpo').replaceChildren(f.form);
  $('#modal-form').modal('show');
}

function confirmar(texto) {
  return new Promise((resolver) => {
    el('confirmar-texto').textContent = texto;
    let decidido = false;
    const cerrar = (v) => { decidido = true; $('#modal-confirmar').modal('hide'); resolver(v); };
    el('confirmar-si').onclick = () => cerrar(true);
    $('#modal-confirmar').off('hidden.bs.modal').on('hidden.bs.modal', () => { if (!decidido) resolver(false); });
    $('#modal-confirmar').modal('show');
  });
}

// ------------------------------------------------------------------- Estado
let restaurantes = [];
let seleccionado = null; // id
let pestana = 'datos';

async function cargarLista() {
  restaurantes = await api.llamar('GET', '/admin/restaurantes');
  el('lista').replaceChildren(...restaurantes.map((r) =>
    h('a', { href: '#', class: `list-group-item list-group-item-action${r.id === seleccionado ? ' active' : ''}`, onclick: (e) => { e.preventDefault(); elegir(r.id); } }, r.nombre)));
  if (!restaurantes.length) el('lista').append(h('p', { class: 'text-muted' }, 'Aún no hay restaurantes.'));
}

async function elegir(id, nuevaPestana = 'datos') {
  seleccionado = id;
  pestana = nuevaPestana;
  await cargarLista();
  await pintarDetalle();
}

async function recargar() {
  await cargarLista();
  await pintarDetalle();
}

// ------------------------------------------------------------------- Detalle
async function pintarDetalle() {
  const cont = el('detalle');
  const r = restaurantes.find((x) => x.id === seleccionado);
  if (!r) {
    cont.replaceChildren(h('p', { class: 'text-muted' }, 'Elige un restaurante de la lista o crea uno nuevo.'));
    return;
  }
  const pestanas = [['datos', 'Datos'], ['carta', 'Cartas y productos'], ['comentarios', 'Comentarios']];
  const nav = h('ul', { class: 'nav nav-tabs mb-3' }, pestanas.map(([clave, texto]) =>
    h('li', { class: 'nav-item' }, h('a', { href: '#', class: `nav-link${pestana === clave ? ' active' : ''}`, onclick: (e) => { e.preventDefault(); pestana = clave; pintarDetalle(); } }, texto))));
  const cuerpo = h('div', {});
  cont.replaceChildren(h('h4', {}, r.nombre), nav, cuerpo);
  const pintores = { datos: pintarDatos, carta: pintarCartas, comentarios: pintarComentarios };
  await intentar(() => pintores[pestana](cuerpo, r));
}

function pintarDatos(cuerpo, r) {
  const f = formulario(CAMPOS.restaurante, r, 'r');
  const guardar = h('button', { type: 'submit', class: 'btn btn-success' }, 'Guardar cambios');
  const eliminar = h('button', { type: 'button', class: 'btn btn-outline-danger float-right' }, 'Eliminar restaurante');
  f.form.append(guardar, eliminar);
  f.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    f.errores({});
    try {
      await api.llamar('PUT', `/admin/restaurantes/${r.id}`, f.leer());
      aviso('Datos guardados.');
      await recargar();
    } catch (err) {
      f.errores(err.detalles);
      if (!Object.keys(err.detalles || {}).length) aviso(err.message, 'danger');
    }
  });
  eliminar.addEventListener('click', async () => {
    if (!(await confirmar(`¿Eliminar el restaurante "${r.nombre}"? Dejará de verse en el sitio.`))) return;
    if (await intentar(() => api.llamar('DELETE', `/admin/restaurantes/${r.id}`))) {
      aviso('Restaurante eliminado.');
      seleccionado = null;
      await recargar();
    }
  });
  cuerpo.replaceChildren(f.form);
}

// Cartas -> categorías -> productos
const insignia = (texto, tipo) => h('span', { class: `badge badge-${tipo} mr-1` }, texto);
const botonAccion = (texto, tipo, fn) => h('button', { type: 'button', class: `btn btn-sm btn-outline-${tipo} mr-1`, onclick: fn }, texto);

async function pintarCartas(cuerpo, r) {
  const { cartas } = await api.llamar('GET', `/admin/restaurantes/${r.id}/estructura`);

  const nuevaCarta = botonAccion('Nueva carta', 'success', () => ventanaFormulario({
    titulo: 'Nueva carta', campos: CAMPOS.carta, valores: {},
    guardar: async (v) => { await api.llamar('POST', `/admin/restaurantes/${r.id}/cartas`, v); aviso('Carta creada.'); await recargar(); },
  }));

  const crear = (entidad, ruta, titulo) => () => ventanaFormulario({
    titulo, campos: CAMPOS[entidad], valores: {},
    guardar: async (v) => { await api.llamar('POST', ruta, v); aviso('Guardado.'); await recargar(); },
  });
  const editar = (entidad, ruta, titulo, fila) => () => ventanaFormulario({
    titulo, campos: CAMPOS[entidad], valores: fila,
    guardar: async (v) => { await api.llamar('PUT', ruta, v); aviso('Cambios guardados.'); await recargar(); },
  });
  const borrar = (ruta, texto) => async () => {
    if (!(await confirmar(texto))) return;
    if (await intentar(() => api.llamar('DELETE', ruta))) { aviso('Eliminado.'); await recargar(); }
  };

  const tarjetas = cartas.map((c) => h('div', { class: 'card mb-3' },
    h('div', { class: 'card-header d-flex justify-content-between align-items-center flex-wrap' },
      h('h5', { class: 'mb-0' }, c.nombre, ' ', c.visible ? null : insignia('Oculta', 'secondary')),
      h('div', {},
        botonAccion('Editar', 'primary', editar('carta', `/admin/cartas/${c.id}`, 'Editar carta', c)),
        botonAccion('Nueva categoría', 'success', crear('categoria', `/admin/cartas/${c.id}/categorias`, 'Nueva categoría')),
        botonAccion('Eliminar', 'danger', borrar(`/admin/cartas/${c.id}`, `¿Eliminar la carta "${c.nombre}" con sus categorías y productos?`)))),
    h('div', { class: 'card-body' }, c.categorias.length ? c.categorias.map((k) => h('div', { class: 'mb-4' },
      h('div', { class: 'd-flex justify-content-between align-items-center flex-wrap mb-2' },
        h('h6', { class: 'mb-0' }, k.nombre, ' ', k.visible ? null : insignia('Oculta', 'secondary')),
        h('div', {},
          botonAccion('Editar', 'primary', editar('categoria', `/admin/categorias/${k.id}`, 'Editar categoría', k)),
          botonAccion('Nuevo producto', 'success', crear('item', `/admin/categorias/${k.id}/items`, 'Nuevo producto')),
          botonAccion('Eliminar', 'danger', borrar(`/admin/categorias/${k.id}`, `¿Eliminar la categoría "${k.nombre}" con sus productos?`)))),
      k.items.length ? h('div', { class: 'table-responsive' }, h('table', { class: 'table table-sm table-hover tabla-admin' },
        h('thead', {}, h('tr', {}, ['Producto', 'Precio', 'Estado', ''].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, k.items.map((i) => h('tr', { class: i.visible ? '' : 'fila-oculta' },
          h('td', {}, i.nombre), h('td', {}, moneda(i.precio)),
          h('td', {}, i.destacado ? insignia('Destacado', 'warning') : null, i.visible ? null : insignia('Oculto', 'secondary')),
          h('td', { class: 'text-right' },
            botonAccion('Editar', 'primary', editar('item', `/admin/items/${i.id}`, 'Editar producto', i)),
            botonAccion('Eliminar', 'danger', borrar(`/admin/items/${i.id}`, `¿Eliminar el producto "${i.nombre}"?`)))))))) : h('p', { class: 'text-muted' }, 'Sin productos.'))) : h('p', { class: 'text-muted' }, 'Esta carta aún no tiene categorías.'))));

  cuerpo.replaceChildren(h('div', { class: 'mb-3' }, nuevaCarta),
    ...(cartas.length ? tarjetas : [h('p', { class: 'text-muted' }, 'Este restaurante aún no tiene cartas.')]));
}

async function pintarComentarios(cuerpo, r) {
  const lista = await api.comentarios(r.id);
  if (!lista.length) {
    cuerpo.replaceChildren(h('p', { class: 'text-muted' }, 'Aún no hay comentarios.'));
    return;
  }
  cuerpo.replaceChildren(...lista.map((c) => h('div', { class: 'card bg-light mb-2' }, h('div', { class: 'card-body d-flex justify-content-between' },
    h('div', {}, h('b', {}, c.usuario), h('br'), c.comentario),
    h('div', {}, botonAccion('Eliminar', 'danger', async () => {
      if (!(await confirmar('¿Eliminar este comentario?'))) return;
      if (await intentar(() => api.llamar('DELETE', `/admin/comentarios/${c.id}`))) { aviso('Comentario eliminado.'); await pintarDetalle(); }
    }))))));
}

// ------------------------------------------------------------------- Inicio
el('nuevo-restaurante').addEventListener('click', () => ventanaFormulario({
  titulo: 'Nuevo restaurante', campos: CAMPOS.restaurante, valores: {},
  guardar: async (v) => {
    const creado = await api.llamar('POST', '/admin/restaurantes', v);
    aviso('Restaurante creado.');
    await elegir(creado.id);
  },
}));

async function iniciar() {
  const u = usuarioActual();
  const esAdmin = Boolean(u && u.rol === 'admin');
  el('panel').hidden = !esAdmin;
  el('sin-acceso').hidden = esAdmin;
  el('sin-acceso').textContent = u && !esAdmin
    ? 'Tu cuenta no tiene permisos de administrador.'
    : 'Inicia sesión con una cuenta de administrador (arriba) para usar el panel.';
  if (!esAdmin) return;
  await intentar(async () => { await cargarLista(); await pintarDetalle(); });
}

(async () => {
  await iniciarSesionUI();
  alCambiarSesion(() => { seleccionado = null; aviso(''); iniciar(); });
  await iniciar();
})();
