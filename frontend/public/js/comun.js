// Barra de sesión que aparece arriba en TODAS las páginas (igual que el diseño original):
// formulario "Ingresar" cuando no hay sesión, y "Bienvenido: nombre - Cerrar Sesión" cuando la hay.
import { h } from './dom.js';
import { api } from './api.js';

let usuario = null;
const oyentes = [];

export const usuarioActual = () => usuario;
/** Registra una función que se llama cada vez que alguien inicia o cierra sesión. */
export const alCambiarSesion = (fn) => oyentes.push(fn);

/** Id numérico de la URL (?id=3) o null si falta o no es válido. */
export function idDeLaUrl() {
  const v = new URLSearchParams(location.search).get('id');
  return v && /^\d{1,9}$/.test(v) && Number(v) > 0 ? Number(v) : null;
}

function cambiar(nuevo) {
  usuario = nuevo;
  pintar();
  oyentes.forEach((fn) => fn(usuario));
}

function pintar(error = '', correoPrevio = '') {
  const barra = document.getElementById('barra-sesion');
  if (!barra) return;
  barra.replaceChildren();

  if (usuario) {
    const salir = h('a', { href: '#', onclick: async (e) => {
      e.preventDefault();
      try { await api.logout(); } catch { /* aunque falle, se muestra como cerrada */ }
      cambiar(null);
    } }, 'Cerrar Sesión');
    barra.append(h('span', {}, 'Bienvenido :', usuario.nombre, ' - ', salir,
      usuario.rol === 'admin' ? [' - ', h('a', { href: 'admin.html' }, 'Administración')] : null));
    return;
  }

  const correo = h('input', { type: 'email', class: 'form-control', name: 'email', placeholder: 'Correo', autocomplete: 'username', required: true, maxlength: 255, 'aria-label': 'Correo', value: correoPrevio });
  const clave = h('input', { type: 'password', class: 'form-control', name: 'password', placeholder: 'Contraseña', autocomplete: 'current-password', required: true, maxlength: 200, 'aria-label': 'Contraseña' });
  const boton = h('button', { type: 'submit', class: 'btn btn-outline-primary my-2 my-sm-0' }, 'Ingresar');
  const form = h('form', { class: 'form-inline', role: 'search' },
    h('div', { class: 'form-group' },
      h('div', { class: 'input-group-prepend' }, h('span', { class: 'input-group-text' }, '@')),
      correo),
    h('div', { class: 'form-group' }, clave),
    boton,
    error ? h('span', { class: 'text-danger ml-2', role: 'alert' }, error) : null);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    boton.disabled = true;
    try {
      cambiar(await api.login(correo.value, clave.value));
    } catch (err) {
      pintar(err.message, correo.value); // se conserva el correo escrito
      const campo = document.querySelector('#barra-sesion input[name=password]');
      if (campo) campo.focus();
    }
  });
  barra.append(form);
}

/** Obtiene la sesión actual del servidor y dibuja la barra. Devuelve el usuario (o null). */
export async function iniciarSesionUI() {
  try {
    usuario = await api.sesion();
  } catch {
    usuario = null;
  }
  pintar();
  return usuario;
}

/** Mensaje de error visible dentro de un contenedor (cuando falla la API). */
export function mostrarError(contenedor, mensaje) {
  contenedor.replaceChildren(h('div', { class: 'alert alert-danger text-center', role: 'alert' }, mensaje));
}
