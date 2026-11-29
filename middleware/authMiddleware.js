'use strict';

const { UnauthorizedError } = require('../utils/errors');

function createAuthMiddleware(sessionService) {
  return function requireAdmin(req, _res, next) {
    const authHeader = req.get('authorization') || '';
    const [scheme, token] = authHeader.split(' ');

    if (scheme !== 'Bearer' || !token) {
      return next(new UnauthorizedError('Authentication required.'));
    }

    try {
      const payload = sessionService.verifyToken(token.trim());
      req.admin = payload;
      return next();
    } catch {
      return next(new UnauthorizedError('Session expired or invalid. Please log in again.'));
    }
  };
}

module.exports = {
  createAuthMiddleware,
};
