'use strict';

const EVENT_CONFIG = Object.freeze({
  name: 'CyberTrace 2026',
  venue: 'ECE Seminar Hall',
  teamSize: 2,
  feePerMember: 250,
  totalFee: 500,
});

function parseAllowedOrigins(raw) {
  const list = (raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (process.env.RENDER_EXTERNAL_URL) {
    list.push(process.env.RENDER_EXTERNAL_URL.trim());
  }

  return Array.from(new Set(list));
}

function loadConfig(env = process.env) {
  const missing = [];

  if (!env.SUPABASE_URL) missing.push('SUPABASE_URL');
  if (!env.SUPABASE_SERVICE_ROLE_KEY) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  if (!env.ADMIN_USERNAME) missing.push('ADMIN_USERNAME');
  if (!env.ADMIN_PASSWORD_HASH) missing.push('ADMIN_PASSWORD_HASH');
  if (!env.JWT_SECRET) missing.push('JWT_SECRET');

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  if (env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters long.');
  }

  if (!env.ADMIN_PASSWORD_HASH.startsWith('$2')) {
    throw new Error('ADMIN_PASSWORD_HASH must be a valid bcrypt hash.');
  }

  const port = Number.parseInt(env.PORT || '3000', 10);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error('PORT must be a valid TCP port number.');
  }

  const trustProxyRaw = env.TRUST_PROXY;
  const trustProxy = trustProxyRaw === undefined
    ? (env.NODE_ENV === 'production' ? 1 : false)
    : trustProxyRaw === 'true'
      ? true
      : trustProxyRaw === 'false'
        ? false
        : Number.isNaN(Number(trustProxyRaw))
          ? trustProxyRaw
          : Number(trustProxyRaw);

  return Object.freeze({
    nodeEnv: env.NODE_ENV || 'development',
    port,
    trustProxy,
    allowedOrigins: parseAllowedOrigins(env.ALLOWED_ORIGINS),
    supabaseUrl: env.SUPABASE_URL.trim(),
    supabaseServiceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY.trim(),
    adminUsername: env.ADMIN_USERNAME.trim(),
    adminPasswordHash: env.ADMIN_PASSWORD_HASH.trim(),
    jwtSecret: env.JWT_SECRET,
    jwtExpiresIn: (env.JWT_EXPIRES_IN || '2h').trim(),
  });
}

module.exports = {
  EVENT_CONFIG,
  loadConfig,
  parseAllowedOrigins,
};
