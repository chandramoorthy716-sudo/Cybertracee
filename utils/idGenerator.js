'use strict';

const crypto = require('crypto');

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function generateRegistrationId(prefix = 'CT26', length = 6) {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += ALPHABET[crypto.randomInt(0, ALPHABET.length)];
  }
  return `${prefix}-${code}`;
}

module.exports = {
  generateRegistrationId,
};
