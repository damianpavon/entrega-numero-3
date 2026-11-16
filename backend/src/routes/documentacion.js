'use strict';

// Lista legible de la API: se muestra en GET /api (sirve de documentación rápida).
// acceso: "público", "sesión" (usuario con sesión) o "admin" (rol administrador).
const RUTAS = [
  ['GET', '/api/live', 'público', 'Estado del servicio (no consulta la base de datos).'],
  ['GET', '/api/health', 'público', 'Estado del servicio y de la base de datos.'],
  ['GET', '/api/sesion', 'público', 'Usuario actual y token CSRF (se envía en la cabecera X-CSRF-Token al modificar datos).'],
  ['POST', '/api/login', 'público', 'Inicia sesión. Cuerpo: { email, password }.'],
  ['POST', '/api/logout', 'sesión', 'Cierra la sesión.'],
  ['GET', '/api/restaurantes', 'público', 'Lista de restaurantes.'],
  ['GET', '/api/restaurantes/:id', 'público', 'Datos de un restaurante.'],
  ['GET', '/api/restaurantes/:id/carta', 'público', 'Cartas, categorías, productos y destacados visibles.'],
  ['GET', '/api/restaurantes/:id/items?ids=1,2', 'público', 'Precios vigentes de los productos del pedido.'],
  ['GET', '/api/restaurantes/:id/comentarios', 'público', 'Comentarios del restaurante.'],
  ['POST', '/api/restaurantes/:id/comentarios', 'sesión', 'Publica un comentario. Cuerpo: { comentario }.'],
  ['GET', '/api/admin/restaurantes', 'admin', 'Lista completa de restaurantes (con RUT y dirección).'],
  ['POST', '/api/admin/restaurantes', 'admin', 'Crea un restaurante con su dirección.'],
  ['GET', '/api/admin/restaurantes/:id', 'admin', 'Datos completos de un restaurante.'],
  ['PUT', '/api/admin/restaurantes/:id', 'admin', 'Modifica un restaurante (solo los campos enviados).'],
  ['DELETE', '/api/admin/restaurantes/:id', 'admin', 'Elimina un restaurante (borrado lógico).'],
  ['GET', '/api/admin/restaurantes/:id/estructura', 'admin', 'Cartas, categorías y productos, incluidos los ocultos.'],
  ['POST', '/api/admin/restaurantes/:id/cartas', 'admin', 'Crea una carta.'],
  ['PUT', '/api/admin/cartas/:id', 'admin', 'Modifica una carta.'],
  ['DELETE', '/api/admin/cartas/:id', 'admin', 'Elimina una carta.'],
  ['POST', '/api/admin/cartas/:id/categorias', 'admin', 'Crea una categoría dentro de una carta.'],
  ['PUT', '/api/admin/categorias/:id', 'admin', 'Modifica una categoría.'],
  ['DELETE', '/api/admin/categorias/:id', 'admin', 'Elimina una categoría.'],
  ['POST', '/api/admin/categorias/:id/items', 'admin', 'Crea un producto dentro de una categoría.'],
  ['PUT', '/api/admin/items/:id', 'admin', 'Modifica un producto.'],
  ['DELETE', '/api/admin/items/:id', 'admin', 'Elimina un producto.'],
  ['DELETE', '/api/admin/comentarios/:id', 'admin', 'Elimina un comentario.'],
];

module.exports = {
  nombre: 'API Carta Digital PNK',
  formato: 'JSON. Los errores siempre tienen la forma { error, codigo, detalles? }.',
  rutas: RUTAS.map(([metodo, ruta, acceso, descripcion]) => ({ metodo, ruta, acceso, descripcion })),
};
