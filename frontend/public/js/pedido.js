// Productos seleccionados (equivale al mostrar_carrito.php original).
// El pedido vive en el navegador y solo guarda ids; nombres y precios se piden al servidor.
import { h } from './dom.js';
import { api } from './api.js';
import { icono } from './iconos.js';
import { crearStore } from './store.js';
import { moneda, urlFoto } from './formato.js';
import { iniciarSesionUI, idDeLaUrl, mostrarError } from './comun.js';

const store = crearStore(window.localStorage);
const id = idDeLaUrl();
const contenido = document.getElementById('contenido-pedido');

function pintarCabecera(r) {
  document.title = r.nombre;
  document.getElementById('foto-restaurante').src = urlFoto(r.id, r.foto);
  document.getElementById('acciones-cabecera').replaceChildren(
    h('a', { class: 'volver', href: `carta.html?id=${id}` }, 'Volver a la Carta'),
    '  ',
    h('a', { class: 'limpiar', href: '#', onclick: (e) => { e.preventDefault(); store.vaciar(id); pintar(); } }, 'Eliminar Todo'));
}

async function pintar() {
  const lineas = store.leer(id);
  let items = [];
  try {
    items = await api.items(id, [...new Set(lineas.map((l) => l.itemId))]);
  } catch (e) {
    mostrarError(contenido, e.message);
    return;
  }
  const porId = new Map(items.map((i) => [i.id, i]));
  const faltan = lineas.filter((l) => !porId.has(l.itemId)).map((l) => l.itemId);
  if (faltan.length) store.quitarProductos(id, faltan);
  const vigentes = lineas.filter((l) => porId.has(l.itemId));

  const aviso = faltan.length
    ? h('div', { class: 'alert alert-warning', role: 'alert' }, 'Algunos productos ya no están disponibles y se quitaron de tu selección.')
    : null;

  if (!vigentes.length) {
    contenido.replaceChildren(...[aviso, h('div', { class: 'centrado' }, h('h4', {}, 'No has seleccionado productos todavía.'), h('br'), h('a', { class: 'button', href: `carta.html?id=${id}` }, 'Ir a la carta'))].filter(Boolean));
    return;
  }

  const filas = vigentes.map((l) => {
    const item = porId.get(l.itemId);
    return h('tr', {},
      h('th', { scope: 'row' }, item.id),
      h('td', {}, item.nombre),
      h('td', {}, moneda(item.precio)),
      h('td', {}, h('a', { class: 'elim', href: '#', 'aria-label': `Quitar ${item.nombre}`, onclick: (e) => { e.preventDefault(); store.quitar(id, l.uid); pintar(); } },
        (() => { const s = icono('bi-trash-fill', '2em'); s.classList.add('text-danger'); return s; })())));
  });

  contenido.replaceChildren(...[aviso,
    h('table', { class: 'table table-hover table-lg' },
      h('thead', {}, h('tr', {}, ['Código', 'Producto', 'Precios', 'Acción'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, filas)),
    h('div', {}, h('hr'), h('br'), h('h3', { class: 'price-tag text-center' }, '¡¡¡Si estas listo con tu pedido, llama al garzón para solicitarlo!!!'))].filter(Boolean));
}

(async () => {
  await iniciarSesionUI();
  if (!id) {
    mostrarError(contenido, 'Falta el restaurante. Entra desde la lista de restaurantes.');
    return;
  }
  try {
    pintarCabecera(await api.restaurante(id));
  } catch (e) {
    mostrarError(contenido, e.estado === 404 ? 'El restaurante no existe.' : e.message);
    return;
  }
  pintar();
})();
