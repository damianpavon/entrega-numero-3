'use strict';
const pool = require('../db/pool');

// MODELO del panel de administración. Igual que el resto: SQL parametrizado.
// Los NOMBRES de tablas y columnas salen solo de las constantes de este archivo
// (nunca del usuario); lo que escribe el usuario viaja siempre como parámetro ($1, $2...).

// Entidades hijas del restaurante. "padre" es la tabla a la que pertenecen.
const ENTIDADES = {
  carta: {
    tabla: 'cartas', borrado: 'eliminada', modificado: 'actualizada',
    columnas: ['nombre', 'orden', 'visible', 'foto'],
    padre: { columna: 'restaurantes_id', tabla: 'restaurantes', borrado: 'eliminado' },
  },
  categoria: {
    tabla: 'categorias', borrado: 'eliminado', modificado: 'actualizado',
    columnas: ['nombre', 'orden', 'visible', 'foto'],
    padre: { columna: 'cartas_id', tabla: 'cartas', borrado: 'eliminada' },
  },
  item: {
    tabla: 'items', borrado: 'eliminado', modificado: 'actualizado',
    columnas: ['nombre', 'descripcion', 'tiempo', 'observaciones', 'precio', 'visible', 'destacado', 'puntuacion', 'foto', 'orden'],
    padre: { columna: 'categorias_id', tabla: 'categorias', borrado: 'eliminado' },
  },
};

function entidad(nombre) {
  const e = ENTIDADES[nombre];
  if (!e) throw new Error(`Entidad desconocida: ${nombre}`);
  return e;
}

/** Solo deja pasar columnas conocidas de la entidad (defensa extra contra asignación masiva). */
function columnasValidas(e, valores) {
  return Object.keys(valores).filter((c) => e.columnas.includes(c));
}

async function existePadre(nombre, padreId) {
  const { padre } = entidad(nombre);
  const { rows } = await pool.query(`SELECT 1 FROM ${padre.tabla} WHERE id = $1 AND ${padre.borrado} IS NULL`, [padreId]);
  return rows.length > 0;
}

/** Inserta una carta / categoría / producto dentro de su padre. Devuelve la fila creada. */
async function crear(nombre, padreId, valores) {
  const e = entidad(nombre);
  const cols = columnasValidas(e, valores);
  const campos = [e.padre.columna, ...cols];
  const params = [padreId, ...cols.map((c) => valores[c])];
  const marcas = params.map((_, i) => `$${i + 1}`);
  const { rows } = await pool.query(
    `INSERT INTO ${e.tabla} (${campos.join(', ')}) VALUES (${marcas.join(', ')}) RETURNING *`,
    params
  );
  return limpiar(e, rows[0]);
}

async function actualizar(nombre, id, valores) {
  const e = entidad(nombre);
  const cols = columnasValidas(e, valores);
  if (!cols.length) return buscar(nombre, id);
  const sets = cols.map((c, i) => `${c} = $${i + 1}`);
  const params = [...cols.map((c) => valores[c]), id];
  const { rows } = await pool.query(
    `UPDATE ${e.tabla} SET ${sets.join(', ')}, ${e.modificado} = now()
      WHERE id = $${params.length} AND ${e.borrado} IS NULL RETURNING *`,
    params
  );
  return rows[0] ? limpiar(e, rows[0]) : null;
}

async function buscar(nombre, id) {
  const e = entidad(nombre);
  const { rows } = await pool.query(`SELECT * FROM ${e.tabla} WHERE id = $1 AND ${e.borrado} IS NULL`, [id]);
  return rows[0] ? limpiar(e, rows[0]) : null;
}

/** Borrado lógico (como el sistema original): el registro queda guardado con fecha de eliminación. */
async function eliminar(nombre, id) {
  const e = entidad(nombre);
  const { rowCount } = await pool.query(
    `UPDATE ${e.tabla} SET ${e.borrado} = now() WHERE id = $1 AND ${e.borrado} IS NULL`,
    [id]
  );
  return rowCount > 0;
}

function limpiar(e, fila) {
  const { [e.borrado]: _b, [e.modificado]: _m, ...resto } = fila;
  return resto;
}

// ---------------------------------------------------------------- Restaurantes

const SELECT_RESTAURANTE = `
  SELECT r.id, r.rut, r.nombre, r.fono, r.email, r.foto,
         d.calle, d.numero, d.comuna, d.region
    FROM restaurantes r
    JOIN direcciones d ON d.id = r.direcciones_id`;

async function listarRestaurantes() {
  const { rows } = await pool.query(`${SELECT_RESTAURANTE} WHERE r.eliminado IS NULL ORDER BY r.nombre`);
  return rows;
}

async function buscarRestaurante(id) {
  const { rows } = await pool.query(`${SELECT_RESTAURANTE} WHERE r.id = $1 AND r.eliminado IS NULL`, [id]);
  return rows[0] || null;
}

// Crear / modificar un restaurante toca DOS tablas (restaurante y dirección). Cada operación es UNA
// sola sentencia SQL (con WITH), así PostgreSQL la ejecuta completa o no la ejecuta: no puede quedar
// una dirección sin restaurante ni datos a medio guardar.
async function crearRestaurante(v) {
  const { rows } = await pool.query(
    `WITH d AS (
       INSERT INTO direcciones (calle, numero, comuna, region) VALUES ($1, $2, $3, $4) RETURNING id
     )
     INSERT INTO restaurantes (rut, nombre, fono, email, foto, direcciones_id)
     SELECT $5, $6, $7, $8, $9, d.id FROM d
     RETURNING id`,
    [v.calle, v.numero, v.comuna, v.region ?? null, v.rut, v.nombre, v.fono, v.email ?? null, v.foto ?? null]
  );
  return buscarRestaurante(rows[0].id);
}

const COLUMNAS_RESTAURANTE = ['rut', 'nombre', 'fono', 'email', 'foto'];
const COLUMNAS_DIRECCION = ['calle', 'numero', 'comuna', 'region'];

async function actualizarRestaurante(id, v) {
  const tiene = (k) => Object.prototype.hasOwnProperty.call(v, k);
  const colsR = COLUMNAS_RESTAURANTE.filter(tiene);
  const colsD = COLUMNAS_DIRECCION.filter(tiene);
  if (!(await buscarRestaurante(id))) return null;
  if (!colsR.length && !colsD.length) return buscarRestaurante(id);

  const params = [];
  const marca = (valor) => { params.push(valor); return `$${params.length}`; };
  const setR = colsR.map((k) => `${k} = ${marca(v[k])}`).join(', ');
  const setD = colsD.map((k) => `${k} = ${marca(v[k])}`).join(', ');
  const pid = marca(id);

  let sql;
  if (colsR.length && colsD.length) {
    sql = `WITH r AS (UPDATE restaurantes SET ${setR}, actualizado = now() WHERE id = ${pid} AND eliminado IS NULL RETURNING direcciones_id)
           UPDATE direcciones SET ${setD}, actualizado = now() WHERE id IN (SELECT direcciones_id FROM r)`;
  } else if (colsR.length) {
    sql = `UPDATE restaurantes SET ${setR}, actualizado = now() WHERE id = ${pid} AND eliminado IS NULL`;
  } else {
    sql = `UPDATE direcciones SET ${setD}, actualizado = now()
            WHERE id = (SELECT direcciones_id FROM restaurantes WHERE id = ${pid} AND eliminado IS NULL)`;
  }
  await pool.query(sql, params);
  return buscarRestaurante(id);
}

async function eliminarRestaurante(id) {
  const { rowCount } = await pool.query(
    'UPDATE restaurantes SET eliminado = now() WHERE id = $1 AND eliminado IS NULL',
    [id]
  );
  return rowCount > 0;
}

// ------------------------------------------------------------------ Estructura

/** Cartas -> categorías -> productos de un restaurante, INCLUIDOS los ocultos (para administrarlos). */
async function estructura(restauranteId) {
  const { rows } = await pool.query(
    `SELECT c.id AS carta_id, c.nombre AS carta_nombre, c.orden AS carta_orden, c.visible AS carta_visible,
            k.id AS cat_id, k.nombre AS cat_nombre, k.orden AS cat_orden, k.visible AS cat_visible,
            i.id AS item_id, i.nombre AS item_nombre, i.descripcion, i.observaciones, i.tiempo,
            i.precio, i.visible AS item_visible, i.destacado, i.puntuacion, i.foto, i.orden AS item_orden
       FROM cartas c
       LEFT JOIN categorias k ON k.cartas_id = c.id AND k.eliminado IS NULL
       LEFT JOIN items i      ON i.categorias_id = k.id AND i.eliminado IS NULL
      WHERE c.restaurantes_id = $1 AND c.eliminada IS NULL
      ORDER BY c.orden NULLS LAST, c.id, k.orden NULLS LAST, k.id, i.orden NULLS LAST, i.id`,
    [restauranteId]
  );
  return armarEstructura(rows);
}

function armarEstructura(rows) {
  const cartas = new Map();
  for (const r of rows) {
    if (!cartas.has(r.carta_id)) {
      cartas.set(r.carta_id, { id: r.carta_id, nombre: r.carta_nombre, orden: r.carta_orden, visible: r.carta_visible, categorias: new Map() });
    }
    const carta = cartas.get(r.carta_id);
    if (r.cat_id === null) continue;
    if (!carta.categorias.has(r.cat_id)) {
      carta.categorias.set(r.cat_id, { id: r.cat_id, nombre: r.cat_nombre, orden: r.cat_orden, visible: r.cat_visible, items: [] });
    }
    if (r.item_id === null) continue;
    carta.categorias.get(r.cat_id).items.push({
      id: r.item_id, nombre: r.item_nombre, descripcion: r.descripcion, observaciones: r.observaciones,
      tiempo: r.tiempo, precio: r.precio, visible: r.item_visible, destacado: r.destacado,
      puntuacion: r.puntuacion, foto: r.foto, orden: r.item_orden,
    });
  }
  return [...cartas.values()].map((c) => ({ ...c, categorias: [...c.categorias.values()] }));
}

// ----------------------------------------------------------------- Comentarios

async function eliminarComentario(id) {
  const { rowCount } = await pool.query('DELETE FROM comentarios WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = {
  ENTIDADES, existePadre, crear, actualizar, eliminar, buscar,
  listarRestaurantes, buscarRestaurante, crearRestaurante, actualizarRestaurante, eliminarRestaurante,
  estructura, armarEstructura, eliminarComentario,
};
