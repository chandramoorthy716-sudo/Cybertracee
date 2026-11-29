'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const ExcelJS = require('exceljs');

const { createApp } = require('../app');
const { createSessionService } = require('../services/sessionService');
const { formatRegistrationRow } = require('../services/registrationService');
const { generateRegistrationId } = require('../utils/idGenerator');
const { ConflictError } = require('../utils/errors');
const { EVENT_CONFIG } = require('../config/env');

/**
 * In-memory mock repository implementing the exact registrationService contract
 * and PostgreSQL uniqueness / search semantics for isolated HTTP integration testing.
 */
function createMockRegistrationService() {
  const rows = [];
  const submissionIds = new Set();
  const registrationIds = new Set();

  return {
    rows,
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

async function setupServer() {
  const adminPassword = 'StrongAdminPassword!2026';
  const adminPasswordHash = await bcrypt.hash(adminPassword, 4);

  const config = Object.freeze({
    nodeEnv: 'test',
    port: 0,
    trustProxy: false,
    allowedOrigins: ['http://localhost:3000'],
    supabaseUrl: 'https://example.supabase.co',
    supabaseServiceRoleKey: 'test-service-role-key',
    adminUsername: 'cyberadmin',
    adminPasswordHash,
    jwtSecret: 'test_jwt_secret_at_least_32_characters_long_12345',
    jwtExpiresIn: '1h',
  });

  const registrationService = createMockRegistrationService();
  const sessionService = createSessionService({
    jwtSecret: config.jwtSecret,
    jwtExpiresIn: config.jwtExpiresIn,
  });

  const app = createApp({
    config,
    registrationService,
    sessionService,
    isTest: true,
  });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  return { server, baseUrl, config, adminPassword, registrationService };
}

test('CyberTrace 2026 complete registration, admin auth, search, Excel export & logout workflow', async (t) => {
  const ctx = await setupServer();
  t.after(() => new Promise((resolve) => ctx.server.close(resolve)));

  let firstRegId = '';
  let adminToken = '';

  await t.test('serves frontend index.html and admin.html plus health check', async () => {
    const [homeRes, adminRes, healthRes] = await Promise.all([
      fetch(`${ctx.baseUrl}/`),
      fetch(`${ctx.baseUrl}/admin`),
      fetch(`${ctx.baseUrl}/api/health`),
    ]);

    assert.equal(homeRes.status, 200);
    assert.match(await homeRes.text(), /CYBERTRACE 2026/i);
    assert.ok(homeRes.headers.get('content-security-policy'));
    assert.equal(homeRes.headers.get('x-powered-by'), null);

    assert.equal(adminRes.status, 200);
    assert.match(await adminRes.text(), /ADMIN/i);

    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
  });

  await t.test('1. Submit valid registration (server computes fee, ignoring client fee)', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        teamName: 'Packet Ninjas',
        member1Name: 'Arun Kumar',
        member1Gender: 'Male',
        member2Name: 'Priya Sharma',
        member2Gender: 'Female',
        phone: '+91 98765-43210',
        college: 'S.A. Engineering College',
        confirm: true,
        submissionId: 'sub-valid-0001',
        fee: 0,
        totalFee: 1,
      }),
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.match(body.registrationId, /^CT26-[23456789A-HJ-NP-Z]{6}$/);
    firstRegId = body.registrationId;

    assert.equal(body.team.teamName, 'Packet Ninjas');
    assert.equal(body.team.member1Name, 'Arun Kumar');
    assert.equal(body.team.member1Gender, 'Male');
    assert.equal(body.team.member2Name, 'Priya Sharma');
    assert.equal(body.team.member2Gender, 'Female');
    assert.equal(body.team.phone, '9876543210');
    assert.equal(body.team.college, 'S.A. Engineering College');
    assert.equal(body.team.fee, 250);
    assert.equal(body.team.totalFee, 500);
    assert.ok(body.team.date);
    assert.ok(body.team.time);
  });

  await t.test('1b. Submit valid registration without optional team name', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        teamName: '',
        member1Name: 'Karthik Raj',
        member1Gender: 'Male',
        member2Name: 'Divya Lakshmi',
        member2Gender: 'Female',
        phone: '9123456789',
        college: 'Anna University',
        confirm: true,
        submissionId: 'sub-valid-0002',
      }),
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.team.teamName, '—');
    assert.equal(body.team.totalFee, 500);
  });

  await t.test('2. Reject invalid registrations (bad phone, identical names, unconfirmed, bad gender)', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        teamName: 'Bad Team',
        member1Name: 'Same Name',
        member1Gender: 'Other',
        member2Name: 'same name',
        member2Gender: '',
        phone: '1234567890',
        college: 'AB',
        confirm: false,
        submissionId: 'sub-invalid-0001',
      }),
    });

    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.ok(body.errors.member2Name);
    assert.ok(body.errors.member1Gender);
    assert.ok(body.errors.member2Gender);
    assert.ok(body.errors.phone);
    assert.ok(body.errors.college);
    assert.ok(body.errors.confirm);
  });

  await t.test('3. Prevent duplicate submissions using submissionId', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        teamName: 'Packet Ninjas',
        member1Name: 'Arun Kumar',
        member1Gender: 'Male',
        member2Name: 'Priya Sharma',
        member2Gender: 'Female',
        phone: '9876543210',
        college: 'S.A. Engineering College',
        confirm: true,
        submissionId: 'sub-valid-0001',
      }),
    });

    assert.equal(res.status, 409);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.match(body.message, /already been submitted/i);
  });

  await t.test('6. Block unauthenticated access to admin endpoints', async () => {
    const [regRes, dlRes, logoutRes] = await Promise.all([
      fetch(`${ctx.baseUrl}/api/admin/registrations`),
      fetch(`${ctx.baseUrl}/api/admin/download`),
      fetch(`${ctx.baseUrl}/api/admin/logout`, { method: 'POST' }),
    ]);

    assert.equal(regRes.status, 401);
    assert.equal(dlRes.status, 401);
    assert.equal(logoutRes.status, 401);
  });

  await t.test('5. Reject wrong admin password and allow valid admin login', async () => {
    const badRes = await fetch(`${ctx.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: ctx.config.adminUsername,
        password: 'wrong-password',
      }),
    });
    assert.equal(badRes.status, 401);

    const goodRes = await fetch(`${ctx.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: ctx.config.adminUsername,
        password: ctx.adminPassword,
      }),
    });
    assert.equal(goodRes.status, 200);
    const body = await goodRes.json();
    assert.equal(body.ok, true);
    assert.ok(body.token);
    adminToken = body.token;
  });

  await t.test('7. View all registrations as authenticated admin', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/admin/registrations`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.total, 2);
    assert.equal(body.count, 2);
    assert.equal(body.rows.length, 2);
  });

  await t.test('8 & 9. Search by registration ID and by college name, and handle empty search', async () => {
    const byIdRes = await fetch(
      `${ctx.baseUrl}/api/admin/registrations?q=${encodeURIComponent(firstRegId)}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const byIdBody = await byIdRes.json();
    assert.equal(byIdRes.status, 200);
    assert.equal(byIdBody.total, 2);
    assert.equal(byIdBody.count, 1);
    assert.equal(byIdBody.rows[0].registrationId, firstRegId);

    const byCollegeRes = await fetch(
      `${ctx.baseUrl}/api/admin/registrations?q=${encodeURIComponent('Anna University')}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const byCollegeBody = await byCollegeRes.json();
    assert.equal(byCollegeRes.status, 200);
    assert.equal(byCollegeBody.total, 2);
    assert.equal(byCollegeBody.count, 1);
    assert.equal(byCollegeBody.rows[0].college, 'Anna University');

    const emptyRes = await fetch(
      `${ctx.baseUrl}/api/admin/registrations?q=${encodeURIComponent('NonExistentCollegeXYZ')}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const emptyBody = await emptyRes.json();
    assert.equal(emptyRes.status, 200);
    assert.equal(emptyBody.total, 2);
    assert.equal(emptyBody.count, 0);
    assert.deepEqual(emptyBody.rows, []);
  });

  await t.test('11. Download valid .xlsx file with all registration columns', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/admin/download`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    assert.equal(res.status, 200);
    assert.equal(
      res.headers.get('content-type'),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    assert.match(res.headers.get('content-disposition'), /CyberTrace_Registrations\.xlsx/);

    const arrayBuffer = await res.arrayBuffer();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(arrayBuffer));
    const sheet = workbook.getWorksheet('Registrations');
    assert.ok(sheet);
    assert.equal(sheet.rowCount, 3); // 1 header + 2 registrations
    assert.equal(sheet.getRow(1).getCell(1).value, 'Registration ID');
    assert.equal(sheet.getRow(1).getCell(11).value, 'Total Fee (INR)');
  });

  await t.test('12. Log out and verify protected APIs reject the revoked token', async () => {
    const logoutRes = await fetch(`${ctx.baseUrl}/api/admin/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(logoutRes.status, 200);

    const afterLogoutRes = await fetch(`${ctx.baseUrl}/api/admin/registrations`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(afterLogoutRes.status, 401);

    const afterLogoutDl = await fetch(`${ctx.baseUrl}/api/admin/download`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(afterLogoutDl.status, 401);
  });
});
