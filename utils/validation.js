'use strict';

const NAME_RE = /^[\p{L}][\p{L} .'-]{1,59}$/u;
const PHONE_RE = /^[6-9]\d{9}$/;
const SUBMISSION_ID_RE = /^[A-Za-z0-9_-]{8,100}$/;
const ALLOWED_GENDERS = new Set(['Male', 'Female']);

function stripControlChars(value) {
  return String(value).replace(/[\u0000-\u001F\u007F]/g, '');
}

function collapseWhitespace(value) {
  if (typeof value !== 'string') return '';
  return stripControlChars(value).replace(/\s+/g, ' ').trim();
}

function normalizePhone(raw) {
  if (typeof raw !== 'string') return '';
  let phone = stripControlChars(raw).replace(/[\s\-()]/g, '');
  if (phone.startsWith('+91')) {
    phone = phone.slice(3);
  } else if (phone.length === 12 && phone.startsWith('91')) {
    phone = phone.slice(2);
  } else if (phone.length === 11 && phone.startsWith('0')) {
    phone = phone.slice(1);
  }
  return phone;
}

function validateRegistrationInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      valid: false,
      message: 'Invalid registration payload.',
      errors: {},
    };
  }

  const teamName = body.teamName === undefined || body.teamName === null
    ? ''
    : collapseWhitespace(body.teamName);
  const member1Name = collapseWhitespace(body.member1Name);
  const member1Gender = collapseWhitespace(body.member1Gender);
  const member2Name = collapseWhitespace(body.member2Name);
  const member2Gender = collapseWhitespace(body.member2Gender);
  const phone = normalizePhone(body.phone);
  const college = collapseWhitespace(body.college);
  const confirm = body.confirm === true;
  const submissionId = typeof body.submissionId === 'string'
    ? stripControlChars(body.submissionId).trim()
    : '';

  const errors = {};

  if (body.teamName !== undefined && body.teamName !== null && typeof body.teamName !== 'string') {
    errors.teamName = 'Team name must be text.';
  } else if (teamName.length > 50) {
    errors.teamName = 'Team name must be 50 characters or fewer.';
  }

  if (!member1Name) {
    errors.member1Name = 'Member 1 full name is required.';
  } else if (!NAME_RE.test(member1Name)) {
    errors.member1Name = "Use letters, spaces, . - ' only (2-60 characters).";
  }

  if (!member2Name) {
    errors.member2Name = 'Member 2 full name is required.';
  } else if (!NAME_RE.test(member2Name)) {
    errors.member2Name = "Use letters, spaces, . - ' only (2-60 characters).";
  }

  if (
    !errors.member1Name
    && !errors.member2Name
    && member1Name.toLowerCase() === member2Name.toLowerCase()
  ) {
    errors.member2Name = 'Both team members must be different people.';
  }

  if (!ALLOWED_GENDERS.has(member1Gender)) {
    errors.member1Gender = 'Please select Male or Female.';
  }

  if (!ALLOWED_GENDERS.has(member2Gender)) {
    errors.member2Gender = 'Please select Male or Female.';
  }

  if (!phone) {
    errors.phone = 'Contact phone number is required.';
  } else if (!PHONE_RE.test(phone)) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number (starts with 6-9).';
  }

  if (!college) {
    errors.college = 'College name is required.';
  } else if (college.length < 3 || college.length > 100) {
    errors.college = 'College name must be 3-100 characters.';
  }

  if (!confirm) {
    errors.confirm = 'Please confirm the information is correct.';
  }

  if (!submissionId || !SUBMISSION_ID_RE.test(submissionId)) {
    return {
      valid: false,
      message: 'Invalid submission identifier. Please refresh the page and try again.',
      errors,
    };
  }

  if (Object.keys(errors).length > 0) {
    return {
      valid: false,
      message: 'Please correct the highlighted fields and try again.',
      errors,
    };
  }

  return {
    valid: true,
    errors: {},
    data: {
      teamName: teamName || null,
      member1Name,
      member1Gender,
      member2Name,
      member2Gender,
      phone,
      college,
      submissionId,
    },
  };
}

function sanitizeSearchQuery(raw) {
  if (typeof raw !== 'string') return '';
  // Strip PostgREST filter syntax characters and control chars, escape LIKE wildcards
  return stripControlChars(raw)
    .replace(/[(),]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100)
    .replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function sanitizeExcelCell(value) {
  if (value === null || value === undefined) return '';
  const str = stripControlChars(String(value));
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

module.exports = {
  collapseWhitespace,
  normalizePhone,
  validateRegistrationInput,
  sanitizeSearchQuery,
  sanitizeExcelCell,
};
