'use strict';
const { fallar } = require('../utils/respuestas');

/** Exige haber iniciado sesión (401 si no). */
function requiereLogin(req, res, next) {
  if (req.session && req.session.usuario) return next();
  fallar(res, 401, 'Inicia sesión para continuar.');
}

/** Exige rol administrador (401 si no hay sesión, 403 si el usuario no es admin). */
function requiereAdmin(req, res, next) {
  const u = req.session && req.session.usuario;
  if (!u) return fallar(res, 401, 'Inicia sesión para continuar.');
  if (u.rol !== 'admin') return fallar(res, 403, 'No tienes permisos de administrador.');
  next();
}

module.exports = { requiereLogin, requiereAdmin };
