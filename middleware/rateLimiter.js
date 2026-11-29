'use strict';

const rateLimit = require('express-rate-limit');

function createRateLimiters({ isTest = false } = {}) {
  const registrationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isTest ? 1000 : 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      ok: false,
      message: 'Too many registration attempts from this network. Please wait a few minutes and try again.',
    },
  });

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isTest ? 1000 : 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      ok: false,
      message: 'Too many login attempts. Please wait 15 minutes before trying again.',
    },
  });

  const adminApiLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    max: isTest ? 1000 : 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      ok: false,
      message: 'Too many requests. Please slow down.',
    },
  });

  return {
    registrationLimiter,
    loginLimiter,
    adminApiLimiter,
  };
}

module.exports = {
  createRateLimiters,
};
