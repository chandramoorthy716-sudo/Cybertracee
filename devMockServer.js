'use strict';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to start devMockServer in production mode. Use `npm start` instead.');
  process.exit(1);
}

const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { EVENT_CONFIG } = require('./config/env');
const { createApp } = require('./app');
const { createSessionService } = require('./services/sessionService');
const { formatRegistrationRow } = require('./services/registrationService');
const { generateRegistrationId } = require('./utils/idGenerator');
const { ConflictError } = require('./utils/errors');

function createInMemoryRegistrationService() {
  const rows = [];
  const submissionIds = new Set();
  const registrationIds = new Set();

  return {
    async createRegistration(input) {
      if (submissionIds.has(input.submissionId)) {
        throw new ConflictError('This registration has already been submitted.');
      }

      let regId = generateRegistrationId();
      while (registrationIds.has(regId)) {
        regId = generateRegistrationId();
      }

      submissionIds.add(input.submissionId);
      registrationIds.add(regId);

      const dbRow = {
        registration_id: regId,
        submission_id: input.submissionId,
        team_name: input.teamName || null,
        member1_name: input.member1Name,
        member1_gender: input.member1Gender,
        member2_name: input.member2Name,
        member2_gender: input.member2Gender,
        phone: input.phone,
        college: input.college,
        fee_per_member: EVENT_CONFIG.feePerMember,
        total_fee: EVENT_CONFIG.totalFee,
        created_at: new Date().toISOString(),
      };

      rows.unshift(dbRow);
      return formatRegistrationRow(dbRow);
    },

    async listRegistrations(rawQuery = '') {
      const q = String(rawQuery || '').trim().toLowerCase();
      const filtered = q
        ? rows.filter(
            (r) =>
              r.registration_id.toLowerCase().includes(q)
              || r.college.toLowerCase().includes(q)
          )
        : rows;

      return {
        total: rows.length,
        count: filtered.length,
        rows: filtered.map(formatRegistrationRow),
      };
    },

    async getAllRegistrationsForExport() {
      return rows.map(formatRegistrationRow);
    },
  };
}

async function startDevMockServer() {
  const port = Number.parseInt(process.env.PORT || '3000', 10);
  const adminUsername = (process.env.DEV_ADMIN_USERNAME || 'admin').trim();
  const adminPassword = process.env.DEV_ADMIN_PASSWORD || crypto.randomBytes(8).toString('base64url');
  const adminPasswordHash = await bcrypt.hash(adminPassword, 10);
  const jwtSecret = crypto.randomBytes(48).toString('hex');

  const config = Object.freeze({
    nodeEnv: 'development-mock',
    port,
    trustProxy: false,
    allowedOrigins: [`http://localhost:${port}`, `http://127.0.0.1:${port}`],
    adminUsername,
    adminPasswordHash,
    jwtSecret,
    jwtExpiresIn: '2h',
  });

  const registrationService = createInMemoryRegistrationService();
  const sessionService = createSessionService({
    jwtSecret: config.jwtSecret,
    jwtExpiresIn: config.jwtExpiresIn,
  });

  const app = createApp({
    config,
    registrationService,
    sessionService,
  });

  const server = app.listen(port, () => {
    console.info('==============================================================');
    console.info('CyberTrace 2026 LOCAL PREVIEW MODE (In-Memory Store, No Supabase)');
    console.info(`Registration Page : http://localhost:${port}/`);
    console.info(`Admin Dashboard   : http://localhost:${port}/admin`);
    console.info(`Temporary Admin   : username="${adminUsername}"  password="${adminPassword}"`);
    console.info('Note: Data resets on restart. For Supabase, configure .env and run `npm start`.');
    console.info('==============================================================');
  });

  const shutdown = (signal) => {
    console.info(`Received ${signal}. Stopping local preview server...`);
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startDevMockServer().catch((err) => {
  console.error('Failed to start local preview server:', err.message);
  process.exit(1);
});
