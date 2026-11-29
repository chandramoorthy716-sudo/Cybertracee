'use strict';

const crypto = require('crypto');
const jwt = require('jsonwebtoken');

function createSessionService({ jwtSecret, jwtExpiresIn = '2h' }) {
  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error('Session service requires a jwtSecret of at least 32 characters.');
  }

  // Tracks revoked JWT IDs (jti -> expiration timestamp in ms) until natural expiry
  const revokedTokens = new Map();

  function pruneExpiredRevocations(now = Date.now()) {
    for (const [jti, expMs] of revokedTokens.entries()) {
      if (expMs <= now) {
        revokedTokens.delete(jti);
      }
    }
  }

  function issueToken(username) {
    const jti = crypto.randomUUID();
    return jwt.sign(
      {
        sub: 'admin',
        username,
        role: 'admin',
        jti,
      },
      jwtSecret,
      {
        algorithm: 'HS256',
        expiresIn: jwtExpiresIn,
      }
    );
  }

  function verifyToken(token) {
    const payload = jwt.verify(token, jwtSecret, {
      algorithms: ['HS256'],
    });

    if (!payload || payload.role !== 'admin' || !payload.jti) {
      throw new Error('Invalid token claims.');
    }

    pruneExpiredRevocations();
    if (revokedTokens.has(payload.jti)) {
      throw new Error('Token has been revoked.');
    }

    return payload;
  }

  function revokeToken(jti, expSeconds) {
    if (!jti) return;
    pruneExpiredRevocations();
    const expMs = typeof expSeconds === 'number'
      ? expSeconds * 1000
      : Date.now() + 24 * 60 * 60 * 1000;
    revokedTokens.set(jti, expMs);
  }

  return {
    issueToken,
    verifyToken,
    revokeToken,
  };
}

module.exports = {
  createSessionService,
};
