'use strict';

// Todas las respuestas de error de la API tienen el mismo formato:
//   { "error": "Mensaje para la persona", "codigo": "CODIGO_ESTABLE", "detalles": { campo: "mensaje" } }
// "codigo" sirve a los programas (no cambia aunque cambie el texto); "detalles" solo aparece
// cuando hay errores por campo (formularios).
const CODIGOS = {
  400: 'SOLICITUD_INVALIDA',
  401: 'NO_AUTENTICADO',
  403: 'PROHIBIDO',
  404: 'NO_ENCONTRADO',
  409: 'CONFLICTO',
  413: 'SOLICITUD_MUY_GRANDE',
  429: 'DEMASIADOS_INTENTOS',
  500: 'ERROR_INTERNO',
  503: 'NO_DISPONIBLE',
};

function cuerpoError(estado, mensaje, detalles) {
  const cuerpo = { error: mensaje, codigo: CODIGOS[estado] || 'ERROR' };
  if (detalles && Object.keys(detalles).length) cuerpo.detalles = detalles;
  return cuerpo;
}

/** Responde con un error con formato estándar. Uso: return fallar(res, 404, 'No existe.'); */
function fallar(res, estado, mensaje, detalles) {
  return res.status(estado).json(cuerpoError(estado, mensaje, detalles));
}

module.exports = { fallar, cuerpoError };
