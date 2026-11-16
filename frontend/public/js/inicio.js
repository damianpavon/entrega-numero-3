// Página de inicio: lista de restaurantes (el original entraba directo con ?id= desde un QR).
import { h } from './dom.js';
import { api } from './api.js';
import { iniciarSesionUI, mostrarError } from './comun.js';

const lista = document.getElementById('lista-restaurantes');

function tarjeta(r) {
  return h('div', { class: 'col-lg-6' },
    h('div', { class: 'media align-items-center food-card' },
      h('img', { class: 'mr-3 mr-sm-4', src: 'img/logo_empresa_comodin.png', alt: '', width: 120 }),
      h('div', { class: 'media-body' },
        h('div', { class: 'd-flex justify-content-between food-card-title' }, h('h4', {}, r.nombre)),
        h('p', {}, r.comuna),
        h('a', { class: 'button float-right', href: `carta.html?id=${r.id}` }, 'Ver carta'))));
}

(async () => {
  await iniciarSesionUI();
  try {
    const restaurantes = await api.restaurantes();
    if (!restaurantes.length) {
      lista.append(h('div', { class: 'col-lg-12 centrado' }, h('h4', {}, 'No hay restaurantes para mostrar')));
      return;
    }
    lista.append(...restaurantes.map(tarjeta));
  } catch (e) {
    mostrarError(lista, e.message);
  }
})();
