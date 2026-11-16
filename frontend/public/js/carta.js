// Carta de un restaurante (equivale al index.php original): destacados, pestañas por carta,
// productos por categoría, selección de productos y comentarios.
import { h } from './dom.js';
import { api } from './api.js';
import { icono } from './iconos.js';
import { crearStore } from './store.js';
import { moneda, urlFoto, telefono } from './formato.js';
import { iniciarSesionUI, alCambiarSesion, usuarioActual, idDeLaUrl, mostrarError } from './comun.js';

const $ = window.jQuery;
const store = crearStore(window.localStorage);
const id = idDeLaUrl();

const estrellas = (n) => h('ul', { class: 'rating-star' }, Array.from({ length: n || 0 }, () => h('li', {}, h('i', { class: 'ti-star' }))));
const tiempo = (t) => (t ? [icono('bi-alarm'), ` ${t}`] : null);

function avisar(texto) {
  document.getElementById('mensaje-modal').textContent = texto;
  $('#myModal').modal('show');
}

function seleccionar(itemId) {
  const r = store.agregar(id, itemId);
  actualizarContador();
  avisar(r.ok ? 'El producto seleccionado, ha sido agregado sin problemas!!!' : 'Llegaste al máximo de productos del pedido. Solicita primero lo que ya seleccionaste.');
}

const botonSeleccionar = (item, clases = 'button float-right') =>
  h('a', { class: clases, href: '#', onclick: (e) => { e.preventDefault(); seleccionar(item.id); } }, 'Seleccionar');

// ------------------------------------------------------------------ Cabecera
function pintarCabecera(r) {
  document.title = r.nombre;
  document.getElementById('foto-restaurante').src = urlFoto(r.id, r.foto);
  document.getElementById('datos-restaurante').replaceChildren(
    h('h4', {}, r.nombre),
    h('h5', {}, icono('bi-geo-alt'), ` ${r.direccion.calle} #${r.direccion.numero}, ${r.direccion.comuna}`),
    h('h5', {},
      r.fono ? [icono('bi-telephone-fill'), ' ', h('a', { href: `tel:${telefono(r.fono)}` }, r.fono), ' '] : null,
      r.email ? [icono('bi-envelope-fill'), ' ', r.email] : null));
  document.getElementById('acciones-cabecera').replaceChildren(
    h('a', { class: 'button_carrito', href: `pedido.html?id=${r.id}` },
      icono('bi-cart4', '2em'), ' Productos Seleccionados',
      h('span', { class: 'contador-pedido', id: 'contador' })));
  actualizarContador();
}

function actualizarContador() {
  const n = store.cantidad(id);
  const c = document.getElementById('contador');
  if (c) c.textContent = n ? `(${n})` : '';
}

// ----------------------------------------------------------------- Destacados
function pintarDestacados(destacados) {
  if (!destacados.length) return;
  const cont = document.getElementById('destacados');
  cont.replaceChildren(...destacados.map((d) =>
    h('div', { class: 'featured-item' },
      h('img', { class: 'card-img rounded-0', width: 350, height: 235, src: urlFoto(id, d.foto), alt: d.nombre }),
      h('div', { class: 'item-body' },
        h('h3', {}, d.nombre),
        h('p', {}, d.descripcion, d.observaciones ? [h('br'), d.observaciones] : null, h('br'), tiempo(d.tiempo)),
        h('div', { class: 'd-flex justify-content-between' }, estrellas(d.puntuacion), h('h3', { class: 'price-tag' }, moneda(d.precio))),
        botonSeleccionar(d, 'button sin-margen')))));
  document.getElementById('seccion-destacados').hidden = false;
  $('.featured-carousel').owlCarousel({
    loop: false, margin: 30, items: 1, nav: true, dots: false, responsiveClass: true, slideSpeed: 300, paginationSpeed: 500,
    navText: ["<div class='left-arrow'><i class='ti-angle-left'></i></div>", "<div class='right-arrow'><i class='ti-angle-right'></i></div>"],
    responsive: { 768: { items: 2 }, 1100: { items: 3 } },
  });
}

// --------------------------------------------------------------------- Cartas
function tarjetaItem(item, columnas) {
  return h('div', { class: columnas },
    h('div', { class: 'media align-items-center food-card' },
      h('img', { class: 'mr-3 mr-sm-4', src: urlFoto(id, item.foto), alt: item.nombre, width: 120 }),
      h('div', { class: 'media-body' },
        h('div', { class: 'd-flex justify-content-between food-card-title' }, h('h4', {}, item.nombre), h('h3', { class: 'price-tag' }, moneda(item.precio))),
        h('p', {}, item.descripcion, item.observaciones ? [h('br'), item.observaciones] : null),
        item.tiempo ? h('p', {}, tiempo(item.tiempo)) : null,
        estrellas(item.puntuacion),
        botonSeleccionar(item))));
}

const sinInformacion = (texto) => h('div', { class: 'row' }, h('div', { class: 'col-lg-12' }, h('div', { class: 'text-center' }, h('h4', {}, texto))));

function panelCarta(carta, activa) {
  const categorias = carta.categorias.length
    ? carta.categorias.map((k) => [
      h('div', { class: 'section-intro mb-20px' }, h('h4', { class: 'intro-title' }, k.nombre)),
      k.items.length
        ? h('div', { class: 'row' }, k.items.map((i) => tarjetaItem(i, k.items.length > 1 ? 'col-lg-6' : 'col-lg-12')))
        : h('div', { class: 'row' }, h('div', { class: 'col-lg-12' }, h('div', { class: 'text-center' }, h('h4', {}, 'No Información para Mostrar')))),
    ])
    : sinInformacion('No hay información para Mostrar');
  return h('div', { class: `tab-pane fade${activa ? ' show active' : ''}`, id: `carta-${carta.id}`, role: 'tabpanel', 'aria-labelledby': `pestana-${carta.id}` }, categorias);
}

function pintarCartas(cartas) {
  const pestanas = document.getElementById('nav-tab');
  const paneles = document.getElementById('nav-tabContent');
  if (!cartas.length) {
    document.getElementById('contenido-carta').replaceChildren(sinInformacion('Este restaurante aún no tiene cartas.'));
    return;
  }
  // Se abre la primera carta que tenga productos (si ninguna tiene, la primera).
  let activa = cartas.findIndex((c) => c.categorias.some((k) => k.items.length));
  if (activa < 0) activa = 0;
  pestanas.replaceChildren(...cartas.map((c, i) =>
    h('a', { class: `nav-item nav-link${i === activa ? ' active' : ''}`, id: `pestana-${c.id}`, 'data-toggle': 'tab', href: `#carta-${c.id}`, role: 'tab', 'aria-controls': `carta-${c.id}`, 'aria-selected': i === activa ? 'true' : 'false' }, c.nombre)));
  paneles.replaceChildren(...cartas.map((c, i) => panelCarta(c, i === activa)));
}

// ---------------------------------------------------------------- Comentarios
const listaComentarios = document.getElementById('lista-comentarios');
const tarjetaComentario = (c) =>
  h('div', {}, h('div', { class: 'card bg-light' }, h('div', { class: 'card-body' }, h('b', {}, c.usuario), h('br'), h('span', { class: 'texto-comentario' }, c.comentario))), h('br'));

function pintarFormulario() {
  const contenedor = document.getElementById('formulario-comentario');
  const u = usuarioActual();
  if (!u) {
    contenedor.replaceChildren(h('p', { class: 'text-muted' }, 'Ingresa con tu correo (arriba) para dejar un comentario.'));
    return;
  }
  const texto = h('textarea', { class: 'form-control', rows: 5, id: 'comentario', maxlength: 1000, required: true });
  const error = h('div', { class: 'text-danger sesion-error', role: 'alert' });
  const boton = h('button', { type: 'submit', class: 'btn btn-success fa-align-right' }, 'Comentar');
  const form = h('form', {},
    h('div', { class: 'form-group' }, h('label', { for: 'usuario' }, 'Nombre:'), h('input', { type: 'text', class: 'form-control', id: 'usuario', value: u.nombre, readonly: true })),
    h('div', { class: 'form-group' }, h('label', { for: 'comentario' }, 'Comentario:'), texto),
    error, boton);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.textContent = '';
    boton.disabled = true;
    try {
      const nuevo = await api.comentar(id, texto.value);
      listaComentarios.prepend(tarjetaComentario(nuevo));
      texto.value = '';
    } catch (err) {
      error.textContent = err.message;
    } finally {
      boton.disabled = false;
    }
  });
  contenedor.replaceChildren(form);
}

async function cargarComentarios() {
  try {
    const comentarios = await api.comentarios(id);
    listaComentarios.replaceChildren(...comentarios.map(tarjetaComentario));
  } catch (e) {
    mostrarError(listaComentarios, e.message);
  }
  document.getElementById('seccion-comentarios').hidden = false;
}

// ----------------------------------------------------------------------- Inicio
(async () => {
  await iniciarSesionUI();
  if (!id) {
    mostrarError(document.getElementById('contenido-carta'), 'Falta el restaurante. Entra desde la lista de restaurantes.');
    return;
  }
  try {
    const [restaurante, carta] = await Promise.all([api.restaurante(id), api.carta(id)]);
    pintarCabecera(restaurante);
    pintarDestacados(carta.destacados);
    pintarCartas(carta.cartas);
    pintarFormulario();
    alCambiarSesion(pintarFormulario);
    await cargarComentarios();
  } catch (e) {
    mostrarError(document.getElementById('contenido-carta'), e.estado === 404 ? 'El restaurante no existe.' : e.message);
  }
})();
