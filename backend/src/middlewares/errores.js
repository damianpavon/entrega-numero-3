'use strict';
const { fallar } = require('../utils/respuestas');

function noEncontrado(req, res) {
  fallar(res, 404, 'Esa dirección de la API no existe. Revisa la lista en GET /api.');
}

// eslint-disable-next-line no-unused-vars
function manejador(err, req, res, next) {
  // Errores del parser de JSON: cuerpo demasiado grande o JSON mal formado.
  if (err.type === 'entity.too.large') return fallar(res, 413, 'La solicitud es demasiado grande.');
  if (err.type === 'entity.parse.failed') return fallar(res, 400, 'El cuerpo de la solicitud no es JSON válido.');
  console.error('[error]', err);
  fallar(res, 500, 'Ocurrió un error inesperado. Inténtalo de nuevo.');
}

module.exports = { noEncontrado, manejador };
