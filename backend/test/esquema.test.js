'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { validar } = require('../src/utils/esquema');
const { fallar, cuerpoError } = require('../src/utils/respuestas');
const { crearRes } = require('./ayudas');

const ESQ = {
  nombre: { tipo: 'texto', max: 10, requerido: true },
  precio: { tipo: 'entero', max: 1000, requerido: true },
  visible: { tipo: 'bool', defecto: true },
  email: { tipo: 'email' },
  foto: { tipo: 'archivo' },
  nota: { tipo: 'texto', max: 5 },
};

test('validar: datos correctos, recorta textos, aplica defectos y ignora campos desconocidos', () => {
  const { valores, errores } = validar(ESQ, { nombre: '  Pizza ', precio: '500', admin: true, rol: 'admin' });
  assert.deepStrictEqual(errores, {});
  assert.deepStrictEqual(valores, { nombre: 'Pizza', precio: 500, visible: true });
});

test('validar: errores por campo', () => {
  const { errores } = validar(ESQ, { nombre: '', precio: -1, visible: 'tal vez', email: 'no-correo', foto: '../x.jpg', nota: 'demasiado' });
  assert.deepStrictEqual(Object.keys(errores).sort(), ['email', 'foto', 'nombre', 'nota', 'precio', 'visible']);
});

test('validar: tipos inesperados (objetos, arreglos, números como texto) se rechazan', () => {
  assert.ok(validar(ESQ, { nombre: { $ne: 1 }, precio: 5 }).errores.nombre);
  assert.ok(validar(ESQ, { nombre: 'a', precio: [1] }).errores.precio);
  assert.ok(validar(ESQ, { nombre: 'a', precio: 1.5 }).errores.precio);
  assert.ok(validar(ESQ, { nombre: 'a', precio: 1001 }).errores.precio);
  assert.deepStrictEqual(Object.keys(validar(ESQ, null).errores).sort(), ['nombre', 'precio']);
  assert.deepStrictEqual(Object.keys(validar(ESQ, [1, 2]).errores).sort(), ['nombre', 'precio']);
});

test('validar parcial: solo revisa lo que llega y no pone defectos', () => {
  const { valores, errores } = validar(ESQ, { precio: 20 }, { parcial: true });
  assert.deepStrictEqual(errores, {});
  assert.deepStrictEqual(valores, { precio: 20 });
  assert.ok(validar(ESQ, { precio: 'x' }, { parcial: true }).errores.precio);
});

test('validar: texto vacío opcional pasa a null; boolean acepta true/false', () => {
  assert.strictEqual(validar(ESQ, { nombre: 'a', precio: 1, nota: '  ' }).valores.nota, null);
  assert.strictEqual(validar(ESQ, { nombre: 'a', precio: 1, visible: false }).valores.visible, false);
  assert.strictEqual(validar(ESQ, { nombre: 'a', precio: 1, foto: 'item1.jpg' }).valores.foto, 'item1.jpg');
});

test('fallar: formato estándar { error, codigo, detalles }', () => {
  const res = crearRes();
  fallar(res, 400, 'Mal.', { campo: 'Falta.' });
  assert.strictEqual(res.code, 400);
  assert.deepStrictEqual(res.body, { error: 'Mal.', codigo: 'SOLICITUD_INVALIDA', detalles: { campo: 'Falta.' } });
  assert.deepStrictEqual(cuerpoError(404, 'No.'), { error: 'No.', codigo: 'NO_ENCONTRADO' });
});
