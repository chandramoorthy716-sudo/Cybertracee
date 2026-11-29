'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const bcrypt = require('bcrypt');

const { loadConfig } = require('../config/env');
const { createRegistrationService } = require('../services/registrationService');
const { generateRegistrationsWorkbook } = require('../services/excelService');
const { createSessionService } = require('../services/sessionService');
const { createApp } = require('../app');
const { sanitizeSearchQuery, sanitizeExcelCell, validateRegistrationInput } = require('../utils/validation');
const { ConflictError } = require('../utils/errors');

test('env config validation rejects missing or weak secrets', () => {
  assert.throws(() => loadConfig({}), /Missing required environment variables/);

  assert.throws(
    () =>
      loadConfig({
        SUPABASE_URL: 'https://proj.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'key',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD_HASH: '$2b$12$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234',
        JWT_SECRET: 'short',
      }),
    /at least 32 characters/
  );

  assert.throws(
    () =>
      loadConfig({
        SUPABASE_URL: 'https://proj.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'key',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD_HASH: 'plaintext-not-bcrypt',
        JWT_SECRET: 'a'.repeat(32),
      }),
    /valid bcrypt hash/
  );
});

test('search query and Excel cell sanitization guard against injection', () => {
  assert.equal(sanitizeSearchQuery('Anna, (University)%_\\'), 'Anna University \\%\\_\\\\');
  assert.equal(sanitizeExcelCell('=CMD|"/C calc"!A0'), '\'=CMD|"/C calc"!A0');
  assert.equal(sanitizeExcelCell('+1234'), "'+1234");
  assert.equal(sanitizeExcelCell('-1+1'), "'-1+1");
  assert.equal(sanitizeExcelCell('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(sanitizeExcelCell('—'), '—');
});

test('ExcelJS workbook prefixes formula-like strings safely', async () => {
  const buf = await generateRegistrationsWorkbook([
    {
      registrationId: 'CT26-ABC234',
      date: '28 Nov 2026',
      time: '04:30 PM',
      teamName: '=1+1',
      member1Name: 'Alice',
      member1Gender: 'Female',
      member2Name: 'Bob',
      member2Gender: 'Male',
      phone: '9876543210',
      college: '@EvilCollege',
      totalFee: 500,
    },
  ]);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const sheet = wb.getWorksheet('Registrations');
  assert.equal(sheet.getRow(2).getCell(4).value, "'=1+1");
  assert.equal(sheet.getRow(2).getCell(10).value, "'@EvilCollege");
  assert.equal(sheet.getRow(2).getCell(9).value, '9876543210');
  assert.equal(sheet.getRow(2).getCell(11).value, 500);
});

test('registrationService handles Supabase queries, retries registration_id collisions, and rejects duplicate submission_id', async () => {
  let insertCount = 0;
  let capturedOrFilter = '';

  const fakeSupabase = {
    from(table) {
      assert.equal(table, 'registrations');
      const state = { mode: 'select', eqCol: null, eqVal: null };

      const builder = {
        select(_cols, opts) {
          if (opts && opts.head) {
            state.mode = 'headCount';
          }
          return builder;
        },
        eq(col, val) {
          state.eqCol = col;
          state.eqVal = val;
          return builder;
        },
        order() {
          return builder;
        },
        or(expr) {
          capturedOrFilter = expr;
          return builder;
        },
        range() {
          return Promise.resolve({
            data: [
              {
                registration_id: 'CT26-999AAA',
                team_name: null,
                member1_name: 'Alice',
                member1_gender: 'Female',
                member2_name: 'Bob',
                member2_gender: 'Male',
                phone: '9876543210',
                college: 'S.A. Engineering College',
                fee_per_member: 250,
                total_fee: 500,
                created_at: '2026-11-28T11:00:00.000Z',
              },
            ],
            error: null,
          });
        },
        async maybeSingle() {
          if (state.eqVal === 'dup-sub-id') {
            return { data: { id: 'uuid-1', registration_id: 'CT26-111AAA' }, error: null };
          }
          return { data: null, error: null };
        },
        insert(record) {
          insertCount += 1;
          state.record = record;
          return {
            select() {
              return {
                async single() {
                  if (insertCount === 1) {
                    return {
                      data: null,
                      error: { code: '23505', message: 'duplicate key value violates unique constraint "registrations_registration_id_key"' },
                    };
                  }
                  return {
                    data: {
                      ...state.record,
                      created_at: '2026-11-28T11:00:00.000Z',
                    },
                    error: null,
                  };
                },
              };
            },
          };
        },
        then(resolve) {
          if (state.mode === 'headCount') {
            return resolve({ count: 1, error: null });
          }
          return resolve({
            data: [
              {
                registration_id: 'CT26-999AAA',
                team_name: null,
                member1_name: 'Alice',
                member1_gender: 'Female',
                member2_name: 'Bob',
                member2_gender: 'Male',
                phone: '9876543210',
                college: 'S.A. Engineering College',
                fee_per_member: 250,
                total_fee: 500,
                created_at: '2026-11-28T11:00:00.000Z',
              },
            ],
            error: null,
          });
        },
      };

      return builder;
    },
  };

  const service = createRegistrationService(fakeSupabase);

  await assert.rejects(
    () => service.createRegistration({ submissionId: 'dup-sub-id' }),
    ConflictError
  );

  const created = await service.createRegistration({
    teamName: null,
    member1Name: 'Alice',
    member1Gender: 'Female',
    member2Name: 'Bob',
    member2Gender: 'Male',
    phone: '9876543210',
    college: 'S.A. Engineering College',
    submissionId: 'fresh-sub-001',
  });

  assert.equal(insertCount, 2);
  assert.equal(created.teamName, '—');
  assert.equal(created.fee, 250);
  assert.equal(created.totalFee, 500);

  const listed = await service.listRegistrations('S.A., (Engineering)');
  assert.equal(listed.total, 1);
  assert.equal(listed.count, 1);
  assert.equal(capturedOrFilter, 'registration_id.ilike.%S.A. Engineering%,college.ilike.%S.A. Engineering%');

  const exported = await service.getAllRegistrationsForExport();
  assert.equal(exported.length, 1);
});

test('CORS blocks unknown external origins and rate limiter enforces login limit', async (t) => {
  const hash = await bcrypt.hash('TestPass!2026', 4);
  const config = Object.freeze({
    nodeEnv: 'test',
    port: 0,
    trustProxy: false,
    allowedOrigins: ['https://allowed.example.com'],
    supabaseUrl: 'https://example.supabase.co',
    supabaseServiceRoleKey: 'key',
    adminUsername: 'admin',
    adminPasswordHash: hash,
    jwtSecret: 'z'.repeat(40),
    jwtExpiresIn: '1h',
  });

  const app = createApp({
    config,
    registrationService: {
      createRegistration: async () => ({}),
      listRegistrations: async () => ({ total: 0, count: 0, rows: [] }),
      getAllRegistrationsForExport: async () => [],
    },
    sessionService: createSessionService({ jwtSecret: config.jwtSecret }),
    isTest: false,
  });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const blockedCors = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: 'https://evil-site.example.com' },
  });
  assert.equal(blockedCors.status, 403);

  const allowedCors = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: 'https://allowed.example.com' },
  });
  assert.equal(allowedCors.status, 200);
  assert.equal(allowedCors.headers.get('access-control-allow-origin'), 'https://allowed.example.com');

  // Trigger login rate limiter (limit is 10 per 15 min)
  let got429 = false;
  for (let i = 0; i < 12; i += 1) {
    const res = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'wrong' }),
    });
    if (res.status === 429) {
      got429 = true;
      break;
    }
  }
  assert.equal(got429, true);
});

test('validation rejects malformed submissionId and non-object payloads', () => {
  assert.equal(validateRegistrationInput(null).valid, false);
  assert.equal(
    validateRegistrationInput({
      member1Name: 'Alice',
      member1Gender: 'Female',
      member2Name: 'Bob',
      member2Gender: 'Male',
      phone: '9876543210',
      college: 'SA Engineering College',
      confirm: true,
      submissionId: 'bad',
    }).valid,
    false
  );
});
