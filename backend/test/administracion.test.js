'use strict';
const test = require('node:test');
const assert = require('node:assert');
// El modelo importa "pg" (dependencia): se usa uno falso para probar la función pura armarEstructura.
const Module = require('module');
const cargaOriginal = Module._load;
Module._load = function (request, ...resto) {
  if (request === 'pg') return { Pool: class { on() {} } };
  return cargaOriginal.call(this, request, ...resto);
};
const crearAdmin = require('../src/controllers/administracion');
const { requiereAdmin, requiereLogin } = require('../src/middlewares/autenticado');
const { armarEstructura } = require('../src/models/administracion');
const { crearReq, crearRes } = require('./ayudas');

function fakeAdmin(extra = {}) {
  const llamadas = [];
  const registra = (n, r) => async (...a) => { llamadas.push([n, ...a]); return typeof r === 'function' ? r(...a) : r; };
  return {
    llamadas,
    existePadre: registra('existePadre', true),
    crear: registra('crear', (que, padre, v) => ({ id: 9, ...v })),
    actualizar: registra('actualizar', (que, id, v) => (id === 1 ? { id, ...v } : null)),
    eliminar: registra('eliminar', (que, id) => id === 1),
    crearRestaurante: registra('crearRestaurante', (v) => ({ id: 4, ...v })),
    actualizarRestaurante: registra('actualizarRestaurante', (id, v) => (id === 1 ? { id, ...v } : null)),
    eliminarRestaurante: registra('eliminarRestaurante', (id) => id === 1),
    buscarRestaurante: registra('buscarRestaurante', (id) => (id === 1 ? { id } : null)),
    listarRestaurantes: registra('listarRestaurantes', [{ id: 1 }]),
    estructura: registra('estructura', [{ id: 1, categorias: [] }]),
    eliminarComentario: registra('eliminarComentario', (id) => id === 1),
    ...extra,
  };
}

const RESTAURANTE_OK = { rut: '1-9', nombre: 'Casa', fono: '123', calle: 'Sur', numero: '5', comuna: 'La Serena' };

test('requiereAdmin: 401 sin sesión, 403 si no es admin, pasa si es admin', () => {
  for (const [usuario, codigo] of [[undefined, 401], [{ id: 1, rol: 'cliente' }, 403]]) {
    const res = crearRes();
    let paso = false;
    requiereAdmin(crearReq({ session: usuario ? { usuario } : {} }), res, () => { paso = true; });
    assert.ok(!paso);
    assert.strictEqual(res.code, codigo);
    assert.ok(res.body.codigo);
  }
  let paso = false;
  requiereAdmin(crearReq({ session: { usuario: { id: 1, rol: 'admin' } } }), crearRes(), () => { paso = true; });
  assert.ok(paso);
  // requiereLogin sigue aceptando a cualquier usuario con sesión
  paso = false;
  requiereLogin(crearReq({ session: { usuario: { id: 2, rol: 'cliente' } } }), crearRes(), () => { paso = true; });
  assert.ok(paso);
});

test('crear restaurante: valida y responde 201', async () => {
  const a = fakeAdmin();
  const c = crearAdmin({ Admin: a });
  let res = crearRes();
  await c.crearRestaurante(crearReq({ method: 'POST', body: { ...RESTAURANTE_OK, admin: true } }), res);
  assert.strictEqual(res.code, 201);
  assert.strictEqual(res.body.nombre, 'Casa');
  assert.ok(!('admin' in res.body));

  res = crearRes();
  await c.crearRestaurante(crearReq({ method: 'POST', body: { nombre: 'x' } }), res);
  assert.strictEqual(res.code, 400);
  assert.ok(res.body.detalles.rut && res.body.detalles.calle);
  assert.strictEqual(a.llamadas.filter((l) => l[0] === 'crearRestaurante').length, 1);
});

test('actualizar y eliminar restaurante: 404 si no existe o el id es raro', async () => {
  const c = crearAdmin({ Admin: fakeAdmin() });
  let res = crearRes();
  await c.actualizarRestaurante(crearReq({ params: { id: '1' }, body: { nombre: 'Nuevo' } }), res);
  assert.deepStrictEqual(res.body, { id: 1, nombre: 'Nuevo' });
  for (const id of ['2', 'abc', '1;DROP TABLE x']) {
    res = crearRes();
    await c.eliminarRestaurante(crearReq({ params: { id } }), res);
    assert.strictEqual(res.code, 404, id);
  }
  res = crearRes();
  await c.eliminarRestaurante(crearReq({ params: { id: '1' } }), res);
  assert.deepStrictEqual(res.body, { ok: true });
});

test('productos: crea dentro de su categoría, valida precio y aplica valores por defecto', async () => {
  const a = fakeAdmin();
  const c = crearAdmin({ Admin: a });
  let res = crearRes();
  await c.item.crear(crearReq({ params: { id: '3' }, body: { nombre: 'Pizza', precio: 5500 } }), res);
  assert.strictEqual(res.code, 201);
  assert.deepStrictEqual(a.llamadas.find((l) => l[0] === 'crear').slice(1), ['item', 3, { nombre: 'Pizza', precio: 5500, puntuacion: 0, visible: true, destacado: false }]);

  for (const precio of [-5, 'gratis', 1e9, 10.5, null]) {
    res = crearRes();
    await c.item.crear(crearReq({ params: { id: '3' }, body: { nombre: 'X', precio } }), res);
    assert.strictEqual(res.code, 400, String(precio));
    assert.ok(res.body.detalles.precio);
  }
});

test('crear hijo: 404 si el padre no existe y no inserta nada', async () => {
  const a = fakeAdmin({ existePadre: async () => false });
  const c = crearAdmin({ Admin: a });
  const res = crearRes();
  await c.carta.crear(crearReq({ params: { id: '77' }, body: { nombre: 'Vinos' } }), res);
  assert.strictEqual(res.code, 404);
  assert.match(res.body.error, /restaurante/i);
  assert.ok(!a.llamadas.some((l) => l[0] === 'crear'));
});

test('actualizar parcial: solo cambia los campos enviados y no acepta campos ajenos', async () => {
  const a = fakeAdmin();
  const c = crearAdmin({ Admin: a });
  const res = crearRes();
  await c.item.actualizar(crearReq({ params: { id: '1' }, body: { precio: 900, categorias_id: 99, eliminado: null } }), res);
  assert.deepStrictEqual(a.llamadas.find((l) => l[0] === 'actualizar').slice(1), ['item', 1, { precio: 900 }]);
});

test('estructura y comentarios', async () => {
  const c = crearAdmin({ Admin: fakeAdmin() });
  let res = crearRes();
  await c.estructura(crearReq({ params: { id: '1' } }), res);
  assert.deepStrictEqual(Object.keys(res.body), ['cartas']);
  res = crearRes();
  await c.estructura(crearReq({ params: { id: '5' } }), res);
  assert.strictEqual(res.code, 404);
  res = crearRes();
  await c.eliminarComentario(crearReq({ params: { id: '9' } }), res);
  assert.strictEqual(res.code, 404);
});

test('armarEstructura incluye ocultos y agrupa carta > categoría > producto', () => {
  const filas = [
    { carta_id: 1, carta_nombre: 'A', carta_orden: 1, carta_visible: false, cat_id: 2, cat_nombre: 'C', cat_orden: null, cat_visible: false, item_id: 3, item_nombre: 'P', precio: 10, item_visible: false, destacado: true },
    { carta_id: 1, carta_nombre: 'A', carta_orden: 1, carta_visible: false, cat_id: 2, cat_nombre: 'C', cat_orden: null, cat_visible: false, item_id: 4, item_nombre: 'Q', precio: 20, item_visible: true, destacado: false },
    { carta_id: 5, carta_nombre: 'Vacía', carta_orden: 2, carta_visible: true, cat_id: null, item_id: null },
  ];
  const r = armarEstructura(filas);
  assert.strictEqual(r.length, 2);
  assert.strictEqual(r[0].visible, false);
  assert.deepStrictEqual(r[0].categorias[0].items.map((i) => i.id), [3, 4]);
  assert.strictEqual(r[0].categorias[0].items[0].visible, false);
  assert.deepStrictEqual(r[1].categorias, []);
});
