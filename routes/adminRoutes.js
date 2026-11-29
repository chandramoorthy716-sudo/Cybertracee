'use strict';

const express = require('express');

function createAdminRouter({ controller, requireAdmin, loginLimiter, adminApiLimiter }) {
  const router = express.Router();

  router.post('/login', loginLimiter, controller.login);
  router.post('/logout', adminApiLimiter, requireAdmin, controller.logout);
  router.get('/registrations', adminApiLimiter, requireAdmin, controller.getRegistrations);
  router.get('/download', adminApiLimiter, requireAdmin, controller.downloadExcel);

  return router;
}

module.exports = {
  createAdminRouter,
};
