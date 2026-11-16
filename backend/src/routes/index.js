'use strict';
const express = require('express');
const documentacion = require('./documentacion');
const publicas = require('./publicas');
const admin = require('./admin');

// Todas las rutas de /api. Orden: índice, panel de administración y rutas públicas.
const router = express.Router();
router.get('/', (req, res) => res.json(documentacion));
router.use('/admin', admin);
router.use('/', publicas);

module.exports = router;
