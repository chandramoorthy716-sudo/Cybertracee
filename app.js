'use strict';

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');

const { createRateLimiters } = require('./middleware/rateLimiter');
const { createAuthMiddleware } = require('./middleware/authMiddleware');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const { createRegistrationController } = require('./controllers/registrationController');
const { createAdminController } = require('./controllers/adminController');
const { createRegistrationRouter } = require('./routes/registrationRoutes');
const { createAdminRouter } = require('./routes/adminRoutes');

function createApp({ config, registrationService, sessionService, isTest = false }) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(
    cors((req, callback) => {
      const origin = req.header('Origin');
      if (!origin) {
        return callback(null, { origin: false });
      }

      const requestOrigin = `${req.protocol}://${req.get('host')}`;
      if (origin === requestOrigin || config.allowedOrigins.includes(origin)) {
        return callback(null, {
          origin: true,
          methods: ['GET', 'POST', 'OPTIONS'],
          allowedHeaders: ['Content-Type', 'Authorization'],
          credentials: false,
        });
      }

      return callback(new Error('CORS_ORIGIN_DENIED'));
    })
  );

  app.use(express.json({ limit: '16kb' }));

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ ok: true, service: 'cybertrace-2026' });
  });

  const limiters = createRateLimiters({ isTest });
  const requireAdmin = createAuthMiddleware(sessionService);

  const registrationController = createRegistrationController(registrationService);
  const adminController = createAdminController({
    config,
    registrationService,
    sessionService,
  });

  app.use(
    '/api',
    createRegistrationRouter({
      controller: registrationController,
      registrationLimiter: limiters.registrationLimiter,
    })
  );

  app.use(
    '/api/admin',
    createAdminRouter({
      controller: adminController,
      requireAdmin,
      loginLimiter: limiters.loginLimiter,
      adminApiLimiter: limiters.adminApiLimiter,
    })
  );

  const frontendDir = path.resolve(__dirname, '../frontend');
  app.use(express.static(frontendDir, {
    extensions: ['html'],
    index: 'index.html',
  }));

  app.get('/', (_req, res) => {
    res.sendFile(path.join(frontendDir, 'index.html'));
  });

  app.get(['/admin', '/admin/'], (_req, res) => {
    res.sendFile(path.join(frontendDir, 'admin.html'));
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = {
  createApp,
};
