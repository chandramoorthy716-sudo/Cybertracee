'use strict';

const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { generateRegistrationsWorkbook } = require('../services/excelService');

// Precomputed valid bcrypt hash used only to equalize timing when username does not match
const DUMMY_BCRYPT_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKcEeO6v7bV9E1v7h8M9G2r1x4T8F9xY7K1qK';

function constantTimeEquals(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a)).digest();
  const hashB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function createAdminController({ config, registrationService, sessionService }) {
  async function login(req, res, next) {
    try {
      const { username, password } = req.body || {};

      if (
        typeof username !== 'string'
        || typeof password !== 'string'
        || !username.trim()
        || !password
        || username.length > 100
        || password.length > 200
      ) {
        return res.status(400).json({
          ok: false,
          message: 'Username and password are required.',
        });
      }

      const cleanUsername = username.trim();
      const userMatches = constantTimeEquals(cleanUsername, config.adminUsername);
      const targetHash = userMatches ? config.adminPasswordHash : DUMMY_BCRYPT_HASH;
      const passwordMatches = await bcrypt.compare(password, targetHash);

      if (!userMatches || !passwordMatches) {
        console.warn('[Admin] Failed login attempt');
        return res.status(401).json({
          ok: false,
          message: 'Invalid username or password.',
        });
      }

      const token = sessionService.issueToken(config.adminUsername);
      console.info('[Admin] Login succeeded');

      return res.status(200).json({
        ok: true,
        token,
      });
    } catch (err) {
      return next(err);
    }
  }

  function logout(req, res) {
    if (req.admin && req.admin.jti) {
      sessionService.revokeToken(req.admin.jti, req.admin.exp);
    }
    console.info('[Admin] Logged out');
    return res.status(200).json({
      ok: true,
      message: 'Logged out successfully.',
    });
  }

  async function getRegistrations(req, res, next) {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const result = await registrationService.listRegistrations(q);

      return res.status(200).json({
        ok: true,
        total: result.total,
        count: result.count,
        rows: result.rows,
      });
    } catch (err) {
      return next(err);
    }
  }

  async function downloadExcel(_req, res, next) {
    try {
      const registrations = await registrationService.getAllRegistrationsForExport();
      const buffer = await generateRegistrationsWorkbook(registrations);

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="CyberTrace_Registrations.xlsx"'
      );
      res.setHeader('Cache-Control', 'no-store');

      return res.status(200).send(buffer);
    } catch (err) {
      return next(err);
    }
  }

  return {
    login,
    logout,
    getRegistrations,
    downloadExcel,
  };
}

module.exports = {
  createAdminController,
};
