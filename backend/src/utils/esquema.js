'use strict';

// Validación declarativa de formularios. Cada campo se describe una vez:
//   nombre: { tipo: 'texto', max: 100, requerido: true }
// validar() devuelve { valores, errores }:
//   - "valores" solo contiene campos del esquema (lo demás se ignora: no hay asignación masiva);
//   - "errores" es { campo: "mensaje" } (vacío si todo está bien).
const ARCHIVO = /^[\w.-]{1,120}$/;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

const REGLAS = {
  texto(valor, c) {
    if (typeof valor !== 'string') return { error: 'Debe ser texto.' };
    const t = valor.trim();
    if (t === '') return c.requerido ? { error: 'Este dato es obligatorio.' } : { valor: null };
    if (t.length > c.max) return { error: `Máximo ${c.max} caracteres.` };
    return { valor: t };
  },
  entero(valor, c) {
    if (valor === '' || valor === null) return c.requerido ? { error: 'Este dato es obligatorio.' } : { valor: null };
    const n = typeof valor === 'string' && /^-?\d{1,12}$/.test(valor.trim()) ? Number(valor) : valor;
    if (!Number.isInteger(n)) return { error: 'Debe ser un número entero.' };
    const min = c.min ?? 0;
    if (n < min || n > c.max) return { error: `Debe estar entre ${min} y ${c.max}.` };
    return { valor: n };
  },
  bool(valor) {
    if (typeof valor === 'boolean') return { valor };
    if (valor === 'true' || valor === 1) return { valor: true };
    if (valor === 'false' || valor === 0) return { valor: false };
    return { error: 'Debe ser verdadero o falso.' };
  },
  email(valor, c) {
    const r = REGLAS.texto(valor, { ...c, max: c.max || 100 });
    if (r.error || r.valor === null) return r;
    return EMAIL.test(r.valor) ? r : { error: 'El correo no es válido.' };
  },
  archivo(valor, c) {
    const r = REGLAS.texto(valor, { ...c, max: 120 });
    if (r.error || r.valor === null) return r;
    return ARCHIVO.test(r.valor) && !r.valor.includes('..') ? r : { error: 'Nombre de archivo no válido.' };
  },
};

/**
 * @param esquema  { campo: { tipo, requerido?, max?, min? } }
 * @param cuerpo   objeto recibido del cliente
 * @param parcial  true en actualizaciones: solo se validan los campos presentes
 */
function validar(esquema, cuerpo, { parcial = false } = {}) {
  const valores = {};
  const errores = {};
  const origen = cuerpo && typeof cuerpo === 'object' && !Array.isArray(cuerpo) ? cuerpo : {};
  for (const [campo, c] of Object.entries(esquema)) {
    const presente = Object.prototype.hasOwnProperty.call(origen, campo) && origen[campo] !== undefined;
    if (!presente) {
      if (!parcial && c.requerido) errores[campo] = 'Este dato es obligatorio.';
      else if (!parcial && c.defecto !== undefined) valores[campo] = c.defecto;
      continue;
    }
    const r = REGLAS[c.tipo](origen[campo], c);
    if (r.error) errores[campo] = r.error;
    else valores[campo] = r.valor;
  }
  return { valores, errores };
}

module.exports = { validar };
