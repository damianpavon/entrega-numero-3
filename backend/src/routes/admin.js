'use strict';
const express = require('express');
const Admin = require('../models/administracion');
const crearControladorAdmin = require('../controllers/administracion');
const { requiereAdmin } = require('../middlewares/autenticado');
const a = require('../utils/asincrono');

// Rutas del panel de administración: TODAS exigen rol admin (ver el router.use de abajo).
const c = crearControladorAdmin({ Admin });
const router = express.Router();
router.use(requiereAdmin);

router.get('/restaurantes', a(c.listarRestaurantes));
router.post('/restaurantes', a(c.crearRestaurante));
router.get('/restaurantes/:id', a(c.verRestaurante));
router.put('/restaurantes/:id', a(c.actualizarRestaurante));
router.delete('/restaurantes/:id', a(c.eliminarRestaurante));
router.get('/restaurantes/:id/estructura', a(c.estructura));

router.post('/restaurantes/:id/cartas', a(c.carta.crear));
router.put('/cartas/:id', a(c.carta.actualizar));
router.delete('/cartas/:id', a(c.carta.eliminar));

router.post('/cartas/:id/categorias', a(c.categoria.crear));
router.put('/categorias/:id', a(c.categoria.actualizar));
router.delete('/categorias/:id', a(c.categoria.eliminar));

router.post('/categorias/:id/items', a(c.item.crear));
router.put('/items/:id', a(c.item.actualizar));
router.delete('/items/:id', a(c.item.eliminar));

router.delete('/comentarios/:id', a(c.eliminarComentario));

module.exports = router;
