'use strict';

const { EVENT_CONFIG } = require('../config/env');
const { formatDateTimeIST } = require('../utils/dateTime');
const { generateRegistrationId } = require('../utils/idGenerator');
const { sanitizeSearchQuery } = require('../utils/validation');
const { ConflictError, AppError } = require('../utils/errors');

const TABLE_NAME = 'registrations';
const MAX_ID_RETRIES = 5;
const EXPORT_BATCH_SIZE = 1000;

function formatRegistrationRow(row) {
  const { date, time } = formatDateTimeIST(row.created_at);
  return {
    registrationId: row.registration_id,
    date,
    time,
    teamName: row.team_name || '—',
    member1Name: row.member1_name,
    member1Gender: row.member1_gender,
    member2Name: row.member2_name,
    member2Gender: row.member2_gender,
    phone: row.phone,
    college: row.college,
    fee: row.fee_per_member,
    totalFee: row.total_fee,
    createdAt: row.created_at,
  };
}

function isUniqueViolation(err) {
  return Boolean(err && err.code === '23505');
}

function isSubmissionConflict(err) {
  const text = `${err?.message || ''} ${err?.details || ''} ${err?.constraint || ''}`.toLowerCase();
  return text.includes('submission_id');
}

function createRegistrationService(supabase) {
  async function findBySubmissionId(submissionId) {
    const { data, error } = await supabase
      .from(TABLE_NAME)
      .select('id, registration_id')
      .eq('submission_id', submissionId)
      .maybeSingle();

    if (error) {
      throw new AppError(500, 'Unable to process registration right now. Please try again.');
    }
    return data;
  }

  async function createRegistration(input) {
    const existing = await findBySubmissionId(input.submissionId);
    if (existing) {
      throw new ConflictError('This registration has already been submitted.');
    }

    for (let attempt = 0; attempt < MAX_ID_RETRIES; attempt += 1) {
      const registrationId = generateRegistrationId();

      const record = {
        registration_id: registrationId,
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
      };

      const { data, error } = await supabase
        .from(TABLE_NAME)
        .insert(record)
        .select(
          'registration_id, team_name, member1_name, member1_gender, member2_name, member2_gender, phone, college, fee_per_member, total_fee, created_at'
        )
        .single();

      if (!error && data) {
        return formatRegistrationRow(data);
      }

      if (isUniqueViolation(error)) {
        if (isSubmissionConflict(error)) {
          throw new ConflictError('This registration has already been submitted.');
        }
        // Likely a rare registration_id collision; retry with a new generated ID
        continue;
      }

      throw new AppError(500, 'Unable to save registration right now. Please try again.');
    }

    throw new AppError(500, 'Unable to generate a unique registration ID. Please try again.');
  }

  async function listRegistrations(rawQuery = '') {
    const { count: totalCount, error: countError } = await supabase
      .from(TABLE_NAME)
      .select('*', { count: 'exact', head: true });

    if (countError) {
      throw new AppError(500, 'Failed to fetch registrations.');
    }

    const q = sanitizeSearchQuery(rawQuery);
    let query = supabase
      .from(TABLE_NAME)
      .select(
        'registration_id, team_name, member1_name, member1_gender, member2_name, member2_gender, phone, college, fee_per_member, total_fee, created_at'
      )
      .order('created_at', { ascending: false });

    if (q) {
      query = query.or(`registration_id.ilike.%${q}%,college.ilike.%${q}%`);
    }

    const { data, error } = await query;
    if (error) {
      throw new AppError(500, 'Failed to fetch registrations.');
    }

    const rows = (data || []).map(formatRegistrationRow);
    return {
      total: totalCount ?? 0,
      count: rows.length,
      rows,
    };
  }

  async function getAllRegistrationsForExport() {
    const allRows = [];
    let from = 0;

    while (true) {
      const to = from + EXPORT_BATCH_SIZE - 1;
      const { data, error } = await supabase
        .from(TABLE_NAME)
        .select(
          'registration_id, team_name, member1_name, member1_gender, member2_name, member2_gender, phone, college, fee_per_member, total_fee, created_at'
        )
        .order('created_at', { ascending: false })
        .range(from, to);

      if (error) {
        throw new AppError(500, 'Failed to export registrations.');
      }

      const batch = data || [];
      allRows.push(...batch.map(formatRegistrationRow));

      if (batch.length < EXPORT_BATCH_SIZE) {
        break;
      }
      from += EXPORT_BATCH_SIZE;
    }

    return allRows;
  }

  return {
    createRegistration,
    listRegistrations,
    getAllRegistrationsForExport,
  };
}

module.exports = {
  createRegistrationService,
  formatRegistrationRow,
};
