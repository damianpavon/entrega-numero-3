'use strict';
const { enteroPositivo } = require('../utils/validacion');
const { validar } = require('../utils/esquema');
const { fallar } = require('../utils/respuestas');

// Formularios del panel de administración, descritos una sola vez (ver utils/esquema.js).
const ORDEN = { tipo: 'entero', max: 9999 };
const ESQUEMAS = {
  restaurante: {
    rut: { tipo: 'texto', max: 11, requerido: true },
    nombre: { tipo: 'texto', max: 200, requerido: true },
    fono: { tipo: 'texto', max: 45, requerido: true },
    email: { tipo: 'email', max: 100 },
    foto: { tipo: 'archivo' },
    calle: { tipo: 'texto', max: 100, requerido: true },
    numero: { tipo: 'texto', max: 15, requerido: true },
    comuna: { tipo: 'texto', max: 100, requerido: true },
    region: { tipo: 'texto', max: 100 },
  },
  carta: {
    nombre: { tipo: 'texto', max: 45, requerido: true },
    orden: ORDEN,
    visible: { tipo: 'bool', defecto: true },
    foto: { tipo: 'archivo' },
  },
  categoria: {
    nombre: { tipo: 'texto', max: 100, requerido: true },
    orden: ORDEN,
    visible: { tipo: 'bool', defecto: true },
    foto: { tipo: 'archivo' },
  },
  item: {
    nombre: { tipo: 'texto', max: 100, requerido: true },
    descripcion: { tipo: 'texto', max: 300 },
    observaciones: { tipo: 'texto', max: 300 },
    tiempo: { tipo: 'texto', max: 100 },
    precio: { tipo: 'entero', max: 10000000, requerido: true },
    puntuacion: { tipo: 'entero', max: 5, defecto: 0 },
    visible: { tipo: 'bool', defecto: true },
    destacado: { tipo: 'bool', defecto: false },
    foto: { tipo: 'archivo' },
    orden: ORDEN,
  },
};

// Textos para los mensajes de error ("La carta no existe.").
const ETIQUETA = { restaurante: 'El restaurante', carta: 'La carta', categoria: 'La categoría', item: 'El producto', comentario: 'El comentario' };
const PADRE = { carta: 'restaurante', categoria: 'carta', item: 'categoria' };

module.exports = function crearControladorAdmin({ Admin }) {
  const noExiste = (res, que) => fallar(res, 404, `${ETIQUETA[que]} no existe.`);

  /** Valida el cuerpo; si hay errores responde 400 con el detalle por campo y devuelve null. */
  function valores(req, res, que, parcial) {
    const { valores: v, errores } = validar(ESQUEMAS[que], req.body, { parcial });
    if (Object.keys(errores).length) {
      fallar(res, 400, 'Revisa los datos del formulario.', errores);
      return null;
    }
    return v;
  }

  function id(req, res, que) {
    const n = enteroPositivo(req.params.id);
    if (!n) noExiste(res, que);
    return n;
  }

  // ---- Restaurantes
  const listarRestaurantes = async (req, res) => res.json(await Admin.listarRestaurantes());

  async function verRestaurante(req, res) {
    const n = id(req, res, 'restaurante');
    if (!n) return;
    const r = await Admin.buscarRestaurante(n);
    if (!r) return noExiste(res, 'restaurante');
    res.json(r);
  }

  async function crearRestaurante(req, res) {
    const v = valores(req, res, 'restaurante', false);
    if (!v) return;
    res.status(201).json(await Admin.crearRestaurante(v));
  }

  async function actualizarRestaurante(req, res) {
    const n = id(req, res, 'restaurante');
    if (!n) return;
    const v = valores(req, res, 'restaurante', true);
    if (!v) return;
    const r = await Admin.actualizarRestaurante(n, v);
    if (!r) return noExiste(res, 'restaurante');
    res.json(r);
  }

  async function eliminarRestaurante(req, res) {
    const n = id(req, res, 'restaurante');
    if (!n) return;
    if (!(await Admin.eliminarRestaurante(n))) return noExiste(res, 'restaurante');
    res.json({ ok: true });
  }

  async function estructura(req, res) {
    const n = id(req, res, 'restaurante');
    if (!n) return;
    if (!(await Admin.buscarRestaurante(n))) return noExiste(res, 'restaurante');
    res.json({ cartas: await Admin.estructura(n) });
  }

  // ---- Cartas, categorías y productos (misma lógica, cambia la entidad)
  const hijo = (que) => ({
    async crear(req, res) {
      const padre = id(req, res, PADRE[que]);
      if (!padre) return;
      if (!(await Admin.existePadre(que, padre))) return noExiste(res, PADRE[que]);
      const v = valores(req, res, que, false);
      if (!v) return;
      res.status(201).json(await Admin.crear(que, padre, v));
    },
    async actualizar(req, res) {
      const n = id(req, res, que);
      if (!n) return;
      const v = valores(req, res, que, true);
      if (!v) return;
      const fila = await Admin.actualizar(que, n, v);
      if (!fila) return noExiste(res, que);
      res.json(fila);
    },
    async eliminar(req, res) {
      const n = id(req, res, que);
      if (!n) return;
      if (!(await Admin.eliminar(que, n))) return noExiste(res, que);
      res.json({ ok: true });
    },
  });

  // ---- Comentarios (moderación)
  async function eliminarComentario(req, res) {
    const n = id(req, res, 'comentario');
    if (!n) return;
    if (!(await Admin.eliminarComentario(n))) return noExiste(res, 'comentario');
    res.json({ ok: true });
  }

  return {
    listarRestaurantes, verRestaurante, crearRestaurante, actualizarRestaurante, eliminarRestaurante, estructura,
    carta: hijo('carta'), categoria: hijo('categoria'), item: hijo('item'),
    eliminarComentario,
  };
};
