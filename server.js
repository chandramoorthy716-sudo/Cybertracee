'use strict';

require('dotenv').config();

const { loadConfig } = require('./config/env');
const { createSupabaseAdminClient } = require('./config/supabase');
const { createRegistrationService } = require('./services/registrationService');
const { createSessionService } = require('./services/sessionService');
const { createApp } = require('./app');

function startServer() {
  const config = loadConfig(process.env);
  const supabase = createSupabaseAdminClient(
    config.supabaseUrl,
    config.supabaseServiceRoleKey
  );

  const registrationService = createRegistrationService(supabase);
  const sessionService = createSessionService({
    jwtSecret: config.jwtSecret,
    jwtExpiresIn: config.jwtExpiresIn,
  });

  const app = createApp({
    config,
    registrationService,
    sessionService,
  });

  const server = app.listen(config.port, () => {
    console.info(`CyberTrace 2026 server listening on port ${config.port} (${config.nodeEnv})`);
  });

  const shutdown = (signal) => {
    console.info(`Received ${signal}. Shutting down gracefully...`);
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer();
